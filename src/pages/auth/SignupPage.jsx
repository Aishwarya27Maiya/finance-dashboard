import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Button, FormMessage, TextField, friendlyAuthError } from '@/components/form'
import { supabase } from '@/lib/supabase'
import { AuthHeading } from '@/pages/auth/AuthLayout'

export function SignupPage() {
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [sentTo, setSentTo] = useState(null)

  async function onSubmit(e) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        // Saved with the login; the database copies it into your profile (see handle_new_user in the migrations)
        data: { display_name: name.trim() },
        // Where the "confirm your email" link sends you back to
        emailRedirectTo: window.location.origin + import.meta.env.BASE_URL,
      },
    })
    setBusy(false)
    if (error) return setError(friendlyAuthError(error.message))
    // With email confirmation on (the Supabase default), there is no session until the link is clicked
    if (data.session) navigate('/', { replace: true })
    else setSentTo(email.trim())
  }

  if (sentTo) {
    return (
      <>
        <AuthHeading title="Check your email">
          We sent a confirmation link to <span className="font-medium text-ink">{sentTo}</span>. Open it to finish
          creating your account.
        </AuthHeading>
        <p className="text-sm text-muted">Nothing there after a few minutes? Check your spam folder.</p>
        <Link to="/login" className="mt-6 inline-block text-sm font-medium underline underline-offset-4">
          Back to sign in
        </Link>
      </>
    )
  }

  return (
    <>
      <AuthHeading title="Create your account">
        Your data is private to you. You can link your partner later for shared bills.
      </AuthHeading>
      <form onSubmit={onSubmit} className="space-y-4">
        <TextField
          label="Your name"
          autoComplete="name"
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          hint="Your partner sees this on bills you pay."
        />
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
          autoComplete="new-password"
          minLength={8}
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          hint="At least 8 characters."
        />
        {error && <FormMessage tone="error">{error}</FormMessage>}
        <Button type="submit" busy={busy} className="w-full">
          {busy ? 'Creating account…' : 'Create account'}
        </Button>
      </form>
      <p className="mt-6 text-sm text-muted">
        Already have an account?{' '}
        <Link to="/login" className="font-medium text-ink underline-offset-4 hover:underline">
          Sign in
        </Link>
      </p>
    </>
  )
}
