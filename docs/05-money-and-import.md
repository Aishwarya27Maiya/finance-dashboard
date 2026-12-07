# Money, currencies and CSV import

## How a transaction is stored

| Field                                    | Example                         | Notes                                                         |
| ---------------------------------------- | ------------------------------- | ------------------------------------------------------------- |
| `type`                                   | `expense`, `income`, `transfer` | Says the direction                                            |
| `amount`                                 | `42.50`                         | Always positive. Stored as `numeric(14,2)`, exact to the cent |
| `currency`                               | `USD` or `INR`                  | The currency it actually happened in                          |
| `account_id`                             | your card                       | Composite foreign key: can only point at **your** account     |
| `transfer_account_id`, `transfer_amount` | HDFC, `92500`                   | Transfers only: where the money went and how much arrived     |

## Two currencies

- Every amount keeps its original currency.
- The **$ USD / ₹ INR** switch in the top bar only changes how totals are **shown**.
- Conversion uses that day's USD→INR rate (`src/features/rates/api.js`):
  1. Read saved rates from the `exchange_rates` table.
  2. If dates are missing, fetch them from frankfurter.dev (free European Central Bank data) and save them
     through `save_exchange_rates()`, which only accepts sensible values and never overwrites a saved rate.
  3. Weekends use the closest earlier working day.
- A transfer between your own accounts is never counted as income or spending.

## Balances

The `account_balances` view adds it up in the database:
opening balance + income − expenses − transfers out + transfers in.
For a credit card, a negative balance is what you owe.

**Matching your bank:** the starting balance is what was in the account _before_ the first transaction you
added. If the app's balance doesn't match your bank, edit the account and type what the bank shows in
**Balance today**: the starting balance is set so they match (`openingForToday()` in
`src/features/accounts/calc.js`): starting balance = today's balance − everything that happened since.
A common cause of a balance that's too high is typing today's balance as the starting balance and then
importing past months, which counts those months twice.

## Loading data in the app

`src/lib/queries.js` sets up **TanStack Query**, a cache for everything loaded from Supabase.

- Pages call hooks like `useTransactions(from, to)` or `useAccounts()`.
- After saving, the code "invalidates" the matching cache key, so every page showing it reloads.
- Supabase sends at most 1,000 rows per request; `fetchAll()` keeps asking until it has everything.

## CSV import (`src/features/import/`)

| File               | Job                                                                                |
| ------------------ | ---------------------------------------------------------------------------------- |
| `parse.js`         | Finds the header row, guesses columns, reads dates and amounts in many bank styles |
| `categorize.js`    | Your past choice for a merchant, then the card's category, then keywords           |
| `subscriptions.js` | Spots charges that repeat at a regular interval with a similar amount              |
| `history.js`       | Groups past imports so one can be undone                                           |

**Guessing the columns:** `guessMapping()` looks at the headings first ("Posting Date", "Narration",
"Withdrawal"…). When a heading means nothing to it, it looks at what the column holds: the column of dates
is the date, a column of numbers is the amount, and the column with the longest text is the description.
One column holding both directions ("Credit or Debit", "Dr/Cr") is read as a single amount, negative for
money out. The Columns step warns when the description column holds dates or numbers (nothing can be
categorised then), and when no amount is negative (everything would read as one direction).

**Categories from the card:** credit card exports often have a Category column. `guessMapping()` finds it,
and the Columns step lets you pick it or choose None. A line takes the card's category when you have one
with exactly that name (case doesn't matter). Your own earlier choice for the same merchant still comes
first; lines whose card category you don't have fall back to keywords. The hint under the field lists the
card's categories you don't have, so you can add them on the Categories page.

**Categories named like the card:** migration 6 renames Dining out → Food & Drink, Gifts → Gifts & Donations
and Utilities → Bills & Utilities (transactions and budgets keep them), removes Health (its transactions
become uncategorised), and adds Shopping, Gas, Travel, Personal, Professional Services, Home,
Health & Wellness and Entertainment. New accounts
start with the same list. The app makes the same change by itself the first time you open it after the update
(`src/features/categories/cardCategories.js`, run from `useCategories()`), so running the SQL file is optional.
It runs once per person on each device, so categories you add or delete later are left alone.

**Paying off a credit card:** paying the card's bill shows up twice, once on each statement: as money in
on the card ("Payment Thank You-Mobile") and as money out of the bank ("CHASE CREDIT CRD AUTOPAY").
Neither is income or spending (the spending was the purchases on the card), so both are saved as
**transfers** filed under **Payment done**, and every total leaves transfers out. `cardPaymentSide()` in
`categorize.js` decides:

- **Card side:** money in on a credit card account that says it's a payment ("Payment Thank You-Mobile",
  "AUTOMATIC PAYMENT - THANK", "autopay", "pymt"), or "Payment Thank You" anywhere. Saved as a transfer
  _into_ the card from an account not tracked here. Other money in on a card is a refund (below).
- **Bank side:** money out (not on a card) that mentions a card ("credit card", "credit crd", "cardmember",
  "cc payment", Amex, Discover, Apple Card) and a payment ("pay", "pymt", "pmt", "bill"). Saved as a
  transfer _out of_ the bank to an account not tracked here.

The other side is left empty because you may not import both statements. Balances still come out right:
the bank goes down and the card's debt goes down. The Dashboard's balance history counts these one-sided
transfers (`outside` in `monthlyTotals()`), because they do change your total. The import preview marks them
"Payment done · not counted". The one-time switch and migration 6 convert card payments you'd already
imported, leaving alone any line you'd put in another category.

**Refunds on a card** ("AIRBNB * HMSHTPRNNY" as money in on the card statement) take money off your
spending. `isCardRefund()` in `categorize.js` spots them, and they get a spending category the same way a
purchase would (your history for that merchant, the card's Category column, keywords), so an Airbnb refund
goes under Travel. The import preview offers spending categories for them.

The database only stores positive amounts, so a refund is saved as **money in filed under a spending
category**. `toTransaction()` in `src/features/transactions/api.js` reads it back as **negative spending**
(`type: 'expense'`, a negative amount, `refund: true`), which is why every total, category sum, budget
and chart takes it off without knowing about refunds. Lists show it in green as "+$175.82", with
"· Refund" after the category. To add one by hand, choose **Refund** as the type in the transaction form
and pick the category it comes off. Earlier versions filed refunds as card payments (not counted); the
one-time update turns those into refunds, leaving any it can't find a category for.

**Memberships** (Amazon Prime, Prime Video, Costco's "COSTCO *ANNUAL RENEWAL", Sam's Club renewals) always
go under Subscriptions, even when the card's Category column says Shopping or an earlier import saved them
as something else (`membership` in `categorize.js`). Ordinary Costco and Amazon shopping is unaffected. The
one-time switch and migration 6 move existing membership charges there too.

**Your fixed rules** (`fixedRules` and `ownTransfer` in `categorize.js`) win over your history and the
card's Category column:

| Description                                                                                                              | Becomes                                                                                              |
| ------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------- |
| "Payment to Chase card ending…", "MACYS ONLINE PMT"                                                                      | Payment done, saved as a transfer (not counted)                                                      |
| Money out saying Wise, "CONSUMER ONLINE", Remitly, "ONLINE DOMESTIC WIRE FEE" or "transfer"                              | Transfer to India, counted as money out                                                              |
| Robinhood, money in or out                                                                                               | Investment, saved as a transfer (not counted)                                                        |
| "PGANDE WEB ONLINE", Xfinity, Comcast                                                                                    | Bills & Utilities                                                                                    |
| Zelle, Venmo                                                                                                             | Other (money out) or Other income (money in)                                                         |
| "BILT PAYMENT BILTRENT"                                                                                                  | Rent                                                                                                 |
| Anything about tax, paid or refunded (IRS, Franchise Tax "CASTTAXRFD", state income tax, TurboTax, "IN *ARK PENNY CORP") | Tax (there is a money-out and a money-in Tax category)                                               |
| "COSTCO GAS"                                                                                                             | Gas                                                                                                  |
| "DISCOVER CAP ONE", "DISCOVER E-PAYMENT" (that card only pays for Spotify)                                               | Subscriptions, as money out (not a card payment); its item on Subscriptions & bills is named Spotify |

Transfers to India count as **money out** (spending), so they show in your totals, the Dashboard and the
Transactions donut. Earlier versions saved them as transfers that weren't counted; the one-time update turns
those back into money out from the account they left. Any money out that says "transfer" counts, so a
transfer between two US accounts is labelled Transfer to India too; change its category if so. The one-time update applies these rules to
transactions you already have, but only to uncategorised ones, plus some earlier wrong guesses
(memberships filed elsewhere, Costco Gas filed as Groceries, tax filed as Personal, and Xfinity filed anywhere but Bills & Utilities).

**Lines with no category:** clicking Import opens a pop-up listing every line that would be saved
uncategorised (card payments aside). Pick a category for any of them there, or import them as they are
and sort them out later on the Transactions page.

**Undoing an import:** the Import page lists past imports under "Past imports". Rows for one account
saved within two minutes of each other count as one import (`groupImports()`), so no extra column is
needed. A card payment on the card statement has no "from" account (it came from one not tracked here), so it
counts as part of the import into the card it arrived in, and Undo removes it with the rest. Undo asks first, then deletes those transactions for good, 200 at a time. Use it when a file went
in with the wrong columns, then import the file again: the fingerprints below would otherwise treat the
corrected lines as new and you'd have both.

**No duplicates:** each imported line gets a fingerprint (`import_hash`) made from the account, date,
amount, type and description. The database has a unique rule on `(user_id, import_hash)`, so importing
the same or an overlapping file again only adds new lines.

**Try it:** the `samples/` folder has a made-up US credit card export and Indian bank statement.

**Tests:** `npm test` checks the parsing, category and subscription logic with no database needed.

## Transactions page (`src/pages/TransactionsPage.jsx`)

- **Month and year:** the first two filters. Picking a month or year moves the month picker in the top bar
  too, so every page shows the same month. "All months" shows the whole year (`?period=year` in the address).
- **Categories:** tick as many as you like (Uncategorised too). They're kept in the address as
  `?category=id1,id2`, so a link to one category still works.
- **Where it went:** the same donut as the Dashboard (`SpendingDonut`), for exactly what the filters show, with
  each category in its Dashboard colour. Clicking a slice, or a category in its list, adds it to the category filter;
  clicking it again takes it out. "Everything else" (the smallest categories folded together) adds all of its categories at once, and the donut then shows each by name. Transfers, including card payments, aren't spending, so they're not in it.
- **Card payments stand out:** paying off a credit card has a light blue row, a blue "Card payment" tag on the card
  side ("Payment Thank You-Mobile", shown as +, since it lowers what you owe) and "Paid card bill" on the bank side
  (shown as −). They're still not counted as money in or out.
