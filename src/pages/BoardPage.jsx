import { clsx } from 'clsx'
import { Check, GripVertical } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { copyBudgets, markBillPaid, saveBudget, undoMarkPaid, useBudgets, useInvestments } from '@/features/board/api'
import { billStatuses, boardTotals, categorySpending, incomeSources, occurrencesIn } from '@/features/board/calc'
import { useCategories } from '@/features/categories/api'
import { useConverter } from '@/features/rates/api'
import { useBills, useHousehold } from '@/features/subscriptions/api'
import { chargesFor } from '@/features/subscriptions/calc'
import { useTransactions } from '@/features/transactions/api'
import { useAuth } from '@/lib/auth'
import { formatDay, monthRange, todayISO } from '@/lib/dates'
import { formatMoney } from '@/lib/money'
import { formatMonth, shiftMonth } from '@/lib/month'
import { usePreferences } from '@/lib/preferences'

/*
  The Budget board follows one month's money from left to right:

    Income  →  Committed  →  Spent  →  Left
    what came in   bills still to pay   what went out   what's left to spend

  Drag a bill from Committed onto Spent (or press "Mark paid") to record that
  you paid it. Bills also move to Spent by themselves when the charge shows up
  in your transactions, typed or imported.
*/

export function BoardPage() {
  const { month, currentMonth } = usePreferences()
  const { user } = useAuth()
  const myId = user?.id ?? ''
  const { from, to } = monthRange(month)
  const today = todayISO()

  const transactions = useTransactions(from, to)
  const bills = useBills()
  const categories = useCategories()
  const budgets = useBudgets(month)
  const lastBudgets = useBudgets(shiftMonth(month, -1))
  const investments = useInvestments(month)
  const household = useHousehold(user?.id)
  const { display, toDisplay } = useConverter(from, to)

  const [dragging, setDragging] = useState(false)
  const [over, setOver] = useState(false)
  const [lastMarked, setLastMarked] = useState(null)
  const [error, setError] = useState(null)

  const txs = useMemo(() => transactions.data ?? [], [transactions.data])
  const partnerName = household.data?.partner?.name ?? 'Partner'
  const categoryName = (id) => categories.data?.find((c) => c.id === id)?.name ?? 'Uncategorised'
  // Rates on the 15th are used for budgets and bills that aren't tied to one day
  const midMonth = `${month}-15` > today ? today : `${month}-15`

  // ---- Income
  const income = incomeSources(txs, toDisplay)
  const incomeTotal = income.reduce((s, i) => s + i.amount, 0)

  // ---- Committed: every due date this month for each active bill
  const committed = []
  const partnerCommitted = []
  for (const bill of (bills.data ?? []).filter((b) => b.active && b.next_due_on)) {
    const dues = occurrencesIn(bill.next_due_on, bill.frequency, from, to)
    if (bill.paid_by !== myId) {
      for (const due of dues) partnerCommitted.push({ bill, due })
      continue
    }
    const statuses = billStatuses(dues, chargesFor(bill, txs), today)
    for (const s of statuses)
      committed.push({
        key: `${bill.id}-${s.due}`,
        bill,
        ...s,
        amount: toDisplay(bill.amount, bill.currency, s.due) ?? 0,
      })
  }
  committed.sort((a, b) => a.due.localeCompare(b.due))
  const unpaid = committed.filter((c) => c.status !== 'paid')
  const paid = committed.filter((c) => c.status === 'paid')
  const unpaidTotal = unpaid.reduce((s, c) => s + c.amount, 0)

  // ---- Spent, next to each category's budget (in the display currency)
  const budgetMap = new Map(
    (budgets.data ?? []).map((b) => [b.category_id, toDisplay(b.amount, b.currency, midMonth) ?? 0]),
  )
  const spending = categorySpending(txs, budgetMap, toDisplay)
  const spentTotal = spending.reduce((s, c) => s + c.spent, 0)
  const budgetLeft = spending.reduce((s, c) => s + Math.max(c.left ?? 0, 0), 0)
  const unbudgeted = (categories.data ?? []).filter(
    (c) => c.kind === 'expense' && !spending.some((s) => s.categoryId === c.id),
  )

  // ---- Left
  const totals = boardTotals(incomeTotal, unpaidTotal, spentTotal)
  const invested = (investments.data ?? []).map((i) => ({
    ...i,
    value: toDisplay(i.amount, i.currency, midMonth) ?? 0,
  }))

  async function markPaid(item) {
    setError(null)
    try {
      const paidOn = item.due <= today ? item.due : today
      const kindCategory = item.bill.kind === 'subscription' ? 'Subscriptions' : 'Bills & Utilities'
      const categoryId = categories.data?.find((c) => c.name === kindCategory && c.kind === 'expense')?.id ?? null
      const id = await markBillPaid(item.bill, paidOn, categoryId)
      setLastMarked({ id, name: item.bill.name })
    } catch (e) {
      setError(e.message)
    }
  }

  function onDrop(e) {
    e.preventDefault()
    setOver(false)
    setDragging(false)
    const item = unpaid.find((c) => c.key === e.dataTransfer.getData('text/plain'))
    if (item) void markPaid(item)
  }

  const loading = transactions.isPending || bills.isPending
  const loadError = transactions.error ?? bills.error ?? budgets.error

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <p className="max-w-prose text-muted">
          {formatMonth(month)}, left to right: what came in, the bills still to pay, what you spent, and what’s left.
          Drag a bill onto Spent once you’ve paid it.
        </p>
        {month !== currentMonth && <p className="text-sm text-muted">Looking back at a past month.</p>}
      </div>

      {loadError && <p className="text-sm text-negative">Couldn’t load the board: {loadError.message}</p>}
      {error && <p className="text-sm text-negative">{error}</p>}
      {lastMarked && (
        <p
          className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-surface px-4 py-2.5 text-sm"
          role="status"
        >
          <Check size={16} className="text-positive" aria-hidden />
          Marked {lastMarked.name} as paid. It’s now in Transactions.
          <button
            type="button"
            className="underline underline-offset-4 hover:text-ink"
            onClick={() => {
              void undoMarkPaid(lastMarked.id).catch((e) => setError(e.message))
              setLastMarked(null)
            }}
          >
            Undo
          </button>
        </p>
      )}

      {loading ? (
        <p className="text-sm text-muted">Loading…</p>
      ) : (
        <div className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-4">
          {/* ---------------- Income ---------------- */}
          <Column title="Income" total={incomeTotal} currency={display} hint="What came in this month">
            {income.length === 0 ? (
              <Empty>
                No income recorded for {formatMonth(month)}.{' '}
                <Link to="/transactions?new=1" className="underline underline-offset-4">
                  Add it
                </Link>
              </Empty>
            ) : (
              income.map((s) => (
                <Card key={s.name}>
                  <div className="flex items-baseline justify-between gap-3">
                    <p className="truncate font-medium">{s.name}</p>
                    <p className="shrink-0 tabular">{formatMoney(s.amount, display)}</p>
                  </div>
                  {s.count > 1 && <p className="text-xs text-muted">{s.count} payments</p>}
                </Card>
              ))
            )}
          </Column>

          {/* ---------------- Committed ---------------- */}
          <Column
            title="Committed"
            total={unpaidTotal}
            currency={display}
            hint={
              unpaid.length
                ? `${unpaid.length} bill${unpaid.length === 1 ? '' : 's'} still to pay`
                : 'Bills still to pay'
            }
          >
            {unpaid.length === 0 && (
              <Empty>
                {committed.length ? (
                  'Every bill this month is paid.'
                ) : (
                  <>
                    No bills due this month.{' '}
                    <Link to="/subscriptions" className="underline underline-offset-4">
                      Add bills
                    </Link>
                  </>
                )}
              </Empty>
            )}
            {unpaid.map((c) => (
              <Card
                key={c.key}
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData('text/plain', c.key)
                  e.dataTransfer.effectAllowed = 'move'
                  setDragging(true)
                }}
                onDragEnd={() => {
                  setDragging(false)
                  setOver(false)
                }}
                className="cursor-grab active:cursor-grabbing"
              >
                <div className="flex items-start gap-2">
                  <GripVertical size={14} className="mt-1 shrink-0 text-faint" aria-hidden />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-3">
                      <p className="truncate font-medium">{c.bill.name}</p>
                      <p className="shrink-0 tabular">{formatMoney(c.amount, display)}</p>
                    </div>
                    <p className={clsx('text-xs', c.status === 'overdue' ? 'text-negative' : 'text-muted')}>
                      {c.status === 'overdue' ? `Was due ${formatDay(c.due)}` : `Due ${formatDay(c.due)}`}
                      {c.bill.currency !== display && ` · ${formatMoney(c.bill.amount, c.bill.currency)}`}
                      {c.bill.is_shared && ' · Shared, you pay'}
                    </p>
                    <button
                      type="button"
                      onClick={() => void markPaid(c)}
                      className="mt-1.5 text-xs text-muted underline underline-offset-4 hover:text-ink"
                    >
                      Mark paid
                    </button>
                  </div>
                </div>
              </Card>
            ))}
            {partnerCommitted.length > 0 && (
              <div className="space-y-1.5 pt-1">
                <p className="text-xs text-muted">Paid by {partnerName}, $0 to you</p>
                {partnerCommitted.map(({ bill, due }) => (
                  <div
                    key={`${bill.id}-${due}`}
                    className="flex items-baseline justify-between gap-3 rounded-lg border border-dashed border-line px-3 py-2 text-sm text-muted"
                  >
                    <span className="truncate">{bill.name}</span>
                    <span className="shrink-0 text-xs">{formatDay(due)}</span>
                  </div>
                ))}
              </div>
            )}
          </Column>

          {/* ---------------- Spent ---------------- */}
          <Column
            title="Spent"
            total={spentTotal}
            currency={display}
            hint="What went out, by category"
            dropTarget={{
              active: dragging,
              over,
              onDragOver: (e) => {
                e.preventDefault()
                e.dataTransfer.dropEffect = 'move'
                setOver(true)
              },
              onDragLeave: () => setOver(false),
              onDrop,
            }}
          >
            {(budgets.data?.length ?? 0) === 0 && (lastBudgets.data?.length ?? 0) > 0 && (
              <CopyBudgets from={lastBudgets.data} month={month} />
            )}
            {spending.length === 0 && <Empty>Nothing spent in {formatMonth(month)} yet.</Empty>}
            {spending.map((c) => (
              <CategoryCard
                key={c.categoryId ?? 'none'}
                name={categoryName(c.categoryId)}
                categoryId={c.categoryId}
                spent={c.spent}
                budget={c.budget}
                month={month}
                currency={display}
              />
            ))}
            {paid.length > 0 && (
              <Card>
                <p className="mb-1 text-xs text-muted">Bills paid this month (included above)</p>
                <ul className="space-y-0.5 text-sm">
                  {paid.map((c) => (
                    <li key={c.key} className="flex items-baseline justify-between gap-3">
                      <span className="flex min-w-0 items-center gap-1.5">
                        <Check size={12} className="shrink-0 text-positive" aria-hidden />
                        <span className="truncate">{c.bill.name}</span>
                      </span>
                      <span className="shrink-0 text-xs text-muted">{formatDay(c.paidOn)}</span>
                    </li>
                  ))}
                </ul>
              </Card>
            )}
            {unbudgeted.length > 0 && <AddBudget categories={unbudgeted} month={month} currency={display} />}
          </Column>

          {/* ---------------- Left ---------------- */}
          <Column title="Left" total={totals.left} currency={display} hint="Still yours to spend or save" emphasis>
            <Card>
              <p className="text-sm text-muted">Left to spend</p>
              <p
                className={clsx(
                  'font-display text-2xl font-semibold tracking-tight tabular',
                  totals.left < 0 && 'text-negative',
                )}
              >
                {formatMoney(totals.left, display)}
              </p>
              <dl className="mt-2 space-y-0.5 text-xs text-muted">
                <Line label="Income" value={formatMoney(totals.income, display)} />
                <Line label="− Spent" value={formatMoney(totals.spent, display)} />
                <Line label="− Bills still to pay" value={formatMoney(totals.committed, display)} />
              </dl>
              {totals.left < 0 && (
                <p className="mt-2 text-xs text-negative">
                  You’re {formatMoney(-totals.left, display)} over this month.
                </p>
              )}
            </Card>
            {budgetMap.size > 0 && (
              <Card>
                <p className="text-sm text-muted">Left in your budgets</p>
                <p className="font-display text-lg font-semibold tabular">{formatMoney(budgetLeft, display)}</p>
                <p className="text-xs text-muted">
                  {spending.filter((c) => (c.left ?? 0) < 0).length > 0
                    ? `${spending.filter((c) => (c.left ?? 0) < 0).length} over budget`
                    : 'Every budget is on track'}
                </p>
              </Card>
            )}
            {invested.length > 0 && (
              <Card>
                <p className="text-sm text-muted">Invested this month</p>
                <p className="font-display text-lg font-semibold tabular">
                  {formatMoney(
                    invested.reduce((s, i) => s + i.value, 0),
                    display,
                  )}
                </p>
                <ul className="mt-1 space-y-0.5 text-xs text-muted">
                  {invested.map((i) => (
                    <li key={i.id} className="flex justify-between gap-3">
                      <span>{i.destination}</span>
                      <span className="tabular">{formatMoney(i.amount, i.currency)}</span>
                    </li>
                  ))}
                </ul>
              </Card>
            )}
          </Column>
        </div>
      )}
    </div>
  )
}

function Line({ label, value }) {
  return (
    <div className="flex justify-between gap-3">
      <dt>{label}</dt>
      <dd className="tabular">{value}</dd>
    </div>
  )
}

function Column({ title, total, currency, hint, emphasis = false, dropTarget, children }) {
  return (
    <section
      aria-label={title}
      onDragOver={dropTarget?.onDragOver}
      onDragLeave={dropTarget?.onDragLeave}
      onDrop={dropTarget?.onDrop}
      className={clsx(
        'rounded-2xl border bg-sunken/60 p-3 transition-colors motion-reduce:transition-none',
        dropTarget?.over ? 'border-ink bg-sunken' : dropTarget?.active ? 'border-dashed border-ink/50' : 'border-line',
      )}
    >
      <header className="px-1 pb-3">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="font-display text-base font-semibold tracking-tight">{title}</h2>
          <p
            className={clsx(
              'font-display font-semibold tabular',
              emphasis ? 'text-lg' : 'text-base',
              total < 0 && 'text-negative',
            )}
          >
            {formatMoney(total, currency)}
          </p>
        </div>
        <p className="text-xs text-muted">{dropTarget?.active ? 'Drop here to mark it paid' : hint}</p>
      </header>
      <div className="space-y-2">{children}</div>
    </section>
  )
}

function Card({ children, className, ...rest }) {
  return (
    <div {...rest} className={clsx('rounded-xl border border-line bg-surface p-3 text-sm', className)}>
      {children}
    </div>
  )
}

function Empty({ children }) {
  return <p className="rounded-xl border border-dashed border-line p-3 text-sm text-muted">{children}</p>
}

/** One category: what's spent, and a bar against its budget. The budget can be set right here. */
function CategoryCard({ name, categoryId, spent, budget, month, currency }) {
  const [editing, setEditing] = useState(false)
  const over = budget != null && spent > budget
  const pct = budget ? Math.min((spent / budget) * 100, 100) : 0

  return (
    <Card>
      <div className="flex items-baseline justify-between gap-3">
        <p className="truncate font-medium">{name}</p>
        <p className="shrink-0 tabular">{formatMoney(spent, currency)}</p>
      </div>
      {budget != null && !editing && (
        <>
          <div
            className="mt-2 h-1.5 rounded-full bg-sunken"
            role="progressbar"
            aria-label={`${name}: ${formatMoney(spent, currency)} of ${formatMoney(budget, currency)} budget`}
            aria-valuenow={Math.round((spent / (budget || 1)) * 100)}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div
              className={clsx('h-full rounded-full', over ? 'bg-negative' : 'bg-[var(--cat-1)]')}
              style={{ width: `${pct}%` }}
            />
          </div>
          <p className={clsx('mt-1 text-xs', over ? 'text-negative' : 'text-muted')}>
            {over
              ? `${formatMoney(spent - budget, currency)} over a ${formatMoney(budget, currency)} budget`
              : `${formatMoney(budget - spent, currency)} left of ${formatMoney(budget, currency)}`}
          </p>
        </>
      )}
      {categoryId &&
        (editing ? (
          <BudgetForm
            categoryId={categoryId}
            month={month}
            currency={currency}
            current={budget}
            onDone={() => setEditing(false)}
          />
        ) : (
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="mt-1 text-xs text-muted underline underline-offset-4 hover:text-ink"
          >
            {budget == null ? 'Set budget' : 'Change budget'}
          </button>
        ))}
    </Card>
  )
}

function BudgetForm({ categoryId, month, currency, current, onDone }) {
  const [value, setValue] = useState(current != null ? String(Math.round(current * 100) / 100) : '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  async function onSubmit(e) {
    e.preventDefault()
    const text = value.replace(/[,\s$₹]/g, '')
    const amount = text === '' ? null : Number(text)
    if (amount != null && (!Number.isFinite(amount) || amount < 0)) return setError('Enter an amount, like 400.')
    setBusy(true)
    try {
      await saveBudget(categoryId, month, amount, currency)
      onDone()
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  return (
    <form onSubmit={onSubmit} className="mt-2 space-y-1.5">
      <div className="flex gap-2">
        <label className="sr-only" htmlFor={`budget-${categoryId}`}>
          Monthly budget in {currency}
        </label>
        <input
          id={`budget-${categoryId}`}
          autoFocus
          inputMode="decimal"
          placeholder={`Budget in ${currency}`}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          className="h-8 w-full min-w-0 rounded-md border border-line bg-surface px-2 text-sm outline-none focus:border-ink"
        />
        <button
          type="submit"
          disabled={busy}
          className="h-8 rounded-md bg-accent px-3 text-xs font-medium text-accent-ink"
        >
          Save
        </button>
        <button type="button" onClick={onDone} className="h-8 px-1 text-xs text-muted hover:text-ink">
          Cancel
        </button>
      </div>
      <p className="text-xs text-muted">Leave empty and save to remove the budget.</p>
      {error && <p className="text-xs text-negative">{error}</p>}
    </form>
  )
}

/** Offers to give this month the same budgets as last month */
function CopyBudgets({ from, month }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  return (
    <div className="rounded-xl border border-dashed border-line p-3 text-sm">
      <p>No budgets for {formatMonth(month)} yet.</p>
      <button
        type="button"
        disabled={busy}
        onClick={() => {
          setBusy(true)
          copyBudgets(from, month).catch((e) => {
            setError(e.message)
            setBusy(false)
          })
        }}
        className="mt-1 text-sm underline underline-offset-4 hover:text-ink"
      >
        {busy ? 'Copying…' : `Use last month’s ${from.length} budgets`}
      </button>
      {error && <p className="mt-1 text-xs text-negative">{error}</p>}
    </div>
  )
}

/** Set a budget for a category you haven't spent in yet */
function AddBudget({ categories, month, currency }) {
  const [categoryId, setCategoryId] = useState('')
  return (
    <div className="rounded-xl border border-dashed border-line p-3 text-sm">
      <label htmlFor="add-budget" className="text-xs text-muted">
        Budget another category
      </label>
      <select
        id="add-budget"
        value={categoryId}
        onChange={(e) => setCategoryId(e.target.value)}
        className="mt-1 h-8 w-full rounded-md border border-line bg-surface px-2 text-sm outline-none focus:border-ink"
      >
        <option value="">Choose a category</option>
        {categories.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </select>
      {categoryId && (
        <BudgetForm
          key={categoryId}
          categoryId={categoryId}
          month={month}
          currency={currency}
          current={null}
          onDone={() => setCategoryId('')}
        />
      )}
    </div>
  )
}
