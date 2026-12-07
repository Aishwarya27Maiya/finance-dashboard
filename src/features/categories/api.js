import { useQuery } from '@tanstack/react-query'
import { fetchAll, keys, queryClient } from '@/lib/queries'
import { supabase } from '@/lib/supabase'
import {
  categoryIdNamed,
  fixedCategory,
  guessCategory,
  isMembership,
  ownTransfer,
  subscriptionCards,
} from '@/features/import/categorize'
import { merchantKey } from '@/features/import/parse'
import { paymentDone, planCardCategories, planIsEmpty } from './cardCategories'

export function useCategories() {
  return useQuery({
    queryKey: keys.categories,
    queryFn: async () => {
      const data = await fetchCategories()
      // First visit after the update: switch to the card's category names, then read them again
      if (await switchToCardCategories(data)) return fetchCategories()
      return data
    },
  })
}

async function fetchCategories() {
  const { data, error } = await supabase
    .from('categories')
    .select('id, name, kind, color, icon')
    .order('kind')
    .order('name')
  if (error) throw new Error(error.message)
  return data
}

/**
 * Renames, removes and adds categories so they match the credit card statement
 * (see cardCategories.js), then files card payments you already imported under
 * Payment done. Runs once per person on each device: after that, categories you
 * add or delete yourself are left alone. True when anything changed.
 */
async function switchToCardCategories(categories) {
  const { data } = await supabase.auth.getSession()
  const userId = data.session?.user.id
  if (!userId) return false
  const doneKey = `card-categories-v12:${userId}`
  if (localStorage.getItem(doneKey)) return false

  const plan = planCardCategories(categories)
  if (!planIsEmpty(plan)) {
    for (const { id, name } of plan.rename) {
      const { error } = await supabase.from('categories').update({ name }).eq('id', id)
      if (error) throw new Error(`Couldn’t rename a category: ${error.message}`)
    }
    if (plan.remove.length) {
      const { error } = await supabase.from('categories').delete().in('id', plan.remove)
      if (error) throw new Error(`Couldn’t remove a category: ${error.message}`)
    }
    if (plan.add.length) {
      const { error } = await supabase
        .from('categories')
        .upsert(plan.add, { onConflict: 'user_id,kind,name', ignoreDuplicates: true })
      if (error) throw new Error(`Couldn’t add a category: ${error.message}`)
    }
  }
  const labelled =
    (await indiaAsMoneyOut()) +
    (await subscriptionCardsBack()) +
    (await refundsBack()) +
    (await labelCardPayments()) +
    (await applyFixedRules())
  const changed = !planIsEmpty(plan) || labelled > 0
  if (changed) {
    // Transactions and budgets point at categories, so let them reload too
    queryClient.invalidateQueries({ queryKey: keys.transactions })
    queryClient.invalidateQueries({ queryKey: ['budgets'] })
  }
  localStorage.setItem(doneKey, new Date().toISOString())
  return changed
}

/**
 * Money sent to India used to be saved as a transfer (not counted). It's money
 * out now: every transfer filed under Transfer to India becomes an expense from
 * the account it left. Returns how many changed.
 */
async function indiaAsMoneyOut() {
  const india = categoryIdNamed(await fetchCategories(), 'Transfer to India', 'expense')
  if (!india) return 0
  const txs = await fetchAll((start, end) =>
    supabase
      .from('transactions')
      .select('id')
      .eq('type', 'transfer')
      .eq('category_id', india)
      .not('account_id', 'is', null)
      .is('transfer_account_id', null)
      .range(start, end),
  )
  return txs.length
    ? updateIds(
        txs.map((t) => t.id),
        { type: 'expense' },
      )
    : 0
}

/**
 * Payments to a card that only pays for a subscription ("DISCOVER CAP ONE" pays
 * for Spotify) were saved as card payments (transfers, not counted). They go back
 * to being money out, filed under Subscriptions. Returns how many changed.
 */
async function subscriptionCardsBack() {
  const subscriptions = categoryIdNamed(await fetchCategories(), 'Subscriptions', 'expense')
  if (!subscriptions) return 0
  const txs = await fetchAll((start, end) =>
    supabase
      .from('transactions')
      .select('id, merchant')
      .eq('type', 'transfer')
      .not('account_id', 'is', null)
      .is('transfer_account_id', null)
      .not('merchant', 'is', null)
      .range(start, end),
  )
  const ids = txs.filter((t) => subscriptionCards.test(t.merchant)).map((t) => t.id)
  return ids.length ? updateIds(ids, { type: 'expense', category_id: subscriptions }) : 0
}

/**
 * Refunds on a credit card ("AIRBNB * HM…" money back) used to be filed as card
 * payments (transfers into the card, not counted). They become money in on that
 * card under the spending category they came off, which takes them off your
 * spending (see isCardRefund in import/categorize.js). The category is guessed the
 * way an import would, from what you filed that merchant under before; a refund
 * with no guess is left as it is. Returns how many changed.
 */
async function refundsBack() {
  const categories = await fetchCategories()
  const { data: accounts } = await supabase.from('accounts').select('id, kind')
  const cardIds = (accounts ?? []).filter((a) => a.kind === 'credit_card').map((a) => a.id)
  if (!cardIds.length) return 0
  const moneyIn = await fetchAll((start, end) =>
    supabase
      .from('transactions')
      .select('id, transfer_account_id, merchant')
      .eq('type', 'transfer')
      .is('account_id', null)
      .in('transfer_account_id', cardIds)
      .not('merchant', 'is', null)
      .range(start, end),
  )
  const refunds = moneyIn.filter((t) => !ownTransfer(t.merchant, 'income', 'credit_card'))
  if (!refunds.length) return 0

  // What you filed each merchant's purchases under
  const spending = await fetchAll((start, end) =>
    supabase
      .from('transactions')
      .select('merchant, category_id')
      .eq('type', 'expense')
      .not('merchant', 'is', null)
      .not('category_id', 'is', null)
      .range(start, end),
  )
  const history = new Map(spending.map((t) => [merchantKey(t.merchant), t.category_id]))

  let changed = 0
  for (const t of refunds) {
    const categoryId = guessCategory(t.merchant, 'income', categories, history, null, 'credit_card')
    if (!categoryId) continue
    changed += await updateIds([t.id], {
      type: 'income',
      account_id: t.transfer_account_id,
      transfer_account_id: null,
      category_id: categoryId,
    })
  }
  if (changed) await queryClient.invalidateQueries({ queryKey: keys.balances })
  return changed
}

/**
 * Card payments you already imported become transfers filed under Payment done,
 * so no total counts them (see cardPaymentSide in import/categorize.js):
 *   card side: uncategorised money in on a credit card that says it's a payment,
 *              or "Payment Thank You" anywhere, plus money in already filed under Payment done
 *   bank side: uncategorised money out that reads like paying a card
 * Lines you categorised as something else are left alone. Returns how many changed.
 */
async function labelCardPayments() {
  const { data: paid } = await supabase
    .from('categories')
    .select('id')
    .eq('kind', 'income')
    .ilike('name', paymentDone)
    .maybeSingle()
  if (!paid) return 0
  const { data: accounts } = await supabase.from('accounts').select('id, kind')
  const cardIds = new Set((accounts ?? []).filter((a) => a.kind === 'credit_card').map((a) => a.id))

  // Money in: card payments (on the card) and money back from Robinhood
  const allCategories = await fetchCategories()
  const income = await fetchAll((start, end) =>
    supabase
      .from('transactions')
      .select('id, account_id, merchant, category_id')
      .eq('type', 'income')
      .or(`category_id.is.null,category_id.eq.${paid.id}`)
      .range(start, end),
  )
  // The account it arrived in becomes the "to" side; where it came from isn't known
  const incoming = new Map() // "account|category" → transaction ids
  for (const t of income) {
    if (!t.account_id) continue
    const transfer =
      t.category_id === paid.id
        ? { category: paymentDone }
        : ownTransfer(t.merchant ?? '', 'income', cardIds.has(t.account_id) ? 'credit_card' : 'bank')
    const categoryId = transfer && categoryIdNamed(allCategories, transfer.category)
    if (!categoryId) continue
    const key = `${t.account_id}|${categoryId}`
    incoming.set(key, [...(incoming.get(key) ?? []), t.id])
  }
  let changed = 0
  for (const [key, ids] of incoming) {
    const [accountId, categoryId] = key.split('|')
    changed += await updateIds(ids, {
      type: 'transfer',
      account_id: null,
      transfer_account_id: accountId,
      category_id: categoryId,
    })
  }

  // Money out: card payments ("Payment to Chase card ending…"), transfers to India, money into Robinhood
  const spending = await fetchAll((start, end) =>
    supabase
      .from('transactions')
      .select('id, account_id, merchant')
      .eq('type', 'expense')
      .is('category_id', null)
      .range(start, end),
  )
  const bankSide = new Map() // category id → transaction ids
  for (const t of spending) {
    if (cardIds.has(t.account_id)) continue
    const transfer = ownTransfer(t.merchant ?? '', 'expense', 'bank')
    const categoryId = transfer && categoryIdNamed(allCategories, transfer.category)
    if (categoryId) bankSide.set(categoryId, [...(bankSide.get(categoryId) ?? []), t.id])
  }
  for (const [categoryId, ids] of bankSide)
    changed += await updateIds(ids, { type: 'transfer', transfer_account_id: null, category_id: categoryId })
  if (changed) await queryClient.invalidateQueries({ queryKey: keys.balances })
  return changed
}

/**
 * The fixed rules in import/categorize.js (Costco Gas is Gas, Bilt is Rent, PG&E is
 * Bills & Utilities, Zelle and Venmo are Other, tax is Tax, memberships are
 * Subscriptions) for transactions you already have. Only uncategorised lines change,
 * except earlier guesses that were wrong: memberships filed elsewhere, Costco Gas
 * filed as Groceries, tax filed as Personal, and Xfinity filed elsewhere. Returns how many changed.
 */
async function applyFixedRules() {
  const categories = await fetchCategories()
  const groceries = categoryIdNamed(categories, 'Groceries', 'expense')
  const personal = categoryIdNamed(categories, 'Personal', 'expense')
  const txs = await fetchAll((start, end) =>
    supabase
      .from('transactions')
      .select('id, type, merchant, category_id')
      .in('type', ['income', 'expense'])
      .not('merchant', 'is', null)
      .range(start, end),
  )
  const updates = new Map() // category id → transaction ids
  for (const t of txs) {
    const name = fixedCategory(t.merchant, t.type)
    const target = name && categoryIdNamed(categories, name, t.type)
    if (!target || t.category_id === target) continue
    const fixesWrongGuess =
      (name === 'Subscriptions' && isMembership(t.merchant)) ||
      (name === 'Gas' && t.category_id === groceries) ||
      (name === 'Tax' && t.category_id === personal) || // tax went to Personal before Tax existed
      /xfinity|comcast/i.test(t.merchant) || // Xfinity is always a bill, whatever it was filed under
      subscriptionCards.test(t.merchant) // the Discover card only pays for Spotify
    if (t.category_id && !fixesWrongGuess) continue
    updates.set(target, [...(updates.get(target) ?? []), t.id])
  }
  let changed = 0
  for (const [categoryId, ids] of updates) changed += await updateIds(ids, { category_id: categoryId })
  return changed
}

async function updateIds(ids, values) {
  let changed = 0
  for (let i = 0; i < ids.length; i += 200) {
    const { data, error } = await supabase
      .from('transactions')
      .update(values)
      .in('id', ids.slice(i, i + 200))
      .select('id')
    if (error) throw new Error(`Couldn’t update card payments: ${error.message}`)
    changed += data?.length ?? 0
  }
  return changed
}

export async function saveCategory(input, id) {
  const row = { ...input, name: input.name.trim() }
  const { error } = id
    ? await supabase.from('categories').update(row).eq('id', id)
    : await supabase.from('categories').insert(row)
  if (error) {
    if (error.code === '23505') throw new Error(`You already have a category called “${row.name}”.`)
    throw new Error(error.message)
  }
  await queryClient.invalidateQueries({ queryKey: keys.categories })
}

/** Transactions in a deleted category become uncategorised; budgets for it are removed. */
export async function deleteCategory(id) {
  const { error } = await supabase.from('categories').delete().eq('id', id)
  if (error) throw new Error(error.message)
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: keys.categories }),
    queryClient.invalidateQueries({ queryKey: keys.transactions }),
  ])
}
