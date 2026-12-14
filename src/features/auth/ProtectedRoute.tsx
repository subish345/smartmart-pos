import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { LoadingState } from '../../components/common/States'
import { useAuth } from './AuthContext'

/**
 * Route guard enforcing authenticated sessions in live Supabase mode.
 * In Demonstration Mode, allows previewing POS modules directly under explicit Demo labeling.
 */
export function ProtectedRoute({ children }: { children: ReactNode }) {
  const { user, isLoading, isDemoMode } = useAuth()
  const location = useLocation()

  if (isLoading) {
    return (
      <div className="p-8">
        <LoadingState message="Verifying SmartMart session..." />
      </div>
    )
  }

  if (!isDemoMode && !user) {
    return <Navigate to="/auth/login" state={{ from: location.pathname }} replace />
  }

  return <>{children}</>
}
