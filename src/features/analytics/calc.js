/*
  The sums behind Analytics and the Monthly review. Plain functions with no
  React or Supabase, tested in tests/analytics.test.js.

  Every function takes `convert(amount, currency, date)`, which returns the
  amount in the currency picked in the top bar (or null when no rate is known).
  Transfers between your own accounts are never income or spending.
*/
import { merchantKey } from '../import/parse.js'

const shortNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const longNames = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]

/** "2026-12" moved by `by` months */
export function shiftKey(key, by) {
  const [y, m] = key.split('-').map(Number)
  const total = y * 12 + (m - 1) + by
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}`
}

/** `count` month keys ending with `last`, oldest first */
export function monthKeys(last, count) {
  return Array.from({ length: count }, (_, i) => shiftKey(last, i - count + 1))
}

export function monthLabel(key, style = 'short') {
  const m = Number(key.slice(5, 7)) - 1
  return style === 'short' ? shortNames[m] : `${longNames[m]} ${key.slice(0, 4)}`
}

export function median(values) {
  if (values.length === 0) return 0
  const s = [...values].sort((a, b) => a - b)
  const mid = s.length >> 1
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2
}

/**
 * What a usual month costs: the median (middle) month with any spending, so
 * one expensive month can't drag "usual" up and hide itself.
 * `partialKey`, a month that isn't over yet, is left out. Null with under 3 months.
 */
export function usualMonth(rows, partialKey = null) {
  const spent = rows.filter((r) => r.spent > 0 && r.key !== partialKey).map((r) => r.spent)
  if (spent.length < 3) return null
  const m = median(spent)
  return m > 0 ? m : null
}

/** Money in and out for each month in `keys`, including how much of the spending was on trips */
export function monthlyTotals(txs, keys, convert) {
  const rows = new Map(
    keys.map((k) => [
      k,
      {
        key: k,
        label: monthLabel(k),
        fullLabel: monthLabel(k, 'long'),
        income: 0,
        spent: 0,
        onTrips: 0,
        // Transfers to or from an account not tracked here (e.g. a card paid from a bank you
        // haven't added): not income or spending, but they do change your total balance
        outside: 0,
      },
    ]),
  )
  for (const t of txs) {
    if (t.type === 'transfer') {
      const oneSided = !t.account_id !== !t.transfer_account_id
      const row = oneSided && rows.get(t.occurred_on.slice(0, 7))
      const v = row && convert(t.amount, t.currency, t.occurred_on)
      if (v != null && row) row.outside += t.account_id ? -v : v
      continue
    }
    const row = rows.get(t.occurred_on.slice(0, 7))
    if (!row) continue
    const v = convert(t.amount, t.currency, t.occurred_on)
    if (v == null) continue
    if (t.type === 'income') row.income += v
    else {
      row.spent += v
      if (t.trip_id) row.onTrips += v
    }
  }
  return [...rows.values()]
}

/** Spending per category per month: Map month → Map categoryId → amount */
function categoryByMonth(txs, convert, skipTrips) {
  const out = new Map()
  for (const t of txs) {
    if (t.type !== 'expense' || (skipTrips && t.trip_id)) continue
    const v = convert(t.amount, t.currency, t.occurred_on)
    if (v == null) continue
    const k = t.occurred_on.slice(0, 7)
    if (!out.has(k)) out.set(k, new Map())
    const m = out.get(k)
    m.set(t.category_id ?? null, (m.get(t.category_id ?? null) ?? 0) + v)
  }
  return out
}

/**
 * Months that cost well more than usual, each with the reasons.
 *
 * "Usual" is the median month in `rows` (see usualMonth). A month is a spike
 * when it spent at least `threshold` times the usual amount (30% more).
 * `partialKey` is a month that isn't over yet: it's left out of "usual",
 * but can still be a spike if it already spent a lot.
 *
 * Reasons, biggest first:
 * - each trip with spending that month, and
 * - categories (outside trips) that cost more than their own usual month,
 *   with the largest purchase as an example.
 */
export function findSpikes(rows, txs, convert, { nameOf, tripName, threshold = 1.3, partialKey = null } = {}) {
  const usual = usualMonth(rows, partialKey)
  if (usual == null) return []

  const keys = rows.filter((r) => r.key !== partialKey).map((r) => r.key)
  const byCat = categoryByMonth(txs, convert, true)
  const categories = new Set()
  for (const m of byCat.values()) for (const id of m.keys()) categories.add(id)
  const usualFor = new Map([...categories].map((id) => [id, median(keys.map((k) => byCat.get(k)?.get(id) ?? 0))]))

  const spikes = []
  for (const r of rows) {
    if (r.spent < usual * threshold) continue
    const inMonth = txs.filter((t) => t.type === 'expense' && t.occurred_on.startsWith(r.key))
    const reasons = []

    // Trips
    const trips = new Map()
    for (const t of inMonth) {
      if (!t.trip_id) continue
      const v = convert(t.amount, t.currency, t.occurred_on)
      if (v != null) trips.set(t.trip_id, (trips.get(t.trip_id) ?? 0) + v)
    }
    for (const [id, amount] of trips)
      reasons.push({ kind: 'trip', id, name: tripName?.(id) ?? 'A trip', amount, extra: amount })

    // Categories that cost more than usual
    for (const [id, amount] of byCat.get(r.key) ?? []) {
      const extra = amount - (usualFor.get(id) ?? 0)
      if (extra <= usual * 0.05) continue // ignore small wobbles
      const biggest = inMonth
        .filter((t) => !t.trip_id && (t.category_id ?? null) === id)
        .sort(
          (a, b) =>
            (convert(b.amount, b.currency, b.occurred_on) ?? 0) - (convert(a.amount, a.currency, a.occurred_on) ?? 0),
        )[0]
      reasons.push({
        kind: 'category',
        id,
        name: nameOf?.(id) ?? 'Uncategorised',
        amount,
        extra,
        example: biggest ?? null,
      })
    }

    reasons.sort((a, b) => b.extra - a.extra)
    spikes.push({
      key: r.key,
      label: r.fullLabel,
      spent: r.spent,
      usual,
      extra: r.spent - usual,
      reasons: reasons.slice(0, 4),
    })
  }
  return spikes
}

/** Where you spent the most between two dates, by merchant (similar names are combined) */
export function topMerchants(txs, from, to, convert, limit = 8) {
  const map = new Map()
  for (const t of txs) {
    if (t.type !== 'expense' || t.occurred_on < from || t.occurred_on > to || !t.merchant) continue
    const v = convert(t.amount, t.currency, t.occurred_on)
    if (v == null) continue
    const key = merchantKey(t.merchant) || t.merchant.toLowerCase()
    const m = map.get(key) ?? { name: t.merchant.trim(), amount: 0, count: 0 }
    m.amount += v
    m.count += 1
    map.set(key, m)
  }
  return [...map.values()].sort((a, b) => b.amount - a.amount).slice(0, limit)
}

/**
 * Spending in each month of `year` next to the same month a year earlier.
 * Months after `lastKey` (still to come) are null, so the line stops there.
 * Last-year months with nothing recorded are null too, so they aren't drawn as $0.
 */
export function yearOverYear(txs, year, lastKey, convert) {
  const keysThis = Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, '0')}`)
  const keysLast = keysThis.map((k) => shiftKey(k, -12))
  const thisRows = monthlyTotals(txs, keysThis, convert)
  const lastRows = monthlyTotals(txs, keysLast, convert)
  return keysThis.map((k, i) => ({
    key: k,
    label: shortNames[i],
    thisYear: k <= lastKey ? thisRows[i].spent : null,
    lastYear: lastRows[i].spent || null,
  }))
}

/**
 * Totals over the months that have spending in both years, so a year you only
 * started recording in December isn't compared month-for-month with a full one.
 */
export function comparableYearTotals(rows) {
  const both = rows.filter((r) => r.thisYear != null && r.lastYear != null)
  return {
    months: both.length,
    thisYear: both.reduce((s, r) => s + r.thisYear, 0),
    lastYear: both.reduce((s, r) => s + r.lastYear, 0),
  }
}

/** How each category changed between two months, biggest change first */
export function categoryChanges(txs, month, before, convert, nameOf) {
  const byCat = categoryByMonth(txs, convert, false)
  const now = byCat.get(month) ?? new Map()
  const prev = byCat.get(before) ?? new Map()
  const ids = new Set([...now.keys(), ...prev.keys()])
  return [...ids]
    .map((id) => {
      const a = now.get(id) ?? 0
      const b = prev.get(id) ?? 0
      return { id, name: nameOf(id), now: a, before: b, change: a - b }
    })
    .sort((x, y) => Math.abs(y.change) - Math.abs(x.change))
}

/** The largest single purchases in a month */
export function biggestExpenses(txs, month, convert, limit = 3) {
  return txs
    .filter((t) => t.type === 'expense' && t.occurred_on.startsWith(month))
    .map((t) => ({ tx: t, shown: convert(t.amount, t.currency, t.occurred_on) }))
    .filter((x) => x.shown != null)
    .sort((a, b) => b.shown - a.shown)
    .slice(0, limit)
}

/** Spending on each trip within one month (a trip can cross two months) */
export function tripSpendingIn(txs, month, convert) {
  const map = new Map()
  for (const t of txs) {
    if (t.type !== 'expense' || !t.trip_id || !t.occurred_on.startsWith(month)) continue
    const v = convert(t.amount, t.currency, t.occurred_on)
    if (v == null) continue
    const s = map.get(t.trip_id) ?? { id: t.trip_id, amount: 0, count: 0 }
    s.amount += v
    s.count += 1
    map.set(t.trip_id, s)
  }
  return [...map.values()].sort((a, b) => b.amount - a.amount)
}
