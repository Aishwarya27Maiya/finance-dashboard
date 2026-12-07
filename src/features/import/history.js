/*
  Past imports, so one can be undone.

  Imported transactions carry an import_hash. Lines from one import are saved
  within seconds of each other, so rows for the same account saved less than
  `gapMinutes` apart count as one import. No extra column is needed, which means
  imports made before this existed can be undone too.

  No React or Supabase here: tested in tests/import.test.js.
*/

/**
 * The account a line was imported into. Money that came in from an account not
 * tracked here (a card payment on the card statement) has no "from" account:
 * it was imported into the "to" one.
 */
const accountOf = (t) => t.account_id ?? t.transfer_account_id ?? null

/** Imports newest first: { key, accountId, importedAt, count, from, to, examples, ids } */
export function groupImports(txs, gapMinutes = 2) {
  const rows = txs
    .filter((t) => t.import_hash && t.created_at)
    .sort((a, b) => (accountOf(a) ?? '').localeCompare(accountOf(b) ?? '') || a.created_at.localeCompare(b.created_at))

  const groups = []
  let current = null
  let last = 0
  for (const t of rows) {
    const time = Date.parse(t.created_at)
    if (!current || current.accountId !== accountOf(t) || time - last > gapMinutes * 60_000) {
      current = { accountId: accountOf(t), importedAt: t.created_at, rows: [] }
      groups.push(current)
    }
    current.rows.push(t)
    last = time
  }

  return groups
    .map((g) => {
      const dates = g.rows.map((t) => t.occurred_on).sort()
      return {
        key: `${g.accountId}|${g.importedAt}`,
        accountId: g.accountId,
        importedAt: g.importedAt,
        count: g.rows.length,
        from: dates[0],
        to: dates.at(-1),
        examples: [...new Set(g.rows.map((t) => t.merchant ?? 'No description'))].slice(0, 3),
        ids: g.rows.map((t) => t.id),
      }
    })
    .sort((a, b) => b.importedAt.localeCompare(a.importedAt))
}
