-- SmartMart POS — Seed Data for Roles, Permissions, and Multi-Tenant Isolation Demo
INSERT INTO public.roles (key, label, description) VALUES
  ('super_admin', 'Super Admin', 'Platform-wide administration & subscriptions'),
  ('business_owner', 'Business Owner', 'Full tenant access across own organization'),
  ('manager', 'Store Manager', 'Inventory, products, sales monitoring & refunds'),
  ('cashier', 'Cashier', 'POS billing, customer lookup & own sales')
ON CONFLICT (key) DO NOTHING;

INSERT INTO public.permissions (key, description) VALUES
  ('billing:create', 'Create POS invoices'),
  ('products:read', 'Read product catalog'),
  ('products:write', 'Create, edit, archive products'),
  ('inventory:read', 'View branch inventory & ledger'),
  ('inventory:adjust', 'Record stock additions/deductions'),
  ('sales:read_all', 'View all branch invoices'),
  ('sales:refund', 'Process returns and refunds'),
  ('sales:cancel', 'Authorize invoice cancellations'),
  ('employees:manage', 'Manage staff accounts & roles'),
  ('settings:manage', 'Manage organization & tax settings')
ON CONFLICT (key) DO NOTHING;

INSERT INTO public.role_permissions (role_key, permission_key) VALUES
  ('business_owner', 'billing:create'),
  ('business_owner', 'products:read'),
  ('business_owner', 'products:write'),
  ('business_owner', 'inventory:read'),
  ('business_owner', 'inventory:adjust'),
  ('business_owner', 'sales:read_all'),
  ('business_owner', 'sales:refund'),
  ('business_owner', 'sales:cancel'),
  ('business_owner', 'employees:manage'),
  ('business_owner', 'settings:manage'),
  ('manager', 'billing:create'),
  ('manager', 'products:read'),
  ('manager', 'products:write'),
  ('manager', 'inventory:read'),
  ('manager', 'inventory:adjust'),
  ('manager', 'sales:read_all'),
  ('manager', 'sales:refund'),
  ('manager', 'sales:cancel'),
  ('cashier', 'billing:create'),
  ('cashier', 'products:read')
ON CONFLICT DO NOTHING;
