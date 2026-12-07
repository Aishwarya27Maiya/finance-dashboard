// Tests for the Trips sums. Run with: npm test
import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  sortTrips,
  tripBucket,
  tripLength,
  tripStatus,
  tripSuggestions,
  tripSummary,
} from '../src/features/trips/calc.js'

const trip = { id: 't1', name: 'Goa', starts_on: '2026-10-10', ends_on: '2026-10-13', budget: 1000, currency: 'USD' }
const same = (amount) => amount // everything already in dollars
const names = { travel: 'Travel', food: 'Dining out', shop: 'Shopping' }
const nameOf = (id) => names[id] ?? 'Uncategorised'
const tx = (over) => ({
  id: Math.random().toString(),
  type: 'expense',
  currency: 'USD',
  trip_id: 't1',
  bill_id: null,
  ...over,
})

test('a trip counts both its first and last day', () => {
  assert.equal(tripLength(trip), 4)
  assert.equal(tripLength({ starts_on: '2026-10-10', ends_on: '2026-10-10' }), 1)
})

test('status is upcoming, now or past', () => {
  assert.equal(tripStatus(trip, '2026-10-01'), 'upcoming')
  assert.equal(tripStatus(trip, '2026-10-13'), 'now')
  assert.equal(tripStatus(trip, '2026-10-14'), 'past')
})

test('the merchant decides flights and stay; the category decides food and shopping', () => {
  assert.equal(tripBucket({ merchant: 'Air India' }, 'Travel'), 'Flights')
  assert.equal(tripBucket({ merchant: 'Taj Hotel, Mumbai' }, 'Travel'), 'Stay')
  assert.equal(tripBucket({ merchant: 'Leopold Cafe' }, 'Dining out'), 'Food')
  assert.equal(tripBucket({ merchant: 'Uber' }, 'Uncategorised'), 'Getting around')
  assert.equal(tripBucket({ merchant: 'Fabindia' }, 'Shopping'), 'Shopping')
  assert.equal(tripBucket({ merchant: 'Something' }, 'Other'), 'Other')
})

test('summary adds up spending, budget left, per day and a bar for every day', () => {
  const txs = [
    tx({ occurred_on: '2026-09-20', amount: 400, merchant: 'IndiGo', category_id: 'travel' }), // booked ahead
    tx({ occurred_on: '2026-10-10', amount: 300, merchant: 'Goa beach resort', category_id: 'travel' }),
    tx({ occurred_on: '2026-10-11', amount: 50, merchant: 'Cafe', category_id: 'food' }),
    tx({ occurred_on: '2026-10-11', amount: 999, trip_id: null, category_id: 'shop' }), // not on the trip
    tx({ occurred_on: '2026-10-12', amount: 20, type: 'income' }), // refunds aren't counted
  ]
  const s = tripSummary(trip, txs, same, nameOf)
  assert.equal(s.spent, 750)
  assert.equal(s.left, 250)
  assert.equal(s.usedPercent, 75)
  assert.equal(s.perDay, 187.5)
  assert.deepEqual(
    s.breakdown.map((b) => [b.name, b.amount]),
    [
      ['Flights', 400],
      ['Stay', 300],
      ['Food', 50],
    ],
  )
  assert.deepEqual(
    s.days.map((d) => [d.label, d.amount]),
    [
      ['Before', 400],
      ['Day 1', 300],
      ['Day 2', 50],
      ['Day 3', 0],
      ['Day 4', 0],
    ],
  )
})

test('amounts without an exchange rate are left out and flagged', () => {
  const s = tripSummary(
    trip,
    [tx({ occurred_on: '2026-10-10', amount: 5000, currency: 'INR' })],
    (a, c) => (c === 'USD' ? a : null),
    nameOf,
  )
  assert.equal(s.spent, 0)
  assert.equal(s.missingRate, true)
})

test('suggestions: purchases during the dates, travel booked ahead, never bills or other trips', () => {
  const txs = [
    tx({ id: 'during', trip_id: null, occurred_on: '2026-10-11' }),
    tx({ id: 'flight', trip_id: null, occurred_on: '2026-09-25', merchant: 'IndiGo' }),
    tx({ id: 'groceries-before', trip_id: null, occurred_on: '2026-09-25', merchant: 'Safeway' }),
    tx({ id: 'netflix', trip_id: null, bill_id: 'b1', occurred_on: '2026-10-11' }),
    tx({ id: 'linked', trip_id: 'other', occurred_on: '2026-10-11' }),
    tx({ id: 'after', trip_id: null, occurred_on: '2026-10-14' }),
    tx({ id: 'salary', trip_id: null, type: 'income', occurred_on: '2026-10-11' }),
  ]
  const found = tripSuggestions(trip, txs, { leadDays: 60, bookedAhead: (t) => t.merchant === 'IndiGo' })
  assert.deepEqual(
    found.map((t) => t.id),
    ['during', 'flight'],
  )
})

test('trips are sorted: on now, then coming up (soonest first), then past (latest first)', () => {
  const t = (id, starts_on, ends_on) => ({ id, starts_on, ends_on })
  const sorted = sortTrips(
    [
      t('old', '2025-01-01', '2025-01-05'),
      t('later', '2027-03-01', '2027-03-05'),
      t('soon', '2026-12-20', '2026-12-24'),
      t('now', '2026-12-01', '2026-12-05'),
      t('recent', '2026-06-01', '2026-06-05'),
    ],
    '2026-12-03',
  )
  assert.deepEqual(
    sorted.map((x) => x.id),
    ['now', 'soon', 'later', 'recent', 'old'],
  )
})
