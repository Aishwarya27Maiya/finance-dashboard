import { useState } from 'react'
import { Button, FormMessage, SelectField, TextField } from '@/components/form'
import { deleteTrip, saveTrip } from '@/features/trips/api'
import { addDays, todayISO } from '@/lib/dates'
import { parseAmount } from '@/lib/money'

/** Add or edit a trip. Pass `trip` to edit. `onDone` gets the trip's id, or null after deleting. */
export function TripForm({ trip, onDone }) {
  const [name, setName] = useState(trip?.name ?? '')
  const [startsOn, setStartsOn] = useState(trip?.starts_on ?? todayISO())
  const [endsOn, setEndsOn] = useState(trip?.ends_on ?? addDays(todayISO(), 6))
  const [budget, setBudget] = useState(trip?.budget != null ? String(trip.budget) : '')
  const [currency, setCurrency] = useState(trip?.currency ?? 'USD')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  async function run(action) {
    setBusy(true)
    setError(null)
    try {
      onDone(await action())
    } catch (e) {
      setError(e.message)
      setBusy(false)
    }
  }

  function onSubmit(e) {
    e.preventDefault()
    if (!name.trim()) return setError('Give the trip a name, like “Goa with family”.')
    if (endsOn < startsOn) return setError('The last day can’t be before the first day.')
    const value = budget.trim() === '' ? null : parseAmount(budget)
    if (budget.trim() !== '' && value == null)
      return setError('Enter the budget as a number, like 2500, or leave it empty.')
    void run(() => saveTrip({ name, starts_on: startsOn, ends_on: endsOn, budget: value, currency }, trip?.id))
  }

  function onDelete() {
    if (
      trip &&
      window.confirm(`Delete ${trip.name}? Its purchases stay in your transactions, just not linked to a trip.`)
    )
      void run(async () => {
        await deleteTrip(trip.id)
        return null
      })
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <TextField label="Name" required autoFocus value={name} onChange={(e) => setName(e.target.value)} />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label="First day"
          type="date"
          required
          value={startsOn}
          onChange={(e) => setStartsOn(e.target.value)}
        />
        <TextField label="Last day" type="date" required value={endsOn} onChange={(e) => setEndsOn(e.target.value)} />
      </div>
      <div className="grid grid-cols-[1fr_auto] gap-3">
        <TextField
          label="Budget (optional)"
          inputMode="decimal"
          placeholder="0.00"
          value={budget}
          onChange={(e) => setBudget(e.target.value)}
          hint="Everything on the trip: travel, stay, food and shopping."
        />
        <SelectField label="Currency" value={currency} onChange={(e) => setCurrency(e.target.value)}>
          <option value="USD">$ USD</option>
          <option value="INR">₹ INR</option>
        </SelectField>
      </div>

      {error && <FormMessage tone="error">{error}</FormMessage>}

      <div className="flex items-center gap-2 pt-2">
        <Button type="submit" busy={busy}>
          {trip ? 'Save changes' : 'Add trip'}
        </Button>
        {trip && (
          <Button type="button" variant="danger" busy={busy} onClick={onDelete} className="ml-auto">
            Delete
          </Button>
        )}
      </div>
    </form>
  )
}
