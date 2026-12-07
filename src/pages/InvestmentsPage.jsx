import { clsx } from 'clsx'
import { ArrowLeftRight, Copy, Pencil, Plus, TrendingUp } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Dialog } from '@/components/Dialog'
import { Button, FormMessage, Segmented } from '@/components/form'
import { colorSlots } from '@/features/dashboard/calc'
import { StatStrip } from '@/features/dashboard/StatStrip'
import { useCategories } from '@/features/categories/api'
import { copyInvestments, useAllInvestments, useInvestmentTransactions } from '@/features/investments/api'
import {
  entriesFromTransactions,
  investmentTotals,
  monthlySeries,
  runningTotal,
  shiftMonthKey,
  topDestinations,
  withShownAmounts,
  yearByMonth,
  yearlySeries,
} from '@/features/investments/calc'
import { InvestmentForm } from '@/features/investments/InvestmentForm'
import { MonthlyInvestedChart, RunningTotalChart } from '@/features/investments/InvestmentCharts'
import { useConverter } from '@/features/rates/api'
import { formatDay, todayISO } from '@/lib/dates'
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
  const manual = useMemo(() => entries.data ?? [], [entries.data])
  // Transactions filed under Investment (Robinhood and the like) count too
  const categories = useCategories()
  const investmentIds = useMemo(
    () => (categories.data ?? []).filter((c) => c.name.toLowerCase() === 'investment').map((c) => c.id),
    [categories.data],
  )
  const fromTransactions = useInvestmentTransactions(investmentIds)
  const raw = useMemo(
    () =>
      [...manual, ...entriesFromTransactions(fromTransactions.data ?? [], investmentIds)].sort((a, b) =>
        (a.on ?? a.month).localeCompare(b.on ?? b.month),
      ),
    [manual, fromTransactions.data, investmentIds],
  )
  const [view, setView] = useState('month')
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
  const thisYear = currentMonth.slice(0, 4)
  const years = useMemo(() => yearlySeries(shown, thisYear, destinations), [shown, thisYear, destinations])
  const table = useMemo(() => yearByMonth(shown), [shown])
  const lastYear = years.find((y) => y.key === String(Number(thisYear) - 1))?.total ?? 0
  const fullYears = years.filter((y) => y.key < thisYear)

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
        <div className="flex flex-wrap items-center gap-3">
          {raw.length > 0 && (
            <div className="w-44">
              <Segmented
                label="Show"
                size="sm"
                value={view}
                onChange={setView}
                options={[
                  { value: 'month', label: 'Monthly' },
                  { value: 'year', label: 'Yearly' },
                ]}
              />
            </div>
          )}
          <Button onClick={() => setEditing('new')}>
            <Plus size={16} aria-hidden /> Add entry
          </Button>
        </div>
      </div>

      {entries.isPending || (investmentIds.length > 0 && fromTransactions.isPending) ? (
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
            stats={
              view === 'year'
                ? [
                    { label: `So far in ${thisYear}`, value: totals.ytd, kind: 'money', note: 'Since January' },
                    {
                      label: String(Number(thisYear) - 1),
                      value: lastYear,
                      kind: 'money',
                      note: 'The whole of last year',
                    },
                    {
                      label: 'Yearly average',
                      value: fullYears.length
                        ? fullYears.reduce((sum, y) => sum + y.total, 0) / fullYears.length
                        : totals.ytd,
                      kind: 'money',
                      note: fullYears.length
                        ? `Over ${fullYears.length} full year${fullYears.length === 1 ? '' : 's'}`
                        : 'Only this year so far',
                    },
                    { label: 'Put in so far', value: totals.all, kind: 'money', note: 'Everything recorded' },
                  ]
                : [
                    {
                      label: formatMonth(currentMonth),
                      value: totals.month,
                      kind: 'money',
                      note: 'Put in this month',
                    },
                    { label: `So far in ${thisYear}`, value: totals.ytd, kind: 'money', note: 'Since January' },
                    {
                      label: 'Monthly average',
                      value: totals.averageLast12,
                      kind: 'money',
                      note: 'Over the last 12 months',
                    },
                    { label: 'Put in so far', value: totals.all, kind: 'money', note: 'Everything you’ve recorded' },
                  ]
            }
          />

          {missingRate && (
            <p className="text-sm text-warning">
              Some entries are left out of the totals because no exchange rate was found.
            </p>
          )}

          <div className="grid gap-6 lg:grid-cols-2">
            {view === 'year' ? (
              <MonthlyInvestedChart
                months={years}
                destinations={destinations}
                slotOf={slotOf}
                currency={display}
                title="Each year"
                description="Every year you have entries for, by where the money went"
                emptyText="Nothing recorded yet."
                unit="year"
              />
            ) : (
              <MonthlyInvestedChart months={months} destinations={destinations} slotOf={slotOf} currency={display} />
            )}
            <RunningTotalChart points={running} currency={display} />
          </div>

          <RepeatLastMonth raw={manual} currentMonth={currentMonth} />

          {view === 'year' && <YearTable rows={table} currency={display} />}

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
                          {e.fromTransaction && <span className="text-faint"> · {formatDay(e.on)}</span>}
                          {e.note && <span className="text-faint"> · {e.note}</span>}
                        </span>
                        <span className="tabular">{formatMoney(e.amount, e.currency)}</span>
                        {e.fromTransaction ? (
                          // Comes from the Transactions page: change it there
                          <Link
                            to={`/transactions?period=year&category=${investmentIds.join(',')}`}
                            aria-label={`${e.destination}, ${formatDay(e.on)}: open in Transactions`}
                            title="From your transactions. Change it on the Transactions page."
                            className="rounded-md p-1.5 text-muted hover:bg-sunken hover:text-ink"
                          >
                            <ArrowLeftRight size={14} aria-hidden />
                          </Link>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setEditing(e)}
                            aria-label={`Edit ${e.destination}, ${formatMonth(month)}`}
                            className="rounded-md p-1.5 text-muted hover:bg-sunken hover:text-ink"
                          >
                            <Pencil size={14} aria-hidden />
                          </button>
                        )}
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

/** Every year down the side, January to December across, and the year's total */
function YearTable({ rows, currency }) {
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  return (
    <section aria-labelledby="year-table-heading" className="rounded-2xl border border-line bg-surface">
      <div className="p-6 pb-4">
        <h2 id="year-table-heading" className="font-display text-lg font-semibold tracking-tight">
          Month by month, every year
        </h2>
        <p className="text-sm text-muted">Money taken out shows as minus</p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[960px] text-sm">
          <thead className="border-y border-line bg-sunken/50 text-xs text-muted">
            <tr>
              <th scope="col" className="px-6 py-2.5 text-left font-medium">
                Year
              </th>
              {months.map((m) => (
                <th key={m} scope="col" className="px-2 py-2.5 text-right font-medium">
                  {m}
                </th>
              ))}
              <th scope="col" className="px-6 py-2.5 text-right font-medium">
                Total
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((r) => (
              <tr key={r.year}>
                <th scope="row" className="px-6 py-3 text-left font-medium">
                  {r.year}
                </th>
                {r.months.map((v, i) => (
                  <td
                    key={i}
                    className={clsx('px-2 py-3 text-right tabular', v === 0 ? 'text-faint' : v < 0 && 'text-negative')}
                  >
                    {v === 0 ? '–' : formatMoney(v, currency, { compact: Math.abs(v) >= 10_000 })}
                  </td>
                ))}
                <td className="px-6 py-3 text-right font-medium tabular">{formatMoney(r.total, currency)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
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
