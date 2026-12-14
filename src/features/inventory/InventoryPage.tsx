import { useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { AlertTriangle, ArrowLeftRight, Boxes, IndianRupee, PlusCircle } from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { Select } from '../../components/ui/Select'
import { Badge } from '../../components/ui/Badge'
import { Modal } from '../../components/ui/Modal'
import { useToast } from '../../components/ui/Toast'
import { DataTable, type TableColumn } from '../../components/tables/DataTable'
import { usePosStore } from '../../services/PosStoreContext'
import { hasPermission } from '../../services/permissions'
import type { Product, StockMovement, StockMovementType } from '../../types/pos'
import { formatINR } from '../../utils/currency'

const movementSchema = z.object({
  productId: z.string().min(1, 'Select a product'),
  type: z.enum([
    'purchase',
    'adjustment_add',
    'adjustment_remove',
    'damaged',
    'expired',
    'return',
  ]),
  quantity: z.number().int().positive('Quantity must be >= 1'),
  unitCost: z.number().min(0).optional(),
  reason: z.string().trim().min(3, 'Enter a reason for the stock ledger'),
})

type MovementFormValues = z.infer<typeof movementSchema>

const movementLabels: Record<StockMovementType, { label: string; variant: 'success' | 'danger' | 'warning' | 'primary' }> = {
  sale: { label: 'POS Sale', variant: 'primary' },
  purchase: { label: 'Purchase Entry', variant: 'success' },
  adjustment_add: { label: 'Stock Addition', variant: 'success' },
  adjustment_remove: { label: 'Stock Deduction', variant: 'warning' },
  damaged: { label: 'Damaged Goods', variant: 'danger' },
  expired: { label: 'Expired Goods', variant: 'danger' },
  return: { label: 'Customer Return', variant: 'primary' },
}

/** Branch-scoped Inventory Management backed by an immutable Stock Movement Ledger. */
export function InventoryPage() {
  const {
    products,
    movements,
    lowStockProducts,
    branches,
    activeBranch,
    setActiveBranchId,
    activeRole,
    settings,
    recordStockAdjustment,
  } = usePosStore()
  const { toast } = useToast()

  const canAdjust = hasPermission(activeRole, 'inventory:adjust')
  const [tab, setTab] = useState<'stock' | 'ledger'>('stock')
  const [modalOpen, setModalOpen] = useState(false)

  const form = useForm<MovementFormValues>({
    resolver: zodResolver(movementSchema),
    defaultValues: {
      productId: products[0]?.id ?? '',
      type: 'purchase',
      quantity: 10,
      reason: '',
    },
  })

  const valuation = useMemo(() => {
    let costValue = 0
    let retailValue = 0
    let totalUnits = 0
    for (const p of products) {
      if (!p.active) continue
      const qty = Math.max(0, p.stock)
      totalUnits += qty
      costValue += qty * p.purchasePrice
      retailValue += qty * p.price
    }
    return { costValue, retailValue, totalUnits }
  }, [products])

  const branchMovements = useMemo(
    () => movements.filter((m) => m.branchId === activeBranch.id),
    [movements, activeBranch.id],
  )

  function openAdjustmentModal(productId?: string) {
    form.reset({
      productId: productId ?? products[0]?.id ?? '',
      type: 'purchase',
      quantity: 10,
      reason: '',
    })
    setModalOpen(true)
  }

  async function onSubmitMovement(values: MovementFormValues) {
    try {
      await recordStockAdjustment(values)
      toast({
        variant: 'success',
        title: 'Stock movement recorded',
        description: `Posted ${values.type} entry (${values.quantity} units).`,
      })
      setModalOpen(false)
    } catch (error) {
      toast({
        variant: 'error',
        title: 'Stock update rejected',
        description: error instanceof Error ? error.message : 'Unable to adjust stock.',
      })
    }
  }

  const stockColumns: Array<TableColumn<Product>> = [
    {
      key: 'name',
      header: 'Product',
      render: (row) => (
        <div>
          <p className="font-semibold text-slate-900">{row.name}</p>
          <p className="text-xs text-slate-500">{row.sku}</p>
        </div>
      ),
    },
    {
      key: 'stock',
      header: 'Current Stock',
      align: 'right',
      render: (row) => (
        <Badge variant={row.stock <= 0 ? 'danger' : row.stock <= row.minStock ? 'warning' : 'success'}>
          {row.stock} {row.unit}
        </Badge>
      ),
    },
    {
      key: 'minStock',
      header: 'Min Alert',
      align: 'right',
      render: (row) => `${row.minStock} ${row.unit}`,
    },
    {
      key: 'valuation',
      header: 'Cost Valuation',
      align: 'right',
      render: (row) => formatINR(Math.max(0, row.stock) * row.purchasePrice),
    },
    ...(canAdjust
      ? [
          {
            key: 'action',
            header: 'Ledger Entry',
            align: 'right' as const,
            render: (row: Product) => (
              <Button size="sm" variant="outline" onClick={() => openAdjustmentModal(row.id)}>
                Adjust Stock
              </Button>
            ),
          },
        ]
      : []),
  ]

  const ledgerColumns: Array<TableColumn<StockMovement>> = [
    {
      key: 'createdAt',
      header: 'Timestamp',
      render: (row) => (
        <span className="text-xs text-slate-500">
          {new Date(row.createdAt).toLocaleString('en-IN')}
        </span>
      ),
    },
    {
      key: 'product',
      header: 'Product',
      render: (row) => (
        <div>
          <p className="font-semibold text-slate-900">{row.productName}</p>
          <p className="text-xs text-slate-400">{row.sku}</p>
        </div>
      ),
    },
    {
      key: 'type',
      header: 'Movement',
      render: (row) => (
        <Badge variant={movementLabels[row.type].variant}>{movementLabels[row.type].label}</Badge>
      ),
    },
    {
      key: 'delta',
      header: 'Delta',
      align: 'right',
      render: (row) => (
        <span className={row.quantityDelta >= 0 ? 'font-bold text-emerald-700' : 'font-bold text-red-600'}>
          {row.quantityDelta > 0 ? `+${row.quantityDelta}` : row.quantityDelta}
        </span>
      ),
    },
    {
      key: 'balance',
      header: 'Prev → New',
      align: 'right',
      render: (row) => `${row.previousStock} → ${row.newStock}`,
    },
    {
      key: 'reason',
      header: 'Reason & Actor',
      render: (row) => (
        <div>
          <p className="text-xs font-medium text-slate-800">{row.reason}</p>
          <p className="text-[11px] text-slate-400">{row.performedBy}</p>
        </div>
      ),
    },
  ]

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Inventory & Stock Ledger</h2>
          <p className="mt-1 text-sm text-slate-500">
            Branch-specific stock levels, purchase entries, damaged/expired write-offs, and audit ledger.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="w-full sm:w-72">
            <Select
              aria-label="Select branch"
              value={activeBranch.id}
              onChange={(e) => setActiveBranchId(e.target.value)}
              options={branches.map((b) => ({ value: b.id, label: `${b.code} · ${b.name}` }))}
            />
          </div>
          {canAdjust && (
            <Button onClick={() => openAdjustmentModal()}>
              <PlusCircle size={16} />
              Record Stock Entry
            </Button>
          )}
        </div>
      </div>

      {/* Inventory Valuation KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardContent>
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Inventory Cost Valuation</span>
              <IndianRupee size={16} className="text-blue-600" />
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-900">{formatINR(valuation.costValue)}</p>
            <p className="mt-1 text-xs text-slate-400">{valuation.totalUnits} total units on hand</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent>
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Retail Stock Value</span>
              <Boxes size={16} className="text-emerald-600" />
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-900">{formatINR(valuation.retailValue)}</p>
            <p className="mt-1 text-xs text-slate-400">Negative stock: {settings.allowNegativeStock ? 'Allowed' : 'Blocked'}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent>
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Low-Stock Alerts</span>
              <AlertTriangle size={16} className="text-amber-600" />
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-900">{lowStockProducts.length}</p>
            <p className="mt-1 text-xs text-amber-700">At or below minimum threshold</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent>
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Branch Ledger Entries</span>
              <ArrowLeftRight size={16} className="text-violet-600" />
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-900">{branchMovements.length}</p>
            <p className="mt-1 text-xs text-slate-400">{activeBranch.name}</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>{tab === 'stock' ? 'Current Branch Stock' : 'Stock Movement Ledger'}</CardTitle>
            <CardDescription>
              All stock additions and deductions are recorded as auditable ledger entries.
            </CardDescription>
          </div>
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-1">
            <button
              type="button"
              onClick={() => setTab('stock')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold ${
                tab === 'stock' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              Stock Levels
            </button>
            <button
              type="button"
              onClick={() => setTab('ledger')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold ${
                tab === 'ledger' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              Movement Ledger ({branchMovements.length})
            </button>
          </div>
        </CardHeader>

        {tab === 'stock' ? (
          <DataTable
            columns={stockColumns}
            data={products.filter((p) => p.active)}
            getRowKey={(row) => row.id}
          />
        ) : (
          <DataTable
            columns={ledgerColumns}
            data={branchMovements}
            getRowKey={(row) => row.id}
            emptyMessage="No stock movements recorded for this branch yet."
          />
        )}
      </Card>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={`Record Stock Movement (${activeBranch.code})`}
        description="Updates branch inventory atomically and appends an immutable ledger entry."
        footer={
          <>
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="stock-movement-form">
              Post Ledger Entry
            </Button>
          </>
        }
      >
        <form
          id="stock-movement-form"
          onSubmit={form.handleSubmit(onSubmitMovement)}
          className="space-y-4"
        >
          <Select
            id="mov-product"
            label="Product"
            options={products
              .filter((p) => p.active)
              .map((p) => ({ value: p.id, label: `${p.name} (Stock: ${p.stock})` }))}
            {...form.register('productId')}
          />
          <Select
            id="mov-type"
            label="Movement Type"
            options={[
              { value: 'purchase', label: 'Purchase Entry (+)' },
              { value: 'adjustment_add', label: 'Stock Addition (+)' },
              { value: 'return', label: 'Return Restock (+)' },
              { value: 'adjustment_remove', label: 'Stock Deduction (-)' },
              { value: 'damaged', label: 'Damaged Goods (-)' },
              { value: 'expired', label: 'Expired Goods (-)' },
            ]}
            {...form.register('type')}
          />
          <Input
            id="mov-qty"
            label="Quantity"
            type="number"
            min={1}
            error={form.formState.errors.quantity?.message}
            {...form.register('quantity', { valueAsNumber: true })}
          />
          <Input
            id="mov-reason"
            label="Reason / Reference (PO #, audit note)"
            error={form.formState.errors.reason?.message}
            {...form.register('reason')}
          />
        </form>
      </Modal>
    </div>
  )
}
