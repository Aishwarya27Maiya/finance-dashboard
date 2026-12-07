import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Button, FormMessage, TextField, friendlyAuthError } from '@/components/form'
import { useAuth } from '@/lib/auth'
import { supabase } from '@/lib/supabase'
import { AuthHeading } from '@/pages/auth/AuthLayout'

/** Step 1 of a reset: Supabase emails a link that opens /reset-password. */
export function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [sent, setSent] = useState(false)

  async function onSubmit(e) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}${import.meta.env.BASE_URL}reset-password`,
    })
    setBusy(false)
    if (error) return setError(friendlyAuthError(error.message))
    setSent(true)
  }

  return (
    <>
      <AuthHeading title="Reset your password">
        {sent
          ? 'If an account exists for that email, a reset link is on its way. Open it on this device.'
          : 'Enter your email and we’ll send you a link to choose a new password.'}
      </AuthHeading>
      {!sent && (
        <form onSubmit={onSubmit} className="space-y-4">
          <TextField
            label="Email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          {error && <FormMessage tone="error">{error}</FormMessage>}
          <Button type="submit" busy={busy} className="w-full">
            {busy ? 'Sending…' : 'Send reset link'}
          </Button>
        </form>
      )}
      <Link to="/login" className="mt-6 inline-block text-sm font-medium underline-offset-4 hover:underline">
        Back to sign in
      </Link>
    </>
  )
}

/**
 * Step 2 of a reset: the email link signs you in with a short-lived "recovery"
 * session, and this page lets you set the new password.
 */
export function ResetPasswordPage() {
  const navigate = useNavigate()
  const { loading, user } = useAuth()
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  async function onSubmit(e) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const { error } = await supabase.auth.updateUser({ password })
    setBusy(false)
    if (error) return setError(friendlyAuthError(error.message))
    navigate('/', { replace: true })
  }

  if (loading) return null

  if (!user) {
    return (
      <>
        <AuthHeading title="This link has expired">
          Reset links work once and only for a short time. Ask for a new one.
        </AuthHeading>
        <Link to="/forgot-password" className="text-sm font-medium underline underline-offset-4">
          Send a new reset link
        </Link>
      </>
    )
  }

  return (
    <>
      <AuthHeading title="Choose a new password">For {user.email}</AuthHeading>
      <form onSubmit={onSubmit} className="space-y-4">
        <TextField
          label="New password"
          type="password"
          autoComplete="new-password"
          minLength={8}
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          hint="At least 8 characters."
        />
        {error && <FormMessage tone="error">{error}</FormMessage>}
        <Button type="submit" busy={busy} className="w-full">
          {busy ? 'Saving…' : 'Save password'}
        </Button>
      </form>
    </>
  )
}
