# Row Level Security (RLS): how your data stays private

## The problem

The browser talks to the database directly, using a key anyone can see. Without rules, anyone with that key
could run `select * from transactions` and read everyone's money.

## The fix

With RLS enabled on a table, Postgres hides **every** row by default. A **policy** then says which rows
a request may see or change. The database applies it to every query, so even a bug in the app can't leak
someone else's data.

Inside a policy, `auth.uid()` is the id of the signed-in user, read from the token the app sends.

## The rule on most tables: "owner only"

```sql
create policy "Owner only" on public.transactions for all to authenticated
  using      (user_id = (select auth.uid()))   -- which rows you can see, edit or delete
  with check (user_id = (select auth.uid()));  -- what a new or edited row is allowed to be
```

- `for all`: applies to select, insert, update and delete.
- `to authenticated`: only signed-in users. Visitors who aren't signed in match no policy, so they get nothing.
- `using`: when you run `select * from transactions`, Postgres quietly adds `where user_id = <you>`.
- `with check`: you can't insert a row with someone else's `user_id`.
- `user_id` defaults to `auth.uid()`, so the app never has to send it.

This is on: accounts, categories, transactions, trips, budgets, goals and investments.

## The exception: shared bills and subscriptions

`bills_subscriptions` has separate rules for reading and writing:

| Action         | Allowed when                                                                                                                              |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| **See**        | You added it, **or** it's marked shared, belongs to your household, and the person who added it is still in your household                |
| **Add / edit** | You're the one adding it, and either it's private and paid by you, or it's shared with your own household and paid by you or your partner |
| **Delete**     | You added it                                                                                                                              |

So when your partner adds rent, ticks "Shared" and picks "Paid by: partner", you can see it but not change it.

## Households, and why some things are functions

`household_members` has no insert/update/delete policies at all, so nobody can add themselves to a household
with a normal query. The only way in is through three database functions with built-in checks:

| Function                        | Checks                                                                                                           |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `create_household_invite()`     | Creates your household if needed; refuses if it already has two people; returns an 8-character code valid 7 days |
| `accept_household_invite(code)` | Code exists, unused, not expired, not your own; household has room                                               |
| `leave_household()`             | Removes you and makes every shared item in the household private again                                           |

They're `security definer`, which means they run with extra permissions. That's why each one checks
`auth.uid()` first and does only one specific thing.

## Another safety net: composite foreign keys

```sql
foreign key (account_id, user_id) references public.accounts (id, user_id)
```

A transaction can only point at an account with the **same** `user_id`. Without this, someone who guessed
your account's id could attach their transactions to it.

## Seeing it for yourself

- **Supabase dashboard → Authentication → Policies** lists every rule, table by table.
- **`npm run test:db`** creates three fake users (two partners and an outsider), tries things that should
  and shouldn't work, and prints PASS or FAIL for each. The test file is
  `supabase/tests/privacy-rules.test.mjs`.
