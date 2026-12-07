// Runs the migrations on a throwaway in-memory Postgres and checks the privacy rules.
// Run with: npm run test:db   (no Supabase account needed)

import { PGlite } from '@electric-sql/pglite'
import fs from 'node:fs'
import path from 'node:path'

const dir = process.argv[2]
const db = new PGlite()

// Minimal stand-in for what Supabase provides
await db.exec(`
  create role anon nologin; create role authenticated nologin;
  create schema auth;
  create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to authenticated, anon;
  grant execute on function auth.uid() to authenticated, anon;
`)

for (const f of fs
  .readdirSync(dir)
  .filter((f) => f.endsWith('.sql'))
  .sort()) {
  await db.exec(fs.readFileSync(path.join(dir, f), 'utf8'))
  console.log('applied', f)
}

const A = '00000000-0000-0000-0000-00000000000a'
const B = '00000000-0000-0000-0000-00000000000b'
const C = '00000000-0000-0000-0000-00000000000c'
for (const [id, n] of [
  [A, 'Alex'],
  [B, 'Bo'],
  [C, 'Cy'],
]) {
  await db.query(`insert into auth.users values ($1, $2, $3)`, [id, n + '@x.com', { display_name: n }])
}

let failures = 0
async function as(uid, sql, params) {
  await db.exec(`reset role; set role authenticated; select set_config('request.jwt.claim.sub', '${uid}', false);`)
  try {
    return await db.query(sql, params)
  } finally {
    await db.exec('reset role')
  }
}
function check(name, ok) {
  console.log(ok ? 'PASS' : 'FAIL', name)
  if (!ok) failures++
}
async function expectError(name, fn) {
  try {
    await fn()
    check(name + ' (expected error)', false)
  } catch (e) {
    check(name + ' → ' + e.message.slice(0, 70), true)
  }
}

const n = async (uid, t) => (await as(uid, `select count(*)::int c from public.${t}`)).rows[0].c
check('signup creates profile', (await n(A, 'profiles')) === 1)
check('signup creates 25 categories', (await n(A, 'categories')) === 25)

// Private data
await as(A, `insert into public.accounts (name, kind, last4) values ('Chase', 'credit_card', '1234')`)
check('owner sees own account', (await n(A, 'accounts')) === 1)
check('other user cannot see it', (await n(B, 'accounts')) === 0)
await expectError('cannot insert row for someone else', () =>
  as(B, `insert into public.accounts (user_id, name, kind) values ($1, 'x', 'cash')`, [A]),
)
await expectError('last4 must be 4 digits', () =>
  as(A, `insert into public.accounts (name, kind, last4) values ('x', 'cash', '41111111')`),
)
const accA = (await as(A, `select id from public.accounts`)).rows[0].id
await expectError('cannot link a transaction to someone else’s account', () =>
  as(
    B,
    `insert into public.transactions (occurred_on, type, amount, account_id) values ('2026-12-01','expense',5,$1)`,
    [accA],
  ),
)
await as(
  A,
  `insert into public.transactions (occurred_on, type, amount, account_id) values ('2026-12-01','expense',5,$1)`,
  [accA],
)
check('transaction saved for owner', (await n(A, 'transactions')) === 1)

// Household
await expectError('cannot share before having a household', () =>
  as(
    A,
    `insert into public.bills_subscriptions (name, amount, is_shared, household_id) values ('Rent', 1000, true, gen_random_uuid())`,
  ),
)
const code = (await as(A, `select public.create_household_invite() c`)).rows[0].c
check('invite code created: ' + code, /^[0-9A-F]{8}$/.test(code))
await expectError('cannot accept own code', () => as(A, `select public.accept_household_invite($1)`, [code]))
await expectError('wrong code rejected', () => as(B, `select public.accept_household_invite('ZZZZZZZZ')`))
await as(B, `select public.accept_household_invite($1)`, [code.toLowerCase()])
check('partner joined; A sees 2 members', (await n(A, 'household_members')) === 2)
check('B sees A profile', (await n(B, 'profiles')) === 2)
check('C sees only own profile', (await n(C, 'profiles')) === 1)
await expectError('code works only once', () => as(C, `select public.accept_household_invite($1)`, [code]))
await expectError('household max two', () => as(A, `select public.create_household_invite()`))

const hid = (await as(A, `select public.my_household_id() h`)).rows[0].h
// A records rent, shared, paid by B
await as(
  A,
  `insert into public.bills_subscriptions (name, kind, amount, is_shared, household_id, paid_by) values ('Rent','bill',1250,true,$1,$2)`,
  [hid, B],
)
// A private Netflix
await as(A, `insert into public.bills_subscriptions (name, amount) values ('Netflix', 15.49)`)
check('A sees both own items', (await n(A, 'bills_subscriptions')) === 2)
check('B sees only the shared one', (await n(B, 'bills_subscriptions')) === 1)
check('C sees none', (await n(C, 'bills_subscriptions')) === 0)
const upd = await as(B, `update public.bills_subscriptions set amount = 1 where name = 'Rent' returning id`)
check('B cannot edit A’s shared item', upd.rows.length === 0)
await expectError('private item cannot be paid by partner', () =>
  as(A, `insert into public.bills_subscriptions (name, amount, paid_by) values ('X', 1, $1)`, [B]),
)
await expectError('shared item cannot be paid by outsider', () =>
  as(
    A,
    `insert into public.bills_subscriptions (name, amount, is_shared, household_id, paid_by) values ('X',1,true,$1,$2)`,
    [hid, C],
  ),
)
await expectError('outsider cannot share into the household', () =>
  as(C, `insert into public.bills_subscriptions (name, amount, is_shared, household_id) values ('X',1,true,$1)`, [hid]),
)

// Leaving
await as(A, `select public.leave_household()`)
check('after A leaves, B no longer sees A’s shared rent', (await n(B, 'bills_subscriptions')) === 0)
check('A still sees own items', (await n(A, 'bills_subscriptions')) === 2)
check('B household still exists with 1 member', (await n(B, 'household_members')) === 1)
const rent = (
  await as(
    A,
    `select is_shared, household_id, paid_by = user_id as own from public.bills_subscriptions where name = 'Rent'`,
  )
).rows[0]
check('rent became private and paid by A', !rent.is_shared && rent.household_id === null && rent.own)
await as(A, `update public.bills_subscriptions set amount = 1300 where name = 'Rent'`)
check(
  'A can still edit it',
  (await as(A, `select amount from public.bills_subscriptions where name='Rent'`)).rows[0].amount === '1300.00',
)

// Exchange rates
const saved = (
  await as(A, `select public.save_exchange_rates($1::jsonb) n`, [
    JSON.stringify([
      { date: '2026-12-01', rate: 92.5 },
      { date: '2026-12-02', rate: 5 },
      { date: '2999-01-01', rate: 90 },
    ]),
  ])
).rows[0].n
check('only sensible rates are saved', saved === 1)
const again = (
  await as(B, `select public.save_exchange_rates($1::jsonb) n`, [JSON.stringify([{ date: '2026-12-01', rate: 150 }])])
).rows[0].n
check('existing rate is never overwritten', again === 0)
await expectError('rates cannot be written directly', () =>
  as(A, `insert into public.exchange_rates values ('2026-11-01', 90)`),
)
check('everyone can read rates', (await n(C, 'exchange_rates')) === 1)

// Cross-currency transfer
const inr = (
  await as(A, `insert into public.accounts (name, kind, currency) values ('HDFC', 'bank', 'INR') returning id`)
).rows[0].id
await as(
  A,
  `insert into public.transactions (occurred_on, type, amount, account_id, transfer_account_id, transfer_amount) values ('2026-12-02','transfer',1000,$1,$2,92500)`,
  [accA, inr],
)
check('USD→INR transfer saved', (await n(A, 'transactions')) === 2)
const bal = Object.fromEntries(
  (await as(A, `select account_id, balance from public.account_balances`)).rows.map((r) => [
    r.account_id,
    Number(r.balance),
  ]),
)
check('balances: card −1005, INR account +92500', bal[accA] === -1005 && bal[inr] === 92500)
check('B sees no balances of A', (await n(B, 'account_balances')) === 0)
await expectError('transfer_amount only on transfers', () =>
  as(
    A,
    `insert into public.transactions (occurred_on, type, amount, transfer_amount) values ('2026-12-02','expense',5,5)`,
  ),
)

// Goals: the same calls the Goals page makes (add, add money, edit, delete), and privacy
await as(
  A,
  `insert into public.goals (name, target_amount, saved_amount, currency, target_date) values ('Emergency fund', 5000, 0, 'USD', null)`,
)
const goal = (
  await as(A, `select id, name, target_amount, saved_amount, currency, target_date, created_at from public.goals`)
).rows[0]
check('A can add a goal', goal?.name === 'Emergency fund')
await as(A, `update public.goals set name = 'Emergency fund', saved_amount = 250 where id = $1`, [goal.id])
check(
  'add money updates saved',
  (await as(A, `select saved_amount from public.goals where id = $1`, [goal.id])).rows[0].saved_amount === '250.00',
)
check("B cannot see A's goal", (await n(B, 'goals')) === 0)
const stolen = await as(B, `update public.goals set saved_amount = 1 where id = $1 returning id`, [goal.id])
check("B cannot change A's goal", stolen.rows.length === 0)
await expectError('a goal needs a target above 0', () =>
  as(A, `insert into public.goals (name, target_amount) values ('x', 0)`),
)
await as(A, `delete from public.goals where id = $1`, [goal.id])
check('A can delete a goal', (await n(A, 'goals')) === 0)

// Migration 6 on someone who signed up with the old category list
const D = '00000000-0000-0000-0000-00000000000d'
await db.query(`insert into auth.users values ($1, 'd@x.com', '{}')`, [D])
await db.query(`delete from public.categories where user_id = $1`, [D])
await db.query(
  `insert into public.categories (user_id, kind, name)
   select $1, 'expense', unnest(array['Dining out','Gifts','Utilities','Health','Shopping','Groceries'])`,
  [D],
)
const catD = async (name) =>
  (await db.query(`select id from public.categories where user_id = $1 and name = $2`, [D, name])).rows[0]?.id
await as(
  D,
  `insert into public.transactions (type, amount, currency, occurred_on, category_id) values ('expense', 20, 'USD', '2026-11-02', $1)`,
  [await catD('Dining out')],
)
await as(
  D,
  `insert into public.transactions (type, amount, currency, occurred_on, category_id) values ('expense', 30, 'USD', '2026-11-03', $1)`,
  [await catD('Health')],
)
await as(D, `insert into public.budgets (category_id, month, amount, currency) values ($1, '2026-11-01', 100, 'USD')`, [
  await catD('Dining out'),
])
// Card payments: money in on a card, "Payment Thank You" on another account, and a refund already categorised
await db.query(`insert into public.categories (user_id, kind, name) values ($1, 'income', 'Refunds')`, [D])
await as(D, `insert into public.accounts (name, kind) values ('Sapphire', 'credit_card'), ('Checking', 'bank')`)
const accD = async (name) => (await as(D, `select id from public.accounts where name = $1`, [name])).rows[0].id
const refundsD = (await db.query(`select id from public.categories where user_id = $1 and name = 'Refunds'`, [D]))
  .rows[0].id
await as(
  D,
  `insert into public.transactions (type, amount, currency, occurred_on, account_id, merchant, category_id) values
     ('income', 500, 'USD', '2026-11-05', $1, 'AUTOPAY', null),
     ('income', 40, 'USD', '2026-11-06', $1, 'AMAZON RETURN', $3),
     ('income', 300, 'USD', '2026-11-07', $2, 'Payment Thank You-Mobile', null),
     ('expense', 500, 'USD', '2026-11-08', $2, 'CHASE CREDIT CRD AUTOPAY', null),
     ('expense', 90, 'USD', '2026-11-09', $2, 'PG&E AUTOPAY', null)`,
  [await accD('Sapphire'), await accD('Checking'), refundsD],
)
// A user with their own Subscriptions category and an Amazon Prime charge filed as Shopping (user A)
const shopA = (await as(A, `select id from public.categories where name = 'Shopping'`)).rows[0].id
await as(
  A,
  `insert into public.transactions (type, amount, currency, occurred_on, merchant, category_id) values
     ('expense', 14.99, 'USD', '2026-11-10', 'Amazon Prime*2K4AB12', $1),
     ('expense', 25.00, 'USD', '2026-11-11', 'AMAZON MKTPL*XY99', $1),
     ('expense', 65.00, 'USD', '2026-11-12', 'COSTCO *ANNUAL RENEWAL', $1)`,
  [shopA],
)
const migration6 = fs.readFileSync(path.join(dir, '20261203000006_card_categories.sql'), 'utf8')
await db.exec(migration6)
await db.exec(migration6) // safe to run twice
const namesD = (await db.query(`select name from public.categories where user_id = $1 order by name`, [D])).rows.map(
  (r) => r.name,
)
check(
  'migration 6: card categories in, old ones out',
  JSON.stringify(namesD) ===
    JSON.stringify([
      'Bills & Utilities',
      'Entertainment',
      'Food & Drink',
      'Gas',
      'Gifts & Donations',
      'Groceries',
      'Health & Wellness',
      'Home',
      'Investment',
      'Other',
      'Payment done',
      'Personal',
      'Professional Services',
      'Refunds',
      'Rent',
      'Shopping',
      'Tax',
      'Tax',
      'Transfer to India',
      'Travel',
    ]),
)
const txD = (
  await as(
    D,
    `select t.amount, c.name from public.transactions t left join public.categories c on c.id = t.category_id where t.type = 'expense' and t.merchant is null order by t.occurred_on`,
  )
).rows
check('migration 6: Dining out transactions are now Food & Drink', txD[0].name === 'Food & Drink')
check('migration 6: Health transactions are uncategorised, not deleted', txD.length === 2 && txD[1].name === null)
check('migration 6: Dining out budget kept as Food & Drink', (await n(D, 'budgets')) === 1)
check('migration 6: other users keep their own categories', (await n(A, 'categories')) === 25)

const paymentsD = (
  await as(
    D,
    `select t.merchant, t.type, fa.name as from_account, ta.name as to_account, c.name as category
       from public.transactions t
       left join public.categories c on c.id = t.category_id
       left join public.accounts fa on fa.id = t.account_id
       left join public.accounts ta on ta.id = t.transfer_account_id
      where t.merchant is not null
      order by t.occurred_on`,
  )
).rows.map((r) => [r.merchant, r.type, r.from_account, r.to_account, r.category].join(' | '))
check(
  'migration 6: card payments become Payment done transfers, everything else kept',
  JSON.stringify(paymentsD) ===
    JSON.stringify([
      'AUTOPAY | transfer |  | Sapphire | Payment done',
      'AMAZON RETURN | income | Sapphire |  | Refunds',
      'Payment Thank You-Mobile | transfer |  | Checking | Payment done',
      'CHASE CREDIT CRD AUTOPAY | transfer | Checking |  | Payment done',
      'PG&E AUTOPAY | expense | Checking |  | ',
    ]),
)
const balancesD = (
  await as(
    D,
    `select a.name, b.balance from public.account_balances b join public.accounts a on a.id = b.account_id order by a.name`,
  )
).rows.map((r) => `${r.name} ${r.balance}`)
check(
  'migration 6: balances unchanged by the switch to transfers',
  JSON.stringify(balancesD) === JSON.stringify(['Checking -290.00', 'Sapphire 540.00']),
)

const primeA = (
  await as(
    A,
    `select t.merchant, c.name from public.transactions t join public.categories c on c.id = t.category_id where t.merchant ilike 'amazon%' or t.merchant ilike 'costco%' order by t.occurred_on`,
  )
).rows.map((r) => `${r.merchant}: ${r.name}`)
check(
  'migration 6: Amazon Prime and Costco renewal move to Subscriptions, other Amazon stays Shopping',
  JSON.stringify(primeA) ===
    JSON.stringify([
      'Amazon Prime*2K4AB12: Subscriptions',
      'AMAZON MKTPL*XY99: Shopping',
      'COSTCO *ANNUAL RENEWAL: Subscriptions',
    ]),
)

// anon (not signed in) sees nothing
await db.exec(`set role anon`)
try {
  await db.query(`select * from public.profiles`)
  check('anon blocked', false)
} catch {
  check('anon cannot read tables', true)
}
await db.exec('reset role')

console.log(failures ? `\n${failures} FAILED` : '\nALL PASSED')
process.exit(failures ? 1 : 0)
