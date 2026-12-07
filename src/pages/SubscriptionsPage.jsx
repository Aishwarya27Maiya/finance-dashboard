import { clsx } from 'clsx'
import { Pencil, Plus, Search, TrendingUp } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Dialog } from '@/components/Dialog'
import { Button, Segmented } from '@/components/form'
import { colorSlots, nextDue } from '@/features/dashboard/calc'
import { StatStrip } from '@/features/dashboard/StatStrip'
import { merchantKey } from '@/features/import/parse'
import { findSubscriptions } from '@/features/import/subscriptions'
import { useConverter } from '@/features/rates/api'
import { BillForm } from '@/features/subscriptions/BillForm'
import { CostHistoryChart } from '@/features/subscriptions/CostHistoryChart'
import { RenewalTimeline } from '@/features/subscriptions/RenewalTimeline'
import { SubscriptionTreemap } from '@/features/subscriptions/SubscriptionTreemap'
import { SuggestionList } from '@/features/subscriptions/SuggestionList'
import { updateBill, useBills, useHousehold } from '@/features/subscriptions/api'
import {
  chargesFor,
  defaultGroups,
  frequencyLabels,
  monthlyCost,
  monthlyHistory,
  priceRise,
  renewalDays,
} from '@/features/subscriptions/calc'
import { fetchAllTransactions, useTransactions } from '@/features/transactions/api'
import { useAuth } from '@/lib/auth'
import { addDays, formatDay, todayISO } from '@/lib/dates'
import { formatMoney } from '@/lib/money'

/*
  Subscriptions & bills: everything you pay on repeat.

  Totals only ever count what YOU pay. Shared items your partner pays show
  "Paid by partner" and count as $0 to you. Your partner's private items never
  reach this page at all: the database's privacy rules don't send them.
*/
export function SubscriptionsPage() {
  const { user } = useAuth()
  const myId = user?.id ?? ''
  const today = todayISO()
  const yearAgo = addDays(today, -380)

  const bills = useBills()
  const household = useHousehold(user?.id)
  const transactions = useTransactions(yearAgo, today)
  const { display, toDisplay } = useConverter(yearAgo, today)

  const [who, setWho] = useState('all')
  const [showCancelled, setShowCancelled] = useState(false)
  const [editing, setEditing] = useState(null)

  const partnerName = household.data?.partner?.name ?? 'Partner'
  const all = useMemo(() => bills.data ?? [], [bills.data])
  const txs = useMemo(() => transactions.data ?? [], [transactions.data])
  const iPay = (b) => b.paid_by === myId
  const active = all.filter((b) => b.active)
  const mineActive = active.filter(iPay)

  // In the currency picked in the top bar, at today's rate
  const inDisplay = (b, amount = b.amount) => toDisplay(amount, b.currency, today) ?? 0
  const perMonth = mineActive.reduce((s, b) => s + inDisplay(b, monthlyCost(b.amount, b.frequency)), 0)

  const withDue = active
    .filter((b) => b.next_due_on)
    .map((b) => ({ bill: b, due: nextDue(b.next_due_on, b.frequency, today) }))
  const nextWeek = withDue.filter((x) => iPay(x.bill) && x.due <= addDays(today, 6))

  const matchesWho = (b) => who === 'all' || (who === 'me') === iPay(b)

  // Charges found in your transactions for each of your own bills
  const charges = useMemo(() => {
    const map = new Map()
    for (const b of all) if (b.user_id === myId) map.set(b.id, chargesFor(b, txs))
    return map
  }, [all, txs, myId])

  const rises = all
    .filter((b) => b.active && b.user_id === myId)
    .map((b) => ({ bill: b, rise: priceRise(charges.get(b.id) ?? [], today) }))
    .filter((x) => x.rise != null)

  const history = useMemo(
    () =>
      monthlyHistory(
        all.filter(iPay).flatMap((b) => charges.get(b.id) ?? []),
        today,
        toDisplay,
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [all, charges, today, toDisplay, myId],
  )

  // Each item you pay, at its monthly cost, for the treemap
  const treemapItems = mineActive.map((b) => ({
    id: b.id,
    name: b.name,
    group: b.group_name,
    amount: inDisplay(b, monthlyCost(b.amount, b.frequency)),
  }))
  // Each group keeps its colour: the 8 default groups get one each, your own groups follow
  const allGroups = [...new Set([...defaultGroups, ...all.map((b) => b.group_name)])]
  const groupSlots = colorSlots([...new Set(treemapItems.map((i) => i.group))], allGroups, 8)

  const timeline = renewalDays(
    withDue
      .filter((x) => matchesWho(x.bill))
      .map((x) => ({
        id: x.bill.id,
        name: iPay(x.bill) ? x.bill.name : `${x.bill.name} (paid by ${partnerName})`,
        due: x.due,
        amount: iPay(x.bill) ? inDisplay(x.bill) : 0,
      })),
    today,
  )

  const notUsing = mineActive.filter((b) => !b.still_using)
  const notUsingCost = notUsing.reduce((s, b) => s + inDisplay(b, monthlyCost(b.amount, b.frequency)), 0)
  const hasPartnerItems = all.some((b) => !iPay(b))
  const cancelled = all.filter((b) => !b.active)
  const rows = (showCancelled ? all : active)
    .filter(matchesWho)
    .map((b) => ({ bill: b, due: b.next_due_on ? nextDue(b.next_due_on, b.frequency, today) : null }))
    .sort((a, b) => Number(b.bill.active) - Number(a.bill.active) || (a.due ?? '9').localeCompare(b.due ?? '9'))

  if (bills.error) return <p className="text-sm text-negative">Couldn’t load your bills: {bills.error.message}</p>

  return (
    <div className="max-w-6xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="max-w-prose text-muted">
          Everything you pay for on repeat. Totals count only what you pay; shared items your partner pays are $0 to
          you.
        </p>
        <div className="flex flex-wrap items-center gap-3">
          {(hasPartnerItems || household.data?.partner) && (
            <div className="w-64">
              <Segmented
                label="Paid by"
                size="sm"
                value={who}
                onChange={setWho}
                options={[
                  { value: 'all', label: 'All' },
                  { value: 'me', label: 'Me' },
                  { value: 'partner', label: partnerName },
                ]}
              />
            </div>
          )}
          <Button onClick={() => setEditing('new')}>
            <Plus size={16} aria-hidden /> Add
          </Button>
        </div>
      </div>

      {rises.length > 0 && (
        <section aria-label="Price rises" className="rounded-2xl border border-warning/40 bg-surface p-5">
          <ul className="space-y-2">
            {rises.map(({ bill, rise }) => (
              <li key={bill.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                <TrendingUp size={16} className="shrink-0 text-warning" aria-hidden />
                <span>
                  <span className="font-medium">Price rise:</span> {bill.name} went from{' '}
                  {formatMoney(rise.from, bill.currency)} to {formatMoney(rise.to, bill.currency)} on{' '}
                  {formatDay(rise.since)}{' '}
                  <span className="text-muted">
                    (+{formatMoney((rise.to - rise.from) * yearlyTimes(bill), bill.currency)} a year)
                  </span>
                </span>
                {Math.abs(bill.amount - rise.to) >= 0.005 && (
                  <button
                    type="button"
                    onClick={() => void updateBill(bill.id, { amount: rise.to })}
                    className="rounded-md px-2 py-1 text-sm underline underline-offset-4 hover:bg-sunken"
                  >
                    Update price to {formatMoney(rise.to, bill.currency)}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      <StatStrip
        currency={display}
        comparedWith=""
        stats={[
          { label: 'Per month', value: perMonth, kind: 'money', note: 'What you pay, yearly plans spread out' },
          { label: 'Per year', value: perMonth * 12, kind: 'money', note: 'The same, over 12 months' },
          {
            label: 'Active',
            value: mineActive.length,
            kind: 'count',
            note: hasPartnerItems
              ? `Plus ${active.length - mineActive.length} paid by ${partnerName}`
              : 'Bills and subscriptions you pay',
          },
          {
            label: 'Renewing in 7 days',
            value: nextWeek.reduce((s, x) => s + inDisplay(x.bill), 0),
            kind: 'money',
            note:
              nextWeek.length === 0
                ? 'Nothing this week'
                : `${nextWeek.length} charge${nextWeek.length === 1 ? '' : 's'}: ${nextWeek.map((x) => x.bill.name).join(', ')}`,
          },
        ]}
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <SubscriptionTreemap items={treemapItems} slotOf={groupSlots} currency={display} />
        <RenewalTimeline days={timeline} currency={display} />
      </div>

      <CostHistoryChart months={history} currency={display} />

      <section aria-labelledby="list-heading" className="rounded-2xl border border-line bg-surface">
        <div className="flex flex-wrap items-center justify-between gap-3 p-6 pb-4">
          <div>
            <h2 id="list-heading" className="font-display text-lg font-semibold tracking-tight">
              Everything on repeat
            </h2>
            {notUsing.length > 0 && (
              <p className="mt-1 text-sm text-muted">
                You marked {notUsing.length} as not using:{' '}
                <span className="font-medium text-ink">{formatMoney(notUsingCost, display)} a month</span> you could
                save by cancelling.
              </p>
            )}
          </div>
          {cancelled.length > 0 && (
            <label className="flex items-center gap-2 text-sm text-muted">
              <input
                type="checkbox"
                checked={showCancelled}
                onChange={(e) => setShowCancelled(e.target.checked)}
                className="size-4 accent-[var(--accent)]"
              />
              Show cancelled ({cancelled.length})
            </label>
          )}
        </div>

        {bills.isPending ? (
          <p className="px-6 pb-6 text-sm text-muted">Loading…</p>
        ) : rows.length === 0 ? (
          <p className="px-6 pb-6 text-sm text-muted">
            {all.length === 0
              ? 'Nothing yet. Add one with the Add button, or look for them in your transactions below.'
              : 'Nothing matches this filter.'}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead className="border-y border-line bg-sunken/50 text-left text-xs text-muted">
                <tr>
                  <th scope="col" className="px-6 py-2.5 font-medium">
                    Name
                  </th>
                  <th scope="col" className="px-3 py-2.5 text-right font-medium">
                    Price
                  </th>
                  <th scope="col" className="px-3 py-2.5 font-medium">
                    How often
                  </th>
                  <th scope="col" className="px-3 py-2.5 font-medium">
                    Next charge
                  </th>
                  <th scope="col" className="px-3 py-2.5 font-medium">
                    Who pays
                  </th>
                  <th scope="col" className="px-3 py-2.5 font-medium">
                    Still using?
                  </th>
                  <th scope="col" className="px-6 py-2.5">
                    <span className="sr-only">Edit</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map(({ bill, due }) => (
                  <BillRow
                    key={bill.id}
                    bill={bill}
                    due={due}
                    today={today}
                    mine={bill.user_id === myId}
                    iPay={iPay(bill)}
                    partnerName={partnerName}
                    display={display}
                    toDisplay={(a, c) => toDisplay(a, c, today)}
                    rise={rises.find((r) => r.bill.id === bill.id)?.rise ?? null}
                    onEdit={() => setEditing(bill)}
                  />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <FindInTransactions trackedNames={all.map((b) => b.name)} />

      <Dialog
        open={editing != null}
        onClose={() => setEditing(null)}
        title={editing === 'new' ? 'Add a bill or subscription' : `Edit ${editing?.name ?? ''}`}
      >
        {editing != null && (
          <BillForm
            key={editing === 'new' ? 'new' : editing.id}
            bill={editing === 'new' ? undefined : editing}
            myId={myId}
            household={household.data ?? null}
            groups={allGroups}
            onDone={() => setEditing(null)}
          />
        )}
      </Dialog>
    </div>
  )
}

/** How many times a year it's charged */
function yearlyTimes(b) {
  return b.frequency === 'weekly' ? 52 : b.frequency === 'monthly' ? 12 : b.frequency === 'quarterly' ? 4 : 1
}

function BillRow({ bill, due, today, mine, iPay, partnerName, display, toDisplay, rise, onEdit }) {
  const days = due ? Math.round((Date.parse(due) - Date.parse(today)) / 86_400_000) : null
  const perMonth = monthlyCost(bill.amount, bill.frequency)
  const converted = bill.currency !== display ? toDisplay(bill.amount, bill.currency) : null

  return (
    <tr className={clsx(!bill.active && 'text-muted')}>
      <td className="px-6 py-3">
        <p className="font-medium">
          {bill.name}
          {!bill.active && <span className="ml-2 text-xs font-normal">Cancelled</span>}
        </p>
        <p className="text-xs text-muted">
          {bill.group_name}
          {bill.kind === 'bill' ? ' · Bill' : ''}
          {bill.is_shared && ' · Shared'}
          {!mine && ` · Added by ${partnerName}`}
        </p>
      </td>
      <td className="px-3 py-3 text-right tabular">
        <p>
          {formatMoney(bill.amount, bill.currency)}
          {rise && (
            <span className="ml-1.5 text-xs text-warning" title={`Was ${formatMoney(rise.from, bill.currency)}`}>
              ▲
            </span>
          )}
        </p>
        {(bill.frequency !== 'monthly' || converted != null) && (
          <p className="text-xs text-muted">
            {bill.frequency !== 'monthly' && `≈ ${formatMoney(perMonth, bill.currency)}/mo`}
            {bill.frequency !== 'monthly' && converted != null && ' · '}
            {converted != null && `≈ ${formatMoney(converted, display)}`}
          </p>
        )}
      </td>
      <td className="px-3 py-3">{frequencyLabels[bill.frequency]}</td>
      <td className="px-3 py-3">
        {due && bill.active ? (
          <>
            <p>{formatDay(due)}</p>
            <p className={clsx('text-xs', days != null && days <= 3 ? 'text-warning' : 'text-muted')}>
              {days === 0 ? 'Today' : days === 1 ? 'Tomorrow' : `In ${days} days`}
            </p>
          </>
        ) : (
          <span className="text-muted">—</span>
        )}
      </td>
      <td className="px-3 py-3">
        {iPay ? (
          'You'
        ) : (
          <>
            <p>Paid by {partnerName}</p>
            <p className="text-xs text-muted tabular">{formatMoney(0, display)} to you</p>
          </>
        )}
      </td>
      <td className="px-3 py-3">
        {mine && bill.active ? (
          <div className="w-28">
            <Segmented
              label={`Still using ${bill.name}?`}
              size="sm"
              value={bill.still_using ? 'yes' : 'no'}
              onChange={(v) => void updateBill(bill.id, { still_using: v === 'yes' })}
              options={[
                { value: 'yes', label: 'Yes' },
                { value: 'no', label: 'No' },
              ]}
            />
          </div>
        ) : (
          <span className="text-muted">—</span>
        )}
      </td>
      <td className="px-6 py-3 text-right">
        {mine && (
          <button
            type="button"
            onClick={onEdit}
            aria-label={`Edit ${bill.name}`}
            className="rounded-md p-1.5 text-muted hover:bg-sunken hover:text-ink"
          >
            <Pencil size={14} aria-hidden />
          </button>
        )}
      </td>
    </tr>
  )
}

/** Looks through all your transactions for repeating charges you don't track yet */
function FindInTransactions({ trackedNames }) {
  const [state, setState] = useState('idle')
  const [error, setError] = useState(null)

  async function look() {
    setState('busy')
    setError(null)
    try {
      const tracked = trackedNames.map((n) => merchantKey(n).split(' ')[0])
      const found = findSubscriptions(await fetchAllTransactions(), todayISO()).filter(
        (s) => !tracked.some((t) => t && merchantKey(s.name).split(' ').includes(t)),
      )
      setState(found)
    } catch (e) {
      setError(e.message)
      setState('idle')
    }
  }

  if (Array.isArray(state) && state.length > 0)
    return (
      <SuggestionList
        suggestions={state}
        title="Found in your transactions"
        description="These charge you on repeat but aren’t tracked yet. Add the ones that are subscriptions or bills."
      />
    )

  return (
    <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-dashed border-line p-6">
      <div>
        <h2 className="font-display text-lg font-semibold tracking-tight">Missing something?</h2>
        <p className="mt-1 text-sm text-muted">
          {Array.isArray(state)
            ? 'Nothing new found. Everything that repeats in your transactions is already tracked.'
            : (error ?? 'Look through your transactions (typed or imported from CSV) for charges that repeat.')}
        </p>
      </div>
      <Button variant="secondary" busy={state === 'busy'} onClick={() => void look()}>
        <Search size={16} aria-hidden /> {state === 'busy' ? 'Looking…' : 'Look for subscriptions'}
      </Button>
    </section>
  )
}
