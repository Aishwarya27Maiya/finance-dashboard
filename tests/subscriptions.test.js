// Tests for the Subscriptions & bills sums. Run with: npm test
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { chargesFor, monthlyCost, monthlyHistory, priceRise, renewalDays } from '../src/features/subscriptions/calc.js'

const tx = (id, occurred_on, amount, merchant, bill_id = null) => ({
  id,
  occurred_on,
  type: 'expense',
  amount,
  currency: 'USD',
  merchant,
  bill_id,
})

test('monthly cost of each frequency', () => {
  assert.equal(monthlyCost(120, 'yearly'), 10)
  assert.equal(monthlyCost(30, 'quarterly'), 10)
  assert.equal(monthlyCost(15, 'monthly'), 15)
  assert.equal(Math.round(monthlyCost(10, 'weekly') * 100) / 100, 43.33)
})

test('charges are matched by link or by merchant name and a close amount', () => {
  const bill = { id: 'b1', name: 'Netflix', amount: 17.99, currency: 'USD' }
  const txs = [
    tx('1', '2026-10-06', 15.49, 'NETFLIX.COM'),
    tx('2', '2026-11-06', 17.99, 'Netflix', 'b1'),
    tx('3', '2026-11-10', 120, 'NETFLIX gift cards'), // too far from the price
    tx('4', '2026-11-12', 17.99, 'Spotify'), // different merchant
    tx('5', '2026-11-20', 17.99, 'Netflix', 'other-bill'), // linked to another bill
  ]
  assert.deepEqual(
    chargesFor(bill, txs).map((t) => t.id),
    ['1', '2'],
  )
})

test('price rise is found when the latest charge costs more', () => {
  const charges = [
    { occurred_on: '2026-07-12', amount: 10.99 },
    { occurred_on: '2026-08-12', amount: 10.99 },
    { occurred_on: '2026-09-12', amount: 11.99 },
    { occurred_on: '2026-10-12', amount: 11.99 },
  ]
  assert.deepEqual(priceRise(charges, '2026-12-03'), { from: 10.99, to: 11.99, since: '2026-09-12' })
  // Too long ago to mention
  assert.equal(priceRise(charges, '2027-06-01'), null)
  // A price drop or no change isn't a rise
  assert.equal(priceRise([...charges, { occurred_on: '2026-11-12', amount: 9.99 }], '2026-12-03'), null)
  assert.equal(priceRise(charges.slice(0, 2), '2026-12-03'), null)
})

test('renewal days put each item on its day and add them up', () => {
  const days = renewalDays(
    [
      { id: 'a', name: 'A', due: '2026-12-03', amount: 5 },
      { id: 'b', name: 'B', due: '2026-12-05', amount: 7 },
      { id: 'c', name: 'C', due: '2026-12-05', amount: 3 },
      { id: 'd', name: 'D', due: '2027-01-10', amount: 9 }, // past 30 days
    ],
    '2026-12-03',
  )
  assert.equal(days.length, 30)
  assert.equal(days[0].total, 5)
  assert.equal(days[2].date, '2026-12-05')
  assert.equal(days[2].total, 10)
  assert.equal(
    days.reduce((s, d) => s + d.items.length, 0),
    3,
  )
})

test('monthly history covers 12 months and counts a charge once', () => {
  const charge = { occurred_on: '2026-11-06', amount: 20, currency: 'USD' }
  const months = monthlyHistory(
    [charge, charge, { occurred_on: '2025-11-30', amount: 99, currency: 'USD' }],
    '2026-12-03',
    (a) => a,
  )
  assert.equal(months.length, 12)
  assert.equal(months[0].key, '2026-01')
  assert.equal(months.at(-1)?.key, '2026-12')
  assert.equal(months.find((m) => m.key === '2026-11')?.total, 20)
})
