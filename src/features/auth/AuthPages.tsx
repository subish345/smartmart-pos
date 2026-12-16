import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Lock, Mail, ShieldAlert, Store } from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { Badge } from '../../components/ui/Badge'
import { useToast } from '../../components/ui/Toast'
import { isSupabaseConfigured, supabase } from '../../services/supabase/client'
import { useAuth } from './AuthContext'

const loginSchema = z.object({
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
})

const registerSchema = loginSchema.extend({
  fullName: z.string().trim().min(2, 'Full name is required'),
  storeName: z.string().trim().min(2, 'Supermarket name is required'),
})

const resetSchema = z.object({
  email: z.string().email('Enter a valid email address'),
})

const newPasswordSchema = z
  .object({
    password: z.string().min(8, 'Password must be at least 8 characters'),
    confirmPassword: z.string().min(8, 'Confirm your new password'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  })

type AuthMode = 'login' | 'register' | 'forgot' | 'reset'

/** Authentication portal backed by Supabase Auth when configured, or Demo session entry in Demo Mode. */
export function AuthPage({ initialMode = 'login' }: { initialMode?: AuthMode }) {
  const [mode, setMode] = useState<AuthMode>(initialMode)
  const [verificationSent, setVerificationSent] = useState(false)
  const [loading, setLoading] = useState(false)
  const navigate = useNavigate()
  const { toast } = useToast()
  const { user, isDemoMode } = useAuth()

  useEffect(() => {
    if (!isDemoMode && user) {
      navigate('/', { replace: true })
    }
  }, [isDemoMode, user, navigate])

  const loginForm = useForm<z.infer<typeof loginSchema>>({
    resolver: zodResolver(loginSchema),
  })
  const registerForm = useForm<z.infer<typeof registerSchema>>({
    resolver: zodResolver(registerSchema),
  })
  const forgotForm = useForm<z.infer<typeof resetSchema>>({
    resolver: zodResolver(resetSchema),
  })
  const newPasswordForm = useForm<z.infer<typeof newPasswordSchema>>({
    resolver: zodResolver(newPasswordSchema),
  })

  async function handleLogin(values: z.infer<typeof loginSchema>) {
    if (!isSupabaseConfigured || !supabase) {
      toast({
        variant: 'info',
        title: 'Supabase Auth not configured',
        description: 'Use "Continue in Demonstration Mode" below to explore the POS without credentials.',
      })
      return
    }
    setLoading(true)
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: values.email,
        password: values.password,
      })
      if (error) throw error
      toast({ variant: 'success', title: 'Signed in successfully' })
      navigate('/')
    } catch (error) {
      toast({
        variant: 'error',
        title: 'Sign-in failed',
        description: error instanceof Error ? error.message : 'Check your credentials.',
      })
    } finally {
      setLoading(false)
    }
  }

  async function handleRegister(values: z.infer<typeof registerSchema>) {
    if (!isSupabaseConfigured || !supabase) {
      toast({
        variant: 'warning',
        title: 'Live registration requires Supabase',
        description: 'Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env.local to register organizations.',
      })
      return
    }
    setLoading(true)
    try {
      const { error } = await supabase.auth.signUp({
        email: values.email,
        password: values.password,
        options: {
          data: {
            full_name: values.fullName,
            store_name: values.storeName,
          },
          emailRedirectTo: `${window.location.origin}/auth/login`,
        },
      })
      if (error) throw error
      setVerificationSent(true)
      toast({
        variant: 'success',
        title: 'Verification email sent',
        description: 'Confirm your email address before signing in.',
      })
    } catch (error) {
      toast({
        variant: 'error',
        title: 'Registration failed',
        description: error instanceof Error ? error.message : 'Unable to register.',
      })
    } finally {
      setLoading(false)
    }
  }

  async function handleForgot(values: z.infer<typeof resetSchema>) {
    if (!isSupabaseConfigured || !supabase) {
      toast({
        variant: 'warning',
        title: 'Password recovery requires Supabase',
        description: 'Configure Supabase environment variables to send recovery links.',
      })
      return
    }
    setLoading(true)
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(values.email, {
        redirectTo: `${window.location.origin}/auth/reset-password`,
      })
      if (error) throw error
      toast({
        variant: 'success',
        title: 'Password reset link sent',
        description: `Check ${values.email} for recovery instructions.`,
      })
    } catch (error) {
      toast({
        variant: 'error',
        title: 'Request failed',
        description: error instanceof Error ? error.message : 'Unable to send reset link.',
      })
    } finally {
      setLoading(false)
    }
  }

  async function handleGoogleLogin() {
    if (!isSupabaseConfigured || !supabase) {
      toast({
        variant: 'warning',
        title: 'Google Sign-In requires Supabase',
        description: 'Configure Supabase credentials and enable Google OAuth provider in Supabase Auth.',
      })
      return
    }
    setLoading(true)
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: `${window.location.origin}/`,
        },
      })
      if (error) throw error
    } catch (error) {
      toast({
        variant: 'error',
        title: 'Google Sign-In failed',
        description: error instanceof Error ? error.message : 'Ensure Google OAuth is enabled in Supabase.',
      })
      setLoading(false)
    }
  }

  async function handleResetPassword(values: z.infer<typeof newPasswordSchema>) {
    if (!isSupabaseConfigured || !supabase) {
      toast({
        variant: 'warning',
        title: 'Password update requires Supabase',
        description: 'Configure Supabase environment variables to update user passwords.',
      })
      return
    }
    setLoading(true)
    try {
      const { error } = await supabase.auth.updateUser({ password: values.password })
      if (error) throw error
      toast({
        variant: 'success',
        title: 'Password updated',
        description: 'You can now sign in with your new password.',
      })
      navigate('/auth/login')
    } catch (error) {
      toast({
        variant: 'error',
        title: 'Reset failed',
        description: error instanceof Error ? error.message : 'Unable to update password.',
      })
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-950 p-4">
      <Card className="w-full max-w-md">
        <CardHeader>
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-lg font-bold text-white">
              S
            </div>
            <div>
              <CardTitle>SmartMart POS</CardTitle>
              <CardDescription>Multi-Tenant Supermarket Management</CardDescription>
            </div>
          </div>
          <Badge variant={isSupabaseConfigured ? 'success' : 'warning'}>
            {isSupabaseConfigured ? 'Supabase Auth' : 'Demo Mode'}
          </Badge>
        </CardHeader>

        <CardContent className="space-y-5">
          {verificationSent && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
              Verification link dispatched. Please verify your email inbox to activate your account.
            </div>
          )}

          {!isSupabaseConfigured && (
            <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              <ShieldAlert size={16} className="mt-0.5 shrink-0 text-amber-700" />
              <span>
                Running in Demonstration Mode without live Supabase credentials. Authentication requests are not fabricated.
              </span>
            </div>
          )}

          {mode === 'login' && (
            <form onSubmit={loginForm.handleSubmit(handleLogin)} className="space-y-4">
              <Input
                id="auth-email"
                label="Work Email"
                type="email"
                autoComplete="email"
                leftIcon={<Mail size={16} />}
                error={loginForm.formState.errors.email?.message}
                {...loginForm.register('email')}
              />
              <Input
                id="auth-password"
                label="Password"
                type="password"
                autoComplete="current-password"
                leftIcon={<Lock size={16} />}
                error={loginForm.formState.errors.password?.message}
                {...loginForm.register('password')}
              />
              <Button type="submit" className="w-full" isLoading={loading}>
                Sign In
              </Button>
            </form>
          )}

          {mode === 'register' && (
            <form onSubmit={registerForm.handleSubmit(handleRegister)} className="space-y-4">
              <Input
                id="reg-name"
                label="Full Name"
                error={registerForm.formState.errors.fullName?.message}
                {...registerForm.register('fullName')}
              />
              <Input
                id="reg-store"
                label="Supermarket / Organization Name"
                leftIcon={<Store size={16} />}
                error={registerForm.formState.errors.storeName?.message}
                {...registerForm.register('storeName')}
              />
              <Input
                id="reg-email"
                label="Work Email"
                type="email"
                error={registerForm.formState.errors.email?.message}
                {...registerForm.register('email')}
              />
              <Input
                id="reg-password"
                label="Password (min 8 chars)"
                type="password"
                error={registerForm.formState.errors.password?.message}
                {...registerForm.register('password')}
              />
              <Button type="submit" className="w-full" isLoading={loading}>
                Create Supermarket Account
              </Button>
            </form>
          )}

          {mode === 'forgot' && (
            <form onSubmit={forgotForm.handleSubmit(handleForgot)} className="space-y-4">
              <Input
                id="forgot-email"
                label="Registered Email"
                type="email"
                error={forgotForm.formState.errors.email?.message}
                {...forgotForm.register('email')}
              />
              <Button type="submit" className="w-full" isLoading={loading}>
                Send Recovery Email
              </Button>
            </form>
          )}

          {mode === 'reset' && (
            <form onSubmit={newPasswordForm.handleSubmit(handleResetPassword)} className="space-y-4">
              <Input
                id="reset-password"
                label="New Password"
                type="password"
                error={newPasswordForm.formState.errors.password?.message}
                {...newPasswordForm.register('password')}
              />
              <Input
                id="reset-confirm"
                label="Confirm New Password"
                type="password"
                error={newPasswordForm.formState.errors.confirmPassword?.message}
                {...newPasswordForm.register('confirmPassword')}
              />
              <Button type="submit" className="w-full" isLoading={loading}>
                Update Password
              </Button>
            </form>
          )}

          {(mode === 'login' || mode === 'register') && (
            <div className="space-y-3">
              <div className="relative flex items-center py-1">
                <div className="flex-grow border-t border-slate-200" />
                <span className="mx-3 shrink text-[11px] font-medium uppercase tracking-wider text-slate-400">
                  Or continue with
                </span>
                <div className="flex-grow border-t border-slate-200" />
              </div>

              <Button
                type="button"
                variant="outline"
                className="w-full"
                isLoading={loading}
                onClick={handleGoogleLogin}
              >
                <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                  />
                </svg>
                Continue with Google
              </Button>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4 text-xs">
            {mode !== 'login' ? (
              <button type="button" onClick={() => setMode('login')} className="font-semibold text-blue-600 hover:underline">
                Back to Sign In
              </button>
            ) : (
              <button type="button" onClick={() => setMode('forgot')} className="font-semibold text-blue-600 hover:underline">
                Forgot password?
              </button>
            )}
            {mode !== 'register' && (
              <button type="button" onClick={() => setMode('register')} className="font-semibold text-blue-600 hover:underline">
                Register Supermarket
              </button>
            )}
          </div>

          {!isSupabaseConfigured && (
            <Button variant="outline" className="w-full" onClick={() => navigate('/')}>
              Continue in Demonstration Mode
            </Button>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
