import { Printer } from 'lucide-react'
import { Button } from '../ui/Button'
import { Badge } from '../ui/Badge'
import type { BusinessSettings, InvoiceTemplateFormat, Sale } from '../../types/pos'
import { formatINR } from '../../utils/currency'
import { cn } from '../../utils/cn'

interface InvoiceTemplateProps {
  sale: Sale
  settings: BusinessSettings
  format: InvoiceTemplateFormat
  onFormatChange?: (format: InvoiceTemplateFormat) => void
  onPrint?: () => void
}

/**
 * Configurable commercial invoice renderer supporting 80mm thermal receipts and A4 GST tax invoices.
 * Clearly distinguishes Demonstration Invoices from legally compliant production GST invoices.
 */
export function InvoiceTemplate({
  sale,
  settings,
  format,
  onFormatChange,
  onPrint = () => window.print(),
}: InvoiceTemplateProps) {
  const isA4 = format === 'a4'

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        {onFormatChange && (
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-1">
            <button
              type="button"
              onClick={() => onFormatChange('thermal')}
              className={cn(
                'rounded-md px-3 py-1.5 text-xs font-semibold transition-colors',
                !isA4 ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900',
              )}
            >
              80mm Thermal
            </button>
            <button
              type="button"
              onClick={() => onFormatChange('a4')}
              className={cn(
                'rounded-md px-3 py-1.5 text-xs font-semibold transition-colors',
                isA4 ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900',
              )}
            >
              A4 Tax Invoice
            </button>
          </div>
        )}

        <Button size="sm" onClick={onPrint}>
          <Printer size={15} />
          Print / Save PDF
        </Button>
      </div>

      <div
        id="receipt-content"
        className={cn(
          'mx-auto rounded-lg border bg-white text-slate-900',
          isA4
            ? 'max-w-3xl border-slate-200 p-8 shadow-sm'
            : 'max-w-sm border-dashed border-slate-300 p-5 font-mono text-xs',
        )}
      >
        {/* Store Header */}
        <div className={cn(isA4 ? 'flex items-start justify-between border-b border-slate-200 pb-5' : 'text-center')}>
          <div>
            <h2 className={cn('font-bold text-slate-900', isA4 ? 'text-2xl' : 'text-lg')}>
              {settings.businessName}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">{sale.branchName}</p>
            <p className="mt-0.5 text-xs text-slate-500">{settings.address}</p>
            {settings.gstin && (
              <p className="mt-1 text-xs font-semibold text-slate-700">
                GSTIN: {settings.gstin} · Ph: {settings.phone}
              </p>
            )}
          </div>

          <div className={cn(isA4 ? 'text-right' : 'mt-3')}>
            <Badge variant={sale.isDemo ? 'warning' : 'primary'}>
              {sale.isDemo ? 'TAX INVOICE — DEMO' : 'TAX INVOICE'}
            </Badge>
            <p className="mt-2 text-xs font-bold text-slate-800">{sale.invoiceNumber}</p>
            <p className="text-[11px] text-slate-500">
              {new Date(sale.createdAt).toLocaleString('en-IN')}
            </p>
          </div>
        </div>

        {/* Customer & Meta */}
        <div
          className={cn(
            'my-4 grid gap-2 border-y py-3 text-xs',
            isA4 ? 'grid-cols-2 border-slate-200' : 'grid-cols-1 border-dashed border-slate-300',
          )}
        >
          <div>
            <span className="font-semibold text-slate-600">Billed To: </span>
            <span className="font-semibold text-slate-900">{sale.customerName}</span>
          </div>
          <div className={isA4 ? 'text-right' : ''}>
            <span className="font-semibold text-slate-600">Cashier: </span>
            <span>{sale.cashierName}</span>
            <span className="ml-2 font-semibold text-slate-600">Status: </span>
            <span>{sale.status}</span>
          </div>
        </div>

        {/* Line Items */}
        {isA4 ? (
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase text-slate-500">
              <tr>
                <th className="px-3 py-2.5">Item / SKU</th>
                <th className="px-3 py-2.5 text-right">Qty</th>
                <th className="px-3 py-2.5 text-right">Rate</th>
                <th className="px-3 py-2.5 text-right">GST %</th>
                <th className="px-3 py-2.5 text-right">Tax</th>
                <th className="px-3 py-2.5 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {sale.items.map((item) => (
                <tr key={`${item.productId}-${item.sku}`}>
                  <td className="px-3 py-2.5">
                    <p className="font-semibold text-slate-900">{item.name}</p>
                    <p className="text-[11px] text-slate-400">
                      {item.sku} · {item.taxMode}
                    </p>
                  </td>
                  <td className="px-3 py-2.5 text-right">{item.quantity}</td>
                  <td className="px-3 py-2.5 text-right">{formatINR(item.unitPrice)}</td>
                  <td className="px-3 py-2.5 text-right">{item.taxRate}%</td>
                  <td className="px-3 py-2.5 text-right">{formatINR(item.taxAmount)}</td>
                  <td className="px-3 py-2.5 text-right font-semibold">{formatINR(item.lineTotal)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div className="space-y-2">
            {sale.items.map((item) => (
              <div key={`${item.productId}-${item.sku}`} className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-semibold text-slate-900">
                    {item.name} × {item.quantity}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {formatINR(item.unitPrice)} · GST {item.taxRate}% ({item.taxMode})
                  </p>
                </div>
                <span className="font-semibold">{formatINR(item.lineTotal)}</span>
              </div>
            ))}
          </div>
        )}

        {/* Totals */}
        <div
          className={cn(
            'mt-4 space-y-1.5 border-t pt-3 text-xs',
            isA4 ? 'ml-auto max-w-xs border-slate-200' : 'border-dashed border-slate-300',
          )}
        >
          <div className="flex justify-between text-slate-600">
            <span>Subtotal</span>
            <span>{formatINR(sale.subtotal)}</span>
          </div>
          {sale.discount > 0 && (
            <div className="flex justify-between text-emerald-700">
              <span>Discount</span>
              <span>-{formatINR(sale.discount)}</span>
            </div>
          )}
          {sale.igst > 0 ? (
            <div className="flex justify-between text-slate-600">
              <span>IGST</span>
              <span>{formatINR(sale.igst)}</span>
            </div>
          ) : (
            <>
              <div className="flex justify-between text-slate-600">
                <span>CGST</span>
                <span>{formatINR(sale.cgst)}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>SGST</span>
                <span>{formatINR(sale.sgst)}</span>
              </div>
            </>
          )}
          {sale.roundingAdjustment !== 0 && (
            <div className="flex justify-between text-slate-500">
              <span>Round Off</span>
              <span>{sale.roundingAdjustment > 0 ? `+${sale.roundingAdjustment.toFixed(2)}` : sale.roundingAdjustment.toFixed(2)}</span>
            </div>
          )}
          <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-bold text-slate-900">
            <span>Grand Total</span>
            <span>{formatINR(sale.total)}</span>
          </div>
          <p className="pt-1 text-slate-600">
            Payment: <span className="font-semibold">{sale.paymentMethod}</span>
            {sale.isDemo && sale.paymentMethod !== 'Cash' && ' (Demo simulation)'}
          </p>
          {sale.paymentMethod === 'Split' && sale.splitDetails && (
            <p className="text-[11px] text-slate-500">
              Cash {formatINR(sale.splitDetails.cash)} · UPI {formatINR(sale.splitDetails.upi)} · Card{' '}
              {formatINR(sale.splitDetails.card)}
            </p>
          )}
        </div>

        <p className="mt-5 text-center text-xs font-medium text-slate-700">{settings.receiptFooter}</p>
        {sale.isDemo && (
          <p className="mt-1.5 text-center text-[11px] font-semibold text-amber-700">
            Demonstration invoice — not a valid GST tax invoice
          </p>
        )}
      </div>
    </div>
  )
}
