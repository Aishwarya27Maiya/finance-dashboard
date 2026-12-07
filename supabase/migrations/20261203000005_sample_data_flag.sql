-- -----------------------------------------------------------------------------
-- Sample data
--
-- Settings → "Add sample data" fills the app with made-up accounts, transactions,
-- bills, trips, goals, budgets and investments so you can see every page working.
-- Each of those rows has is_sample = true, so "Remove sample data" deletes exactly
-- those rows and nothing you typed or imported yourself.
-- -----------------------------------------------------------------------------
alter table public.accounts            add column is_sample boolean not null default false;
alter table public.trips               add column is_sample boolean not null default false;
alter table public.bills_subscriptions add column is_sample boolean not null default false;
alter table public.transactions        add column is_sample boolean not null default false;
alter table public.budgets             add column is_sample boolean not null default false;
alter table public.goals               add column is_sample boolean not null default false;
alter table public.investments         add column is_sample boolean not null default false;
