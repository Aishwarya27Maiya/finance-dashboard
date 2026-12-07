import { useState } from 'react'
import { Button, FormMessage, SelectField, TextField } from '@/components/form'
import { deleteGoal, saveGoal } from '@/features/goals/api'
import { parseAmount } from '@/lib/money'

/** Add or edit a savings goal. Pass `goal` to edit. */
export function GoalForm({ goal, onDone }) {
  const [name, setName] = useState(goal?.name ?? '')
  const [target, setTarget] = useState(goal ? String(goal.target_amount) : '')
  const [saved, setSaved] = useState(goal ? String(goal.saved_amount) : '')
  const [currency, setCurrency] = useState(goal?.currency ?? 'USD')
  const [date, setDate] = useState(goal?.target_date ?? '')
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
    const targetAmount = parseAmount(target)
    const savedAmount = saved.trim() === '' ? 0 : parseAmount(saved, { allowZero: true })
    if (!name.trim()) return setError('Give the goal a name, like “Emergency fund”.')
    if (targetAmount == null) return setError('Enter the target, like 5000.')
    if (savedAmount == null) return setError('Enter what you’ve saved so far as a number, or leave it empty.')
    void run(() =>
      saveGoal(
        { name, target_amount: targetAmount, saved_amount: savedAmount, currency, target_date: date || null },
        goal?.id,
      ),
    )
  }

  function onDelete() {
    if (goal && window.confirm(`Delete ${goal.name}? This can’t be undone.`)) void run(() => deleteGoal(goal.id))
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <TextField label="Name" required autoFocus value={name} onChange={(e) => setName(e.target.value)} />
      <div className="grid grid-cols-[1fr_auto] gap-3">
        <TextField
          label="Target"
          inputMode="decimal"
          required
          placeholder="0.00"
          value={target}
          onChange={(e) => setTarget(e.target.value)}
        />
        <SelectField label="Currency" value={currency} onChange={(e) => setCurrency(e.target.value)}>
          <option value="USD">$ USD</option>
          <option value="INR">₹ INR</option>
        </SelectField>
      </div>
      <TextField
        label="Saved so far"
        inputMode="decimal"
        placeholder="0.00"
        value={saved}
        onChange={(e) => setSaved(e.target.value)}
      />
      <TextField
        label="Deadline (optional)"
        type="date"
        value={date}
        onChange={(e) => setDate(e.target.value)}
        hint="With a deadline you’ll see whether you’re on track and how much to save each month."
      />

      {error && <FormMessage tone="error">{error}</FormMessage>}

      <div className="flex items-center gap-2 pt-2">
        <Button type="submit" busy={busy}>
          {goal ? 'Save changes' : 'Add goal'}
        </Button>
        {goal && (
          <Button type="button" variant="danger" busy={busy} onClick={onDelete} className="ml-auto">
            Delete
          </Button>
        )}
      </div>
    </form>
  )
}
