# 06 · The dashboard

The dashboard (`src/pages/DashboardPage.jsx`) shows one month: the month picked in the top bar.

**Month and Year filters** (`src/components/PeriodPicker.jsx`, shared with the Transactions page) sit at
the top right. Picking a month or year moves the top bar too, so every page stays on the same month.
**All months** shows that whole year (`?period=year` in the address):

- Money in, Money out and Savings rate are for the year, compared with last year: the same days of it
  while the year isn't over (Jan 1 – Dec 4 vs Jan 1 – Dec 4), or the whole year once it is.
- The cash flow chart switches to 12 months; the donut, Cards and Recent transactions cover the year.
- Balance across accounts is always today's, compared with the end of last month.

## Where the numbers come from

1. **Load:** the page loads twelve months of transactions, ending with the month you're viewing
   (`useTransactions`). That covers the 12-month chart and last month's comparison in one request.
   For a whole year it loads that year and the one before, for the comparison.
2. **Convert:** every amount goes through `toDisplay` from `useConverter` (see note 05). This turns
   it into USD or INR using the exchange rate **on the day of the transaction**.
3. **Add up:** the sums are plain functions in `src/features/dashboard/calc.js`. They have no
   React and no Supabase, so `tests/dashboard.test.js` can check them on their own (`npm test`).

Transfers between your own accounts are never counted as money in or money out.

## The four tiles at the top

`src/features/dashboard/KpiTiles.jsx` draws the coloured tiles: Balance across accounts, Money in, Money out and Savings rate.

| Part        | What it does                                                                                                                                                                                                                                                        |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Big number  | Counts up to its value (`useCountUp`, using `requestAnimationFrame`)                                                                                                                                                                                                |
| Change pill | ▲ or ▼ against the month before; green when the change is good, red when it isn't. The savings rate is compared in points. The balance is compared with the end of last month (`balanceSeries` in `calc.js`, worked back from today, so only for the current month) |
| Link        | Accounts, income or spending in Transactions, and the Monthly review                                                                                                                                                                                                |

- The tile colours are the `--tile-*` values in `src/styles/theme.css`. Text on a tile is always dark, because the tiles stay light in dark mode too.
- All the motion (rising in and the count-up) is skipped when the system asks for reduced motion.
- The other pages still use `StatStrip.jsx`, the plainer row of numbers.

## Comparing with last month

When you view **the current month**, the page compares it with **the same days** of last month.
On Dec 3 it compares Dec 1–3 with Nov 1–3, not with all of November. Otherwise, early in the month,
it would always look like you're spending far less.

For a past month, it compares the whole month with the whole month before it.

| Number                  | What it means                                                                                  |
| ----------------------- | ---------------------------------------------------------------------------------------------- |
| Balance across accounts | All your accounts' balances today, from the `account_balances` view, converted at today's rate |
| Money in / Money out    | Income and spending in the period                                                              |
| Savings rate            | The share of income you didn't spend. Its change is shown in points: 40% → 45% is "▲ 5 pts"    |

Green and red follow good news and bad news, not up and down. Spending going **down** is green.

## The charts

- **Cash flow** (`CashFlowChart.jsx`) uses [Recharts](https://recharts.org). An area chart (two shaded lines) shows
  money in and out for the last 7 days, the last 30 days, or the last 12 months. Days with nothing in
  them still show as zero, so there are no gaps. Point anywhere on the chart for that day's or month's exact numbers. "Show as table"
  lists the same numbers as text. The orange is hard to see on a white background for some people,
  so the table is there as a second way to read it.
- **Where it went** (`SpendingDonut.jsx`) is a Recharts donut. The total spent is in the middle.
  The biggest five categories get their own slice, and the rest are folded into "Everything else" (grey).
  Each category keeps the same colour every month: `colorSlots()` in `calc.js` picks it from the
  category's place in your list. Similar-sized slices are hard to compare by eye, so the list under the
  donut shows each category's exact amount and share. Pointing at a slice or a row shows its numbers in the middle.

Chart colours are `--series-in`, `--series-out`, `--cat-1` to `--cat-6` and `--cat-rest` in `src/styles/theme.css`.
They have separate light and dark values, so you can change them in one place.

## Bills due soon

Each bill stores its next due date. Once that date has passed, `nextDue()` moves it forward by the
bill's frequency until it's today or later. So a monthly bill saved as "due Nov 5" shows as "due Dec 5".

Bills your partner pays show **Paid by partner** and $0 to you. They don't count towards
"You pay". You only see your partner's bills if they marked them **Shared**: the database's privacy
rules (note 04) decide which rows come back.

## Cards panel

Each card shows what was charged to it in the month you're viewing. **Click a card** to list those
charges underneath (newest first, up to 8), with the total and a link to all of that card's
transactions (`/transactions?account=…`). Click it again, or **Close**, to hide the list. Card
payments and transfers aren't charges, so they're left out.
