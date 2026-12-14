import type { UserRole } from '../types/pos'

export type AppPermission =
  | 'billing:create'
  | 'products:read'
  | 'products:write'
  | 'inventory:read'
  | 'inventory:adjust'
  | 'customers:read'
  | 'customers:write'
  | 'sales:read_all'
  | 'sales:refund'
  | 'sales:cancel'
  | 'reports:basic'
  | 'reports:financial'
  | 'employees:manage'
  | 'settings:manage'
  | 'subscription:manage'

const ROLE_PERMISSIONS: Record<UserRole, ReadonlySet<AppPermission>> = {
  super_admin: new Set<AppPermission>([
    'billing:create',
    'products:read',
    'products:write',
    'inventory:read',
    'inventory:adjust',
    'customers:read',
    'customers:write',
    'sales:read_all',
    'sales:refund',
    'sales:cancel',
    'reports:basic',
    'reports:financial',
    'employees:manage',
    'settings:manage',
    'subscription:manage',
  ]),
  business_owner: new Set<AppPermission>([
    'billing:create',
    'products:read',
    'products:write',
    'inventory:read',
    'inventory:adjust',
    'customers:read',
    'customers:write',
    'sales:read_all',
    'sales:refund',
    'sales:cancel',
    'reports:basic',
    'reports:financial',
    'employees:manage',
    'settings:manage',
    'subscription:manage',
  ]),
  manager: new Set<AppPermission>([
    'billing:create',
    'products:read',
    'products:write',
    'inventory:read',
    'inventory:adjust',
    'customers:read',
    'customers:write',
    'sales:read_all',
    'sales:refund',
    'sales:cancel',
    'reports:basic',
  ]),
  cashier: new Set<AppPermission>([
    'billing:create',
    'products:read',
    'customers:read',
    'customers:write',
  ]),
}

/** Evaluate client-side role capability (mirrored and enforced on the Supabase backend). */
export function hasPermission(role: UserRole, permission: AppPermission): boolean {
  return ROLE_PERMISSIONS[role].has(permission)
}

export function getRoleLabel(role: UserRole): string {
  switch (role) {
    case 'super_admin':
      return 'Super Admin'
    case 'business_owner':
      return 'Business Owner'
    case 'manager':
      return 'Store Manager'
    case 'cashier':
      return 'Cashier'
  }
}

export function getRolePermissionsList(role: UserRole): AppPermission[] {
  return Array.from(ROLE_PERMISSIONS[role])
}
