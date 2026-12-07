import { useId, useState } from 'react'
import { Button, FormMessage, SelectField, TextField } from '@/components/form'
import { deleteInvestment, saveInvestment } from '@/features/investments/api'
import { parseAmount } from '@/lib/money'

/** Places people often put money; your own show up in the list too */
const commonDestinations = [
  '401(k)',
  'Roth IRA',
  'Brokerage',
  'Index fund',
  'Stocks',
  'Mutual fund SIP',
  'PPF',
  'Fixed deposit',
]

/** Add or edit one month's investment. Pass `entry` to edit. */
export function InvestmentForm({ entry, defaultMonth, knownDestinations, onDone }) {
  const listId = useId()
  const [month, setMonth] = useState(entry ? entry.month.slice(0, 7) : defaultMonth)
  const [amount, setAmount] = useState(entry ? String(entry.amount) : '')
  const [currency, setCurrency] = useState(entry?.currency ?? 'USD')
  const [destination, setDestination] = useState(entry?.destination ?? '')
  const [note, setNote] = useState(entry?.note ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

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
    if (!/^\d{4}-\d{2}$/.test(month)) return setError('Pick the month.')
    if (value == null) return setError('Enter the amount, like 500.')
    if (!destination.trim()) return setError('Say where it went, like 401(k) or Mutual fund SIP.')
    void run(() => saveInvestment({ month: `${month}-01`, amount: value, currency, destination, note }, entry?.id))
  }

  function onDelete() {
    if (entry && window.confirm('Delete this entry? This can’t be undone.')) void run(() => deleteInvestment(entry.id))
  }

  const suggestions = [...new Set([...knownDestinations, ...commonDestinations])]

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <TextField label="Month" type="month" required value={month} onChange={(e) => setMonth(e.target.value)} />
      <div className="grid grid-cols-[1fr_auto] gap-3">
        <TextField
          label="Amount"
          inputMode="decimal"
          required
          autoFocus
          placeholder="0.00"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
        />
        <SelectField label="Currency" value={currency} onChange={(e) => setCurrency(e.target.value)}>
          <option value="USD">$ USD</option>
          <option value="INR">₹ INR</option>
        </SelectField>
      </div>
      <TextField
        label="Where it went"
        required
        list={listId}
        placeholder="e.g. 401(k), Mutual fund SIP"
        value={destination}
        onChange={(e) => setDestination(e.target.value)}
      />
      <datalist id={listId}>
        {suggestions.map((d) => (
          <option key={d} value={d} />
        ))}
      </datalist>
      <TextField label="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} />

      {error && <FormMessage tone="error">{error}</FormMessage>}

      <div className="flex items-center gap-2 pt-2">
        <Button type="submit" busy={busy}>
          {entry ? 'Save changes' : 'Add entry'}
        </Button>
        {entry && (
          <Button type="button" variant="danger" busy={busy} onClick={onDelete} className="ml-auto">
            Delete
          </Button>
        )}
      </div>
    </form>
  )
}
