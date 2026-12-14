import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ?? ''
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ?? ''
const appMode = ((import.meta.env.VITE_APP_MODE as string | undefined) ?? 'demo').toLowerCase()

/**
 * Guard against accidentally bundling a Supabase service_role JWT into browser code.
 * Checks JWT payload `role` claim without trusting any secret locally.
 */
export function isServiceRoleKey(key: string): boolean {
  const parts = key.split('.')
  if (parts.length !== 3) return false
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/')
    const json = atob(base64)
    const payload = JSON.parse(json) as { role?: string }
    return payload.role === 'service_role'
  } catch {
    return false
  }
}

const hasValidCredentials =
  Boolean(supabaseUrl) && Boolean(supabaseAnonKey) && !isServiceRoleKey(supabaseAnonKey)

export const isSupabaseConfigured = appMode === 'supabase' && hasValidCredentials

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null
