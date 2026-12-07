import { useQuery } from '@tanstack/react-query'
import { fetchAll, keys, queryClient } from '@/lib/queries'
import { supabase } from '@/lib/supabase'

// category(kind) tells a refund apart: money in filed under a spending category
export const transactionColumns =
  'id, occurred_on, type, amount, currency, account_id, transfer_account_id, transfer_amount, category_id, trip_id, bill_id, merchant, note, import_hash, created_at, category:categories(kind)'

/**
 * A saved row as the app uses it. A refund (money in filed under a spending
 * category, like an Airbnb refund under Travel) is saved as income, because amounts
 * are always positive in the database. Here it becomes negative spending, marked
 * `refund: true`, so every total of spending and every category sum takes it off
 * without needing to know about refunds. Lists show it as money back (+).
 */
export function toTransaction({ category, ...row }) {
  const amount = Number(row.amount)
  const refund = row.type === 'income' && category?.kind === 'expense'
  return {
    ...row,
    ...(refund ? { type: 'expense', amount: -amount, refund: true } : { amount }),
    transfer_amount: row.transfer_amount == null ? null : Number(row.transfer_amount),
  }
}

/** The amount with its sign as a list shows it: money out negative, money in and refunds positive */
export const signedAmount = (t) => (t.type === 'expense' ? -t.amount : t.amount)

/** Transactions between two dates (inclusive), newest first */
export function useTransactions(from, to) {
  return useQuery({
    queryKey: keys.transactionsIn(from, to),
    queryFn: async () => {
      const rows = await fetchAll((start, end) =>
        supabase
          .from('transactions')
          .select(transactionColumns)
          .gte('occurred_on', from)
          .lte('occurred_on', to)
          .order('occurred_on', { ascending: false })
          .order('created_at', { ascending: false })
          .range(start, end),
      )
      return rows.map(toTransaction)
    },
  })
}

/** Every transaction you have, for things like spotting subscriptions */
export async function fetchAllTransactions() {
  const rows = await fetchAll((start, end) =>
    supabase.from('transactions').select(transactionColumns).order('occurred_on').range(start, end),
  )
  return rows.map(toTransaction)
}

function clean(input) {
  const isTransfer = input.type === 'transfer'
  return {
    ...input,
    merchant: input.merchant?.trim() || null,
    note: input.note?.trim() || null,
    category_id: input.category_id ?? null, // transfers can carry one too, e.g. Payment done
    transfer_account_id: isTransfer ? input.transfer_account_id : null,
    transfer_amount: isTransfer ? input.transfer_amount : null,
  }
}

export async function saveTransaction(input, id) {
  const row = clean(input)
  const { error } = id
    ? await supabase.from('transactions').update(row).eq('id', id)
    : await supabase.from('transactions').insert(row)
  if (error) throw new Error(error.message)
  await refreshTransactions()
}

export async function deleteTransaction(id) {
  const { error } = await supabase.from('transactions').delete().eq('id', id)
  if (error) throw new Error(error.message)
  await refreshTransactions()
}

/**
 * Saves imported rows in batches of 500.
 * Rows whose import_hash is already saved are skipped, so importing the same
 * file twice never creates duplicates.
 */
export async function importTransactions(rows) {
  let saved = 0
  for (let i = 0; i < rows.length; i += 500) {
    const batch = rows.slice(i, i + 500).map(clean)
    const { data, error } = await supabase
      .from('transactions')
      .upsert(batch, { onConflict: 'user_id,import_hash', ignoreDuplicates: true })
      .select('id')
    if (error) throw new Error(error.message)
    saved += data?.length ?? 0
  }
  await refreshTransactions()
  return saved
}

/** Deletes many transactions at once (used to undo an import), 200 ids per request */
export async function deleteTransactions(ids) {
  for (let i = 0; i < ids.length; i += 200) {
    const { error } = await supabase
      .from('transactions')
      .delete()
      .in('id', ids.slice(i, i + 200))
    if (error) throw new Error(error.message)
  }
  await refreshTransactions()
}

export async function refreshTransactions() {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: keys.transactions }),
    queryClient.invalidateQueries({ queryKey: keys.balances }),
  ])
}
