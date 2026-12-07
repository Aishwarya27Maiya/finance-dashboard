import { useQuery } from '@tanstack/react-query'
import { fetchAll, keys, queryClient } from '@/lib/queries'
import { supabase } from '@/lib/supabase'

/*
  Investments: one simple entry per month and destination.
  There are no holdings or share prices, just what you put in.
  Saving here also refreshes the "Invested this month" figure on the Budget board,
  because both use query keys that start with 'investments'.
*/

/** Every entry you've made, oldest month first */
export function useAllInvestments() {
  return useQuery({
    queryKey: keys.allInvestments,
    queryFn: async () => {
      const rows = await fetchAll((start, end) =>
        supabase
          .from('investments')
          .select('id, month, amount, currency, destination, note')
          .order('month')
          .order('created_at')
          .range(start, end),
      )
      return rows.map((r) => ({ ...r, amount: Number(r.amount) }))
    },
  })
}

/**
 * Transactions filed under your Investment category (Robinhood transfers and the
 * like). Keyed under 'transactions', so saving or importing transactions refreshes it.
 */
export function useInvestmentTransactions(categoryIds) {
  return useQuery({
    queryKey: [...keys.transactions, 'investment', categoryIds.join(',')],
    enabled: categoryIds.length > 0,
    queryFn: async () => {
      const rows = await fetchAll((start, end) =>
        supabase
          .from('transactions')
          .select('id, occurred_on, type, amount, currency, account_id, transfer_account_id, merchant, category_id')
          .in('category_id', categoryIds)
          .order('occurred_on')
          .range(start, end),
      )
      return rows.map((r) => ({ ...r, amount: Number(r.amount) }))
    },
  })
}

const refresh = () => queryClient.invalidateQueries({ queryKey: keys.allInvestments })

export async function saveInvestment(input, id) {
  const row = { ...input, destination: input.destination.trim(), note: input.note?.trim() || null }
  const { error } = id
    ? await supabase.from('investments').update(row).eq('id', id)
    : await supabase.from('investments').insert(row)
  if (error) throw new Error(error.message)
  await refresh()
}

export async function deleteInvestment(id) {
  const { error } = await supabase.from('investments').delete().eq('id', id)
  if (error) throw new Error(error.message)
  await refresh()
}

/** Copies a month's entries into another month (for amounts that repeat, like a monthly SIP) */
export async function copyInvestments(entries, toMonth) {
  const rows = entries.map((e) => ({
    month: `${toMonth}-01`,
    amount: e.amount,
    currency: e.currency,
    destination: e.destination,
    note: e.note,
  }))
  const { error } = await supabase.from('investments').insert(rows)
  if (error) throw new Error(error.message)
  await refresh()
}
