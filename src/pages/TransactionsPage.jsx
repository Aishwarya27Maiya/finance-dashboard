import { clsx } from 'clsx'
import { ArrowDown, ArrowUp, Plus, Search, Upload, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Dialog } from '@/components/Dialog'
import { Button, Segmented } from '@/components/form'
import { useAccounts } from '@/features/accounts/api'
import { useCategories } from '@/features/categories/api'
import { useConverter } from '@/features/rates/api'
import { useTransactions } from '@/features/transactions/api'
import { TransactionForm } from '@/features/transactions/TransactionForm'
import { formatDay, monthRange } from '@/lib/dates'
import { formatMoney } from '@/lib/money'
import { formatMonth } from '@/lib/month'
import { usePreferences } from '@/lib/preferences'

/*
  Filters live in the address bar (?account=…&q=…), so a link like
  "All transactions on this card" opens the page already filtered.
*/
export function TransactionsPage() {
  const { month } = usePreferences()
  const { from, to } = monthRange(month)
  const [params, setParams] = useSearchParams()
  const transactions = useTransactions(from, to)
  const accountQuery = useAccounts()
  const accounts = useMemo(() => accountQuery.data ?? [], [accountQuery.data])
  const categoryQuery = useCategories()
  const categories = useMemo(() => categoryQuery.data ?? [], [categoryQuery.data])
  const { display, toDisplay } = useConverter(from, to)

  const q = params.get('q') ?? ''
  const type = params.get('type') ?? 'all'
  const accountId = params.get('account') ?? ''
  const categoryId = params.get('category') ?? ''
  const currency = params.get('currency') ?? ''
  const creating = params.get('new') === '1'
  const [editing, setEditing] = useState(null)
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

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return (transactions.data ?? []).filter((t) => {
      if (type !== 'all' && t.type !== type) return false
      if (accountId && t.account_id !== accountId && t.transfer_account_id !== accountId) return false
      if (
        categoryId === 'none'
          ? t.category_id !== null || t.type === 'transfer'
          : categoryId && t.category_id !== categoryId
      )
        return false
      if (currency && t.currency !== currency) return false
      if (needle) {
        const text = `${t.merchant ?? ''} ${t.note ?? ''} ${categoryName(t.category_id)}`.toLowerCase()
        if (!text.includes(needle)) return false
      }
      return true
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [transactions.data, q, type, accountId, categoryId, currency, categories])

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

  const filtering = Boolean(q || type !== 'all' || accountId || categoryId || currency)
  const selectClass = 'h-9 rounded-lg border border-line bg-surface px-2.5 text-sm outline-none focus:border-ink'

  return (
    <div className="max-w-6xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="max-w-prose text-muted">Every payment in and out for {formatMonth(month)}.</p>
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
        <select
          aria-label="Category"
          value={categoryId}
          onChange={(e) => setParam('category', e.target.value)}
          className={selectClass}
        >
          <option value="">All categories</option>
          <option value="none">Uncategorised</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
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
            onClick={() => setParams({}, { replace: true })}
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
      {transactions.isPending ? (
        <p className="text-sm text-muted">Loading…</p>
      ) : rows.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line bg-surface p-10 text-center">
          <p className="font-medium">
            {filtering ? 'Nothing matches these filters.' : `No transactions in ${formatMonth(month)}.`}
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
                  onClick={() => setEditing(t)}
                  onKeyDown={(e) => e.key === 'Enter' && setEditing(t)}
                  tabIndex={0}
                  aria-label={`Edit ${t.merchant || 'transaction'} on ${formatDay(t.occurred_on)}`}
                  className="cursor-pointer border-b border-line last:border-0 hover:bg-sunken/60 focus-visible:bg-sunken"
                >
                  <Cell>
                    <span className="text-muted tabular">{formatDay(t.occurred_on)}</span>
                  </Cell>
                  <Cell className="max-w-72">
                    <span className="block truncate font-medium">
                      {t.type === 'transfer'
                        ? `${accountName(t.account_id) || 'Account'} to ${accountName(t.transfer_account_id) || 'account'}`
                        : t.merchant || t.note || 'No description'}
                    </span>
                    {t.note && t.merchant && <span className="block truncate text-xs text-muted">{t.note}</span>}
                  </Cell>
                  <Cell>
                    <span
                      className={clsx(
                        'inline-block rounded-full px-2 py-0.5 text-xs',
                        t.category_id || t.type === 'transfer' ? 'bg-sunken' : 'text-faint',
                      )}
                    >
                      {t.type === 'transfer' ? 'Transfer' : categoryName(t.category_id) || 'Uncategorised'}
                    </span>
                  </Cell>
                  <Cell>
                    <span className="text-muted">{accountName(t.account_id) || '—'}</span>
                  </Cell>
                  <Cell className="text-right">
                    <span
                      className={clsx(
                        'block font-medium tabular',
                        t.type === 'income' && 'text-positive',
                        t.type === 'transfer' && 'text-muted',
                      )}
                    >
                      {formatMoney(t.type === 'expense' ? -t.amount : t.amount, t.currency, {
                        signed: t.type === 'income',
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

      <Dialog
        open={creating || editing !== null}
        onClose={() => {
          setEditing(null)
          setParam('new', '')
        }}
        title={editing ? 'Edit transaction' : 'Add transaction'}
      >
        {(creating || editing) && (
          <TransactionForm
            key={editing?.id ?? 'new'}
            transaction={editing ?? undefined}
            defaultAccountId={accountId || undefined}
            onDone={() => {
              setEditing(null)
              setParam('new', '')
            }}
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
