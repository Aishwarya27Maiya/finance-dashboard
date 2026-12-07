-- =============================================================================
-- 3. TABLE ACCESS FOR SIGNED-IN USERS
--
-- Postgres has two layers of permission:
--   1. GRANT: may this ROLE use this table at all?  (table level)
--   2. RLS policies: WHICH ROWS may this user see or change?  (row level)
--
-- Some Supabase projects grant table access automatically, others don't.
-- This file makes it explicit so the app works either way.
--
-- Only the "authenticated" role (signed-in users) gets access.
-- The "anon" role (not signed in) gets nothing, and RLS still limits
-- signed-in users to their own rows.
--
-- Safe to run more than once.
-- =============================================================================

grant usage on schema public to authenticated;

grant select, update on public.profiles to authenticated;
grant select on public.households, public.household_members, public.household_invites to authenticated;

grant select, insert, update, delete on
  public.accounts,
  public.categories,
  public.trips,
  public.bills_subscriptions,
  public.transactions,
  public.budgets,
  public.goals,
  public.investments
to authenticated;

grant select on public.exchange_rates to authenticated;

-- Not signed in: no access to any of our tables
revoke all on
  public.profiles, public.households, public.household_members, public.household_invites,
  public.accounts, public.categories, public.trips, public.bills_subscriptions,
  public.transactions, public.budgets, public.goals, public.investments, public.exchange_rates
from anon;
