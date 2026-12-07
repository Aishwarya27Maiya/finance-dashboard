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

## Loading data in the app

`src/lib/queries.js` sets up **TanStack Query**, a cache for everything loaded from Supabase.

- Pages call hooks like `useTransactions(from, to)` or `useAccounts()`.
- After saving, the code "invalidates" the matching cache key, so every page showing it reloads.
- Supabase sends at most 1,000 rows per request; `fetchAll()` keeps asking until it has everything.

## CSV import (`src/features/import/`)

| File               | Job                                                                                |
| ------------------ | ---------------------------------------------------------------------------------- |
| `parse.js`         | Finds the header row, guesses columns, reads dates and amounts in many bank styles |
| `categorize.js`    | Reuses the category you gave the same merchant before, else matches keywords       |
| `subscriptions.js` | Spots charges that repeat at a regular interval with a similar amount              |

**No duplicates:** each imported line gets a fingerprint (`import_hash`) made from the account, date,
amount, type and description. The database has a unique rule on `(user_id, import_hash)`, so importing
the same or an overlapping file again only adds new lines.

**Try it:** the `samples/` folder has a made-up US credit card export and Indian bank statement.

**Tests:** `npm test` checks the parsing, category and subscription logic with no database needed.
