import { clsx } from 'clsx'
import { Pencil, Plane, Plus, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Dialog } from '@/components/Dialog'
import { Button, FormMessage } from '@/components/form'
import { useCategories } from '@/features/categories/api'
import { StatStrip } from '@/features/dashboard/StatStrip'
import { useConverter } from '@/features/rates/api'
import { setTripOf, useTrips, useTripTransactions } from '@/features/trips/api'
import { sortTrips, tripBucket, tripLength, tripStatus, tripSuggestions, tripSummary } from '@/features/trips/calc'
import { TripBreakdown, TripDaysChart } from '@/features/trips/TripCharts'
import { TripForm } from '@/features/trips/TripForm'
import { useTransactions } from '@/features/transactions/api'
import { addDays, formatDay, todayISO } from '@/lib/dates'
import { convert, formatMoney } from '@/lib/money'

/*
  Trips: travel spending kept in one place.

  Each trip is shown in its own currency (a trip to India budgeted in dollars
  stays in dollars). Purchases in another currency are converted at the rate
  of the day they were made.
*/

/** How far before a trip to look for flights and hotels booked ahead */
const BOOKED_AHEAD_DAYS = 60

const statusLabel = { now: 'On it now', upcoming: 'Coming up', past: 'Done' }

export function TripsPage() {
  const today = todayISO()
  const trips = useTrips()
  const linked = useTripTransactions()
  const categories = useCategories()

  const all = useMemo(() => sortTrips(trips.data ?? [], today), [trips.data, today])
  const [pickedId, setPickedId] = useState(null)
  const [editing, setEditing] = useState(null)
  const trip = all.find((t) => t.id === pickedId) ?? all[0] ?? null

  // Exchange rates for every date any trip purchase could fall on
  const earliest = all.reduce((min, t) => (t.starts_on < min ? t.starts_on : min), today)
  const latest = all.reduce((max, t) => (t.ends_on > max ? t.ends_on : max), today)
  const { rateOn } = useConverter(addDays(earliest, -BOOKED_AHEAD_DAYS - 30), latest)

  const nameOf = (id) => categories.data?.find((c) => c.id === id)?.name ?? 'Uncategorised'
  const inCurrencyOf = (t) => (amount, currency, date) => convert(amount, currency, t.currency, rateOn(date))

  const summaries = new Map(all.map((t) => [t.id, tripSummary(t, linked.data ?? [], inCurrencyOf(t), nameOf)]))

  if (trips.error) return <p className="text-sm text-negative">Couldn’t load your trips: {trips.error.message}</p>

  return (
    <div className="max-w-6xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="max-w-prose text-muted">
          Travel spending in one place. Add a trip with its dates, and purchases from those days are suggested for it.
        </p>
        <Button onClick={() => setEditing('new')}>
          <Plus size={16} aria-hidden /> Add trip
        </Button>
      </div>

      {trips.isPending ? (
        <p className="text-sm text-muted">Loading…</p>
      ) : all.length === 0 ? (
        <section className="rounded-2xl border border-dashed border-line bg-surface p-8 text-center">
          <Plane size={28} className="mx-auto text-faint" aria-hidden />
          <h2 className="mt-3 font-display text-lg font-semibold tracking-tight">No trips yet</h2>
          <p className="mx-auto mt-1 max-w-sm text-sm text-muted">
            Add a trip with its dates and budget. You can add past trips too; their purchases will be found for you.
          </p>
          <Button className="mt-5" onClick={() => setEditing('new')}>
            <Plus size={16} aria-hidden /> Add your first trip
          </Button>
        </section>
      ) : (
        <div className="grid items-start gap-6 lg:grid-cols-[18rem_minmax(0,1fr)]">
          <TripList trips={all} summaries={summaries} selectedId={trip?.id} onPick={setPickedId} today={today} />
          {trip && (
            <TripDetail
              key={trip.id}
              trip={trip}
              summary={summaries.get(trip.id)}
              linked={(linked.data ?? []).filter((t) => t.trip_id === trip.id)}
              today={today}
              nameOf={nameOf}
              onEdit={() => setEditing(trip)}
            />
          )}
        </div>
      )}

      <Dialog
        open={editing != null}
        onClose={() => setEditing(null)}
        title={editing === 'new' ? 'Add a trip' : `Edit ${editing?.name ?? ''}`}
      >
        {editing != null && (
          <TripForm
            key={editing === 'new' ? 'new' : editing.id}
            trip={editing === 'new' ? undefined : editing}
            onDone={(id) => {
              setEditing(null)
              setPickedId(id)
            }}
          />
        )}
      </Dialog>
    </div>
  )
}

function TripList({ trips, summaries, selectedId, onPick, today }) {
  return (
    <nav aria-label="Your trips">
      <ul className="space-y-2">
        {trips.map((t) => {
          const s = summaries.get(t.id)
          const status = tripStatus(t, today)
          const over = s.left != null && s.left < 0
          return (
            <li key={t.id}>
              <button
                type="button"
                onClick={() => onPick(t.id)}
                aria-current={t.id === selectedId ? 'true' : undefined}
                className={clsx(
                  'w-full rounded-xl border p-4 text-left',
                  t.id === selectedId ? 'border-ink bg-surface' : 'border-line bg-surface hover:border-faint',
                )}
              >
                <div className="flex items-baseline justify-between gap-3">
                  <span className="truncate font-medium">{t.name}</span>
                  <span className={clsx('shrink-0 text-xs', status === 'now' ? 'text-positive' : 'text-muted')}>
                    {statusLabel[status]}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-muted">
                  {formatDay(t.starts_on)} – {formatDay(t.ends_on)}
                </p>
                <p className="mt-3 text-sm tabular">
                  <span className="font-medium">{formatMoney(s.spent, t.currency)}</span>
                  {t.budget != null && <span className="text-muted"> of {formatMoney(t.budget, t.currency)}</span>}
                </p>
                {t.budget != null && (
                  <div className="mt-1.5 h-1.5 rounded-full bg-sunken" aria-hidden>
                    <div
                      className={clsx('h-full rounded-full', over ? 'bg-negative' : 'bg-accent')}
                      style={{ width: `${Math.min(s.usedPercent ?? 0, 100)}%` }}
                    />
                  </div>
                )}
              </button>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}

function TripDetail({ trip, summary, linked, today, nameOf, onEdit }) {
  const days = tripLength(trip)
  const status = tripStatus(trip, today)
  const over = summary.left != null && summary.left < 0

  return (
    <div className="min-w-0 space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-semibold tracking-tight">{trip.name}</h2>
          <p className="mt-1 text-sm text-muted">
            {formatDay(trip.starts_on)} – {formatDay(trip.ends_on)} · {days} day{days === 1 ? '' : 's'} ·{' '}
            {statusLabel[status]}
          </p>
        </div>
        <Button variant="secondary" onClick={onEdit}>
          <Pencil size={14} aria-hidden /> Edit trip
        </Button>
      </div>

      <StatStrip
        currency={trip.currency}
        comparedWith=""
        stats={[
          {
            label: 'Budget',
            value: trip.budget,
            kind: 'money',
            note: trip.budget == null ? 'No budget set' : `For ${days} day${days === 1 ? '' : 's'}`,
          },
          {
            label: 'Spent',
            value: summary.spent,
            kind: 'money',
            note:
              summary.usedPercent == null
                ? `${summary.count} purchase${summary.count === 1 ? '' : 's'}`
                : `${Math.round(summary.usedPercent)}% of the budget`,
          },
          {
            label: over ? 'Over budget' : 'Left',
            value: summary.left == null ? null : Math.abs(summary.left),
            kind: 'money',
            note:
              summary.left == null ? 'Set a budget to see this' : over ? 'Spent more than planned' : 'Still to spend',
          },
          { label: 'Per day', value: summary.perDay, kind: 'money', note: 'Spent ÷ days on the trip' },
        ]}
      />

      {summary.missingRate && (
        <p className="text-sm text-warning">Some purchases are left out because no exchange rate was found.</p>
      )}

      <div className="grid gap-6 xl:grid-cols-2">
        <TripBreakdown breakdown={summary.breakdown} total={summary.spent} currency={trip.currency} />
        <TripDaysChart days={summary.days} perDay={summary.perDay} currency={trip.currency} />
      </div>

      <Suggestions trip={trip} nameOf={nameOf} />

      <LinkedPurchases trip={trip} linked={linked} nameOf={nameOf} />
    </div>
  )
}

/** Purchases from the trip's dates that aren't on a trip yet. Nothing is linked until you confirm. */
function Suggestions({ trip, nameOf }) {
  const nearby = useTransactions(addDays(trip.starts_on, -BOOKED_AHEAD_DAYS), trip.ends_on)
  const found = tripSuggestions(trip, nearby.data ?? [], {
    leadDays: BOOKED_AHEAD_DAYS,
    bookedAhead: (t) => {
      const part = tripBucket(t, nameOf(t.category_id))
      return part === 'Flights' || part === 'Stay' || nameOf(t.category_id) === 'Travel'
    },
  })
  const [skipped, setSkipped] = useState(() => new Set())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  if (nearby.isPending || found.length === 0) return null
  const chosen = found.filter((t) => !skipped.has(t.id))

  function toggle(id) {
    setSkipped((s) => {
      const next = new Set(s)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  async function addChosen() {
    setBusy(true)
    setError(null)
    try {
      await setTripOf(
        chosen.map((t) => t.id),
        trip.id,
      )
      setSkipped(new Set())
    } catch (e) {
      setError(e.message)
    }
    setBusy(false)
  }

  return (
    <section aria-labelledby="suggest-heading" className="rounded-2xl border border-line bg-surface">
      <div className="flex flex-wrap items-center justify-between gap-3 p-6 pb-4">
        <div>
          <h3 id="suggest-heading" className="font-display text-lg font-semibold tracking-tight">
            Found during this trip
          </h3>
          <p className="mt-1 text-sm text-muted">
            Purchases from the trip’s dates, and travel bookings from up to {BOOKED_AHEAD_DAYS} days before. Untick any
            that weren’t part of the trip.
          </p>
        </div>
        <Button busy={busy} disabled={chosen.length === 0} onClick={() => void addChosen()}>
          Add {chosen.length} to trip
        </Button>
      </div>
      {error && (
        <div className="px-6 pb-4">
          <FormMessage tone="error">{error}</FormMessage>
        </div>
      )}
      <ul className="divide-y divide-line border-t border-line text-sm">
        {found.map((t) => (
          <li key={t.id}>
            <label className="flex cursor-pointer items-center gap-3 px-6 py-2.5 hover:bg-sunken/50">
              <input
                type="checkbox"
                checked={!skipped.has(t.id)}
                onChange={() => toggle(t.id)}
                className="size-4 accent-[var(--accent)]"
              />
              <PurchaseCells t={t} nameOf={nameOf} />
            </label>
          </li>
        ))}
      </ul>
    </section>
  )
}

function LinkedPurchases({ trip, linked, nameOf }) {
  const [error, setError] = useState(null)
  const rows = [...linked].sort((a, b) => a.occurred_on.localeCompare(b.occurred_on))

  async function remove(id) {
    setError(null)
    try {
      await setTripOf([id], null)
    } catch (e) {
      setError(e.message)
    }
  }

  return (
    <section aria-labelledby="linked-heading" className="rounded-2xl border border-line bg-surface">
      <div className="p-6 pb-4">
        <h3 id="linked-heading" className="font-display text-lg font-semibold tracking-tight">
          On this trip
        </h3>
        <p className="mt-1 text-sm text-muted">
          {rows.length === 0
            ? 'Nothing linked yet. Add purchases from the suggestions above, or pick this trip when adding a transaction.'
            : `${rows.length} purchase${rows.length === 1 ? '' : 's'}. Amounts are shown as charged.`}
        </p>
      </div>
      {error && (
        <div className="px-6 pb-4">
          <FormMessage tone="error">{error}</FormMessage>
        </div>
      )}
      {rows.length > 0 && (
        <ul className="divide-y divide-line border-t border-line text-sm">
          {rows.map((t) => (
            <li key={t.id} className="flex items-center gap-3 px-6 py-2.5">
              <PurchaseCells t={t} nameOf={nameOf} />
              <button
                type="button"
                onClick={() => void remove(t.id)}
                aria-label={`Remove ${t.merchant ?? 'purchase'} from ${trip.name}`}
                title="Remove from this trip"
                className="rounded-md p-1.5 text-muted hover:bg-sunken hover:text-ink"
              >
                <X size={14} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function PurchaseCells({ t, nameOf }) {
  return (
    <>
      <span className="w-16 shrink-0 text-muted tabular">{formatDay(t.occurred_on)}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate">{t.merchant ?? 'No name'}</span>
        <span className="block text-xs text-muted">
          {tripBucket(t, nameOf(t.category_id))} · {nameOf(t.category_id)}
        </span>
      </span>
      <span className="shrink-0 font-medium tabular">{formatMoney(t.amount, t.currency)}</span>
    </>
  )
}
