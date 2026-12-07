// Tests for the Goals sums. Run with: npm test
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { goalStatus, sortGoals } from '../src/features/goals/calc.js'

const goal = (over) => ({
  id: 'g',
  target_amount: 1200,
  saved_amount: 600,
  target_date: '2027-01-01',
  created_on: '2026-01-01',
  ...over,
})

test('halfway through the time with half saved is on track', () => {
  const s = goalStatus(goal(), '2026-07-02') // 182 of 365 days
  assert.equal(s.status, 'on-track')
  assert.equal(s.remaining, 600)
  assert.equal(s.percent, 50)
  assert.ok(Math.abs(s.expectedPercent - 49.9) < 0.2)
})

test('saving less than the time passed calls for is behind, with how much', () => {
  const s = goalStatus(goal({ saved_amount: 300 }), '2026-07-02')
  assert.equal(s.status, 'behind')
  assert.ok(Math.abs(s.behindBy - 298.4) < 1)
})

test('a little short is still on track', () => {
  assert.equal(goalStatus(goal({ saved_amount: 590 }), '2026-07-02').status, 'on-track')
})

test('monthly plan spreads what is left over the months to the deadline', () => {
  const s = goalStatus(goal(), '2026-07-02')
  assert.ok(Math.abs(s.perMonth - 600 / (183 / 30.44)) < 0.01)
  // Less than a month left: the whole remainder is due this month
  assert.equal(goalStatus(goal(), '2026-12-20').perMonth, 600)
})

test('reached, no deadline and missed', () => {
  assert.equal(goalStatus(goal({ saved_amount: 1300 }), '2026-07-02').status, 'reached')
  assert.equal(goalStatus(goal({ saved_amount: 1300 }), '2026-07-02').percent, 100)
  assert.equal(goalStatus(goal({ target_date: null }), '2026-07-02').status, 'no-date')
  assert.equal(goalStatus(goal(), '2027-01-02').status, 'missed')
})

test('behind goals come first and reached ones last', () => {
  const sorted = sortGoals(
    [
      goal({ id: 'done', saved_amount: 1200 }),
      goal({ id: 'fine' }),
      goal({ id: 'late', saved_amount: 100 }),
      goal({ id: 'open', target_date: null }),
    ],
    '2026-07-02',
  )
  assert.deepEqual(
    sorted.map((g) => g.id),
    ['late', 'fine', 'open', 'done'],
  )
})
