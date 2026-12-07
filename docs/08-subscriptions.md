# 08 · Subscriptions & bills

The page is `src/pages/SubscriptionsPage.jsx`. The sums are in `src/features/subscriptions/calc.js`,
tested in `tests/subscriptions.test.js`.

## What counts towards your totals

Only what **you** pay. Every bill has a `paid_by` (a user id):

| Item                   | Who sees it          | Counts for you                 |
| ---------------------- | -------------------- | ------------------------------ |
| Private, yours         | Only you             | Its full price                 |
| Shared, you pay        | You and your partner | Its full price                 |
| Shared, partner pays   | You and your partner | $0: shown as "Paid by partner" |
| Partner's private item | Only your partner    | Never reaches your browser     |

The last row is the database's job, not the page's. The privacy rule on `bills_subscriptions` (note 04)
only returns your own rows and Shared rows from your household. You can only edit items you added;
your partner's shared items show "Added by …" with no edit button.

The **Paid by** filter (All / Me / Partner) changes the list and the 30-day timeline. The numbers at
the top always show what you pay.

## Monthly and yearly cost

`monthlyCost()` spreads every price into a monthly amount:
weekly × 52 ÷ 12, quarterly ÷ 3, yearly ÷ 12. So Amazon Prime at $139 a year adds $11.58 to "Per month".
"Per year" is that monthly total × 12. INR items are converted with today's rate.

## Where it goes (the treemap)

`SubscriptionTreemap.jsx` draws every item you pay as a box. The bigger the box, the more it
costs per month. Boxes are coloured by group and kept next to each other, so you can see both
"what costs most" and "which group costs most" at once. Point at a box for its name, group and
monthly cost. Small boxes have no label, so the list under it gives every group's total.

Each default group has its own colour (`--cat-1` to `--cat-8` in `theme.css`), the same every time.
"Other" is grey, because it's a catch-all rather than a real group.

On load the boxes grow in one after another, biggest first, the monthly total counts up and the group list fades in. Hovering a box lifts it and dims the rest, with the same dark tooltip as the "Last 12 months" chart. The CSS is `.treemap-box` and `.treemap-row` at the bottom of `src/styles/theme.css`; all of it is skipped for reduced motion.

## Next 30 days

`RenewalTimeline.jsx` answers "how much will I have paid by a given day this month?". It's a running
total: the line starts at $0 today and steps up on each day something charges, so a big jump is a
big bill. A dot marks each charge day. Point at it for a quick look; click it to list that day's
charges under the chart: what you're paying for, how much, the day's total and the total so far.
Items your partner pays add $0, so they don't move the line.
Items you marked **Still using? No** aren't on it at all: you mean to cancel them before they charge.

## Next charge

You enter one date. Once it passes, `nextDue()` (shared with the dashboard) moves it forward by
the frequency, so you never have to update it by hand.

## Matching bills to your transactions

`chargesFor()` finds past charges for a bill. A charge belongs to a bill when:

- the transaction is linked to it (`bill_id`), or
- its merchant contains the bill's first word, it's in the same currency, and the amount is within 30%.
  "Netflix" matches "NETFLIX.COM 866-579", but not a $120 Netflix gift card.

Those charges feed two things:

- **Last 12 months:** what your bills actually charged each month (`CostHistoryChart.jsx`).
  - The 12-month total counts up at the top, with the last 6 months compared with the 6 before.
  - The bars have no grid or money axis. Hovering one lifts it and dims the rest, and a dark tooltip shows the amount and the change from the month before.
  - A hidden table lists every month for screen readers.
  - Colours: `--chart-bar`, `--tooltip-bg` and `--tooltip-ink` in `src/styles/theme.css`.
- **Price rises:** `priceRise()` looks at the latest charge. If it costs more than the last different
  price, and the change was in the last 120 days, you get an alert with the yearly difference.
  If the saved price is out of date, there's a button to update it.

## Everything in your Subscriptions category

Any transaction filed under the **Subscriptions** category (on the Transactions page, by an import rule,
or by hand) puts its merchant on this list by itself when you open the page
(`subscriptionsFromCategory()` in `src/features/import/subscriptions.js`, run from
`useAddFromCategory()` in `SubscriptionsPage.jsx`):

- One item per subscription, named and priced from its latest charge. Reference codes don't split a
  merchant ("Amazon Prime\*AB12C" and "Amazon Prime\*XY34Q" are one), but prices more than 30% apart
  do ("APPLE.COM/BILL" at $2.99 and $9.99 are iCloud and Apple TV).
- How often: from the gaps between charges, so two charges a year apart make it yearly. With a single
  charge it's yearly when the name says so (annual, renewal, membership, Costco) or when your
  transactions go on more than 35 days past it with no second charge; otherwise monthly, since it's
  too soon to tell. You can change it with the edit button.
- Next charge: the latest charge moved on by that interval until it's today or later.
- A lone charge at an odd price next to a regular one (a $2.18 part-month charge beside a $16.40
  monthly plan) is treated as a one-off, not a second subscription.
- The first version saved one item per charge, named with Amazon's reference code ("Amazon Prime
  Er4qa9du3"). `tidyCodedItems()` merges those: the closest in price is corrected and the rest removed.
  Only names with a code in them are touched, never items you named yourself.
- One whose next charge is long overdue goes in as Cancelled, behind "Show cancelled". Overdue is
  measured up to your latest transaction, so a statement you haven't imported yet doesn't cancel everything.
- Merchants already on the list are skipped. An item you delete here is remembered on that device
  (`bills-dismissed:<your id>` in localStorage) so it doesn't come back. Only deletions are remembered, so
  after clearing your data and importing again, everything in the category is added again.
- Payments to a card that only pays for one thing (`paysFor`: the Discover card is Spotify) are one item
  whatever their amounts, priced at the latest payment, instead of being split by price.

## Finding subscriptions you don't track yet

"Look for subscriptions" runs the same detector as CSV import (`findSubscriptions` in
`src/features/import/subscriptions.js`, note 05) over all your transactions, typed or imported.
It hides anything whose name matches something you already track.

## Matching charges to an item

`chargesFor()` in `src/features/subscriptions/calc.js` finds an item's past charges, for price rises, the
Budget board's paid check and the cost history. A charge matches on the item's first two words when any
charge has both ("Amazon Prime" matches "AMAZON PRIME*OT2K6" but not an "Amazon.com" purchase), otherwise
on the first word, and its amount must be within 30%. A description that says what it pays for counts too:
"DISCOVER CAP ONE" and "DISCOVER E-PAYMENT" are Spotify (`paysFor` in `src/features/import/subscriptions.js`).

Names leave out bank noise: "PPD ID: …", "WEB ID: …", "DES: …", and a date with the state before it
(`withoutBankNoise()`); items already saved with it are renamed when the page opens.

## Still using? and Cancelled

- **Still using? No** keeps it in your totals (you're still paying), but adds it to
  "you could save … a month by cancelling", and takes it off the Next 30 days chart, the "Renewing in 7 days" number and the dashboard's "Due in the next 30 days". Set it back to
  Yes and it's on the chart again; nothing is deleted.
- **Cancelled** (in the edit form) stops it counting anywhere. It stays in the list as history, behind
  "Show cancelled".
