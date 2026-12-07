/*
  The sums behind the Investments page. Plain functions with no React or Supabase,
  tested in tests/investments.test.js.

  An entry is one amount for one month, e.g. "$500 into the 401(k) in March".
  `month` is the first day of the month ("2026-03-01"). Amounts are converted
  with `convert(amount, currency, date)` at the rate of that first day.
*/

const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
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

/** "2026-12" → "2026-09" with by = -3 */
export function shiftMonthKey(key, by) {
  const [y, m] = key.split('-').map(Number)
  const total = y * 12 + (m - 1) + by
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}`
}

/** Where your money goes, biggest total first. More than `max` places: the rest are "Other". */
export function topDestinations(entries, max = 7) {
  const totals = new Map()
  for (const e of entries) totals.set(e.destination, (totals.get(e.destination) ?? 0) + e.amountShown)
  const sorted = [...totals.entries()].sort((a, b) => b[1] - a[1]).map(([name]) => name)
  return sorted.length <= max ? sorted : [...sorted.slice(0, max - 1), 'Other']
}

/** Adds `amountShown` (in the display currency) to each entry; entries without a rate are left out */
export function withShownAmounts(entries, convert) {
  const out = []
  let missingRate = false
  for (const e of entries) {
    const v = convert(e.amount, e.currency, e.month)
    if (v == null) missingRate = true
    else out.push({ ...e, amountShown: v })
  }
  return { entries: out, missingRate }
}

/**
 * One row per month, from `count` months before `lastMonth` up to it, each with
 * the total and the amount per destination. Months with nothing are zero, so the chart has no gaps.
 */
export function monthlySeries(entries, lastMonth, count, destinations) {
  const rows = []
  for (let i = count - 1; i >= 0; i--) {
    const key = shiftMonthKey(lastMonth, -i)
    const m = Number(key.slice(5, 7)) - 1
    const row = { key, label: monthNames[m], fullLabel: `${longNames[m]} ${key.slice(0, 4)}`, total: 0 }
    for (const d of destinations) row[d] = 0
    rows.push(row)
  }
  const byKey = new Map(rows.map((r) => [r.key, r]))
  for (const e of entries) {
    const row = byKey.get(e.month.slice(0, 7))
    if (!row) continue
    const d = destinations.includes(e.destination) ? e.destination : 'Other'
    row[d] = (row[d] ?? 0) + e.amountShown
    row.total += e.amountShown
  }
  return rows
}

/** Everything put in so far, month by month, from your first entry to `lastMonth` */
export function runningTotal(entries, lastMonth) {
  if (entries.length === 0) return []
  const first = entries.reduce((min, e) => (e.month < min ? e.month : min), entries[0].month).slice(0, 7)
  const perMonth = new Map()
  for (const e of entries) {
    const k = e.month.slice(0, 7)
    perMonth.set(k, (perMonth.get(k) ?? 0) + e.amountShown)
  }
  const rows = []
  let sum = 0
  for (let key = first; key <= lastMonth; key = shiftMonthKey(key, 1)) {
    sum += perMonth.get(key) ?? 0
    const m = Number(key.slice(5, 7)) - 1
    rows.push({
      key,
      label: `${monthNames[m]} ’${key.slice(2, 4)}`,
      fullLabel: `${longNames[m]} ${key.slice(0, 4)}`,
      total: sum,
    })
  }
  return rows
}

/** Totals for the summary row */
export function investmentTotals(entries, thisMonth) {
  const year = thisMonth.slice(0, 4)
  const yearAgo = shiftMonthKey(thisMonth, -11)
  let month = 0
  let ytd = 0
  let all = 0
  let last12 = 0
  for (const e of entries) {
    const k = e.month.slice(0, 7)
    all += e.amountShown
    if (k === thisMonth) month += e.amountShown
    if (k.startsWith(year) && k <= thisMonth) ytd += e.amountShown
    if (k >= yearAgo && k <= thisMonth) last12 += e.amountShown
  }
  return { month, ytd, all, averageLast12: last12 / 12 }
}
