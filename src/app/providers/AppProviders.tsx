import { useState, type ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ErrorBoundary } from '../../components/common/ErrorBoundary'
import { ToastProvider } from '../../components/ui/Toast'
import { AuthProvider } from '../../features/auth/AuthContext'
import { DemoStoreProvider } from '../../services/demo/DemoStoreContext'
import { PosStoreProvider } from '../../services/PosStoreContext'

/** Root application providers for auth, server-state caching, notifications, and demo store. */
export function AppProviders({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            retry: 1,
            staleTime: 30_000,
            refetchOnWindowFocus: false,
          },
        },
      }),
  )

  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          <AuthProvider>
            <DemoStoreProvider>
              <PosStoreProvider>{children}</PosStoreProvider>
            </DemoStoreProvider>
          </AuthProvider>
        </ToastProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  )
}
