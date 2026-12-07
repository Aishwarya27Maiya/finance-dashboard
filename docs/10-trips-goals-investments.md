# 10 · Trips, goals and investments

Three pages under **Plans** in the sidebar. Each keeps its sums in a `calc.js` file with no React or
Supabase in it, so `npm test` can check them on their own.

| Page        | Page file                       | Sums                               | Tests                       |
| ----------- | ------------------------------- | ---------------------------------- | --------------------------- |
| Trips       | `src/pages/TripsPage.jsx`       | `src/features/trips/calc.js`       | `tests/trips.test.js`       |
| Goals       | `src/pages/GoalsPage.jsx`       | `src/features/goals/calc.js`       | `tests/goals.test.js`       |
| Investments | `src/pages/InvestmentsPage.jsx` | `src/features/investments/calc.js` | `tests/investments.test.js` |

## Trips

A trip is a name, a first and last day, an optional budget and a currency (`trips` table).
A purchase belongs to a trip when its `trip_id` is set.

**Linking purchases.** Nothing is linked without you saying so:

- **Found during this trip** lists purchases that aren't on a trip yet: everything from the trip's
  dates, plus flights and hotels from up to 60 days before (they're usually booked early).
  Bills and subscriptions are never suggested: Netflix charging while you're away isn't trip spending.
  Untick any that don't belong, then press **Add to trip**.
- When you add or edit an expense, the **Trip** field lets you pick one. If the date falls during a
  trip, the form tells you.
- The **×** next to a linked purchase takes it off the trip. Deleting a trip keeps its purchases; they
  just aren't linked any more (the database sets their `trip_id` back to empty).

**Currency.** A trip is shown in its own currency. A trip budgeted in dollars stays in dollars even
when most purchases were in rupees; each purchase is converted at the rate of the day it was made.

**Where it went.** `tripBucket()` sorts each purchase into Flights, Stay, Food, Getting around,
Activities, Shopping or Other. The **Travel** category covers both flights and hotels, so the merchant's
name decides those ("IndiGo" is a flight, "Taj Hotel" is a stay). Each part keeps the same colour on
every trip.

**Day by day** has a bar for every day of the trip, so a quiet day shows as zero. Bookings made before
the trip get their own "Before" bar, so a $1,400 flight doesn't make day 1 look huge.

**Leave out trips.** On the dashboard, the **Leave out trips** switch takes trip purchases out of
money out, the cash-flow chart and the spending donut, so a holiday doesn't make a normal month look
expensive. Your choice is remembered in this browser (`src/lib/preferences.jsx`).

## Goals

A goal is a target, what you've saved so far, a currency and an optional deadline (`goals` table).
**Add money** on a goal's card adds to what you've saved without opening the full form.

**On track or behind?** `goalStatus()` compares two percentages:

- how much of the target you've saved, and
- how much of the time has passed, from the day you created the goal to its deadline.

Halfway through the time with half the money saved is on track. Being a little short (up to 2% of the
target) still counts as on track, so a few dollars don't flip a goal to "behind". On the progress bar,
the thin black mark shows where you'd need to be today.

The monthly plan is simply **what's left ÷ months to the deadline**. With less than a month to go,
the whole remainder is due now.

Other statuses: **Reached**, **No deadline** (no plan possible) and **Deadline passed**. Each has a
word and an icon, never just a colour.

## Investments

One entry per month and destination: "$500 into the 401(k) in March" (`investments` table, `month` is
the 1st). Only what you put in is tracked, not what it's worth today, so there are no share prices.

- **From your transactions:** anything filed under the **Investment** category on the Transactions page
  (Robinhood transfers, by the import rule in note 05) shows up here by itself, next to the entries you
  add by hand (`entriesFromTransactions()` in `src/features/investments/calc.js`). Money going to
  Robinhood adds; money coming back out is a minus ("Taken out"), so totals show what's still put
  away. These lines show their date and a Transactions icon instead of the edit pencil: change them
  on the Transactions page.
- **Monthly / Yearly** switch at the top:
  - **Monthly:** this month, the year so far, the monthly average and the all-time total; the Each
    month chart.
  - **Yearly:** the year so far, the whole of last year, the yearly average over full years and the
    all-time total; an **Each year** chart (`yearlySeries()`) and a **Month by month, every year**
    table, January to December across with each year's total (`yearByMonth()`).
- **Each month** is a stacked bar chart of the last 12 months, one colour per destination. A
  destination keeps its colour: it comes from its place in the alphabetical list of all your
  destinations. With more than 7, the smallest are combined into "Other".
- **Put in so far** is the running total, month by month, from your first entry.
- **Same as last month** appears when this month is empty: one click copies last month's entries.
- Totals are in the currency picked in the top bar, at the rate of each entry's month.

Saving a hand entry also updates **Invested this month** on the Budget board, because both read query
keys that start with `'investments'` (see `src/lib/queries.js`).
