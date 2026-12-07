// Tests for CSV import and subscription spotting. Run with: npm test
import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  asCardPayment,
  cardPaymentSide,
  fixedCategory,
  guessCategory,
  isCardRefund,
  ownTransfer,
} from '../src/features/import/categorize.js'
import { groupImports } from '../src/features/import/history.js'
import {
  amountWarning,
  buildRows,
  descriptionWarning,
  detectDateFormat,
  findTable,
  guessMapping,
  importHashes,
  isDateAmbiguous,
  merchantKey,
  parseAmount,
  parseDate,
} from '../src/features/import/parse.js'
import { findSubscriptions } from '../src/features/import/subscriptions.js'

test('amounts in different bank styles', () => {
  assert.equal(parseAmount('$1,234.50'), 1234.5)
  assert.equal(parseAmount('-45.00'), -45)
  assert.equal(parseAmount('(45.00)'), -45)
  assert.equal(parseAmount('₹1,23,456.78'), 123456.78)
  assert.equal(parseAmount('120.00 DR'), -120)
  assert.equal(parseAmount('120.00 Cr'), 120)
  assert.equal(parseAmount('Rs. 500'), 500)
  assert.equal(parseAmount(''), null)
  assert.equal(parseAmount('abc'), null)
})

test('dates in different formats', () => {
  assert.equal(parseDate('12/03/2026', 'MM/DD/YYYY'), '2026-12-03')
  assert.equal(parseDate('03/12/2026', 'DD/MM/YYYY'), '2026-12-03')
  assert.equal(parseDate('2026-12-03', 'YYYY-MM-DD'), '2026-12-03')
  assert.equal(parseDate('2026-12-03 14:05:00', 'YYYY-MM-DD'), '2026-12-03')
  assert.equal(parseDate('03 Dec 2026', 'DD MMM YYYY'), '2026-12-03')
  assert.equal(parseDate('03-Dec-26', 'DD MMM YYYY'), '2026-12-03')
  assert.equal(parseDate('31/02/2026', 'DD/MM/YYYY'), null)
  assert.equal(parseDate('13/25/2026', 'MM/DD/YYYY'), null)
})

test('date format detection', () => {
  assert.equal(detectDateFormat(['25/11/2026', '03/12/2026']), 'DD/MM/YYYY')
  assert.equal(detectDateFormat(['11/25/2026', '12/03/2026']), 'MM/DD/YYYY')
  assert.equal(detectDateFormat(['2026-11-25']), 'YYYY-MM-DD')
  assert.equal(isDateAmbiguous(['01/02/2026', '03/04/2026']), true)
  assert.equal(isDateAmbiguous(['25/11/2026']), false)
})

test('US credit card export: one amount column, purchases negative', () => {
  const cells = [
    ['Transaction Date', 'Post Date', 'Description', 'Category', 'Type', 'Amount', 'Memo'],
    ['12/01/2026', '12/02/2026', 'NETFLIX.COM', 'Entertainment', 'Sale', '-15.49', ''],
    ['12/02/2026', '12/03/2026', 'Payment Thank You', '', 'Payment', '500.00', ''],
  ]
  const { headers, rows } = findTable(cells)
  const mapping = guessMapping(headers, rows)
  assert.equal(mapping.date, 0)
  assert.equal(mapping.description, 2)
  assert.deepEqual(mapping.amount, { kind: 'single', column: 5, negativeIs: 'expense' })
  const parsed = buildRows(rows, mapping)
  assert.deepEqual(
    parsed.map((r) => [r.date, r.amount, r.type]),
    [
      ['2026-12-01', 15.49, 'expense'],
      ['2026-12-02', 500, 'income'],
    ],
  )
})

test('Indian bank statement: info lines first, then withdrawal and deposit columns', () => {
  const cells = [
    ['Account Statement'],
    ['Account No: XXXX1234', ''],
    [''],
    ['Date', 'Narration', 'Chq./Ref.No.', 'Value Dt', 'Withdrawal Amt.', 'Deposit Amt.', 'Closing Balance'],
    ['25/11/26', 'UPI-SWIGGY-12345', '000123', '25/11/26', '450.00', '', '10,550.00'],
    ['01/12/26', 'SALARY CREDIT ACME', '000124', '01/12/26', '', '85,000.00', '95,550.00'],
  ]
  const { headers, rows } = findTable(cells)
  const mapping = guessMapping(headers, rows)
  assert.equal(headers[1], 'Narration')
  assert.equal(mapping.dateFormat, 'DD/MM/YYYY')
  assert.deepEqual(mapping.amount, { kind: 'split', debit: 4, credit: 5 })
  const parsed = buildRows(rows, mapping)
  assert.deepEqual(
    parsed.map((r) => [r.date, r.description, r.amount, r.type, r.error]),
    [
      ['2026-11-25', 'UPI-SWIGGY-12345', 450, 'expense', null],
      ['2026-12-01', 'SALARY CREDIT ACME', 85000, 'income', null],
    ],
  )
})

test('bad lines are reported, not guessed', () => {
  const mapping = {
    date: 0,
    description: 1,
    amount: { kind: 'single', column: 2, negativeIs: 'expense' },
    dateFormat: 'MM/DD/YYYY',
  }
  const parsed = buildRows(
    [
      ['not a date', 'X', '-5'],
      ['12/01/2026', 'Y', ''],
    ],
    mapping,
  )
  assert.match(parsed[0].error, /date/)
  assert.equal(parsed[1].error, 'No amount')
})

test('fingerprints: same line twice in a file stays two lines, re-import matches', async () => {
  const row = { date: '2026-12-01', amount: 4.5, type: 'expense', description: 'Coffee' }
  const first = await importHashes([row, row], 'acc1')
  const again = await importHashes([row, row], 'acc1')
  const otherAccount = await importHashes([row], 'acc2')
  assert.notEqual(first[0], first[1])
  assert.deepEqual(first, again)
  assert.notEqual(first[0], otherAccount[0])
})

test('category guesses use history first, then keywords', () => {
  const cats = [
    { id: 'g', name: 'Groceries', kind: 'expense' },
    { id: 's', name: 'Subscriptions', kind: 'expense' },
    { id: 'p', name: 'Pets', kind: 'expense' },
    { id: 'sal', name: 'Salary', kind: 'income' },
  ]
  const history = new Map([['corner store', 'g']])
  assert.equal(guessCategory('CORNER STORE #12', 'expense', cats, history), 'g')
  assert.equal(guessCategory('OPENAI *CHATGPT SUBSCR', 'expense', cats, new Map()), 's')
  assert.equal(guessCategory('PETCO PETS SUPPLIES', 'expense', cats, new Map()), 'p')
  assert.equal(guessCategory('ACME PAYROLL', 'income', cats, new Map()), 'sal')
  assert.equal(guessCategory('RANDOM SHOP', 'expense', cats, new Map()), null)
})

test('subscriptions: monthly and yearly found, one-offs and cancelled ones ignored', () => {
  const t = (date, merchant, amount) => ({
    occurred_on: date,
    amount,
    currency: 'USD',
    merchant,
    type: 'expense',
    account_id: 'a',
  })
  const found = findSubscriptions(
    [
      t('2026-09-15', 'NETFLIX.COM', 15.49),
      t('2026-10-15', 'NETFLIX.COM', 15.49),
      t('2026-11-15', 'NETFLIX.COM', 17.99), // price went up; still the same subscription
      t('2026-09-02', 'OPENAI *CHATGPT', 20),
      t('2026-10-02', 'OPENAI *CHATGPT', 20),
      t('2026-11-02', 'OPENAI *CHATGPT', 20),
      t('2025-12-01', 'AMAZON PRIME', 139),
      t('2024-12-01', 'AMAZON PRIME', 139),
      t('2026-03-01', 'OLD GYM', 40),
      t('2026-04-01', 'OLD GYM', 40),
      t('2026-05-01', 'OLD GYM', 40),
      t('2026-11-20', 'WHOLE FOODS', 82.1),
      t('2026-11-27', 'WHOLE FOODS', 64.3),
    ],
    '2026-12-03',
  )
  const byName = Object.fromEntries(found.map((f) => [f.name, f]))
  assert.equal(byName['Openai Chatgpt']?.frequency, 'monthly')
  assert.equal(byName['Openai Chatgpt']?.group, 'AI tools')
  assert.equal(byName['Openai Chatgpt']?.nextDue, '2027-01-02', 'Dec 2 has passed, so next is Jan 2')
  assert.equal(byName['Netflix']?.group, 'Entertainment')
  assert.equal(byName['Netflix']?.amount, 17.99, 'uses the latest price')
  assert.equal(byName['Amazon Prime']?.frequency, 'yearly')
  assert.equal(byName['Old Gym'], undefined, 'stopped in May, so cancelled')
  assert.equal(byName['Whole Foods'], undefined, 'groceries vary too much')
})

test('three columns: "Credit or Debit", "Posting Date", "Description"', () => {
  const cells = [
    ['Credit or Debit', 'Posting Date', 'Description'],
    ['-54.20', '11/28/2026', 'WHOLEFDS MKT 10234 SAN JOSE CA'],
    ['2,500.00', '11/29/2026', 'ACME CORP PAYROLL PPD ID: 123'],
    ['-15.49', '11/30/2026', 'NETFLIX.COM 866-579-7172 CA'],
  ]
  const { headers, rows } = findTable(cells)
  const mapping = guessMapping(headers, rows)
  assert.equal(mapping.date, 1)
  assert.equal(mapping.description, 2)
  assert.deepEqual(mapping.amount, { kind: 'single', column: 0, negativeIs: 'expense' })
  assert.equal(descriptionWarning(rows, mapping.description), null)
  assert.equal(amountWarning(rows, mapping), null)

  const parsed = buildRows(rows, mapping)
  assert.deepEqual(
    parsed.map((r) => [r.date, r.amount, r.type]),
    [
      ['2026-11-28', 54.2, 'expense'],
      ['2026-11-29', 2500, 'income'],
      ['2026-11-30', 15.49, 'expense'],
    ],
  )
  const categories = [
    { id: 'g', name: 'Groceries', kind: 'expense' },
    { id: 's', name: 'Subscriptions', kind: 'expense' },
    { id: 'p', name: 'Salary', kind: 'income' },
  ]
  assert.deepEqual(
    parsed.map((r) => guessCategory(r.description, r.type, categories, new Map())),
    ['g', 'p', 's'],
  )
})

test('headings that say nothing: columns are found by what is in them', () => {
  const cells = [
    ['Col A', 'Col B', 'Col C'],
    ['11/28/2026', 'Uber Eats order', '-23.10'],
    ['11/29/2026', 'Shell fuel 0042', '-40.00'],
  ]
  const { headers, rows } = findTable(cells)
  const mapping = guessMapping(headers, rows)
  assert.equal(mapping.date, 0)
  assert.equal(mapping.description, 1)
  assert.equal(mapping.amount.column, 2)
})

test('a "Details" column of DEBIT / CREDIT is not taken as the description', () => {
  const cells = [
    ['Details', 'Posting Date', 'Description', 'Amount'],
    ['DEBIT', '11/28/2026', 'TRADER JOE S #123 PALO ALTO', '-31.00'],
    ['CREDIT', '11/29/2026', 'ACME CORP PAYROLL', '2500.00'],
  ]
  const { headers, rows } = findTable(cells)
  assert.equal(guessMapping(headers, rows).description, 2)
})

test('warnings: a date column as the description, amounts with no minus signs', () => {
  const rows = [
    ['54.20', '11/28/2026', 'WHOLEFDS MKT'],
    ['2500.00', '11/29/2026', 'PAYROLL'],
    ['15.49', '11/30/2026', 'NETFLIX.COM'],
  ]
  assert.match(descriptionWarning(rows, 1), /dates/)
  assert.match(descriptionWarning(rows, 0), /amounts/)
  assert.match(amountWarning(rows, { amount: { kind: 'single', column: 0 } }), /negative/)
})

test('keywords: Uber Eats is Food & Drink, not transport; "current" is not rent', () => {
  const categories = [
    { id: 't', name: 'Transport', kind: 'expense' },
    { id: 'r', name: 'Rent', kind: 'expense' },
    { id: 'd', name: 'Food & Drink', kind: 'expense' },
  ]
  assert.equal(guessCategory('UBER EATS 8005928996', 'expense', categories, new Map()), 'd')
  assert.equal(guessCategory('UBER TRIP HELP.UBER.COM', 'expense', categories, new Map()), 't')
  assert.equal(guessCategory('CURRENT ACCOUNT FEE', 'expense', categories, new Map()), null)
})

test('past imports: grouped by account and time saved, typed-in transactions left out', () => {
  const tx = (id, account, created, occurred, hash = 'h' + id) => ({
    id,
    account_id: account,
    created_at: created,
    occurred_on: occurred,
    merchant: 'Shop ' + id,
    import_hash: hash,
  })
  const imports = groupImports([
    // One import into "a": two batches saved 40 seconds apart
    tx('1', 'a', '2026-12-03T10:00:00Z', '2026-11-02'),
    tx('2', 'a', '2026-12-03T10:00:40Z', '2026-11-28'),
    // A second file into "a" an hour later
    tx('3', 'a', '2026-12-03T11:00:00Z', '2026-10-05'),
    // Same minute, different account
    tx('4', 'b', '2026-12-03T10:00:10Z', '2026-11-15'),
    // Typed in by hand: never part of an import
    tx('5', 'a', '2026-12-03T10:00:20Z', '2026-11-20', null),
  ])
  assert.deepEqual(
    imports.map((i) => [i.accountId, i.count, i.from, i.to, i.ids]),
    [
      ['a', 1, '2026-10-05', '2026-10-05', ['3']],
      ['b', 1, '2026-11-15', '2026-11-15', ['4']],
      ['a', 2, '2026-11-02', '2026-11-28', ['1', '2']],
    ],
  )
  assert.deepEqual(imports[2].examples, ['Shop 1', 'Shop 2'])
})

test('a card file with a Category column: the card’s category is used when you have one by that name', () => {
  const cells = [
    ['Transaction Date', 'Post Date', 'Description', 'Category', 'Type', 'Amount', 'Memo'],
    ['11/02/2026', '11/03/2026', 'SQ *BLUE BOTTLE', 'Food & Drink', 'Sale', '-6.50', ''],
    ['11/03/2026', '11/04/2026', 'ARCO #42', 'Gas', 'Sale', '-48.10', ''],
    ['11/04/2026', '11/05/2026', 'ZZ OBSCURE SHOP', 'Home', 'Sale', '-20.00', ''],
    ['11/05/2026', '11/06/2026', 'Payment Thank You', '', 'Payment', '500.00', ''],
  ]
  const { headers, rows } = findTable(cells)
  const mapping = guessMapping(headers, rows)
  assert.equal(mapping.category, 3)
  const parsed = buildRows(rows, mapping)
  assert.deepEqual(
    parsed.map((r) => r.bankCategory),
    ['Food & Drink', 'Gas', 'Home', null],
  )
  const categories = [
    { id: 'f', name: 'Food & Drink', kind: 'expense' },
    { id: 'g', name: 'Gas', kind: 'expense' },
  ]
  const history = new Map([['zz obscure shop', 'g']])
  assert.deepEqual(
    parsed.map((r) => guessCategory(r.description, r.type, categories, new Map(), r.bankCategory)),
    ['f', 'g', null, null],
  )
  // Your own earlier choice for a merchant still wins over the card's category
  assert.equal(guessCategory('ZZ OBSCURE SHOP', 'expense', categories, history, 'Food & Drink'), 'g')
})

test('no Category column: mapping.category is null and nothing changes', () => {
  const { headers, rows } = findTable([
    ['Credit or Debit', 'Posting Date', 'Description'],
    ['-54.20', '11/28/2026', 'WHOLEFDS MKT'],
    ['-12.00', '11/29/2026', 'SHELL OIL 123'],
  ])
  const mapping = guessMapping(headers, rows)
  assert.equal(mapping.category, null)
  const categories = [
    { id: 'gas', name: 'Gas', kind: 'expense' },
    { id: 'gro', name: 'Groceries', kind: 'expense' },
  ]
  assert.deepEqual(
    buildRows(rows, mapping).map((r) => guessCategory(r.description, r.type, categories, new Map(), r.bankCategory)),
    ['gro', 'gas'],
  )
})

test('short descriptions still beat the Category column', () => {
  const { headers, rows } = findTable([
    ['Transaction Date', 'Post Date', 'Description', 'Category', 'Type', 'Amount'],
    ['11/01/2026', '11/02/2026', 'ARCO 42', 'Gas', 'Sale', '-40.00'],
    ['11/02/2026', '11/03/2026', 'CVS', 'Personal', 'Sale', '-12.00'],
    ['11/03/2026', '11/04/2026', 'KFC', 'Food & Drink', 'Sale', '-9.00'],
  ])
  const mapping = guessMapping(headers, rows)
  assert.equal(mapping.description, 2)
  assert.equal(mapping.category, 3)
})

test('paying off a credit card: card credits and "Payment Thank You" are Payment done', () => {
  const categories = [
    { id: 'paid', name: 'Payment done', kind: 'income' },
    { id: 'pay', name: 'Salary', kind: 'income' },
    { id: 'food', name: 'Food & Drink', kind: 'expense' },
  ]
  const none = new Map()
  // Any money in on a credit card
  assert.equal(guessCategory('AUTOPAY 1234', 'income', categories, none, null, 'credit_card'), 'paid')
  // The description says so, whatever the account
  assert.equal(guessCategory('Payment Thank You-Mobile', 'income', categories, none, null, 'bank'), 'paid')
  assert.equal(guessCategory('PAYMENT - THANK YOU', 'income', categories, none), 'paid')
  // The bank side of the same payment
  assert.equal(guessCategory('CHASE CREDIT CRD AUTOPAY', 'expense', categories, none, null, 'bank'), 'paid')
  // Spending on a card is still categorised as usual
  assert.equal(guessCategory('STARBUCKS 123', 'expense', categories, none, null, 'credit_card'), 'food')
  // Money in on a bank account is not a card payment
  assert.equal(guessCategory('ACME PAYROLL', 'income', categories, none, null, 'bank'), 'pay')
})

test('card payments: which statement they are on', () => {
  const side = (d, type, kind) => cardPaymentSide(d, type, kind)
  assert.equal(side('Payment Thank You-Mobile', 'income', 'credit_card'), 'card')
  assert.equal(side('AUTOMATIC PAYMENT - THANK', 'income', 'credit_card'), 'card')
  // Other money back on a card is a refund, not a payment
  assert.equal(side('AMAZON RETURN', 'income', 'credit_card'), null)
  assert.equal(side('AIRBNB * HMSHTPRNNY', 'income', 'credit_card'), null)
  for (const d of [
    'CHASE CREDIT CRD AUTOPAY PPD',
    'AMEX EPAYMENT ACH PMT',
    'DISCOVER E-PAYMENT 1234',
    'APPLECARD GSBANK PAYMENT',
    'CREDIT CARD PAYMENT HDFC',
    'CC BILL PAYMENT ICICI',
    'CARDMEMBER SERV WEB PYMT',
  ])
    assert.equal(side(d, 'expense', 'bank'), 'bank', d)
  for (const d of ['CHASE MORTGAGE PAYMENT', 'PG&E AUTOPAY', 'ZELLE PAYMENT TO SAM', 'NETFLIX.COM', 'CREDIT UNION FEE'])
    assert.equal(side(d, 'expense', 'bank'), null, d)
  // Spending on the card itself is never a payment
  assert.equal(side('AMEX TRAVEL BOOKING PAYMENT', 'expense', 'credit_card'), null)
})

test('card payments are saved as transfers, so no total counts them', () => {
  const row = { type: 'income', amount: 500, account_id: 'card', transfer_account_id: null, category_id: 'paid' }
  assert.deepEqual(asCardPayment(row, 'card', 'card'), {
    ...row,
    type: 'transfer',
    account_id: null,
    transfer_account_id: 'card',
  })
  const bank = { ...row, type: 'expense', account_id: 'bank' }
  assert.deepEqual(asCardPayment(bank, 'bank', 'bank'), { ...bank, type: 'transfer', transfer_account_id: null })
  assert.equal(asCardPayment(row, null, 'card'), row)
})

test('Amazon Prime is always Subscriptions, even when the card or your history says Shopping', () => {
  const categories = [
    { id: 'shop', name: 'Shopping', kind: 'expense' },
    { id: 'subs', name: 'Subscriptions', kind: 'expense' },
  ]
  const history = new Map([['amazon prime', 'shop']])
  for (const d of ['Amazon Prime*2K4AB12', 'AMZN PRIME MEMBERSHIP', 'Prime Video Channels', 'AMAZON PRIME'])
    assert.equal(guessCategory(d, 'expense', categories, history, 'Shopping'), 'subs', d)
  // Ordinary Amazon shopping is still Shopping
  assert.equal(guessCategory('AMAZON MKTPL*AB12', 'expense', categories, new Map(), 'Shopping'), 'shop')
  // A Prime refund is money in, not a subscription charge
  assert.equal(guessCategory('Amazon Prime refund', 'income', categories, new Map()), null)
})

test('keywords for Home, Health & Wellness and Entertainment', () => {
  const categories = ['Home', 'Health & Wellness', 'Entertainment', 'Personal', 'Shopping'].map((name) => ({
    id: name,
    name,
    kind: 'expense',
  }))
  const guess = (d) => guessCategory(d, 'expense', categories, new Map())
  assert.equal(guess('THE HOME DEPOT #123'), 'Home')
  assert.equal(guess('CVS/PHARMACY #0456'), 'Health & Wellness')
  assert.equal(guess('PLANET FITNESS'), 'Health & Wellness')
  assert.equal(guess('AMC THEATRES 1234'), 'Entertainment')
  assert.equal(guess('GREAT CLIPS SALON'), 'Personal')
})

test('Costco annual renewal is a subscription, Costco shopping is not', () => {
  const categories = [
    { id: 'gro', name: 'Groceries', kind: 'expense' },
    { id: 'subs', name: 'Subscriptions', kind: 'expense' },
  ]
  const guess = (d, bank) => guessCategory(d, 'expense', categories, new Map(), bank)
  assert.equal(guess('COSTCO *ANNUAL RENEWAL', 'Shopping'), 'subs')
  assert.equal(guess('Costco Executive Membership'), 'subs')
  assert.equal(guess("SAM'S CLUB RENEWAL"), 'subs')
  assert.equal(guess('COSTCO WHSE #0123'), 'gro')
})

test('your rules: what each description means', () => {
  const names = [
    'Payment done',
    'Subscriptions',
    'Transfer to India',
    'Bills & Utilities',
    'Other',
    'Rent',
    'Personal',
    'Tax',
    'Gas',
    'Groceries',
    'Professional Services',
    'Shopping',
  ]
  const categories = [
    ...names.map((name) => ({ id: name, name, kind: name === 'Payment done' ? 'income' : 'expense' })),
    { id: 'Other income', name: 'Other income', kind: 'income' },
    { id: 'Tax refund', name: 'Tax', kind: 'income' },
  ]
  // On a bank account; the card says "Shopping" where it has a Category column, and history says Groceries
  const history = new Map([['costco gas', 'Groceries']])
  const guess = (d, type = 'expense') => guessCategory(d, type, categories, history, 'Shopping', 'bank')
  // 1. Paying a card
  assert.equal(guess('Payment to Chase card ending in 1234 12/01'), 'Payment done')
  // 2. Wise to the Indian account
  assert.equal(guess('Wise Ltd TrnWise 8812 CONSUMER ONLINE'), 'Transfer to India')
  assert.equal(guess('WISE US INC CONSUMER ONLINE PMT'), 'Transfer to India')
  // 3. Macy's card payment
  assert.equal(guess('MACYS ONLINE PMT 123456'), 'Payment done')
  // 4. PG&E
  assert.equal(guess('PGANDE WEB ONLINE DEC 26'), 'Bills & Utilities')
  // The Discover card only pays for Spotify: a subscription, not a card payment
  assert.equal(guess('DISCOVER CAP ONE PAYMENT 241203'), 'Subscriptions')
  assert.equal(ownTransfer('DISCOVER CAP ONE PAYMENT', 'expense', 'bank'), null)
  // "DISCOVER E-PAYMENT" is the same card
  assert.equal(ownTransfer('DISCOVER E-PAYMENT 8124 WEB ID: 3510020270', 'expense', 'bank'), null)
  assert.equal(guess('DISCOVER E-PAYMENT 8124 WEB ID: 3510020270'), 'Subscriptions')
  // Xfinity beats the card's Shopping/Subscriptions label
  assert.equal(guess('COMCAST / XFINITY 800-266-2278 CA'), 'Bills & Utilities')
  assert.equal(
    guessCategory('XFINITY MOBILE', 'expense', categories, history, 'Subscriptions', 'credit_card'),
    'Bills & Utilities',
  )
  // 5. Zelle and Venmo, both ways
  assert.equal(guess('Zelle payment to SAM 1234'), 'Other')
  assert.equal(guess('VENMO PAYMENT 1023'), 'Other')
  assert.equal(guess('Zelle payment from ALEX', 'income'), 'Other income')
  // 6. Bilt
  assert.equal(guess('BILT PAYMENT BILTRENT 0042'), 'Rent')
  // 7. Tax, paid or refunded
  assert.equal(guess('IRS USATAXPYMT 2026'), 'Tax')
  assert.equal(guess('FRANCHISE TAX BD PAYMENTS'), 'Tax')
  assert.equal(guess('INTUIT *TURBOTAX'), 'Tax')
  assert.equal(guess('IN *ARK PENNY CORP 555-0100'), 'Tax')
  assert.equal(guess('FRANCHISE TAX BD CASTTAXRFD PPD ID: 9282', 'income'), 'Tax refund')
  assert.equal(guess('IRS TREAS 310 TAX REF PPD ID: 9111036170', 'income'), 'Tax refund')
  assert.equal(guess('STATEOFMICHIGAN INCOME TAX PPD ID: 014-INCT', 'income'), 'Tax refund')
  // Money out to India: Wise, Remitly, wires, anything saying "transfer"
  for (const d of [
    'CONSUMER ONLINE 12/01',
    'ONLINE DOMESTIC WIRE TRANSFER VIA: BK AMER/0123',
    'Remitly United 9981',
    'ONLINE TRANSFER TO SAV 4421',
  ])
    assert.equal(guess(d), 'Transfer to India', d)
  // Payroll is still income, not tax or a transfer
  assert.equal(guess('NVIDIA CORP PAYROLL PPD ID: 1211857000', 'income'), null)
  assert.equal(guess('UBER TAXI 123'), 'Shopping') // "taxi" is not tax; falls through to the card's category
  // 8. Costco Gas, even when history says Groceries
  assert.equal(guess('COSTCO GAS #0123'), 'Gas')
})

test('card payments are transfers; Wise and Macy’s shopping are not', () => {
  assert.equal(ownTransfer('Wise Ltd TrnWise', 'expense', 'bank'), null) // money out, see fixedRules
  assert.deepEqual(ownTransfer('Payment to Chase card ending 1234', 'expense', 'bank'), {
    side: 'bank',
    category: 'Payment done',
  })
  assert.equal(ownTransfer('MACYS #123 SAN JOSE', 'expense', 'bank'), null)
  assert.equal(ownTransfer('MACYS ONLINE PMT', 'expense', 'credit_card'), null) // spending on the card itself
  assert.equal(ownTransfer('Wise refund', 'income', 'bank'), null)
})

test('wire fee goes with the transfer to India; Robinhood is Investment, both ways', () => {
  assert.equal(ownTransfer('ONLINE DOMESTIC WIRE FEE', 'expense', 'bank'), null) // money out
  assert.equal(fixedCategory('ONLINE DOMESTIC WIRE FEE', 'expense'), 'Transfer to India')
  // Money into Robinhood leaves the bank; money back from it arrives in the bank
  assert.deepEqual(ownTransfer('ROBINHOOD DEBITS 8412', 'expense', 'bank'), { side: 'bank', category: 'Investment' })
  assert.deepEqual(ownTransfer('ROBINHOOD CREDITS 8412', 'income', 'bank'), { side: 'card', category: 'Investment' })
  const categories = [{ id: 'inv', name: 'Investment', kind: 'expense' }]
  assert.equal(guessCategory('Robinhood Funds 1234', 'expense', categories, new Map(), 'Shopping', 'bank'), 'inv')
  assert.equal(guessCategory('ROBINHOOD CREDITS', 'income', categories, new Map(), null, 'bank'), 'inv')
})

test('a card payment on the card statement counts as part of that card’s import', async () => {
  const { groupImports } = await import('../src/features/import/history.js')
  const row = (id, account_id, transfer_account_id, at) => ({
    id,
    account_id,
    transfer_account_id,
    import_hash: id,
    created_at: `2026-12-04T00:03:${at}Z`,
    occurred_on: '2026-11-24',
    merchant: id,
  })
  const imports = groupImports([
    row('coffee', 'card', null, '01'),
    row('thank-you', null, 'card', '02'), // money in from an account not tracked here
    row('payroll', 'bank', null, '03'),
  ])
  assert.deepEqual(
    imports.map((i) => [i.accountId, i.ids.sort()]),
    [
      ['bank', ['payroll']],
      ['card', ['coffee', 'thank-you']],
    ],
  )
})

test('card refunds: money back on a card comes off the spending category it was spent in', () => {
  const categories = [
    { id: 'travel', name: 'Travel', kind: 'expense' },
    { id: 'shop', name: 'Shopping', kind: 'expense' },
    { id: 'pro', name: 'Professional Services', kind: 'expense' },
    { id: 'paid', name: 'Payment done', kind: 'income' },
    { id: 'other-in', name: 'Other income', kind: 'income' },
  ]
  const none = new Map()
  assert.equal(isCardRefund('AIRBNB * HMSHTPRNNY', 'income', 'credit_card'), true)
  assert.equal(isCardRefund('Payment Thank You-Mobile', 'income', 'credit_card'), false)
  assert.equal(isCardRefund('AIRBNB * HMSHTPRNNY', 'income', 'bank'), false) // money in at a bank is income
  assert.equal(isCardRefund('AIRBNB * HMSHTPRNNY', 'expense', 'credit_card'), false)
  // Keywords, the card's own category and your history all work as for a purchase
  assert.equal(guessCategory('AIRBNB * HMSHTPRNNY', 'income', categories, none, null, 'credit_card'), 'travel')
  assert.equal(
    guessCategory('VFS Services USA Inc.', 'income', categories, none, 'Professional Services', 'credit_card'),
    'pro',
  )
  const history = new Map([[merchantKey('AMAZON PAY INDIA PRIVATET'), 'shop']])
  assert.equal(guessCategory('AMAZON PAY INDIA PRIVATET', 'income', categories, history, null, 'credit_card'), 'shop')
  // Payments are still payments
  assert.equal(guessCategory('AUTOMATIC PAYMENT - THANK', 'income', categories, none, null, 'credit_card'), 'paid')
})
