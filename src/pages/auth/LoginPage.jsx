import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Button, FormMessage, TextField, friendlyAuthError } from '@/components/form'
import { supabase } from '@/lib/supabase'
import { AuthHeading } from '@/pages/auth/AuthLayout'

export function LoginPage() {
  const navigate = useNavigate()
  const location = useLocation()
  // If you were sent here from a page that needs sign-in, go back there afterwards
  const from = location.state?.from ?? '/'

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  async function onSubmit(e) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    // Supabase checks the password and, if it matches, saves a session in the browser
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    setBusy(false)
    if (error) return setError(friendlyAuthError(error.message))
    navigate(from, { replace: true })
  }

  return (
    <>
      <AuthHeading title="Sign in">Welcome back.</AuthHeading>
      <form onSubmit={onSubmit} className="space-y-4">
        <TextField
          label="Email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <TextField
          label="Password"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        {error && <FormMessage tone="error">{error}</FormMessage>}
        <Button type="submit" busy={busy} className="w-full">
          {busy ? 'Signing in…' : 'Sign in'}
        </Button>
      </form>
      <div className="mt-6 flex justify-between text-sm">
        <Link to="/forgot-password" className="text-muted underline-offset-4 hover:text-ink hover:underline">
          Forgot password?
        </Link>
        <Link to="/signup" className="font-medium underline-offset-4 hover:underline">
          Create an account
        </Link>
      </div>
    </>
  )
}
