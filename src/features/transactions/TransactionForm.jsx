import { useState } from 'react'
import { Button, FormMessage, Segmented, SelectField, TextField } from '@/components/form'
import { useAccounts } from '@/features/accounts/api'
import { useCategories } from '@/features/categories/api'
import { deleteTransaction, saveTransaction } from '@/features/transactions/api'
import { useTrips } from '@/features/trips/api'
import { todayISO } from '@/lib/dates'
import { currencySymbol } from '@/lib/money'

const typeOptions = [
  { value: 'expense', label: 'Expense' },
  { value: 'income', label: 'Income' },
  { value: 'transfer', label: 'Transfer' },
]

function parseAmount(text) {
  const n = Number(text.replace(/[,\s$₹]/g, ''))
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : null
}

/** Points out a trip whose dates include this purchase, if none is picked */
function tripHint(trips, date, tripId) {
  if (tripId) return undefined
  const during = trips.find((t) => date >= t.starts_on && date <= t.ends_on)
  return during ? `This date is during ${during.name}.` : undefined
}

/** Add or edit a transaction. Pass `transaction` to edit. */
export function TransactionForm({ transaction, defaultAccountId, onDone }) {
  const accounts = (useAccounts().data ?? []).filter((a) => !a.archived || a.id === transaction?.account_id)
  const categories = useCategories().data ?? []
  const trips = useTrips().data ?? []

  const firstAccount = accounts.find((a) => a.id === defaultAccountId) ?? accounts[0]
  const [type, setType] = useState(transaction?.type ?? 'expense')
  const [amount, setAmount] = useState(transaction ? String(transaction.amount) : '')
  const [accountId, setAccountId] = useState(transaction?.account_id ?? firstAccount?.id ?? '')
  const [currency, setCurrency] = useState(transaction?.currency ?? firstAccount?.currency ?? 'USD')
  const [date, setDate] = useState(transaction?.occurred_on ?? todayISO())
  const [merchant, setMerchant] = useState(transaction?.merchant ?? '')
  const [categoryId, setCategoryId] = useState(transaction?.category_id ?? '')
  const [toAccountId, setToAccountId] = useState(transaction?.transfer_account_id ?? '')
  const [received, setReceived] = useState(transaction?.transfer_amount ? String(transaction.transfer_amount) : '')
  const [note, setNote] = useState(transaction?.note ?? '')
  const [tripId, setTripId] = useState(transaction?.trip_id ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  const toAccount = accounts.find((a) => a.id === toAccountId)
  const crossCurrency = type === 'transfer' && toAccount && toAccount.currency !== currency
  const kindCategories = categories.filter((c) => c.kind === (type === 'income' ? 'income' : 'expense'))

  function chooseAccount(id) {
    setAccountId(id)
    const acc = accounts.find((a) => a.id === id)
    if (acc) setCurrency(acc.currency) // money on an account is normally in its own currency
  }

  function chooseType(t) {
    setType(t)
    // A category from the other kind doesn't fit (e.g. "Salary" on an expense)
    if (!categories.some((c) => c.id === categoryId && c.kind === (t === 'income' ? 'income' : 'expense')))
      setCategoryId('')
  }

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
    if (value == null) return setError('Enter an amount greater than zero, like 42.50.')
    let transferAmount = null
    if (type === 'transfer') {
      if (!accountId || !toAccountId) return setError('Choose both the account the money left and where it went.')
      if (accountId === toAccountId) return setError('Choose two different accounts for a transfer.')
      if (crossCurrency) {
        transferAmount = parseAmount(received)
        if (transferAmount == null) return setError(`Enter how much arrived in ${toAccount.name}.`)
      }
    }
    void run(() =>
      saveTransaction(
        {
          type,
          amount: value,
          currency,
          occurred_on: date,
          account_id: accountId || null,
          transfer_account_id: type === 'transfer' ? toAccountId : null,
          transfer_amount: transferAmount,
          category_id: type === 'transfer' ? null : categoryId || null,
          trip_id: type === 'expense' ? tripId || null : null,
          merchant,
          note,
        },
        transaction?.id,
      ),
    )
  }

  function onDelete() {
    if (transaction && window.confirm('Delete this transaction? This can’t be undone.'))
      void run(() => deleteTransaction(transaction.id))
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <Segmented label="Type" value={type} options={typeOptions} onChange={chooseType} />

      <div className="grid grid-cols-[1fr_auto] gap-3">
        <TextField
          label={type === 'transfer' ? 'Amount sent' : 'Amount'}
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

      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Date" type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
        <SelectField
          label={type === 'transfer' ? 'From' : type === 'income' ? 'Paid into' : 'Paid with'}
          value={accountId}
          onChange={(e) => chooseAccount(e.target.value)}
        >
          <option value="">No account</option>
          {accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name} ({a.currency})
            </option>
          ))}
        </SelectField>
      </div>

      {type === 'transfer' ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField label="To" required value={toAccountId} onChange={(e) => setToAccountId(e.target.value)}>
            <option value="">Choose an account</option>
            {accounts
              .filter((a) => a.id !== accountId)
              .map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({a.currency})
                </option>
              ))}
          </SelectField>
          {crossCurrency && (
            <TextField
              label={`Amount received (${currencySymbol(toAccount.currency)})`}
              inputMode="decimal"
              required
              value={received}
              onChange={(e) => setReceived(e.target.value)}
              hint="What arrived after conversion and fees."
            />
          )}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label={type === 'income' ? 'From' : 'Where'}
            placeholder={type === 'income' ? 'e.g. Employer, client' : 'e.g. Whole Foods, Netflix'}
            value={merchant}
            onChange={(e) => setMerchant(e.target.value)}
          />
          <SelectField label="Category" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
            <option value="">Uncategorised</option>
            {kindCategories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </SelectField>
        </div>
      )}

      {type === 'expense' && trips.length > 0 && (
        <SelectField
          label="Trip"
          value={tripId}
          onChange={(e) => setTripId(e.target.value)}
          hint={tripHint(trips, date, tripId)}
        >
          <option value="">Not on a trip</option>
          {trips.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </SelectField>
      )}

      <TextField label="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} />

      {error && <FormMessage tone="error">{error}</FormMessage>}

      <div className="flex items-center gap-2 pt-2">
        <Button type="submit" busy={busy}>
          {transaction ? 'Save changes' : 'Add transaction'}
        </Button>
        {transaction && (
          <Button type="button" variant="danger" busy={busy} onClick={onDelete} className="ml-auto">
            Delete
          </Button>
        )}
      </div>
    </form>
  )
}
