// Tests for the Investments sums. Run with: npm test
import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  destinationOf,
  entriesFromTransactions,
  investmentTotals,
  monthlySeries,
  runningTotal,
  shiftMonthKey,
  topDestinations,
  withShownAmounts,
  yearByMonth,
  yearlySeries,
} from '../src/features/investments/calc.js'

const e = (month, amountShown, destination = '401(k)') => ({ month: `${month}-01`, amountShown, destination })

test('months move across years', () => {
  assert.equal(shiftMonthKey('2026-01', -1), '2025-12')
  assert.equal(shiftMonthKey('2026-12', 1), '2027-01')
  assert.equal(shiftMonthKey('2026-12', -11), '2026-01')
})

test('amounts are converted; ones without a rate are left out and flagged', () => {
  const rows = [
    { month: '2026-11-01', amount: 500, currency: 'USD' },
    { month: '2026-11-01', amount: 8400, currency: 'INR' },
  ]
  const toUsd = (a, c) => (c === 'USD' ? a : a / 84)
  assert.deepEqual(
    withShownAmounts(rows, toUsd).entries.map((r) => r.amountShown),
    [500, 100],
  )
  assert.equal(withShownAmounts(rows, (a, c) => (c === 'USD' ? a : null)).missingRate, true)
})

test('biggest destinations first; past the limit the rest become Other', () => {
  const entries = [e('2026-11', 50, 'A'), e('2026-11', 300, 'B'), e('2026-11', 100, 'C'), e('2026-10', 10, 'D')]
  assert.deepEqual(topDestinations(entries), ['B', 'C', 'A', 'D'])
  assert.deepEqual(topDestinations(entries, 3), ['B', 'C', 'Other'])
})

test('monthly series has every month, with gaps as zero, split by destination', () => {
  const entries = [e('2026-10', 500), e('2026-10', 120, 'SIP'), e('2026-12', 500), e('2026-08', 999)]
  const rows = monthlySeries(entries, '2026-12', 3, ['401(k)', 'SIP'])
  assert.deepEqual(
    rows.map((r) => [r.key, r.total, r['401(k)'], r.SIP]),
    [
      ['2026-10', 620, 500, 120],
      ['2026-11', 0, 0, 0],
      ['2026-12', 500, 500, 0],
    ],
  )
  assert.equal(rows[0].fullLabel, 'October 2026')
})

test('running total grows from the first entry and carries through empty months', () => {
  const rows = runningTotal([e('2026-10', 100), e('2026-12', 50), e('2026-10', 25)], '2027-01')
  assert.deepEqual(
    rows.map((r) => [r.key, r.total]),
    [
      ['2026-10', 125],
      ['2026-11', 125],
      ['2026-12', 175],
      ['2027-01', 175],
    ],
  )
  assert.deepEqual(runningTotal([], '2026-12'), [])
})

test('totals: this month, this year, the average over 12 months and everything', () => {
  const entries = [e('2025-12', 1200), e('2026-01', 600), e('2026-12', 600), e('2025-06', 100)]
  assert.deepEqual(investmentTotals(entries, '2026-12'), { month: 600, ytd: 1200, all: 2500, averageLast12: 100 })
})

test('Investment-category transactions become entries: money in adds, money taken out subtracts', () => {
  const txs = [
    {
      id: '1',
      occurred_on: '2026-03-05',
      type: 'transfer',
      account_id: 'bank',
      transfer_account_id: null,
      amount: 500,
      currency: 'USD',
      merchant: 'ROBINHOOD DES:Funds ID:5512',
      category_id: 'inv',
    },
    {
      id: '2',
      occurred_on: '2026-06-10',
      type: 'transfer',
      account_id: null,
      transfer_account_id: 'bank',
      amount: 200,
      currency: 'USD',
      merchant: 'Robinhood DES:Debits',
      category_id: 'inv',
    },
    {
      id: '3',
      occurred_on: '2026-06-11',
      type: 'expense',
      account_id: 'bank',
      amount: 40,
      currency: 'USD',
      merchant: 'SAFEWAY',
      category_id: 'groceries',
    },
  ]
  const entries = entriesFromTransactions(txs, ['inv'])
  assert.deepEqual(
    entries.map((e) => [e.month, e.amount, e.destination, e.fromTransaction]),
    [
      ['2026-03-01', 500, 'Robinhood', true],
      ['2026-06-01', -200, 'Robinhood', true],
    ],
  )
  assert.equal(destinationOf('VANGUARD BUY INVESTMENT 0042'), 'Vanguard Buy Investment')
})

test('yearly totals and a year-by-month table', () => {
  const e = (month, amountShown, destination = 'Robinhood') => ({ month, amountShown, destination })
  const entries = [e('2025-11-01', 300), e('2026-01-01', 500), e('2026-01-01', 100, '401k'), e('2026-06-01', -200)]
  const years = yearlySeries(entries, '2026', ['Robinhood', '401k'])
  assert.deepEqual(
    years.map((y) => [y.label, y.total, y.Robinhood, y['401k']]),
    [
      ['2025', 300, 300, 0],
      ['2026', 400, 300, 100],
    ],
  )
  const table = yearByMonth(entries)
  assert.deepEqual(table[0], { year: '2026', months: [600, 0, 0, 0, 0, -200, 0, 0, 0, 0, 0, 0], total: 400 })
  assert.equal(table[1].months[10], 300)
})
