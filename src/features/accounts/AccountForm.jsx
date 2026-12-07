import { clsx } from 'clsx'
import { Check } from 'lucide-react'
import { useState } from 'react'
import { Button, FormMessage, Segmented, SelectField, TextField } from '@/components/form'
import { deleteAccount, saveAccount, setAccountArchived, useBalances } from '@/features/accounts/api'
import { openingForToday } from '@/features/accounts/calc'
import { cardSwatches, defaultCardColor } from '@/features/accounts/CardVisual'
import { formatMoney } from '@/lib/money'
import { accountKindLabels, isCard } from '@/lib/types'

/** Add or edit an account. Pass `account` to edit. */
export function AccountForm({ account, onDone }) {
  const [name, setName] = useState(account?.name ?? '')
  const [kind, setKind] = useState(account?.kind ?? 'credit_card')
  const [institution, setInstitution] = useState(account?.institution ?? '')
  const [currency, setCurrency] = useState(account?.currency ?? 'USD')
  const [opening, setOpening] = useState(account ? String(account.opening_balance) : '0')
  const [last4, setLast4] = useState(account?.last4 ?? '')
  const [color, setColor] = useState(account?.color ?? defaultCardColor)
  const [busy, setBusy] = useState(false)
  const [today, setToday] = useState('')
  const balances = useBalances()
  // What the app shows for this account now (editing only)
  const balanceNow = account ? balances.data?.get(account.id) : undefined
  const [error, setError] = useState(null)

  const card = isCard(kind)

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
    const openingNumber = Number(opening.replace(/,/g, ''))
    if (!Number.isFinite(openingNumber)) return setError('Enter the starting balance as a number, like 1250.50.')
    void run(() =>
      saveAccount(
        {
          name,
          kind,
          institution,
          currency,
          opening_balance: openingNumber,
          last4: card ? last4 : null,
          color: card ? color : null,
        },
        account?.id,
      ),
    )
  }

  function onDelete() {
    if (!account) return
    const ok = window.confirm(
      `Delete “${account.name}”? Its transactions are kept but will no longer be linked to an account. This can’t be undone.`,
    )
    if (ok) void run(() => deleteAccount(account.id))
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <SelectField label="Type" value={kind} onChange={(e) => setKind(e.target.value)}>
        {Object.entries(accountKindLabels).map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </SelectField>

      <TextField
        label="Nickname"
        required
        placeholder={card ? 'e.g. Sapphire, Travel card' : 'e.g. Checking, Savings'}
        value={name}
        onChange={(e) => setName(e.target.value)}
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label="Bank (optional)"
          placeholder="e.g. Chase, HDFC"
          value={institution}
          onChange={(e) => setInstitution(e.target.value)}
        />
        {card && (
          <TextField
            label="Last 4 digits (optional)"
            inputMode="numeric"
            pattern="[0-9]{4}"
            maxLength={4}
            value={last4}
            onChange={(e) => setLast4(e.target.value.replace(/\D/g, ''))}
            hint="Never your full card number."
          />
        )}
      </div>

      <div>
        <span className="block text-sm font-medium">Currency</span>
        <div className="mt-1.5">
          <Segmented
            label="Currency"
            value={currency}
            onChange={setCurrency}
            options={[
              { value: 'USD', label: '$ USD' },
              { value: 'INR', label: '₹ INR' },
            ]}
          />
        </div>
      </div>

      {account && balanceNow != null && (
        <TextField
          label="Balance today (optional)"
          inputMode="decimal"
          value={today}
          onChange={(e) => {
            setToday(e.target.value)
            const v = Number(e.target.value.replace(/,/g, ''))
            if (e.target.value.trim() && Number.isFinite(v))
              setOpening(String(openingForToday(v, balanceNow, account.opening_balance)))
            else setOpening(String(account.opening_balance))
          }}
          hint={`The app shows ${formatMoney(balanceNow, account.currency)}. Type what your bank shows today${
            kind === 'credit_card' || kind === 'loan' ? ' (what you owe, as a minus number)' : ''
          } and the starting balance below is set so they match.`}
        />
      )}

      <TextField
        label="Starting balance"
        inputMode="decimal"
        value={opening}
        onChange={(e) => {
          setOpening(e.target.value)
          setToday('')
        }}
        hint={
          kind === 'credit_card' || kind === 'loan'
            ? 'What you owe before the transactions you add, as a negative number (e.g. −420).'
            : 'The balance before the transactions you add.'
        }
      />

      {card && (
        <fieldset>
          <legend className="text-sm font-medium">Card colour</legend>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {cardSwatches.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setColor(c)}
                aria-label={`Colour ${c}`}
                aria-pressed={color === c}
                className={clsx(
                  'grid size-8 place-items-center rounded-full border border-line',
                  color === c && 'ring-2 ring-ink ring-offset-2 ring-offset-surface',
                )}
                style={{ background: c }}
              >
                {color === c && <Check size={14} className="text-white mix-blend-difference" aria-hidden />}
              </button>
            ))}
            <label className="ml-1 flex items-center gap-2 text-xs text-muted">
              <input
                type="color"
                value={color}
                onChange={(e) => setColor(e.target.value)}
                className="size-8 cursor-pointer rounded-full border border-line bg-transparent"
              />
              Custom
            </label>
          </div>
        </fieldset>
      )}

      {error && <FormMessage tone="error">{error}</FormMessage>}

      <div className="flex flex-wrap items-center gap-2 pt-2">
        <Button type="submit" busy={busy}>
          {account ? 'Save changes' : 'Add account'}
        </Button>
        {account && (
          <>
            <Button
              type="button"
              variant="secondary"
              busy={busy}
              onClick={() => void run(() => setAccountArchived(account.id, !account.archived))}
            >
              {account.archived ? 'Unarchive' : 'Archive'}
            </Button>
            <Button type="button" variant="danger" busy={busy} onClick={onDelete} className="ml-auto">
              Delete
            </Button>
          </>
        )}
      </div>
    </form>
  )
}
