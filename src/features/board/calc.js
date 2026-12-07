/*
  The sums behind the Budget Board. Plain functions with no React or Supabase,
  tested in tests/board.test.js.

  The board follows one month's money left to right:
    Income → Committed (bills still to pay) → Spent → Left to spend
  Left to spend = income − spent − bills you still have to pay this month.
  Transfers between your own accounts are never income or spending.
*/

function iso(y, m, d) {
  const date = new Date(Date.UTC(y, m, d))
  return date.toISOString().slice(0, 10)
}

/**
 * Every date a bill falls due between `from` and `to` (inclusive), worked out
 * from any one known due date. A monthly bill on the 31st falls on Feb 28.
 */
export function occurrencesIn(anchor, frequency, from, to) {
  const [y, m, d] = anchor.split('-').map(Number)
  const dates = []
  if (frequency === 'weekly') {
    const start = Date.UTC(y, m - 1, d)
    const fromMs = Date.parse(from)
    // Jump to the first weekly date on or after `from`
    let k = Math.ceil((fromMs - start) / (7 * 86_400_000))
    for (;;) {
      const date = new Date(start + k * 7 * 86_400_000).toISOString().slice(0, 10)
      if (date > to) break
      if (date >= from) dates.push(date)
      k++
    }
    return dates
  }
  const step = frequency === 'monthly' ? 1 : frequency === 'quarterly' ? 3 : 12
  const [fy, fm] = from.split('-').map(Number)
  // How many steps from the anchor month to the month of `from`, rounded down
  let k = Math.floor((fy * 12 + fm - (y * 12 + m)) / step)
  for (;;) {
    const month = m - 1 + k * step
    const lastDay = new Date(Date.UTC(y, month + 1, 0)).getUTCDate()
    const date = iso(y, month, Math.min(d, lastDay))
    if (date > to) break
    if (date >= from) dates.push(date)
    k++
  }
  return dates
}

/**
 * Pairs a bill's due dates this month with the charges found for it this month,
 * in date order: the first charge pays the first due date, and so on.
 */
export function billStatuses(dueDates, charges, today) {
  const sorted = [...charges].sort((a, b) => a.occurred_on.localeCompare(b.occurred_on))
  return dueDates.map((due, i) => {
    const charge = sorted[i]
    if (charge) return { due, status: 'paid', paidOn: charge.occurred_on, chargeId: charge.id }
    return { due, status: due < today ? 'overdue' : 'due', paidOn: null, chargeId: null }
  })
}

/** Income this month, grouped by where it came from, biggest first */
export function incomeSources(txs, convert) {
  const map = new Map()
  for (const t of txs) {
    if (t.type !== 'income') continue
    const v = convert(t.amount, t.currency, t.occurred_on)
    if (v == null) continue
    const name = t.merchant?.trim() || 'Other income'
    const s = map.get(name) ?? { name, amount: 0, count: 0 }
    s.amount += v
    s.count += 1
    map.set(name, s)
  }
  return [...map.values()].sort((a, b) => b.amount - a.amount)
}

/** Spending per category this month next to its budget (amounts already in one currency) */
export function categorySpending(txs, budgets, convert) {
  const spent = new Map()
  for (const t of txs) {
    if (t.type !== 'expense') continue
    const v = convert(t.amount, t.currency, t.occurred_on)
    if (v == null) continue
    spent.set(t.category_id, (spent.get(t.category_id) ?? 0) + v)
  }
  // Categories with a budget show up even before anything is spent in them
  for (const id of budgets.keys()) if (!spent.has(id)) spent.set(id, 0)
  return [...spent.entries()]
    .map(([categoryId, s]) => {
      const budget = categoryId ? (budgets.get(categoryId) ?? null) : null
      return { categoryId, spent: s, budget, left: budget == null ? null : budget - s }
    })
    .sort((a, b) => b.spent - a.spent || (b.budget ?? 0) - (a.budget ?? 0))
}

/** The four column totals. Left = income − spent − bills still to pay. */
export function boardTotals(income, unpaidCommitted, spent) {
  return { income, committed: unpaidCommitted, spent, left: income - spent - unpaidCommitted }
}
