-- -----------------------------------------------------------------------------
-- Categories that match the credit card statement
--
-- The card's CSV has a Category column ("Food & Drink", "Gas", ...). Using the
-- same names lets the import copy the card's category straight across.
--
-- For everyone who already has an account:
--   Dining out -> Food & Drink         renamed, so transactions and budgets keep it
--   Gifts      -> Gifts & Donations    renamed
--   Utilities  -> Bills & Utilities    renamed
--   Health     -> removed: its transactions become uncategorised and its budgets go
--   Shopping, Gas, Travel, Personal, Professional Services, Home,
--   Health & Wellness and Entertainment added where missing
--   Payment done added, for paying off a credit card; card payments already
--   imported (from the card or the bank statement) become transfers filed under it,
--   so they're not counted as income or spending
--
-- Safe to run twice: every step checks what is already there.
--
-- The app makes all of these changes by itself when it loads (see
-- src/features/categories/api.js), plus the later description rules (Costco Gas,
-- Bilt, PG&E, Zelle/Venmo, tax, transfers to India, Robinhood, more card payments),
-- so running this file is optional.
-- -----------------------------------------------------------------------------

-- 1. Renames (skipped for anyone who already has a category with the new name)
update public.categories c
set name = r.new_name
from (values
  ('Dining out', 'Food & Drink'),
  ('Gifts',      'Gifts & Donations'),
  ('Utilities',  'Bills & Utilities')
) as r(old_name, new_name)
where c.kind = 'expense'
  and c.name = r.old_name
  and not exists (
    select 1 from public.categories o
    where o.user_id = c.user_id and o.kind = 'expense' and o.name = r.new_name
  );

-- 2. Remove the old names that are still left (Health, and any old name whose
--    new name already existed). Transactions become uncategorised (on delete set null);
--    budgets for these categories are deleted (on delete cascade).
delete from public.categories
where kind = 'expense'
  and name in ('Dining out', 'Gifts', 'Utilities', 'Health');

-- 3. Add the card's categories for everyone who doesn't have them yet
insert into public.categories (user_id, kind, name)
select u.id, 'expense', n.name
from auth.users u
cross join (values
  ('Food & Drink'),
  ('Shopping'),
  ('Gifts & Donations'),
  ('Personal'),
  ('Bills & Utilities'),
  ('Gas'),
  ('Travel'),
  ('Professional Services'),
  ('Home'),
  ('Health & Wellness'),
  ('Entertainment'),
  ('Rent'),
  ('Other'),
  ('Transfer to India'),
  ('Tax'),
  ('Investment')
) as n(name)
on conflict (user_id, kind, name) do nothing;

insert into public.categories (user_id, kind, name)
select u.id, 'income', n.name
from auth.users u
cross join (values ('Payment done'), ('Tax')) as n(name)
on conflict (user_id, kind, name) do nothing;

-- 4. Card payments already imported become transfers filed under Payment done,
--    so no total counts them as income or spending. Lines you put in another
--    category are left alone. The patterns match cardPaymentSide() in
--    src/features/import/categorize.js.

-- 4a. On the card: money in on a credit card, or "Payment Thank You".
--     The card becomes the "to" side; the bank it came from isn't known.
update public.transactions t
set type = 'transfer',
    transfer_account_id = t.account_id,
    account_id = null,
    category_id = c.id
from public.categories c
where c.user_id = t.user_id
  and c.kind = 'income'
  and c.name = 'Payment done'
  and t.type = 'income'
  and t.account_id is not null
  and (
    t.category_id = c.id
    or (
      t.category_id is null
      and (
        t.merchant ~* 'payment\s*-?\s*thank\s*you'
        or exists (
          select 1 from public.accounts a
          where a.id = t.account_id and a.user_id = t.user_id and a.kind = 'credit_card'
        )
      )
    )
  );

-- 4b. On the bank: money out that reads like paying a card ("CHASE CREDIT CRD AUTOPAY")
update public.transactions t
set type = 'transfer',
    category_id = c.id
from public.categories c
where c.user_id = t.user_id
  and c.kind = 'income'
  and c.name = 'Payment done'
  and t.type = 'expense'
  and t.category_id is null
  and not exists (
    select 1 from public.accounts a
    where a.id = t.account_id and a.user_id = t.user_id and a.kind = 'credit_card'
  )
  and (
    t.merchant ~* 'credit ?(card|crd)|card ?member|cc ?(payment|pymt|pmt|bill)'
    or t.merchant ~* 'amex|american express|discover|apple ?card|applecard'
  )
  and t.merchant ~* 'pay|pymt|pmt|bill';

-- 4c. Memberships (Amazon Prime, Costco annual renewal) are subscriptions, even
--     when the card called them Shopping (same pattern as membership in
--     src/features/import/categorize.js)
update public.transactions t
set category_id = c.id
from public.categories c
where c.user_id = t.user_id
  and c.kind = 'expense'
  and c.name = 'Subscriptions'
  and t.type = 'expense'
  and t.category_id is distinct from c.id
  and t.merchant ~* 'amazon ?prime|amzn ?prime|prime ?video|prime membership|costco.*(renewal|membership)|sam''?s club.*(renewal|membership)';

-- 5. New accounts start with the same list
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
    (new.id, 'income',  'Payment done'),
    (new.id, 'income',  'Tax'),
    (new.id, 'expense', 'Rent'),
    (new.id, 'expense', 'Bills & Utilities'),
    (new.id, 'expense', 'Groceries'),
    (new.id, 'expense', 'Food & Drink'),
    (new.id, 'expense', 'Transport'),
    (new.id, 'expense', 'Gas'),
    (new.id, 'expense', 'Shopping'),
    (new.id, 'expense', 'Subscriptions'),
    (new.id, 'expense', 'Personal'),
    (new.id, 'expense', 'Professional Services'),
    (new.id, 'expense', 'Home'),
    (new.id, 'expense', 'Health & Wellness'),
    (new.id, 'expense', 'Entertainment'),
    (new.id, 'expense', 'Transfer to India'),
    (new.id, 'expense', 'Tax'),
    (new.id, 'expense', 'Investment'),
    (new.id, 'expense', 'Travel'),
    (new.id, 'expense', 'Gifts & Donations'),
    (new.id, 'expense', 'Other');
  return new;
end;
$$;
