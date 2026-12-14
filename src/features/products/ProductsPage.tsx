import { useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import {
  Archive,
  Download,
  Edit3,
  PackagePlus,
  RotateCcw,
  Search,
  Upload,
} from 'lucide-react'
import { Card, CardHeader } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { Select } from '../../components/ui/Select'
import { Badge } from '../../components/ui/Badge'
import { Modal } from '../../components/ui/Modal'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { useToast } from '../../components/ui/Toast'
import { DataTable, type TableColumn } from '../../components/tables/DataTable'
import { usePosStore } from '../../services/PosStoreContext'
import { DEMO_CATEGORIES } from '../../services/demo/demoData'
import { hasPermission } from '../../services/permissions'
import type { Product } from '../../types/pos'
import { formatINR } from '../../utils/currency'
import { downloadCsv, parseCsvRows } from '../../utils/csv'

const productSchema = z.object({
  sku: z.string().trim().min(2, 'SKU is required'),
  barcode: z.string().trim().min(4, 'Barcode must be at least 4 characters'),
  name: z.string().trim().min(2, 'Product name is required'),
  description: z.string().trim().optional(),
  category: z.string().trim().min(1, 'Category is required'),
  brand: z.string().trim().optional(),
  unit: z.string().trim().min(1, 'Unit is required'),
  purchasePrice: z.number().min(0, 'Purchase price must be >= 0'),
  price: z.number().positive('Selling price must be > 0'),
  taxRate: z.number().min(0).max(40),
  taxMode: z.enum(['exclusive', 'inclusive']),
  minStock: z.number().int().min(0),
  initialStock: z.number().int().min(0).optional(),
  active: z.boolean(),
})

type ProductFormValues = z.infer<typeof productSchema>

const SAMPLE_IMPORT_CSV = `sku,barcode,name,category,brand,unit,purchasePrice,price,taxRate,taxMode,minStock,initialStock
GRC-SUGAR-1K,8901234560001,Madhur Sugar 1kg,Grocery,Madhur,pack,44,52,5,exclusive,15,30
BEV-TEA-250,8901234560002,Tata Tea Gold 250g,Beverages,Tata,pack,120,148,5,exclusive,10,20`

/** Full Product Catalog Management with Zod-validated CRUD, CSV export/import, and safe archiving. */
export function ProductsPage() {
  const {
    products,
    activeRole,
    activeBranch,
    upsertProduct,
    bulkImportProducts,
    archiveOrDeleteProduct,
    restoreProduct,
  } = usePosStore()
  const { toast } = useToast()

  const canWrite = hasPermission(activeRole, 'products:write')

  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('All')
  const [showArchived, setShowArchived] = useState(false)
  const [modalOpen, setModalOpen] = useState(false)
  const [editingProduct, setEditingProduct] = useState<Product | null>(null)
  const [archiveTarget, setArchiveTarget] = useState<Product | null>(null)
  const [importOpen, setImportOpen] = useState(false)
  const [csvText, setCsvText] = useState(SAMPLE_IMPORT_CSV)

  const form = useForm<ProductFormValues>({
    resolver: zodResolver(productSchema),
    defaultValues: {
      sku: '',
      barcode: '',
      name: '',
      description: '',
      category: 'Grocery',
      brand: '',
      unit: 'pack',
      purchasePrice: 0,
      price: 0,
      taxRate: 5,
      taxMode: 'exclusive',
      minStock: 10,
      initialStock: 0,
      active: true,
    },
  })

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase()
    return products.filter((p) => {
      if (!showArchived && !p.active) return false
      if (category !== 'All' && p.category !== category) return false
      if (!q) return true
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.barcode.includes(q) ||
        (p.brand?.toLowerCase().includes(q) ?? false)
      )
    })
  }, [products, search, category, showArchived])

  function openCreateModal() {
    setEditingProduct(null)
    form.reset({
      sku: '',
      barcode: '',
      name: '',
      description: '',
      category: 'Grocery',
      brand: '',
      unit: 'pack',
      purchasePrice: 0,
      price: 0,
      taxRate: 5,
      taxMode: 'exclusive',
      minStock: 10,
      initialStock: 0,
      active: true,
    })
    setModalOpen(true)
  }

  function openEditModal(product: Product) {
    setEditingProduct(product)
    form.reset({
      sku: product.sku,
      barcode: product.barcode,
      name: product.name,
      description: product.description ?? '',
      category: product.category,
      brand: product.brand ?? '',
      unit: product.unit,
      purchasePrice: product.purchasePrice,
      price: product.price,
      taxRate: product.taxRate,
      taxMode: product.taxMode,
      minStock: product.minStock,
      initialStock: product.stock,
      active: product.active,
    })
    setModalOpen(true)
  }

  async function onSubmitProduct(values: ProductFormValues) {
    try {
      await upsertProduct({
        id: editingProduct?.id,
        ...values,
      })
      toast({
        variant: 'success',
        title: editingProduct ? 'Product updated' : 'Product created',
        description: `${values.name} (${values.sku}) saved.`,
      })
      setModalOpen(false)
    } catch (error) {
      toast({
        variant: 'error',
        title: 'Unable to save product',
        description: error instanceof Error ? error.message : 'Unexpected error',
      })
    }
  }

  function handleExportCsv() {
    downloadCsv(
      'smartmart-products.csv',
      [
        'sku',
        'barcode',
        'name',
        'category',
        'brand',
        'unit',
        'purchasePrice',
        'sellingPrice',
        'taxRate',
        'taxMode',
        'minStock',
        'currentStock',
        'active',
      ],
      filteredProducts.map((p) => [
        p.sku,
        p.barcode,
        p.name,
        p.category,
        p.brand ?? '',
        p.unit,
        p.purchasePrice,
        p.price,
        p.taxRate,
        p.taxMode,
        p.minStock,
        p.stock,
        p.active,
      ]),
    )
    toast({
      variant: 'info',
      title: 'Products exported',
      description: `Downloaded ${filteredProducts.length} product rows as CSV.`,
    })
  }

  async function handleBulkImport() {
    try {
      const rows = parseCsvRows(csvText)
      if (rows.length < 2) {
        toast({
          variant: 'warning',
          title: 'Invalid CSV',
          description: 'Provide a header row and at least one product row.',
        })
        return
      }

      const [header, ...dataRows] = rows
      const idx = (name: string) => header.findIndex((h) => h.toLowerCase() === name.toLowerCase())

      const parsed = dataRows.map((cols) => ({
        sku: cols[idx('sku')] || `SKU-${Date.now()}`,
        barcode: cols[idx('barcode')] || `${Date.now()}`,
        name: cols[idx('name')] || 'Unnamed Product',
        category: cols[idx('category')] || 'Grocery',
        brand: cols[idx('brand')] || '',
        unit: cols[idx('unit')] || 'pack',
        purchasePrice: Number(cols[idx('purchasePrice')] || 0),
        price: Number(cols[idx('price')] || 1),
        taxRate: Number(cols[idx('taxRate')] || 5),
        taxMode: (cols[idx('taxMode')] === 'inclusive' ? 'inclusive' : 'exclusive') as
          | 'inclusive'
          | 'exclusive',
        minStock: Number(cols[idx('minStock')] || 10),
        initialStock: Number(cols[idx('initialStock')] || 0),
        active: true,
      }))

      const count = await bulkImportProducts(parsed)
      toast({
        variant: 'success',
        title: 'Bulk import complete',
        description: `Added ${count} products to ${activeBranch.name}.`,
      })
      setImportOpen(false)
    } catch (error) {
      toast({
        variant: 'error',
        title: 'Bulk import failed',
        description: error instanceof Error ? error.message : 'Check CSV syntax.',
      })
    }
  }

  const columns: Array<TableColumn<Product>> = [
    {
      key: 'name',
      header: 'Product / SKU',
      render: (row) => (
        <div>
          <p className="font-semibold text-slate-900">{row.name}</p>
          <p className="text-xs text-slate-500">
            {row.sku} · Barcode: {row.barcode}
          </p>
        </div>
      ),
    },
    {
      key: 'category',
      header: 'Category',
      render: (row) => (
        <div>
          <span className="text-sm text-slate-700">{row.category}</span>
          {row.brand && <p className="text-xs text-slate-400">{row.brand}</p>}
        </div>
      ),
    },
    {
      key: 'price',
      header: 'Cost / Selling',
      align: 'right',
      render: (row) => (
        <div>
          <p className="font-semibold text-slate-900">{formatINR(row.price)}</p>
          <p className="text-xs text-slate-400">Cost: {formatINR(row.purchasePrice)}</p>
        </div>
      ),
    },
    {
      key: 'tax',
      header: 'GST',
      render: (row) => (
        <Badge variant="neutral">
          {row.taxRate}% ({row.taxMode === 'inclusive' ? 'Incl.' : 'Excl.'})
        </Badge>
      ),
    },
    {
      key: 'stock',
      header: `Stock (${activeBranch.code})`,
      align: 'right',
      render: (row) => (
        <Badge variant={row.stock <= 0 ? 'danger' : row.stock <= row.minStock ? 'warning' : 'success'}>
          {row.stock} {row.unit}
        </Badge>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => (
        <Badge variant={row.active ? 'success' : 'neutral'}>
          {row.active ? 'Active' : 'Archived'}
        </Badge>
      ),
    },
    ...(canWrite
      ? [
          {
            key: 'actions',
            header: 'Actions',
            align: 'right' as const,
            render: (row: Product) => (
              <div className="flex justify-end gap-1.5">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => openEditModal(row)}
                  aria-label={`Edit ${row.name}`}
                >
                  <Edit3 size={13} />
                </Button>
                {row.active ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setArchiveTarget(row)}
                    aria-label={`Archive ${row.name}`}
                  >
                    <Archive size={13} className="text-red-600" />
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={async () => {
                      await restoreProduct(row.id)
                      toast({ variant: 'success', title: `${row.name} restored` })
                    }}
                    aria-label={`Restore ${row.name}`}
                  >
                    <RotateCcw size={13} className="text-emerald-600" />
                  </Button>
                )}
              </div>
            ),
          },
        ]
      : []),
  ]

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Product Catalog</h2>
          <p className="mt-1 text-sm text-slate-500">
            Manage SKUs, barcodes, GST classifications, and pricing for {activeBranch.name}.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={handleExportCsv}>
            <Download size={16} />
            Export CSV
          </Button>
          {canWrite && (
            <>
              <Button variant="outline" onClick={() => setImportOpen(true)}>
                <Upload size={16} />
                Bulk Import
              </Button>
              <Button onClick={openCreateModal}>
                <PackagePlus size={16} />
                Add Product
              </Button>
            </>
          )}
        </div>
      </div>

      {!canWrite && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          Read-only catalog access for <strong>{activeRole}</strong>. Managers or Business Owners are required to create, edit, or archive products.
        </div>
      )}

      <Card>
        <CardHeader>
          <div className="grid w-full gap-3 md:grid-cols-4">
            <div className="md:col-span-2">
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by product name, SKU, barcode, or brand..."
                leftIcon={<Search size={16} />}
              />
            </div>
            <Select
              aria-label="Filter by category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              options={DEMO_CATEGORIES.map((c) => ({ value: c, label: c }))}
            />
            <label className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700">
              <input
                type="checkbox"
                checked={showArchived}
                onChange={(e) => setShowArchived(e.target.checked)}
              />
              Show archived items
            </label>
          </div>
        </CardHeader>

        <DataTable
          columns={columns}
          data={filteredProducts}
          getRowKey={(row) => row.id}
          emptyMessage="No products match the current filters."
        />
      </Card>

      {/* Product Create/Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingProduct ? `Edit ${editingProduct.name}` : 'Add New Product'}
        description="Configure SKU, barcode, cost/selling price, and GST tax slab."
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="product-upsert-form">
              {editingProduct ? 'Save Changes' : 'Create Product'}
            </Button>
          </>
        }
      >
        <form
          id="product-upsert-form"
          onSubmit={form.handleSubmit(onSubmitProduct)}
          className="grid gap-4 sm:grid-cols-2"
        >
          <Input
            id="prod-name"
            label="Product Name"
            error={form.formState.errors.name?.message}
            {...form.register('name')}
          />
          <Input
            id="prod-sku"
            label="SKU"
            error={form.formState.errors.sku?.message}
            {...form.register('sku')}
          />
          <Input
            id="prod-barcode"
            label="Barcode (EAN / UPC)"
            error={form.formState.errors.barcode?.message}
            {...form.register('barcode')}
          />
          <Select
            id="prod-category"
            label="Category"
            options={DEMO_CATEGORIES.filter((c) => c !== 'All').map((c) => ({
              value: c,
              label: c,
            }))}
            {...form.register('category')}
          />
          <Input id="prod-brand" label="Brand" {...form.register('brand')} />
          <Input
            id="prod-unit"
            label="Unit (pack, kg, bottle)"
            error={form.formState.errors.unit?.message}
            {...form.register('unit')}
          />
          <Input
            id="prod-cost"
            label="Purchase Price (₹)"
            type="number"
            step="0.01"
            error={form.formState.errors.purchasePrice?.message}
            {...form.register('purchasePrice', { valueAsNumber: true })}
          />
          <Input
            id="prod-price"
            label="Selling Price (₹)"
            type="number"
            step="0.01"
            error={form.formState.errors.price?.message}
            {...form.register('price', { valueAsNumber: true })}
          />
          <Select
            id="prod-tax-rate"
            label="GST Slab"
            options={[
              { value: '0', label: '0% (Exempt)' },
              { value: '5', label: '5% GST' },
              { value: '12', label: '12% GST' },
              { value: '18', label: '18% GST' },
              { value: '28', label: '28% GST' },
            ]}
            {...form.register('taxRate', { valueAsNumber: true })}
          />
          <Select
            id="prod-tax-mode"
            label="Tax Pricing Mode"
            options={[
              { value: 'exclusive', label: 'Tax Exclusive (+ GST at billing)' },
              { value: 'inclusive', label: 'Tax Inclusive (MRP includes GST)' },
            ]}
            {...form.register('taxMode')}
          />
          <Input
            id="prod-min-stock"
            label="Minimum Stock Threshold"
            type="number"
            error={form.formState.errors.minStock?.message}
            {...form.register('minStock', { valueAsNumber: true })}
          />
          {!editingProduct && (
            <Input
              id="prod-init-stock"
              label={`Opening Stock (${activeBranch.code})`}
              type="number"
              {...form.register('initialStock', { valueAsNumber: true })}
            />
          )}
        </form>
      </Modal>

      {/* Bulk CSV Import Modal */}
      <Modal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title="Bulk Import Products (CSV)"
        description="Paste comma-separated product rows with header line. Products with opening stock create ledger entries."
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setImportOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleBulkImport}>Import Products</Button>
          </>
        }
      >
        <textarea
          value={csvText}
          onChange={(e) => setCsvText(e.target.value)}
          rows={8}
          className="w-full rounded-lg border border-slate-200 p-3 font-mono text-xs text-slate-800"
        />
      </Modal>

      {/* Safe Archive/Delete Confirmation */}
      <ConfirmDialog
        open={Boolean(archiveTarget)}
        onClose={() => setArchiveTarget(null)}
        title="Archive or Delete Product?"
        message={
          archiveTarget
            ? `Products referenced by historical invoices are archived to preserve accounting integrity. Proceed with ${archiveTarget.name}?`
            : ''
        }
        confirmLabel="Confirm"
        variant="danger"
        onConfirm={async () => {
          if (!archiveTarget) return
          const outcome = await archiveOrDeleteProduct(archiveTarget.id)
          toast({
            variant: 'info',
            title: outcome === 'archived' ? 'Product archived' : 'Product deleted',
            description:
              outcome === 'archived'
                ? `${archiveTarget.name} was archived because historical sales reference it.`
                : `${archiveTarget.name} had no sales history and was permanently removed.`,
          })
          setArchiveTarget(null)
        }}
      />
    </div>
  )
}
