import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import type {
  AuditLogEntry,
  BranchInfo,
  BusinessSettings,
  Customer,
  EmployeeAccount,
  Product,
  RefundRecord,
  Sale,
  StockMovement,
  SubscriptionEntitlement,
  UserRole,
} from '../types/pos'
import {
  useDemoStore,
  type CheckoutInput,
  type ProductUpsertInput,
  type RefundInput,
  type StockAdjustmentInput,
} from './demo/DemoStoreContext'
import { useAuth } from '../features/auth/AuthContext'
import { isSupabaseConfigured, supabase } from './supabase/client'
import {
  createRemoteCustomer,
  executeTransactionalCheckout,
  fetchCurrentMembership,
  fetchPosSnapshot,
  processRemoteRefund,
  recordRemoteStockMovement,
  toRemoteCheckoutItems,
  updateRemoteSettings,
  upsertRemoteProduct,
} from './supabase/supabaseRepository'
import { INITIAL_BUSINESS_SETTINGS, INITIAL_SUBSCRIPTION } from './demo/demoData'

export interface PosStoreContextValue {
  isDemoMode: boolean
  isLoading: boolean
  activeRole: UserRole
  activeActor: EmployeeAccount
  setActiveRole: (role: UserRole) => void
  branches: BranchInfo[]
  activeBranch: BranchInfo
  setActiveBranchId: (branchId: string) => void
  addBranch: (input: Omit<BranchInfo, 'id'>) => Promise<void>
  products: Product[]
  sales: Sale[]
  refunds: RefundRecord[]
  movements: StockMovement[]
  customers: Customer[]
  employees: EmployeeAccount[]
  settings: BusinessSettings
  subscription: SubscriptionEntitlement
  auditLogs: AuditLogEntry[]
  lowStockProducts: Product[]
  todayRevenue: number
  totalOrdersCount: number
  completeSale: (input: CheckoutInput) => Promise<Sale>
  upsertProduct: (input: ProductUpsertInput) => Promise<Product | string>
  bulkImportProducts: (items: ProductUpsertInput[]) => Promise<number>
  archiveOrDeleteProduct: (productId: string) => Promise<'archived' | 'deleted'>
  restoreProduct: (productId: string) => Promise<void>
  recordStockAdjustment: (input: StockAdjustmentInput) => Promise<StockMovement | unknown>
  addCustomer: (input: { name: string; phone: string; email?: string; address?: string }) => Promise<Customer>
  processSaleRefundOrCancel: (input: RefundInput) => Promise<RefundRecord | unknown>
  upsertEmployee: (input: Omit<EmployeeAccount, 'id' | 'lastActiveAt'> & { id?: string }) => Promise<void>
  updateSettings: (next: BusinessSettings) => Promise<void>
}

const PosStoreContext = createContext<PosStoreContextValue | null>(null)

/**
 * Unified data store switching seamlessly between Demonstration Mode (in-memory)
 * and Live Supabase Mode (TanStack Query + PostgreSQL RLS + Transactional RPCs).
 */
export function PosStoreProvider({ children }: { children: ReactNode }) {
  const demo = useDemoStore()
  const { user, session } = useAuth()
  const queryClient = useQueryClient()
  const [selectedBranchId, setSelectedBranchId] = useState<string>('')

  const remoteEnabled = isSupabaseConfigured && Boolean(user && !user.isDemo)
  const userMeta = session?.user?.user_metadata as Record<string, string | undefined> | undefined
  const storeNameHint =
    userMeta?.store_name ||
    (user?.name ? `${user.name}'s Supermarket` : 'SmartMart Store')

  const membershipQuery = useQuery({
    queryKey: ['membership', user?.id],
    queryFn: () => fetchCurrentMembership(user!.id, storeNameHint),
    enabled: remoteEnabled && Boolean(user?.id),
  })

  const organizationId = membershipQuery.data?.organizationId ?? user?.organizationId ?? ''
  const activeBranchId =
    selectedBranchId || membershipQuery.data?.branchIds[0] || user?.branchId || ''

  const snapshotQuery = useQuery({
    queryKey: ['pos-snapshot', organizationId, activeBranchId],
    queryFn: () => fetchPosSnapshot({ organizationId, branchId: activeBranchId || undefined }),
    enabled: remoteEnabled && Boolean(organizationId),
  })

  const invalidateRemote = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: ['pos-snapshot', organizationId] })
  }, [queryClient, organizationId])

  const value = useMemo<PosStoreContextValue>(() => {
    if (!remoteEnabled) {
      return {
        isDemoMode: true,
        isLoading: false,
        activeRole: demo.activeRole,
        activeActor: demo.activeActor,
        setActiveRole: demo.setActiveRole,
        branches: demo.branches,
        activeBranch: demo.activeBranch,
        setActiveBranchId: demo.setActiveBranchId,
        addBranch: async (input) => {
          demo.addBranch(input)
        },
        products: demo.products,
        sales: demo.sales,
        refunds: demo.refunds,
        movements: demo.movements,
        customers: demo.customers,
        employees: demo.employees,
        settings: demo.settings,
        subscription: demo.subscription,
        auditLogs: demo.auditLogs,
        lowStockProducts: demo.lowStockProducts,
        todayRevenue: demo.todayRevenue,
        totalOrdersCount: demo.totalOrdersCount,
        completeSale: async (input) => demo.completeDemoSale(input),
        upsertProduct: async (input) => demo.upsertProduct(input),
        bulkImportProducts: async (items) => demo.bulkImportProducts(items),
        archiveOrDeleteProduct: async (id) => demo.archiveOrDeleteProduct(id),
        restoreProduct: async (id) => demo.restoreProduct(id),
        recordStockAdjustment: async (input) => demo.recordStockAdjustment(input),
        addCustomer: async (input) => demo.addCustomer(input),
        processSaleRefundOrCancel: async (input) => demo.processSaleRefundOrCancel(input),
        upsertEmployee: async (input) => demo.upsertEmployee(input),
        updateSettings: async (next) => demo.updateSettings(next),
      }
    }

    const snap = snapshotQuery.data
    const branches = snap?.branches.length ? snap.branches : demo.branches
    const activeBranch = branches.find((b) => b.id === activeBranchId) ?? branches[0]
    const products = snap?.products ?? []
    const sales = snap?.sales ?? []
    const lowStockProducts = products
      .filter((p) => p.active && p.stock <= p.minStock)
      .sort((a, b) => a.stock - b.stock)
    const todayRevenue = sales
      .filter((s) => s.status !== 'Cancelled')
      .reduce((sum, s) => sum + s.total, 0)

    const remoteRole = membershipQuery.data?.role ?? user?.role ?? 'cashier'
    const remoteActor: EmployeeAccount = {
      id: user!.id,
      name: user!.name,
      email: user!.email,
      role: remoteRole,
      branchIds: membershipQuery.data?.branchIds ?? [],
      active: true,
      lastActiveAt: new Date().toISOString(),
    }

    return {
      isDemoMode: false,
      isLoading: membershipQuery.isLoading || snapshotQuery.isLoading,
      activeRole: remoteRole,
      activeActor: remoteActor,
      setActiveRole: () => {
        // Role switching is disabled in live Supabase mode; roles are enforced by PostgreSQL memberships.
      },
      branches,
      activeBranch,
      setActiveBranchId: setSelectedBranchId,
      addBranch: async (input) => {
        if (!supabase) throw new Error('Supabase client missing')
        const { error } = await supabase.from('branches').insert({
          organization_id: organizationId,
          name: input.name,
          code: input.code,
          address: input.address,
          city: input.city,
          phone: input.phone,
          active: true,
        })
        if (error) throw new Error(error.message)
        await invalidateRemote()
      },
      products,
      sales,
      refunds: snap?.refunds ?? [],
      movements: snap?.movements ?? [],
      customers: snap?.customers ?? [],
      employees: snap?.employees ?? [remoteActor],
      settings: snap?.settings ?? { ...INITIAL_BUSINESS_SETTINGS, organizationId },
      subscription: snap?.subscription ?? INITIAL_SUBSCRIPTION,
      auditLogs: snap?.auditLogs ?? [],
      lowStockProducts,
      todayRevenue,
      totalOrdersCount: sales.length,
      completeSale: async (input) => {
        const result = await executeTransactionalCheckout({
          organizationId,
          branchId: activeBranch.id,
          idempotencyKey: input.idempotencyKey,
          customerId: input.customerId,
          customerName: input.customerName,
          billDiscount: input.billDiscount,
          paymentMethod: input.paymentMethod,
          splitDetails: input.splitDetails,
          items: toRemoteCheckoutItems(input.cart),
        })
        await invalidateRemote()
        return result
      },
      upsertProduct: async (input) => {
        const id = await upsertRemoteProduct({
          organizationId,
          branchId: activeBranch.id,
          product: input,
        })
        await invalidateRemote()
        return id
      },
      bulkImportProducts: async (items) => {
        for (const item of items) {
          await upsertRemoteProduct({ organizationId, branchId: activeBranch.id, product: item })
        }
        await invalidateRemote()
        return items.length
      },
      archiveOrDeleteProduct: async (productId) => {
        if (!supabase) throw new Error('Supabase client missing')
        const { error } = await supabase
          .from('products')
          .update({ active: false })
          .eq('id', productId)
          .eq('organization_id', organizationId)
        if (error) throw new Error(error.message)
        await invalidateRemote()
        return 'archived'
      },
      restoreProduct: async (productId) => {
        if (!supabase) throw new Error('Supabase client missing')
        const { error } = await supabase
          .from('products')
          .update({ active: true })
          .eq('id', productId)
          .eq('organization_id', organizationId)
        if (error) throw new Error(error.message)
        await invalidateRemote()
      },
      recordStockAdjustment: async (input) => {
        const res = await recordRemoteStockMovement({
          organizationId,
          branchId: activeBranch.id,
          productId: input.productId,
          type: input.type,
          quantity: input.quantity,
          unitCost: input.unitCost,
          reason: input.reason,
        })
        await invalidateRemote()
        return res
      },
      addCustomer: async (input) => {
        const customer = await createRemoteCustomer({ organizationId, ...input })
        await invalidateRemote()
        return customer
      },
      processSaleRefundOrCancel: async (input) => {
        const res = await processRemoteRefund({ organizationId, ...input })
        await invalidateRemote()
        return res
      },
      upsertEmployee: async () => {
        throw new Error('Staff invitations in live mode require an authenticated Supabase Edge Function.')
      },
      updateSettings: async (next) => {
        await updateRemoteSettings(next)
        await invalidateRemote()
      },
    }
  }, [
    remoteEnabled,
    demo,
    snapshotQuery.data,
    snapshotQuery.isLoading,
    membershipQuery.data,
    membershipQuery.isLoading,
    user,
    organizationId,
    activeBranchId,
    invalidateRemote,
  ])

  return <PosStoreContext.Provider value={value}>{children}</PosStoreContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function usePosStore(): PosStoreContextValue {
  const ctx = useContext(PosStoreContext)
  if (!ctx) throw new Error('usePosStore must be used within PosStoreProvider')
  return ctx
}
