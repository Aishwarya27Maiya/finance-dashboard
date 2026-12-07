import { Navigate, Outlet } from 'react-router-dom'
import { Wordmark } from '@/components/Wordmark'
import { useAuth } from '@/lib/auth'
import { isSupabaseConfigured } from '@/lib/supabase'
import { SetupNeeded } from '@/pages/auth/SetupNeeded'

/** The frame for sign-in pages: no sidebar, a single centred panel. */
export function AuthLayout() {
  if (!isSupabaseConfigured) return <SetupNeeded />
  return (
    <div className="grid min-h-dvh place-items-center px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-8">
          <Wordmark />
        </div>
        <Outlet />
      </div>
    </div>
  )
}

/** Sends people who are already signed in straight to the dashboard. */
export function GuestOnly({ children }) {
  const { loading, user } = useAuth()
  if (loading) return null
  if (user) return <Navigate to="/" replace />
  return children
}

export function AuthHeading({ title, children }) {
  return (
    <div className="mb-6">
      <h1 className="font-display text-2xl font-semibold tracking-tight">{title}</h1>
      {children && <p className="mt-1.5 text-sm text-muted">{children}</p>}
    </div>
  )
}
