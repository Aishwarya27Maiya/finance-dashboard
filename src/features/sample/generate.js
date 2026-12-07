/*
  Made-up data for trying the app before you add your own.

  The story: someone in the US, paid in dollars twice a month, with two credit
  cards and an Indian bank account they send money to every month. Their
  partner pays the rent, so there's no rent here. There's a trip to India
  two months ago, so that month's spending jumps.

  A seeded random generator is used, so the same day always gives the same data.
  Every row gets is_sample: true (see migration 5) so it can all be removed later.
  Plain functions with no React or Supabase, tested in tests/sample.test.js.
*/

/** Category ids by name, e.g. { Groceries: 'uuid…' }. Missing names are left uncategorised. */

function random(seed) {
  // mulberry32: a tiny generator that gives the same numbers for the same seed
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function iso(y, m, d) {
  const date = new Date(y, m, d)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

const round = (n) => Math.round(n * 100) / 100

export function buildSampleData(today, categories, newId) {
  const [ty, tm, td] = today.split('-').map(Number)
  const rand = random(ty * 10000 + tm * 100 + td)
  const between = (lo, hi) => round(lo + rand() * (hi - lo))
  const pick = (list) => list[Math.floor(rand() * list.length)]
  const cat = (name) => categories[name] ?? null
  const sample = { is_sample: true }

  // ---- Accounts and cards (only a nickname and the last 4 digits, like real ones)
  const checking = newId()
  const sapphire = newId()
  const amex = newId()
  const hdfc = newId()
  const accounts = [
    {
      id: checking,
      name: 'Everyday checking',
      kind: 'bank',
      institution: 'Chase',
      currency: 'USD',
      opening_balance: 6200,
      color: null,
      last4: '0193',
    },
    {
      id: sapphire,
      name: 'Travel card',
      kind: 'credit_card',
      institution: 'Chase',
      currency: 'USD',
      opening_balance: 0,
      color: '#1f4e5f',
      last4: '4821',
    },
    {
      id: amex,
      name: 'Groceries card',
      kind: 'credit_card',
      institution: 'Amex',
      currency: 'USD',
      opening_balance: 0,
      color: '#b8b8bd',
      last4: '1007',
    },
    {
      id: hdfc,
      name: 'India savings',
      kind: 'bank',
      institution: 'HDFC Bank',
      currency: 'INR',
      opening_balance: 85000,
      color: null,
      last4: '3390',
    },
  ].map((a) => ({ ...a, ...sample }))

  // ---- Trips: one two months ago (the spike), one smaller weekend earlier in the year
  const india = {
    id: newId(),
    name: 'Trip to India',
    starts_on: iso(ty, tm - 3, 8),
    ends_on: iso(ty, tm - 3, 22),
    budget: 3500,
    currency: 'USD',
  }
  const tahoe = {
    id: newId(),
    name: 'Lake Tahoe weekend',
    starts_on: iso(ty, tm - 8, 14),
    ends_on: iso(ty, tm - 8, 16),
    budget: 800,
    currency: 'USD',
  }
  const trips = [india, tahoe].map((t) => ({ ...t, ...sample }))

  // ---- Bills and subscriptions, each charged on a fixed day
  const billList = [
    {
      name: 'Netflix',
      kind: 'subscription',
      group: 'Entertainment',
      amount: 17.99,
      currency: 'USD',
      frequency: 'monthly',
      day: 6,
      account: sapphire,
    },
    {
      name: 'Spotify',
      kind: 'subscription',
      group: 'Entertainment',
      amount: 11.99,
      currency: 'USD',
      frequency: 'monthly',
      day: 12,
      account: sapphire,
    },
    {
      name: 'ChatGPT Plus',
      kind: 'subscription',
      group: 'AI tools',
      amount: 20,
      currency: 'USD',
      frequency: 'monthly',
      day: 18,
      account: sapphire,
    },
    {
      name: 'Claude Pro',
      kind: 'subscription',
      group: 'AI tools',
      amount: 20,
      currency: 'USD',
      frequency: 'monthly',
      day: 23,
      account: sapphire,
    },
    {
      name: 'iCloud+',
      kind: 'subscription',
      group: 'Software',
      amount: 2.99,
      currency: 'USD',
      frequency: 'monthly',
      day: 2,
      account: amex,
    },
    {
      name: 'Amazon Prime',
      kind: 'subscription',
      group: 'Shopping',
      amount: 139,
      currency: 'USD',
      frequency: 'yearly',
      day: 20,
      month: 2,
      account: amex,
    },
    {
      name: 'Gym membership',
      kind: 'subscription',
      group: 'Other',
      amount: 45,
      currency: 'USD',
      frequency: 'monthly',
      day: 1,
      account: checking,
    },
    {
      name: 'Phone plan',
      kind: 'bill',
      group: 'Utilities',
      amount: 65,
      currency: 'USD',
      frequency: 'monthly',
      day: 15,
      account: checking,
    },
    {
      name: 'Car loan',
      kind: 'bill',
      group: 'Other',
      category: 'Other',
      amount: 385,
      currency: 'USD',
      frequency: 'monthly',
      day: 8,
      account: checking,
    },
    {
      name: 'Car insurance',
      kind: 'bill',
      group: 'Insurance',
      category: 'Other',
      amount: 312,
      currency: 'USD',
      frequency: 'quarterly',
      day: 10,
      month: 1,
      account: checking,
    },
    {
      name: 'Airtel postpaid',
      kind: 'bill',
      group: 'Utilities',
      amount: 599,
      currency: 'INR',
      frequency: 'monthly',
      day: 9,
      account: hdfc,
    },
    {
      name: 'JioHotstar',
      kind: 'subscription',
      group: 'Entertainment',
      amount: 299,
      currency: 'INR',
      frequency: 'monthly',
      day: 27,
      account: hdfc,
    },
  ]

  const transactions = []
  const add = (t) => {
    if (t.on > today) return
    transactions.push({
      id: newId(),
      occurred_on: t.on,
      type: t.type,
      amount: round(t.amount),
      currency: t.currency ?? 'USD',
      account_id: t.account,
      transfer_account_id: t.to ?? null,
      transfer_amount: t.received ?? null,
      category_id: t.category ? cat(t.category) : null,
      trip_id: t.trip ?? null,
      bill_id: t.bill ?? null,
      merchant: t.merchant,
      note: null,
      ...sample,
    })
  }

  // Charges for each bill over the last 12 months, and its next due date
  const bills = billList.map((b) => {
    const id = newId()
    const step = b.frequency === 'monthly' ? 1 : b.frequency === 'quarterly' ? 3 : 12
    let next = ''
    for (let i = -24; i <= 12; i++) {
      const month = (b.month ?? 0) + i * step
      if (step === 1 && i < -12) continue
      const on = iso(ty, month, b.day)
      if (on > today) {
        next = on
        break
      }
      if (on >= iso(ty, tm - 12, td)) {
        add({
          on,
          type: 'expense',
          amount: b.amount,
          currency: b.currency,
          account: b.account,
          category: b.category ?? (b.kind === 'bill' ? 'Bills & Utilities' : 'Subscriptions'),
          merchant: b.name,
          bill: id,
        })
      }
    }
    return {
      id,
      name: b.name,
      kind: b.kind,
      group_name: b.group,
      amount: b.amount,
      currency: b.currency,
      frequency: b.frequency,
      next_due_on: next,
      account_id: b.account,
      ...sample,
    }
  })
  // Spotify went up from 10.99 to 11.99 three months ago, for the price-increase alert in step 5
  for (const t of transactions) {
    if (t.merchant === 'Spotify' && t.occurred_on < iso(ty, tm - 4, 1)) t.amount = 10.99
  }

  // ---- Month by month, from 12 months ago until today
  for (let back = 12; back >= 0; back--) {
    const y = ty
    const m = tm - 1 - back // JS month index
    const monthIndex = new Date(y, m, 1).getMonth()
    const days = new Date(y, m + 1, 0).getDate()

    // Pay: twice a month into checking, with a raise in March
    const salary = monthIndex >= 2 && back <= monthIndex ? 2750 : 2600
    add({
      on: iso(y, m, 1),
      type: 'income',
      amount: salary,
      account: checking,
      category: 'Salary',
      merchant: 'Acme Corp payroll',
    })
    add({
      on: iso(y, m, 15),
      type: 'income',
      amount: salary,
      account: checking,
      category: 'Salary',
      merchant: 'Acme Corp payroll',
    })
    add({
      on: iso(y, m, days),
      type: 'income',
      amount: between(8, 14),
      account: checking,
      category: 'Interest & dividends',
      merchant: 'Chase interest',
    })
    if (rand() < 0.35)
      add({
        on: iso(y, m, 20 + Math.floor(rand() * 6)),
        type: 'income',
        amount: between(400, 950),
        account: checking,
        category: 'Freelance',
        merchant: 'Design client',
      })

    // Send money home every month
    const sent = back === 2 ? 1200 : 600 // extra before the trip
    add({
      on: iso(y, m, 3),
      type: 'transfer',
      amount: sent,
      account: checking,
      to: hdfc,
      received: round(sent * between(83.2, 86.8)),
      merchant: 'Wise transfer to India',
    })

    // Pay off the credit cards in full each month
    add({
      on: iso(y, m, 25),
      type: 'transfer',
      amount: between(480, 640),
      account: checking,
      to: sapphire,
      merchant: 'Travel card payment',
    })
    add({
      on: iso(y, m, 26),
      type: 'transfer',
      amount: between(500, 800),
      account: checking,
      to: amex,
      merchant: 'Groceries card payment',
    })

    // Everyday spending
    for (let d = 2 + Math.floor(rand() * 3); d <= days; d += 6 + Math.floor(rand() * 3)) {
      add({
        on: iso(y, m, d),
        type: 'expense',
        amount: between(55, 145),
        account: amex,
        category: 'Groceries',
        merchant: pick(['Trader Joe’s', 'Whole Foods', 'Costco', 'Safeway']),
      })
    }
    for (let i = 0; i < 5 + Math.floor(rand() * 4); i++) {
      add({
        on: iso(y, m, 1 + Math.floor(rand() * days)),
        type: 'expense',
        amount: between(14, 85),
        account: sapphire,
        category: 'Food & Drink',
        merchant: pick(['Chipotle', 'Blue Bottle Coffee', 'Sushi place', 'Pizza night', 'Thai Basil', 'Sweetgreen']),
      })
    }
    for (let i = 0; i < 3 + Math.floor(rand() * 4); i++) {
      add({
        on: iso(y, m, 1 + Math.floor(rand() * days)),
        type: 'expense',
        amount: between(9, 48),
        account: sapphire,
        category: 'Transport',
        merchant: pick(['Uber', 'Lyft', 'Caltrain']),
      })
    }
    for (let i = 0; i < 1 + Math.floor(rand() * 3); i++) {
      add({
        on: iso(y, m, 1 + Math.floor(rand() * days)),
        type: 'expense',
        amount: between(22, 180),
        account: amex,
        category: 'Shopping',
        merchant: pick(['Amazon', 'Target', 'Uniqlo', 'IKEA']),
      })
    }
    for (let d = 4 + Math.floor(rand() * 4); d <= days; d += 12 + Math.floor(rand() * 5)) {
      add({
        on: iso(y, m, d),
        type: 'expense',
        amount: between(38, 64),
        account: sapphire,
        category: 'Gas',
        merchant: pick(['Shell', 'Chevron', 'Costco Gas']),
      })
    }
    if (rand() < 0.4)
      add({
        on: iso(y, m, 1 + Math.floor(rand() * days)),
        type: 'expense',
        amount: between(25, 140),
        account: sapphire,
        category: 'Personal',
        merchant: pick(['CVS Pharmacy', 'Dentist copay', 'Walgreens']),
      })
    if (monthIndex === 11 || monthIndex === 10) {
      add({
        on: iso(y, m, 10 + Math.floor(rand() * 10)),
        type: 'expense',
        amount: between(60, 220),
        account: amex,
        category: 'Gifts & Donations',
        merchant: pick(['Etsy', 'Amazon', 'Bookshop']),
      })
    }

    // In India: groceries for parents, from the Indian account in rupees
    add({
      on: iso(y, m, 5),
      type: 'expense',
      amount: between(12000, 18000),
      currency: 'INR',
      account: hdfc,
      category: 'Groceries',
      merchant: 'BigBasket',
    })
  }

  // ---- The trip to India: flights, hotels, food, shopping, mostly in rupees
  const t0 = india.starts_on
  const [iy, im, id] = t0.split('-').map(Number)
  const tripDay = (n) => iso(iy, im - 1, id + n)
  add({
    on: tripDay(-6),
    type: 'expense',
    amount: 1380,
    account: sapphire,
    category: 'Travel',
    merchant: 'Air India',
    trip: india.id,
  })
  add({
    on: tripDay(1),
    type: 'expense',
    amount: 42500,
    currency: 'INR',
    account: hdfc,
    category: 'Travel',
    merchant: 'Taj Hotel, Mumbai',
    trip: india.id,
  })
  add({
    on: tripDay(5),
    type: 'expense',
    amount: 9800,
    currency: 'INR',
    account: hdfc,
    category: 'Travel',
    merchant: 'IndiGo, Mumbai to Goa',
    trip: india.id,
  })
  add({
    on: tripDay(6),
    type: 'expense',
    amount: 28400,
    currency: 'INR',
    account: hdfc,
    category: 'Travel',
    merchant: 'Goa beach resort',
    trip: india.id,
  })
  for (let n = 0; n < 14; n += 2) {
    add({
      on: tripDay(n),
      type: 'expense',
      amount: between(900, 3800),
      currency: 'INR',
      account: hdfc,
      category: 'Food & Drink',
      merchant: pick(['Britannia & Co.', 'Leopold Cafe', 'Fisherman’s Wharf', 'Street food']),
      trip: india.id,
    })
  }
  add({
    on: tripDay(10),
    type: 'expense',
    amount: 34000,
    currency: 'INR',
    account: hdfc,
    category: 'Gifts & Donations',
    merchant: 'Tanishq',
    trip: india.id,
  })
  add({
    on: tripDay(11),
    type: 'expense',
    amount: 8600,
    currency: 'INR',
    account: hdfc,
    category: 'Shopping',
    merchant: 'Fabindia',
    trip: india.id,
  })

  // ---- The Tahoe weekend
  const [hy, hm, hd] = tahoe.starts_on.split('-').map(Number)
  add({
    on: iso(hy, hm - 1, hd),
    type: 'expense',
    amount: 486,
    account: sapphire,
    category: 'Travel',
    merchant: 'Cabin rental',
    trip: tahoe.id,
  })
  add({
    on: iso(hy, hm - 1, hd),
    type: 'expense',
    amount: 62.4,
    account: sapphire,
    category: 'Gas',
    merchant: 'Chevron',
    trip: tahoe.id,
  })
  add({
    on: iso(hy, hm - 1, hd + 1),
    type: 'expense',
    amount: 138.2,
    account: sapphire,
    category: 'Food & Drink',
    merchant: 'Lakeside grill',
    trip: tahoe.id,
  })

  // ---- Monthly budgets for the last 12 months and this one
  const limits = [
    ['Groceries', 550],
    ['Food & Drink', 350],
    ['Transport', 200],
    ['Shopping', 250],
    ['Subscriptions', 110],
    ['Bills & Utilities', 120],
    ['Gas', 120],
    ['Personal', 100],
    ['Travel', 300],
  ]
  const budgets = []
  for (let back = 12; back >= 0; back--) {
    for (const [name, amount] of limits) {
      const id = cat(name)
      if (id) budgets.push({ category_id: id, month: iso(ty, tm - 1 - back, 1), amount, currency: 'USD', ...sample })
    }
  }

  // ---- Goals
  // created_at is when "on track" is measured from: the emergency fund is a little behind
  const goals = [
    {
      name: 'Emergency fund',
      target_amount: 15000,
      saved_amount: 9200,
      currency: 'USD',
      target_date: iso(ty + 1, 5, 30),
      created_at: iso(ty, tm - 13, 1),
    },
    {
      name: 'Japan trip',
      target_amount: 4000,
      saved_amount: 1350,
      currency: 'USD',
      target_date: iso(ty + 1, 9, 1),
      created_at: iso(ty, tm - 4, 1),
    },
    {
      name: 'Parents’ anniversary gift',
      target_amount: 200000,
      saved_amount: 150000,
      currency: 'INR',
      target_date: iso(ty + 1, 1, 14),
      created_at: iso(ty, tm - 7, 1),
    },
  ].map((g) => ({ ...g, ...sample }))

  // ---- Investments: one amount a month
  const investments = []
  for (let back = 12; back >= 0; back--) {
    const month = iso(ty, tm - 1 - back, 1)
    investments.push({ month, amount: 500, currency: 'USD', destination: '401(k)', ...sample })
    investments.push({ month, amount: 10000, currency: 'INR', destination: 'Mutual fund SIP', ...sample })
  }

  transactions.sort((a, b) => a.occurred_on.localeCompare(b.occurred_on))
  return { accounts, trips, bills, transactions, budgets, goals, investments }
}
