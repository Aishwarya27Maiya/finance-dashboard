# Supabase basics, and setting up your project

## What Supabase is

Supabase gives you three things without writing a backend server:

| Piece                 | What it does                                         | In this app                                  |
| --------------------- | ---------------------------------------------------- | -------------------------------------------- |
| **Postgres database** | Stores your data in tables                           | accounts, transactions, bills_subscriptions… |
| **Auth**              | Sign-up, sign-in, password resets, sessions          | The login pages                              |
| **Auto API**          | Every table can be queried straight from the browser | `supabase.from('profiles').select()`         |

Because the browser talks to the database directly, something must stop one person from
reading another person's rows. That is **Row Level Security (RLS)**, explained in
[04-row-level-security.md](04-row-level-security.md).

## Setting up your project (about 10 minutes)

### 1. Create the project

1. Sign up at [supabase.com](https://supabase.com) (free plan is enough).
2. Click **New project**. Pick a name (e.g. `finance-dashboard`), a strong **database password**
   (save it in your password manager; the app doesn't need it), and the region closest to you.
3. Wait a minute or two while it starts.

### 2. Create the tables and privacy rules

1. In the left menu open **SQL Editor** → **New query**.
2. Open `supabase/migrations/20261203000001_profiles_and_households.sql` in this project,
   copy everything, paste it in, and click **Run**. You should see "Success. No rows returned".
3. Do the same with `supabase/migrations/20261203000002_finance_tables.sql`.
4. And with `supabase/migrations/20261203000003_grant_table_access.sql` (lets signed-in users use the tables;
   safe to run again).
5. Then with `supabase/migrations/20261203000004_rates_and_transfers.sql` (exchange rates and account balances).
6. And with `supabase/migrations/20261203000005_sample_data_flag.sql` (marks sample data so it can be removed; see note 07).
7. And with `supabase/migrations/20261203000006_card_categories.sql` (categories named like the credit card
   statement; see note 05).
8. Open **Table Editor**: you should see `profiles`, `households`, `accounts`, `transactions` and the rest,
   each with an "RLS enabled" label.

Run them **in order, once each**. Each new step of the build may add a new numbered file; run just the new one. Running a file twice gives "already exists" errors.

> Later you can use the Supabase CLI (`supabase db push`) to apply migrations automatically.
> The SQL Editor is easier the first time and lets you see exactly what runs.

### 3. Tell Supabase where the app lives

**Authentication → URL Configuration**:

- **Site URL**: `http://localhost:5173`
- **Redirect URLs**: add `http://localhost:5173/**`

Confirmation and password-reset emails link back to these addresses. When the app goes online,
its real address is added here too (see note 12).

### 4. Connect the app

1. In this project folder, copy `.env.example` to a new file named `.env.local`.
2. In Supabase, click **Connect** at the top (or **Project Settings → API Keys**) and copy:
   - the **Project URL** → `VITE_SUPABASE_URL`
   - the **publishable** key (`sb_publishable_…`, or the older `anon` key) → `VITE_SUPABASE_PUBLISHABLE_KEY`
3. Restart the app: stop `npm run dev` with Ctrl+C and run it again. Vite reads `.env.local` only at start-up.

**Never** put the `secret` / `service_role` key in the app. It ignores all privacy rules.
The publishable key is designed to be public.

### 5. Try it

1. Open http://localhost:5173. You're sent to the sign-in page.
2. Click **Create an account**, then open the confirmation email and click the link.
3. You land on the dashboard, signed in. In Supabase, **Authentication → Users** now lists you,
   and **Table Editor → profiles** has your row with your name.

## Things worth knowing

- **Free-plan emails are limited** (a few per hour). Fine for two people; if you hit the limit
  while testing, wait an hour or turn off "Confirm email" under **Authentication → Sign In / Providers → Email**.
- **Free projects pause after a week with no use.** Open the Supabase dashboard and click
  **Restore** if the app suddenly can't connect.
- **Checking the rules without Supabase:** `npm run test:db` runs both migrations on a throwaway
  in-memory database and checks 30 privacy rules (for example "your partner can't edit your shared rent").
