import { useMemo, useRef, useState } from 'react'
import {
  Search,
  Plus,
  Minus,
  Trash2,
  ShoppingCart,
  CreditCard,
  Banknote,
  Smartphone,
  Split,
  CheckCircle2,
  X,
  Barcode,
} from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { Select } from '../../components/ui/Select'
import { Badge } from '../../components/ui/Badge'
import { useToast } from '../../components/ui/Toast'
import { InvoiceTemplate } from '../../components/invoices/InvoiceTemplate'
import { usePosStore } from '../../services/PosStoreContext'
import { DEMO_CATEGORIES } from '../../services/demo/demoData'
import type {
  CartItem,
  InvoiceTemplateFormat,
  PaymentMethod,
  Product,
  Sale,
  SplitPaymentDetails,
} from '../../types/pos'
import { calculateCartTotals } from '../../utils/tax'
import { formatINR, roundCurrency } from '../../utils/currency'
import { cn } from '../../utils/cn'

const paymentMethods: Array<{ id: PaymentMethod; label: string; icon: typeof Banknote }> = [
  { id: 'Cash', label: 'Cash', icon: Banknote },
  { id: 'UPI', label: 'UPI', icon: Smartphone },
  { id: 'Card', label: 'Card', icon: CreditCard },
  { id: 'Split', label: 'Split', icon: Split },
]

function createIdempotencyKey(): string {
  return typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `demo-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

/** Fast supermarket POS Billing Terminal with barcode lookup, GST breakdown, and configurable receipt. */
export function BillingPage() {
  const { products, customers, settings, activeBranch, completeSale } = usePosStore()
  const { toast } = useToast()
  const searchInputRef = useRef<HTMLInputElement>(null)

  const [cart, setCart] = useState<CartItem[]>([])
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState<string>('All')
  const [billDiscount, setBillDiscount] = useState<number>(0)
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('')
  const [customerName, setCustomerName] = useState('Walk-in Customer')
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Cash')
  const [splitDetails, setSplitDetails] = useState<SplitPaymentDetails>({
    cash: 0,
    upi: 0,
    card: 0,
  })
  const [idempotencyKey, setIdempotencyKey] = useState<string>(createIdempotencyKey)
  const [receipt, setReceipt] = useState<Sale | null>(null)
  const [receiptFormat, setReceiptFormat] = useState<InvoiceTemplateFormat>(
    settings.defaultInvoiceFormat,
  )

  const filteredProducts = useMemo(() => {
    const query = search.trim().toLowerCase()
    return products.filter((product) => {
      if (!product.active) return false
      const matchesCategory = category === 'All' || product.category === category
      if (!matchesCategory) return false
      if (!query) return true
      return (
        product.name.toLowerCase().includes(query) ||
        product.sku.toLowerCase().includes(query) ||
        product.barcode.includes(query)
      )
    })
  }, [products, search, category])

  const totals = useMemo(
    () =>
      calculateCartTotals(cart, {
        billDiscount,
        enableIgst: settings.enableIgst,
        enableRounding: settings.enableRounding,
      }),
    [cart, billDiscount, settings.enableIgst, settings.enableRounding],
  )

  const totalUnits = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity, 0),
    [cart],
  )

  function addToCart(product: Product) {
    if (!settings.allowNegativeStock && product.stock <= 0) {
      toast({
        variant: 'warning',
        title: 'Out of stock',
        description: `${product.name} has 0 stock at ${activeBranch.name}.`,
      })
      return
    }

    const existing = cart.find((item) => item.id === product.id)
    if (existing && !settings.allowNegativeStock && existing.quantity >= product.stock) {
      toast({
        variant: 'warning',
        title: 'Stock limit reached',
        description: `Only ${product.stock} ${product.unit}(s) of ${product.name} available.`,
      })
      return
    }

    setCart((current) => {
      const currentItem = current.find((item) => item.id === product.id)
      if (currentItem) {
        if (!settings.allowNegativeStock && currentItem.quantity >= product.stock) {
          return current
        }
        return current.map((item) =>
          item.id === product.id ? { ...item, quantity: item.quantity + 1 } : item,
        )
      }
      return [...current, { ...product, quantity: 1, itemDiscount: 0 }]
    })
  }

  function updateQuantity(productId: string, nextQuantity: number) {
    if (Number.isNaN(nextQuantity)) return

    setCart((current) =>
      current
        .map((item) => {
          if (item.id !== productId) return item
          const requested = Math.max(0, Math.floor(nextQuantity))
          const clamped = settings.allowNegativeStock ? requested : Math.min(item.stock, requested)
          return { ...item, quantity: clamped }
        })
        .filter((item) => item.quantity > 0),
    )
  }

  function updateItemDiscount(productId: string, discountValue: number) {
    setCart((current) =>
      current.map((item) =>
        item.id === productId
          ? { ...item, itemDiscount: Math.max(0, Number.isFinite(discountValue) ? discountValue : 0) }
          : item,
      ),
    )
  }

  function removeItem(productId: string) {
    setCart((current) => current.filter((item) => item.id !== productId))
  }

  function handleCustomerSelect(customerId: string) {
    setSelectedCustomerId(customerId)
    if (!customerId) {
      setCustomerName('Walk-in Customer')
      return
    }
    const found = customers.find((c) => c.id === customerId)
    if (found) {
      setCustomerName(found.name)
    }
  }

  function handleSearchKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key !== 'Enter') return
    const query = search.trim().toLowerCase()
    if (!query) return

    const exactMatch = products.find(
      (p) => p.active && (p.barcode === query || p.sku.toLowerCase() === query),
    )
    const target = exactMatch ?? (filteredProducts.length === 1 ? filteredProducts[0] : undefined)

    if (target) {
      event.preventDefault()
      addToCart(target)
      setSearch('')
      searchInputRef.current?.focus()
    }
  }

  async function handleCheckout() {
    if (cart.length === 0) {
      toast({
        variant: 'warning',
        title: 'Cart is empty',
        description: 'Add at least one product before completing the sale.',
      })
      return
    }

    if (paymentMethod === 'Split') {
      const splitSum = roundCurrency(splitDetails.cash + splitDetails.upi + splitDetails.card)
      if (Math.abs(splitSum - totals.grandTotal) > 0.01) {
        toast({
          variant: 'warning',
          title: 'Split tender mismatch',
          description: `Split amounts (${formatINR(splitSum)}) must equal Grand Total (${formatINR(totals.grandTotal)}).`,
        })
        return
      }
    }

    try {
      const completedSale = await completeSale({
        idempotencyKey,
        cart,
        customerId: selectedCustomerId || undefined,
        customerName,
        billDiscount,
        paymentMethod,
        splitDetails: paymentMethod === 'Split' ? splitDetails : undefined,
      })

      setReceipt(completedSale)
      setReceiptFormat(settings.defaultInvoiceFormat)
      setCart([])
      setBillDiscount(0)
      setSelectedCustomerId('')
      setCustomerName('Walk-in Customer')
      setSplitDetails({ cash: 0, upi: 0, card: 0 })
      setIdempotencyKey(createIdempotencyKey())

      toast({
        variant: 'success',
        title: `Sale ${completedSale.invoiceNumber} recorded (Demo)`,
        description: `Total ${formatINR(completedSale.total)} via ${completedSale.paymentMethod}.`,
      })
    } catch (error) {
      toast({
        variant: 'error',
        title: 'Checkout blocked',
        description: error instanceof Error ? error.message : 'Unable to complete sale.',
      })
    }
  }

  if (receipt) {
    return (
      <Card className="mx-auto max-w-4xl">
        <CardHeader className="print:hidden">
          <div>
            <CardTitle>Sale Completed (Demo)</CardTitle>
            <p className="mt-0.5 text-xs text-slate-500">
              Preview, toggle 80mm Thermal / A4 format, or print invoice below.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => setReceipt(null)}>
              New Sale
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setReceipt(null)}
              aria-label="Close receipt"
            >
              <X size={18} />
            </Button>
          </div>
        </CardHeader>

        <CardContent>
          <InvoiceTemplate
            sale={receipt}
            settings={settings}
            format={receiptFormat}
            onFormatChange={setReceiptFormat}
          />
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="grid gap-6 xl:grid-cols-3">
      {/* Product Catalog & Search */}
      <section className="space-y-4 xl:col-span-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-xl font-bold text-slate-900">Product Catalog · {activeBranch.code}</h2>
            <p className="text-xs text-slate-500">
              Scan barcode or search by name, SKU, or barcode (press Enter for exact match).
            </p>
          </div>
          <Badge variant="neutral">
            <Barcode size={13} />
            Barcode Ready
          </Badge>
        </div>

        <Input
          ref={searchInputRef}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onKeyDown={handleSearchKeyDown}
          placeholder="Search by product name, SKU (e.g. GRC-ATTA-5K), or scan barcode..."
          leftIcon={<Search size={17} />}
          aria-label="Search products by name, SKU, or barcode"
        />

        <div className="flex flex-wrap gap-2">
          {DEMO_CATEGORIES.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setCategory(item)}
              className={cn(
                'rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors',
                category === item
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50',
              )}
            >
              {item}
            </button>
          ))}
        </div>

        {filteredProducts.length === 0 ? (
          <Card>
            <CardContent className="py-12 text-center text-sm text-slate-500">
              No matching products found for &ldquo;{search}&rdquo;.
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
            {filteredProducts.map((product) => {
              const outOfStock = !settings.allowNegativeStock && product.stock <= 0
              const lowStock = product.stock > 0 && product.stock <= product.minStock
              return (
                <button
                  key={product.id}
                  type="button"
                  onClick={() => addToCart(product)}
                  disabled={outOfStock}
                  className="group rounded-xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-blue-400 hover:shadow-md disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <div className="mb-3 flex items-start justify-between gap-2">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                      <ShoppingCart size={19} />
                    </div>
                    <Badge variant={outOfStock ? 'danger' : lowStock ? 'warning' : 'neutral'}>
                      {product.stock <= 0 ? 'Out of stock' : `${product.stock} ${product.unit}`}
                    </Badge>
                  </div>

                  <p className="line-clamp-1 font-semibold text-slate-900">{product.name}</p>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    {product.category} · {product.sku}
                  </p>

                  <div className="mt-3 flex items-center justify-between">
                    <span className="text-base font-bold text-blue-600">
                      {formatINR(product.price)}
                    </span>
                    <span className="text-[11px] font-medium text-slate-500">
                      GST {product.taxRate}% ({product.taxMode === 'inclusive' ? 'Incl.' : 'Excl.'})
                    </span>
                  </div>
                </button>
              )
            })}
          </div>
        )}
      </section>

      {/* Current Bill / Cart */}
      <Card className="h-fit">
        <CardHeader>
          <CardTitle>Current Bill</CardTitle>
          <Badge variant="primary">{totalUnits} items</Badge>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Select
              id="billing-customer-select"
              label="Registered Customer"
              value={selectedCustomerId}
              onChange={(e) => handleCustomerSelect(e.target.value)}
              options={[
                { value: '', label: 'Walk-in Customer (No registration)' },
                ...customers.map((c) => ({
                  value: c.id,
                  label: `${c.name} · ${c.phone} (${c.loyaltyPoints} pts)`,
                })),
              ]}
            />
            <Input
              id="billing-customer"
              label="Customer"
              value={customerName}
              onChange={(e) => {
                setSelectedCustomerId('')
                setCustomerName(e.target.value)
              }}
              placeholder="Walk-in Customer"
            />
          </div>

          <div className="max-h-72 space-y-3 overflow-y-auto pr-1">
            {cart.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 py-10 text-center text-slate-400">
                <ShoppingCart size={32} className="mx-auto mb-2" />
                <p className="text-sm font-medium text-slate-500">Your cart is empty</p>
                <p className="mt-0.5 text-xs">Click a product or scan a barcode to start</p>
              </div>
            ) : (
              cart.map((item) => (
                <div
                  key={item.id}
                  className="rounded-lg border border-slate-100 bg-slate-50/70 p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900">{item.name}</p>
                      <p className="text-xs text-slate-500">
                        {formatINR(item.price)} × {item.quantity} · GST {item.taxRate}%
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeItem(item.id)}
                      aria-label={`Remove ${item.name}`}
                      className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>

                  <div className="mt-2.5 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => updateQuantity(item.id, item.quantity - 1)}
                        aria-label={`Decrease ${item.name} quantity`}
                        className="rounded-md border border-slate-200 bg-white p-1 text-slate-700 hover:bg-slate-100"
                      >
                        <Minus size={13} />
                      </button>

                      <input
                        type="number"
                        min={1}
                        max={settings.allowNegativeStock ? undefined : item.stock}
                        value={item.quantity}
                        aria-label={`${item.name} quantity`}
                        onChange={(e) => updateQuantity(item.id, Number(e.target.value))}
                        className="w-12 rounded-md border border-slate-200 bg-white py-0.5 text-center text-xs font-semibold text-slate-900"
                      />

                      <button
                        type="button"
                        onClick={() => updateQuantity(item.id, item.quantity + 1)}
                        disabled={!settings.allowNegativeStock && item.quantity >= item.stock}
                        aria-label={`Increase ${item.name} quantity`}
                        className="rounded-md border border-slate-200 bg-white p-1 text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                      >
                        <Plus size={13} />
                      </button>
                    </div>

                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min={0}
                        value={item.itemDiscount}
                        aria-label={`${item.name} discount`}
                        onChange={(e) => updateItemDiscount(item.id, Number(e.target.value))}
                        title="Item discount (₹)"
                        className="w-16 rounded-md border border-slate-200 bg-white px-1.5 py-0.5 text-right text-xs text-slate-700"
                        placeholder="Disc"
                      />
                      <span className="text-sm font-bold text-slate-900">
                        {formatINR(Math.max(0, item.price * item.quantity - item.itemDiscount))}
                      </span>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Totals Breakdown */}
          <div className="space-y-2 border-t border-slate-100 pt-4 text-sm">
            <div className="flex justify-between text-slate-600">
              <span>Subtotal</span>
              <span>{formatINR(totals.subtotal)}</span>
            </div>

            {totals.itemDiscountTotal > 0 && (
              <div className="flex justify-between text-xs text-emerald-700">
                <span>Item Discounts</span>
                <span>-{formatINR(totals.itemDiscountTotal)}</span>
              </div>
            )}

            <div className="flex items-center justify-between gap-3">
              <label htmlFor="bill-discount" className="text-slate-600">
                Bill Discount (₹)
              </label>
              <input
                id="bill-discount"
                type="number"
                min={0}
                value={billDiscount}
                onChange={(e) => setBillDiscount(Math.max(0, Number(e.target.value) || 0))}
                className="w-24 rounded-md border border-slate-200 px-2.5 py-1 text-right text-sm font-medium"
              />
            </div>

            {settings.enableIgst ? (
              <div className="flex justify-between text-xs text-slate-500">
                <span>IGST</span>
                <span>{formatINR(totals.igstTotal)}</span>
              </div>
            ) : (
              <>
                <div className="flex justify-between text-xs text-slate-500">
                  <span>CGST</span>
                  <span>{formatINR(totals.cgstTotal)}</span>
                </div>
                <div className="flex justify-between text-xs text-slate-500">
                  <span>SGST</span>
                  <span>{formatINR(totals.sgstTotal)}</span>
                </div>
              </>
            )}

            {totals.roundingAdjustment !== 0 && (
              <div className="flex justify-between text-xs text-slate-500">
                <span>Rounding Adjustment</span>
                <span>
                  {totals.roundingAdjustment > 0
                    ? `+${totals.roundingAdjustment.toFixed(2)}`
                    : totals.roundingAdjustment.toFixed(2)}
                </span>
              </div>
            )}

            <div className="flex justify-between border-t border-slate-200 pt-3 text-base font-bold text-slate-900">
              <span>Grand Total</span>
              <span className="text-blue-600">{formatINR(totals.grandTotal)}</span>
            </div>
          </div>

          {/* Payment Method */}
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-600">
              Payment Method
            </p>
            <div className="grid grid-cols-4 gap-2">
              {paymentMethods.map((method) => {
                const Icon = method.icon
                const selected = paymentMethod === method.id
                return (
                  <button
                    key={method.id}
                    type="button"
                    onClick={() => {
                      setPaymentMethod(method.id)
                      if (method.id === 'Split') {
                        setSplitDetails({ cash: totals.grandTotal, upi: 0, card: 0 })
                      }
                    }}
                    className={cn(
                      'flex flex-col items-center gap-1 rounded-lg border py-2.5 text-xs font-medium transition-colors',
                      selected
                        ? 'border-blue-600 bg-blue-50 text-blue-700'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50',
                    )}
                  >
                    <Icon size={17} />
                    <span>{method.label}</span>
                  </button>
                )
              })}
            </div>
            {paymentMethod === 'Split' && (
              <div className="mt-3 grid grid-cols-3 gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                {(['cash', 'upi', 'card'] as const).map((field) => (
                  <label key={field} className="block text-[11px] font-semibold uppercase text-slate-600">
                    {field}
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      value={splitDetails[field]}
                      onChange={(e) =>
                        setSplitDetails((prev) => ({
                          ...prev,
                          [field]: Math.max(0, Number(e.target.value) || 0),
                        }))
                      }
                      className="mt-1 w-full rounded-md border border-slate-200 bg-white px-2 py-1 text-right text-xs font-medium text-slate-900"
                    />
                  </label>
                ))}
              </div>
            )}
            {paymentMethod !== 'Cash' && (
              <p className="mt-2 text-[11px] text-amber-700">
                Demo mode: {paymentMethod} selection simulates tender recording only; no live payment gateway confirmation is performed.
              </p>
            )}
          </div>

          <Button
            size="lg"
            className="w-full"
            onClick={handleCheckout}
            disabled={cart.length === 0}
          >
            <CheckCircle2 size={18} />
            Complete Sale
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}
