import Papa from 'papaparse'
import { fetchAll } from '@/lib/queries'
import { supabase } from '@/lib/supabase'
import { todayISO } from '@/lib/dates'

/*
  Export and backup. Everything runs in your browser: the data goes straight
  from Supabase into a file on your computer and is never sent anywhere else.

  The backup holds only YOUR rows. Shared bills your partner added are theirs,
  so they're left out (they keep them in their own backup).
*/

const tables = [
  'accounts',
  'categories',
  'trips',
  'bills_subscriptions',
  'transactions',
  'budgets',
  'goals',
  'investments',
]

async function readAll(table, userId) {
  return fetchAll((start, end) => supabase.from(table).select('*').eq('user_id', userId).order('id').range(start, end))
}

/** Saves text as a file through the browser's normal download */
function download(text, filename, type) {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** Every table you own, in one JSON file. Returns how many rows were saved. */
export async function downloadBackup(userId) {
  const data = {}
  let rows = 0
  for (const t of tables) {
    data[t] = await readAll(t, userId)
    rows += data[t].length
  }
  const { data: profile } = await supabase
    .from('profiles')
    .select('display_name, default_currency')
    .eq('id', userId)
    .maybeSingle()
  const backup = { app: 'finance-dashboard', version: 1, exported_at: new Date().toISOString(), profile, ...data }
  download(JSON.stringify(backup, null, 2), `finance-backup-${todayISO()}.json`, 'application/json')
  return rows
}

/** All your transactions as a spreadsheet (CSV), with names instead of ids. Returns the row count. */
export async function downloadTransactionsCsv(userId) {
  const [txs, accounts, categories, trips] = await Promise.all([
    readAll('transactions', userId),
    readAll('accounts', userId),
    readAll('categories', userId),
    readAll('trips', userId),
  ])
  const name = (list, id) => list.find((x) => x.id === id)?.name ?? ''
  const rows = txs
    .sort((a, b) => a.occurred_on.localeCompare(b.occurred_on))
    .map((t) => ({
      Date: t.occurred_on,
      Type: t.type,
      Amount: t.amount,
      Currency: t.currency,
      Where: t.merchant ?? '',
      Category: name(categories, t.category_id),
      Account: name(accounts, t.account_id),
      'To account': name(accounts, t.transfer_account_id),
      'Amount received': t.transfer_amount ?? '',
      Trip: name(trips, t.trip_id),
      Note: t.note ?? '',
    }))
  download(Papa.unparse(rows), `transactions-${todayISO()}.csv`, 'text/csv')
  return rows.length
}
