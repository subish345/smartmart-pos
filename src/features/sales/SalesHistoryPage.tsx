import { useMemo, useState } from 'react'
import { Eye, RotateCcw, Search, ShieldAlert, XCircle } from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { Select } from '../../components/ui/Select'
import { Badge } from '../../components/ui/Badge'
import { Modal } from '../../components/ui/Modal'
import { useToast } from '../../components/ui/Toast'
import { DataTable, type TableColumn } from '../../components/tables/DataTable'
import { InvoiceTemplate } from '../../components/invoices/InvoiceTemplate'
import { usePosStore } from '../../services/PosStoreContext'
import { hasPermission } from '../../services/permissions'
import type { InvoiceTemplateFormat, Sale } from '../../types/pos'
import { formatINR } from '../../utils/currency'

/** Searchable Sales History with A4/Thermal Invoice Re-printing, Refunds, and Authorized Cancellations. */
export function SalesHistoryPage() {
  const {
    sales,
    refunds,
    branches,
    settings,
    activeRole,
    activeActor,
    processSaleRefundOrCancel,
  } = usePosStore()
  const { toast } = useToast()

  const canReadAll = hasPermission(activeRole, 'sales:read_all')
  const canRefund = hasPermission(activeRole, 'sales:refund')
  const canCancel = hasPermission(activeRole, 'sales:cancel')

  const [search, setSearch] = useState('')
  const [branchFilter, setBranchFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [paymentFilter, setPaymentFilter] = useState('all')

  const [viewingSale, setViewingSale] = useState<Sale | null>(null)
  const [invoiceFormat, setInvoiceFormat] = useState<InvoiceTemplateFormat>(
    settings.defaultInvoiceFormat,
  )
  const [refundTarget, setRefundTarget] = useState<{ sale: Sale; mode: 'refund' | 'cancel' } | null>(
    null,
  )
  const [refundAmount, setRefundAmount] = useState(0)
  const [refundReason, setRefundReason] = useState('')
  const [restockItems, setRestockItems] = useState(true)

  const filteredSales = useMemo(() => {
    const q = search.trim().toLowerCase()
    return sales.filter((sale) => {
      if (!canReadAll && sale.cashierId !== activeActor.id) return false
      if (branchFilter !== 'all' && sale.branchId !== branchFilter) return false
      if (statusFilter !== 'all' && sale.status !== statusFilter) return false
      if (paymentFilter !== 'all' && sale.paymentMethod !== paymentFilter) return false
      if (!q) return true
      return (
        sale.invoiceNumber.toLowerCase().includes(q) ||
        sale.customerName.toLowerCase().includes(q) ||
        sale.cashierName.toLowerCase().includes(q)
      )
    })
  }, [sales, canReadAll, activeActor.id, branchFilter, statusFilter, paymentFilter, search])

  function openRefundModal(sale: Sale, mode: 'refund' | 'cancel') {
    setRefundTarget({ sale, mode })
    setRefundAmount(sale.total)
    setRefundReason('')
    setRestockItems(true)
  }

  async function handleConfirmRefund() {
    if (!refundTarget) return
    if (refundReason.trim().length < 3) {
      toast({
        variant: 'warning',
        title: 'Reason required',
        description: 'Enter an audit reason for the refund or cancellation.',
      })
      return
    }
    try {
      const appliedAmount =
        refundTarget.mode === 'cancel' ? refundTarget.sale.total : refundAmount
      await processSaleRefundOrCancel({
        saleId: refundTarget.sale.id,
        reason: refundReason,
        refundAmount: appliedAmount,
        restockItems,
        mode: refundTarget.mode,
      })
      toast({
        variant: 'success',
        title:
          refundTarget.mode === 'cancel'
            ? `Invoice ${refundTarget.sale.invoiceNumber} cancelled`
            : `Refund recorded for ${refundTarget.sale.invoiceNumber}`,
        description: `Amount: ${formatINR(appliedAmount)} · Original line items preserved.`,
      })
      setRefundTarget(null)
    } catch (error) {
      toast({
        variant: 'error',
        title: 'Action blocked',
        description: error instanceof Error ? error.message : 'Unable to process request.',
      })
    }
  }

  const columns: Array<TableColumn<Sale>> = [
    {
      key: 'invoice',
      header: 'Invoice #',
      render: (row) => (
        <div>
          <p className="font-semibold text-blue-600">{row.invoiceNumber}</p>
          <p className="text-[11px] text-slate-400">
            {new Date(row.createdAt).toLocaleString('en-IN')}
          </p>
        </div>
      ),
    },
    {
      key: 'customer',
      header: 'Customer',
      render: (row) => row.customerName,
    },
    {
      key: 'branch',
      header: 'Branch / Cashier',
      render: (row) => (
        <div className="text-xs">
          <p className="font-medium text-slate-800">{row.branchName}</p>
          <p className="text-slate-400">{row.cashierName}</p>
        </div>
      ),
    },
    {
      key: 'payment',
      header: 'Payment',
      render: (row) => <Badge variant="neutral">{row.paymentMethod}</Badge>,
    },
    {
      key: 'total',
      header: 'Total',
      align: 'right',
      render: (row) => <span className="font-bold text-slate-900">{formatINR(row.total)}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => (
        <Badge
          variant={
            row.status === 'Completed'
              ? 'success'
              : row.status === 'Cancelled'
                ? 'danger'
                : 'warning'
          }
        >
          {row.status}
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (row) => (
        <div className="flex justify-end gap-1.5">
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setInvoiceFormat(settings.defaultInvoiceFormat)
              setViewingSale(row)
            }}
          >
            <Eye size={13} />
            Invoice
          </Button>
          {row.status === 'Completed' && canRefund && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => openRefundModal(row, 'refund')}
              aria-label={`Refund ${row.invoiceNumber}`}
              title="Process Return / Refund"
            >
              <RotateCcw size={13} className="text-amber-600" />
            </Button>
          )}
          {row.status === 'Completed' && canCancel && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => openRefundModal(row, 'cancel')}
              aria-label={`Cancel ${row.invoiceNumber}`}
              title="Authorize Cancellation"
            >
              <XCircle size={13} className="text-red-600" />
            </Button>
          )}
        </div>
      ),
    },
  ]

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-900">Sales History & Invoices</h2>
        <p className="mt-1 text-sm text-slate-500">
          Immutable transaction ledger with thermal/A4 invoice printing, returns, and authorized cancellations.
        </p>
      </div>

      {!canReadAll && (
        <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-xs text-blue-900">
          Cashier scope active: showing transactions recorded by <strong>{activeActor.name}</strong> only.
        </div>
      )}

      <Card>
        <CardHeader>
          <div className="grid w-full gap-3 md:grid-cols-4">
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Invoice #, customer, cashier..."
              leftIcon={<Search size={16} />}
            />
            <Select
              aria-label="Filter by branch"
              value={branchFilter}
              onChange={(e) => setBranchFilter(e.target.value)}
              options={[
                { value: 'all', label: 'All Branches' },
                ...branches.map((b) => ({ value: b.id, label: b.name })),
              ]}
            />
            <Select
              aria-label="Filter by payment method"
              value={paymentFilter}
              onChange={(e) => setPaymentFilter(e.target.value)}
              options={[
                { value: 'all', label: 'All Payment Modes' },
                { value: 'Cash', label: 'Cash' },
                { value: 'UPI', label: 'UPI' },
                { value: 'Card', label: 'Card' },
                { value: 'Split', label: 'Split' },
              ]}
            />
            <Select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              options={[
                { value: 'all', label: 'All Statuses' },
                { value: 'Completed', label: 'Completed' },
                { value: 'Partially Refunded', label: 'Partially Refunded' },
                { value: 'Refunded', label: 'Refunded' },
                { value: 'Cancelled', label: 'Cancelled' },
              ]}
            />
          </div>
        </CardHeader>

        <DataTable
          columns={columns}
          data={filteredSales}
          getRowKey={(row) => row.id}
          emptyMessage="No sales match your search filters."
        />
      </Card>

      {refunds.length > 0 && (
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Recorded Refunds & Cancellations</CardTitle>
              <CardDescription>
                Original invoices remain unmodified; adjustments are tracked as separate refund records.
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent className="space-y-2">
            {refunds.map((ref) => (
              <div
                key={ref.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50 px-4 py-2.5 text-xs"
              >
                <div>
                  <span className="font-bold text-slate-900">{ref.invoiceNumber}</span>
                  <span className="mx-2 text-slate-400">·</span>
                  <span className="text-slate-700">{ref.reason}</span>
                  <p className="text-[11px] text-slate-400">
                    Authorized by {ref.authorizedBy} · Restocked: {ref.restockItems ? 'Yes' : 'No'}
                  </p>
                </div>
                <Badge variant="warning">-{formatINR(ref.refundAmount)}</Badge>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* View / Print Invoice Modal */}
      <Modal
        open={Boolean(viewingSale)}
        onClose={() => setViewingSale(null)}
        title={viewingSale ? `Invoice ${viewingSale.invoiceNumber}` : ''}
        description="Switch between 80mm Thermal Receipt and A4 Tax Invoice before printing or saving as PDF."
        size="xl"
      >
        {viewingSale && (
          <InvoiceTemplate
            sale={viewingSale}
            settings={settings}
            format={invoiceFormat}
            onFormatChange={setInvoiceFormat}
          />
        )}
      </Modal>

      {/* Refund / Cancel Authorization Modal */}
      <Modal
        open={Boolean(refundTarget)}
        onClose={() => setRefundTarget(null)}
        title={
          refundTarget?.mode === 'cancel'
            ? `Authorize Cancellation — ${refundTarget.sale.invoiceNumber}`
            : `Process Return / Refund — ${refundTarget?.sale.invoiceNumber ?? ''}`
        }
        description="Historical sale totals and line snapshots are never overwritten."
        footer={
          <>
            <Button variant="outline" onClick={() => setRefundTarget(null)}>
              Dismiss
            </Button>
            <Button variant="danger" onClick={handleConfirmRefund}>
              <ShieldAlert size={15} />
              Confirm {refundTarget?.mode === 'cancel' ? 'Cancellation' : 'Refund'}
            </Button>
          </>
        }
      >
        {refundTarget && (
          <div className="space-y-4">
            <div className="rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
              Original Invoice Total: <strong className="text-slate-900">{formatINR(refundTarget.sale.total)}</strong>
            </div>
            {refundTarget.mode === 'refund' && (
              <Input
                id="refund-amount"
                label="Refund Amount (₹)"
                type="number"
                step="0.01"
                max={refundTarget.sale.total}
                min={1}
                value={refundAmount}
                onChange={(e) => setRefundAmount(Number(e.target.value))}
              />
            )}
            <Input
              id="refund-reason"
              label="Authorization Reason"
              placeholder="e.g., Customer returned unopened item"
              value={refundReason}
              onChange={(e) => setRefundReason(e.target.value)}
            />
            <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
              <input
                type="checkbox"
                checked={restockItems}
                onChange={(e) => setRestockItems(e.target.checked)}
              />
              Return items back into branch inventory ledger
            </label>
          </div>
        )}
      </Modal>
    </div>
  )
}
