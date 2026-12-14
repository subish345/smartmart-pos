export type UserRole = 'super_admin' | 'business_owner' | 'manager' | 'cashier'

export type TaxMode = 'exclusive' | 'inclusive'

export type PaymentMethod = 'Cash' | 'UPI' | 'Card' | 'Split'

export type InvoiceTemplateFormat = 'thermal' | 'a4'

export type StockMovementType =
  | 'sale'
  | 'purchase'
  | 'adjustment_add'
  | 'adjustment_remove'
  | 'damaged'
  | 'expired'
  | 'return'

export type SubscriptionPlan = 'starter' | 'professional' | 'enterprise'

export interface Product {
  id: string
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
  taxMode: TaxMode
  minStock: number
  stock: number
  branchStock?: Record<string, number>
  active: boolean
  imageUrl?: string
}

export interface CartItem extends Product {
  quantity: number
  itemDiscount: number
}

export interface SaleItemSnapshot {
  productId: string
  sku: string
  name: string
  unitPrice: number
  costPrice: number
  quantity: number
  taxRate: number
  taxMode: TaxMode
  taxAmount: number
  discountAmount: number
  lineTotal: number
}

export interface SplitPaymentDetails {
  cash: number
  upi: number
  card: number
}

export interface Sale {
  id: string
  idempotencyKey: string
  invoiceNumber: string
  customerId?: string
  customerName: string
  items: SaleItemSnapshot[]
  subtotal: number
  discount: number
  tax: number
  cgst: number
  sgst: number
  igst: number
  roundingAdjustment: number
  total: number
  paymentMethod: PaymentMethod
  splitDetails?: SplitPaymentDetails
  status: 'Completed' | 'Refunded' | 'Partially Refunded' | 'Cancelled'
  cashierId: string
  cashierName: string
  branchId: string
  branchName: string
  createdAt: string
  isDemo: boolean
}

export interface RefundRecord {
  id: string
  saleId: string
  invoiceNumber: string
  reason: string
  refundAmount: number
  restockItems: boolean
  authorizedBy: string
  createdAt: string
  isDemo: boolean
}

export interface StockMovement {
  id: string
  productId: string
  productName: string
  sku: string
  branchId: string
  branchName: string
  type: StockMovementType
  quantityDelta: number
  previousStock: number
  newStock: number
  unitCost: number
  reason: string
  referenceId?: string
  performedBy: string
  createdAt: string
  isDemo: boolean
}

export interface Customer {
  id: string
  name: string
  phone: string
  email?: string
  address?: string
  loyaltyPoints: number
  totalPurchases: number
  ordersCount: number
  createdAt: string
}

export interface BranchInfo {
  id: string
  name: string
  code: string
  address: string
  city: string
  phone: string
  active: boolean
}

export interface EmployeeAccount {
  id: string
  name: string
  email: string
  role: UserRole
  branchIds: string[]
  active: boolean
  lastActiveAt: string
}

export interface BusinessSettings {
  organizationId: string
  businessName: string
  tagline: string
  address: string
  gstin: string
  phone: string
  email: string
  currency: 'INR'
  defaultInvoiceFormat: InvoiceTemplateFormat
  enableIgst: boolean
  enableRounding: boolean
  allowNegativeStock: boolean
  receiptFooter: string
  lowStockEmailAlerts: boolean
  dailySummaryAlerts: boolean
}

export interface SubscriptionEntitlement {
  plan: SubscriptionPlan
  status: 'trial' | 'active' | 'past_due'
  maxBranches: number
  maxEmployees: number
  expiresAt: string
  features: string[]
  billingHistory: Array<{
    id: string
    period: string
    amount: number
    status: 'Paid' | 'Pending' | 'Trial'
    date: string
  }>
}

export interface AuditLogEntry {
  id: string
  action: string
  actorName: string
  actorRole: UserRole
  entityType: string
  entityId: string
  summary: string
  createdAt: string
}

export interface AuthSessionUser {
  id: string
  name: string
  email: string
  role: UserRole
  organizationId: string
  branchId: string
  isDemo: boolean
}

export interface DemoStoreActivity {
  totalTransactions: number
  todayRevenue: number
  recentTransactions: Array<{
    id: string
    customer: string
    amount: number
    method: PaymentMethod
    status: Sale['status']
    createdAt: string
  }>
}
