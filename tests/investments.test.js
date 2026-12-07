// Tests for the Investments sums. Run with: npm test
import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  investmentTotals,
  monthlySeries,
  runningTotal,
  shiftMonthKey,
  topDestinations,
  withShownAmounts,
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
