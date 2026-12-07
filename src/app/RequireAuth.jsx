import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '@/lib/auth'
import { isSupabaseConfigured } from '@/lib/supabase'
import { SetupNeeded } from '@/pages/auth/SetupNeeded'

/**
 * Wraps every page that needs you to be signed in.
 * Not signed in → sent to /login, remembering where you were going.
 *
 * This only controls what the app SHOWS. What the database actually gives out
 * is controlled by the privacy rules (RLS) in supabase/migrations.
 */
export function RequireAuth() {
  const { loading, user } = useAuth()
  const location = useLocation()

  if (!isSupabaseConfigured) return <SetupNeeded />
  if (loading) {
    return (
      <div className="grid min-h-dvh place-items-center text-sm text-muted" role="status">
        Loading…
      </div>
    )
  }
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  return <Outlet />
}
