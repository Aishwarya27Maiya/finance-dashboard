/*
  Is a savings goal on track? Plain functions with no React or Supabase,
  tested in tests/goals.test.js.

  "On track" compares how much of the target you've saved with how much of the
  time has passed, from the day you created the goal to its deadline.
  Halfway through the time with half the money saved is on track.
*/

function dayNumber(iso) {
  const [y, m, d] = iso.split('-').map(Number)
  return Date.UTC(y, m - 1, d) / 86_400_000
}

/** A little slack, so being a few dollars short doesn't flip a goal to "behind" */
const TOLERANCE = 0.02

/**
 * status is one of:
 *   'reached'  saved at least the target
 *   'no-date'  no deadline, so there's nothing to be on track for
 *   'missed'   the deadline has passed
 *   'on-track' saved at least what the time passed calls for
 *   'behind'   saved less than that
 */
export function goalStatus(goal, today) {
  const remaining = Math.max(goal.target_amount - goal.saved_amount, 0)
  const percent = Math.min((goal.saved_amount / goal.target_amount) * 100, 100)
  const base = {
    remaining,
    percent,
    expected: null,
    expectedPercent: null,
    behindBy: 0,
    perMonth: null,
    monthsLeft: null,
  }

  if (remaining === 0) return { ...base, status: 'reached' }
  if (!goal.target_date) return { ...base, status: 'no-date' }

  const daysLeft = dayNumber(goal.target_date) - dayNumber(today)
  if (daysLeft < 0) return { ...base, status: 'missed' }

  const monthsLeft = daysLeft / 30.44
  const perMonth = remaining / Math.max(monthsLeft, 1)

  const start = goal.created_on ?? today
  const total = dayNumber(goal.target_date) - dayNumber(start)
  const passed = Math.min(Math.max(dayNumber(today) - dayNumber(start), 0), total)
  const expected = total > 0 ? (goal.target_amount * passed) / total : goal.target_amount
  const behindBy = Math.max(expected - goal.saved_amount, 0)
  const onTrack = behindBy <= goal.target_amount * TOLERANCE

  return {
    ...base,
    status: onTrack ? 'on-track' : 'behind',
    expected,
    expectedPercent: (expected / goal.target_amount) * 100,
    behindBy: onTrack ? 0 : behindBy,
    perMonth,
    monthsLeft,
  }
}

/** Goals in the order they're shown: behind first (they need attention), reached last */
export function sortGoals(goals, today) {
  const rank = { behind: 0, missed: 1, 'on-track': 2, 'no-date': 3, reached: 4 }
  return [...goals].sort((a, b) => {
    const d = rank[goalStatus(a, today).status] - rank[goalStatus(b, today).status]
    if (d !== 0) return d
    return (a.target_date ?? '9999').localeCompare(b.target_date ?? '9999')
  })
}
