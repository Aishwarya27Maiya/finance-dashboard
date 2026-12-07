import { useQuery } from '@tanstack/react-query'
import { refreshTransactions, toTransaction, transactionColumns } from '@/features/transactions/api'
import { fetchAll, keys, queryClient } from '@/lib/queries'
import { supabase } from '@/lib/supabase'

/** Your trips, latest first */
export function useTrips() {
  return useQuery({
    queryKey: keys.trips,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('trips')
        .select('id, name, starts_on, ends_on, budget, currency')
        .order('starts_on', { ascending: false })
      if (error) throw new Error(error.message)
      return data.map((t) => ({ ...t, budget: t.budget == null ? null : Number(t.budget) }))
    },
  })
}

/** Every purchase linked to any trip, wherever its date falls (flights are often booked months ahead) */
export function useTripTransactions() {
  return useQuery({
    queryKey: [...keys.transactions, 'on-trips'],
    queryFn: async () => {
      const rows = await fetchAll((start, end) =>
        supabase
          .from('transactions')
          .select(transactionColumns)
          .not('trip_id', 'is', null)
          .order('occurred_on')
          .range(start, end),
      )
      return rows.map(toTransaction)
    },
  })
}

/** Add a trip, or change one when `id` is given. Returns the trip's id. */
export async function saveTrip(input, id) {
  const row = { ...input, name: input.name.trim() }
  const { data, error } = id
    ? await supabase.from('trips').update(row).eq('id', id).select('id').single()
    : await supabase.from('trips').insert(row).select('id').single()
  if (error) throw new Error(error.message)
  await queryClient.invalidateQueries({ queryKey: keys.trips })
  return data.id
}

/** Deletes a trip. Its purchases stay; they just aren't linked to a trip any more. */
export async function deleteTrip(id) {
  const { error } = await supabase.from('trips').delete().eq('id', id)
  if (error) throw new Error(error.message)
  await Promise.all([queryClient.invalidateQueries({ queryKey: keys.trips }), refreshTransactions()])
}

/** Links purchases to a trip, or unlinks them with tripId = null */
export async function setTripOf(transactionIds, tripId) {
  // In groups of 100, so the request address never gets too long
  for (let i = 0; i < transactionIds.length; i += 100) {
    const ids = transactionIds.slice(i, i + 100)
    const { error } = await supabase.from('transactions').update({ trip_id: tripId }).in('id', ids)
    if (error) throw new Error(error.message)
  }
  await refreshTransactions()
}
