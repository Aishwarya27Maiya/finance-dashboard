import { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { MonthlySpendChart, YearChart } from '@/features/analytics/AnalyticsCharts'
import { SpikeCard } from '@/features/analytics/SpikeCard'
import {
  findSpikes,
  monthKeys,
  monthLabel,
  monthlyTotals,
  comparableYearTotals,
  topMerchants,
  usualMonth,
  yearOverYear,
} from '@/features/analytics/calc'
import { incomeSources } from '@/features/board/calc'
import { useCategories } from '@/features/categories/api'
import { savingsRate } from '@/features/dashboard/calc'
import { StatStrip } from '@/features/dashboard/StatStrip'
import { useConverter } from '@/features/rates/api'
import { useTrips } from '@/features/trips/api'
import { useTransactions } from '@/features/transactions/api'
import { monthRange, todayISO } from '@/lib/dates'
import { formatMoney } from '@/lib/money'
import { formatMonth } from '@/lib/month'
import { usePreferences } from '@/lib/preferences'

/*
  Analytics: patterns across the 12 months up to the month picked in the top bar.
  Loads two years of transactions so this year can be compared with last year.
*/
export function AnalyticsPage() {
  const { month, currentMonth, setMonth } = usePreferences()
  const navigate = useNavigate()
  const today = todayISO()
  const year = Number(month.slice(0, 4))
  const keys = useMemo(() => monthKeys(month, 12), [month])
  const loadFrom = `${Math.min(year - 1, Number(keys[0].slice(0, 4)))}-01-01`
  const to = monthRange(month).to
  const end = month === currentMonth && today < to ? today : to
  // This month isn't over, so it's left out when working out a usual month
  const partialKey = end < to ? month : null

  const transactions = useTransactions(loadFrom, to)
  const { display, toDisplay } = useConverter(loadFrom, to)
  const categories = useCategories()
  const trips = useTrips()
  const txs = useMemo(() => transactions.data ?? [], [transactions.data])

  const nameOf = (id) => categories.data?.find((c) => c.id === id)?.name ?? 'Uncategorised'
  const tripName = (id) => trips.data?.find((t) => t.id === id)?.name ?? 'A trip'

  const rows = useMemo(() => monthlyTotals(txs, keys, toDisplay), [txs, keys, toDisplay])
  const spikes = findSpikes(rows, txs, toDisplay, { nameOf, tripName, partialKey })
  const withData = rows.filter((r) => r.spent > 0 || r.income > 0)
  // Averages use full months only
  const fullMonths = withData.filter((r) => r.key !== partialKey)
  const usual = usualMonth(rows, partialKey) ?? 0
  const avg = (f) => (fullMonths.length ? fullMonths.reduce((s, r) => s + f(r), 0) / fullMonths.length : null)
  const avgIncome = avg((r) => r.income)
  const avgSpent = avg((r) => r.spent)

  const from = `${keys[0]}-01`
  const inRange = txs.filter((t) => t.occurred_on >= from && t.occurred_on <= end)
  const sources = incomeSources(inRange, toDisplay)
  const merchants = topMerchants(txs, from, end, toDisplay)
  const years = yearOverYear(txs, year, month, toDisplay)
  const thisYearTotal = years.reduce((s, r) => s + (r.thisYear ?? 0), 0)
  const comparable = comparableYearTotals(years)

  function openReview(key) {
    setMonth(key)
    navigate('/review')
  }

  if (transactions.error)
    return <p className="text-sm text-negative">Couldn’t load your transactions: {transactions.error.message}</p>

  const range = `${formatMonth(keys[0], 'short')} – ${formatMonth(month, 'short')}`

  return (
    <div className="max-w-6xl space-y-6">
      <p className="max-w-prose text-muted">
        Patterns over the 12 months up to {formatMonth(month)} ({range}). Change the month in the top bar to look
        further back.
      </p>

      {transactions.isPending ? (
        <p className="text-sm text-muted">Adding things up…</p>
      ) : withData.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-line bg-surface p-8 text-center text-sm text-muted">
          No transactions in these 12 months yet. Add or import some, or add sample data in Settings.
        </p>
      ) : (
        <>
          <StatStrip
            countUp
            currency={display}
            comparedWith=""
            stats={[
              {
                label: 'Spent in a usual month',
                value: usual,
                kind: 'money',
                note: 'The middle month, so one big month doesn’t skew it',
              },
              { label: 'Average money in', value: avgIncome, kind: 'money', note: `Per month, ${range}` },
              {
                label: 'Average savings rate',
                value: savingsRate(avgIncome ?? 0, avgSpent ?? 0),
                kind: 'percent',
                note: 'Share of money in that you kept',
              },
              {
                label: 'Higher-than-usual months',
                value: spikes.length,
                kind: 'count',
                note: spikes.length ? spikes.map((s) => monthLabel(s.key)).join(', ') : 'None in these 12 months',
              },
            ]}
          />

          <section aria-labelledby="monthly-heading" className="rounded-2xl border border-line bg-surface p-6">
            <h2 id="monthly-heading" className="font-display text-lg font-semibold tracking-tight">
              Spending each month
            </h2>
            <p className="mb-4 text-sm text-muted">Months at least 30% above a usual month are marked</p>
            <MonthlySpendChart
              rows={rows}
              usual={usual}
              spikeKeys={new Set(spikes.map((s) => s.key))}
              currency={display}
            />
          </section>

          {spikes.length > 0 && (
            <section aria-labelledby="spikes-heading" className="space-y-3">
              <h2 id="spikes-heading" className="font-display text-lg font-semibold tracking-tight">
                Why some months cost more
              </h2>
              <div className="grid gap-4 md:grid-cols-2">
                {[...spikes].reverse().map((s) => (
                  <SpikeCard key={s.key} spike={s} currency={display} onOpen={() => openReview(s.key)} />
                ))}
              </div>
            </section>
          )}

          <div className="grid gap-6 lg:grid-cols-2">
            <section aria-labelledby="year-heading" className="rounded-2xl border border-line bg-surface p-6">
              <h2 id="year-heading" className="font-display text-lg font-semibold tracking-tight">
                {year} against {year - 1}
              </h2>
              <p className="mb-4 text-sm text-muted">
                {comparable.months >= 3
                  ? `Over the ${comparable.months} months recorded in both years you spent ${formatMoney(comparable.thisYear, display)}, ${compareText(comparable.thisYear, comparable.lastYear)} in ${year - 1}.`
                  : `So far in ${year}: ${formatMoney(thisYearTotal, display)}. Not enough of ${year - 1} is recorded to compare yet.`}
              </p>
              <YearChart rows={years} year={year} currency={display} />
            </section>

            <RankedList
              id="income"
              title="Where your money came from"
              note={range}
              items={sources.map((s) => ({
                name: s.name,
                amount: s.amount,
                detail: `${s.count} payment${s.count === 1 ? '' : 's'}`,
              }))}
              currency={display}
              empty="No income in these 12 months."
            />
          </div>

          <RankedList
            id="merchants"
            title="Where you spent the most"
            note={`By shop or company, ${range}`}
            items={merchants.map((m) => ({
              name: m.name,
              amount: m.amount,
              detail: `${m.count} purchase${m.count === 1 ? '' : 's'}`,
            }))}
            currency={display}
            empty="No purchases with a shop name in these 12 months."
            wide
          />
        </>
      )}
    </div>
  )
}

function compareText(now, before) {
  const pct = Math.round(((now - before) / before) * 100)
  if (pct === 0) return 'about the same as'
  return `${Math.abs(pct)}% ${pct > 0 ? 'more than' : 'less than'}`
}

/** A list with a bar behind each amount, longest first */
function RankedList({ id, title, note, items, currency, empty, wide = false }) {
  const max = items[0]?.amount ?? 0
  return (
    <section aria-labelledby={`${id}-heading`} className="rounded-2xl border border-line bg-surface p-6">
      <h2 id={`${id}-heading`} className="font-display text-lg font-semibold tracking-tight">
        {title}
      </h2>
      <p className="text-sm text-muted">{note}</p>
      {items.length === 0 ? (
        <p className="mt-4 text-sm text-muted">{empty}</p>
      ) : (
        <ol className={wide ? 'mt-4 grid gap-x-8 gap-y-3 md:grid-cols-2' : 'mt-4 space-y-3'}>
          {items.map((i) => (
            <li key={i.name} className="text-sm">
              <div className="flex items-baseline justify-between gap-3">
                <span className="truncate font-medium">{i.name}</span>
                <span className="shrink-0 tabular">{formatMoney(i.amount, currency)}</span>
              </div>
              <div className="mt-1 flex items-center gap-3">
                <div className="h-1.5 flex-1 rounded-full bg-sunken" aria-hidden>
                  <div
                    className="h-full rounded-full bg-[var(--cat-1)]"
                    style={{ width: `${(i.amount / max) * 100}%` }}
                  />
                </div>
                <span className="w-24 shrink-0 text-right text-xs text-muted">{i.detail}</span>
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}
