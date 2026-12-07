import { clsx } from 'clsx'
import { CheckCircle2, Plane, Repeat, TrendingUp } from 'lucide-react'
import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import {
  biggestExpenses,
  categoryChanges,
  findSpikes,
  monthKeys,
  monthlyTotals,
  shiftKey,
  tripSpendingIn,
  usualMonth,
} from '@/features/analytics/calc'
import { SpikeCard } from '@/features/analytics/SpikeCard'
import { useCategories } from '@/features/categories/api'
import { savingsRate } from '@/features/dashboard/calc'
import { StatStrip } from '@/features/dashboard/StatStrip'
import { useConverter } from '@/features/rates/api'
import { useBills } from '@/features/subscriptions/api'
import { chargesFor, priceRise } from '@/features/subscriptions/calc'
import { useTrips } from '@/features/trips/api'
import { useTransactions } from '@/features/transactions/api'
import { useAuth } from '@/lib/auth'
import { addDays, formatDay, monthRange, todayISO } from '@/lib/dates'
import { formatMoney } from '@/lib/money'
import { formatMonth } from '@/lib/month'
import { usePreferences } from '@/lib/preferences'

/*
  Monthly review: one page that sums up the month picked in the top bar,
  compared with the month before it. Loads 13 months so it can also tell
  whether this month cost more than usual, and spot new subscriptions.
*/
export function ReviewPage() {
  const { month, currentMonth } = usePreferences()
  const { user } = useAuth()
  const today = todayISO()
  const prevMonth = shiftKey(month, -1)
  const loadFrom = `${shiftKey(month, -12)}-01`
  const { to } = monthRange(month)
  const isCurrent = month === currentMonth
  const partialKey = isCurrent && today < to ? month : null

  const transactions = useTransactions(loadFrom, to)
  const { display, toDisplay } = useConverter(loadFrom, to)
  const categories = useCategories()
  const trips = useTrips()
  const bills = useBills()
  const txs = useMemo(() => transactions.data ?? [], [transactions.data])

  const nameOf = (id) => categories.data?.find((c) => c.id === id)?.name ?? 'Uncategorised'
  const tripName = (id) => trips.data?.find((t) => t.id === id)?.name ?? 'A trip'

  const rows = useMemo(() => monthlyTotals(txs, monthKeys(month, 12), toDisplay), [txs, month, toDisplay])
  const now = rows[rows.length - 1]

  // While this month isn't over, compare it with the same days of last month (Dec 1–3 with Nov 1–3)
  const prev = monthRange(prevMonth)
  const prevEnd = partialKey ? minDate(addDays(prev.from, Number(today.slice(8, 10)) - 1), prev.to) : prev.to
  const compareTxs = useMemo(
    () => txs.filter((t) => !(t.occurred_on.startsWith(prevMonth) && t.occurred_on > prevEnd)),
    [txs, prevMonth, prevEnd],
  )
  const before = monthlyTotals(compareTxs, [prevMonth], toDisplay)[0]
  const spike = findSpikes(rows, txs, toDisplay, { nameOf, tripName, partialKey }).find((s) => s.key === month) ?? null
  const usual = usualMonth(rows, partialKey) ?? 0

  const changes = categoryChanges(compareTxs, month, prevMonth, toDisplay, nameOf)
    .filter((c) => Math.abs(c.change) >= 1)
    .slice(0, 5)
  const biggest = biggestExpenses(txs, month, toDisplay, 3)
  const tripsThisMonth = tripSpendingIn(txs, month, toDisplay)

  // Bills you pay whose first charge we can find falls in this month, and price rises this month
  const myBills = (bills.data ?? []).filter((b) => b.user_id === user?.id)
  const monthEnd = isCurrent && today < to ? today : to
  const repeats = myBills
    .map((b) => {
      const charges = chargesFor(b, txs).filter((t) => t.occurred_on <= monthEnd)
      const first = charges[0]
      const rise = priceRise(charges, monthEnd, 31)
      return {
        bill: b,
        isNew: first != null && first.occurred_on.startsWith(month),
        rise: rise && rise.since.startsWith(month) ? rise : null,
      }
    })
    .filter((x) => x.isNew || x.rise)

  if (transactions.error)
    return <p className="text-sm text-negative">Couldn’t load your transactions: {transactions.error.message}</p>
  if (transactions.isPending) return <p className="text-sm text-muted">Adding things up…</p>

  const rate = savingsRate(now.income, now.spent)
  const spentChange = before.spent > 0 ? Math.round(((now.spent - before.spent) / before.spent) * 100) : null
  const label = formatMonth(month)
  const prevLabel = partialKey
    ? `the same days of ${formatMonth(prevMonth, 'short').split(' ')[0]}`
    : formatMonth(prevMonth, 'short')

  if (now.spent === 0 && now.income === 0)
    return (
      <p className="rounded-2xl border border-dashed border-line bg-surface p-8 text-center text-sm text-muted">
        Nothing recorded for {label}. Pick another month in the top bar.
      </p>
    )

  return (
    <div className="max-w-6xl space-y-6">
      <h2 className="max-w-3xl font-display text-2xl font-semibold tracking-tight sm:text-3xl">
        {isCurrent ? `So far in ${label}` : `In ${label}`} you spent {formatMoney(now.spent, display)}
        {spentChange != null && spentChange !== 0 && (
          <span className="text-muted">
            , {Math.abs(spentChange)}% {spentChange > 0 ? 'more' : 'less'} than {prevLabel}
          </span>
        )}
        .{' '}
        <span className="text-muted">
          {rate == null
            ? 'No money came in.'
            : rate >= 0
              ? `You kept ${Math.round(rate)}% of what came in.`
              : `You spent ${formatMoney(now.spent - now.income, display)} more than came in.`}
        </span>
      </h2>
      {isCurrent && <p className="-mt-3 text-sm text-muted">The month isn’t over, so this will change.</p>}

      <StatStrip
        currency={display}
        comparedWith={prevLabel}
        stats={[
          { label: 'Money in', value: now.income, before: before.income, kind: 'money', upIsGood: true },
          { label: 'Money out', value: now.spent, before: before.spent, kind: 'money', upIsGood: false },
          {
            label: 'Kept',
            value: now.income - now.spent,
            before: before.income - before.spent,
            kind: 'money',
            upIsGood: true,
          },
          {
            label: 'Savings rate',
            value: rate,
            before: savingsRate(before.income, before.spent),
            kind: 'percent',
            upIsGood: true,
          },
        ]}
      />

      {spike ? (
        <section aria-label="Why this month cost more">
          <SpikeCard spike={spike} currency={display} />
        </section>
      ) : (
        usual > 0 && (
          <p className="flex items-center gap-2 rounded-2xl border border-line bg-surface p-5 text-sm">
            <CheckCircle2 size={16} className="shrink-0 text-positive" aria-hidden />
            <span>
              {partialKey
                ? `Nothing unusual so far. A usual month over the last year costs ${formatMoney(usual, display)}.`
                : `A normal month: a usual month over the last year costs ${formatMoney(usual, display)}.`}
            </span>
          </p>
        )
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="What changed most" note={`Spending by category, against ${prevLabel}`}>
          {changes.length === 0 ? (
            <p className="text-sm text-muted">No spending in either month to compare.</p>
          ) : (
            <ul className="divide-y divide-line text-sm">
              {changes.map((c) => (
                <li key={c.id ?? 'none'} className="flex items-center gap-3 py-2.5">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{c.name}</span>
                    <span className="block text-xs text-muted tabular">
                      {formatMoney(c.before, display)} → {formatMoney(c.now, display)}
                    </span>
                  </span>
                  <span
                    className={clsx('shrink-0 font-medium tabular', c.change > 0 ? 'text-negative' : 'text-positive')}
                  >
                    {c.change > 0 ? '▲' : '▼'} {formatMoney(Math.abs(c.change), display)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title="Biggest expenses" note={label}>
          <ol className="divide-y divide-line text-sm">
            {biggest.map(({ tx, shown }) => (
              <li key={tx.id} className="flex items-center gap-3 py-2.5">
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{tx.merchant ?? 'No name'}</span>
                  <span className="block text-xs text-muted">
                    {formatDay(tx.occurred_on)} · {nameOf(tx.category_id)}
                    {tx.trip_id && ` · ${tripName(tx.trip_id)}`}
                  </span>
                </span>
                <span className="shrink-0 text-right">
                  <span className="block font-medium tabular">{formatMoney(tx.amount, tx.currency)}</span>
                  {tx.currency !== display && (
                    <span className="block text-xs text-muted tabular">≈ {formatMoney(shown, display)}</span>
                  )}
                </span>
              </li>
            ))}
          </ol>
        </Panel>

        <Panel title="Trips" note={`Trip spending in ${label}`} icon={Plane}>
          {tripsThisMonth.length === 0 ? (
            <p className="text-sm text-muted">No trip spending this month.</p>
          ) : (
            <ul className="divide-y divide-line text-sm">
              {tripsThisMonth.map((t) => (
                <li key={t.id} className="flex items-center gap-3 py-2.5">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{tripName(t.id)}</span>
                    <span className="block text-xs text-muted">
                      {t.count} purchase{t.count === 1 ? '' : 's'}, {Math.round((t.amount / now.spent) * 100)}% of the
                      month’s spending
                    </span>
                  </span>
                  <span className="shrink-0 font-medium tabular">{formatMoney(t.amount, display)}</span>
                </li>
              ))}
            </ul>
          )}
          {tripsThisMonth.length > 0 && (
            <p className="mt-3 text-sm text-muted">
              Without trips you spent {formatMoney(now.spent - now.onTrips, display)}.{' '}
              <Link to="/trips" className="text-ink underline underline-offset-4">
                See your trips
              </Link>
            </p>
          )}
        </Panel>

        <Panel title="New and pricier subscriptions" note={`Started or went up in ${label}`} icon={Repeat}>
          {repeats.length === 0 ? (
            <p className="text-sm text-muted">No new subscriptions or price rises.</p>
          ) : (
            <ul className="divide-y divide-line text-sm">
              {repeats.map(({ bill, isNew, rise }) => (
                <li key={bill.id} className="flex items-center gap-3 py-2.5">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{bill.name}</span>
                    <span className="flex items-center gap-1 text-xs text-muted">
                      {rise ? (
                        <>
                          <TrendingUp size={12} className="text-warning" aria-hidden /> Went up from{' '}
                          {formatMoney(rise.from, bill.currency)} on {formatDay(rise.since)}
                        </>
                      ) : (
                        isNew && 'First charge this month'
                      )}
                    </span>
                  </span>
                  <span className="shrink-0 font-medium tabular">
                    {formatMoney(rise ? rise.to : bill.amount, bill.currency)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  )
}

function Panel({ title, note, icon: Icon, children }) {
  const id = `${title.toLowerCase().replace(/\W+/g, '-')}-heading`
  return (
    <section aria-labelledby={id} className="rounded-2xl border border-line bg-surface p-6">
      <h3 id={id} className="flex items-center gap-2 font-display text-lg font-semibold tracking-tight">
        {Icon && <Icon size={16} className="text-muted" aria-hidden />}
        {title}
      </h3>
      <p className="mb-3 text-sm text-muted">{note}</p>
      {children}
    </section>
  )
}

function minDate(a, b) {
  return a < b ? a : b
}
