import { Check, Copy } from 'lucide-react'
import { useCallback, useEffect, useId, useState } from 'react'
import { Button, FormMessage, TextField } from '@/components/form'
import { downloadBackup, downloadTransactionsCsv } from '@/features/backup/api'
import { CategoryManager } from '@/features/categories/CategoryManager'
import { addSampleData, removeSampleData, useHasSampleData } from '@/features/sample/api'
import { useAuth } from '@/lib/auth'
import { usePreferences } from '@/lib/preferences'
import { supabase } from '@/lib/supabase'

export function SettingsPage() {
  return (
    <div className="max-w-2xl space-y-10">
      <ProfileSection />
      <PartnerSection />
      <Section
        title="Categories"
        description="Used to group your spending and income. Renaming one updates every transaction in it."
      >
        <CategoryManager />
      </Section>
      <Section
        title="Sample data"
        description="Made-up accounts, a year of transactions, bills, a trip, goals and budgets, so you can see every page working before adding your own."
      >
        <SampleDataControls />
      </Section>
      <Section
        title="Export and backup"
        description="Download your data to keep a copy or open it in a spreadsheet. Files go straight to your computer."
      >
        <ExportControls />
      </Section>
    </div>
  )
}

function Section({ title, description, children }) {
  return (
    <section className="rounded-2xl border border-line bg-surface p-6 md:p-8">
      <h2 className="font-display text-lg font-semibold tracking-tight">{title}</h2>
      {description && <p className="mt-1 text-sm text-muted">{description}</p>}
      <div className="mt-6">{children}</div>
    </section>
  )
}

/* ---------------------------------------------------------------------------
   Profile: your name and default currency, saved to the profiles table
--------------------------------------------------------------------------- */

function ProfileSection() {
  const { profile } = useAuth()
  return (
    <Section title="Profile" description="Your partner sees your name on bills and subscriptions you pay.">
      {profile ? <ProfileForm key={profile.id} profile={profile} /> : <p className="text-sm text-muted">Loading…</p>}
    </Section>
  )
}

function ProfileForm({ profile }) {
  const { user, refreshProfile } = useAuth()
  const { setCurrency } = usePreferences()
  const currencyId = useId()
  const [name, setName] = useState(profile.display_name)
  const [currency, setDefaultCurrency] = useState(profile.default_currency)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState(null)

  async function onSubmit(e) {
    e.preventDefault()
    if (!user) return
    setBusy(true)
    setMessage(null)
    // RLS makes sure this can only ever change YOUR row
    const { error } = await supabase
      .from('profiles')
      .update({ display_name: name.trim(), default_currency: currency })
      .eq('id', user.id)
    setBusy(false)
    if (error) return setMessage({ tone: 'error', text: error.message })
    setCurrency(currency)
    await refreshProfile()
    setMessage({ tone: 'success', text: 'Profile saved.' })
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <TextField label="Name" required value={name} onChange={(e) => setName(e.target.value)} />
      <TextField label="Email" value={user?.email ?? ''} disabled hint="The email you sign in with." />
      <div>
        <label htmlFor={currencyId} className="block text-sm font-medium">
          Default currency
        </label>
        <select
          id={currencyId}
          value={currency}
          onChange={(e) => setDefaultCurrency(e.target.value)}
          className="mt-1.5 block h-10 w-full rounded-lg border border-line bg-surface px-3 text-sm outline-none focus:border-ink"
        >
          <option value="USD">US dollar ($)</option>
          <option value="INR">Indian rupee (₹)</option>
        </select>
        <p className="mt-1.5 text-xs text-muted">Totals and charts are shown in this currency.</p>
      </div>
      {message && <FormMessage tone={message.tone}>{message.text}</FormMessage>}
      <Button type="submit" busy={busy}>
        {busy ? 'Saving…' : 'Save profile'}
      </Button>
    </form>
  )
}

/* ---------------------------------------------------------------------------
   Partner: invite with a code, join with a code, or leave.
   The rules (max two people, codes expire after 7 days…) live in the database
   functions create_household_invite / accept_household_invite / leave_household.
--------------------------------------------------------------------------- */

function PartnerSection() {
  const { user } = useAuth()
  const [state, setState] = useState(null)
  const [loadError, setLoadError] = useState(null)

  const load = useCallback(async () => {
    if (!user) return
    // RLS only returns members of YOUR household, so this is you and (maybe) your partner
    const members = await supabase.from('household_members').select('user_id')
    if (members.error) return setLoadError(members.error.message)

    const partnerId = members.data.find((m) => m.user_id !== user.id)?.user_id
    let partner = null
    if (partnerId) {
      const { data } = await supabase.from('profiles').select('display_name').eq('id', partnerId).single()
      partner = { id: partnerId, name: data?.display_name || 'Your partner' }
    }

    const invites = await supabase
      .from('household_invites')
      .select('code, expires_at')
      .is('used_by', null)
      .gt('expires_at', new Date().toISOString())
      .limit(1)
    const inv = invites.data?.[0]
    setState({ partner, invite: inv ? { code: inv.code, expiresAt: inv.expires_at } : null })
  }, [user])

  useEffect(() => {
    void load()
  }, [load])

  return (
    <Section
      title="Partner"
      description="Link your partner’s account to see bills and subscriptions either of you marks as Shared. Everything else stays private."
    >
      {loadError && <FormMessage tone="error">{loadError}</FormMessage>}
      {!state && !loadError && <p className="text-sm text-muted">Loading…</p>}
      {state?.partner && <LinkedPartner name={state.partner.name} onChange={load} />}
      {state && !state.partner && (
        <div className="grid gap-8 md:grid-cols-2">
          <InvitePartner invite={state.invite} onChange={load} />
          <JoinWithCode onChange={load} />
        </div>
      )}
    </Section>
  )
}

function LinkedPartner({ name, onChange }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  async function leave() {
    if (
      !window.confirm(
        `Stop sharing with ${name}? Shared bills and subscriptions will no longer appear for either of you. Your own data is not deleted.`,
      )
    )
      return
    setBusy(true)
    const { error } = await supabase.rpc('leave_household')
    setBusy(false)
    if (error) return setError(error.message)
    onChange()
  }

  return (
    <div className="space-y-4">
      <p className="text-sm">
        Linked with <span className="font-medium">{name}</span>. Items marked Shared appear for both of you.
      </p>
      {error && <FormMessage tone="error">{error}</FormMessage>}
      <Button variant="danger" busy={busy} onClick={leave}>
        Unlink partner
      </Button>
    </div>
  )
}

function InvitePartner({ invite, onChange }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [copied, setCopied] = useState(false)

  async function createCode() {
    setBusy(true)
    setError(null)
    const { error } = await supabase.rpc('create_household_invite')
    setBusy(false)
    if (error) return setError(error.message)
    onChange()
  }

  async function copy() {
    if (!invite) return
    await navigator.clipboard.writeText(invite.code)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div>
      <h3 className="text-sm font-medium">Invite your partner</h3>
      <p className="mt-1 text-sm text-muted">Create a code and give it to them. They enter it in their Settings.</p>
      {invite && (
        <div className="mt-4">
          <div className="flex items-center gap-2">
            <span className="rounded-lg border border-line bg-sunken px-3 py-2 font-display text-xl font-semibold tracking-[0.2em] tabular">
              {invite.code}
            </span>
            <button
              type="button"
              onClick={copy}
              className="grid size-10 place-items-center rounded-lg border border-line text-muted hover:bg-sunken hover:text-ink"
              aria-label={copied ? 'Copied' : 'Copy code'}
              title={copied ? 'Copied' : 'Copy code'}
            >
              {copied ? <Check size={16} /> : <Copy size={16} />}
            </button>
          </div>
          <p className="mt-2 text-xs text-muted">
            Works once, until{' '}
            {new Date(invite.expiresAt).toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}.
          </p>
        </div>
      )}
      {error && (
        <div className="mt-4">
          <FormMessage tone="error">{error}</FormMessage>
        </div>
      )}
      <Button variant={invite ? 'secondary' : 'primary'} busy={busy} onClick={createCode} className="mt-4">
        {invite ? 'Create a new code' : 'Create invite code'}
      </Button>
    </div>
  )
}

function JoinWithCode({ onChange }) {
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  async function onSubmit(e) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const { error } = await supabase.rpc('accept_household_invite', { invite_code: code })
    setBusy(false)
    if (error) return setError(error.message)
    onChange()
  }

  return (
    <form onSubmit={onSubmit}>
      <h3 className="text-sm font-medium">Have a code?</h3>
      <p className="mt-1 text-sm text-muted">Enter the code your partner created.</p>
      <TextField
        label="Invite code"
        className="mt-4"
        required
        autoComplete="off"
        maxLength={8}
        value={code}
        onChange={(e) => setCode(e.target.value.toUpperCase())}
      />
      {error && (
        <div className="mt-4">
          <FormMessage tone="error">{error}</FormMessage>
        </div>
      )}
      <Button type="submit" variant="secondary" busy={busy} className="mt-4">
        {busy ? 'Joining…' : 'Join partner'}
      </Button>
    </form>
  )
}

/* ---------------------------------------------------------------------------
   Sample data: add it to try the app, remove it before adding your real data
--------------------------------------------------------------------------- */

function SampleDataControls() {
  const status = useHasSampleData()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState(null)

  async function run(action) {
    if (action === 'remove' && !confirm('Remove all sample data? Anything you added yourself stays.')) return
    setBusy(true)
    setMessage(null)
    try {
      if (action === 'add') await addSampleData()
      else await removeSampleData()
      setMessage({
        tone: 'success',
        text: action === 'add' ? 'Sample data added. Open the Dashboard to see it.' : 'Sample data removed.',
      })
    } catch (e) {
      setMessage({ tone: 'error', text: e.message })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      {status.error ? (
        <FormMessage tone="error">{status.error.message}</FormMessage>
      ) : status.data ? (
        <>
          <p className="text-sm">
            Sample data is loaded. Remove it before you start adding your own. Only the sample rows are deleted.
          </p>
          <Button variant="danger" busy={busy} onClick={() => run('remove')}>
            {busy ? 'Removing…' : 'Remove sample data'}
          </Button>
        </>
      ) : (
        <Button variant="secondary" busy={busy || status.isPending} onClick={() => run('add')}>
          {busy ? 'Adding…' : 'Add sample data'}
        </Button>
      )}
      {message && <FormMessage tone={message.tone}>{message.text}</FormMessage>}
    </div>
  )
}

/* ---------------------------------------------------------------------------
   Export and backup: files are made in the browser and downloaded
--------------------------------------------------------------------------- */

function ExportControls() {
  const { user } = useAuth()
  const [busy, setBusy] = useState(null)
  const [message, setMessage] = useState(null)

  async function run(kind, action) {
    setBusy(kind)
    setMessage(null)
    try {
      const rows = await action(user.id)
      setMessage({
        tone: 'success',
        text: kind === 'csv' ? `Downloaded ${rows} transactions.` : `Downloaded a backup of ${rows} rows.`,
      })
    } catch (e) {
      setMessage({ tone: 'error', text: e.message })
    }
    setBusy(null)
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3">
        <Button
          variant="secondary"
          busy={busy === 'csv'}
          disabled={busy != null}
          onClick={() => void run('csv', downloadTransactionsCsv)}
        >
          Download transactions (CSV)
        </Button>
        <Button
          variant="secondary"
          busy={busy === 'backup'}
          disabled={busy != null}
          onClick={() => void run('backup', downloadBackup)}
        >
          Download full backup (JSON)
        </Button>
      </div>
      <p className="text-xs text-muted">
        The CSV opens in Excel, Numbers or Google Sheets. The backup holds everything you added: accounts, categories,
        transactions, bills, budgets, trips, goals and investments. Shared bills your partner added stay in their
        backup.
      </p>
      {message && <FormMessage tone={message.tone}>{message.text}</FormMessage>}
    </div>
  )
}
