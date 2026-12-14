import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import type { AuthSessionUser } from '../../types/pos'
import { isSupabaseConfigured, supabase } from '../../services/supabase/client'

interface AuthContextValue {
  user: AuthSessionUser | null
  session: Session | null
  isLoading: boolean
  isDemoMode: boolean
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

const DEMO_USER: AuthSessionUser = {
  id: 'demo-user-1',
  name: 'Store Admin',
  email: 'owner@smartmart-demo.in',
  role: 'business_owner',
  organizationId: 'org-demo-smartmart',
  branchId: 'branch-blr-main',
  isDemo: true,
}

/**
 * Unified authentication provider supporting live Supabase Auth sessions
 * and explicit Demonstration Mode fallback when Supabase is not configured.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [isLoading, setIsLoading] = useState<boolean>(isSupabaseConfigured)

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      return
    }

    let mounted = true
    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return
      setSession(data.session ?? null)
      setIsLoading(false)
    })

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!mounted) return
      setSession(nextSession)
      setIsLoading(false)
    })

    return () => {
      mounted = false
      listener.subscription.unsubscribe()
    }
  }, [])

  const signOut = useCallback(async () => {
    if (isSupabaseConfigured && supabase) {
      await supabase.auth.signOut()
      setSession(null)
    }
  }, [])

  const user = useMemo<AuthSessionUser | null>(() => {
    if (!isSupabaseConfigured) {
      return DEMO_USER
    }
    if (!session?.user) return null
    const meta = session.user.user_metadata as Record<string, string | undefined>
    return {
      id: session.user.id,
      name: meta.full_name || session.user.email || 'Authenticated User',
      email: session.user.email || '',
      role: (meta.role as AuthSessionUser['role']) ?? 'cashier',
      organizationId: meta.organization_id ?? '',
      branchId: meta.branch_id ?? '',
      isDemo: false,
    }
  }, [session])

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      session,
      isLoading,
      isDemoMode: !isSupabaseConfigured,
      signOut,
    }),
    [user, session, isLoading, signOut],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
