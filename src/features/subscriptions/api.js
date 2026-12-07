import { useQuery } from '@tanstack/react-query'
import { keys, queryClient } from '@/lib/queries'
import { supabase } from '@/lib/supabase'

/*
  Bills and subscriptions: yours, plus items your partner marked Shared
  (the privacy rules decide which rows come back). The full page is built in step 5.
*/

const columns =
  'id, user_id, name, kind, group_name, amount, currency, frequency, next_due_on, account_id, is_shared, paid_by, still_using, active'

export function useBills() {
  return useQuery({
    queryKey: keys.bills,
    queryFn: async () => {
      const { data, error } = await supabase.from('bills_subscriptions').select(columns).order('next_due_on')
      if (error) throw new Error(error.message)
      return data.map((b) => ({ ...b, amount: Number(b.amount) }))
    },
  })
}

/** Names of you and your partner, by user id, for labels like "Paid by Sam" */
export function usePeople() {
  return useQuery({
    queryKey: keys.people,
    queryFn: async () => {
      const { data, error } = await supabase.from('profiles').select('id, display_name')
      if (error) throw new Error(error.message)
      return new Map(data.map((p) => [p.id, p.display_name || 'Partner']))
    },
  })
}

export async function fetchSubscriptionNames() {
  const { data, error } = await supabase.from('bills_subscriptions').select('name')
  if (error) throw new Error(error.message)
  return data.map((r) => r.name)
}

export async function addSuggestedSubscription(s) {
  const { error } = await supabase.from('bills_subscriptions').insert({
    name: s.name,
    kind: 'subscription',
    group_name: s.group,
    amount: s.amount,
    currency: s.currency,
    frequency: s.frequency,
    next_due_on: s.nextDue,
    account_id: s.accountId,
  })
  if (error) throw new Error(error.message)
  await queryClient.invalidateQueries({ queryKey: keys.bills })
}

/**
 * Add or edit a bill. A Shared item is linked to your household so your partner
 * can see it, and either of you can pay it. A private item is always paid by you.
 * The database checks both rules too (see note 04).
 */
export async function saveBill(input, who, id) {
  const shared = input.is_shared && who.householdId != null
  const row = {
    ...input,
    name: input.name.trim(),
    group_name: input.group_name.trim() || 'Other',
    is_shared: shared,
    household_id: shared ? who.householdId : null,
    paid_by: shared ? input.paid_by : who.myId,
  }
  const { error } = id
    ? await supabase.from('bills_subscriptions').update(row).eq('id', id)
    : await supabase.from('bills_subscriptions').insert(row)
  if (error) throw new Error(error.message)
  await queryClient.invalidateQueries({ queryKey: keys.bills })
}

export async function updateBill(id, change) {
  const { error } = await supabase.from('bills_subscriptions').update(change).eq('id', id)
  if (error) throw new Error(error.message)
  await queryClient.invalidateQueries({ queryKey: keys.bills })
}

/** Deleting keeps past transactions; they just lose the link to this bill. */
export async function deleteBill(id) {
  const { error } = await supabase.from('bills_subscriptions').delete().eq('id', id)
  if (error) throw new Error(error.message)
  await queryClient.invalidateQueries({ queryKey: keys.bills })
}

/** Your household and partner, or null if you haven't linked a partner yet */
export function useHousehold(myId) {
  return useQuery({
    queryKey: ['household', myId],
    enabled: !!myId,
    queryFn: async () => {
      // The privacy rules only return members of your own household
      const { data, error } = await supabase.from('household_members').select('household_id, user_id')
      if (error) throw new Error(error.message)
      const mine = data.find((m) => m.user_id === myId)
      if (!mine) return null
      const partnerId = data.find((m) => m.user_id !== myId)?.user_id
      let partner = null
      if (partnerId) {
        const { data: p } = await supabase.from('profiles').select('display_name').eq('id', partnerId).single()
        partner = { id: partnerId, name: p?.display_name || 'Partner' }
      }
      return { id: mine.household_id, partner }
    },
  })
}
