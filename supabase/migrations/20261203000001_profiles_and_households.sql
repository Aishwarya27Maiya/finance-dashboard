-- =============================================================================
-- 1. PROFILES AND HOUSEHOLDS
--
-- Supabase already has a private table, auth.users, holding every login
-- (email, password hash…). We never touch it directly. Instead we keep our own
-- public.profiles table with one row per user for app settings.
--
-- A "household" links you and your partner. It is used ONLY so that items
-- marked "Shared" (bills and subscriptions) can be seen by both of you.
-- Everything else stays private to its owner.
--
-- Read docs/04-row-level-security.md alongside this file.
-- =============================================================================


-- -----------------------------------------------------------------------------
-- profiles: one row per login
-- -----------------------------------------------------------------------------
create table public.profiles (
  id               uuid primary key references auth.users (id) on delete cascade,
  display_name     text not null default '',
  default_currency text not null default 'USD' check (default_currency in ('USD', 'INR')),
  created_at       timestamptz not null default now()
);


-- -----------------------------------------------------------------------------
-- households: at most two people (you and your partner)
-- -----------------------------------------------------------------------------
create table public.households (
  id         uuid primary key default gen_random_uuid(),
  created_by uuid not null references auth.users (id) on delete cascade default auth.uid(),
  created_at timestamptz not null default now()
);

create table public.household_members (
  household_id uuid not null references public.households (id) on delete cascade,
  user_id      uuid not null references auth.users (id) on delete cascade,
  joined_at    timestamptz not null default now(),
  primary key (household_id, user_id),
  unique (user_id) -- a person belongs to at most one household
);

-- Invite codes: you create one, your partner types it in to join.
create table public.household_invites (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  code         text not null unique,
  created_by   uuid not null references auth.users (id) on delete cascade default auth.uid(),
  expires_at   timestamptz not null default now() + interval '7 days',
  used_by      uuid references auth.users (id) on delete set null,
  used_at      timestamptz
);


-- -----------------------------------------------------------------------------
-- Helper: which household am I in? (null if none)
--
-- "security definer" means the function runs with the permissions of whoever
-- created it, not the caller. We need that here because the privacy rules on
-- household_members themselves call this function; without it the rule would
-- check itself forever.
-- "set search_path = ''" is a safety habit for security definer functions:
-- every table name must be written in full (public.xxx) so nobody can trick it.
-- -----------------------------------------------------------------------------
create function public.my_household_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select household_id from public.household_members where user_id = (select auth.uid())
$$;


-- -----------------------------------------------------------------------------
-- Row Level Security (RLS): the privacy rules
--
-- Once RLS is enabled on a table, NOBODY can read or change a row unless a
-- policy below allows it. "to authenticated" means only signed-in users.
-- "using (...)" decides which existing rows you can see or change.
-- "with check (...)" decides what new or edited rows are allowed to look like.
-- -----------------------------------------------------------------------------
alter table public.profiles          enable row level security;
alter table public.households        enable row level security;
alter table public.household_members enable row level security;
alter table public.household_invites enable row level security;

-- You can see your own profile and your partner's (so the app can say "Paid by Sam").
create policy "See own and partner profile"
  on public.profiles for select to authenticated
  using (
    id = (select auth.uid())
    or id in (
      select user_id from public.household_members
      where household_id = (select public.my_household_id())
    )
  );

create policy "Edit own profile"
  on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

create policy "See my household"
  on public.households for select to authenticated
  using (id = (select public.my_household_id()));

create policy "See members of my household"
  on public.household_members for select to authenticated
  using (household_id = (select public.my_household_id()));

create policy "See invites I created"
  on public.household_invites for select to authenticated
  using (created_by = (select auth.uid()));

-- There are deliberately NO insert/update/delete policies on households,
-- household_members or household_invites. The only way to change them is through
-- the three functions below, which check the rules first.


-- -----------------------------------------------------------------------------
-- When someone signs up, create their profile automatically.
-- (Default categories are added by the next migration.)
-- -----------------------------------------------------------------------------
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'display_name', ''));
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();


-- -----------------------------------------------------------------------------
-- create_household_invite(): returns a code to give your partner.
-- Creates your household first if you don't have one yet.
-- -----------------------------------------------------------------------------
create function public.create_household_invite()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  me       uuid := auth.uid();
  hid      uuid;
  members  int;
  new_code text;
begin
  if me is null then
    raise exception 'You need to be signed in.';
  end if;

  select household_id into hid from public.household_members where user_id = me;

  if hid is null then
    insert into public.households (created_by) values (me) returning id into hid;
    insert into public.household_members (household_id, user_id) values (hid, me);
  end if;

  select count(*) into members from public.household_members where household_id = hid;
  if members >= 2 then
    raise exception 'Your household already has two people.';
  end if;

  -- Old unused codes stop working when a new one is made
  delete from public.household_invites where household_id = hid and used_by is null;

  new_code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
  insert into public.household_invites (household_id, code, created_by) values (hid, new_code, me);
  return new_code;
end;
$$;


-- -----------------------------------------------------------------------------
-- accept_household_invite(code): your partner joins your household.
-- -----------------------------------------------------------------------------
create function public.accept_household_invite(invite_code text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  me      uuid := auth.uid();
  inv     public.household_invites%rowtype;
  my_hid  uuid;
  members int;
begin
  if me is null then
    raise exception 'You need to be signed in.';
  end if;

  select * into inv from public.household_invites
  where code = upper(trim(invite_code)) and used_by is null and expires_at > now();

  if inv.id is null then
    raise exception 'That code is wrong or has expired. Ask your partner for a new one.';
  end if;

  if inv.created_by = me then
    raise exception 'This is your own code. Your partner needs to enter it.';
  end if;

  -- If you are alone in a household of your own, leave it so you can join theirs.
  select household_id into my_hid from public.household_members where user_id = me;
  if my_hid is not null then
    select count(*) into members from public.household_members where household_id = my_hid;
    if members > 1 then
      raise exception 'You are already in a household with someone. Leave it first.';
    end if;
    delete from public.household_members where user_id = me;
    delete from public.households where id = my_hid;
  end if;

  select count(*) into members from public.household_members where household_id = inv.household_id;
  if members >= 2 then
    raise exception 'That household already has two people.';
  end if;

  insert into public.household_members (household_id, user_id) values (inv.household_id, me);
  update public.household_invites set used_by = me, used_at = now() where id = inv.id;
  return inv.household_id;
end;
$$;


-- -----------------------------------------------------------------------------
-- leave_household(): stop sharing. Your private data is not affected.
-- -----------------------------------------------------------------------------
create function public.leave_household()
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

  delete from public.household_members where user_id = me;
  -- Remove the household once nobody is left in it
  delete from public.households h
  where h.id = hid
    and not exists (select 1 from public.household_members m where m.household_id = hid);
end;
$$;


-- Only signed-in users may call these functions.
revoke execute on function public.my_household_id()              from public, anon;
revoke execute on function public.create_household_invite()      from public, anon;
revoke execute on function public.accept_household_invite(text)  from public, anon;
revoke execute on function public.leave_household()              from public, anon;
revoke execute on function public.handle_new_user()              from public, anon, authenticated;
grant  execute on function public.my_household_id()              to authenticated;
grant  execute on function public.create_household_invite()      to authenticated;
grant  execute on function public.accept_household_invite(text)  to authenticated;
grant  execute on function public.leave_household()              to authenticated;
