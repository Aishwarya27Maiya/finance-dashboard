import { clsx } from 'clsx'
import { ArrowDown, ArrowUp, CircleCheck, ChevronDown, Plus, Search, Upload, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Dialog } from '@/components/Dialog'
import { PeriodPicker } from '@/components/PeriodPicker'
import { Button, Segmented } from '@/components/form'
import { useAccounts } from '@/features/accounts/api'
import { useCategories } from '@/features/categories/api'
import { paymentDone } from '@/features/categories/cardCategories'
import { useConverter } from '@/features/rates/api'
import { signedAmount, useTransactions } from '@/features/transactions/api'
import { TransactionForm } from '@/features/transactions/TransactionForm'
import { colorSlots, spendingByCategory } from '@/features/dashboard/calc'
import { SpendingDonut } from '@/features/dashboard/SpendingDonut'
import { formatDay, monthRange } from '@/lib/dates'
import { formatMoney } from '@/lib/money'
import { formatMonth } from '@/lib/month'
import { usePreferences } from '@/lib/preferences'

/*
  The month and year filters move the month picker in the top bar too, so every
  page shows the same month; "All months" shows the whole year.
  Filters live in the address bar (?account=…&q=…), so a link like
  "All transactions on this card" opens the page already filtered.
*/
export function TransactionsPage() {
  const { month, setMonth, currentMonth } = usePreferences()
  const [params, setParams] = useSearchParams()
  // The period: the month picked in the top bar, or that whole year with ?period=year
  const wholeYear = params.get('period') === 'year'
  const year = month.slice(0, 4)
  const { from, to } = wholeYear ? { from: `${year}-01-01`, to: `${year}-12-31` } : monthRange(month)
  const periodLabel = wholeYear ? year : formatMonth(month)
  const transactions = useTransactions(from, to)
  const accountQuery = useAccounts()
  const accounts = useMemo(() => accountQuery.data ?? [], [accountQuery.data])
  const categoryQuery = useCategories()
  const categories = useMemo(() => categoryQuery.data ?? [], [categoryQuery.data])
  const { display, toDisplay } = useConverter(from, to)

  const q = params.get('q') ?? ''
  const type = params.get('type') ?? 'all'
  const accountId = params.get('account') ?? ''
  // One or more categories, comma-separated in the address: ?category=id1,id2 ("none" = uncategorised)
  const categoryParam = params.get('category') ?? ''
  const categoryIds = useMemo(() => categoryParam.split(',').filter(Boolean), [categoryParam])
  const currency = params.get('currency') ?? ''
  const creating = params.get('new') === '1'
  const [picked, setPicked] = useState(null)
  // ?edit=<id> opens that transaction, e.g. from Recent transactions on the dashboard
  const editId = params.get('edit')
  const linked = editId ? ((transactions.data ?? []).find((t) => t.id === editId) ?? null) : null
  const editing = picked ?? linked
  function closeForm() {
    setPicked(null)
    const next = new URLSearchParams(params)
    next.delete('new')
    next.delete('edit')
    setParams(next, { replace: true })
  }
  const [sort, setSort] = useState({ by: 'date', desc: true })
  const [page, setPage] = useState(0)

  function setParam(key, value) {
    const next = new URLSearchParams(params)
    if (value && value !== 'all') next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true })
  }

  const accountName = (id) => accounts.find((a) => a.id === id)?.name ?? ''
  const categoryName = (id) => categories.find((c) => c.id === id)?.name ?? ''
  // Paying off a credit card: 'card' on the card ("Payment Thank You-Mobile"), 'bank' on the bank side
  const cardPayment = (t) =>
    t.type === 'transfer' && categoryName(t.category_id) === paymentDone ? (t.account_id ? 'bank' : 'card') : null

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return (transactions.data ?? []).filter((t) => {
      if (type !== 'all' && t.type !== type) return false
      if (accountId && t.account_id !== accountId && t.transfer_account_id !== accountId) return false
      if (categoryIds.length > 0) {
        const uncategorised = t.category_id === null && t.type !== 'transfer'
        if (!categoryIds.includes(t.category_id) && !(uncategorised && categoryIds.includes('none'))) return false
      }
      if (currency && t.currency !== currency) return false
      if (needle) {
        const text = `${t.merchant ?? ''} ${t.note ?? ''} ${categoryName(t.category_id)}`.toLowerCase()
        if (!text.includes(needle)) return false
      }
      return true
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [transactions.data, q, type, accountId, categoryIds, currency, categories])

  // Totals for what's shown, in the currency picked in the top bar (transfers don't count)
  const totals = useMemo(() => {
    let income = 0
    let spent = 0
    let missingRate = false
    for (const t of rows) {
      if (t.type === 'transfer') continue
      const v = toDisplay(t.amount, t.currency, t.occurred_on)
      if (v == null) {
        missingRate = true
        continue
      }
      if (t.type === 'income') income += v
      else spent += v
    }
    return { income, spent, net: income - spent, missingRate }
  }, [rows, toDisplay])

  // Sort what's shown; then show 50 at a time
  const sorted = useMemo(() => {
    const value = (t) => {
      if (sort.by === 'date') return t.occurred_on + t.created_at
      if (sort.by === 'amount') return toDisplay(t.amount, t.currency, t.occurred_on) ?? t.amount
      if (sort.by === 'category') return t.type === 'transfer' ? 'Transfer' : categoryName(t.category_id) || '~'
      return accountName(t.account_id) || '~'
    }
    const list = [...rows].sort((a, b) => {
      const va = value(a)
      const vb = value(b)
      return typeof va === 'number' && typeof vb === 'number' ? va - vb : String(va).localeCompare(String(vb))
    })
    return sort.desc ? list.reverse() : list
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, sort, toDisplay, accounts, categories])

  const pageSize = 50
  const pageCount = Math.max(1, Math.ceil(sorted.length / pageSize))
  const currentPage = Math.min(page, pageCount - 1)
  const visible = sorted.slice(currentPage * pageSize, (currentPage + 1) * pageSize)

  function sortBy(by) {
    setSort((s) => (s.by === by ? { by, desc: !s.desc } : { by, desc: by === 'date' || by === 'amount' }))
    setPage(0)
  }

  const filtering = Boolean(q || type !== 'all' || accountId || categoryIds.length || currency)

  // Spending by category for what's shown; each category keeps its Dashboard colour
  const byCategory = useMemo(
    () => spendingByCategory(rows, from, to, toDisplay, categoryName),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rows, from, to, toDisplay, categories],
  )
  const slotOf = useMemo(
    () =>
      colorSlots(
        byCategory.map((c) => c.id).filter((id) => id !== 'rest'),
        categories.filter((c) => c.kind === 'expense').map((c) => c.id),
      ),
    [byCategory, categories],
  )

  const selectClass = 'h-9 rounded-lg border border-line bg-surface px-2.5 text-sm outline-none focus:border-ink'

  return (
    <div className="max-w-6xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="max-w-prose text-muted">Every payment in and out for {periodLabel}.</p>
        <div className="flex gap-2">
          <Link
            to="/transactions/import"
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-line bg-surface px-4 text-sm font-medium hover:bg-sunken"
          >
            <Upload size={16} aria-hidden /> Import CSV
          </Link>
          <Button onClick={() => setParam('new', '1')}>
            <Plus size={16} aria-hidden /> Add transaction
          </Button>
        </div>
      </div>

      {/* Totals */}
      <dl className="grid grid-cols-3 divide-x divide-line overflow-hidden rounded-2xl border border-line bg-surface">
        {[
          { label: 'Money in', value: totals.income, tone: 'text-positive' },
          { label: 'Money out', value: -totals.spent, tone: '' },
          { label: 'Difference', value: totals.net, tone: totals.net < 0 ? 'text-negative' : '' },
        ].map((s) => (
          <div key={s.label} className="px-4 py-4 sm:px-6">
            <dt className="text-xs text-muted sm:text-sm">{s.label}</dt>
            <dd className={clsx('mt-1 font-display text-lg font-semibold tabular sm:text-2xl', s.tone)}>
              {formatMoney(s.value, display, { signed: s.label !== 'Money out' })}
            </dd>
          </div>
        ))}
      </dl>
      {totals.missingRate && (
        <p className="text-xs text-warning">
          Some amounts couldn’t be converted because no exchange rate was available. They’re left out of the totals.
        </p>
      )}

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <PeriodPicker
          month={month}
          wholeYear={wholeYear}
          currentMonth={currentMonth}
          onChange={(m, all) => {
            setMonth(m)
            setParam('period', all ? 'year' : '')
          }}
        />
        <label className="flex h-9 min-w-56 flex-1 items-center gap-2 rounded-lg border border-line bg-surface px-3 focus-within:border-ink sm:flex-none">
          <Search size={16} className="text-faint" aria-hidden />
          <span className="sr-only">Search</span>
          <input
            value={q}
            onChange={(e) => setParam('q', e.target.value)}
            placeholder="Search description or category"
            className="w-full bg-transparent text-sm outline-none placeholder:text-faint"
          />
        </label>
        <div className="w-full sm:w-auto">
          <Segmented
            label="Type"
            size="sm"
            value={type}
            onChange={(v) => setParam('type', v)}
            options={[
              { value: 'all', label: 'All' },
              { value: 'expense', label: 'Out' },
              { value: 'income', label: 'In' },
              { value: 'transfer', label: 'Transfers' },
            ]}
          />
        </div>
        <select
          aria-label="Account"
          value={accountId}
          onChange={(e) => setParam('account', e.target.value)}
          className={selectClass}
        >
          <option value="">All accounts</option>
          {accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
        <CategoryFilter
          categories={categories}
          selected={categoryIds}
          onChange={(ids) => {
            setParam('category', ids.join(','))
            setPage(0)
          }}
        />
        <select
          aria-label="Currency"
          value={currency}
          onChange={(e) => setParam('currency', e.target.value)}
          className={selectClass}
        >
          <option value="">USD and INR</option>
          <option value="USD">USD only</option>
          <option value="INR">INR only</option>
        </select>
        {filtering && (
          <button
            type="button"
            onClick={() => setParams(wholeYear ? { period: 'year' } : {}, { replace: true })}
            className="flex h-9 items-center gap-1 rounded-lg px-2.5 text-sm text-muted hover:bg-sunken hover:text-ink"
          >
            <X size={14} aria-hidden /> Clear filters
          </button>
        )}
      </div>

      {/* Table */}
      {transactions.error && (
        <p className="text-sm text-negative">Couldn’t load transactions: {transactions.error.message}</p>
      )}
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="min-w-0">
          {transactions.isPending ? (
            <p className="text-sm text-muted">Loading…</p>
          ) : rows.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-line bg-surface p-10 text-center">
              <p className="font-medium">
                {filtering ? 'Nothing matches these filters.' : `No transactions in ${periodLabel}.`}
              </p>
              <p className="mt-1 text-sm text-muted">
                {filtering ? 'Try clearing a filter.' : 'Add one by hand, or import a CSV from your bank.'}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
              <table className="w-full min-w-[44rem] text-sm">
                <thead>
                  <tr className="border-b border-line text-left text-xs text-muted">
                    <SortHeader label="Date" by="date" sort={sort} onSort={sortBy} />
                    <th scope="col" className="px-4 py-3 font-medium">
                      Description
                    </th>
                    <SortHeader label="Category" by="category" sort={sort} onSort={sortBy} />
                    <SortHeader label="Account" by="account" sort={sort} onSort={sortBy} />
                    <SortHeader label="Amount" by="amount" sort={sort} onSort={sortBy} align="right" />
                  </tr>
                </thead>
                <tbody>
                  {visible.map((t) => (
                    <tr
                      key={t.id}
                      onClick={() => setPicked(t)}
                      onKeyDown={(e) => e.key === 'Enter' && setPicked(t)}
                      tabIndex={0}
                      aria-label={`Edit ${t.merchant || 'transaction'} on ${formatDay(t.occurred_on)}`}
                      className={clsx(
                        'cursor-pointer border-b border-line last:border-0 hover:bg-sunken/60 focus-visible:bg-sunken',
                        cardPayment(t) && 'bg-(--series-in)/6',
                      )}
                    >
                      <Cell>
                        <span className="text-muted tabular">{formatDay(t.occurred_on)}</span>
                      </Cell>
                      <Cell className="max-w-72">
                        <span className="block truncate font-medium">
                          {t.type === 'transfer' && !t.merchant
                            ? `${accountName(t.account_id) || 'Untracked account'} to ${accountName(t.transfer_account_id) || 'untracked account'}`
                            : t.merchant || t.note || 'No description'}
                        </span>
                        {t.note && t.merchant && <span className="block truncate text-xs text-muted">{t.note}</span>}
                      </Cell>
                      <Cell>
                        {cardPayment(t) ? (
                          <span
                            className="inline-flex items-center gap-1 rounded-full bg-(--series-in)/15 px-2 py-0.5 text-xs font-medium text-(--series-in)"
                            title="Paying off the credit card. Not counted as money in or out: the spending was the purchases."
                          >
                            <CircleCheck size={12} aria-hidden />
                            {cardPayment(t) === 'card' ? 'Card payment' : 'Paid card bill'}
                          </span>
                        ) : (
                          <span
                            className={clsx(
                              'inline-block rounded-full px-2 py-0.5 text-xs',
                              t.category_id || t.type === 'transfer' ? 'bg-sunken' : 'text-faint',
                            )}
                          >
                            {t.type === 'transfer'
                              ? categoryName(t.category_id) || 'Transfer'
                              : categoryName(t.category_id) || 'Uncategorised'}
                            {t.refund && ' · Refund'}
                          </span>
                        )}
                      </Cell>
                      <Cell>
                        <span className="text-muted">{accountName(t.account_id ?? t.transfer_account_id) || '—'}</span>
                      </Cell>
                      <Cell className="text-right">
                        <span
                          className={clsx(
                            'block font-medium tabular',
                            (t.type === 'income' || t.refund) && 'text-positive',
                            t.type === 'transfer' && !cardPayment(t) && 'text-muted',
                            cardPayment(t) && 'text-(--series-in)',
                          )}
                        >
                          {formatMoney(cardPayment(t) === 'bank' ? -t.amount : signedAmount(t), t.currency, {
                            signed: t.type === 'income' || t.refund || cardPayment(t) === 'card',
                          })}
                        </span>
                        {t.currency !== display && (
                          <span className="block text-xs text-faint tabular">
                            ≈ {formatMoney(toDisplay(t.amount, t.currency, t.occurred_on) ?? 0, display)}
                          </span>
                        )}
                      </Cell>
                    </tr>
                  ))}
                </tbody>
              </table>
              {pageCount > 1 && (
                <div className="flex items-center justify-between border-t border-line px-4 py-3 text-sm">
                  <span className="text-muted">
                    Page {currentPage + 1} of {pageCount} ({rows.length} transactions)
                  </span>
                  <div className="flex gap-2">
                    <Button variant="secondary" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>
                      Previous
                    </Button>
                    <Button
                      variant="secondary"
                      disabled={currentPage >= pageCount - 1}
                      onClick={() => setPage(currentPage + 1)}
                    >
                      Next
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {!transactions.isPending && (
          <div className="order-first xl:sticky xl:top-6 xl:order-none">
            <SpendingDonut
              items={byCategory}
              slotOf={slotOf}
              currency={display}
              period={periodLabel}
              description={
                filtering
                  ? `Spending by category in what’s shown, ${periodLabel}`
                  : `Spending by category, ${periodLabel}`
              }
              emptyText={filtering ? 'No spending matches these filters.' : `No spending in ${periodLabel}.`}
              onPick={(picked) => {
                // Clicking adds the category to the filter, clicking again takes it out.
                // "Everything else" is several categories: all of them go in or out together.
                const ids = Array.isArray(picked) ? picked : [picked]
                const allIn = ids.every((id) => categoryIds.includes(id))
                const next = allIn
                  ? categoryIds.filter((c) => !ids.includes(c))
                  : [...categoryIds, ...ids.filter((id) => !categoryIds.includes(id))]
                setParam('category', next.join(','))
                setPage(0)
              }}
              picked={categoryIds}
            />
          </div>
        )}
      </div>

      <Dialog
        open={creating || editing !== null}
        onClose={closeForm}
        title={editing ? 'Edit transaction' : 'Add transaction'}
      >
        {(creating || editing) && (
          <TransactionForm
            key={editing?.id ?? 'new'}
            transaction={editing ?? undefined}
            defaultAccountId={accountId || undefined}
            onDone={closeForm}
          />
        )}
      </Dialog>
    </div>
  )
}

function SortHeader({ label, by, sort, onSort, align = 'left' }) {
  const active = sort.by === by
  return (
    <th
      scope="col"
      aria-sort={active ? (sort.desc ? 'descending' : 'ascending') : undefined}
      className={clsx('px-4 py-3 font-medium', align === 'right' && 'text-right')}
    >
      <button type="button" onClick={() => onSort(by)} className="inline-flex items-center gap-1 hover:text-ink">
        {label}
        {active && (sort.desc ? <ArrowDown size={12} aria-hidden /> : <ArrowUp size={12} aria-hidden />)}
      </button>
    </th>
  )
}

function Cell({ children, className }) {
  return <td className={clsx('px-4 py-3', className)}>{children}</td>
}

/**
 * Pick one or more categories. A button that opens a list of tick boxes,
 * money-out categories first, then money-in ones. Escape or a click outside closes it.
 */
function CategoryFilter({ categories, selected, onChange }) {
  const [open, setOpen] = useState(false)
  const [alignRight, setAlignRight] = useState(false)
  const ref = useRef(null)

  function toggleOpen() {
    // Open leftwards when the list (16rem) wouldn't fit to the right of the button
    const left = ref.current?.getBoundingClientRect().left ?? 0
    setAlignRight(left + 272 > window.innerWidth)
    setOpen((o) => !o)
  }

  useEffect(() => {
    if (!open) return
    const onDown = (e) => !ref.current?.contains(e.target) && setOpen(false)
    const onKey = (e) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const nameOf = (id) => (id === 'none' ? 'Uncategorised' : (categories.find((c) => c.id === id)?.name ?? 'Category'))
  const label =
    selected.length === 0
      ? 'All categories'
      : selected.length === 1
        ? nameOf(selected[0])
        : `${selected.length} categories`
  const toggle = (id) => onChange(selected.includes(id) ? selected.filter((s) => s !== id) : [...selected, id])
  const groups = [
    { title: 'Money out', items: categories.filter((c) => c.kind === 'expense') },
    { title: 'Money in', items: categories.filter((c) => c.kind === 'income') },
  ]

  const option = (id, name) => (
    <label key={id} className="flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 text-sm hover:bg-sunken">
      <input
        type="checkbox"
        checked={selected.includes(id)}
        onChange={() => toggle(id)}
        className="size-4 accent-[var(--accent)]"
      />
      <span className="truncate">{name}</span>
    </label>
  )

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={toggleOpen}
        aria-expanded={open}
        aria-haspopup="true"
        className={clsx(
          'flex h-9 max-w-56 items-center gap-1.5 rounded-lg border bg-surface px-2.5 text-sm outline-none focus-visible:border-ink',
          selected.length ? 'border-ink font-medium' : 'border-line',
        )}
      >
        <span className="truncate">{label}</span>
        <ChevronDown size={14} className="shrink-0 text-muted" aria-hidden />
      </button>
      {open && (
        <div
          role="group"
          aria-label="Categories"
          className={clsx(
            'absolute z-20 mt-1.5 max-h-96 w-64 overflow-y-auto rounded-xl border border-line bg-surface p-2 shadow-xl',
            alignRight ? 'right-0' : 'left-0',
          )}
        >
          <div className="flex items-center justify-between px-2 pb-1.5 pt-0.5 text-xs text-muted">
            <span>{selected.length ? `${selected.length} picked` : 'Pick one or more'}</span>
            {selected.length > 0 && (
              <button type="button" onClick={() => onChange([])} className="font-medium text-ink hover:underline">
                Clear
              </button>
            )}
          </div>
          {option('none', 'Uncategorised')}
          {groups.map(
            (g) =>
              g.items.length > 0 && (
                <div key={g.title} className="mt-1.5 border-t border-line pt-1.5">
                  <p className="px-2 pb-1 text-xs text-muted">{g.title}</p>
                  {g.items.map((c) => option(c.id, c.name))}
                </div>
              ),
          )}
        </div>
      )}
    </div>
  )
}
