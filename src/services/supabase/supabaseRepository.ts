import { supabase } from './client'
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

export interface RemoteCheckoutPayload {
  organizationId: string
  branchId: string
  idempotencyKey: string
  customerId?: string
  customerName: string
  billDiscount: number
  paymentMethod: PaymentMethod
  splitDetails?: SplitPaymentDetails
  items: Array<{
    productId: string
    quantity: number
    itemDiscount: number
  }>
}

export interface RemoteStockAdjustmentPayload {
  organizationId: string
  branchId: string
  productId: string
  type: Exclude<StockMovementType, 'sale'>
  quantity: number
  unitCost?: number
  reason: string
}

export interface RemoteRefundPayload {
  organizationId: string
  saleId: string
  refundAmount: number
  reason: string
  restockItems: boolean
  mode: 'refund' | 'cancel'
}

export interface RemotePosSnapshot {
  branches: BranchInfo[]
  products: Product[]
  customers: Customer[]
  sales: Sale[]
  movements: StockMovement[]
  refunds: RefundRecord[]
  employees: EmployeeAccount[]
  settings: BusinessSettings | null
  subscription: SubscriptionEntitlement | null
  auditLogs: AuditLogEntry[]
}

function assertSupabase() {
  if (!supabase) {
    throw new Error('Supabase client is not configured. Running in Demonstration Mode.')
  }
  return supabase
}

/** Fetch paginated active products for a tenant organization + branch stock view. */
export async function fetchBranchProducts(params: {
  organizationId: string
  branchId: string
  search?: string
  page?: number
  pageSize?: number
}): Promise<{ products: Product[]; totalCount: number }> {
  const client = assertSupabase()
  const page = params.page ?? 0
  const pageSize = params.pageSize ?? 50
  const from = page * pageSize
  const to = from + pageSize - 1

  let query = client
    .from('products')
    .select(
      'id, sku, barcode, name, description, brand, unit, purchase_price, selling_price, tax_rate, tax_mode, min_stock, active, image_url, categories(name), inventory!inner(quantity, branch_id)',
      { count: 'exact' },
    )
    .eq('organization_id', params.organizationId)
    .eq('inventory.branch_id', params.branchId)
    .order('name', { ascending: true })
    .range(from, to)

  if (params.search?.trim()) {
    const q = params.search.trim()
    query = query.or(`name.ilike.%${q}%,sku.ilike.%${q}%,barcode.eq.${q}`)
  }

  const { data, count, error } = await query
  if (error) throw new Error(error.message)

  const mapped: Product[] = (data ?? []).map((row) => {
    const catObj = row.categories as unknown as { name?: string } | null
    const invArr = row.inventory as unknown as Array<{ quantity: number }> | null
    return {
      id: row.id as string,
      sku: row.sku as string,
      barcode: (row.barcode as string) ?? '',
      name: row.name as string,
      description: (row.description as string) ?? undefined,
      category: catObj?.name ?? 'General',
      brand: (row.brand as string) ?? undefined,
      unit: (row.unit as string) ?? 'unit',
      purchasePrice: Number(row.purchase_price ?? 0),
      price: Number(row.selling_price ?? 0),
      taxRate: Number(row.tax_rate ?? 0),
      taxMode: (row.tax_mode as 'exclusive' | 'inclusive') ?? 'exclusive',
      minStock: Number(row.min_stock ?? 0),
      stock: Number(invArr?.[0]?.quantity ?? 0),
      active: Boolean(row.active),
      imageUrl: (row.image_url as string) ?? undefined,
    }
  })

  return { products: mapped, totalCount: count ?? mapped.length }
}

/** Load bounded multi-tenant operational snapshot for the authenticated user's organization. */
export async function fetchPosSnapshot(params: {
  organizationId: string
  branchId?: string
}): Promise<RemotePosSnapshot> {
  const client = assertSupabase()

  const branchRes = await client
    .from('branches')
    .select('id, name, code, address, city, phone, active')
    .eq('organization_id', params.organizationId)
    .order('name')

  if (branchRes.error) throw new Error(branchRes.error.message)

  const branches: BranchInfo[] = (branchRes.data ?? []).map((b) => ({
    id: b.id as string,
    name: b.name as string,
    code: b.code as string,
    address: (b.address as string) ?? '',
    city: (b.city as string) ?? '',
    phone: (b.phone as string) ?? '',
    active: Boolean(b.active),
  }))

  const resolvedBranchId = params.branchId || branches[0]?.id || ''

  const [orgRes, prodRes, custRes, salesRes, movRes] = await Promise.all([
    client.from('organizations').select('*').eq('id', params.organizationId).maybeSingle(),
    resolvedBranchId
      ? fetchBranchProducts({
          organizationId: params.organizationId,
          branchId: resolvedBranchId,
          pageSize: 200,
        })
      : Promise.resolve({ products: [] as Product[], totalCount: 0 }),
    client
      .from('customers')
      .select('id, name, phone, email, address, loyalty_points, total_purchases, orders_count, created_at')
      .eq('organization_id', params.organizationId)
      .order('created_at', { ascending: false })
      .limit(200),
    client
      .from('sales')
      .select('*, sale_items(*)')
      .eq('organization_id', params.organizationId)
      .order('created_at', { ascending: false })
      .limit(100),
    client
      .from('stock_movements')
      .select('id, product_id, branch_id, movement_type, quantity_delta, previous_stock, new_stock, unit_cost, reason, reference_id, created_at, products(name, sku)')
      .eq('organization_id', params.organizationId)
      .order('created_at', { ascending: false })
      .limit(100),
  ])

  if (orgRes.error) throw new Error(orgRes.error.message)
  if (custRes.error) throw new Error(custRes.error.message)
  if (salesRes.error) throw new Error(salesRes.error.message)
  if (movRes.error) throw new Error(movRes.error.message)

  const customers: Customer[] = (custRes.data ?? []).map((c) => ({
    id: c.id as string,
    name: c.name as string,
    phone: (c.phone as string) ?? '',
    email: (c.email as string) ?? undefined,
    address: (c.address as string) ?? undefined,
    loyaltyPoints: Number(c.loyalty_points ?? 0),
    totalPurchases: Number(c.total_purchases ?? 0),
    ordersCount: Number(c.orders_count ?? 0),
    createdAt: c.created_at as string,
  }))

  const sales: Sale[] = (salesRes.data ?? []).map((s) => {
    const rawItems = (s.sale_items as Array<Record<string, unknown>> | null) ?? []
    const branchObj = branches.find((b) => b.id === s.branch_id)
    return {
      id: s.id as string,
      idempotencyKey: s.idempotency_key as string,
      invoiceNumber: s.invoice_number as string,
      customerId: (s.customer_id as string) ?? undefined,
      customerName: (s.customer_name as string) ?? 'Walk-in Customer',
      items: rawItems.map((i) => ({
        productId: i.product_id as string,
        sku: i.sku_snapshot as string,
        name: i.name_snapshot as string,
        unitPrice: Number(i.unit_price_snapshot ?? 0),
        costPrice: Number(i.cost_price_snapshot ?? 0),
        quantity: Number(i.quantity ?? 0),
        taxRate: Number(i.tax_rate_snapshot ?? 0),
        taxMode: (i.tax_mode_snapshot as 'exclusive' | 'inclusive') ?? 'exclusive',
        taxAmount: Number(i.tax_amount ?? 0),
        discountAmount: Number(i.discount_amount ?? 0),
        lineTotal: Number(i.line_total ?? 0),
      })),
      subtotal: Number(s.subtotal ?? 0),
      discount: Number(s.discount_total ?? 0),
      tax: Number(s.tax_total ?? 0),
      cgst: Number(s.cgst_total ?? 0),
      sgst: Number(s.sgst_total ?? 0),
      igst: Number(s.igst_total ?? 0),
      roundingAdjustment: Number(s.rounding_adjustment ?? 0),
      total: Number(s.grand_total ?? 0),
      paymentMethod: s.payment_method as PaymentMethod,
      status: s.status as Sale['status'],
      cashierId: s.cashier_id as string,
      cashierName: 'Cashier',
      branchId: s.branch_id as string,
      branchName: branchObj?.name ?? 'Branch',
      createdAt: s.created_at as string,
      isDemo: false,
    }
  })

  const movements: StockMovement[] = (movRes.data ?? []).map((m) => {
    const prod = m.products as unknown as { name?: string; sku?: string } | null
    const branchObj = branches.find((b) => b.id === m.branch_id)
    return {
      id: m.id as string,
      productId: m.product_id as string,
      productName: prod?.name ?? 'Product',
      sku: prod?.sku ?? '',
      branchId: m.branch_id as string,
      branchName: branchObj?.name ?? 'Branch',
      type: m.movement_type as StockMovementType,
      quantityDelta: Number(m.quantity_delta ?? 0),
      previousStock: Number(m.previous_stock ?? 0),
      newStock: Number(m.new_stock ?? 0),
      unitCost: Number(m.unit_cost ?? 0),
      reason: (m.reason as string) ?? '',
      referenceId: (m.reference_id as string) ?? undefined,
      performedBy: 'Staff',
      createdAt: m.created_at as string,
      isDemo: false,
    }
  })

  const org = orgRes.data as Record<string, unknown> | null
  const settings: BusinessSettings | null = org
    ? {
        organizationId: org.id as string,
        businessName: org.name as string,
        tagline: (org.tagline as string) ?? '',
        address: (org.address as string) ?? '',
        gstin: (org.gstin as string) ?? '',
        phone: (org.phone as string) ?? '',
        email: (org.email as string) ?? '',
        currency: 'INR',
        defaultInvoiceFormat: (org.default_invoice_format as 'thermal' | 'a4') ?? 'thermal',
        enableIgst: Boolean(org.enable_igst),
        enableRounding: Boolean(org.enable_rounding),
        allowNegativeStock: Boolean(org.allow_negative_stock),
        receiptFooter: (org.receipt_footer as string) ?? '',
        lowStockEmailAlerts: true,
        dailySummaryAlerts: true,
      }
    : null

  return {
    branches,
    products: prodRes.products,
    customers,
    sales,
    movements,
    refunds: [],
    employees: [],
    settings,
    subscription: null,
    auditLogs: [],
  }
}

/** Create or update a product in Supabase (RLS enforces manager+ permission). */
export async function upsertRemoteProduct(params: {
  organizationId: string
  branchId: string
  product: Omit<Product, 'id' | 'stock'> & { id?: string; initialStock?: number }
}): Promise<string> {
  const client = assertSupabase()
  const { product } = params
  if (product.id) {
    const { error } = await client
      .from('products')
      .update({
        sku: product.sku,
        barcode: product.barcode,
        name: product.name,
        description: product.description ?? null,
        brand: product.brand ?? null,
        unit: product.unit,
        purchase_price: product.purchasePrice,
        selling_price: product.price,
        tax_rate: product.taxRate,
        tax_mode: product.taxMode,
        min_stock: product.minStock,
        active: product.active,
      })
      .eq('id', product.id)
      .eq('organization_id', params.organizationId)

    if (error) throw new Error(error.message)
    return product.id
  }

  const { data, error } = await client
    .from('products')
    .insert({
      organization_id: params.organizationId,
      sku: product.sku,
      barcode: product.barcode,
      name: product.name,
      description: product.description ?? null,
      brand: product.brand ?? null,
      unit: product.unit,
      purchase_price: product.purchasePrice,
      selling_price: product.price,
      tax_rate: product.taxRate,
      tax_mode: product.taxMode,
      min_stock: product.minStock,
      active: product.active,
    })
    .select('id')
    .single()

  if (error) throw new Error(error.message)
  const productId = data.id as string

  const { error: invErr } = await client.from('inventory').insert({
    organization_id: params.organizationId,
    branch_id: params.branchId,
    product_id: productId,
    quantity: product.initialStock ?? 0,
  })
  if (invErr) throw new Error(invErr.message)

  return productId
}

/** Create a registered customer in Supabase. */
export async function createRemoteCustomer(params: {
  organizationId: string
  name: string
  phone: string
  email?: string
  address?: string
}): Promise<Customer> {
  const client = assertSupabase()
  const { data, error } = await client
    .from('customers')
    .insert({
      organization_id: params.organizationId,
      name: params.name,
      phone: params.phone,
      email: params.email ?? null,
      address: params.address ?? null,
    })
    .select('*')
    .single()

  if (error) throw new Error(error.message)
  return {
    id: data.id as string,
    name: data.name as string,
    phone: (data.phone as string) ?? '',
    email: (data.email as string) ?? undefined,
    address: (data.address as string) ?? undefined,
    loyaltyPoints: Number(data.loyalty_points ?? 0),
    totalPurchases: Number(data.total_purchases ?? 0),
    ordersCount: Number(data.orders_count ?? 0),
    createdAt: data.created_at as string,
  }
}

/** Execute atomic PostgreSQL checkout RPC with idempotency and row-level inventory locking. */
export async function executeTransactionalCheckout(payload: RemoteCheckoutPayload): Promise<Sale> {
  const client = assertSupabase()
  const { data, error } = await client.rpc('complete_pos_checkout', {
    p_organization_id: payload.organizationId,
    p_branch_id: payload.branchId,
    p_idempotency_key: payload.idempotencyKey,
    p_customer_id: payload.customerId ?? null,
    p_customer_name: payload.customerName,
    p_bill_discount: payload.billDiscount,
    p_payment_method: payload.paymentMethod,
    p_split_details: payload.splitDetails ?? null,
    p_items: payload.items.map((item) => ({
      product_id: item.productId,
      quantity: item.quantity,
      item_discount: item.itemDiscount,
    })),
  })

  if (error) {
    throw new Error(error.message)
  }

  return data as Sale
}

/** Execute atomic inventory movement RPC (manager+ enforced on DB). */
export async function recordRemoteStockMovement(payload: RemoteStockAdjustmentPayload) {
  const client = assertSupabase()
  const { data, error } = await client.rpc('record_stock_movement', {
    p_organization_id: payload.organizationId,
    p_branch_id: payload.branchId,
    p_product_id: payload.productId,
    p_movement_type: payload.type,
    p_quantity: payload.quantity,
    p_unit_cost: payload.unitCost ?? 0,
    p_reason: payload.reason,
  })
  if (error) throw new Error(error.message)
  return data
}

/** Execute authorized refund or cancellation RPC (manager+ enforced on DB). */
export async function processRemoteRefund(payload: RemoteRefundPayload) {
  const client = assertSupabase()
  const { data, error } = await client.rpc('process_pos_refund', {
    p_organization_id: payload.organizationId,
    p_sale_id: payload.saleId,
    p_refund_amount: payload.refundAmount,
    p_reason: payload.reason,
    p_restock_items: payload.restockItems,
    p_mode: payload.mode,
  })
  if (error) throw new Error(error.message)
  return data
}

/** Update organization settings (business_owner+ enforced via RLS). */
export async function updateRemoteSettings(settings: BusinessSettings): Promise<void> {
  const client = assertSupabase()
  const { error } = await client
    .from('organizations')
    .update({
      name: settings.businessName,
      tagline: settings.tagline,
      address: settings.address,
      gstin: settings.gstin,
      phone: settings.phone,
      email: settings.email,
      default_invoice_format: settings.defaultInvoiceFormat,
      enable_igst: settings.enableIgst,
      enable_rounding: settings.enableRounding,
      allow_negative_stock: settings.allowNegativeStock,
      receipt_footer: settings.receiptFooter,
    })
    .eq('id', settings.organizationId)

  if (error) throw new Error(error.message)
}

/** Fetch current user's active organization membership & role from Supabase, onboarding new signups if needed. */
export async function fetchCurrentMembership(
  userId: string,
  storeNameHint?: string,
): Promise<{
  organizationId: string
  role: UserRole
  branchIds: string[]
  allBranches: boolean
} | null> {
  const client = assertSupabase()
  const queryMembership = () =>
    client
      .from('memberships')
      .select('organization_id, role_key, branch_ids, all_branches')
      .eq('user_id', userId)
      .eq('active', true)
      .limit(1)
      .maybeSingle()

  const { data: initialData, error } = await queryMembership()
  if (error) throw new Error(error.message)

  let data = initialData
  if (!data && storeNameHint) {
    const { error: onboardErr } = await client.rpc('onboard_new_organization', {
      p_store_name: storeNameHint,
    })
    if (onboardErr) throw new Error(onboardErr.message)
    const retry = await queryMembership()
    if (retry.error) throw new Error(retry.error.message)
    data = retry.data
  }

  if (!data) return null
  return {
    organizationId: data.organization_id as string,
    role: data.role_key as UserRole,
    branchIds: (data.branch_ids as string[]) ?? [],
    allBranches: Boolean(data.all_branches),
  }
}

/** Map UI cart items to minimal server-verified checkout payload (prices/taxes computed server-side). */
export function toRemoteCheckoutItems(cart: CartItem[]) {
  return cart.map((item) => ({
    productId: item.id,
    quantity: item.quantity,
    itemDiscount: item.itemDiscount,
  }))
}
