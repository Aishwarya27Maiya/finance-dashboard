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

/** "ROBINHOOD DES:Funds ID:5512" → "Robinhood", "VANGUARD BUY INVESTMENT 0042" → "Vanguard Buy Investment" */
export function destinationOf(merchant) {
  if (!merchant) return 'Investment'
  if (/robinhood/i.test(merchant)) return 'Robinhood'
  const words = merchant
    .split(/[^a-z&]+/i)
    .filter((w) => w.length > 1 && !/^(des|id|indn|co|ppd|ach|web|online|transfer|payment|pmt)$/i.test(w))
    .slice(0, 3)
  if (!words.length) return 'Investment'
  return words.map((w) => w[0].toUpperCase() + w.slice(1).toLowerCase()).join(' ')
}

/**
 * Transactions filed under your Investment category, as entries like the ones you
 * add by hand. Money going in (out of your bank to Robinhood) adds; money coming
 * back out (from Robinhood to your bank) is negative, so the totals show what's
 * still put away. Each keeps its date (`on`) and `fromTransaction: true`, so the
 * page can show where it came from and not offer to edit it there.
 */
export function entriesFromTransactions(txs, categoryIds) {
  const ids = new Set(categoryIds.filter(Boolean))
  return txs
    .filter((t) => t.category_id && ids.has(t.category_id))
    .map((t) => {
      const cameBack = t.type === 'income' || (t.type === 'transfer' && t.account_id == null)
      return {
        id: `tx-${t.id}`,
        month: `${t.occurred_on.slice(0, 7)}-01`,
        on: t.occurred_on,
        amount: cameBack ? -t.amount : t.amount,
        currency: t.currency,
        destination: destinationOf(t.merchant),
        note: cameBack ? 'Taken out' : null,
        fromTransaction: true,
      }
    })
}

/** One row per year, from your first entry's year to `lastYear`, shaped like monthlySeries() rows */
export function yearlySeries(entries, lastYear, destinations) {
  if (entries.length === 0) return []
  const first = Number(entries.reduce((min, e) => (e.month < min ? e.month : min), entries[0].month).slice(0, 4))
  const rows = []
  for (let y = Math.min(first, Number(lastYear)); y <= Number(lastYear); y++) {
    const row = { key: String(y), label: String(y), fullLabel: String(y), total: 0 }
    for (const d of destinations) row[d] = 0
    rows.push(row)
  }
  const byKey = new Map(rows.map((r) => [r.key, r]))
  for (const e of entries) {
    const row = byKey.get(e.month.slice(0, 4))
    if (!row) continue
    const d = destinations.includes(e.destination) ? e.destination : 'Other'
    row[d] = (row[d] ?? 0) + e.amountShown
    row.total += e.amountShown
  }
  return rows
}

/** Every year (newest first) with the amount for each of its 12 months and the year's total */
export function yearByMonth(entries) {
  const years = new Map()
  for (const e of entries) {
    const y = e.month.slice(0, 4)
    if (!years.has(y)) years.set(y, { year: y, months: Array(12).fill(0), total: 0 })
    const row = years.get(y)
    row.months[Number(e.month.slice(5, 7)) - 1] += e.amountShown
    row.total += e.amountShown
  }
  return [...years.values()].sort((a, b) => b.year.localeCompare(a.year))
}
