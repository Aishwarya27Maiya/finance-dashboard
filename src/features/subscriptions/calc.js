/*
  The sums behind the Subscriptions & bills page. Plain functions with no React
  or Supabase, tested in tests/subscriptions.test.js.
*/
import { merchantKey } from '../import/parse.js'

export const defaultGroups = [
  'Housing',
  'Utilities',
  'Entertainment',
  'AI tools',
  'Shopping',
  'Software',
  'Insurance',
  'Other',
]

export const frequencyLabels = {
  weekly: 'Weekly',
  monthly: 'Monthly',
  quarterly: 'Every 3 months',
  yearly: 'Yearly',
}

/** What a bill costs per month on average: a $120 yearly plan is $10 a month */
export function monthlyCost(amount, frequency) {
  if (frequency === 'weekly') return (amount * 52) / 12
  if (frequency === 'quarterly') return amount / 3
  if (frequency === 'yearly') return amount / 12
  return amount
}

/**
 * Past charges for a bill, oldest first. A charge counts when it's linked to the
 * bill, or when its merchant contains the bill's first word and the amount is
 * close (within 30%, so a price rise still counts). "Netflix" matches "NETFLIX.COM".
 */
export function chargesFor(bill, txs) {
  const firstWord = merchantKey(bill.name).split(' ')[0]
  return txs
    .filter((t) => {
      if (t.type !== 'expense') return false
      if (t.bill_id) return t.bill_id === bill.id
      if (!firstWord || firstWord.length < 3 || !t.merchant || t.currency !== bill.currency) return false
      const words = merchantKey(t.merchant).split(' ')
      return words.includes(firstWord) && Math.abs(t.amount - bill.amount) <= bill.amount * 0.3
    })
    .sort((a, b) => a.occurred_on.localeCompare(b.occurred_on))
}

/**
 * A price rise: the latest charge costs more than the one before the price changed,
 * and the change happened in the last `withinDays` days.
 */
export function priceRise(charges, today, withinDays = 120) {
  if (charges.length < 2) return null
  const latest = charges[charges.length - 1]
  let i = charges.length - 2
  while (i >= 0 && Math.abs(charges[i].amount - latest.amount) < 0.005) i--
  if (i < 0) return null
  const before = charges[i]
  if (latest.amount <= before.amount) return null
  const since = charges[i + 1].occurred_on
  if (daysBetween(since, today) > withinDays) return null
  return { from: before.amount, to: latest.amount, since }
}

/** The next `days` days starting today, with what renews on each (amounts already converted) */
export function renewalDays(items, today, days = 30) {
  const list = []
  for (let i = 0; i < days; i++) list.push({ date: addDays(today, i), items: [], total: 0 })
  for (const item of items) {
    const offset = daysBetween(today, item.due)
    if (offset < 0 || offset >= days) continue
    list[offset].items.push({ id: item.id, name: item.name, amount: item.amount })
    list[offset].total += item.amount
  }
  return list
}

/** Total of bill charges per month for the 12 months ending with `end`'s month */
export function monthlyHistory(charges, end, convert) {
  const [ey, em] = end.split('-').map(Number)
  const months = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(ey, em - 12 + i, 1)
    return {
      key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`,
      label: d.toLocaleDateString('en-US', { month: 'short' }),
      fullLabel: d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
      total: 0,
    }
  })
  const byKey = new Map(months.map((m) => [m.key, m]))
  const seen = new Set()
  for (const c of charges) {
    if (seen.has(c)) continue // a charge matched to two bills is counted once
    seen.add(c)
    const month = byKey.get(c.occurred_on.slice(0, 7))
    const v = month ? convert(c.amount, c.currency, c.occurred_on) : null
    if (month && v != null) month.total += v
  }
  return months
}

function daysBetween(a, b) {
  const [ay, am, ad] = a.split('-').map(Number)
  const [by, bm, bd] = b.split('-').map(Number)
  return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / 86_400_000)
}

function addDays(iso, n) {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10)
}
