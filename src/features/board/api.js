import { useQuery } from '@tanstack/react-query'
import { refreshTransactions } from '@/features/transactions/api'
import { keys, queryClient } from '@/lib/queries'
import { supabase } from '@/lib/supabase'

/*
  Budgets (a monthly limit per category) and the "mark as paid" action on the board.
  A budget row is keyed by category and month: the 1st of the month, e.g. 2026-12-01.
*/

export function useBudgets(month) {
  return useQuery({
    queryKey: keys.budgets(month),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('budgets')
        .select('id, category_id, amount, currency')
        .eq('month', `${month}-01`)
      if (error) throw new Error(error.message)
      return data.map((b) => ({ ...b, amount: Number(b.amount) }))
    },
  })
}

/** Set (or change) a category's budget for a month. An empty amount removes it. */
export async function saveBudget(categoryId, month, amount, currency) {
  const { error } =
    amount == null
      ? await supabase.from('budgets').delete().eq('category_id', categoryId).eq('month', `${month}-01`)
      : await supabase
          .from('budgets')
          .upsert(
            { category_id: categoryId, month: `${month}-01`, amount, currency },
            { onConflict: 'user_id,category_id,month' },
          )
  if (error) throw new Error(error.message)
  await queryClient.invalidateQueries({ queryKey: keys.budgets(month) })
}

/** Copies one month's budgets to another, leaving any already set there alone */
export async function copyBudgets(from, toMonth) {
  const rows = from.map((b) => ({
    category_id: b.category_id,
    month: `${toMonth}-01`,
    amount: b.amount,
    currency: b.currency,
  }))
  const { error } = await supabase
    .from('budgets')
    .upsert(rows, { onConflict: 'user_id,category_id,month', ignoreDuplicates: true })
  if (error) throw new Error(error.message)
  await queryClient.invalidateQueries({ queryKey: keys.budgets(toMonth) })
}

/** What you put into investments in a month (adding them comes in step 7) */
export function useInvestments(month) {
  return useQuery({
    queryKey: keys.investments(month),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('investments')
        .select('id, amount, currency, destination')
        .eq('month', `${month}-01`)
      if (error) throw new Error(error.message)
      return data.map((i) => ({ ...i, amount: Number(i.amount) }))
    },
  })
}

/**
 * Marks a bill as paid by recording the payment as an expense, linked to the bill.
 * That's the same thing that happens when the charge arrives in a CSV import,
 * so the bill moves to Spent either way. Returns the new transaction's id for Undo.
 */
export async function markBillPaid(bill, paidOn, categoryId) {
  const { data, error } = await supabase
    .from('transactions')
    .insert({
      occurred_on: paidOn,
      type: 'expense',
      amount: bill.amount,
      currency: bill.currency,
      account_id: bill.account_id,
      category_id: categoryId,
      bill_id: bill.id,
      merchant: bill.name,
      note: 'Marked as paid on the Budget board',
    })
    .select('id')
    .single()
  if (error) throw new Error(error.message)
  await refreshTransactions()
  return data.id
}

export async function undoMarkPaid(transactionId) {
  const { error } = await supabase.from('transactions').delete().eq('id', transactionId)
  if (error) throw new Error(error.message)
  await refreshTransactions()
}
