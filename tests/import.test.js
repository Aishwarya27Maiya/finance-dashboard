// Tests for CSV import and subscription spotting. Run with: npm test
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { guessCategory } from '../src/features/import/categorize.js'
import {
  buildRows,
  detectDateFormat,
  findTable,
  guessMapping,
  importHashes,
  isDateAmbiguous,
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
