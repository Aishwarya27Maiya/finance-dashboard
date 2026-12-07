import { useQuery } from '@tanstack/react-query'
import { buildSampleData } from '@/features/sample/generate'
import { todayISO } from '@/lib/dates'
import { queryClient } from '@/lib/queries'
import { supabase } from '@/lib/supabase'

/*
  Adding and removing the made-up data from Settings.
  Every sample row has is_sample = true (migration 5), so removing only
  ever touches those rows, never anything you added yourself.
*/

const sampleKey = ['sample-data']

// Children before parents, so nothing is left pointing at a deleted row
const tablesToClear = ['transactions', 'budgets', 'investments', 'goals', 'bills_subscriptions', 'trips', 'accounts']

function explain(message) {
  return message.includes('is_sample')
    ? 'The database needs migration 5 first. Run 20261203000005_sample_data_flag.sql in the Supabase SQL editor, then try again.'
    : message
}

/** True when sample data is loaded */
export function useHasSampleData() {
  return useQuery({
    queryKey: sampleKey,
    queryFn: async () => {
      const { count, error } = await supabase
        .from('accounts')
        .select('id', { count: 'exact', head: true })
        .eq('is_sample', true)
      if (error) throw new Error(explain(error.message))
      return (count ?? 0) > 0
    },
  })
}

async function insert(table, rows) {
  // Send big tables in batches so no single request is too large
  for (let i = 0; i < rows.length; i += 500) {
    const { error } = await supabase.from(table).insert(rows.slice(i, i + 500))
    if (error) throw new Error(explain(error.message))
  }
}

export async function addSampleData() {
  const { data: categories, error } = await supabase.from('categories').select('id, name')
  if (error) throw new Error(explain(error.message))
  const ids = Object.fromEntries(categories.map((c) => [c.name, c.id]))
  const data = buildSampleData(todayISO(), ids, () => crypto.randomUUID())

  try {
    await insert('accounts', data.accounts)
    await insert('trips', data.trips)
    await insert('bills_subscriptions', data.bills)
    await insert('transactions', data.transactions)
    // Skip months where you already set a budget for that category yourself
    const { error: budgetError } = await supabase
      .from('budgets')
      .upsert(data.budgets, { onConflict: 'user_id,category_id,month', ignoreDuplicates: true })
    if (budgetError) throw new Error(explain(budgetError.message))
    await insert('goals', data.goals)
    await insert('investments', data.investments)
  } catch (e) {
    // Don't leave half the sample data behind
    await removeSampleData().catch(() => {})
    throw e
  }
  await queryClient.invalidateQueries()
}

export async function removeSampleData() {
  for (const table of tablesToClear) {
    const { error } = await supabase.from(table).delete().eq('is_sample', true)
    if (error) throw new Error(explain(error.message))
  }
  await queryClient.invalidateQueries()
}
