// Tests for the Analytics and Monthly review sums. Run with: npm test
import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  biggestExpenses,
  categoryChanges,
  comparableYearTotals,
  findSpikes,
  median,
  monthKeys,
  monthlyTotals,
  topMerchants,
  tripSpendingIn,
  usualMonth,
  yearOverYear,
} from '../src/features/analytics/calc.js'

const same = (a) => a
let n = 0
const tx = (occurred_on, amount, over = {}) => ({
  id: `t${n++}`,
  occurred_on,
  amount,
  currency: 'USD',
  type: 'expense',
  category_id: 'food',
  trip_id: null,
  merchant: 'Shop',
  ...over,
})
const names = { food: 'Groceries', gifts: 'Gifts', travel: 'Travel' }
const nameOf = (id) => names[id] ?? 'Uncategorised'

test('month keys run oldest first and cross years', () => {
  assert.deepEqual(monthKeys('2026-02', 4), ['2025-11', '2025-12', '2026-01', '2026-02'])
})

test('median is the middle value, so one big month does not move it much', () => {
  assert.equal(median([100, 110, 5000]), 110)
  assert.equal(median([1, 2, 3, 4]), 2.5)
  assert.equal(median([]), 0)
})

test('monthly totals count income, spending and trip spending; transfers are ignored', () => {
  const rows = monthlyTotals(
    [
      tx('2026-10-02', 100),
      tx('2026-10-03', 50, { trip_id: 'goa' }),
      tx('2026-10-05', 2000, { type: 'income' }),
      tx('2026-10-06', 999, { type: 'transfer' }),
    ],
    ['2026-09', '2026-10'],
    same,
  )
  assert.deepEqual(
    rows.map((r) => [r.key, r.income, r.spent, r.onTrips]),
    [
      ['2026-09', 0, 0, 0],
      ['2026-10', 2000, 150, 50],
    ],
  )
  assert.equal(rows[1].fullLabel, 'October 2026')
})

test('a spike is a month at least 25% above a usual month, explained by trips and categories', () => {
  const txs = []
  for (const m of ['01', '02', '03', '04', '05']) txs.push(tx(`2026-${m}-10`, 1000))
  // May also had a trip and an expensive gift
  txs.push(tx('2026-05-12', 600, { trip_id: 'goa', category_id: 'travel' }))
  txs.push(tx('2026-05-20', 400, { category_id: 'gifts', merchant: 'Tanishq' }))
  txs.push(tx('2026-05-21', 20, { category_id: 'gifts', merchant: 'Card shop' }))
  const rows = monthlyTotals(txs, monthKeys('2026-05', 5), same)
  const spikes = findSpikes(rows, txs, same, { nameOf, tripName: () => 'Goa' })

  assert.equal(spikes.length, 1)
  const [s] = spikes
  assert.equal(s.key, '2026-05')
  assert.equal(s.usual, 1000)
  assert.equal(s.extra, 1020)
  assert.deepEqual(
    s.reasons.map((r) => [r.kind, r.name, r.extra]),
    [
      ['trip', 'Goa', 600],
      ['category', 'Gifts', 420],
    ],
  )
  assert.equal(s.reasons[1].example.merchant, 'Tanishq')
})

test('no spikes with fewer than three months of data, or when months are even', () => {
  const two = [tx('2026-01-01', 100), tx('2026-02-01', 900)]
  assert.deepEqual(findSpikes(monthlyTotals(two, monthKeys('2026-02', 2), same), two, same), [])
  const even = ['01', '02', '03'].map((m) => tx(`2026-${m}-01`, 100))
  assert.deepEqual(findSpikes(monthlyTotals(even, monthKeys('2026-03', 3), same), even, same), [])
})

test('top merchants combine the same shop written differently', () => {
  const top = topMerchants(
    [
      tx('2026-10-01', 30, { merchant: 'WHOLE FOODS #123' }),
      tx('2026-10-02', 20, { merchant: 'Whole Foods' }),
      tx('2026-10-03', 40, { merchant: 'Target' }),
      tx('2026-11-01', 500, { merchant: 'Target' }), // outside the dates
    ],
    '2026-10-01',
    '2026-10-31',
    same,
  )
  assert.deepEqual(
    top.map((m) => [m.amount, m.count]),
    [
      [50, 2],
      [40, 1],
    ],
  )
})

test('year over year stops this year at the current month', () => {
  const rows = yearOverYear([tx('2025-03-01', 70), tx('2026-03-01', 90)], 2026, '2026-03', same)
  assert.equal(rows.length, 12)
  assert.deepEqual([rows[2].thisYear, rows[2].lastYear], [90, 70])
  assert.equal(rows[3].thisYear, null)
  assert.equal(rows[3].lastYear, null) // nothing recorded, so not drawn as $0
})

test('years are compared only over months recorded in both', () => {
  const rows = [
    { thisYear: 100, lastYear: null },
    { thisYear: 200, lastYear: 150 },
    { thisYear: null, lastYear: 999 },
  ]
  assert.deepEqual(comparableYearTotals(rows), { months: 1, thisYear: 200, lastYear: 150 })
})

test('category changes are sorted by size, either way', () => {
  const changes = categoryChanges(
    [tx('2026-10-01', 100), tx('2026-09-01', 300), tx('2026-10-02', 50, { category_id: 'gifts' })],
    '2026-10',
    '2026-09',
    same,
    nameOf,
  )
  assert.deepEqual(
    changes.map((c) => [c.name, c.change]),
    [
      ['Groceries', -200],
      ['Gifts', 50],
    ],
  )
})

test('biggest expenses and trip spending within one month', () => {
  const txs = [
    tx('2026-10-01', 10),
    tx('2026-10-02', 900, { trip_id: 'goa' }),
    tx('2026-10-03', 300),
    tx('2026-11-01', 5000, { trip_id: 'goa' }),
  ]
  assert.deepEqual(
    biggestExpenses(txs, '2026-10', same, 2).map((x) => x.shown),
    [900, 300],
  )
  assert.deepEqual(tripSpendingIn(txs, '2026-10', same), [{ id: 'goa', amount: 900, count: 1 }])
})

test('a month that is not over is left out of a usual month, but can still be a spike', () => {
  const rows = [
    { key: '2026-09', spent: 1000 },
    { key: '2026-10', spent: 1100 },
    { key: '2026-11', spent: 900 },
    { key: '2026-12', spent: 50 }, // three days in
  ]
  assert.equal(usualMonth(rows), 950)
  assert.equal(usualMonth(rows, '2026-12'), 1000)
  assert.equal(usualMonth(rows.slice(0, 2)), null)

  const early = [...rows.slice(0, 3), { key: '2026-12', spent: 1500 }]
  const txs = [tx('2026-12-02', 1500)]
  assert.deepEqual(
    findSpikes(early, txs, same, { nameOf, partialKey: '2026-12' }).map((s) => s.key),
    ['2026-12'],
  )
})
