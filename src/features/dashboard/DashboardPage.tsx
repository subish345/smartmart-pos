import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  IndianRupee,
  ShoppingCart,
  Package,
  AlertTriangle,
  ArrowUpRight,
  Plus,
  Clock,
  Users,
  ArrowLeftRight,
} from 'lucide-react'
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { Badge } from '../../components/ui/Badge'
import { Select } from '../../components/ui/Select'
import { DataTable, type TableColumn } from '../../components/tables/DataTable'
import { usePosStore } from '../../services/PosStoreContext'
import { MONTHLY_SALES_SERIES, WEEKLY_SALES_SERIES } from '../../services/demo/demoData'
import type { Sale } from '../../types/pos'
import { formatINR } from '../../utils/currency'
import { cn } from '../../utils/cn'

type ChartPeriod = 'week' | 'month'

const transactionColumns: Array<TableColumn<Sale>> = [
  {
    key: 'invoiceNumber',
    header: 'Invoice',
    render: (row) => <span className="font-semibold text-blue-600">{row.invoiceNumber}</span>,
  },
  {
    key: 'customerName',
    header: 'Customer',
    render: (row) => <span className="font-medium text-slate-900">{row.customerName}</span>,
  },
  {
    key: 'total',
    header: 'Amount',
    render: (row) => <span className="font-semibold text-slate-900">{formatINR(row.total)}</span>,
  },
  {
    key: 'paymentMethod',
    header: 'Payment',
    render: (row) => row.paymentMethod,
  },
  {
    key: 'status',
    header: 'Status',
    render: (row) => (
      <Badge variant={row.status === 'Completed' ? 'success' : 'warning'}>{row.status}</Badge>
    ),
  },
]

/** Commercial business overview dashboard backed by live demo store activity. */
export function DashboardPage() {
  const navigate = useNavigate()
  const {
    products,
    sales,
    customers,
    movements,
    lowStockProducts,
    todayRevenue,
    totalOrdersCount,
    activeBranch,
  } = usePosStore()
  const [period, setPeriod] = useState<ChartPeriod>('week')

  const chartSeries = period === 'week' ? WEEKLY_SALES_SERIES : MONTHLY_SALES_SERIES

  const topProducts = useMemo(() => {
    const map = new Map<string, { name: string; units: number; revenue: number }>()
    for (const sale of sales) {
      if (sale.status === 'Cancelled') continue
      for (const item of sale.items) {
        const entry = map.get(item.sku) ?? { name: item.name, units: 0, revenue: 0 }
        entry.units += item.quantity
        entry.revenue += item.lineTotal
        map.set(item.sku, entry)
      }
    }
    return Array.from(map.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 5)
  }, [sales])

  const stats = [
    {
      title: "Today's Revenue",
      value: formatINR(todayRevenue, { minimumFractionDigits: 0, maximumFractionDigits: 0 }),
      change: '+12.5% vs yesterday (Demo)',
      positive: true,
      icon: IndianRupee,
      tone: 'bg-blue-50 text-blue-600',
    },
    {
      title: 'Total Transactions',
      value: totalOrdersCount.toLocaleString('en-IN'),
      change: `${sales.length} session & seed invoices`,
      positive: true,
      icon: ShoppingCart,
      tone: 'bg-emerald-50 text-emerald-600',
    },
    {
      title: 'Total Products',
      value: products.filter((p) => p.active).length.toLocaleString('en-IN'),
      change: `${customers.length} registered customers`,
      positive: true,
      icon: Package,
      tone: 'bg-violet-50 text-violet-600',
    },
    {
      title: 'Low Stock Items',
      value: String(lowStockProducts.length),
      change: lowStockProducts.length > 0 ? `${activeBranch.code} alerts` : 'Stock healthy',
      positive: lowStockProducts.length === 0,
      icon: AlertTriangle,
      tone: 'bg-amber-50 text-amber-600',
    },
  ]

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Store Overview · {activeBranch.name}</h2>
          <p className="mt-1 text-sm text-slate-500">
            Real-time billing activity, revenue trends, top products, and stock movements (Demonstration Mode).
          </p>
        </div>

        <Button size="lg" onClick={() => navigate('/billing')}>
          <Plus size={18} />
          New Sale
        </Button>
      </div>

      {/* KPI Cards */}
      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((stat) => {
          const Icon = stat.icon
          return (
            <Card key={stat.title}>
              <CardContent>
                <div className="flex items-center justify-between">
                  <p className="text-sm font-medium text-slate-500">{stat.title}</p>
                  <div className={cn('rounded-lg p-2.5', stat.tone)}>
                    <Icon size={20} />
                  </div>
                </div>

                <p className="mt-3 text-2xl font-bold text-slate-900">{stat.value}</p>

                <p
                  className={cn(
                    'mt-2 flex items-center gap-1 text-xs font-medium',
                    stat.positive ? 'text-emerald-600' : 'text-amber-600',
                  )}
                >
                  {stat.positive ? <ArrowUpRight size={14} /> : <AlertTriangle size={14} />}
                  {stat.change}
                </p>
              </CardContent>
            </Card>
          )
        })}
      </div>

      {/* Revenue Chart + Stock Alerts */}
      <div className="grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader>
            <div>
              <CardTitle>Sales Overview</CardTitle>
              <CardDescription>
                {period === 'week' ? 'Weekly revenue performance (Demo)' : 'Monthly revenue performance (Demo)'}
              </CardDescription>
            </div>
            <div className="w-36">
              <Select
                aria-label="Sales overview period"
                value={period}
                onChange={(e) => setPeriod(e.target.value as ChartPeriod)}
                options={[
                  { value: 'week', label: 'This Week' },
                  { value: 'month', label: 'This Month' },
                ]}
              />
            </div>
          </CardHeader>

          <CardContent>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartSeries}>
                  <defs>
                    <linearGradient id="salesGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#2563eb" stopOpacity={0.25} />
                      <stop offset="100%" stopColor="#2563eb" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                  <XAxis dataKey="label" axisLine={false} tickLine={false} padding={{ left: 10, right: 10 }} />
                  <YAxis
                    width={52}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(value: number) => `₹${Math.round(value / 1000)}k`}
                  />
                  <Tooltip
                    formatter={(value) => [
                      formatINR(Number(value), { minimumFractionDigits: 0, maximumFractionDigits: 0 }),
                      'Sales',
                    ]}
                  />
                  <Area
                    type="monotone"
                    dataKey="sales"
                    stroke="#2563eb"
                    strokeWidth={2.5}
                    fill="url(#salesGradient)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card className="flex flex-col">
          <CardHeader>
            <div>
              <CardTitle>Low Stock Alerts</CardTitle>
              <CardDescription>Items at or below minimum threshold</CardDescription>
            </div>
            <AlertTriangle className="text-amber-500" size={20} />
          </CardHeader>

          <CardContent className="flex flex-1 flex-col justify-between gap-4">
            {lowStockProducts.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-500">
                No low-stock items right now.
              </p>
            ) : (
              <div className="space-y-3.5">
                {lowStockProducts.slice(0, 5).map((item) => (
                  <div key={item.id} className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-900">{item.name}</p>
                      <p className="text-xs text-slate-500">
                        SKU: {item.sku} · Min {item.minStock}
                      </p>
                    </div>
                    <Badge variant="danger">{item.stock} left</Badge>
                  </div>
                ))}
              </div>
            )}

            <Button variant="outline" className="w-full" onClick={() => navigate('/inventory')}>
              View Inventory
            </Button>
          </CardContent>
        </Card>
      </div>

      {/* Top Selling Products & Recent Inventory Movements */}
      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Top-Selling Products</CardTitle>
              <CardDescription>Ranked by revenue across recorded invoices</CardDescription>
            </div>
            <Users size={18} className="text-slate-400" />
          </CardHeader>
          <CardContent className="space-y-3">
            {topProducts.map((p) => (
              <div
                key={p.name}
                className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-3.5 py-2.5 text-sm"
              >
                <div>
                  <p className="font-semibold text-slate-900">{p.name}</p>
                  <p className="text-xs text-slate-500">{p.units} units sold</p>
                </div>
                <span className="font-bold text-blue-600">{formatINR(p.revenue)}</span>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Recent Inventory Movements</CardTitle>
              <CardDescription>Latest stock ledger additions and deductions</CardDescription>
            </div>
            <ArrowLeftRight size={18} className="text-slate-400" />
          </CardHeader>
          <CardContent className="space-y-3">
            {movements.slice(0, 5).map((m) => (
              <div
                key={m.id}
                className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-3.5 py-2.5 text-sm"
              >
                <div className="min-w-0">
                  <p className="truncate font-semibold text-slate-900">{m.productName}</p>
                  <p className="truncate text-xs text-slate-500">
                    {m.reason} · {m.branchName}
                  </p>
                </div>
                <Badge variant={m.quantityDelta >= 0 ? 'success' : 'warning'}>
                  {m.quantityDelta > 0 ? `+${m.quantityDelta}` : m.quantityDelta}
                </Badge>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      {/* Recent Transactions */}
      <Card className="overflow-hidden">
        <CardHeader>
          <div>
            <CardTitle>Recent Transactions</CardTitle>
            <CardDescription>Latest checkouts recorded in this session & demo data</CardDescription>
          </div>
          <Button variant="ghost" size="sm" onClick={() => navigate('/sales')}>
            View all
          </Button>
        </CardHeader>

        <DataTable
          columns={transactionColumns}
          data={sales.slice(0, 8)}
          getRowKey={(row) => row.id}
        />
      </Card>

      <div className="flex items-center gap-2 text-xs text-slate-400">
        <Clock size={14} />
        <span>SmartMart POS · Demonstration data · Complete a sale in Billing POS to see live updates</span>
      </div>
    </div>
  )
}
