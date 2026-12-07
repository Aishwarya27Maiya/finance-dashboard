import { ArrowRight, Pencil, Plus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Dialog } from '@/components/Dialog'
import { Button } from '@/components/form'
import { useAccounts, useBalances } from '@/features/accounts/api'
import { AccountForm } from '@/features/accounts/AccountForm'
import { CardVisual, defaultCardColor } from '@/features/accounts/CardVisual'
import { useCategories } from '@/features/categories/api'
import { useConverter } from '@/features/rates/api'
import { useTransactions } from '@/features/transactions/api'
import { formatDay, monthRange, todayISO } from '@/lib/dates'
import { formatMoney } from '@/lib/money'
import { formatMonth } from '@/lib/month'
import { usePreferences } from '@/lib/preferences'
import { accountKindLabels, isCard } from '@/lib/types'

export function AccountsPage() {
  const { month } = usePreferences()
  const { from, to } = monthRange(month)
  const accounts = useAccounts()
  const balances = useBalances()
  const categories = useCategories()
  const transactions = useTransactions(from, to)
  const { display, toDisplay } = useConverter(from, to)

  const [editing, setEditing] = useState(null)
  const [selectedCard, setSelectedCard] = useState(null)
  const [showArchived, setShowArchived] = useState(false)

  const active = (accounts.data ?? []).filter((a) => showArchived || !a.archived)
  const cards = active.filter((a) => isCard(a.kind))
  const others = active.filter((a) => !isCard(a.kind))
  const archivedCount = (accounts.data ?? []).filter((a) => a.archived).length

  // Spending on each card this month, in the currency picked in the top bar
  const spentByCard = useMemo(() => {
    const totals = new Map()
    for (const t of transactions.data ?? []) {
      if (t.type !== 'expense' || !t.account_id) continue
      const v = toDisplay(t.amount, t.currency, t.occurred_on)
      if (v != null) totals.set(t.account_id, (totals.get(t.account_id) ?? 0) + v)
    }
    return totals
  }, [transactions.data, toDisplay])

  const loading = accounts.isPending
  const error = accounts.error ?? transactions.error

  return (
    <div className="max-w-6xl space-y-10">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="max-w-prose text-muted">Your cards and accounts, and what was charged to each.</p>
        <Button onClick={() => setEditing('new')}>
          <Plus size={16} aria-hidden /> Add account
        </Button>
      </div>

      {error && <p className="text-sm text-negative">Couldn’t load your accounts: {error.message}</p>}
      {loading && <p className="text-sm text-muted">Loading…</p>}

      {!loading && accounts.data?.length === 0 && (
        <div className="rounded-2xl border border-dashed border-line bg-surface p-10 text-center">
          <h2 className="font-display text-xl font-semibold">Add your first card or account</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted">
            Start with the cards you pay with most. Each one gets its own card picture and monthly total.
          </p>
          <Button className="mt-6" onClick={() => setEditing('new')}>
            <Plus size={16} aria-hidden /> Add account
          </Button>
        </div>
      )}

      {cards.length > 0 && (
        <section aria-labelledby="cards-heading" className="space-y-5">
          <h2 id="cards-heading" className="font-display text-lg font-semibold tracking-tight">
            Cards
          </h2>

          {cards.length > 1 && (
            <AllCardsSummary
              cards={cards}
              spentByCard={spentByCard}
              display={display}
              monthLabel={formatMonth(month)}
            />
          )}

          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {cards.map((card) => (
              <div key={card.id} className="space-y-2">
                <CardVisual
                  account={card}
                  spent={transactions.isSuccess ? (spentByCard.get(card.id) ?? 0) : null}
                  displayCurrency={display}
                  selected={selectedCard === card.id}
                  onSelect={() => setSelectedCard(selectedCard === card.id ? null : card.id)}
                />
                <div className="flex items-center justify-between px-1 text-xs text-muted">
                  <span>
                    {card.archived && 'Archived · '}
                    Balance{' '}
                    <span className="font-medium text-ink tabular">
                      {balances.data ? formatMoney(balances.data.get(card.id) ?? 0, card.currency) : '…'}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setEditing(card)}
                    className="flex items-center gap-1 rounded-md px-1.5 py-1 hover:bg-sunken hover:text-ink"
                  >
                    <Pencil size={12} aria-hidden /> Edit
                  </button>
                </div>
              </div>
            ))}
          </div>

          {selectedCard && (
            <CardDetail
              card={cards.find((c) => c.id === selectedCard)}
              transactions={(transactions.data ?? []).filter((t) => t.account_id === selectedCard)}
              categoryName={(id) => categories.data?.find((c) => c.id === id)?.name ?? 'Uncategorised'}
              toDisplay={toDisplay}
              display={display}
              monthLabel={formatMonth(month)}
            />
          )}
        </section>
      )}

      {others.length > 0 && (
        <section aria-labelledby="accounts-heading" className="space-y-4">
          <h2 id="accounts-heading" className="font-display text-lg font-semibold tracking-tight">
            Accounts
          </h2>
          <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
            {others.map((a) => {
              const balance = balances.data?.get(a.id) ?? 0
              const converted = a.currency !== display ? toDisplay(balance, a.currency, todayISO()) : null
              return (
                <li key={a.id} className="flex items-center gap-4 px-5 py-4">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">
                      {a.name}
                      {a.archived && <span className="ml-2 text-xs font-normal text-faint">Archived</span>}
                    </p>
                    <p className="truncate text-sm text-muted">
                      {accountKindLabels[a.kind]}
                      {a.institution ? ` · ${a.institution}` : ''}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className={`font-display text-lg font-semibold tabular ${balance < 0 ? 'text-negative' : ''}`}>
                      {balances.data ? formatMoney(balance, a.currency) : '…'}
                    </p>
                    {converted != null && (
                      <p className="text-xs text-muted tabular">≈ {formatMoney(converted, display)}</p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setEditing(a)}
                    className="rounded-lg p-2 text-muted hover:bg-sunken hover:text-ink"
                    aria-label={`Edit ${a.name}`}
                  >
                    <Pencil size={16} />
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      )}

      {archivedCount > 0 && (
        <button
          type="button"
          onClick={() => setShowArchived(!showArchived)}
          className="text-sm text-muted underline underline-offset-4 hover:text-ink"
        >
          {showArchived ? 'Hide archived accounts' : `Show archived accounts (${archivedCount})`}
        </button>
      )}

      <Dialog
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={editing === 'new' ? 'Add account' : 'Edit account'}
      >
        {editing !== null && (
          <AccountForm account={editing === 'new' ? undefined : editing} onDone={() => setEditing(null)} />
        )}
      </Dialog>
    </div>
  )
}

/** Combined total across all cards, and how it splits between them */
function AllCardsSummary({ cards, spentByCard, display, monthLabel }) {
  const total = cards.reduce((sum, c) => sum + (spentByCard.get(c.id) ?? 0), 0)
  const parts = cards.map((c) => ({ card: c, spent: spentByCard.get(c.id) ?? 0 })).sort((a, b) => b.spent - a.spent)

  return (
    <div className="rounded-2xl border border-line bg-surface p-6">
      <p className="text-sm text-muted">All cards, {monthLabel}</p>
      <p className="mt-1 font-display text-3xl font-semibold tracking-tight tabular">{formatMoney(total, display)}</p>
      <p className="text-sm text-muted">spent across {cards.length} cards</p>

      {total > 0 && (
        <>
          <div className="mt-5 flex h-3 overflow-hidden rounded-full bg-sunken" aria-hidden>
            {parts.map(({ card, spent }) => (
              <div
                key={card.id}
                style={{ width: `${(spent / total) * 100}%`, background: card.color || defaultCardColor }}
                className="h-full border-r-2 border-surface last:border-r-0"
              />
            ))}
          </div>
          <ul className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm">
            {parts.map(({ card, spent }) => (
              <li key={card.id} className="flex items-center gap-2">
                <span
                  className="size-2.5 rounded-full"
                  style={{ background: card.color || defaultCardColor }}
                  aria-hidden
                />
                {card.name}
                <span className="text-muted tabular">
                  {formatMoney(spent, display)} · {Math.round((spent / total) * 100)}%
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}

/** Shown under the cards when one is clicked */
function CardDetail({ card, transactions, categoryName, toDisplay, display, monthLabel }) {
  const expenses = transactions.filter((t) => t.type === 'expense')
  const byCategory = new Map()
  for (const t of expenses) {
    const v = toDisplay(t.amount, t.currency, t.occurred_on) ?? 0
    const name = categoryName(t.category_id)
    byCategory.set(name, (byCategory.get(name) ?? 0) + v)
  }
  const top = [...byCategory.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4)

  return (
    <div className="grid gap-6 rounded-2xl border border-line bg-surface p-6 md:grid-cols-2">
      <div>
        <h3 className="font-display text-base font-semibold">
          {card.name} in {monthLabel}
        </h3>
        {top.length === 0 ? (
          <p className="mt-3 text-sm text-muted">Nothing charged to this card this month.</p>
        ) : (
          <ul className="mt-4 space-y-2.5">
            {top.map(([name, amount]) => (
              <li key={name} className="flex justify-between text-sm">
                <span>{name}</span>
                <span className="tabular">{formatMoney(amount, display)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div>
        <h3 className="text-sm font-medium text-muted">Latest</h3>
        <ul className="mt-3 space-y-2.5">
          {transactions.slice(0, 5).map((t) => (
            <li key={t.id} className="flex justify-between gap-4 text-sm">
              <span className="min-w-0 truncate">
                <span className="mr-2 text-muted tabular">{formatDay(t.occurred_on)}</span>
                {t.merchant || t.note || categoryName(t.category_id)}
              </span>
              <span className="shrink-0 tabular">
                {formatMoney(t.type === 'expense' ? -t.amount : t.amount, t.currency)}
              </span>
            </li>
          ))}
        </ul>
        <Link
          to={`/transactions?account=${card.id}`}
          className="mt-4 inline-flex items-center gap-1 text-sm font-medium underline-offset-4 hover:underline"
        >
          All transactions on this card <ArrowRight size={14} aria-hidden />
        </Link>
      </div>
    </div>
  )
}
