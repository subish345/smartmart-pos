import { useMemo, useState } from 'react'
import { Download, Info } from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { Select } from '../../components/ui/Select'
import { Badge } from '../../components/ui/Badge'
import { DataTable, type TableColumn } from '../../components/tables/DataTable'
import { usePosStore } from '../../services/PosStoreContext'
import { hasPermission } from '../../services/permissions'
import { formatINR, roundCurrency } from '../../utils/currency'
import { downloadCsv } from '../../utils/csv'

type ReportRange = 'daily' | 'weekly' | 'monthly' | 'annual'

interface ProductPerfRow {
  sku: string
  name: string
  unitsSold: number
  revenue: number
  estimatedProfit: number
}

interface EmployeePerfRow {
  cashierName: string
  ordersCount: number
  revenue: number
}

/**
 * Sales, Category, Tax, Inventory Valuation, and Profit Estimation Reports.
 * Explicitly distinguishes Revenue, Gross Margin, Estimated Profit, and Accounting Profit.
 */
export function ReportsPage() {
  const { sales, products, branches, activeRole } = usePosStore()
  const [range, setRange] = useState<ReportRange>('daily')
  const [branchFilter, setBranchFilter] = useState('all')
  const [referenceNow] = useState(() => Date.now())

  const canViewFinancials = hasPermission(activeRole, 'reports:financial')

  const scopedSales = useMemo(() => {
    const windowMs: Record<ReportRange, number> = {
      daily: 24 * 60 * 60 * 1000,
      weekly: 7 * 24 * 60 * 60 * 1000,
      monthly: 30 * 24 * 60 * 60 * 1000,
      annual: 365 * 24 * 60 * 60 * 1000,
    }
    return sales.filter((s) => {
      if (s.status === 'Cancelled') return false
      if (branchFilter !== 'all' && s.branchId !== branchFilter) return false
      const ts = new Date(s.createdAt).getTime()
      return Number.isNaN(ts) || referenceNow - ts <= windowMs[range] || range === 'annual'
    })
  }, [sales, branchFilter, range, referenceNow])

  const metrics = useMemo(() => {
    let grossRevenue = 0
    let taxCollected = 0
    let estimatedCogs = 0

    const paymentMap = new Map<string, number>()
    const productMap = new Map<string, ProductPerfRow>()
    const categoryMap = new Map<string, number>()
    const employeeMap = new Map<string, EmployeePerfRow>()

    for (const sale of scopedSales) {
      grossRevenue += sale.total
      taxCollected += sale.tax
      paymentMap.set(sale.paymentMethod, roundCurrency((paymentMap.get(sale.paymentMethod) ?? 0) + sale.total))

      const emp = employeeMap.get(sale.cashierName) ?? {
        cashierName: sale.cashierName,
        ordersCount: 0,
        revenue: 0,
      }
      emp.ordersCount += 1
      emp.revenue = roundCurrency(emp.revenue + sale.total)
      employeeMap.set(sale.cashierName, emp)

      for (const item of sale.items) {
        const lineCogs = item.costPrice * item.quantity
        estimatedCogs += lineCogs
        const netExTax = item.lineTotal - item.taxAmount
        const profit = roundCurrency(netExTax - lineCogs)

        const prevProd = productMap.get(item.sku) ?? {
          sku: item.sku,
          name: item.name,
          unitsSold: 0,
          revenue: 0,
          estimatedProfit: 0,
        }
        prevProd.unitsSold += item.quantity
        prevProd.revenue = roundCurrency(prevProd.revenue + item.lineTotal)
        prevProd.estimatedProfit = roundCurrency(prevProd.estimatedProfit + profit)
        productMap.set(item.sku, prevProd)

        const catalogProd = products.find((p) => p.sku === item.sku)
        const cat = catalogProd?.category ?? 'Other'
        categoryMap.set(cat, roundCurrency((categoryMap.get(cat) ?? 0) + item.lineTotal))
      }
    }

    const netSalesExTax = roundCurrency(grossRevenue - taxCollected)
    const grossMarginAmount = roundCurrency(netSalesExTax - estimatedCogs)
    const grossMarginPct = netSalesExTax > 0 ? roundCurrency((grossMarginAmount / netSalesExTax) * 100) : 0
    const stockValuationCost = roundCurrency(
      products.reduce((sum, p) => sum + Math.max(0, p.stock) * p.purchasePrice, 0),
    )

    return {
      grossRevenue: roundCurrency(grossRevenue),
      netSalesExTax,
      taxCollected: roundCurrency(taxCollected),
      grossMarginAmount,
      grossMarginPct,
      stockValuationCost,
      paymentBreakdown: Array.from(paymentMap.entries()).map(([method, amount]) => ({
        method,
        amount,
      })),
      categoryData: Array.from(categoryMap.entries()).map(([category, revenue]) => ({
        category,
        revenue,
      })),
      topProducts: Array.from(productMap.values()).sort((a, b) => b.revenue - a.revenue),
      employeePerf: Array.from(employeeMap.values()).sort((a, b) => b.revenue - a.revenue),
    }
  }, [scopedSales, products])

  function handleExportReport() {
    downloadCsv(
      `smartmart-report-${range}.csv`,
      ['SKU', 'Product', 'Units Sold', 'Revenue (INR)', 'Estimated Gross Profit (INR)'],
      metrics.topProducts.map((p) => [p.sku, p.name, p.unitsSold, p.revenue, p.estimatedProfit]),
    )
  }

  const productCols: Array<TableColumn<ProductPerfRow>> = [
    { key: 'name', header: 'Product', render: (r) => <span className="font-semibold">{r.name}</span> },
    { key: 'sku', header: 'SKU', render: (r) => <span className="text-xs text-slate-500">{r.sku}</span> },
    { key: 'units', header: 'Units Sold', align: 'right', render: (r) => r.unitsSold },
    { key: 'rev', header: 'Revenue', align: 'right', render: (r) => formatINR(r.revenue) },
    ...(canViewFinancials
      ? [
          {
            key: 'profit',
            header: 'Est. Gross Profit',
            align: 'right' as const,
            render: (r: ProductPerfRow) => (
              <span className="font-semibold text-emerald-700">{formatINR(r.estimatedProfit)}</span>
            ),
          },
        ]
      : []),
  ]

  const empCols: Array<TableColumn<EmployeePerfRow>> = [
    { key: 'name', header: 'Cashier / Staff', render: (r) => r.cashierName },
    { key: 'orders', header: 'Invoices', align: 'right', render: (r) => r.ordersCount },
    { key: 'rev', header: 'Billed Total', align: 'right', render: (r) => formatINR(r.revenue) },
  ]

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Reports & Analytics</h2>
          <p className="mt-1 text-sm text-slate-500">
            Sales velocity, GST summary, payment mix, category performance, and estimated gross margins.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="w-40">
            <Select
              aria-label="Report time range"
              value={range}
              onChange={(e) => setRange(e.target.value as ReportRange)}
              options={[
                { value: 'daily', label: 'Daily Report' },
                { value: 'weekly', label: 'Weekly Report' },
                { value: 'monthly', label: 'Monthly Report' },
                { value: 'annual', label: 'Annual Report' },
              ]}
            />
          </div>
          <div className="w-48">
            <Select
              aria-label="Report branch filter"
              value={branchFilter}
              onChange={(e) => setBranchFilter(e.target.value)}
              options={[
                { value: 'all', label: 'All Branches' },
                ...branches.map((b) => ({ value: b.id, label: b.name })),
              ]}
            />
          </div>
          <Button variant="outline" onClick={handleExportReport}>
            <Download size={15} />
            Export CSV
          </Button>
        </div>
      </div>

      {/* Accounting Precision Banner */}
      <div className="flex items-start gap-2.5 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-xs text-blue-900">
        <Info size={16} className="mt-0.5 shrink-0 text-blue-600" />
        <p>
          <strong>Financial Distinction:</strong> <em>Gross Revenue</em> includes GST collected;{' '}
          <em>Net Sales</em> excludes GST; <em>Estimated Gross Profit</em> equals Net Sales minus product purchase cost snapshots. Full <em>Accounting Profit</em> requires operating expenses, rent, payroll, and tax input credits.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardContent>
            <p className="text-xs font-medium text-slate-500">Gross Revenue (Incl. GST)</p>
            <p className="mt-2 text-2xl font-bold text-slate-900">{formatINR(metrics.grossRevenue)}</p>
            <p className="mt-1 text-xs text-slate-400">{scopedSales.length} active invoices</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent>
            <p className="text-xs font-medium text-slate-500">Net Sales (Excl. GST)</p>
            <p className="mt-2 text-2xl font-bold text-slate-900">{formatINR(metrics.netSalesExTax)}</p>
            <p className="mt-1 text-xs text-slate-400">GST Collected: {formatINR(metrics.taxCollected)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent>
            <p className="text-xs font-medium text-slate-500">Estimated Gross Margin</p>
            <p className="mt-2 text-2xl font-bold text-emerald-700">
              {canViewFinancials ? formatINR(metrics.grossMarginAmount) : 'Restricted'}
            </p>
            <p className="mt-1 text-xs text-slate-400">
              {canViewFinancials ? `${metrics.grossMarginPct}% est. margin` : 'Owner / Admin role required'}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent>
            <p className="text-xs font-medium text-slate-500">Stock Valuation (Cost)</p>
            <p className="mt-2 text-2xl font-bold text-slate-900">
              {formatINR(metrics.stockValuationCost)}
            </p>
            <p className="mt-1 text-xs text-slate-400">Current branch valuation</p>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader>
            <div>
              <CardTitle>Category Performance</CardTitle>
              <CardDescription>Billed sales value across retail categories</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={metrics.categoryData}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                  <XAxis dataKey="category" axisLine={false} tickLine={false} />
                  <YAxis axisLine={false} tickLine={false} />
                  <Tooltip formatter={(val) => [formatINR(Number(val)), 'Revenue']} />
                  <Bar dataKey="revenue" fill="#2563eb" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Payment Method Breakdown</CardTitle>
              <CardDescription>Tender distribution for selected range</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            {metrics.paymentBreakdown.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-500">No completed sales in range.</p>
            ) : (
              metrics.paymentBreakdown.map((item) => (
                <div
                  key={item.method}
                  className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-3.5 py-2.5"
                >
                  <Badge variant="primary">{item.method}</Badge>
                  <span className="text-sm font-bold text-slate-900">{formatINR(item.amount)}</span>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Product Performance</CardTitle>
          </CardHeader>
          <DataTable
            columns={productCols}
            data={metrics.topProducts}
            getRowKey={(r) => r.sku}
          />
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Employee Billing Performance</CardTitle>
          </CardHeader>
          <DataTable
            columns={empCols}
            data={metrics.employeePerf}
            getRowKey={(r) => r.cashierName}
          />
        </Card>
      </div>
    </div>
  )
}
