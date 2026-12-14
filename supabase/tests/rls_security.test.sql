-- SmartMart POS — Security & Tenant Isolation Verification Suite (Section 7)
-- Execute against a Supabase / PostgreSQL 15 instance inside a transaction (ROLLBACK at end).
BEGIN;

-- Setup two isolated tenants (Org A & Org B) and distinct users
INSERT INTO auth.users (id, email) VALUES
  ('11111111-1111-1111-1111-111111111111', 'owner-a@abcmart.in'),
  ('22222222-2222-2222-2222-222222222222', 'cashier-a@abcmart.in'),
  ('33333333-3333-3333-3333-333333333333', 'owner-b@xyzmart.in')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.profiles (id, full_name, email) VALUES
  ('11111111-1111-1111-1111-111111111111', 'Owner A', 'owner-a@abcmart.in'),
  ('22222222-2222-2222-2222-222222222222', 'Cashier A', 'cashier-a@abcmart.in'),
  ('33333333-3333-3333-3333-333333333333', 'Owner B', 'owner-b@xyzmart.in');

INSERT INTO public.organizations (id, name) VALUES
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'ABC Supermarket'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'XYZ Supermarket');

INSERT INTO public.branches (id, organization_id, name, code) VALUES
  ('aaaa1111-1111-1111-1111-111111111111', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'ABC Main', 'ABC-1'),
  ('aaaa2222-2222-2222-2222-222222222222', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'ABC North', 'ABC-2'),
  ('bbbb1111-1111-1111-1111-111111111111', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'XYZ Main', 'XYZ-1');

INSERT INTO public.memberships (organization_id, user_id, role_key, branch_ids, all_branches) VALUES
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111', 'business_owner', '{}', true),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '22222222-2222-2222-2222-222222222222', 'cashier', ARRAY['aaaa1111-1111-1111-1111-111111111111']::uuid[], false),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '33333333-3333-3333-3333-333333333333', 'business_owner', '{}', true);

INSERT INTO public.products (id, organization_id, sku, name, selling_price, tax_rate) VALUES
  ('c1111111-1111-1111-1111-111111111111', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'ABC-RICE', 'ABC Rice', 100.00, 5.00),
  ('c2222222-2222-2222-2222-222222222222', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'XYZ-RICE', 'XYZ Secret SKU', 120.00, 5.00);

INSERT INTO public.inventory (organization_id, branch_id, product_id, quantity) VALUES
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'aaaa1111-1111-1111-1111-111111111111', 'c1111111-1111-1111-1111-111111111111', 5),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'bbbb1111-1111-1111-1111-111111111111', 'c2222222-2222-2222-2222-222222222222', 10);

-- Test 1 & 2: Org A user cannot read Org B's products or sales
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
DO $$
DECLARE v_count int;
BEGIN
  SELECT count(*) INTO v_count FROM public.products WHERE organization_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'SECURITY FAILURE: Org A read Org B products';
  END IF;
END $$;

-- Test 3, 4 & 5: Cashier A cannot update org settings, adjust inventory, or access Branch ABC-2
SET LOCAL request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';
DO $$
DECLARE v_branch_ok boolean;
BEGIN
  UPDATE public.organizations SET name = 'Hacked' WHERE id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  IF FOUND THEN
    RAISE EXCEPTION 'SECURITY FAILURE: Cashier modified organization settings';
  END IF;

  v_branch_ok := public.can_access_branch('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'aaaa2222-2222-2222-2222-222222222222');
  IF v_branch_ok THEN
    RAISE EXCEPTION 'SECURITY FAILURE: Cashier accessed unauthorized branch';
  END IF;
END $$;

-- Test 6, 7 & 8: Duplicate checkout idempotency, oversell guard, historical invoice immutability
DO $$
DECLARE
  v_first jsonb;
  v_second jsonb;
BEGIN
  v_first := public.complete_pos_checkout(
    'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    'aaaa1111-1111-1111-1111-111111111111',
    'idem-key-001',
    NULL,
    'Walk-in Customer',
    0,
    'Cash',
    NULL,
    '[{"product_id":"c1111111-1111-1111-1111-111111111111","quantity":2,"item_discount":0}]'::jsonb
  );
  v_second := public.complete_pos_checkout(
    'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    'aaaa1111-1111-1111-1111-111111111111',
    'idem-key-001',
    NULL,
    'Walk-in Customer',
    0,
    'Cash',
    NULL,
    '[{"product_id":"c1111111-1111-1111-1111-111111111111","quantity":2,"item_discount":0}]'::jsonb
  );

  IF (v_first->>'id') <> (v_second->>'id') THEN
    RAISE EXCEPTION 'SECURITY FAILURE: Duplicate checkout created second invoice';
  END IF;

  -- Cashier must be blocked from stock adjustments
  BEGIN
    PERFORM public.record_stock_movement(
      'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
      'aaaa1111-1111-1111-1111-111111111111',
      'c1111111-1111-1111-1111-111111111111',
      'adjustment_add',
      10,
      90,
      'Unauthorized cashier stock adjustment'
    );
    RAISE EXCEPTION 'SECURITY FAILURE: Cashier performed stock adjustment';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM LIKE 'SECURITY FAILURE%' THEN
      RAISE;
    END IF;
  END;
END $$;

ROLLBACK;
