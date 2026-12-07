import { useId, useState } from 'react'
import { Button, FormMessage, Segmented, SelectField, TextField } from '@/components/form'
import { useAccounts } from '@/features/accounts/api'
import { deleteBill, saveBill } from '@/features/subscriptions/api'
import { defaultGroups, frequencyLabels } from '@/features/subscriptions/calc'
import { addDays, todayISO } from '@/lib/dates'

function parseAmount(text) {
  const n = Number(text.replace(/[,\s$₹]/g, ''))
  return Number.isFinite(n) && n >= 0 && text.trim() !== '' ? Math.round(n * 100) / 100 : null
}

/** Add or edit a bill or subscription. Pass `bill` to edit. */
export function BillForm({ bill, myId, household, groups, onDone }) {
  const accounts = (useAccounts().data ?? []).filter((a) => !a.archived || a.id === bill?.account_id)
  const groupListId = useId()

  const [kind, setKind] = useState(bill?.kind ?? 'subscription')
  const [name, setName] = useState(bill?.name ?? '')
  const [group, setGroup] = useState(bill?.group_name ?? '')
  const [amount, setAmount] = useState(bill ? String(bill.amount) : '')
  const [currency, setCurrency] = useState(bill?.currency ?? 'USD')
  const [frequency, setFrequency] = useState(bill?.frequency ?? 'monthly')
  const [nextDue, setNextDue] = useState(bill?.next_due_on ?? addDays(todayISO(), 30))
  const [accountId, setAccountId] = useState(bill?.account_id ?? '')
  const [shared, setShared] = useState(bill?.is_shared ?? false)
  const [paidBy, setPaidBy] = useState(bill?.paid_by ?? myId)
  const [active, setActive] = useState(bill?.active ?? true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  const partner = household?.partner ?? null

  async function run(action) {
    setBusy(true)
    setError(null)
    try {
      await action()
      onDone()
    } catch (e) {
      setError(e.message)
      setBusy(false)
    }
  }

  function onSubmit(e) {
    e.preventDefault()
    const value = parseAmount(amount)
    if (!name.trim()) return setError('Give it a name, like Netflix or Electricity.')
    if (value == null) return setError('Enter the price, like 15.49.')
    void run(() =>
      saveBill(
        {
          name,
          kind,
          group_name: group,
          amount: value,
          currency,
          frequency,
          next_due_on: nextDue || null,
          account_id: accountId || null,
          is_shared: shared,
          paid_by: shared ? paidBy : myId,
          still_using: bill?.still_using ?? true,
          active,
        },
        { myId, householdId: household?.id ?? null },
        bill?.id,
      ),
    )
  }

  function onDelete() {
    if (bill && window.confirm(`Delete ${bill.name}? Past transactions stay, they just lose the link.`))
      void run(() => deleteBill(bill.id))
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <Segmented
        label="Kind"
        value={kind}
        onChange={setKind}
        options={[
          { value: 'subscription', label: 'Subscription' },
          { value: 'bill', label: 'Bill' },
        ]}
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label="Name"
          required
          autoFocus
          placeholder={kind === 'bill' ? 'e.g. Electricity, Rent' : 'e.g. Netflix, ChatGPT'}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <div>
          <TextField
            label="Group"
            list={groupListId}
            placeholder="Choose or type your own"
            value={group}
            onChange={(e) => setGroup(e.target.value)}
          />
          <datalist id={groupListId}>
            {[...new Set([...defaultGroups, ...groups])].map((g) => (
              <option key={g} value={g} />
            ))}
          </datalist>
        </div>
      </div>

      <div className="grid grid-cols-[1fr_auto_auto] gap-3">
        <TextField
          label="Price"
          inputMode="decimal"
          required
          placeholder="0.00"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
        />
        <SelectField label="Currency" value={currency} onChange={(e) => setCurrency(e.target.value)}>
          <option value="USD">$ USD</option>
          <option value="INR">₹ INR</option>
        </SelectField>
        <SelectField label="How often" value={frequency} onChange={(e) => setFrequency(e.target.value)}>
          {Object.keys(frequencyLabels).map((f) => (
            <option key={f} value={f}>
              {frequencyLabels[f]}
            </option>
          ))}
        </SelectField>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label="Next charge"
          type="date"
          value={nextDue}
          onChange={(e) => setNextDue(e.target.value)}
          hint="After this date passes, the next one is worked out for you."
        />
        <SelectField label="Paid with" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
          <option value="">No account</option>
          {accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name} ({a.currency})
            </option>
          ))}
        </SelectField>
      </div>

      <fieldset className="space-y-3 rounded-xl border border-line p-4">
        <legend className="px-1 text-sm font-medium">Sharing</legend>
        {household ? (
          <>
            <label className="flex items-start gap-3 text-sm">
              <input
                type="checkbox"
                checked={shared}
                onChange={(e) => {
                  setShared(e.target.checked)
                  if (!e.target.checked) setPaidBy(myId)
                }}
                className="mt-0.5 size-4 accent-[var(--accent)]"
              />
              <span>
                Shared with {partner?.name ?? 'your partner'}
                <span className="block text-xs text-muted">
                  Both of you will see it. Private items are only ever seen by you.
                </span>
              </span>
            </label>
            {shared && partner && (
              <Segmented
                label="Who pays"
                size="sm"
                value={paidBy === myId ? 'me' : 'partner'}
                onChange={(v) => setPaidBy(v === 'me' ? myId : partner.id)}
                options={[
                  { value: 'me', label: 'I pay' },
                  { value: 'partner', label: `${partner.name} pays` },
                ]}
              />
            )}
          </>
        ) : (
          <p className="text-sm text-muted">
            Link your partner in Settings to share bills like rent or utilities. Until then, everything is private.
          </p>
        )}
      </fieldset>

      {bill && (
        <label className="flex items-start gap-3 text-sm">
          <input
            type="checkbox"
            checked={!active}
            onChange={(e) => setActive(!e.target.checked)}
            className="mt-0.5 size-4 accent-[var(--accent)]"
          />
          <span>
            Cancelled
            <span className="block text-xs text-muted">
              Stops counting in your totals. It stays in the list as history.
            </span>
          </span>
        </label>
      )}

      {error && <FormMessage tone="error">{error}</FormMessage>}

      <div className="flex items-center gap-2 pt-2">
        <Button type="submit" busy={busy}>
          {bill ? 'Save changes' : kind === 'bill' ? 'Add bill' : 'Add subscription'}
        </Button>
        {bill && (
          <Button type="button" variant="danger" busy={busy} onClick={onDelete} className="ml-auto">
            Delete
          </Button>
        )}
      </div>
    </form>
  )
}
