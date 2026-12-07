import { clsx } from 'clsx'
import { ArrowRight, Plus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Segmented } from '@/components/form'
import { PeriodPicker } from '@/components/PeriodPicker'
import { monthKeys, monthlyTotals } from '@/features/analytics/calc'
import { useAccounts, useBalances } from '@/features/accounts/api'
import { CardVisual, defaultCardColor } from '@/features/accounts/CardVisual'
import { useCategories } from '@/features/categories/api'
import { CashFlowChart } from '@/features/dashboard/CashFlowChart'
import {
  balanceSeries,
  cashFlow,
  colorSlots,
  daysUntil,
  nextDue,
  percentChange,
  savingsRate,
  spendingByCategory,
  totalsBetween,
} from '@/features/dashboard/calc'
import { SpendingDonut } from '@/features/dashboard/SpendingDonut'
import { KpiTiles } from '@/features/dashboard/KpiTiles'
import { useGoals } from '@/features/goals/api'
import { useConverter } from '@/features/rates/api'
import { useBills } from '@/features/subscriptions/api'
import { signedAmount, useTransactions } from '@/features/transactions/api'
import { useAuth } from '@/lib/auth'
import { addDays, formatDay, monthRange, todayISO } from '@/lib/dates'
import { formatMoney } from '@/lib/money'
import { formatMonth, shiftMonth } from '@/lib/month'
import { usePreferences } from '@/lib/preferences'
import { isCard } from '@/lib/types'

/*
  The dashboard: one month at a glance (the month picked in the top bar, or
  with the Month filter on "All months", that whole year: ?period=year).

  When you're looking at the current month, comparisons use the same number
  of days of last month (Dec 1–3 vs Nov 1–3), so early in the month you're
  not comparing three days of spending with a whole month.
*/
export function DashboardPage() {
  const { month, setMonth, currentMonth, leaveOutTrips, setLeaveOutTrips } = usePreferences()
  const { user, profile } = useAuth()
  const today = todayISO()
  const [params, setParams] = useSearchParams()
  const wholeYear = params.get('period') === 'year'
  const year = month.slice(0, 4)
  const { from, to } = wholeYear ? { from: `${year}-01-01`, to: `${year}-12-31` } : monthRange(month)
  const isCurrent = wholeYear ? year === currentMonth.slice(0, 4) : month === currentMonth
  // "December 2026" or "2026", and what "this" means in the sentences below
  const periodName = wholeYear ? year : formatMonth(month)
  const unit = wholeYear ? 'year' : 'month'

  // Load twelve months (or this year and last), enough for the 12-month chart and the comparison
  const loadFrom = wholeYear ? `${Number(year) - 1}-01-01` : monthRange(shiftMonth(month, -11)).from
  const transactions = useTransactions(loadFrom, to)
  const { display, toDisplay } = useConverter(loadFrom, to)
  const accounts = useAccounts()
  const balances = useBalances()
  const categories = useCategories()
  const bills = useBills()
  const goals = useGoals()

  const [range, setRange] = useState(wholeYear ? '12m' : '30d')
  function choosePeriod(m, all) {
    setMonth(m)
    const next = new URLSearchParams(params)
    if (all) next.set('period', 'year')
    else next.delete('period')
    setParams(next, { replace: true })
    // A whole year reads best month by month
    if (all) setRange('12m')
  }
  const loaded = useMemo(() => transactions.data ?? [], [transactions.data])
  const hasTrips = loaded.some((t) => t.trip_id)
  // With "Leave out trips" on, trip purchases don't count towards any total on this page
  const txs = useMemo(() => (leaveOutTrips ? loaded.filter((t) => !t.trip_id) : loaded), [loaded, leaveOutTrips])

  // The period being shown, and the matching period it is compared with
  const prevMonth = shiftMonth(month, -1)
  const prevYear = String(Number(year) - 1)
  const periodEnd = isCurrent && today < to ? today : to
  const prev = wholeYear ? { from: `${prevYear}-01-01`, to: `${prevYear}-12-31` } : monthRange(prevMonth)
  const prevEnd = !isCurrent
    ? prev.to
    : wholeYear
      ? minDate(`${prevYear}${periodEnd.slice(4)}`, prev.to) // Jan 1 – Dec 4 vs the same days last year
      : minDate(addDays(prev.from, daysOfMonth(periodEnd) - 1), prev.to)
  const prevName = wholeYear ? prevYear : formatMonth(prevMonth, 'short')
  const comparedWith = isCurrent ? `the same days of ${prevName}` : prevName

  const now = useMemo(() => totalsBetween(txs, from, periodEnd, toDisplay), [txs, from, periodEnd, toDisplay])
  const prevFrom = prev.from
  const before = useMemo(() => totalsBetween(txs, prevFrom, prevEnd, toDisplay), [txs, prevFrom, prevEnd, toDisplay])

  const netBalance = useMemo(() => {
    if (!accounts.data || !balances.data) return null
    let sum = 0
    for (const a of accounts.data) {
      if (a.archived) continue
      const v = toDisplay(balances.data.get(a.id) ?? 0, a.currency, today)
      if (v == null) return null
      sum += v
    }
    return sum
  }, [accounts.data, balances.data, toDisplay, today])

  // Balance at the end of each month, worked back from today (so only for the current month).
  // Used to compare today's balance with the end of last month.
  // Always this month and last, worked back from today's balance (the balance is today's, whatever period is picked)
  const months = useMemo(() => monthKeys(currentMonth, 2), [currentMonth])
  const allRows = useMemo(() => monthlyTotals(loaded, months, toDisplay), [loaded, months, toDisplay])
  const balances6 = isCurrent && netBalance != null ? balanceSeries(netBalance, allRows) : null

  // Ends today in the current month (so it can be marked as unfinished), else on the month's last day
  const flow = useMemo(() => cashFlow(txs, range, periodEnd, toDisplay), [txs, range, periodEnd, toDisplay])

  const categoryName = (id) => categories.data?.find((c) => c.id === id)?.name ?? 'Uncategorised'
  const byCategory = useMemo(
    () => spendingByCategory(txs, from, periodEnd, toDisplay, categoryName),
    // categoryName only changes when categories load
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [txs, from, periodEnd, toDisplay, categories.data],
  )

  // Each category keeps its colour from month to month (order of your expense categories)
  const slotOf = useMemo(
    () =>
      colorSlots(
        byCategory.map((c) => c.id).filter((id) => id !== 'rest'),
        (categories.data ?? []).filter((c) => c.kind === 'expense').map((c) => c.id),
      ),
    [byCategory, categories.data],
  )

  const loading = transactions.isPending || accounts.isPending
  const error = transactions.error ?? accounts.error
  const firstName = profile?.display_name?.split(' ')[0]
  const spentChange = percentChange(now.spent, before.spent)

  const money = (v) => formatMoney(v, display)
  const rate = savingsRate(now.income, now.spent)
  const rateBefore = savingsRate(before.income, before.spent)
  const change = (value, previous, upIsGood) => {
    const pct = value == null || previous == null ? null : percentChange(value, previous)
    return pct == null ? null : { amount: pct, unit: '%', good: pct > 0 === upIsGood, against: shortCompared }
  }
  const prevLabel = wholeYear ? prevYear : formatMonth(prevMonth, 'short').split(' ')[0]
  // "same days of Nov" fits a tile better than the full "the same days of Nov 2026"
  const shortCompared = isCurrent ? `same days of ${prevLabel}` : prevName
  const yearParam = wholeYear ? '&period=year' : ''

  const tiles = () => [
    {
      tone: 'sky',
      label: 'Balance across accounts',
      tip: 'Everything in your accounts today, minus what you owe on cards and loans.',
      value: netBalance,
      format: money,
      change:
        balances6 && percentChange(netBalance, balances6.at(-2)) != null
          ? {
              ...change(netBalance, balances6.at(-2), true),
              against: `end of ${formatMonth(shiftMonth(currentMonth, -1), 'short').split(' ')[0]}`,
            }
          : null,
      note: accounts.data?.length === 0 ? 'Add an account to see this' : 'Today, all accounts together',
      link: { to: '/accounts', label: 'See accounts' },
    },
    {
      tone: 'mint',
      label: 'Money in',
      tip: `Income this ${unit}. Moving money between your own accounts doesn’t count.`,
      value: now.income,
      format: money,
      change: change(now.income, before.income, true),
      note: `Nothing in ${prevLabel} to compare with`,
      link: { to: `/transactions?type=income${yearParam}`, label: 'See income' },
    },
    {
      tone: 'coral',
      label: 'Money out',
      tip: `Spending this ${unit}. Moving money between your own accounts doesn’t count.`,
      value: now.spent,
      format: money,
      change: change(now.spent, before.spent, false),
      note: `Nothing in ${prevLabel} to compare with`,
      link: { to: `/transactions?type=expense${yearParam}`, label: 'See spending' },
    },
    {
      tone: 'lemon',
      label: 'Savings rate',
      tip: `The share of money in that you kept this ${unit}.`,
      value: rate,
      format: (v) => `${Math.round(v)}%`,
      // A rate is compared in points: 40% → 45% is "5 pts"
      change:
        rate != null && rateBefore != null
          ? { amount: rate - rateBefore, unit: ' pts', good: rate >= rateBefore, against: shortCompared }
          : null,
      note: rate == null ? 'No money came in yet' : `Nothing in ${prevLabel} to compare with`,
      link: { to: '/review', label: 'See monthly review' },
    },
  ]

  return (
    <div className="max-w-6xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-semibold tracking-tight sm:text-3xl">
            {firstName ? `Hi ${firstName}.` : 'Hello.'}{' '}
            <span className="text-muted">
              {loading
                ? 'Adding things up…'
                : now.spent === 0 && now.income === 0
                  ? `Nothing recorded for ${periodName} yet.`
                  : `${isCurrent ? `So far this ${unit}` : `In ${periodName}`} you spent ${formatMoney(now.spent, display)}${
                      spentChange == null || Math.round(spentChange) === 0
                        ? '.'
                        : `, ${Math.abs(Math.round(spentChange))}% ${spentChange > 0 ? 'more' : 'less'} than ${comparedWith}.`
                    }`}
            </span>
          </h2>
          {!loading && loaded.length === 0 && (
            <p className="mt-2 text-sm text-muted">
              No data yet? Add{' '}
              <Link to="/settings" className="text-ink underline underline-offset-4">
                sample data in Settings
              </Link>{' '}
              to see how everything looks, and remove it later.
            </p>
          )}
          {now.missingRate && (
            <p className="mt-2 text-sm text-warning">
              Some amounts are left out because no exchange rate was found for their date.
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex gap-2">
            <PeriodPicker month={month} wholeYear={wholeYear} currentMonth={currentMonth} onChange={choosePeriod} />
          </div>
          {(hasTrips || leaveOutTrips) && (
            <label className="flex items-center gap-2 text-sm text-muted">
              <input
                type="checkbox"
                checked={leaveOutTrips}
                onChange={(e) => setLeaveOutTrips(e.target.checked)}
                className="size-4 accent-[var(--accent)]"
              />
              Leave out trips
            </label>
          )}
          <Link
            to="/transactions?new=1"
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-accent px-4 text-sm font-medium text-accent-ink"
          >
            <Plus size={16} aria-hidden /> Add transaction
          </Link>
        </div>
      </div>

      {error && <p className="text-sm text-negative">Couldn’t load your dashboard: {error.message}</p>}

      <KpiTiles tiles={tiles()} />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <CashFlowChart points={flow} range={range} onRangeChange={setRange} currency={display} />
        <SpendingDonut
          items={byCategory}
          slotOf={slotOf}
          currency={display}
          period={isCurrent ? `${periodName} so far` : periodName}
          emptyText={`No spending recorded for this ${unit} yet.`}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <CardsPanel
          accounts={accounts.data ?? []}
          txs={loaded}
          from={from}
          to={periodEnd}
          toDisplay={toDisplay}
          display={display}
          categoryName={categoryName}
          periodLabel={isCurrent ? `${periodName} so far` : periodName}
        />
        <UpcomingBills
          bills={bills.data ?? []}
          loading={bills.isPending}
          myId={user?.id ?? ''}
          today={today}
          display={display}
          toDisplay={toDisplay}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <RecentTransactions
          txs={loaded.filter((t) => t.occurred_on >= from && t.occurred_on <= to).slice(0, 6)}
          categoryName={categoryName}
          accounts={accounts.data ?? []}
          wholeYear={wholeYear}
        />
        <GoalsPanel goals={goals.data ?? []} loading={goals.isPending} />
      </div>
    </div>
  )
}

function daysOfMonth(iso) {
  return Number(iso.slice(8, 10))
}

function minDate(a, b) {
  return a < b ? a : b
}

function Panel({ title, action, children }) {
  const id = `${title.toLowerCase().replace(/\W+/g, '-')}-heading`
  return (
    <section aria-labelledby={id} className="rounded-2xl border border-line bg-surface p-6">
      <div className="mb-4 flex items-center justify-between gap-4">
        <h2 id={id} className="font-display text-lg font-semibold tracking-tight">
          {title}
        </h2>
        {action && (
          <Link to={action.to} className="flex items-center gap-1 text-sm text-muted hover:text-ink">
            {action.label} <ArrowRight size={14} aria-hidden />
          </Link>
        )}
      </div>
      {children}
    </section>
  )
}

function CardsPanel({ accounts, txs, from, to, toDisplay, display, categoryName, periodLabel }) {
  const cards = accounts.filter((a) => isCard(a.kind) && !a.archived)
  const [selectedId, setSelectedId] = useState(null)
  const selected = cards.find((c) => c.id === selectedId) ?? null
  const spent = new Map()
  for (const t of txs) {
    if (t.type !== 'expense' || !t.account_id || t.occurred_on < from || t.occurred_on > to) continue
    const v = toDisplay(t.amount, t.currency, t.occurred_on)
    if (v != null) spent.set(t.account_id, (spent.get(t.account_id) ?? 0) + v)
  }
  const total = cards.reduce((s, c) => s + (spent.get(c.id) ?? 0), 0)

  return (
    <Panel title="Cards" action={{ to: '/accounts', label: 'All accounts' }}>
      {cards.length === 0 ? (
        <p className="text-sm text-muted">
          No cards yet.{' '}
          <Link to="/accounts" className="text-ink underline underline-offset-4">
            Add a card
          </Link>{' '}
          to see what goes on each one.
        </p>
      ) : (
        <>
          {cards.length > 1 && (
            <div className="mb-5">
              <p className="text-sm text-muted">All cards</p>
              <p className="font-display text-2xl font-semibold tracking-tight tabular">
                {formatMoney(total, display)}
              </p>
              {total > 0 && (
                <div className="mt-3 flex h-2.5 overflow-hidden rounded-full bg-sunken" aria-hidden>
                  {cards.map((c) => (
                    <div
                      key={c.id}
                      className="h-full border-r-2 border-surface last:border-r-0"
                      style={{
                        width: `${((spent.get(c.id) ?? 0) / total) * 100}%`,
                        background: c.color || defaultCardColor,
                      }}
                    />
                  ))}
                </div>
              )}
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            {cards.slice(0, 4).map((c) => (
              <CardVisual
                key={c.id}
                account={c}
                spent={spent.get(c.id) ?? 0}
                displayCurrency={display}
                selected={c.id === selectedId}
                onSelect={() => setSelectedId(c.id === selectedId ? null : c.id)}
              />
            ))}
          </div>
          {selected ? (
            <CardCharges
              card={selected}
              txs={txs.filter(
                (t) =>
                  t.type === 'expense' && t.account_id === selected.id && t.occurred_on >= from && t.occurred_on <= to,
              )}
              total={spent.get(selected.id) ?? 0}
              categoryName={categoryName}
              periodLabel={periodLabel}
              display={display}
              onClose={() => setSelectedId(null)}
            />
          ) : (
            <p className="mt-4 text-xs text-muted">Click a card to see what was charged to it.</p>
          )}
        </>
      )}
    </Panel>
  )
}

/** What was charged to one card in the period, newest first */
function CardCharges({ card, txs, total, categoryName, periodLabel, display, onClose }) {
  const rows = [...txs].sort((a, b) => b.occurred_on.localeCompare(a.occurred_on))
  const shown = rows.slice(0, 8)
  return (
    <section aria-label={`Charges on ${card.name}`} className="mt-5 border-t border-line pt-4">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-sm font-medium">
          {card.name}
          <span className="font-normal text-muted"> · {periodLabel}</span>
        </h3>
        <button type="button" onClick={onClose} className="text-xs text-muted hover:text-ink">
          Close
        </button>
      </div>
      {rows.length === 0 ? (
        <p className="mt-2 text-sm text-muted">Nothing charged to this card in {periodLabel}.</p>
      ) : (
        <>
          <ul className="mt-2 divide-y divide-line text-sm">
            {shown.map((t) => (
              <li key={t.id} className="flex items-center gap-3 py-2">
                <span className="w-14 shrink-0 text-xs text-muted tabular">{formatDay(t.occurred_on)}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{t.merchant ?? 'No name'}</span>
                  <span className="block text-xs text-muted">{categoryName(t.category_id)}</span>
                </span>
                <span className="shrink-0 font-medium tabular">{formatMoney(t.amount, t.currency)}</span>
              </li>
            ))}
          </ul>
          <div className="mt-2 flex items-baseline justify-between gap-3 border-t border-line pt-2 text-sm">
            <span className="text-muted">
              {rows.length} charge{rows.length === 1 ? '' : 's'}
              {rows.length > shown.length && `, newest ${shown.length} shown`}
            </span>
            <span className="font-medium tabular">{formatMoney(total, display)}</span>
          </div>
          <Link
            to={`/transactions?account=${card.id}`}
            className="mt-2 inline-flex items-center gap-1 text-sm text-muted hover:text-ink"
          >
            See all in Transactions <ArrowRight size={14} aria-hidden />
          </Link>
        </>
      )}
    </section>
  )
}

function UpcomingBills({ bills, loading, myId, today, display, toDisplay }) {
  const [who, setWho] = useState('all')
  const hasPartnerBills = bills.some((b) => b.paid_by !== myId)

  // Like Subscriptions & bills, leaves out items marked cancelled or "Still using? No"
  const upcoming = bills
    .filter((b) => b.active && b.still_using && b.next_due_on)
    .map((b) => ({ ...b, due: nextDue(b.next_due_on, b.frequency, today) }))
    .filter((b) => daysUntil(b.due, today) <= 30)
    .filter((b) => who === 'all' || (who === 'me') === (b.paid_by === myId))
    .sort((a, b) => a.due.localeCompare(b.due))

  // Only bills you pay count towards your total
  const yours = upcoming
    .filter((b) => b.paid_by === myId)
    .reduce((s, b) => s + (toDisplay(b.amount, b.currency, today) ?? 0), 0)

  return (
    <Panel title="Due in the next 30 days" action={{ to: '/subscriptions', label: 'Bills & subscriptions' }}>
      {hasPartnerBills && (
        <div className="mb-4 w-full sm:w-64">
          <Segmented
            label="Paid by"
            size="sm"
            value={who}
            onChange={setWho}
            options={[
              { value: 'all', label: 'All' },
              { value: 'me', label: 'Me' },
              { value: 'partner', label: 'Partner' },
            ]}
          />
        </div>
      )}

      {loading ? (
        <p className="text-sm text-muted">Loading…</p>
      ) : upcoming.length === 0 ? (
        <p className="text-sm text-muted">
          {bills.length === 0
            ? 'No bills or subscriptions yet. You’ll be able to add them on the Bills & subscriptions page (step 5), or let the CSV import spot them.'
            : 'Nothing due in the next 30 days.'}
        </p>
      ) : (
        <>
          <ul className="divide-y divide-line">
            {upcoming.slice(0, 7).map((b) => {
              const days = daysUntil(b.due, today)
              const partner = b.paid_by !== myId
              return (
                <li key={b.id}>
                  {/* Opens this bill on Subscriptions & bills (your partner's: just the page) */}
                  <Link
                    to={b.user_id === myId ? `/subscriptions?edit=${b.id}` : '/subscriptions'}
                    className="-mx-2 flex items-center justify-between gap-4 rounded-lg px-2 py-2.5 text-sm hover:bg-sunken"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium">{b.name}</p>
                      <p className="text-xs text-muted">
                        {formatDay(b.due)} · {days === 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`}
                        {b.is_shared && ' · Shared'}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      {partner ? (
                        <>
                          <p className="text-muted">Paid by partner</p>
                          <p className="text-xs text-faint tabular">{formatMoney(0, display)} to you</p>
                        </>
                      ) : (
                        <p className="tabular">{formatMoney(b.amount, b.currency)}</p>
                      )}
                    </div>
                  </Link>
                </li>
              )
            })}
          </ul>
          {who !== 'partner' && (
            <p className="mt-3 flex justify-between border-t border-line pt-3 text-sm">
              <span className="text-muted">You pay</span>
              <span className="font-medium tabular">{formatMoney(yours, display)}</span>
            </p>
          )}
        </>
      )}
    </Panel>
  )
}

function RecentTransactions({ txs, categoryName, accounts, wholeYear }) {
  return (
    <Panel title="Recent transactions" action={{ to: '/transactions', label: 'See all' }}>
      {txs.length === 0 ? (
        <p className="text-sm text-muted">
          Nothing this month yet.{' '}
          <Link to="/transactions/import" className="text-ink underline underline-offset-4">
            Import a CSV
          </Link>{' '}
          or add one by hand.
        </p>
      ) : (
        <ul className="divide-y divide-line">
          {txs.map((t) => (
            <li key={t.id}>
              {/* Opens this transaction's edit form on the Transactions page */}
              <Link
                to={`/transactions?edit=${t.id}${wholeYear ? '&period=year' : ''}`}
                className="-mx-2 flex items-center justify-between gap-4 rounded-lg px-2 py-2.5 text-sm hover:bg-sunken"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium">{t.merchant || t.note || categoryName(t.category_id)}</p>
                  <p className="truncate text-xs text-muted">
                    {formatDay(t.occurred_on)} ·{' '}
                    {t.type === 'transfer' && !t.category_id ? 'Transfer' : categoryName(t.category_id)}
                    {t.refund && ' · Refund'}
                    {(t.account_id ?? t.transfer_account_id) &&
                      ` · ${accounts.find((a) => a.id === (t.account_id ?? t.transfer_account_id))?.name ?? ''}`}
                  </p>
                </div>
                <p
                  className={clsx(
                    'shrink-0 tabular',
                    (t.type === 'income' || t.refund) && 'text-positive',
                    t.type === 'transfer' && 'text-muted',
                  )}
                >
                  {formatMoney(signedAmount(t), t.currency, { signed: t.type !== 'transfer' })}
                </p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  )
}

function GoalsPanel({ goals, loading }) {
  return (
    <Panel title="Goals" action={{ to: '/goals', label: 'All goals' }}>
      {loading ? (
        <p className="text-sm text-muted">Loading…</p>
      ) : goals.length === 0 ? (
        <p className="text-sm text-muted">
          No goals yet.{' '}
          <Link to="/goals" className="text-ink underline underline-offset-4">
            Add what you’re saving for
          </Link>
          .
        </p>
      ) : (
        <ul className="space-y-4">
          {goals.slice(0, 4).map((g) => {
            const pct = g.target_amount > 0 ? Math.min((g.saved_amount / g.target_amount) * 100, 100) : 0
            return (
              <li key={g.id}>
                {/* The whole goal opens the Goals page, where you add money or change it */}
                <Link
                  to="/goals"
                  aria-label={`${g.name}: ${Math.round(pct)}% saved. Open Goals`}
                  className="-m-2 block rounded-lg p-2 hover:bg-sunken"
                >
                  <div className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="truncate font-medium">{g.name}</span>
                    <span className="shrink-0 text-muted tabular">{Math.round(pct)}%</span>
                  </div>
                  <div
                    className="mt-1.5 h-2 rounded-full bg-sunken"
                    role="progressbar"
                    aria-label={`${g.name} progress`}
                    aria-valuenow={Math.round(pct)}
                    aria-valuemin={0}
                    aria-valuemax={100}
                  >
                    <div className="h-full rounded-full bg-accent" style={{ width: `${pct}%` }} />
                  </div>
                  <p className="mt-1 text-xs text-muted tabular">
                    {formatMoney(g.saved_amount, g.currency)} of {formatMoney(g.target_amount, g.currency)}
                    {g.target_date && ` by ${formatDay(g.target_date)}`}
                  </p>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </Panel>
  )
}
