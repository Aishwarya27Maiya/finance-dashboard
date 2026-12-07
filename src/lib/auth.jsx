import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { queryClient } from '@/lib/queries'
import { supabase } from '@/lib/supabase'

const AuthContext = createContext(null)

/*
  Keeps track of who is signed in.

  1. On start-up, supabase.auth.getSession() reads a saved session from the browser.
  2. onAuthStateChange() tells us whenever that changes: sign in, sign out,
     token refreshed, or the user arrived from a password-reset email.
  3. Once we know the user, we load their row from the profiles table.
*/
export function AuthProvider({ children }) {
  const [loading, setLoading] = useState(true)
  const [session, setSession] = useState(null)
  const [profile, setProfile] = useState(null)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setLoading(false)
    })
    const { data } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  const userId = session?.user.id

  const refreshProfile = useCallback(async () => {
    if (!userId) return
    const { data, error } = await supabase
      .from('profiles')
      .select('id, display_name, default_currency')
      .eq('id', userId)
      .single()
    if (!error) setProfile(data)
  }, [userId])

  useEffect(() => {
    // Load the profile whenever the signed-in user changes
    void refreshProfile()
  }, [refreshProfile])

  async function signOut() {
    await supabase.auth.signOut()
    queryClient.clear() // forget everything loaded for this person
  }

  return (
    <AuthContext.Provider
      value={{
        loading,
        session,
        user: session?.user ?? null,
        // Ignore a profile left over from someone who signed out
        profile: profile?.id === userId ? profile : null,
        refreshProfile,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}

/** "Alex Kumar" → "AK", falling back to the email's first letter */
export function initialsOf(name, email) {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length)
    return parts
      .slice(0, 2)
      .map((p) => p[0].toUpperCase())
      .join('')
  return (email?.[0] ?? '?').toUpperCase()
}
