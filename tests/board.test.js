// Tests for the Budget Board sums. Run with: npm test
import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  billStatuses,
  boardTotals,
  categorySpending,
  incomeSources,
  occurrencesIn,
} from '../src/features/board/calc.js'

test('a monthly bill falls once a month, from a due date before or after it', () => {
  assert.deepEqual(occurrencesIn('2026-11-06', 'monthly', '2026-12-01', '2026-12-31'), ['2026-12-06'])
  assert.deepEqual(occurrencesIn('2027-03-06', 'monthly', '2026-12-01', '2026-12-31'), ['2026-12-06'])
})

test('a bill on the 31st falls on the last day of shorter months', () => {
  assert.deepEqual(occurrencesIn('2026-01-31', 'monthly', '2026-02-01', '2026-02-28'), ['2026-02-28'])
})

test('yearly and quarterly bills only fall in their months', () => {
  assert.deepEqual(occurrencesIn('2026-03-20', 'yearly', '2026-12-01', '2026-12-31'), [])
  assert.deepEqual(occurrencesIn('2026-03-20', 'yearly', '2027-03-01', '2027-03-31'), ['2027-03-20'])
  assert.deepEqual(occurrencesIn('2026-02-10', 'quarterly', '2026-11-01', '2026-11-30'), ['2026-11-10'])
  assert.deepEqual(occurrencesIn('2026-02-10', 'quarterly', '2026-12-01', '2026-12-31'), [])
})

test('a weekly bill falls on every matching day of the month', () => {
  assert.deepEqual(occurrencesIn('2026-12-04', 'weekly', '2026-12-01', '2026-12-31'), [
    '2026-12-04',
    '2026-12-11',
    '2026-12-18',
    '2026-12-25',
  ])
  // From a date after the month too
  assert.equal(occurrencesIn('2027-02-05', 'weekly', '2026-12-01', '2026-12-31').length, 4)
})

test('charges pay due dates in order; the rest are due or overdue', () => {
  const s = billStatuses(
    ['2026-12-04', '2026-12-11', '2026-12-18'],
    [{ id: 'c1', occurred_on: '2026-12-05' }],
    '2026-12-12',
  )
  assert.deepEqual(
    s.map((x) => x.status),
    ['paid', 'overdue', 'due'],
  )
  assert.equal(s[0].chargeId, 'c1')
})

const tx = (type, amount, category_id, merchant = 'x') => ({
  occurred_on: '2026-12-02',
  type,
  amount,
  currency: 'USD',
  category_id,
  merchant,
})

test('income is grouped by source; transfers are not income', () => {
  const s = incomeSources(
    [
      tx('income', 2600, 's', 'Acme payroll'),
      tx('income', 2600, 's', 'Acme payroll'),
      tx('income', 12, 'i', 'Bank interest'),
      tx('transfer', 900, null),
    ],
    (a) => a,
  )
  assert.deepEqual(s, [
    { name: 'Acme payroll', amount: 5200, count: 2 },
    { name: 'Bank interest', amount: 12, count: 1 },
  ])
})

test('spending sits next to budgets, including budgeted categories with nothing spent', () => {
  const rows = categorySpending(
    [
      tx('expense', 120, 'groceries'),
      tx('expense', 80, 'groceries'),
      tx('expense', 50, 'dining'),
      tx('income', 999, 'salary'),
    ],
    new Map([
      ['groceries', 150],
      ['travel', 300],
    ]),
    (a) => a,
  )
  assert.deepEqual(rows, [
    { categoryId: 'groceries', spent: 200, budget: 150, left: -50 },
    { categoryId: 'dining', spent: 50, budget: null, left: null },
    { categoryId: 'travel', spent: 0, budget: 300, left: 300 },
  ])
})

test('left to spend takes out spending and bills still to pay', () => {
  assert.deepEqual(boardTotals(5200, 450, 1800), { income: 5200, committed: 450, spent: 1800, left: 2950 })
})
