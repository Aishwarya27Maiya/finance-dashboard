// Tests for the dashboard sums. Run with: npm test
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { monthlyTotals } from '../src/features/analytics/calc.js'
import {
  balanceSeries,
  cashFlow,
  daysUntil,
  percentChange,
  savingsRate,
  spendingByCategory,
  totalsBetween,
} from '../src/features/dashboard/calc.js'

// 1 USD = 100 INR for easy sums; show everything in USD
const toUSD = (amount, currency) => (currency === 'USD' ? amount : amount / 100)
const tx = (occurred_on, type, amount, currency = 'USD', category_id = null) => ({
  occurred_on,
  type,
  amount,
  currency,
  category_id,
})

const sample = [
  tx('2026-12-01', 'income', 5000),
  tx('2026-12-02', 'expense', 1200, 'USD', 'rent'),
  tx('2026-12-02', 'expense', 50000, 'INR', 'travel'), // = $500
  tx('2026-12-03', 'transfer', 1000), // never counted
  tx('2026-11-15', 'expense', 900, 'USD', 'rent'),
  tx('2026-11-01', 'income', 4000),
]

test('month totals convert currencies and skip transfers', () => {
  const t = totalsBetween(sample, '2026-12-01', '2026-12-31', toUSD)
  assert.deepEqual(t, { income: 5000, spent: 1700, missingRate: false })
})

test('missing exchange rate is flagged, not guessed', () => {
  const t = totalsBetween(sample, '2026-12-01', '2026-12-31', (a, c) => (c === 'USD' ? a : null))
  assert.equal(t.spent, 1200)
  assert.equal(t.missingRate, true)
})

test('percent change and savings rate', () => {
  assert.equal(percentChange(1700, 900)?.toFixed(1), '88.9')
  assert.equal(percentChange(10, 0), null)
  assert.equal(savingsRate(5000, 1700), 66)
  assert.equal(savingsRate(0, 100), null)
})

test('cash flow: 12 months always has 12 points, ending on the chosen month', () => {
  const points = cashFlow(sample, '12m', '2026-12-31', toUSD)
  assert.equal(points.length, 12)
  assert.equal(points[0].key, '2026-01')
  assert.equal(points[11].key, '2026-12')
  assert.deepEqual([points[10].income, points[10].spent], [4000, 900])
  assert.deepEqual([points[11].income, points[11].spent], [5000, 1700])
})

test('cash flow: 7 days are consecutive and include empty days', () => {
  const points = cashFlow(sample, '7d', '2026-12-03', toUSD)
  assert.deepEqual(
    points.map((p) => p.key),
    ['2026-11-27', '2026-11-28', '2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03'],
  )
  assert.equal(points[5].spent, 1700)
  assert.equal(points[6].spent, 0, 'the transfer on Dec 3 is not spending')
})

test('spending by category: largest first, extra ones folded together', () => {
  const name = (id) => ({ rent: 'Rent', travel: 'Travel' })[id] ?? '?'
  const list = spendingByCategory(sample, '2026-12-01', '2026-12-31', toUSD, name)
  assert.deepEqual(
    list.map((c) => [c.name, c.amount, Math.round(c.share)]),
    [
      ['Rent', 1200, 71],
      ['Travel', 500, 29],
    ],
  )
  const many = Array.from({ length: 9 }, (_, i) => tx('2026-12-05', 'expense', 10 + i, 'USD', `c${i}`))
  const folded = spendingByCategory(many, '2026-12-01', '2026-12-31', toUSD, (id) => id ?? '', 6)
  assert.equal(folded.length, 6)
  assert.equal(folded.at(-1).name, 'Everything else')
  assert.equal(folded.at(-1).amount, 10 + 11 + 12 + 13)
})

test('days until a date', () => {
  assert.equal(daysUntil('2026-12-05', '2026-12-03'), 2)
  assert.equal(daysUntil('2026-12-01', '2026-12-03'), -2)
  assert.equal(daysUntil('2027-01-01', '2026-12-31'), 1)
})

test('stale due dates roll forward to the next one', async () => {
  const { nextDue } = await import('../src/features/dashboard/calc.js')
  assert.equal(nextDue('2026-11-05', 'monthly', '2026-12-03'), '2026-12-05')
  assert.equal(nextDue('2026-12-10', 'monthly', '2026-12-03'), '2026-12-10', 'future dates stay')
  assert.equal(nextDue('2026-01-31', 'monthly', '2026-02-10'), '2026-02-28', 'short months')
  assert.equal(nextDue('2025-12-01', 'yearly', '2026-12-03'), '2027-12-01', 'Dec 1 2026 has passed')
  assert.equal(nextDue('2026-11-28', 'weekly', '2026-12-03'), '2026-12-05')
})

test('category colours stay with the category and never repeat in one chart', async () => {
  const { colorSlots } = await import('../src/features/dashboard/calc.js')
  const all = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']
  const one = colorSlots(['c', 'a'], all)
  assert.equal(one.get('a'), 1)
  assert.equal(one.get('c'), 3)
  // 'g' would share slot 1 with 'a', so it moves to the next free slot
  const two = colorSlots(['a', 'g', 'b'], all)
  assert.deepEqual([two.get('a'), two.get('g'), two.get('b')], [1, 2, 3])
})

test('an unfinished month is marked "so far" on the 12-month chart', async () => {
  const { cashFlow } = await import('../src/features/dashboard/calc.js')
  const midMonth = cashFlow([], '12m', '2026-12-03', (a) => a)
  assert.equal(midMonth.at(-1)?.partial, true)
  assert.equal(midMonth.at(-1)?.fullLabel, 'December 2026 (so far)')
  assert.equal(midMonth.at(-2)?.partial, undefined)
  const monthEnd = cashFlow([], '12m', '2026-11-30', (a) => a)
  assert.equal(monthEnd.at(-1)?.partial, undefined)
})

test('balanceSeries works month-end balances backwards from today', () => {
  const rows = [
    { income: 1000, spent: 400 },
    { income: 500, spent: 800 },
    { income: 2000, spent: 500 },
  ]
  // Today 5000; last month ended 5000 − 1500; the one before that 3500 + 300
  assert.deepEqual(balanceSeries(5000, rows), [3800, 3500, 5000])
  assert.deepEqual(balanceSeries(100, []), [])
})

test('balance history counts card payments from an account not tracked here', () => {
  const rows = monthlyTotals(
    [
      // The card was paid off from a bank you haven't added: the card's debt went down by 500
      {
        type: 'transfer',
        amount: 500,
        currency: 'USD',
        occurred_on: '2026-11-05',
        account_id: null,
        transfer_account_id: 'card',
      },
      // Between two tracked accounts: no change to the total
      {
        type: 'transfer',
        amount: 200,
        currency: 'USD',
        occurred_on: '2026-11-06',
        account_id: 'a',
        transfer_account_id: 'b',
      },
      { type: 'expense', amount: 100, currency: 'USD', occurred_on: '2026-11-07', account_id: 'card' },
    ],
    ['2026-10', '2026-11'],
    (v) => v,
  )
  assert.equal(rows[1].income, 0)
  assert.equal(rows[1].spent, 100)
  assert.equal(rows[1].outside, 500)
  // 1,000 now; November added 500 and spent 100, so October ended at 600
  assert.deepEqual(balanceSeries(1000, rows), [600, 1000])
})

test('"Everything else" lists the categories folded into it, so it can be picked', async () => {
  const { spendingByCategory } = await import('../src/features/dashboard/calc.js')
  const txs = ['a', 'b', 'c', 'd', 'e', 'f', 'g', null].map((c, i) => ({
    type: 'expense',
    occurred_on: '2026-11-10',
    amount: 100 - i * 10,
    currency: 'USD',
    category_id: c,
  }))
  const list = spendingByCategory(
    txs,
    '2026-11-01',
    '2026-11-30',
    (v) => v,
    (id) => id,
  )
  const rest = list.at(-1)
  assert.equal(rest.id, 'rest')
  assert.deepEqual(rest.ids, ['f', 'g', 'none'])
  assert.equal(rest.amount, 50 + 40 + 30)
})
