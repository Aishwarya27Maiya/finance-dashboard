/*
  The sums behind the dashboard. Plain functions with no React or Supabase,
  so they can be tested on their own (tests/dashboard.test.js).

  Every function takes `convert`, which turns an amount into the currency
  shown in the top bar (or null when no exchange rate is known).
  Transfers between your own accounts are never counted as money in or out.
*/

export function totalsBetween(txs, from, to, convert) {
  let income = 0
  let spent = 0
  let missingRate = false
  for (const t of txs) {
    if (t.type === 'transfer' || t.occurred_on < from || t.occurred_on > to) continue
    const v = convert(t.amount, t.currency, t.occurred_on)
    if (v == null) {
      missingRate = true
      continue
    }
    if (t.type === 'income') income += v
    else spent += v
  }
  return { income, spent, missingRate }
}

/** Percentage change from `before` to `now`; null when there's nothing to compare with */
export function percentChange(now, before) {
  if (before === 0) return null
  return ((now - before) / Math.abs(before)) * 100
}

/** Share of income not spent, as a percentage; null with no income */
export function savingsRate(income, spent) {
  if (income <= 0) return null
  return ((income - spent) / income) * 100
}

/**
 * Balance at the end of each month, worked backwards from today's balance:
 * the month before ends lower by whatever the later month kept (money in − money out).
 * `rows` are oldest first, each with `income` and `spent`; the last one is the month ending today.
 * Transfers between your own accounts don't change the total, so they're left out.
 */
export function balanceSeries(current, rows) {
  const out = new Array(rows.length)
  let balance = current
  for (let i = rows.length - 1; i >= 0; i--) {
    out[i] = balance
    balance -= rows[i].income - rows[i].spent + (rows[i].outside ?? 0)
  }
  return out
}

function isoDay(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/**
 * Money in and out per day (7 or 30 days) or per month (12 months), ending on `end`.
 * Days and months with nothing in them are still included as zero, so the chart has no gaps.
 */
export function cashFlow(txs, range, end, convert) {
  const [ey, em, ed] = end.split('-').map(Number)
  const points = []

  if (range === '12m') {
    for (let i = 11; i >= 0; i--) {
      const d = new Date(ey, em - 1 - i, 1)
      const key = isoDay(d).slice(0, 7)
      points.push({
        key,
        label: d.toLocaleDateString('en-US', { month: 'short' }),
        fullLabel: d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
        income: 0,
        spent: 0,
      })
    }
    // The last month is unfinished when `end` isn't its last day
    const last = points[points.length - 1]
    if (ed < new Date(ey, em, 0).getDate()) {
      last.partial = true
      last.fullLabel += ' (so far)'
    }
  } else {
    const days = range === '7d' ? 7 : 30
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(ey, em - 1, ed - i)
      points.push({
        key: isoDay(d),
        label: range === '7d' ? d.toLocaleDateString('en-US', { weekday: 'short' }) : String(d.getDate()),
        fullLabel: d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }),
        income: 0,
        spent: 0,
      })
    }
  }

  const byKey = new Map(points.map((p) => [p.key, p]))
  for (const t of txs) {
    if (t.type === 'transfer') continue
    const p = byKey.get(range === '12m' ? t.occurred_on.slice(0, 7) : t.occurred_on)
    if (!p) continue
    const v = convert(t.amount, t.currency, t.occurred_on)
    if (v == null) continue
    if (t.type === 'income') p.income += v
    else p.spent += v
  }
  return points
}

/**
 * Spending per category between two dates, largest first.
 * Beyond `limit` categories the rest are folded into "Everything else".
 */
export function spendingByCategory(txs, from, to, convert, nameOf, limit = 6) {
  const sums = new Map()
  let total = 0
  for (const t of txs) {
    if (t.type !== 'expense' || t.occurred_on < from || t.occurred_on > to) continue
    const v = convert(t.amount, t.currency, t.occurred_on)
    if (v == null) continue
    const id = t.category_id ?? 'none'
    sums.set(id, (sums.get(id) ?? 0) + v)
    total += v
  }
  if (total === 0) return []
  const sorted = [...sums.entries()].sort((a, b) => b[1] - a[1])
  const shown = sorted.length > limit ? sorted.slice(0, limit - 1) : sorted
  const rest = sorted.length > limit ? sorted.slice(limit - 1).reduce((s, [, v]) => s + v, 0) : 0
  const list = shown.map(([id, amount]) => ({
    id,
    name: id === 'none' ? 'Uncategorised' : nameOf(id),
    amount,
    share: (amount / total) * 100,
  }))
  if (rest > 0)
    list.push({
      id: 'rest',
      name: 'Everything else',
      amount: rest,
      share: (rest / total) * 100,
      ids: sorted.slice(limit - 1).map(([id]) => id), // the categories folded in, so it can be picked
    })
  return list
}

/** Days from `today` until `date` (negative when it has passed) */
export function daysUntil(date, today) {
  const [ay, am, ad] = today.split('-').map(Number)
  const [by, bm, bd] = date.split('-').map(Number)
  return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / 86_400_000)
}

/**
 * The next due date on or after today. Saved due dates go stale as time passes,
 * so a monthly bill last due on Nov 5 shows as due Dec 5.
 */
export function nextDue(date, frequency, today) {
  let current = date
  for (let i = 0; i < 1000 && current < today; i++) {
    const [y, m, d] = current.split('-').map(Number)
    if (frequency === 'weekly') {
      current = isoDay(new Date(y, m - 1, d + 7))
      continue
    }
    const months = frequency === 'monthly' ? 1 : frequency === 'quarterly' ? 3 : 12
    const lastDay = new Date(y, m - 1 + months + 1, 0).getDate()
    current = isoDay(new Date(y, m - 1 + months, Math.min(d, lastDay)))
  }
  return current
}

/**
 * Picks a colour slot (1–slots) for each category on the donut.
 * A category keeps the same colour from month to month: its slot comes from its
 * place in your category list. If two categories shown together would share a
 * colour, the later one moves to the next free slot.
 */
export function colorSlots(shownIds, allIds, slots = 6) {
  const result = new Map()
  const used = new Set()
  for (const id of shownIds) {
    const index = allIds.indexOf(id)
    let slot = index === -1 ? 0 : index % slots
    for (let i = 0; i < slots && used.has(slot); i++) slot = (slot + 1) % slots
    used.add(slot)
    result.set(id, slot + 1)
  }
  return result
}
