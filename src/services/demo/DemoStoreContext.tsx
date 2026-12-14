import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react'
import type {
  AuditLogEntry,
  BranchInfo,
  BusinessSettings,
  CartItem,
  Customer,
  EmployeeAccount,
  PaymentMethod,
  Product,
  RefundRecord,
  Sale,
  SplitPaymentDetails,
  StockMovement,
  StockMovementType,
  SubscriptionEntitlement,
  UserRole,
} from '../../types/pos'
import {
  INITIAL_AUDIT_LOGS,
  INITIAL_BUSINESS_SETTINGS,
  INITIAL_DEMO_BRANCHES,
  INITIAL_DEMO_CUSTOMERS,
  INITIAL_DEMO_PRODUCTS,
  INITIAL_DEMO_SALES,
  INITIAL_EMPLOYEES,
  INITIAL_STOCK_MOVEMENTS,
  INITIAL_SUBSCRIPTION,
} from './demoData'
import { calculateCartTotals } from '../../utils/tax'
import { roundCurrency } from '../../utils/currency'
import { hasPermission } from '../permissions'

export interface CheckoutInput {
  idempotencyKey: string
  cart: CartItem[]
  customerId?: string
  customerName: string
  billDiscount: number
  paymentMethod: PaymentMethod
  splitDetails?: SplitPaymentDetails
}

export interface ProductUpsertInput {
  id?: string
  sku: string
  barcode: string
  name: string
  description?: string
  category: string
  brand?: string
  unit: string
  purchasePrice: number
  price: number
  taxRate: number
  taxMode: 'exclusive' | 'inclusive'
  minStock: number
  initialStock?: number
  active: boolean
}

export interface StockAdjustmentInput {
  productId: string
  type: Exclude<StockMovementType, 'sale'>
  quantity: number
  unitCost?: number
  reason: string
}

export interface RefundInput {
  saleId: string
  reason: string
  refundAmount: number
  restockItems: boolean
  mode: 'refund' | 'cancel'
}

interface DemoStoreContextValue {
  activeRole: UserRole
  activeActor: EmployeeAccount
  setActiveRole: (role: UserRole) => void
  branches: BranchInfo[]
  activeBranch: BranchInfo
  setActiveBranchId: (branchId: string) => void
  addBranch: (input: Omit<BranchInfo, 'id'>) => void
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
  completeDemoSale: (input: CheckoutInput) => Sale
  upsertProduct: (input: ProductUpsertInput) => Product
  bulkImportProducts: (items: ProductUpsertInput[]) => number
  archiveOrDeleteProduct: (productId: string) => 'archived' | 'deleted'
  restoreProduct: (productId: string) => void
  recordStockAdjustment: (input: StockAdjustmentInput) => StockMovement
  addCustomer: (input: { name: string; phone: string; email?: string; address?: string }) => Customer
  processSaleRefundOrCancel: (input: RefundInput) => RefundRecord
  upsertEmployee: (input: Omit<EmployeeAccount, 'id' | 'lastActiveAt'> & { id?: string }) => void
  updateSettings: (next: BusinessSettings) => void
}

const DemoStoreContext = createContext<DemoStoreContextValue | null>(null)

const BASE_DEMO_REVENUE = 48250
const BASE_DEMO_ORDERS = 186

function makeId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
}

/**
 * In-memory demonstration store shared across all SmartMart POS modules.
 * Enforces RBAC, stock movement ledgering, and invoice immutability in Demo Mode.
 */
export function DemoStoreProvider({ children }: { children: ReactNode }) {
  const [activeRole, setActiveRoleState] = useState<UserRole>('business_owner')
  const [branches, setBranches] = useState<BranchInfo[]>(INITIAL_DEMO_BRANCHES)
  const [activeBranchId, setActiveBranchId] = useState<string>(INITIAL_DEMO_BRANCHES[0].id)
  const [rawProducts, setRawProducts] = useState<Product[]>(INITIAL_DEMO_PRODUCTS)
  const [sales, setSales] = useState<Sale[]>(INITIAL_DEMO_SALES)
  const [refunds, setRefunds] = useState<RefundRecord[]>([])
  const [movements, setMovements] = useState<StockMovement[]>(INITIAL_STOCK_MOVEMENTS)
  const [customers, setCustomers] = useState<Customer[]>(INITIAL_DEMO_CUSTOMERS)
  const [employees, setEmployees] = useState<EmployeeAccount[]>(INITIAL_EMPLOYEES)
  const [settings, setSettings] = useState<BusinessSettings>(INITIAL_BUSINESS_SETTINGS)
  const [subscription] = useState<SubscriptionEntitlement>(INITIAL_SUBSCRIPTION)
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>(INITIAL_AUDIT_LOGS)
  const [sessionRevenueDelta, setSessionRevenueDelta] = useState(0)
  const [sessionOrdersDelta, setSessionOrdersDelta] = useState(0)
  const processedKeysRef = useRef<Map<string, Sale>>(new Map())

  const activeBranch = useMemo(
    () => branches.find((b) => b.id === activeBranchId) ?? branches[0],
    [branches, activeBranchId],
  )

  const activeActor = useMemo(
    () => employees.find((e) => e.role === activeRole && e.active) ?? employees[0],
    [employees, activeRole],
  )

  // Project branch-specific stock onto each product so all views read consistent branch stock
  const products = useMemo<Product[]>(
    () =>
      rawProducts.map((p) => ({
        ...p,
        stock: p.branchStock?.[activeBranch.id] ?? p.stock,
      })),
    [rawProducts, activeBranch.id],
  )

  const lowStockProducts = useMemo(
    () => products.filter((p) => p.active && p.stock <= p.minStock).sort((a, b) => a.stock - b.stock),
    [products],
  )

  const appendAudit = useCallback(
    (action: string, entityType: string, entityId: string, summary: string) => {
      setAuditLogs((prev) => [
        {
          id: makeId('audit'),
          action,
          actorName: activeActor.name,
          actorRole: activeRole,
          entityType,
          entityId,
          summary,
          createdAt: new Date().toISOString(),
        },
        ...prev,
      ])
    },
    [activeActor.name, activeRole],
  )

  const setActiveRole = useCallback((role: UserRole) => {
    setActiveRoleState(role)
  }, [])

  const completeDemoSale = useCallback(
    ({
      idempotencyKey,
      cart,
      customerId,
      customerName,
      billDiscount,
      paymentMethod,
      splitDetails,
    }: CheckoutInput): Sale => {
      const existing = processedKeysRef.current.get(idempotencyKey)
      if (existing) {
        return existing
      }

      if (cart.length === 0) {
        throw new Error('Cannot complete checkout with an empty cart.')
      }

      for (const item of cart) {
        const catalogProduct = products.find((p) => p.id === item.id)
        if (!catalogProduct || !catalogProduct.active) {
          throw new Error(`Product ${item.name} is unavailable.`)
        }
        if (item.quantity <= 0) {
          throw new Error(`Invalid quantity for ${item.name}.`)
        }
        if (!settings.allowNegativeStock && item.quantity > catalogProduct.stock) {
          throw new Error(`Insufficient stock for ${item.name}.`)
        }
      }

      const totals = calculateCartTotals(cart, {
        billDiscount,
        enableIgst: settings.enableIgst,
        enableRounding: settings.enableRounding,
      })

      const invoiceNumber = `INV-${Date.now().toString().slice(-6)}`
      const saleId = makeId('sale')
      const now = new Date().toISOString()

      const newMovements: StockMovement[] = []
      const nextProducts = rawProducts.map((product) => {
        const sold = cart.find((item) => item.id === product.id)
        if (!sold) return product
        const currentBranchStock = product.branchStock?.[activeBranch.id] ?? product.stock
        const nextBranchStock = settings.allowNegativeStock
          ? currentBranchStock - sold.quantity
          : Math.max(0, currentBranchStock - sold.quantity)

        newMovements.push({
          id: makeId('mov'),
          productId: product.id,
          productName: product.name,
          sku: product.sku,
          branchId: activeBranch.id,
          branchName: activeBranch.name,
          type: 'sale',
          quantityDelta: -sold.quantity,
          previousStock: currentBranchStock,
          newStock: nextBranchStock,
          unitCost: product.purchasePrice,
          reason: `POS Sale ${invoiceNumber}`,
          referenceId: saleId,
          performedBy: `${activeActor.name} (${activeRole})`,
          createdAt: now,
          isDemo: true,
        })

        return {
          ...product,
          stock: nextBranchStock,
          branchStock: {
            ...(product.branchStock ?? {}),
            [activeBranch.id]: nextBranchStock,
          },
        }
      })

      setRawProducts(nextProducts)

      if (newMovements.length > 0) {
        setMovements((prev) => [...newMovements, ...prev])
      }

      if (customerId) {
        const earnedPoints = Math.floor(totals.grandTotal / 100)
        setCustomers((prev) =>
          prev.map((c) =>
            c.id === customerId
              ? {
                  ...c,
                  loyaltyPoints: c.loyaltyPoints + earnedPoints,
                  totalPurchases: roundCurrency(c.totalPurchases + totals.grandTotal),
                  ordersCount: c.ordersCount + 1,
                }
              : c,
          ),
        )
      }

      const sale: Sale = {
        id: saleId,
        idempotencyKey,
        invoiceNumber,
        customerId,
        customerName: customerName.trim() || 'Walk-in Customer',
        items: totals.itemSnapshots,
        subtotal: totals.subtotal,
        discount: totals.itemDiscountTotal + totals.billDiscount,
        tax: totals.taxTotal,
        cgst: totals.cgstTotal,
        sgst: totals.sgstTotal,
        igst: totals.igstTotal,
        roundingAdjustment: totals.roundingAdjustment,
        total: totals.grandTotal,
        paymentMethod,
        splitDetails,
        status: 'Completed',
        cashierId: activeActor.id,
        cashierName: activeActor.name,
        branchId: activeBranch.id,
        branchName: activeBranch.name,
        createdAt: now,
        isDemo: true,
      }

      processedKeysRef.current.set(idempotencyKey, sale)
      setSales((current) => [sale, ...current])
      setSessionRevenueDelta((prev) => roundCurrency(prev + totals.grandTotal))
      setSessionOrdersDelta((prev) => prev + 1)
      appendAudit('SALE_COMPLETED', 'sale', saleId, `Completed ${invoiceNumber} for ₹${totals.grandTotal}`)

      return sale
    },
    [
      rawProducts,
      products,
      settings.allowNegativeStock,
      settings.enableIgst,
      settings.enableRounding,
      activeBranch,
      activeActor,
      activeRole,
      appendAudit,
    ],
  )

  const upsertProduct = useCallback(
    (input: ProductUpsertInput): Product => {
      if (!hasPermission(activeRole, 'products:write')) {
        throw new Error('Permission denied: only Managers or Owners can modify products.')
      }

      if (input.id) {
        let updated: Product | undefined
        setRawProducts((prev) =>
          prev.map((p) => {
            if (p.id !== input.id) return p
            updated = {
              ...p,
              sku: input.sku,
              barcode: input.barcode,
              name: input.name,
              description: input.description,
              category: input.category,
              brand: input.brand,
              unit: input.unit,
              purchasePrice: input.purchasePrice,
              price: input.price,
              taxRate: input.taxRate,
              taxMode: input.taxMode,
              minStock: input.minStock,
              active: input.active,
            }
            return updated
          }),
        )
        appendAudit('PRODUCT_UPDATED', 'product', input.id, `Updated ${input.name} (₹${input.price})`)
        return updated ?? products.find((p) => p.id === input.id)!
      }

      const initialQty = Math.max(0, input.initialStock ?? 0)
      const created: Product = {
        id: makeId('prod'),
        sku: input.sku,
        barcode: input.barcode,
        name: input.name,
        description: input.description,
        category: input.category,
        brand: input.brand,
        unit: input.unit,
        purchasePrice: input.purchasePrice,
        price: input.price,
        taxRate: input.taxRate,
        taxMode: input.taxMode,
        minStock: input.minStock,
        stock: initialQty,
        branchStock: Object.fromEntries(
          branches.map((b) => [b.id, b.id === activeBranch.id ? initialQty : 0]),
        ),
        active: input.active,
      }

      setRawProducts((prev) => [created, ...prev])
      if (initialQty > 0) {
        setMovements((prev) => [
          {
            id: makeId('mov'),
            productId: created.id,
            productName: created.name,
            sku: created.sku,
            branchId: activeBranch.id,
            branchName: activeBranch.name,
            type: 'purchase',
            quantityDelta: initialQty,
            previousStock: 0,
            newStock: initialQty,
            unitCost: created.purchasePrice,
            reason: 'Initial opening stock on product creation',
            performedBy: `${activeActor.name} (${activeRole})`,
            createdAt: new Date().toISOString(),
            isDemo: true,
          },
          ...prev,
        ])
      }
      appendAudit('PRODUCT_CREATED', 'product', created.id, `Created product ${created.name} (${created.sku})`)
      return created
    },
    [activeRole, activeActor.name, activeBranch, branches, products, appendAudit],
  )

  const bulkImportProducts = useCallback(
    (items: ProductUpsertInput[]): number => {
      if (!hasPermission(activeRole, 'products:write')) {
        throw new Error('Permission denied: only Managers or Owners can bulk import products.')
      }
      let importedCount = 0
      const createdList: Product[] = []
      for (const item of items) {
        const qty = Math.max(0, item.initialStock ?? 0)
        createdList.push({
          id: makeId('prod'),
          sku: item.sku,
          barcode: item.barcode,
          name: item.name,
          description: item.description,
          category: item.category,
          brand: item.brand,
          unit: item.unit,
          purchasePrice: item.purchasePrice,
          price: item.price,
          taxRate: item.taxRate,
          taxMode: item.taxMode,
          minStock: item.minStock,
          stock: qty,
          branchStock: Object.fromEntries(
            branches.map((b) => [b.id, b.id === activeBranch.id ? qty : 0]),
          ),
          active: item.active,
        })
        importedCount += 1
      }
      if (createdList.length > 0) {
        setRawProducts((prev) => [...createdList, ...prev])
        appendAudit('PRODUCTS_BULK_IMPORT', 'product', 'bulk', `Imported ${importedCount} products via CSV`)
      }
      return importedCount
    },
    [activeRole, activeBranch.id, branches, appendAudit],
  )

  const archiveOrDeleteProduct = useCallback(
    (productId: string): 'archived' | 'deleted' => {
      if (!hasPermission(activeRole, 'products:write')) {
        throw new Error('Permission denied: only Managers or Owners can archive products.')
      }

      const referencedInSales = sales.some((sale) =>
        sale.items.some((item) => item.productId === productId),
      )

      if (referencedInSales) {
        setRawProducts((prev) =>
          prev.map((p) => (p.id === productId ? { ...p, active: false } : p)),
        )
        appendAudit('PRODUCT_ARCHIVED', 'product', productId, 'Archived product referenced by historical sales')
        return 'archived'
      }

      setRawProducts((prev) => prev.filter((p) => p.id !== productId))
      appendAudit('PRODUCT_DELETED', 'product', productId, 'Deleted unreferenced product')
      return 'deleted'
    },
    [activeRole, sales, appendAudit],
  )

  const restoreProduct = useCallback(
    (productId: string) => {
      if (!hasPermission(activeRole, 'products:write')) {
        throw new Error('Permission denied.')
      }
      setRawProducts((prev) => prev.map((p) => (p.id === productId ? { ...p, active: true } : p)))
      appendAudit('PRODUCT_RESTORED', 'product', productId, 'Restored archived product to active catalog')
    },
    [activeRole, appendAudit],
  )

  const recordStockAdjustment = useCallback(
    ({ productId, type, quantity, unitCost, reason }: StockAdjustmentInput): StockMovement => {
      if (!hasPermission(activeRole, 'inventory:adjust')) {
        throw new Error('Permission denied: unauthorized stock adjustment attempt.')
      }

      const target = rawProducts.find((p) => p.id === productId)
      if (!target) {
        throw new Error('Product not found.')
      }

      const absQty = Math.abs(Math.floor(quantity))
      if (absQty <= 0) {
        throw new Error('Quantity must be greater than zero.')
      }

      const isAddition = type === 'purchase' || type === 'adjustment_add' || type === 'return'
      const delta = isAddition ? absQty : -absQty
      const currentStock = target.branchStock?.[activeBranch.id] ?? target.stock
      const nextStock = currentStock + delta

      if (!settings.allowNegativeStock && nextStock < 0) {
        throw new Error(
          `Negative stock is disabled. Available stock at ${activeBranch.name}: ${currentStock}.`,
        )
      }

      const movement: StockMovement = {
        id: makeId('mov'),
        productId: target.id,
        productName: target.name,
        sku: target.sku,
        branchId: activeBranch.id,
        branchName: activeBranch.name,
        type,
        quantityDelta: delta,
        previousStock: currentStock,
        newStock: nextStock,
        unitCost: unitCost ?? target.purchasePrice,
        reason: reason.trim() || `${type} ledger entry`,
        performedBy: `${activeActor.name} (${activeRole})`,
        createdAt: new Date().toISOString(),
        isDemo: true,
      }

      setRawProducts((prev) =>
        prev.map((p) =>
          p.id === productId
            ? {
                ...p,
                stock: nextStock,
                branchStock: { ...(p.branchStock ?? {}), [activeBranch.id]: nextStock },
              }
            : p,
        ),
      )
      setMovements((prev) => [movement, ...prev])
      appendAudit(
        'STOCK_ADJUSTMENT',
        'inventory',
        productId,
        `${type}: ${delta > 0 ? `+${delta}` : delta} units for ${target.name} (${activeBranch.code})`,
      )

      return movement
    },
    [activeRole, activeActor.name, activeBranch, rawProducts, settings.allowNegativeStock, appendAudit],
  )

  const addCustomer = useCallback(
    (input: { name: string; phone: string; email?: string; address?: string }): Customer => {
      if (!hasPermission(activeRole, 'customers:write')) {
        throw new Error('Permission denied.')
      }
      const created: Customer = {
        id: makeId('cust'),
        name: input.name.trim(),
        phone: input.phone.trim(),
        email: input.email?.trim() || undefined,
        address: input.address?.trim() || undefined,
        loyaltyPoints: 0,
        totalPurchases: 0,
        ordersCount: 0,
        createdAt: new Date().toISOString(),
      }
      setCustomers((prev) => [created, ...prev])
      appendAudit('CUSTOMER_CREATED', 'customer', created.id, `Registered customer ${created.name}`)
      return created
    },
    [activeRole, appendAudit],
  )

  const processSaleRefundOrCancel = useCallback(
    ({ saleId, reason, refundAmount, restockItems, mode }: RefundInput): RefundRecord => {
      const requiredPerm = mode === 'cancel' ? 'sales:cancel' : 'sales:refund'
      if (!hasPermission(activeRole, requiredPerm)) {
        throw new Error('Authorization required: only Manager or Owner can refund/cancel sales.')
      }

      const sale = sales.find((s) => s.id === saleId)
      if (!sale) throw new Error('Sale not found.')
      if (sale.status === 'Cancelled' || sale.status === 'Refunded') {
        throw new Error(`Invoice ${sale.invoiceNumber} is already ${sale.status}.`)
      }

      const clampedRefund = roundCurrency(Math.min(sale.total, Math.max(0, refundAmount)))
      const nextStatus: Sale['status'] =
        mode === 'cancel'
          ? 'Cancelled'
          : clampedRefund >= sale.total
            ? 'Refunded'
            : 'Partially Refunded'

      const record: RefundRecord = {
        id: makeId('ref'),
        saleId: sale.id,
        invoiceNumber: sale.invoiceNumber,
        reason: reason.trim(),
        refundAmount: mode === 'cancel' ? sale.total : clampedRefund,
        restockItems,
        authorizedBy: `${activeActor.name} (${activeRole})`,
        createdAt: new Date().toISOString(),
        isDemo: true,
      }

      // Never mutate original line items or historical totals; only transition status + append refund
      setSales((prev) => prev.map((s) => (s.id === saleId ? { ...s, status: nextStatus } : s)))
      setRefunds((prev) => [record, ...prev])

      if (restockItems && sale.items.length > 0) {
        const restockMovements: StockMovement[] = []
        const nextProducts = rawProducts.map((product) => {
          const line = sale.items.find((i) => i.productId === product.id)
          if (!line) return product
          const cur = product.branchStock?.[sale.branchId] ?? product.stock
          const next = cur + line.quantity
          restockMovements.push({
            id: makeId('mov'),
            productId: product.id,
            productName: product.name,
            sku: product.sku,
            branchId: sale.branchId,
            branchName: sale.branchName,
            type: 'return',
            quantityDelta: line.quantity,
            previousStock: cur,
            newStock: next,
            unitCost: product.purchasePrice,
            reason: `${mode === 'cancel' ? 'Cancelled' : 'Returned'} invoice ${sale.invoiceNumber}: ${reason}`,
            referenceId: record.id,
            performedBy: `${activeActor.name} (${activeRole})`,
            createdAt: new Date().toISOString(),
            isDemo: true,
          })
          return {
            ...product,
            stock: sale.branchId === activeBranch.id ? next : product.stock,
            branchStock: { ...(product.branchStock ?? {}), [sale.branchId]: next },
          }
        })
        setRawProducts(nextProducts)
        if (restockMovements.length > 0) {
          setMovements((prev) => [...restockMovements, ...prev])
        }
      }

      appendAudit(
        mode === 'cancel' ? 'SALE_CANCELLED' : 'SALE_REFUNDED',
        'sale',
        sale.id,
        `${nextStatus} ${sale.invoiceNumber} (₹${record.refundAmount}) — ${reason}`,
      )

      return record
    },
    [activeRole, activeActor.name, activeBranch.id, rawProducts, sales, appendAudit],
  )

  const upsertEmployee = useCallback(
    (input: Omit<EmployeeAccount, 'id' | 'lastActiveAt'> & { id?: string }) => {
      if (!hasPermission(activeRole, 'employees:manage')) {
        throw new Error('Permission denied: only Business Owners or Super Admins can manage staff.')
      }

      if (input.id) {
        setEmployees((prev) =>
          prev.map((e) => (e.id === input.id ? { ...e, ...input } : e)),
        )
        appendAudit('EMPLOYEE_UPDATED', 'employee', input.id, `Updated ${input.name} (${input.role})`)
        return
      }

      const created: EmployeeAccount = {
        ...input,
        id: makeId('emp'),
        lastActiveAt: new Date().toISOString(),
      }
      setEmployees((prev) => [...prev, created])
      appendAudit('EMPLOYEE_CREATED', 'employee', created.id, `Added ${created.name} (${created.role})`)
    },
    [activeRole, appendAudit],
  )

  const addBranch = useCallback(
    (input: Omit<BranchInfo, 'id'>) => {
      if (!hasPermission(activeRole, 'settings:manage')) {
        throw new Error('Permission denied: only Business Owners can add branches.')
      }
      if (branches.length >= subscription.maxBranches) {
        throw new Error(`Current ${subscription.plan} plan allows up to ${subscription.maxBranches} branches.`)
      }
      const created: BranchInfo = { ...input, id: makeId('branch') }
      setBranches((prev) => [...prev, created])
      appendAudit('BRANCH_CREATED', 'branch', created.id, `Created branch ${created.name} (${created.code})`)
    },
    [activeRole, branches.length, subscription.maxBranches, subscription.plan, appendAudit],
  )

  const updateSettings = useCallback(
    (next: BusinessSettings) => {
      if (!hasPermission(activeRole, 'settings:manage')) {
        throw new Error('Permission denied: only Business Owners can modify business settings.')
      }
      setSettings(next)
      appendAudit('SETTINGS_UPDATED', 'organization', next.organizationId, 'Updated business & tax settings')
    },
    [activeRole, appendAudit],
  )

  const value = useMemo<DemoStoreContextValue>(
    () => ({
      activeRole,
      activeActor,
      setActiveRole,
      branches,
      activeBranch,
      setActiveBranchId,
      addBranch,
      products,
      sales,
      refunds,
      movements,
      customers,
      employees,
      settings,
      subscription,
      auditLogs,
      lowStockProducts,
      todayRevenue: roundCurrency(BASE_DEMO_REVENUE + sessionRevenueDelta),
      totalOrdersCount: BASE_DEMO_ORDERS + sessionOrdersDelta,
      completeDemoSale,
      upsertProduct,
      bulkImportProducts,
      archiveOrDeleteProduct,
      restoreProduct,
      recordStockAdjustment,
      addCustomer,
      processSaleRefundOrCancel,
      upsertEmployee,
      updateSettings,
    }),
    [
      activeRole,
      activeActor,
      setActiveRole,
      branches,
      activeBranch,
      addBranch,
      products,
      sales,
      refunds,
      movements,
      customers,
      employees,
      settings,
      subscription,
      auditLogs,
      lowStockProducts,
      sessionRevenueDelta,
      sessionOrdersDelta,
      completeDemoSale,
      upsertProduct,
      bulkImportProducts,
      archiveOrDeleteProduct,
      restoreProduct,
      recordStockAdjustment,
      addCustomer,
      processSaleRefundOrCancel,
      upsertEmployee,
      updateSettings,
    ],
  )

  return <DemoStoreContext.Provider value={value}>{children}</DemoStoreContext.Provider>
}

/** Read and mutate the shared demonstration store. */
// eslint-disable-next-line react-refresh/only-export-components
export function useDemoStore(): DemoStoreContextValue {
  const ctx = useContext(DemoStoreContext)
  if (!ctx) {
    throw new Error('useDemoStore must be used within DemoStoreProvider')
  }
  return ctx
}
