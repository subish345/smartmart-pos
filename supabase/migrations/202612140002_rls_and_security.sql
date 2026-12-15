-- SmartMart POS — Row Level Security & Non-Recursive Tenant/Branch Helpers
-- Migration 0002: Enable RLS across all tenant-owned tables and enforce RBAC

-- Security Definer Helpers (fixed search_path to prevent search_path hijacking & avoid recursive RLS)
CREATE OR REPLACE FUNCTION public.is_org_member(p_org_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.memberships m
    WHERE m.organization_id = p_org_id
      AND m.user_id = auth.uid()
      AND m.active = true
  );
$$;

CREATE OR REPLACE FUNCTION public.has_org_role(p_org_id uuid, p_roles text[])
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.memberships m
    WHERE m.organization_id = p_org_id
      AND m.user_id = auth.uid()
      AND m.active = true
      AND m.role_key = ANY (p_roles)
  );
$$;

CREATE OR REPLACE FUNCTION public.can_access_branch(p_org_id uuid, p_branch_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.memberships m
    WHERE m.organization_id = p_org_id
      AND m.user_id = auth.uid()
      AND m.active = true
      AND (m.all_branches = true OR p_branch_id = ANY (m.branch_ids))
  );
$$;

-- Enable RLS on all tables including static role/permission lookup tables
ALTER TABLE public.roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.role_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.branches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.suppliers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchase_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sales ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sale_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.refunds ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- Lookup tables: authenticated users can read; no direct client writes
CREATE POLICY roles_read_authenticated ON public.roles
  FOR SELECT TO authenticated USING (true);
CREATE POLICY permissions_read_authenticated ON public.permissions
  FOR SELECT TO authenticated USING (true);
CREATE POLICY role_permissions_read_authenticated ON public.role_permissions
  FOR SELECT TO authenticated USING (true);

-- Profiles: users read/update only their own profile
CREATE POLICY profiles_select_own ON public.profiles
  FOR SELECT USING (id = auth.uid());
CREATE POLICY profiles_update_own ON public.profiles
  FOR UPDATE USING (id = auth.uid()) WITH CHECK (id = auth.uid());

-- Organizations: members can read; only owners/super_admin can update
CREATE POLICY org_select_member ON public.organizations
  FOR SELECT USING (public.is_org_member(id));
CREATE POLICY org_update_owner ON public.organizations
  FOR UPDATE USING (public.has_org_role(id, ARRAY['business_owner', 'super_admin']))
  WITH CHECK (public.has_org_role(id, ARRAY['business_owner', 'super_admin']));

-- Branches: members read authorized branches; owners manage branches
CREATE POLICY branches_select_authorized ON public.branches
  FOR SELECT USING (public.can_access_branch(organization_id, id));
CREATE POLICY branches_manage_owner ON public.branches
  FOR ALL USING (public.has_org_role(organization_id, ARRAY['business_owner', 'super_admin']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['business_owner', 'super_admin']));

-- Memberships: users can view own membership or owners can manage org staff
CREATE POLICY memberships_select_self_or_owner ON public.memberships
  FOR SELECT USING (
    user_id = auth.uid()
    OR public.has_org_role(organization_id, ARRAY['business_owner', 'super_admin'])
  );
CREATE POLICY memberships_manage_owner ON public.memberships
  FOR ALL USING (public.has_org_role(organization_id, ARRAY['business_owner', 'super_admin']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['business_owner', 'super_admin']));

-- Subscriptions: owner/super_admin read; super_admin write
CREATE POLICY subscriptions_select_owner ON public.subscriptions
  FOR SELECT USING (public.has_org_role(organization_id, ARRAY['business_owner', 'super_admin']));
CREATE POLICY subscriptions_manage_super_admin ON public.subscriptions
  FOR ALL USING (public.has_org_role(organization_id, ARRAY['super_admin']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['super_admin']));

-- Categories & Products: all org members read; managers+ write
CREATE POLICY categories_select_member ON public.categories
  FOR SELECT USING (public.is_org_member(organization_id));
CREATE POLICY categories_write_manager ON public.categories
  FOR ALL USING (public.has_org_role(organization_id, ARRAY['manager', 'business_owner', 'super_admin']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['manager', 'business_owner', 'super_admin']));

CREATE POLICY products_select_member ON public.products
  FOR SELECT USING (public.is_org_member(organization_id));
CREATE POLICY products_write_manager ON public.products
  FOR ALL USING (public.has_org_role(organization_id, ARRAY['manager', 'business_owner', 'super_admin']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['manager', 'business_owner', 'super_admin']));

-- Customers: all org members read/insert; managers+ update/delete
CREATE POLICY customers_select_member ON public.customers
  FOR SELECT USING (public.is_org_member(organization_id));
CREATE POLICY customers_insert_member ON public.customers
  FOR INSERT WITH CHECK (public.is_org_member(organization_id));
CREATE POLICY customers_update_manager ON public.customers
  FOR UPDATE USING (public.has_org_role(organization_id, ARRAY['manager', 'business_owner', 'super_admin']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['manager', 'business_owner', 'super_admin']));

-- Inventory & Stock Movements: branch-scoped read; direct mutations restricted to RPCs/managers+
CREATE POLICY inventory_select_branch ON public.inventory
  FOR SELECT USING (public.can_access_branch(organization_id, branch_id));
CREATE POLICY inventory_manage_manager ON public.inventory
  FOR ALL USING (
    public.can_access_branch(organization_id, branch_id)
    AND public.has_org_role(organization_id, ARRAY['manager', 'business_owner', 'super_admin'])
  )
  WITH CHECK (
    public.can_access_branch(organization_id, branch_id)
    AND public.has_org_role(organization_id, ARRAY['manager', 'business_owner', 'super_admin'])
  );

CREATE POLICY stock_movements_select_branch ON public.stock_movements
  FOR SELECT USING (public.can_access_branch(organization_id, branch_id));
CREATE POLICY stock_movements_insert_manager ON public.stock_movements
  FOR INSERT WITH CHECK (
    public.can_access_branch(organization_id, branch_id)
    AND public.has_org_role(organization_id, ARRAY['manager', 'business_owner', 'super_admin'])
  );

-- Suppliers, Purchases, Purchase Items, Expenses: managers+ only
CREATE POLICY suppliers_manager ON public.suppliers
  FOR ALL USING (public.has_org_role(organization_id, ARRAY['manager', 'business_owner', 'super_admin']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['manager', 'business_owner', 'super_admin']));

CREATE POLICY purchases_manager ON public.purchases
  FOR ALL USING (
    public.can_access_branch(organization_id, branch_id)
    AND public.has_org_role(organization_id, ARRAY['manager', 'business_owner', 'super_admin'])
  )
  WITH CHECK (
    public.can_access_branch(organization_id, branch_id)
    AND public.has_org_role(organization_id, ARRAY['manager', 'business_owner', 'super_admin'])
  );

CREATE POLICY purchase_items_manager ON public.purchase_items
  FOR ALL USING (public.has_org_role(organization_id, ARRAY['manager', 'business_owner', 'super_admin']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['manager', 'business_owner', 'super_admin']));

CREATE POLICY expenses_owner ON public.expenses
  FOR ALL USING (public.has_org_role(organization_id, ARRAY['business_owner', 'super_admin']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['business_owner', 'super_admin']));

-- Sales, Sale Items, Payments, Refunds:
-- Cashiers see own branch sales; Managers+ see all authorized branch sales.
-- Writes go through transactional SECURITY DEFINER RPCs (no direct client UPDATE/DELETE on completed sales).
CREATE POLICY sales_select_scoped ON public.sales
  FOR SELECT USING (
    public.can_access_branch(organization_id, branch_id)
    AND (
      cashier_id = auth.uid()
      OR public.has_org_role(organization_id, ARRAY['manager', 'business_owner', 'super_admin'])
    )
  );

CREATE POLICY sale_items_select_via_sale ON public.sale_items
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.sales s
      WHERE s.id = sale_items.sale_id
        AND public.can_access_branch(s.organization_id, s.branch_id)
        AND (
          s.cashier_id = auth.uid()
          OR public.has_org_role(s.organization_id, ARRAY['manager', 'business_owner', 'super_admin'])
        )
    )
  );

CREATE POLICY payments_select_via_sale ON public.payments
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.sales s
      WHERE s.id = payments.sale_id
        AND public.can_access_branch(s.organization_id, s.branch_id)
    )
  );

CREATE POLICY refunds_select_manager ON public.refunds
  FOR SELECT USING (public.has_org_role(organization_id, ARRAY['manager', 'business_owner', 'super_admin']));

-- Audit Logs: read-only for business_owner / super_admin; no direct client writes
CREATE POLICY audit_logs_select_owner ON public.audit_logs
  FOR SELECT USING (public.has_org_role(organization_id, ARRAY['business_owner', 'super_admin']));
