/*
  The shapes of rows the app reads from the database.
  They mirror the tables in supabase/migrations.
*/

/** What a form sends when adding or editing a transaction */

export const accountKindLabels = {
  bank: 'Bank account',
  credit_card: 'Credit card',
  debit_card: 'Debit card',
  cash: 'Cash',
  investment: 'Investment account',
  loan: 'Loan',
}

export const isCard = (kind) => kind === 'credit_card' || kind === 'debit_card'
