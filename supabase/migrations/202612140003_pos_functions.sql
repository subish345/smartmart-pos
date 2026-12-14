-- SmartMart POS — Transactional Checkout, Stock Ledger, and Refund RPCs
-- Migration 0003: Atomic database-side business logic with row-level locking

CREATE OR REPLACE FUNCTION public.complete_pos_checkout(
  p_organization_id uuid,
  p_branch_id uuid,
  p_idempotency_key text,
  p_customer_id uuid,
  p_customer_name text,
  p_bill_discount numeric,
  p_payment_method text,
  p_split_details jsonb,
  p_items jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_role text;
  v_existing_sale public.sales%ROWTYPE;
  v_org public.organizations%ROWTYPE;
  v_sale_id uuid := gen_random_uuid();
  v_invoice_number text;
  v_item jsonb;
  v_product public.products%ROWTYPE;
  v_inv public.inventory%ROWTYPE;
  v_qty numeric(14,3);
  v_item_disc numeric(12,2);
  v_gross numeric(14,2);
  v_net numeric(14,2);
  v_taxable numeric(14,2);
  v_tax numeric(12,2);
  v_line_total numeric(14,2);
  v_subtotal numeric(14,2) := 0;
  v_tax_total numeric(14,2) := 0;
  v_pre_bill_total numeric(14,2) := 0;
  v_bill_disc numeric(14,2) := 0;
  v_cgst numeric(14,2) := 0;
  v_sgst numeric(14,2) := 0;
  v_igst numeric(14,2) := 0;
  v_raw_grand numeric(14,2) := 0;
  v_grand_total numeric(14,2) := 0;
  v_round_adj numeric(10,2) := 0;
  v_new_stock numeric(14,3);
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF NOT public.can_access_branch(p_organization_id, p_branch_id) THEN
    RAISE EXCEPTION 'Unauthorized organization or branch access';
  END IF;

  SELECT role_key INTO v_role
  FROM public.memberships
  WHERE organization_id = p_organization_id AND user_id = v_user_id AND active = true;

  IF v_role IS NULL THEN
    RAISE EXCEPTION 'Active organization membership required';
  END IF;

  -- Idempotency check: return existing invoice if already committed
  SELECT * INTO v_existing_sale
  FROM public.sales
  WHERE organization_id = p_organization_id AND idempotency_key = p_idempotency_key;

  IF FOUND THEN
    RETURN jsonb_build_object(
      'id', v_existing_sale.id,
      'idempotencyKey', v_existing_sale.idempotency_key,
      'invoiceNumber', v_existing_sale.invoice_number,
      'total', v_existing_sale.grand_total,
      'status', v_existing_sale.status
    );
  END IF;

  IF p_items IS NULL OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Cart cannot be empty';
  END IF;

  SELECT * INTO v_org FROM public.organizations WHERE id = p_organization_id;
  v_invoice_number := 'INV-' || to_char(clock_timestamp(), 'YYMMDDHH24MISS') || '-' || substr(v_sale_id::text, 1, 4);

  -- Lock inventory rows in deterministic product_id order to prevent oversell & deadlocks
  FOR v_item IN
    SELECT value FROM jsonb_array_elements(p_items) ORDER BY (value->>'product_id')::uuid
  LOOP
    v_qty := (v_item->>'quantity')::numeric;
    v_item_disc := GREATEST(0, COALESCE((v_item->>'item_discount')::numeric, 0));

    IF v_qty <= 0 THEN
      RAISE EXCEPTION 'Quantity must be positive';
    END IF;

    SELECT * INTO v_product
    FROM public.products
    WHERE id = (v_item->>'product_id')::uuid
      AND organization_id = p_organization_id
      AND active = true;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Product % not found or inactive', v_item->>'product_id';
    END IF;

    SELECT * INTO v_inv
    FROM public.inventory
    WHERE organization_id = p_organization_id
      AND branch_id = p_branch_id
      AND product_id = v_product.id
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Inventory record missing for % in branch', v_product.name;
    END IF;

    v_new_stock := v_inv.quantity - v_qty;
    IF NOT v_org.allow_negative_stock AND v_new_stock < 0 THEN
      RAISE EXCEPTION 'Insufficient stock for % (available: %, requested: %)', v_product.name, v_inv.quantity, v_qty;
    END IF;

    v_gross := round(v_product.selling_price * v_qty, 2);
    v_item_disc := LEAST(v_gross, v_item_disc);
    v_net := v_gross - v_item_disc;

    IF v_product.tax_rate <= 0 THEN
      v_tax := 0;
      v_line_total := round(v_net, 2);
    ELSIF v_product.tax_mode = 'inclusive' THEN
      v_taxable := v_net / (1 + v_product.tax_rate / 100.0);
      v_tax := round(v_net - v_taxable, 2);
      v_line_total := round(v_net, 2);
    ELSE
      v_tax := round(v_net * (v_product.tax_rate / 100.0), 2);
      v_line_total := round(v_net + v_tax, 2);
    END IF;

    v_subtotal := v_subtotal + v_gross;
    v_tax_total := v_tax_total + v_tax;
    v_pre_bill_total := v_pre_bill_total + v_line_total;
  END LOOP;

  v_bill_disc := LEAST(v_pre_bill_total, GREATEST(0, COALESCE(p_bill_discount, 0)));
  v_raw_grand := GREATEST(0, round(v_pre_bill_total - v_bill_disc, 2));

  IF v_org.enable_igst THEN
    v_igst := round(v_tax_total, 2);
  ELSE
    v_cgst := round(v_tax_total / 2.0, 2);
    v_sgst := round(v_tax_total - v_cgst, 2);
  END IF;

  IF v_org.enable_rounding THEN
    v_grand_total := round(v_raw_grand, 0);
    v_round_adj := round(v_grand_total - v_raw_grand, 2);
  ELSE
    v_grand_total := v_raw_grand;
    v_round_adj := 0;
  END IF;

  INSERT INTO public.sales (
    id, organization_id, branch_id, idempotency_key, invoice_number,
    customer_id, customer_name, cashier_id,
    subtotal, discount_total, tax_total, cgst_total, sgst_total, igst_total,
    rounding_adjustment, grand_total, payment_method, status
  ) VALUES (
    v_sale_id, p_organization_id, p_branch_id, p_idempotency_key, v_invoice_number,
    p_customer_id, COALESCE(NULLIF(trim(p_customer_name), ''), 'Walk-in Customer'), v_user_id,
    v_subtotal, v_bill_disc, v_tax_total, v_cgst, v_sgst, v_igst,
    v_round_adj, v_grand_total, p_payment_method, 'Completed'
  );

  -- Insert immutable item snapshots, update inventory, and append stock_movements
  FOR v_item IN SELECT value FROM jsonb_array_elements(p_items) LOOP
    v_qty := (v_item->>'quantity')::numeric;
    v_item_disc := GREATEST(0, COALESCE((v_item->>'item_discount')::numeric, 0));

    SELECT * INTO v_product FROM public.products WHERE id = (v_item->>'product_id')::uuid;
    SELECT * INTO v_inv FROM public.inventory WHERE branch_id = p_branch_id AND product_id = v_product.id;

    v_gross := round(v_product.selling_price * v_qty, 2);
    v_item_disc := LEAST(v_gross, v_item_disc);
    v_net := v_gross - v_item_disc;

    IF v_product.tax_rate <= 0 THEN
      v_tax := 0;
      v_line_total := round(v_net, 2);
    ELSIF v_product.tax_mode = 'inclusive' THEN
      v_tax := round(v_net - (v_net / (1 + v_product.tax_rate / 100.0)), 2);
      v_line_total := round(v_net, 2);
    ELSE
      v_tax := round(v_net * (v_product.tax_rate / 100.0), 2);
      v_line_total := round(v_net + v_tax, 2);
    END IF;

    INSERT INTO public.sale_items (
      organization_id, sale_id, product_id, sku_snapshot, name_snapshot,
      unit_price_snapshot, cost_price_snapshot, quantity, tax_rate_snapshot,
      tax_mode_snapshot, tax_amount, discount_amount, line_total
    ) VALUES (
      p_organization_id, v_sale_id, v_product.id, v_product.sku, v_product.name,
      v_product.selling_price, v_product.purchase_price, v_qty, v_product.tax_rate,
      v_product.tax_mode, v_tax, v_item_disc, v_line_total
    );

    UPDATE public.inventory
    SET quantity = v_inv.quantity - v_qty, updated_at = now()
    WHERE id = v_inv.id;

    INSERT INTO public.stock_movements (
      organization_id, branch_id, product_id, movement_type,
      quantity_delta, previous_stock, new_stock, unit_cost, reason, reference_id, performed_by
    ) VALUES (
      p_organization_id, p_branch_id, v_product.id, 'sale',
      -v_qty, v_inv.quantity, v_inv.quantity - v_qty, v_product.purchase_price,
      'POS Sale ' || v_invoice_number, v_sale_id, v_user_id
    );
  END LOOP;

  IF p_payment_method = 'Split' AND p_split_details IS NOT NULL THEN
    INSERT INTO public.payments (organization_id, sale_id, method, amount, status)
    SELECT p_organization_id, v_sale_id, m.method, m.amt, 'settled'
    FROM (VALUES
      ('Cash', COALESCE((p_split_details->>'cash')::numeric, 0)),
      ('UPI', COALESCE((p_split_details->>'upi')::numeric, 0)),
      ('Card', COALESCE((p_split_details->>'card')::numeric, 0))
    ) AS m(method, amt)
    WHERE m.amt > 0;
  ELSE
    INSERT INTO public.payments (organization_id, sale_id, method, amount, status)
    VALUES (p_organization_id, v_sale_id, p_payment_method, v_grand_total, 'settled');
  END IF;

  INSERT INTO public.audit_logs (
    organization_id, actor_id, actor_role, action, entity_type, entity_id, details
  ) VALUES (
    p_organization_id, v_user_id, v_role, 'SALE_COMPLETED', 'sale', v_sale_id::text,
    jsonb_build_object('invoiceNumber', v_invoice_number, 'grandTotal', v_grand_total)
  );

  RETURN jsonb_build_object(
    'id', v_sale_id,
    'idempotencyKey', p_idempotency_key,
    'invoiceNumber', v_invoice_number,
    'total', v_grand_total,
    'status', 'Completed'
  );
END;
$$;

-- Atomic Stock Movement & Inventory Ledger RPC (Manager / Business Owner / Super Admin only)
CREATE OR REPLACE FUNCTION public.record_stock_movement(
  p_organization_id uuid,
  p_branch_id uuid,
  p_product_id uuid,
  p_movement_type text,
  p_quantity integer,
  p_unit_cost numeric,
  p_reason text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_org public.organizations%ROWTYPE;
  v_inv public.inventory%ROWTYPE;
  v_delta numeric(14,3);
  v_new_stock numeric(14,3);
  v_mov_id uuid := gen_random_uuid();
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF NOT public.can_access_branch(p_organization_id, p_branch_id)
     OR NOT public.has_org_role(p_organization_id, ARRAY['manager', 'business_owner', 'super_admin']) THEN
    RAISE EXCEPTION 'Unauthorized: manager or owner role required for stock adjustments';
  END IF;

  IF p_quantity IS NULL OR p_quantity <= 0 THEN
    RAISE EXCEPTION 'Quantity must be positive';
  END IF;

  IF p_movement_type NOT IN ('purchase', 'adjustment_add', 'adjustment_remove', 'damaged', 'expired', 'return') THEN
    RAISE EXCEPTION 'Invalid movement type: %', p_movement_type;
  END IF;

  SELECT * INTO v_org FROM public.organizations WHERE id = p_organization_id;

  INSERT INTO public.inventory (organization_id, branch_id, product_id, quantity)
  VALUES (p_organization_id, p_branch_id, p_product_id, 0)
  ON CONFLICT (branch_id, product_id) DO NOTHING;

  SELECT * INTO v_inv
  FROM public.inventory
  WHERE organization_id = p_organization_id
    AND branch_id = p_branch_id
    AND product_id = p_product_id
  FOR UPDATE;

  IF p_movement_type IN ('purchase', 'adjustment_add', 'return') THEN
    v_delta := p_quantity;
  ELSE
    v_delta := -p_quantity;
  END IF;

  v_new_stock := v_inv.quantity + v_delta;
  IF NOT v_org.allow_negative_stock AND v_new_stock < 0 THEN
    RAISE EXCEPTION 'Negative stock disabled (available: %, delta: %)', v_inv.quantity, v_delta;
  END IF;

  UPDATE public.inventory
  SET quantity = v_new_stock, updated_at = now()
  WHERE id = v_inv.id;

  INSERT INTO public.stock_movements (
    id, organization_id, branch_id, product_id, movement_type,
    quantity_delta, previous_stock, new_stock, unit_cost, reason, performed_by
  ) VALUES (
    v_mov_id, p_organization_id, p_branch_id, p_product_id, p_movement_type,
    v_delta, v_inv.quantity, v_new_stock, COALESCE(p_unit_cost, 0),
    COALESCE(NULLIF(trim(p_reason), ''), p_movement_type), v_user_id
  );

  INSERT INTO public.audit_logs (
    organization_id, actor_id, action, entity_type, entity_id, details
  ) VALUES (
    p_organization_id, v_user_id, 'STOCK_ADJUSTMENT', 'inventory', p_product_id::text,
    jsonb_build_object('movementId', v_mov_id, 'type', p_movement_type, 'delta', v_delta, 'newStock', v_new_stock)
  );

  RETURN jsonb_build_object('id', v_mov_id, 'newStock', v_new_stock, 'delta', v_delta);
END;
$$;

-- Authorized Refund / Cancellation RPC (preserves immutable sale_items snapshots)
CREATE OR REPLACE FUNCTION public.process_pos_refund(
  p_organization_id uuid,
  p_sale_id uuid,
  p_refund_amount numeric,
  p_reason text,
  p_restock_items boolean,
  p_mode text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_sale public.sales%ROWTYPE;
  v_item public.sale_items%ROWTYPE;
  v_refund_id uuid := gen_random_uuid();
  v_next_status text;
  v_clamped_amount numeric(14,2);
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF NOT public.has_org_role(p_organization_id, ARRAY['manager', 'business_owner', 'super_admin']) THEN
    RAISE EXCEPTION 'Unauthorized: manager or owner role required to refund or cancel sales';
  END IF;

  SELECT * INTO v_sale
  FROM public.sales
  WHERE id = p_sale_id AND organization_id = p_organization_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Sale not found';
  END IF;

  IF v_sale.status IN ('Refunded', 'Cancelled') THEN
    RAISE EXCEPTION 'Invoice % is already %', v_sale.invoice_number, v_sale.status;
  END IF;

  IF p_mode = 'cancel' THEN
    v_clamped_amount := v_sale.grand_total;
    v_next_status := 'Cancelled';
  ELSE
    v_clamped_amount := LEAST(v_sale.grand_total, GREATEST(0, COALESCE(p_refund_amount, 0)));
    v_next_status := CASE WHEN v_clamped_amount >= v_sale.grand_total THEN 'Refunded' ELSE 'Partially Refunded' END;
  END IF;

  INSERT INTO public.refunds (
    id, organization_id, sale_id, reason, refund_amount, restock_items, authorized_by
  ) VALUES (
    v_refund_id, p_organization_id, v_sale.id,
    COALESCE(NULLIF(trim(p_reason), ''), 'Authorized adjustment'),
    v_clamped_amount, COALESCE(p_restock_items, true), v_user_id
  );

  UPDATE public.sales SET status = v_next_status WHERE id = v_sale.id;

  IF COALESCE(p_restock_items, true) THEN
    FOR v_item IN SELECT * FROM public.sale_items WHERE sale_id = v_sale.id LOOP
      UPDATE public.inventory
      SET quantity = quantity + v_item.quantity, updated_at = now()
      WHERE organization_id = p_organization_id
        AND branch_id = v_sale.branch_id
        AND product_id = v_item.product_id;

      INSERT INTO public.stock_movements (
        organization_id, branch_id, product_id, movement_type,
        quantity_delta, previous_stock, new_stock, unit_cost, reason, reference_id, performed_by
      )
      SELECT
        p_organization_id, v_sale.branch_id, v_item.product_id, 'return',
        v_item.quantity, i.quantity - v_item.quantity, i.quantity, v_item.cost_price_snapshot,
        'Restock from ' || v_next_status || ' ' || v_sale.invoice_number, v_refund_id, v_user_id
      FROM public.inventory i
      WHERE i.branch_id = v_sale.branch_id AND i.product_id = v_item.product_id;
    END LOOP;
  END IF;

  INSERT INTO public.audit_logs (
    organization_id, actor_id, action, entity_type, entity_id, details
  ) VALUES (
    p_organization_id, v_user_id,
    CASE WHEN p_mode = 'cancel' THEN 'SALE_CANCELLED' ELSE 'SALE_REFUNDED' END,
    'sale', v_sale.id::text,
    jsonb_build_object('refundId', v_refund_id, 'amount', v_clamped_amount, 'status', v_next_status)
  );

  RETURN jsonb_build_object('id', v_refund_id, 'status', v_next_status, 'refundAmount', v_clamped_amount);
END;
$$;

-- New Organization Onboarding RPC for verified authenticated signups
CREATE OR REPLACE FUNCTION public.onboard_new_organization(
  p_store_name text,
  p_branch_name text DEFAULT 'Main Branch',
  p_branch_code text DEFAULT 'MAIN'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_email text;
  v_full_name text;
  v_org_id uuid := gen_random_uuid();
  v_branch_id uuid := gen_random_uuid();
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT email, COALESCE(raw_user_meta_data->>'full_name', email)
  INTO v_email, v_full_name
  FROM auth.users WHERE id = v_user_id;

  INSERT INTO public.profiles (id, full_name, email)
  VALUES (v_user_id, v_full_name, v_email)
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.organizations (id, name, email)
  VALUES (v_org_id, trim(p_store_name), v_email);

  INSERT INTO public.branches (id, organization_id, name, code)
  VALUES (v_branch_id, v_org_id, COALESCE(NULLIF(trim(p_branch_name), ''), 'Main Branch'), COALESCE(NULLIF(trim(p_branch_code), ''), 'MAIN'));

  INSERT INTO public.subscriptions (organization_id, plan, status, max_branches, max_employees, trial_ends_at)
  VALUES (v_org_id, 'starter', 'trial', 1, 5, now() + interval '30 days');

  INSERT INTO public.memberships (organization_id, user_id, role_key, all_branches, active)
  VALUES (v_org_id, v_user_id, 'business_owner', true, true);

  RETURN jsonb_build_object('organizationId', v_org_id, 'branchId', v_branch_id);
END;
$$;
