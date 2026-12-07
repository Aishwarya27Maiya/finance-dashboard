import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildSampleData } from '../src/features/sample/generate.js'

const categories = Object.fromEntries(
  [
    'Salary',
    'Freelance',
    'Interest & dividends',
    'Bills & Utilities',
    'Groceries',
    'Food & Drink',
    'Transport',
    'Gas',
    'Shopping',
    'Subscriptions',
    'Personal',
    'Travel',
    'Gifts & Donations',
    'Other',
  ].map((n) => [n, `cat-${n}`]),
)
let n = 0
const data = buildSampleData('2026-12-03', categories, () => `id-${++n}`)

test('every row is marked as sample data', () => {
  for (const rows of Object.values(data)) for (const r of rows) assert.equal(r.is_sample, true)
})

test('nothing is dated after today, and it covers about a year', () => {
  const dates = data.transactions.map((t) => t.occurred_on)
  assert.ok(dates.every((d) => d <= '2026-12-03'))
  assert.ok(dates[0] <= '2025-12-31')
  assert.ok(data.transactions.length > 300)
})

test('rows obey the database rules', () => {
  for (const t of data.transactions) {
    assert.ok(t.amount > 0, 'amount must be positive')
    if (t.type !== 'transfer') assert.equal(t.transfer_account_id, null)
    else assert.equal(t.category_id, null)
  }
  for (const b of data.budgets) assert.match(b.month, /-01$/)
  for (const i of data.investments) assert.match(i.month, /-01$/)
  for (const a of data.accounts) if (a.last4) assert.match(a.last4, /^\d{4}$/)
})

test('links only point at rows that are in the sample data', () => {
  const accounts = new Set(data.accounts.map((a) => a.id))
  const bills = new Set(data.bills.map((b) => b.id))
  const trips = new Set(data.trips.map((t) => t.id))
  for (const t of data.transactions) {
    assert.ok(accounts.has(t.account_id))
    if (t.transfer_account_id) assert.ok(accounts.has(t.transfer_account_id))
    if (t.bill_id) assert.ok(bills.has(t.bill_id))
    if (t.trip_id) assert.ok(trips.has(t.trip_id))
  }
})

test('every bill has a next due date after today', () => {
  for (const b of data.bills) assert.ok(b.next_due_on > '2026-12-03', `${b.name} ${b.next_due_on}`)
})

test('the trip month spends clearly more than a normal month', () => {
  const inr = (t) => (t.currency === 'INR' ? 1 / 85 : 1) * t.amount
  const spent = (month) =>
    data.transactions
      .filter((t) => t.type === 'expense' && t.occurred_on.startsWith(month))
      .reduce((s, t) => s + inr(t), 0)
  assert.ok(spent('2026-10') > spent('2026-08') * 1.5)
})

test('the same day gives the same data', () => {
  let m = 0
  const again = buildSampleData('2026-12-03', categories, () => `id-${++m}`)
  assert.deepEqual(again, data)
})
