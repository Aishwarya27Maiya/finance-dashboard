/*
  Switching an account to categories named like the credit card statement.

  The same change as supabase/migrations/20261203000006_card_categories.sql,
  done by the app the first time you open it after this update, so nobody has
  to run SQL by hand:

    Dining out -> Food & Drink         renamed, so transactions and budgets keep it
    Gifts      -> Gifts & Donations    renamed
    Utilities  -> Bills & Utilities    renamed
    Health     -> removed: its transactions become uncategorised
    Food & Drink, Shopping, Gifts & Donations, Personal, Bills & Utilities,
    Gas, Travel, Professional Services, Home, Health & Wellness,
    Entertainment added where missing
    Payment done added as an income category: paying off a credit card shows
    on the card as money in ("Payment Thank You-Mobile")

  Plain function, no Supabase: tested in tests/categories.test.js.
*/

export const cardCategories = [
  'Food & Drink',
  'Shopping',
  'Gifts & Donations',
  'Personal',
  'Bills & Utilities',
  'Gas',
  'Travel',
  'Professional Services',
  'Home',
  'Health & Wellness',
  'Entertainment',
  // Needed by the fixed rules in import/categorize.js
  'Rent',
  'Other',
  // Money sent to your Indian account; counted as money out
  'Transfer to India',
  // Tax payments (refunds go to the money-in Tax category below)
  'Tax',
  // Money moved to or from Robinhood; saved as a transfer, never spending or income
  'Investment',
]

/** Money in on a credit card: you paid the card off */
export const paymentDone = 'Payment done'
export const incomeCardCategories = [paymentDone, 'Other income', 'Tax']

/** Money sent through Wise to your Indian account */
export const transferToIndia = 'Transfer to India'

/** Money moved to or from your Robinhood account */
export const investment = 'Investment'

const renames = [
  ['Dining out', 'Food & Drink'],
  ['Gifts', 'Gifts & Donations'],
  ['Utilities', 'Bills & Utilities'],
]
const removed = ['Health']

/**
 * What to change, given your categories:
 * { rename: [{ id, name }], remove: [id], add: [{ kind, name }] }.
 * Every list is empty when the account already has the card's categories.
 */
export function planCardCategories(categories) {
  const expense = categories.filter((c) => c.kind === 'expense')
  const income = categories.filter((c) => c.kind === 'income')
  const has = (name, list = expense) => list.some((c) => c.name.toLowerCase() === name.toLowerCase())
  const find = (name) => expense.find((c) => c.name.toLowerCase() === name.toLowerCase())

  const rename = []
  const remove = []
  for (const [from, to] of renames) {
    const old = find(from)
    if (!old) continue
    // Already have the new name? Then the old one just goes.
    if (has(to)) remove.push(old.id)
    else rename.push({ id: old.id, name: to })
  }
  for (const name of removed) {
    const old = find(name)
    if (old) remove.push(old.id)
  }

  const renamedTo = new Set(rename.map((r) => r.name))
  const add = [
    ...cardCategories.filter((name) => !has(name) && !renamedTo.has(name)).map((name) => ({ kind: 'expense', name })),
    ...incomeCardCategories.filter((name) => !has(name, income)).map((name) => ({ kind: 'income', name })),
  ]
  return { rename, remove, add }
}

export const planIsEmpty = (plan) => !plan.rename.length && !plan.remove.length && !plan.add.length
