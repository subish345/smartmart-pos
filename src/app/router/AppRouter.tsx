import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AppLayout } from '../../layouts/AppLayout'
import { LoadingState } from '../../components/common/States'
import { ProtectedRoute } from '../../features/auth/ProtectedRoute'
import { AuthPage } from '../../features/auth/AuthPages'
import { DashboardPage } from '../../features/dashboard/DashboardPage'
import { BillingPage } from '../../features/billing/BillingPage'

const ProductsPage = lazy(() =>
  import('../../features/products/ProductsPage').then((m) => ({ default: m.ProductsPage })),
)
const InventoryPage = lazy(() =>
  import('../../features/inventory/InventoryPage').then((m) => ({ default: m.InventoryPage })),
)
const CustomersPage = lazy(() =>
  import('../../features/customers/CustomersPage').then((m) => ({ default: m.CustomersPage })),
)
const SalesHistoryPage = lazy(() =>
  import('../../features/sales/SalesHistoryPage').then((m) => ({ default: m.SalesHistoryPage })),
)
const ReportsPage = lazy(() =>
  import('../../features/reports/ReportsPage').then((m) => ({ default: m.ReportsPage })),
)
const EmployeesPage = lazy(() =>
  import('../../features/employees/EmployeesPage').then((m) => ({ default: m.EmployeesPage })),
)
const SettingsPage = lazy(() =>
  import('../../features/settings/SettingsPage').then((m) => ({ default: m.SettingsPage })),
)

function LazyRoute({ children }: { children: React.ReactNode }) {
  return <Suspense fallback={<LoadingState message="Loading module..." />}>{children}</Suspense>
}

/** Centralized application route definitions with lazy-loaded modules and auth guard. */
export function AppRouter() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/auth/login" element={<AuthPage initialMode="login" />} />
        <Route path="/auth/register" element={<AuthPage initialMode="register" />} />
        <Route path="/auth/forgot-password" element={<AuthPage initialMode="forgot" />} />
        <Route path="/auth/reset-password" element={<AuthPage initialMode="reset" />} />

        <Route
          element={
            <ProtectedRoute>
              <AppLayout />
            </ProtectedRoute>
          }
        >
          <Route index element={<DashboardPage />} />
          <Route path="billing" element={<BillingPage />} />
          <Route
            path="products"
            element={
              <LazyRoute>
                <ProductsPage />
              </LazyRoute>
            }
          />
          <Route
            path="inventory"
            element={
              <LazyRoute>
                <InventoryPage />
              </LazyRoute>
            }
          />
          <Route
            path="customers"
            element={
              <LazyRoute>
                <CustomersPage />
              </LazyRoute>
            }
          />
          <Route
            path="sales"
            element={
              <LazyRoute>
                <SalesHistoryPage />
              </LazyRoute>
            }
          />
          <Route
            path="reports"
            element={
              <LazyRoute>
                <ReportsPage />
              </LazyRoute>
            }
          />
          <Route
            path="employees"
            element={
              <LazyRoute>
                <EmployeesPage />
              </LazyRoute>
            }
          />
          <Route
            path="settings"
            element={
              <LazyRoute>
                <SettingsPage />
              </LazyRoute>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
