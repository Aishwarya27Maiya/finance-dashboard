-- =============================================================================
-- 4. EXCHANGE RATES AND CROSS-CURRENCY TRANSFERS
-- =============================================================================


-- -----------------------------------------------------------------------------
-- Transfers between your own accounts can change currency
-- (e.g. send $1,000 from a US account, receive ₹92,500 in an Indian one).
-- amount          = what left the source account, in its currency
-- transfer_amount = what arrived, in the destination account's currency
-- -----------------------------------------------------------------------------
alter table public.transactions
  add column transfer_amount numeric(14, 2) check (transfer_amount > 0),
  add constraint transfer_amount_only_on_transfers check (type = 'transfer' or transfer_amount is null);


-- -----------------------------------------------------------------------------
-- Saving exchange rates
--
-- The app fetches daily USD→INR rates from frankfurter.dev (European Central
-- Bank data, free, no key) and stores them so past totals never change.
--
-- Users can't write to exchange_rates directly. This function accepts a list
-- of {date, rate} and only keeps sensible values: rates between 40 and 200,
-- dates not in the future, and never overwrites a rate already saved.
-- -----------------------------------------------------------------------------
create function public.save_exchange_rates(rates jsonb)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  saved int;
begin
  if auth.uid() is null then
    raise exception 'You need to be signed in.';
  end if;

  insert into public.exchange_rates (rate_date, usd_to_inr)
  select (r ->> 'date')::date, (r ->> 'rate')::numeric
  from jsonb_array_elements(rates) as r
  where (r ->> 'rate')::numeric between 40 and 200
    and (r ->> 'date')::date <= current_date
    and (r ->> 'date')::date >= date '2000-01-01'
  on conflict (rate_date) do nothing;

  get diagnostics saved = row_count;
  return saved;
end;
$$;

revoke execute on function public.save_exchange_rates(jsonb) from public, anon;
grant  execute on function public.save_exchange_rates(jsonb) to authenticated;


-- -----------------------------------------------------------------------------
-- account_balances: each account's current balance, worked out in the database
--
--   opening balance
--   + income into it − expenses from it
--   − transfers out of it + transfers into it
--
-- "security_invoker" makes the view run with YOUR permissions, so the privacy
-- rules on accounts and transactions still apply: you only get your own accounts.
-- -----------------------------------------------------------------------------
create view public.account_balances
with (security_invoker = true)
as
select
  a.id as account_id,
  a.opening_balance
    + coalesce((
        select sum(case when t.type = 'income' then t.amount else -t.amount end)
        from public.transactions t
        where t.account_id = a.id
      ), 0)
    + coalesce((
        select sum(coalesce(t.transfer_amount, t.amount))
        from public.transactions t
        where t.transfer_account_id = a.id
      ), 0) as balance
from public.accounts a;

grant select on public.account_balances to authenticated;
revoke all on public.account_balances from anon;
