import { QueryClient } from '@tanstack/react-query'

/*
  TanStack Query keeps a cache of everything loaded from Supabase.
  Pages ask for data with useQuery(); after saving something we "invalidate"
  the matching key and every page showing that data reloads it.
*/
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000, // reuse loaded data for 30 seconds before checking again
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
})

export const keys = {
  accounts: ['accounts'],
  balances: ['account-balances'],
  categories: ['categories'],
  transactions: ['transactions'],
  transactionsIn: (from, to) => ['transactions', from, to],
  rates: (from, to) => ['rates', from, to],
  bills: ['bills-subscriptions'],
  goals: ['goals'],
  trips: ['trips'],
  allInvestments: ['investments'],
  people: ['people'],
  budgets: (month) => ['budgets', month],
  investments: (month) => ['investments', month],
}

/**
 * Supabase returns at most 1,000 rows per request.
 * This keeps asking for the next 1,000 until everything has arrived.
 */
export async function fetchAll(page) {
  const size = 1000
  const rows = []
  for (let start = 0; ; start += size) {
    const { data, error } = await page(start, start + size - 1)
    if (error) throw new Error(error.message)
    rows.push(...(data ?? []))
    if (!data || data.length < size) return rows
  }
}
