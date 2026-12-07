import { Copy, Pencil, Plus, TrendingUp } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Dialog } from '@/components/Dialog'
import { Button, FormMessage } from '@/components/form'
import { colorSlots } from '@/features/dashboard/calc'
import { StatStrip } from '@/features/dashboard/StatStrip'
import { copyInvestments, useAllInvestments } from '@/features/investments/api'
import {
  investmentTotals,
  monthlySeries,
  runningTotal,
  shiftMonthKey,
  topDestinations,
  withShownAmounts,
} from '@/features/investments/calc'
import { InvestmentForm } from '@/features/investments/InvestmentForm'
import { MonthlyInvestedChart, RunningTotalChart } from '@/features/investments/InvestmentCharts'
import { useConverter } from '@/features/rates/api'
import { todayISO } from '@/lib/dates'
import { formatMoney } from '@/lib/money'
import { formatMonth } from '@/lib/month'
import { usePreferences } from '@/lib/preferences'

/*
  Investments: how much you put away each month, and where.
  Only what you put in is tracked, never what it's worth now.
  Totals are in the currency picked in the top bar, converted at the rate
  of each entry's month.
*/
export function InvestmentsPage() {
  const { currentMonth } = usePreferences()
  const entries = useAllInvestments()
  const raw = useMemo(() => entries.data ?? [], [entries.data])
  const first = raw[0]?.month ?? todayISO()
  const { display, toDisplay } = useConverter(first, todayISO())
  const [editing, setEditing] = useState(null)

  const { entries: shown, missingRate } = useMemo(() => withShownAmounts(raw, toDisplay), [raw, toDisplay])
  const destinations = useMemo(() => topDestinations(shown), [shown])
  // A destination keeps its colour: its place in the alphabetical list of all your destinations
  const allNames = useMemo(() => [...new Set(raw.map((e) => e.destination))].sort(), [raw])
  const slotOf = colorSlots(
    destinations.filter((d) => d !== 'Other'),
    allNames,
    8,
  )
  const months = useMemo(
    () => monthlySeries(shown, currentMonth, 12, destinations),
    [shown, currentMonth, destinations],
  )
  const running = useMemo(() => runningTotal(shown, currentMonth), [shown, currentMonth])
  const totals = investmentTotals(shown, currentMonth)

  // Entries grouped by month, newest first
  const byMonth = useMemo(() => {
    const groups = new Map()
    for (const e of raw) {
      const k = e.month.slice(0, 7)
      if (!groups.has(k)) groups.set(k, [])
      groups.get(k).push(e)
    }
    return [...groups.entries()].reverse()
  }, [raw])

  if (entries.error)
    return <p className="text-sm text-negative">Couldn’t load your investments: {entries.error.message}</p>

  const shownById = new Map(shown.map((e) => [e.id, e.amountShown]))

  return (
    <div className="max-w-6xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="max-w-prose text-muted">
          How much you put away each month, and where. This tracks what you put in, not what it’s worth today.
        </p>
        <Button onClick={() => setEditing('new')}>
          <Plus size={16} aria-hidden /> Add entry
        </Button>
      </div>

      {entries.isPending ? (
        <p className="text-sm text-muted">Loading…</p>
      ) : raw.length === 0 ? (
        <section className="rounded-2xl border border-dashed border-line bg-surface p-8 text-center">
          <TrendingUp size={28} className="mx-auto text-faint" aria-hidden />
          <h2 className="mt-3 font-display text-lg font-semibold tracking-tight">Nothing invested yet</h2>
          <p className="mx-auto mt-1 max-w-sm text-sm text-muted">
            Add one entry for each place your money goes each month, like $500 into a 401(k) or ₹10,000 into a SIP.
          </p>
          <Button className="mt-5" onClick={() => setEditing('new')}>
            <Plus size={16} aria-hidden /> Add your first entry
          </Button>
        </section>
      ) : (
        <>
          <StatStrip
            currency={display}
            comparedWith=""
            stats={[
              { label: formatMonth(currentMonth), value: totals.month, kind: 'money', note: 'Put in this month' },
              {
                label: `So far in ${currentMonth.slice(0, 4)}`,
                value: totals.ytd,
                kind: 'money',
                note: 'Since January',
              },
              {
                label: 'Monthly average',
                value: totals.averageLast12,
                kind: 'money',
                note: 'Over the last 12 months',
              },
              { label: 'Put in so far', value: totals.all, kind: 'money', note: 'Everything you’ve recorded' },
            ]}
          />

          {missingRate && (
            <p className="text-sm text-warning">
              Some entries are left out of the totals because no exchange rate was found.
            </p>
          )}

          <div className="grid gap-6 lg:grid-cols-2">
            <MonthlyInvestedChart months={months} destinations={destinations} slotOf={slotOf} currency={display} />
            <RunningTotalChart points={running} currency={display} />
          </div>

          <RepeatLastMonth raw={raw} currentMonth={currentMonth} />

          <section aria-labelledby="entries-heading" className="rounded-2xl border border-line bg-surface">
            <h2 id="entries-heading" className="p-6 pb-4 font-display text-lg font-semibold tracking-tight">
              Entries
            </h2>
            <div className="divide-y divide-line border-t border-line">
              {byMonth.map(([month, list]) => (
                <div key={month} className="px-6 py-3">
                  <div className="flex items-baseline justify-between gap-3">
                    <h3 className="text-sm font-medium">{formatMonth(month)}</h3>
                    <p className="text-sm text-muted tabular">
                      {formatMoney(
                        list.reduce((s, e) => s + (shownById.get(e.id) ?? 0), 0),
                        display,
                      )}
                    </p>
                  </div>
                  <ul className="mt-1.5 space-y-1 text-sm">
                    {list.map((e) => (
                      <li key={e.id} className="flex items-center gap-3">
                        <span className="min-w-0 flex-1 truncate text-muted">
                          {e.destination}
                          {e.note && <span className="text-faint"> · {e.note}</span>}
                        </span>
                        <span className="tabular">{formatMoney(e.amount, e.currency)}</span>
                        <button
                          type="button"
                          onClick={() => setEditing(e)}
                          aria-label={`Edit ${e.destination}, ${formatMonth(month)}`}
                          className="rounded-md p-1.5 text-muted hover:bg-sunken hover:text-ink"
                        >
                          <Pencil size={14} aria-hidden />
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </section>
        </>
      )}

      <Dialog
        open={editing != null}
        onClose={() => setEditing(null)}
        title={editing === 'new' ? 'Add an investment' : `Edit ${editing?.destination ?? ''}`}
      >
        {editing != null && (
          <InvestmentForm
            key={editing === 'new' ? 'new' : editing.id}
            entry={editing === 'new' ? undefined : editing}
            defaultMonth={currentMonth}
            knownDestinations={allNames}
            onDone={() => setEditing(null)}
          />
        )}
      </Dialog>
    </div>
  )
}

/**
 * Most investments repeat every month. When this month is still empty,
 * offer to copy last month's entries in one click.
 */
function RepeatLastMonth({ raw, currentMonth }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const lastMonth = shiftMonthKey(currentMonth, -1)
  const thisMonthHas = raw.some((e) => e.month.startsWith(currentMonth))
  const last = raw.filter((e) => e.month.startsWith(lastMonth))
  if (thisMonthHas || last.length === 0) return null

  async function copy() {
    setBusy(true)
    setError(null)
    try {
      await copyInvestments(last, currentMonth)
    } catch (e) {
      setError(e.message)
      setBusy(false)
    }
  }

  return (
    <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-dashed border-line p-6">
      <div>
        <h2 className="font-display text-lg font-semibold tracking-tight">
          Nothing for {formatMonth(currentMonth)} yet
        </h2>
        <p className="mt-1 text-sm text-muted">
          Last month: {last.map((e) => `${formatMoney(e.amount, e.currency)} into ${e.destination}`).join(', ')}.
        </p>
        {error && (
          <div className="mt-3">
            <FormMessage tone="error">{error}</FormMessage>
          </div>
        )}
      </div>
      <Button variant="secondary" busy={busy} onClick={() => void copy()}>
        <Copy size={16} aria-hidden /> Same as last month
      </Button>
    </section>
  )
}
