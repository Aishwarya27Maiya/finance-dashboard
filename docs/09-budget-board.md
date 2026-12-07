# 09 · Budget board

The page is `src/pages/BoardPage.jsx`. The sums are in `src/features/board/calc.js`, tested in
`tests/board.test.js`. It shows the month picked in the top bar.

## The four columns

| Column        | What's in it                                                                           | Its total           |
| ------------- | -------------------------------------------------------------------------------------- | ------------------- |
| **Income**    | Income transactions, grouped by where they came from ("Acme Corp payroll, 2 payments") | All income          |
| **Committed** | Bills and subscriptions **you** pay that fall due this month and haven't been paid yet | What's still to pay |
| **Spent**     | Every category you spent in, next to its budget                                        | All spending        |
| **Left**      | Left to spend, budgets left, and what you invested                                     | Left to spend       |

**Left to spend = income − spent − bills still to pay.** Bills you've already paid are part of Spent,
so nothing is counted twice. Transfers between your own accounts are never income or spending.

Bills your partner pays are listed at the bottom of Committed as "Paid by partner, $0 to you". They
don't change any total.

## Which bills fall due this month

`occurrencesIn()` works out every due date in the month from the bill's saved due date and how often it
repeats. The saved date can be before or after the month. A monthly bill on the 31st falls on the 28th
in February; a yearly bill only appears in its month; a weekly one appears four or five times.

## How a bill becomes "paid"

`billStatuses()` pairs this month's due dates with this month's charges for that bill (found the same
way as on Subscriptions & bills, see note 08), in date order. A due date with a charge is **paid**; one
without is **due**, or **overdue** once the date has passed.

So a bill moves to Spent by itself when its charge arrives in a CSV import or you type it in.
You can also **drag it onto Spent** (or press **Mark paid**). That records the payment as an expense
transaction linked to the bill, dated on its due date (or today, if the due date hasn't come yet).
**Undo** deletes that transaction again.

## Budgets

A budget is a monthly limit for one category, stored in the `budgets` table with the month's first day
(`2026-12-01`). On each Spent card:

- **Set budget / Change budget** saves it for this month. Saving an empty box removes it.
- The bar fills as you spend, and turns red with "$X over" when you go past it.
- **Budget another category** sets a budget for a category with nothing spent yet.
- A new month starts with no budgets. Click **Use last month's budgets** to copy them over.

Budgets are saved in the currency shown in the top bar, and converted if you switch.
