/*
  The sums behind the Trips page. Plain functions with no React or Supabase,
  tested in tests/trips.test.js.

  A transaction belongs to a trip when its trip_id is set. Purchases made
  during a trip's dates that aren't linked yet are *suggested*; you confirm them.
  Every function takes `convert(amount, currency, date)`, which returns the
  amount in the trip's currency (or null when no exchange rate is known).
*/

function dayNumber(iso) {
  const [y, m, d] = iso.split('-').map(Number)
  return Date.UTC(y, m - 1, d) / 86_400_000
}

function isoOf(day) {
  return new Date(day * 86_400_000).toISOString().slice(0, 10)
}

/** Number of days a trip lasts, counting both the first and last day */
export function tripLength(trip) {
  return dayNumber(trip.ends_on) - dayNumber(trip.starts_on) + 1
}

/** 'upcoming', 'now' or 'past', compared with today */
export function tripStatus(trip, today) {
  if (today < trip.starts_on) return 'upcoming'
  if (today > trip.ends_on) return 'past'
  return 'now'
}

/** The parts of a trip's spending, in the order they're shown */
export const tripBuckets = ['Flights', 'Stay', 'Food', 'Getting around', 'Activities', 'Shopping', 'Other']

const flights =
  /airline|airways|air india|indigo|vistara|spicejet|akasa|delta|united|american air|southwest|jetblue|alaska air|emirates|lufthansa|british air|qatar|flight/
const stay = /hotel|resort|airbnb|hostel|inn\b|lodge|cabin|marriott|hilton|hyatt|taj|oyo|booking\.com|expedia|vrbo|stay/
const transport =
  /uber|lyft|ola\b|taxi|cab\b|train|irctc|metro|bus\b|rental car|hertz|avis|enterprise|\bgas\b|fuel|chevron|shell|parking|toll/
const activities = /ticket|tour|museum|park|safari|spa|cruise|show|concert|ski|surf|dive|activity/

/**
 * Which part of a trip a purchase falls in, guessed from its category and merchant.
 * "Travel" covers both flights and hotels, so the merchant decides those.
 */
export function tripBucket(tx, categoryName) {
  const where = (tx.merchant ?? '').toLowerCase()
  const cat = (categoryName ?? '').toLowerCase()
  if (flights.test(where)) return 'Flights'
  if (stay.test(where)) return 'Stay'
  if (cat === 'dining out' || cat === 'groceries' || cat === 'food') return 'Food'
  if (cat === 'transport' || transport.test(where)) return 'Getting around'
  if (activities.test(where)) return 'Activities'
  if (cat === 'shopping' || cat === 'gifts') return 'Shopping'
  return 'Other'
}

/**
 * Everything about one trip's spending.
 * Refunds aren't tracked separately, so only expenses count.
 */
export function tripSummary(trip, txs, convert, nameOf) {
  const linked = txs.filter((t) => t.trip_id === trip.id && t.type === 'expense')
  const buckets = new Map(tripBuckets.map((b) => [b, 0]))
  const byDay = new Map()
  let spent = 0
  let missingRate = false

  for (const t of linked) {
    const v = convert(t.amount, t.currency, t.occurred_on)
    if (v == null) {
      missingRate = true
      continue
    }
    spent += v
    const b = tripBucket(t, nameOf(t.category_id))
    buckets.set(b, buckets.get(b) + v)
    byDay.set(t.occurred_on, (byDay.get(t.occurred_on) ?? 0) + v)
  }

  // One bar per trip day. Bookings made before the trip (flights, hotels) go in "Before".
  const days = []
  const first = dayNumber(trip.starts_on)
  const last = dayNumber(trip.ends_on)
  let before = 0
  let after = 0
  for (const [date, v] of byDay) {
    if (dayNumber(date) < first) before += v
    else if (dayNumber(date) > last) after += v
  }
  if (before > 0) days.push({ key: 'before', label: 'Before', fullLabel: 'Booked before the trip', amount: before })
  for (let d = first; d <= last; d++) {
    const date = isoOf(d)
    days.push({ key: date, label: `Day ${d - first + 1}`, fullLabel: date, amount: byDay.get(date) ?? 0 })
  }
  if (after > 0) days.push({ key: 'after', label: 'After', fullLabel: 'Charged after the trip', amount: after })

  const length = tripLength(trip)
  return {
    spent,
    left: trip.budget == null ? null : trip.budget - spent,
    usedPercent: trip.budget ? (spent / trip.budget) * 100 : null,
    perDay: spent / length,
    count: linked.length,
    missingRate,
    breakdown: tripBuckets.map((name) => ({ name, amount: buckets.get(name) })).filter((b) => b.amount > 0),
    days,
  }
}

/**
 * Purchases that probably belong to a trip but aren't on any trip yet:
 * - everything bought during the trip's dates, and
 * - in the `leadDays` before it, only purchases `bookedAhead` says are travel
 *   (flights and hotels are often paid weeks early).
 * Bills and subscriptions are left out: Netflix charging while you're away isn't trip spending.
 */
export function tripSuggestions(trip, txs, { leadDays = 0, bookedAhead = () => false } = {}) {
  const from = isoOf(dayNumber(trip.starts_on) - leadDays)
  return txs.filter(
    (t) =>
      t.type === 'expense' &&
      !t.trip_id &&
      !t.bill_id &&
      t.occurred_on <= trip.ends_on &&
      (t.occurred_on >= trip.starts_on || (t.occurred_on >= from && bookedAhead(t))),
  )
}

/** Trips sorted with the current one first, then upcoming (soonest first), then past (latest first) */
export function sortTrips(trips, today) {
  const rank = { now: 0, upcoming: 1, past: 2 }
  return [...trips].sort((a, b) => {
    const sa = tripStatus(a, today)
    const sb = tripStatus(b, today)
    if (sa !== sb) return rank[sa] - rank[sb]
    return sa === 'upcoming' ? a.starts_on.localeCompare(b.starts_on) : b.starts_on.localeCompare(a.starts_on)
  })
}
