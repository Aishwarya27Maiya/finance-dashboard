import { clsx } from 'clsx'
import { AlertTriangle, CheckCircle2, CircleDashed, Clock, Pencil, Plus, Target } from 'lucide-react'
import { useState } from 'react'
import { Dialog } from '@/components/Dialog'
import { Button, FormMessage } from '@/components/form'
import { StatStrip } from '@/features/dashboard/StatStrip'
import { addToGoal, useGoals } from '@/features/goals/api'
import { goalStatus, sortGoals } from '@/features/goals/calc'
import { GoalForm } from '@/features/goals/GoalForm'
import { useConverter } from '@/features/rates/api'
import { formatDay, todayISO } from '@/lib/dates'
import { formatMoney, parseAmount } from '@/lib/money'

/*
  Goals: what you're saving for, and whether you're on track.
  Each goal stays in its own currency. The totals at the top are converted
  to the currency picked in the top bar at today's rate.
*/

/** The label and icon for each status. Colour is never the only clue: there's always words and an icon. */
const statusInfo = {
  reached: { label: 'Reached', icon: CheckCircle2, tone: 'text-positive' },
  'on-track': { label: 'On track', icon: CheckCircle2, tone: 'text-positive' },
  behind: { label: 'Behind', icon: AlertTriangle, tone: 'text-warning' },
  missed: { label: 'Deadline passed', icon: Clock, tone: 'text-negative' },
  'no-date': { label: 'No deadline', icon: CircleDashed, tone: 'text-muted' },
}

export function GoalsPage() {
  const today = todayISO()
  const goals = useGoals()
  const { display, toDisplay } = useConverter(today, today)
  const [editing, setEditing] = useState(null)

  const all = sortGoals(goals.data ?? [], today)
  const statuses = new Map(all.map((g) => [g.id, goalStatus(g, today)]))
  const inDisplay = (amount, currency) => toDisplay(amount, currency, today) ?? 0
  const open = all.filter((g) => statuses.get(g.id).status !== 'reached')
  const withPlan = all.filter((g) => statuses.get(g.id).perMonth != null)
  const behind = all.filter((g) => statuses.get(g.id).status === 'behind')

  if (goals.error) return <p className="text-sm text-negative">Couldn’t load your goals: {goals.error.message}</p>

  return (
    <div className="max-w-6xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="max-w-prose text-muted">
          What you’re saving for. With a deadline, each goal shows whether you’re on track and roughly how much a month
          gets you there. Save more some months and less in others: it’s the total by the deadline that counts.
        </p>
        <Button onClick={() => setEditing('new')}>
          <Plus size={16} aria-hidden /> Add goal
        </Button>
      </div>

      {goals.isPending ? (
        <p className="text-sm text-muted">Loading…</p>
      ) : all.length === 0 ? (
        <section className="rounded-2xl border border-dashed border-line bg-surface p-8 text-center">
          <Target size={28} className="mx-auto text-faint" aria-hidden />
          <h2 className="mt-3 font-display text-lg font-semibold tracking-tight">No goals yet</h2>
          <p className="mx-auto mt-1 max-w-sm text-sm text-muted">
            An emergency fund, a trip, a gift: add what you’re saving for and how much you have so far.
          </p>
          <Button className="mt-5" onClick={() => setEditing('new')}>
            <Plus size={16} aria-hidden /> Add your first goal
          </Button>
        </section>
      ) : (
        <>
          <StatStrip
            currency={display}
            comparedWith=""
            stats={[
              {
                label: 'Saved',
                value: all.reduce((s, g) => s + inDisplay(g.saved_amount, g.currency), 0),
                kind: 'money',
                note: `Across ${all.length} goal${all.length === 1 ? '' : 's'}`,
              },
              {
                label: 'Still to save',
                value: open.reduce((s, g) => s + inDisplay(statuses.get(g.id).remaining, g.currency), 0),
                kind: 'money',
                note: `For ${open.length} goal${open.length === 1 ? '' : 's'} not reached yet`,
              },
              {
                label: 'About a month, on average',
                value: withPlan.reduce((s, g) => s + inDisplay(statuses.get(g.id).perMonth, g.currency), 0),
                kind: 'money',
                note: 'A guide to reach every goal by its deadline, not a fixed amount',
              },
              {
                label: 'Behind',
                value: behind.length,
                kind: 'count',
                note:
                  behind.length === 0 ? 'Everything with a deadline is on track' : behind.map((g) => g.name).join(', '),
              },
            ]}
          />

          <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {all.map((g) => (
              <GoalCard key={g.id} goal={g} info={statuses.get(g.id)} onEdit={() => setEditing(g)} />
            ))}
          </ul>
        </>
      )}

      <Dialog
        open={editing != null}
        onClose={() => setEditing(null)}
        title={editing === 'new' ? 'Add a goal' : `Edit ${editing?.name ?? ''}`}
      >
        {editing != null && (
          <GoalForm
            key={editing === 'new' ? 'new' : editing.id}
            goal={editing === 'new' ? undefined : editing}
            onDone={() => setEditing(null)}
          />
        )}
      </Dialog>
    </div>
  )
}

function GoalCard({ goal, info, onEdit }) {
  const s = statusInfo[info.status]
  const Icon = s.icon
  const money = (n) => formatMoney(n, goal.currency)

  return (
    <li className="flex flex-col rounded-2xl border border-line bg-surface p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="truncate font-display text-lg font-semibold tracking-tight">{goal.name}</h2>
          <p className={clsx('mt-0.5 flex items-center gap-1.5 text-sm font-medium', s.tone)}>
            <Icon size={14} aria-hidden /> {s.label}
          </p>
        </div>
        <button
          type="button"
          onClick={onEdit}
          aria-label={`Edit ${goal.name}`}
          className="-mr-1.5 rounded-md p-1.5 text-muted hover:bg-sunken hover:text-ink"
        >
          <Pencil size={14} aria-hidden />
        </button>
      </div>

      <p className="mt-4 font-display text-2xl font-semibold tracking-tight tabular">
        {money(goal.saved_amount)}
        <span className="text-base font-normal text-muted"> of {money(goal.target_amount)}</span>
      </p>

      <Progress goal={goal} info={info} />

      <p className="mt-3 text-sm text-muted">{planText(goal, info, money)}</p>

      <AddMoney goal={goal} />
    </li>
  )
}

/**
 * The bar fills with what you've saved. The thin mark shows where you'd need
 * to be today to stay on track (only for goals with a deadline).
 */
function Progress({ goal, info }) {
  const pct = info.percent
  return (
    <div className="relative mt-3">
      <div
        className="h-2.5 rounded-full bg-sunken"
        role="progressbar"
        aria-label={`${goal.name}: ${Math.round(pct)}% saved`}
        aria-valuenow={Math.round(pct)}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div
          className={clsx('h-full rounded-full', info.status === 'behind' ? 'bg-warning' : 'bg-positive')}
          style={{ width: `${pct}%` }}
        />
      </div>
      {info.expectedPercent != null && info.expectedPercent > 0 && info.expectedPercent < 100 && (
        <div
          className="absolute -top-1 h-[18px] w-0.5 rounded-full bg-ink"
          style={{ left: `calc(${info.expectedPercent}% - 1px)` }}
          title="Where you’d need to be today to stay on track"
          aria-hidden
        />
      )}
      <div className="mt-1.5 flex justify-between text-xs text-muted tabular">
        <span>{Math.round(pct)}% saved</span>
        {info.expectedPercent != null && <span>{Math.round(info.expectedPercent)}% of the time gone</span>}
      </div>
    </div>
  )
}

function planText(goal, info, money) {
  const by = goal.target_date ? formatDay(goal.target_date) : null
  switch (info.status) {
    case 'reached':
      return goal.saved_amount > goal.target_amount
        ? `Done, with ${money(goal.saved_amount - goal.target_amount)} extra.`
        : 'Done. Nice work.'
    case 'no-date':
      return `${money(info.remaining)} to go. Add a deadline to see a monthly plan.`
    case 'missed':
      return `The deadline was ${by}, with ${money(info.remaining)} still to go. Set a new date to get a plan.`
    // perMonth is an average, not a fixed amount: any mix of months that adds up works
    case 'behind':
      return `${money(info.behindBy)} behind. ${money(info.remaining)} left to save by ${by}, about ${money(info.perMonth)} a month on average.`
    default:
      return `${money(info.remaining)} left to save by ${by}. That’s about ${money(info.perMonth)} a month on average, but any mix of bigger and smaller months works.`
  }
}

/** A quick way to record money you've put aside, without opening the full form */
function AddMoney({ goal }) {
  const [open, setOpen] = useState(false)
  const [amount, setAmount] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  async function onSubmit(e) {
    e.preventDefault()
    const value = parseAmount(amount)
    if (value == null) return setError('Enter an amount, like 200.')
    setBusy(true)
    setError(null)
    try {
      await addToGoal(goal, value)
      setAmount('')
      setOpen(false)
    } catch (err) {
      setError(err.message)
    }
    setBusy(false)
  }

  if (!open)
    return (
      <div className="mt-auto pt-4">
        <Button variant="secondary" className="w-full" onClick={() => setOpen(true)}>
          <Plus size={14} aria-hidden /> Add money
        </Button>
      </div>
    )

  return (
    <form onSubmit={onSubmit} className="mt-auto space-y-2 pt-4">
      <div className="flex gap-2">
        <label className="sr-only" htmlFor={`add-${goal.id}`}>
          Amount to add to {goal.name}
        </label>
        <input
          id={`add-${goal.id}`}
          inputMode="decimal"
          autoFocus
          placeholder={`Amount in ${goal.currency}`}
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}
          className="h-10 min-w-0 flex-1 rounded-lg border border-line bg-surface px-3 text-sm outline-none placeholder:text-faint focus:border-ink"
        />
        <Button type="submit" busy={busy}>
          Add
        </Button>
        <Button type="button" variant="secondary" onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>
      {error && <FormMessage tone="error">{error}</FormMessage>}
    </form>
  )
}
