# 11 · Analytics and monthly review

Two pages that look back at your money. Both follow the month picked in the top bar.
The sums are in `src/features/analytics/calc.js`, tested in `tests/analytics.test.js`.

| Page           | File                          | Looks at                                   |
| -------------- | ----------------------------- | ------------------------------------------ |
| Analytics      | `src/pages/AnalyticsPage.jsx` | The 12 months up to the picked month       |
| Monthly review | `src/pages/ReviewPage.jsx`    | The picked month, against the month before |

## "A usual month"

Both pages compare against a **usual month**: the _median_ month of the last 12 (line the months up
from cheapest to dearest and take the middle one). We use the median, not the average, because one
very expensive month pulls an average up and would hide itself. Months with no spending at all are
left out, and so is the current month while it isn't over (three days of spending would drag "usual"
down).

## Higher-than-usual months (spikes)

`findSpikes()` marks a month when it spent **at least 30% more than a usual month**, and needs at least
three months of data before it says anything. For each such month it lists the reasons, biggest first:

1. **Trips** with spending that month (everything linked to the trip).
2. **Categories that cost more than their own usual month**, leaving trip purchases out so nothing is
   counted twice. Each shows the largest purchase as an example ("Gifts +$420, biggest: Tanishq").
   Tiny differences (under 5% of a usual month) are ignored.

On Analytics, spike months get a ▲ on the chart and a card underneath; each card links to that
month's review.

## Analytics

- **Spending each month:** everyday spending with trip spending stacked on top, and a dashed line
  for a usual month.
- **This year against last year:** spending per month as two lines. This year's line stops at the
  picked month. The text compares the same months only (Jan–Oct against Jan–Oct).
- **Where your money came from:** income grouped by who paid it (`incomeSources()`, shared with the
  Budget board).
- **Where you spent the most:** spending grouped by shop. Names are cleaned with `merchantKey()` from
  the CSV import, so "WHOLE FOODS #123" and "Whole Foods" count as one shop.

## Monthly review

- A one-sentence summary, then money in, money out, what you kept and the savings rate, each against
  the month before.
- **Why this month cost more** (the same spike card as Analytics), or a note that it was a normal month.
- **What changed most:** the five categories whose spending moved most since last month, up or down.
- **Biggest expenses:** the three largest purchases, with the trip they belong to.
- **Trips:** spending on each trip in this month (a trip can cross two months), and what the month
  cost without them.
- **New and pricier subscriptions:** bills you pay whose _first_ charge in your transactions is this
  month, and price rises that started this month. Both use `chargesFor()` and `priceRise()` from the
  Subscriptions page (note 08).

## Counting numbers

The four numbers at the top of Analytics count up when the page opens. `StatStrip` does this when given `countUp`, using the shared `useCountUp` hook in `src/lib/useCountUp.js` (the dashboard tiles and the Subscriptions totals use it too). Other pages leave `countUp` off.
