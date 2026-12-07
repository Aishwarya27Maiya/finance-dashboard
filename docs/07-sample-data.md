# 07 · Sample data

To see every page working before you have real data, go to **Settings → Sample data → Add sample data**.

## What you get

A made-up year, ending today:

- **4 accounts:** a US checking account, two credit cards and an Indian savings account.
- **About 445 transactions:**
  - Salary twice a month, with a raise in March.
  - Groceries, dining out, transport and shopping.
  - Groceries for parents in rupees.
  - Freelance income now and then.
- **A USD → INR transfer every month,** and card payments.
- **12 bills and subscriptions:** Netflix, Spotify, ChatGPT, Claude, iCloud, Amazon Prime (yearly), a phone plan, a car loan, car insurance (every 3 months), Airtel and JioHotstar. Spotify's price went up 3 months ago, for the price-rise alert in step 5.
- **2 trips:** two months ago, the "Trip to India" makes that month's spending jump. That gives step 8's spike explanation something to explain.
- **Goals, budgets and monthly investments,** used by steps 6 and 7.

There's no rent and no partner. Rent is paid by your partner, and sample data can't add a second person.
Once your partner joins with a real account, their shared bills appear as usual.

The same day always gives the same data. The generator is a seeded random generator in
`src/features/sample/generate.js`, tested in `tests/sample.test.js`.

## How removing it works

Migration 5 adds an `is_sample` column (true/false) to the tables the sample fills. Every sample row
gets `is_sample = true`; rows you type or import get the default, `false`.

**Remove sample data** runs, for each table:

```js
supabase.from('transactions').delete().eq('is_sample', true)
```

Transactions go first, then budgets, investments, goals, bills, trips and accounts last, so nothing is
left pointing at a deleted row. Your categories are never touched, and neither is anything you added
yourself.

You don't have to remove it before adding real data, but your totals will mix both until you do.
