// Tests for the Subscriptions & bills sums. Run with: npm test
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { chargesFor, monthlyCost, monthlyHistory, priceRise, renewalDays } from '../src/features/subscriptions/calc.js'

const tx = (id, occurred_on, amount, merchant, bill_id = null) => ({
  id,
  occurred_on,
  type: 'expense',
  amount,
  currency: 'USD',
  merchant,
  bill_id,
})

test('monthly cost of each frequency', () => {
  assert.equal(monthlyCost(120, 'yearly'), 10)
  assert.equal(monthlyCost(30, 'quarterly'), 10)
  assert.equal(monthlyCost(15, 'monthly'), 15)
  assert.equal(Math.round(monthlyCost(10, 'weekly') * 100) / 100, 43.33)
})

test('charges are matched by link or by merchant name and a close amount', () => {
  const bill = { id: 'b1', name: 'Netflix', amount: 17.99, currency: 'USD' }
  const txs = [
    tx('1', '2026-10-06', 15.49, 'NETFLIX.COM'),
    tx('2', '2026-11-06', 17.99, 'Netflix', 'b1'),
    tx('3', '2026-11-10', 120, 'NETFLIX gift cards'), // too far from the price
    tx('4', '2026-11-12', 17.99, 'Spotify'), // different merchant
    tx('5', '2026-11-20', 17.99, 'Netflix', 'other-bill'), // linked to another bill
  ]
  assert.deepEqual(
    chargesFor(bill, txs).map((t) => t.id),
    ['1', '2'],
  )
})

test('price rise is found when the latest charge costs more', () => {
  const charges = [
    { occurred_on: '2026-07-12', amount: 10.99 },
    { occurred_on: '2026-08-12', amount: 10.99 },
    { occurred_on: '2026-09-12', amount: 11.99 },
    { occurred_on: '2026-10-12', amount: 11.99 },
  ]
  assert.deepEqual(priceRise(charges, '2026-12-03'), { from: 10.99, to: 11.99, since: '2026-09-12' })
  // Too long ago to mention
  assert.equal(priceRise(charges, '2027-06-01'), null)
  // A price drop or no change isn't a rise
  assert.equal(priceRise([...charges, { occurred_on: '2026-11-12', amount: 9.99 }], '2026-12-03'), null)
  assert.equal(priceRise(charges.slice(0, 2), '2026-12-03'), null)
})

test('renewal days put each item on its day and add them up', () => {
  const days = renewalDays(
    [
      { id: 'a', name: 'A', due: '2026-12-03', amount: 5 },
      { id: 'b', name: 'B', due: '2026-12-05', amount: 7 },
      { id: 'c', name: 'C', due: '2026-12-05', amount: 3 },
      { id: 'd', name: 'D', due: '2027-01-10', amount: 9 }, // past 30 days
    ],
    '2026-12-03',
  )
  assert.equal(days.length, 30)
  assert.equal(days[0].total, 5)
  assert.equal(days[2].date, '2026-12-05')
  assert.equal(days[2].total, 10)
  assert.equal(
    days.reduce((s, d) => s + d.items.length, 0),
    3,
  )
})

test('monthly history covers 12 months and counts a charge once', () => {
  const charge = { occurred_on: '2026-11-06', amount: 20, currency: 'USD' }
  const months = monthlyHistory(
    [charge, charge, { occurred_on: '2025-11-30', amount: 99, currency: 'USD' }],
    '2026-12-03',
    (a) => a,
  )
  assert.equal(months.length, 12)
  assert.equal(months[0].key, '2026-01')
  assert.equal(months.at(-1)?.key, '2026-12')
  assert.equal(months.find((m) => m.key === '2026-11')?.total, 20)
})

test('everything in the Subscriptions category becomes an item, one per merchant', async () => {
  const { subscriptionsFromCategory } = await import('../src/features/import/subscriptions.js')
  const sub = (id, occurred_on, amount, merchant, category_id = 'subs') => ({
    ...tx(id, occurred_on, amount, merchant),
    category_id,
    account_id: 'card',
  })
  const txs = [
    sub('1', '2026-10-03', 15.49, 'NETFLIX.COM 866-579-7172'),
    sub('2', '2026-11-03', 15.49, 'NETFLIX.COM 866-579-7172'),
    sub('3', '2026-03-14', 65, 'COSTCO *ANNUAL RENEWAL'), // once: a membership, so yearly
    sub('4', '2026-11-20', 9.99, 'SPOTIFY USA'), // once: monthly
    sub('5', '2025-01-05', 4.99, 'OLD APP STORE THING'), // long gone: cancelled
    sub('6', '2026-11-21', 80, 'COSTCO WHSE #123', 'groceries'), // another category: ignored
  ]
  const found = subscriptionsFromCategory(txs, 'subs', '2026-12-04')
  const by = Object.fromEntries(found.map((f) => [f.name, f]))
  assert.deepEqual(Object.keys(by).sort(), ['Costco Annual Renewal', 'Netflix', 'Old App Store Thing', 'Spotify Usa'])
  assert.equal(by.Netflix.frequency, 'monthly')
  assert.equal(by.Netflix.nextDue, '2026-12-03' < '2026-12-04' ? '2027-01-03' : '2026-12-03')
  assert.equal(by['Costco Annual Renewal'].frequency, 'yearly')
  assert.equal(by['Costco Annual Renewal'].nextDue, '2027-03-14')
  assert.equal(by['Spotify Usa'].nextDue, '2026-12-20')
  assert.equal(by['Old App Store Thing'].active, false)
  assert.equal(by.Netflix.active, true)
  // Already tracked ones are skipped
  const tracked = subscriptionsFromCategory(txs, 'subs', '2026-12-04', (key) => key.startsWith('netflix'))
  assert.ok(!tracked.some((f) => f.name === 'Netflix'))
})

test('monthly or yearly: a subscription is read the way it is actually charged', async () => {
  const { subscriptionsFromCategory } = await import('../src/features/import/subscriptions.js')
  const sub = (occurred_on, amount, merchant, category_id = 'subs') => ({
    ...tx(merchant + occurred_on, occurred_on, amount, merchant),
    category_id,
    account_id: 'card',
  })
  const laterShopping = sub('2026-11-28', 40, 'SAFEWAY', 'groceries')
  const read = (txs) =>
    subscriptionsFromCategory(txs, 'subs', '2026-12-04').map((f) => [f.amount, f.frequency, f.nextDue, f.active])

  // Paid once for the whole year, with no second charge in the months after: yearly
  assert.deepEqual(read([sub('2026-03-10', 139, 'Amazon Prime*AB12C'), laterShopping]), [
    [139, 'yearly', '2027-03-10', true],
  ])
  // Only one statement imported: too soon to tell, so monthly
  assert.deepEqual(read([sub('2026-03-10', 11.99, 'SPOTIFY USA'), sub('2026-03-28', 40, 'SAFEWAY', 'g')]), [
    [11.99, 'monthly', '2026-12-10', true],
  ])
  // Monthly charges with a different reference code each time are one subscription
  assert.deepEqual(
    read([
      sub('2026-09-10', 14.99, 'Amazon Prime*AB12C'),
      sub('2026-10-10', 14.99, 'Amazon Prime*XY34Q'),
      sub('2026-11-10', 14.99, 'Amazon Prime*KL9MN'),
    ]),
    [[14.99, 'monthly', '2026-12-10', true]],
  )
  // Paid yearly two years running
  assert.deepEqual(read([sub('2025-12-01', 180, 'NETFLIX.COM'), sub('2026-12-01', 180, 'NETFLIX.COM')]), [
    [180, 'yearly', '2027-12-01', true],
  ])
  // One merchant, two subscriptions at different prices
  assert.deepEqual(
    read([
      sub('2026-10-05', 2.99, 'APPLE.COM/BILL'),
      sub('2026-10-12', 9.99, 'APPLE.COM/BILL'),
      sub('2026-11-05', 2.99, 'APPLE.COM/BILL'),
      sub('2026-11-12', 9.99, 'APPLE.COM/BILL'),
    ]),
    [
      [2.99, 'monthly', '2026-12-05', true],
      [9.99, 'monthly', '2026-12-12', true],
    ],
  )
  // Monthly that stopped in May: cancelled
  assert.deepEqual(
    read([
      sub('2026-03-02', 9.99, 'HULU'),
      sub('2026-04-02', 9.99, 'HULU'),
      sub('2026-05-02', 9.99, 'HULU'),
      laterShopping,
    ]),
    [[9.99, 'monthly', '2027-01-02', false]],
  )
})

test('Amazon Prime with a new code every month: one monthly item, and old duplicates merged', async () => {
  const { subscriptionsFromCategory, tidyCodedItems } = await import('../src/features/import/subscriptions.js')
  const codes = [
    ['2026-01-11', 16.4, 'VK3L90T83'],
    ['2026-03-21', 2.18, '3D45J40B3'], // a one-off part charge
    ['2026-03-28', 16.4, 'NV8WG6LL3'],
    ['2026-04-28', 16.4, 'AF4BL6413'],
    ['2026-05-28', 16.4, 'X48J35QQ3'],
    ['2026-06-28', 16.4, '230YO2B03'],
    ['2026-07-28', 16.4, 'X985120Q3'],
    ['2026-08-28', 16.4, 'MN4F03GX3'],
    ['2026-09-28', 16.4, '7V8PY4LV3'],
    ['2026-10-28', 16.4, 'ER4QA9DU3'],
    ['2026-11-28', 16.4, 'OT2K63893'],
  ]
  const txs = codes.map(([d, a, c]) => ({
    ...tx(c, d, a, `AMAZON PRIME*${c}`),
    category_id: 'subs',
    account_id: 'card',
  }))
  const items = subscriptionsFromCategory(txs, 'subs', '2026-12-04')
  assert.deepEqual(
    items.map((i) => [i.name, i.amount, i.frequency, i.nextDue, i.active]),
    [['Amazon Prime', 16.4, 'monthly', '2026-12-28', true]],
  )

  // What the first version saved: one item per charge, named with its code
  const saved = [
    { id: 'oct', name: 'Amazon Prime Er4qa9du3', amount: 16.4 },
    { id: 'nov', name: 'Amazon Prime Ot2k', amount: 16.4 },
    { id: 'sep', name: 'Amazon Prime 7v8py4lv3', amount: 16.4 },
    { id: 'mar', name: 'Amazon Prime 3d45j40b3', amount: 2.18 },
    { id: 'mine', name: 'Netflix', amount: 15.49 }, // yours: never touched
  ]
  const tidy = tidyCodedItems(saved, items)
  assert.equal(tidy.update.length, 1)
  assert.deepEqual(tidy.update[0].values, {
    name: 'Amazon Prime',
    amount: 16.4,
    currency: 'USD',
    frequency: 'monthly',
    next_due_on: '2026-12-28',
    active: true,
  })
  assert.equal(tidy.update.length + tidy.remove.length, 4)
  assert.ok(!tidy.remove.includes('mine') && tidy.update[0].id !== 'mine')
  assert.ok(tidy.covered.has(items[0].key))
  // Running it again changes nothing: the kept item has a clean name now
  const after = [{ id: tidy.update[0].id, name: 'Amazon Prime', amount: 16.4 }, saved[4]]
  const again = tidyCodedItems(after, items)
  assert.deepEqual([again.update, again.remove], [[], []])
})

test('the Discover card that only pays for Spotify becomes a Spotify item', async () => {
  const { subscriptionsFromCategory } = await import('../src/features/import/subscriptions.js')
  const txs = ['2026-10-03', '2026-11-03'].map((d) => ({
    ...tx(d, d, 11.99, 'DISCOVER CAP ONE PAYMENT'),
    category_id: 'subs',
    account_id: 'bank',
  }))
  const [item] = subscriptionsFromCategory(txs, 'subs', '2026-12-04')
  assert.deepEqual(
    [item.name, item.frequency, item.nextDue, item.group],
    ['Spotify', 'monthly', '2027-01-03', 'Entertainment'],
  )
})

test('a bill’s charges: Amazon Prime isn’t matched to Amazon shopping, and Discover pays Spotify', () => {
  const prime = { id: 'p', name: 'Amazon Prime', amount: 16.4, currency: 'USD' }
  const charges = chargesFor(prime, [
    tx('1', '2026-10-28', 16.4, 'AMAZON PRIME*ER4QA9DU3'),
    tx('2', '2026-11-28', 16.4, 'AMAZON PRIME*OT2K63893'),
    tx('3', '2026-11-28', 19.21, 'Amazon.com*F48YE2B43'), // shopping, not Prime
  ])
  assert.deepEqual(
    charges.map((c) => c.id),
    ['1', '2'],
  )
  assert.equal(priceRise(charges, '2026-12-04'), null)

  const spotify = { id: 's', name: 'Spotify', amount: 13.7, currency: 'USD' }
  assert.deepEqual(
    chargesFor(spotify, [
      tx('4', '2026-11-10', 13.7, 'DISCOVER CAP ONE CRCARDPMT CA06A18D96988EF WEB ID: 9541719375'),
    ]).map((c) => c.id),
    ['4'],
  )
  // A name you typed yourself still matches on its first word
  const netflix = { id: 'n', name: 'Netflix Premium', amount: 22.99, currency: 'USD' }
  assert.equal(chargesFor(netflix, [tx('5', '2026-11-03', 22.99, 'NETFLIX.COM')]).length, 1)
})

test('bank noise comes out of subscription names', async () => {
  const { withoutBankNoise, tidyNames, subscriptionsFromCategory } =
    await import('../src/features/import/subscriptions.js')
  assert.equal(withoutBankNoise('Xfinity Mobile Pa 11 16'), 'Xfinity Mobile')
  assert.equal(withoutBankNoise('Comcast Xfinity Cable Svcs Ppd Id:'), 'Comcast Xfinity Cable Svcs')
  assert.equal(withoutBankNoise('XFINITY MOBILE PA 11/16'), 'XFINITY MOBILE')
  assert.equal(withoutBankNoise('Netflix'), 'Netflix')
  assert.equal(withoutBankNoise('Amazon Pay In'), 'Amazon Pay In') // a state alone, with no date, stays
  assert.equal(withoutBankNoise('Dd Doordashdashpass'), 'Dd Doordashdashpass')
  assert.deepEqual(
    tidyNames([
      { id: 'x', name: 'Xfinity Mobile Pa 11 16' },
      { id: 'n', name: 'Netflix' },
    ]),
    [{ id: 'x', values: { name: 'Xfinity Mobile' } }],
  )
  const [item] = subscriptionsFromCategory(
    [{ ...tx('1', '2026-11-27', 61.51, 'COMCAST-XFINITY CABLE SVCS PPD ID: 0000213249'), category_id: 's' }],
    's',
    '2026-12-04',
  )
  assert.equal(item.name, 'Comcast Xfinity Cable Svcs')
})

test('subscriptionsFromCategory: every payment to the Spotify card is one Spotify item, at its latest price', async () => {
  const { subscriptionsFromCategory } = await import('../src/features/import/subscriptions.js')
  const pay = (on, amount, merchant = 'DISCOVER E-PAYMENT 8124 WEB ID: 3510020270') => ({
    occurred_on: on,
    type: 'expense',
    amount,
    currency: 'USD',
    merchant,
    category_id: 'subs',
  })
  const txs = [
    pay('2026-03-09', 39.01),
    pay('2026-04-09', 40.06),
    pay('2026-05-11', 13.7),
    pay('2026-06-09', 13.7),
    pay('2026-07-09', 13.7),
    pay('2026-08-10', 13.7),
    pay('2026-09-09', 13.7),
    pay('2026-10-09', 55.89),
    pay('2026-11-10', 13.7, 'DISCOVER CAP ONE CRCARDPMT CA06A18D96988EF WEB ID: 9541719375'),
    { ...pay('2026-11-30', 5), merchant: 'SOMETHING ELSE', category_id: 'food' }, // just where the data ends
  ]
  const found = subscriptionsFromCategory(txs, 'subs', '2026-12-05')
  assert.equal(found.length, 1)
  assert.equal(found[0].name, 'Spotify')
  assert.equal(found[0].amount, 13.7)
  assert.equal(found[0].frequency, 'monthly')
  assert.equal(found[0].active, true)
  assert.equal(found[0].nextDue, '2026-12-10')
})

test('chargesFor: a name starting with a short word still matches when both words do', () => {
  const bill = { id: 'b', name: 'Dd Doordashdashpass', amount: 9.99, currency: 'USD' }
  const tx = (id, merchant, amount = 9.99) => ({
    id,
    occurred_on: `2026-11-${id}`,
    type: 'expense',
    amount,
    currency: 'USD',
    merchant,
  })
  const txs = [tx('18', 'DD *DOORDASHDASHPASS'), tx('13', 'DD *DOORDASH PIZZAHUT', 9.5)]
  assert.deepEqual(
    chargesFor(bill, txs).map((t) => t.id),
    ['18'],
  )
})
