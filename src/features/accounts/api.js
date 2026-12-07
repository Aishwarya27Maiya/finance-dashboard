import { useQuery } from '@tanstack/react-query'
import { keys, queryClient } from '@/lib/queries'
import { supabase } from '@/lib/supabase'

const columns = 'id, name, kind, institution, currency, opening_balance, color, last4, archived'

/** All your accounts and cards, oldest first */
export function useAccounts() {
  return useQuery({
    queryKey: keys.accounts,
    queryFn: async () => {
      const { data, error } = await supabase.from('accounts').select(columns).order('created_at')
      if (error) throw new Error(error.message)
      return data.map((a) => ({ ...a, opening_balance: Number(a.opening_balance) }))
    },
  })
}

/** Current balance of each account, worked out by the account_balances view */
export function useBalances() {
  return useQuery({
    queryKey: keys.balances,
    queryFn: async () => {
      const { data, error } = await supabase.from('account_balances').select('account_id, balance')
      if (error) throw new Error(error.message)
      return new Map(data.map((r) => [r.account_id, Number(r.balance)]))
    },
  })
}

export async function saveAccount(input, id) {
  const row = {
    ...input,
    name: input.name.trim(),
    institution: input.institution?.trim() || null,
    last4: input.last4?.trim() || null,
  }
  const { error } = id
    ? await supabase.from('accounts').update(row).eq('id', id)
    : await supabase.from('accounts').insert(row)
  if (error) throw new Error(error.message)
  await refreshAccounts()
}

export async function setAccountArchived(id, archived) {
  const { error } = await supabase.from('accounts').update({ archived }).eq('id', id)
  if (error) throw new Error(error.message)
  await refreshAccounts()
}

/** Deleting keeps its transactions; they just lose the link to this account. */
export async function deleteAccount(id) {
  const { error } = await supabase.from('accounts').delete().eq('id', id)
  if (error) throw new Error(error.message)
  await refreshAccounts()
  await queryClient.invalidateQueries({ queryKey: keys.transactions })
}

async function refreshAccounts() {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: keys.accounts }),
    queryClient.invalidateQueries({ queryKey: keys.balances }),
  ])
}
