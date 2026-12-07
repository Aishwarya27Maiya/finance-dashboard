-- =============================================================================
-- 2. FINANCE TABLES
--
-- Every table has a user_id column filled in automatically with the signed-in
-- user (default auth.uid()), and the same privacy rule:
--     "you can only see and change rows where user_id is you".
--
-- The one exception is bills_subscriptions: rows marked is_shared are also
-- visible (read-only) to your partner.
--
-- Money is stored as numeric(14,2): exact to the cent, unlike floating-point
-- numbers, which can turn 0.1 + 0.2 into 0.30000000000000004.
-- =============================================================================


-- -----------------------------------------------------------------------------
-- accounts: bank accounts, cards, cash, investment accounts, loans
-- -----------------------------------------------------------------------------
create table public.accounts (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references auth.users (id) on delete cascade default auth.uid(),
  name            text not null check (length(trim(name)) > 0),
  kind            text not null check (kind in ('bank', 'credit_card', 'debit_card', 'cash', 'investment', 'loan')),
  institution     text,
  currency        text not null default 'USD' check (currency in ('USD', 'INR')),
  opening_balance numeric(14, 2) not null default 0,
  color           text,
  -- Only ever the last 4 digits. Full card numbers, expiry and CVV are never stored.
  last4           text check (last4 ~ '^[0-9]{4}$'),
  archived        boolean not null default false,
  created_at      timestamptz not null default now(),
  unique (id, user_id) -- lets other tables check that an account belongs to the same person
);


-- -----------------------------------------------------------------------------
-- categories: Groceries, Rent, Salary…
-- -----------------------------------------------------------------------------
create table public.categories (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade default auth.uid(),
  name       text not null check (length(trim(name)) > 0),
  kind       text not null check (kind in ('income', 'expense')),
  color      text,
  icon       text,
  created_at timestamptz not null default now(),
  unique (user_id, kind, name),
  unique (id, user_id)
);


-- -----------------------------------------------------------------------------
-- trips: spending on a trip can be kept apart from normal months
-- -----------------------------------------------------------------------------
create table public.trips (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade default auth.uid(),
  name       text not null check (length(trim(name)) > 0),
  starts_on  date not null,
  ends_on    date not null,
  budget     numeric(14, 2) check (budget >= 0),
  currency   text not null default 'USD' check (currency in ('USD', 'INR')),
  created_at timestamptz not null default now(),
  check (ends_on >= starts_on),
  unique (id, user_id)
);


-- -----------------------------------------------------------------------------
-- bills_subscriptions: rent, utilities, Netflix, AI tools, Amazon Prime…
-- -----------------------------------------------------------------------------
create table public.bills_subscriptions (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users (id) on delete cascade default auth.uid(), -- who added it
  name         text not null check (length(trim(name)) > 0),
  kind         text not null default 'subscription' check (kind in ('bill', 'subscription')),
  group_name   text not null default 'Other', -- Housing, Utilities, Entertainment, AI tools, Shopping…
  amount       numeric(14, 2) not null check (amount >= 0),
  currency     text not null default 'USD' check (currency in ('USD', 'INR')),
  frequency    text not null default 'monthly' check (frequency in ('weekly', 'monthly', 'quarterly', 'yearly')),
  next_due_on  date,
  account_id   uuid,
  is_shared    boolean not null default false,
  household_id uuid references public.households (id) on delete set null, -- set when shared
  paid_by      uuid not null references auth.users (id) on delete cascade default auth.uid(),
  still_using  boolean not null default true,
  active       boolean not null default true,
  notes        text,
  created_at   timestamptz not null default now(),
  -- A shared item must say which household it is shared with
  check (not is_shared or household_id is not null),
  foreign key (account_id, user_id) references public.accounts (id, user_id) on delete set null (account_id),
  unique (id, user_id)
);


-- -----------------------------------------------------------------------------
-- transactions: every payment in or out
-- -----------------------------------------------------------------------------
create table public.transactions (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid not null references auth.users (id) on delete cascade default auth.uid(),
  occurred_on         date not null,
  type                text not null check (type in ('income', 'expense', 'transfer')),
  amount              numeric(14, 2) not null check (amount > 0), -- always positive; "type" says the direction
  currency            text not null default 'USD' check (currency in ('USD', 'INR')),
  account_id          uuid,
  transfer_account_id uuid, -- for transfers: the account the money went to
  category_id         uuid,
  trip_id             uuid,
  bill_id             uuid, -- set when this payment is for a bill or subscription
  merchant            text,
  note                text,
  import_hash         text, -- lets CSV import skip rows it has already imported
  created_at          timestamptz not null default now(),
  -- These composite keys make sure you can only link to YOUR OWN accounts, categories, trips and bills
  foreign key (account_id, user_id)          references public.accounts (id, user_id)            on delete set null (account_id),
  foreign key (transfer_account_id, user_id) references public.accounts (id, user_id)            on delete set null (transfer_account_id),
  foreign key (category_id, user_id)         references public.categories (id, user_id)          on delete set null (category_id),
  foreign key (trip_id, user_id)             references public.trips (id, user_id)               on delete set null (trip_id),
  foreign key (bill_id, user_id)             references public.bills_subscriptions (id, user_id) on delete set null (bill_id),
  check (type = 'transfer' or transfer_account_id is null),
  unique (user_id, import_hash)
);

create index transactions_user_date_idx on public.transactions (user_id, occurred_on desc);


-- -----------------------------------------------------------------------------
-- budgets: a monthly limit per category
-- -----------------------------------------------------------------------------
create table public.budgets (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade default auth.uid(),
  category_id uuid not null,
  month       date not null check (extract(day from month) = 1), -- always the 1st of the month
  amount      numeric(14, 2) not null check (amount >= 0),
  currency    text not null default 'USD' check (currency in ('USD', 'INR')),
  foreign key (category_id, user_id) references public.categories (id, user_id) on delete cascade,
  unique (user_id, category_id, month)
);


-- -----------------------------------------------------------------------------
-- goals: things you are saving for
-- -----------------------------------------------------------------------------
create table public.goals (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users (id) on delete cascade default auth.uid(),
  name          text not null check (length(trim(name)) > 0),
  target_amount numeric(14, 2) not null check (target_amount > 0),
  saved_amount  numeric(14, 2) not null default 0 check (saved_amount >= 0),
  currency      text not null default 'USD' check (currency in ('USD', 'INR')),
  target_date   date,
  created_at    timestamptz not null default now()
);


-- -----------------------------------------------------------------------------
-- investments: one simple entry per month
-- -----------------------------------------------------------------------------
create table public.investments (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade default auth.uid(),
  month       date not null check (extract(day from month) = 1),
  amount      numeric(14, 2) not null check (amount > 0),
  currency    text not null default 'USD' check (currency in ('USD', 'INR')),
  destination text not null, -- 401k, SIP, stocks…
  note        text,
  created_at  timestamptz not null default now()
);


-- -----------------------------------------------------------------------------
-- exchange_rates: one USD→INR rate per day, shared by everyone
-- (How rates get added is decided in step 3; for now they can only be read.)
-- -----------------------------------------------------------------------------
create table public.exchange_rates (
  rate_date  date primary key,
  usd_to_inr numeric(12, 4) not null check (usd_to_inr > 0)
);


-- =============================================================================
-- PRIVACY RULES
-- =============================================================================

alter table public.accounts            enable row level security;
alter table public.categories          enable row level security;
alter table public.trips               enable row level security;
alter table public.bills_subscriptions enable row level security;
alter table public.transactions        enable row level security;
alter table public.budgets             enable row level security;
alter table public.goals               enable row level security;
alter table public.investments         enable row level security;
alter table public.exchange_rates      enable row level security;

-- The same "owner only" rule for every private table.
-- (select auth.uid()) is wrapped in a select so Postgres works it out once per
-- query instead of once per row, which is much faster on big tables.
create policy "Owner only" on public.accounts     for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "Owner only" on public.categories   for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "Owner only" on public.trips        for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "Owner only" on public.transactions for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "Owner only" on public.budgets      for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "Owner only" on public.goals        for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "Owner only" on public.investments  for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "Anyone signed in can read rates" on public.exchange_rates
  for select to authenticated using (true);


-- bills_subscriptions: SEE your own, plus items your partner marked shared.
create policy "See own and shared items"
  on public.bills_subscriptions for select to authenticated
  using (
    user_id = (select auth.uid())
    or (
      is_shared
      and household_id = (select public.my_household_id())
      -- the person who added it must still be in your household
      and user_id in (
        select m.user_id from public.household_members m
        where m.household_id = (select public.my_household_id())
      )
    )
  );

-- ADD and EDIT only your own items. If an item is shared, it must be shared with
-- your own household, and "paid by" must be you or your partner.
-- A private item is always paid by you.
create policy "Add own items"
  on public.bills_subscriptions for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and (
      (not is_shared and paid_by = (select auth.uid()))
      or (
        is_shared
        and household_id = (select public.my_household_id())
        and paid_by in (
          select m.user_id from public.household_members m
          where m.household_id = (select public.my_household_id())
        )
      )
    )
  );

create policy "Edit own items"
  on public.bills_subscriptions for update to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and (
      (not is_shared and paid_by = (select auth.uid()))
      or (
        is_shared
        and household_id = (select public.my_household_id())
        and paid_by in (
          select m.user_id from public.household_members m
          where m.household_id = (select public.my_household_id())
        )
      )
    )
  );

create policy "Delete own items"
  on public.bills_subscriptions for delete to authenticated
  using (user_id = (select auth.uid()));


-- =============================================================================
-- STARTER CATEGORIES for every new user
-- This replaces the sign-up function from the first migration with one that
-- also adds a set of categories you can rename or delete later.
-- =============================================================================
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'display_name', ''));

  insert into public.categories (user_id, kind, name) values
    (new.id, 'income',  'Salary'),
    (new.id, 'income',  'Freelance'),
    (new.id, 'income',  'Interest & dividends'),
    (new.id, 'income',  'Other income'),
    (new.id, 'expense', 'Rent'),
    (new.id, 'expense', 'Utilities'),
    (new.id, 'expense', 'Groceries'),
    (new.id, 'expense', 'Dining out'),
    (new.id, 'expense', 'Transport'),
    (new.id, 'expense', 'Shopping'),
    (new.id, 'expense', 'Subscriptions'),
    (new.id, 'expense', 'Health'),
    (new.id, 'expense', 'Travel'),
    (new.id, 'expense', 'Gifts'),
    (new.id, 'expense', 'Other');
  return new;
end;
$$;


-- =============================================================================
-- LEAVING A HOUSEHOLD also un-shares its items
-- Replaces the version from the first migration: every shared item in the
-- household becomes private again (and paid by whoever added it), so nothing
-- is left pointing at a partner you are no longer linked with.
-- =============================================================================
create or replace function public.leave_household()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me  uuid := auth.uid();
  hid uuid;
begin
  select household_id into hid from public.household_members where user_id = me;
  if hid is null then
    return;
  end if;

  update public.bills_subscriptions
  set is_shared = false, household_id = null, paid_by = user_id
  where household_id = hid;

  delete from public.household_members where user_id = me;
  delete from public.households h
  where h.id = hid
    and not exists (select 1 from public.household_members m where m.household_id = hid);
end;
$$;
