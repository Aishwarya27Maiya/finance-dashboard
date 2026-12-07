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
  { value: 'refund', label: 'Refund' },
  { value: 'transfer', label: 'Transfer' },
]
// A refund is money back on a purchase: it's saved as money in under a spending
// category, and every total takes it off that category's spending
const categoryKind = (type) => (type === 'income' ? 'income' : 'expense')

// The tab (Expense, Income, Refund, Transfer) says which way the money goes,
// so a minus sign typed out of habit, like -25.00, is just ignored
function parseAmount(text) {
  const n = Math.abs(Number(text.replace(/[,\s$₹]/g, '')))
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
  const [type, setType] = useState(transaction?.refund ? 'refund' : (transaction?.type ?? 'expense'))
  const [amount, setAmount] = useState(transaction ? String(Math.abs(transaction.amount)) : '')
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
  const kindCategories = categories.filter((c) => c.kind === categoryKind(type))

  function chooseAccount(id) {
    setAccountId(id)
    const acc = accounts.find((a) => a.id === id)
    if (acc) setCurrency(acc.currency) // money on an account is normally in its own currency
  }

  function chooseType(t) {
    setType(t)
    // A category from the other kind doesn't fit (e.g. "Salary" on an expense)
    if (!categories.some((c) => c.id === categoryId && c.kind === categoryKind(t))) setCategoryId('')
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
    if (type === 'refund' && !categoryId)
      return setError('Choose the category the refund comes off, like Travel for a cancelled booking.')
    let transferAmount = null
    if (type === 'transfer') {
      // One side can be an account you don't track here, e.g. a card payment from a bank you haven't added
      if (!accountId && !toAccountId) return setError('Choose the account the money left, where it went, or both.')
      if (accountId === toAccountId) return setError('Choose two different accounts for a transfer.')
      if (crossCurrency) {
        transferAmount = parseAmount(received)
        if (transferAmount == null) return setError(`Enter how much arrived in ${toAccount.name}.`)
      }
    }
    void run(() =>
      saveTransaction(
        {
          type: type === 'refund' ? 'income' : type,
          amount: value,
          currency,
          occurred_on: date,
          account_id: accountId || null,
          transfer_account_id: type === 'transfer' ? toAccountId || null : null,
          transfer_amount: transferAmount,
          // Transfers have no category to pick, but keep one they already have (e.g. Payment done)
          category_id:
            type === 'transfer'
              ? transaction?.type === 'transfer'
                ? (transaction.category_id ?? null)
                : null
              : categoryId || null,
          trip_id: type === 'expense' || type === 'refund' ? tripId || null : null,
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
          label={
            type === 'transfer'
              ? 'From'
              : type === 'income'
                ? 'Paid into'
                : type === 'refund'
                  ? 'Refunded to'
                  : 'Paid with'
          }
          value={accountId}
          onChange={(e) => chooseAccount(e.target.value)}
        >
          <option value="">{type === 'transfer' ? 'An account not tracked here' : 'No account'}</option>
          {accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name} ({a.currency})
            </option>
          ))}
        </SelectField>
      </div>

      {type === 'transfer' ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField label="To" value={toAccountId} onChange={(e) => setToAccountId(e.target.value)}>
            <option value="">An account not tracked here</option>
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
          <SelectField
            label={type === 'refund' ? 'Comes off' : 'Category'}
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
          >
            <option value="">{type === 'refund' ? 'Choose a category' : 'Uncategorised'}</option>
            {kindCategories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </SelectField>
        </div>
      )}

      {(type === 'expense' || type === 'refund') && trips.length > 0 && (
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
