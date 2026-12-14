import { useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard,
  ShoppingCart,
  Package,
  Boxes,
  Users,
  Receipt,
  ChartNoAxesCombined,
  UserCog,
  Settings,
  Bell,
  Menu,
  X,
  Plus,
  AlertTriangle,
  LogOut,
} from 'lucide-react'
import { DemoBanner } from '../components/common/DemoBanner'
import { LoadingState } from '../components/common/States'
import { Button } from '../components/ui/Button'
import { usePosStore } from '../services/PosStoreContext'
import { getRoleLabel } from '../services/permissions'
import { useAuth } from '../features/auth/AuthContext'
import { cn } from '../utils/cn'

interface NavItem {
  to: string
  label: string
  icon: typeof LayoutDashboard
}

const navigationItems: NavItem[] = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/billing', label: 'Billing POS', icon: ShoppingCart },
  { to: '/products', label: 'Products', icon: Package },
  { to: '/inventory', label: 'Inventory', icon: Boxes },
  { to: '/customers', label: 'Customers', icon: Users },
  { to: '/sales', label: 'Sales History', icon: Receipt },
  { to: '/reports', label: 'Reports', icon: ChartNoAxesCombined },
  { to: '/employees', label: 'Employees', icon: UserCog },
  { to: '/settings', label: 'Settings', icon: Settings },
]

const routeTitles: Record<string, { title: string; subtitle: string }> = {
  '/': { title: 'Dashboard', subtitle: 'Store overview & daily performance' },
  '/billing': { title: 'Billing Terminal', subtitle: 'Fast supermarket checkout & GST billing' },
  '/products': { title: 'Products', subtitle: 'Catalog, SKUs, barcodes & pricing' },
  '/inventory': { title: 'Inventory', subtitle: 'Stock ledger & branch movements' },
  '/customers': { title: 'Customers', subtitle: 'Customer directory & loyalty' },
  '/sales': { title: 'Sales History', subtitle: 'Invoices, returns & refunds' },
  '/reports': { title: 'Reports & Analytics', subtitle: 'Sales, GST & margin insights' },
  '/employees': { title: 'Employees & Roles', subtitle: 'Staff access & branch permissions' },
  '/settings': { title: 'Business Settings', subtitle: 'Store profile, GSTIN & invoice setup' },
}

/** Primary commercial SaaS layout with dark navy sidebar and sticky top bar. */
export function AppLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [alertsOpen, setAlertsOpen] = useState(false)
  const location = useLocation()
  const navigate = useNavigate()
  const {
    isLoading,
    lowStockProducts,
    branches,
    activeBranch,
    setActiveBranchId,
    activeActor,
    activeRole,
    settings,
  } = usePosStore()
  const { isDemoMode, signOut } = useAuth()

  const currentMeta = routeTitles[location.pathname] ?? {
    title: 'SmartMart POS',
    subtitle: 'Supermarket Management System',
  }

  const initials = activeActor.name
    .split(' ')
    .map((n) => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/50 lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Dark Navy Sidebar */}
      <aside
        aria-label="Primary navigation"
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex w-64 flex-col bg-slate-950 text-white transition-transform duration-200 print:hidden',
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0',
        )}
      >
        <div className="flex h-16 items-center justify-between gap-2 border-b border-white/10 px-4">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-lg font-bold text-white">
              S
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold leading-tight text-white">
                {settings.businessName}
              </p>
              <p className="truncate text-[11px] text-slate-400">
                {activeBranch.code} · {activeBranch.city}
              </p>
            </div>
          </div>

          <button
            type="button"
            className="shrink-0 rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white lg:hidden"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close navigation"
          >
            <X size={18} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-3.5 py-5">
          <p className="mb-2.5 px-3 text-[11px] font-semibold uppercase tracking-widest text-slate-500">
            Operations
          </p>

          <nav className="space-y-1">
            {navigationItems.map((item) => {
              const Icon = item.icon
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  onClick={() => setSidebarOpen(false)}
                  className={({ isActive }) =>
                    cn(
                      'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
                      isActive
                        ? 'bg-blue-600 text-white shadow-sm'
                        : 'text-slate-300 hover:bg-white/10 hover:text-white',
                    )
                  }
                >
                  <Icon size={18} />
                  <span>{item.label}</span>
                </NavLink>
              )
            })}
          </nav>
        </div>

        <div className="border-t border-white/10 p-3.5">
          <div className="flex items-center justify-between gap-2 rounded-xl bg-white/5 p-2.5">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-600 text-xs font-bold text-white">
                {initials}
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-white">{activeActor.name}</p>
                <p className="truncate text-xs text-slate-400">
                  {getRoleLabel(activeRole)} {isDemoMode ? '· Demo' : ''}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                if (isDemoMode) {
                  navigate('/auth/login')
                } else {
                  signOut().then(() => navigate('/auth/login'))
                }
              }}
              aria-label="Account & Auth Portal"
              title="Auth Portal / Sign Out"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
            >
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Workspace */}
      <div className="flex min-h-screen flex-col lg:ml-64 print:ml-0">
        {isDemoMode && (
          <div className="print:hidden">
            <DemoBanner />
          </div>
        )}

        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200 bg-white px-5 md:px-8 print:hidden">
          <div className="flex items-center gap-3">
            <button
              type="button"
              className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 lg:hidden"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation"
            >
              <Menu size={22} />
            </button>

            <div>
              <h1 className="text-lg font-bold text-slate-900">{currentMeta.title}</h1>
              <p className="hidden text-xs text-slate-500 sm:block">{currentMeta.subtitle}</p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <select
              aria-label="Active Store Branch"
              value={activeBranch.id}
              onChange={(e) => setActiveBranchId(e.target.value)}
              className="hidden rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 md:block"
            >
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.code} · {b.name}
                </option>
              ))}
            </select>

            {location.pathname !== '/billing' && (
              <Button size="sm" onClick={() => navigate('/billing')}>
                <Plus size={15} />
                New Sale
              </Button>
            )}

            <div className="relative">
              <button
                type="button"
                onClick={() => setAlertsOpen((prev) => !prev)}
                className="relative rounded-lg p-2 text-slate-600 hover:bg-slate-100"
                aria-label={`Stock alerts (${lowStockProducts.length})`}
              >
                <Bell size={19} />
                {lowStockProducts.length > 0 && (
                  <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-red-500" />
                )}
              </button>

              {alertsOpen && (
                <div className="absolute right-0 mt-2 w-72 rounded-xl border border-slate-200 bg-white p-3 shadow-lg">
                  <div className="mb-2 flex items-center justify-between border-b border-slate-100 pb-2">
                    <span className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                      <AlertTriangle size={14} className="text-amber-600" />
                      Low Stock Alerts ({lowStockProducts.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => setAlertsOpen(false)}
                      className="text-xs text-slate-400 hover:text-slate-600"
                    >
                      Close
                    </button>
                  </div>
                  {lowStockProducts.length === 0 ? (
                    <p className="py-3 text-center text-xs text-slate-500">
                      All products are adequately stocked.
                    </p>
                  ) : (
                    <ul className="max-h-56 space-y-2 overflow-y-auto">
                      {lowStockProducts.map((item) => (
                        <li
                          key={item.id}
                          className="flex items-center justify-between rounded-lg bg-slate-50 px-2.5 py-2 text-xs"
                        >
                          <span className="font-medium text-slate-800">{item.name}</span>
                          <span className="font-bold text-red-600">{item.stock} left</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>

            <div className="hidden h-9 w-9 items-center justify-center rounded-full bg-blue-100 text-xs font-bold text-blue-700 sm:flex">
              {initials}
            </div>
          </div>
        </header>

        <main className="flex-1 p-5 md:p-8 print:p-0">
          {isLoading ? <LoadingState message="Loading SmartMart workspace..." /> : <Outlet />}
        </main>
      </div>
    </div>
  )
}
