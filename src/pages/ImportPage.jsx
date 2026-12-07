import { clsx } from 'clsx'
import { FileUp } from 'lucide-react'
import Papa from 'papaparse'
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Button, FormMessage, Segmented, SelectField } from '@/components/form'
import { useAccounts } from '@/features/accounts/api'
import { useCategories } from '@/features/categories/api'
import { guessCategory } from '@/features/import/categorize'
import {
  buildRows,
  dateFormats,
  findTable,
  guessMapping,
  importHashes,
  isDateAmbiguous,
  merchantKey,
} from '@/features/import/parse'
import { findSubscriptions } from '@/features/import/subscriptions'
import { SuggestionList } from '@/features/subscriptions/SuggestionList'
import { fetchSubscriptionNames } from '@/features/subscriptions/api'
import { fetchAllTransactions, importTransactions } from '@/features/transactions/api'
import { formatDay, todayISO } from '@/lib/dates'
import { formatMoney } from '@/lib/money'
import { usePreferences } from '@/lib/preferences'
import { supabase } from '@/lib/supabase'

export function ImportPage() {
  const accounts = (useAccounts().data ?? []).filter((a) => !a.archived)
  const categoryQuery = useCategories()
  const categories = useMemo(() => categoryQuery.data ?? [], [categoryQuery.data])
  const { setMonth } = usePreferences()

  const [accountId, setAccountId] = useState('')
  const [file, setFile] = useState(null)
  const [mapping, setMapping] = useState(null)
  const [fileError, setFileError] = useState(null)
  const [history, setHistory] = useState(null)

  // Per-line choices: leave a line out, or pick a different category
  const [excluded, setExcluded] = useState(new Set())
  const [categoryChoice, setCategoryChoice] = useState(new Map())
  const [hashes, setHashes] = useState(new Map())
  const [alreadyImported, setAlreadyImported] = useState(new Set())

  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [result, setResult] = useState(null)

  const account = accounts.find((a) => a.id === accountId) ?? null

  // Your past transactions: used to repeat categories you've chosen before
  useEffect(() => {
    fetchAllTransactions().then(setHistory, () => setHistory([]))
  }, [])

  const categoryHistory = useMemo(() => {
    const map = new Map()
    for (const t of history ?? []) if (t.merchant && t.category_id) map.set(merchantKey(t.merchant), t.category_id)
    return map
  }, [history])

  const parsed = useMemo(() => (file && mapping ? buildRows(file.rows, mapping) : []), [file, mapping])

  const guesses = useMemo(() => {
    const map = new Map()
    for (const r of parsed)
      if (r.type) map.set(r.line, guessCategory(r.description, r.type, categories, categoryHistory))
    return map
  }, [parsed, categories, categoryHistory])

  // Fingerprint each readable line and check which ones are already saved
  useEffect(() => {
    if (!account) return
    const ok = parsed.filter((r) => !r.error)
    let cancelled = false
    void (async () => {
      const list = await importHashes(
        ok.map((r) => ({ date: r.date, amount: r.amount, type: r.type, description: r.description })),
        account.id,
      )
      const byLine = new Map(ok.map((r, i) => [r.line, list[i]]))
      const existing = new Set()
      for (let i = 0; i < list.length; i += 200) {
        const { data } = await supabase
          .from('transactions')
          .select('import_hash')
          .in('import_hash', list.slice(i, i + 200))
        for (const row of data ?? []) existing.add(row.import_hash)
      }
      if (cancelled) return
      setHashes(byLine)
      setAlreadyImported(new Set([...byLine].filter(([, h]) => existing.has(h)).map(([line]) => line)))
    })()
    return () => {
      cancelled = true
    }
  }, [parsed, account])

  function onFile(e) {
    const chosen = e.target.files?.[0]
    if (!chosen) return
    setFileError(null)
    setResult(null)
    setExcluded(new Set())
    setCategoryChoice(new Map())
    // Papa Parse reads the file in the browser; nothing is uploaded until you click Import
    Papa.parse(chosen, {
      skipEmptyLines: 'greedy',
      complete: ({ data }) => {
        const { headers, rows } = findTable(data)
        if (rows.length === 0) {
          setFile(null)
          return setFileError('No transactions found in this file. Check it’s the CSV export from your bank.')
        }
        setFile({ name: chosen.name, headers, rows })
        setMapping(
          guessMapping(headers, rows) ?? {
            date: 0,
            description: 1,
            amount: { kind: 'single', column: Math.min(2, headers.length - 1), negativeIs: 'expense' },
            dateFormat: 'MM/DD/YYYY',
          },
        )
      },
      error: (err) => setFileError(`Couldn’t read the file: ${err.message}`),
    })
    e.target.value = ''
  }

  const toImport = parsed.filter((r) => !r.error && !excluded.has(r.line) && !alreadyImported.has(r.line))
  const unreadable = parsed.filter((r) => r.error).length
  const dateSamples = useMemo(
    () => (file && mapping ? file.rows.slice(0, 50).map((r) => r[mapping.date] ?? '') : []),
    [file, mapping],
  )
  const ambiguousDates = isDateAmbiguous(dateSamples)

  async function onImport() {
    if (!account) return
    setBusy(true)
    setError(null)
    try {
      const rows = toImport.map((r) => ({
        type: r.type,
        amount: r.amount,
        currency: account.currency,
        occurred_on: r.date,
        account_id: account.id,
        transfer_account_id: null,
        transfer_amount: null,
        category_id: categoryChoice.get(r.line) ?? guesses.get(r.line) ?? null,
        merchant: r.description,
        note: null,
        import_hash: hashes.get(r.line) ?? null,
      }))
      const saved = await importTransactions(rows)

      // Jump to the month of the newest imported line, so you see them straight away
      const newest = rows
        .map((r) => r.occurred_on)
        .sort()
        .at(-1)
      if (newest) setMonth(newest.slice(0, 7))

      // Look for subscriptions across everything you have, skipping ones you already track
      const [all, tracked] = await Promise.all([fetchAllTransactions(), fetchSubscriptionNames()])
      const trackedKeys = new Set(tracked.map(merchantKey))
      const suggestions = findSubscriptions(all, todayISO()).filter((s) => !trackedKeys.has(merchantKey(s.name)))
      setResult({ saved, suggestions })
      setFile(null)
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  if (result) return <ImportDone saved={result.saved} suggestions={result.suggestions} />

  return (
    <div className="max-w-5xl space-y-6">
      <p className="max-w-prose text-muted">
        Download a CSV from your bank’s website (usually under Statements or Download transactions) and add it here. The
        file is read in your browser; only the transactions you import are saved.
      </p>

      {/* 1. File and account */}
      <Step number={1} title="Choose the account and the file">
        {accounts.length === 0 ? (
          <p className="text-sm">
            Add the card or account first, so imported transactions know where they belong.{' '}
            <Link to="/accounts" className="font-medium underline underline-offset-4">
              Go to Accounts & cards
            </Link>
          </p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            <SelectField
              label="Account this file is from"
              value={accountId}
              onChange={(e) => setAccountId(e.target.value)}
              hint={account ? `Amounts are saved in ${account.currency}.` : undefined}
            >
              <option value="">Choose an account</option>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({a.currency})
                </option>
              ))}
            </SelectField>
            <div>
              <span className="block text-sm font-medium">CSV file</span>
              <label
                className={clsx(
                  'mt-1.5 flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-dashed border-line bg-surface px-3 text-sm hover:bg-sunken',
                  !account && 'pointer-events-none opacity-50',
                )}
              >
                <FileUp size={16} className="text-muted" aria-hidden />
                <span className="truncate">{file ? file.name : 'Choose a .csv file'}</span>
                <input type="file" accept=".csv,text/csv" className="sr-only" disabled={!account} onChange={onFile} />
              </label>
            </div>
          </div>
        )}
        {fileError && (
          <div className="mt-4">
            <FormMessage tone="error">{fileError}</FormMessage>
          </div>
        )}
      </Step>

      {/* 2. Columns */}
      {file && mapping && (
        <Step number={2} title="Check the columns" description="We guessed these from the file’s headings.">
          <ColumnSettings headers={file.headers} mapping={mapping} onChange={setMapping} ambiguous={ambiguousDates} />
        </Step>
      )}

      {/* 3. Preview */}
      {file && mapping && account && (
        <Step
          number={3}
          title="Check the transactions"
          description="Untick anything you don’t want, and fix categories now or later."
        >
          <div className="overflow-x-auto rounded-xl border border-line">
            <table className="w-full min-w-[46rem] text-sm">
              <thead>
                <tr className="border-b border-line text-left text-xs text-muted">
                  <th scope="col" className="w-10 px-3 py-2.5">
                    <span className="sr-only">Include</span>
                  </th>
                  <th scope="col" className="px-3 py-2.5 font-medium">
                    Date
                  </th>
                  <th scope="col" className="px-3 py-2.5 font-medium">
                    Description
                  </th>
                  <th scope="col" className="px-3 py-2.5 font-medium">
                    Category
                  </th>
                  <th scope="col" className="px-3 py-2.5 text-right font-medium">
                    Amount
                  </th>
                </tr>
              </thead>
              <tbody>
                {parsed.map((r) => {
                  const duplicate = alreadyImported.has(r.line)
                  const off = !!r.error || duplicate || excluded.has(r.line)
                  return (
                    <tr key={r.line} className={clsx('border-b border-line last:border-0', off && 'text-faint')}>
                      <td className="px-3 py-2">
                        <input
                          type="checkbox"
                          aria-label={`Include line ${r.line}`}
                          checked={!off}
                          disabled={!!r.error || duplicate}
                          onChange={() => {
                            const next = new Set(excluded)
                            if (next.has(r.line)) next.delete(r.line)
                            else next.add(r.line)
                            setExcluded(next)
                          }}
                          className="size-4 accent-[var(--accent)]"
                        />
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 tabular">{r.date ? formatDay(r.date) : '—'}</td>
                      <td className="max-w-72 px-3 py-2">
                        <span className="block truncate">{r.description || '—'}</span>
                        {r.error && (
                          <span className="block text-xs text-negative">
                            Line {r.line}: {r.error}
                          </span>
                        )}
                        {duplicate && <span className="block text-xs">Already imported</span>}
                      </td>
                      <td className="px-3 py-2">
                        {r.type && !r.error && (
                          <select
                            aria-label={`Category for line ${r.line}`}
                            value={categoryChoice.get(r.line) ?? guesses.get(r.line) ?? ''}
                            disabled={off}
                            onChange={(e) => setCategoryChoice(new Map(categoryChoice).set(r.line, e.target.value))}
                            className="h-8 max-w-44 rounded-md border border-line bg-surface px-2 text-xs outline-none focus:border-ink"
                          >
                            <option value="">Uncategorised</option>
                            {categories
                              .filter((c) => c.kind === r.type)
                              .map((c) => (
                                <option key={c.id} value={c.id}>
                                  {c.name}
                                </option>
                              ))}
                          </select>
                        )}
                      </td>
                      <td
                        className={clsx(
                          'whitespace-nowrap px-3 py-2 text-right font-medium tabular',
                          r.type === 'income' && !off && 'text-positive',
                        )}
                      >
                        {r.amount != null
                          ? formatMoney(r.type === 'expense' ? -r.amount : r.amount, account.currency, {
                              signed: r.type === 'income',
                            })
                          : '—'}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-4">
            <Button onClick={onImport} busy={busy} disabled={toImport.length === 0}>
              {busy ? 'Importing…' : `Import ${toImport.length} transaction${toImport.length === 1 ? '' : 's'}`}
            </Button>
            <p className="text-sm text-muted">
              {[
                alreadyImported.size > 0 && `${alreadyImported.size} already imported`,
                unreadable > 0 && `${unreadable} can’t be read`,
                excluded.size > 0 && `${excluded.size} left out`,
              ]
                .filter(Boolean)
                .join(', ')}
            </p>
          </div>
          {error && (
            <div className="mt-4">
              <FormMessage tone="error">{error}</FormMessage>
            </div>
          )}
        </Step>
      )}
    </div>
  )
}

function Step({ number, title, description, children }) {
  return (
    <section className="rounded-2xl border border-line bg-surface p-6">
      <div className="mb-5 flex items-baseline gap-3">
        <span className="font-display text-sm font-semibold text-faint tabular">{number}</span>
        <div>
          <h2 className="font-display text-lg font-semibold tracking-tight">{title}</h2>
          {description && <p className="mt-0.5 text-sm text-muted">{description}</p>}
        </div>
      </div>
      {children}
    </section>
  )
}

function ColumnSettings({ headers, mapping, onChange, ambiguous }) {
  const columnOptions = headers.map((h, i) => (
    <option key={i} value={i}>
      {h}
    </option>
  ))
  const amount = mapping.amount

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-3">
        <SelectField
          label="Date"
          value={mapping.date}
          onChange={(e) => onChange({ ...mapping, date: Number(e.target.value) })}
        >
          {columnOptions}
        </SelectField>
        <SelectField
          label="Date style"
          value={mapping.dateFormat}
          onChange={(e) => onChange({ ...mapping, dateFormat: e.target.value })}
          hint={ambiguous ? 'Every date in this file works both ways. Check this is right.' : undefined}
        >
          {dateFormats.map((f) => (
            <option key={f.value} value={f.value}>
              {f.label}
            </option>
          ))}
        </SelectField>
        <SelectField
          label="Description"
          value={mapping.description}
          onChange={(e) => onChange({ ...mapping, description: Number(e.target.value) })}
        >
          {columnOptions}
        </SelectField>
      </div>

      <div>
        <span className="block text-sm font-medium">Amounts</span>
        <div className="mt-1.5 max-w-md">
          <Segmented
            label="Amounts"
            value={amount.kind}
            onChange={(kind) =>
              onChange({
                ...mapping,
                amount:
                  kind === 'single'
                    ? { kind, column: amount.kind === 'split' ? amount.debit : amount.column, negativeIs: 'expense' }
                    : {
                        kind,
                        debit: amount.kind === 'single' ? amount.column : amount.debit,
                        credit: Math.min(
                          headers.length - 1,
                          (amount.kind === 'single' ? amount.column : amount.debit) + 1,
                        ),
                      },
              })
            }
            options={[
              { value: 'single', label: 'One column' },
              { value: 'split', label: 'Separate in and out' },
            ]}
          />
        </div>
      </div>

      {amount.kind === 'single' ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField
            label="Amount column"
            value={amount.column}
            onChange={(e) => onChange({ ...mapping, amount: { ...amount, column: Number(e.target.value) } })}
          >
            {columnOptions}
          </SelectField>
          <SelectField
            label="Negative amounts are"
            value={amount.negativeIs}
            onChange={(e) => onChange({ ...mapping, amount: { ...amount, negativeIs: e.target.value } })}
            hint="Most banks show money out as negative. Some credit cards do the opposite."
          >
            <option value="expense">Money out (spending)</option>
            <option value="income">Money in (payments, refunds)</option>
          </SelectField>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField
            label="Money out column"
            value={amount.debit}
            onChange={(e) => onChange({ ...mapping, amount: { ...amount, debit: Number(e.target.value) } })}
          >
            {columnOptions}
          </SelectField>
          <SelectField
            label="Money in column"
            value={amount.credit}
            onChange={(e) => onChange({ ...mapping, amount: { ...amount, credit: Number(e.target.value) } })}
          >
            {columnOptions}
          </SelectField>
        </div>
      )}
    </div>
  )
}

/** After importing: how many were saved, and subscriptions we spotted */
function ImportDone({ saved, suggestions }) {
  return (
    <div className="max-w-3xl space-y-6">
      <section className="rounded-2xl border border-line bg-surface p-6">
        <h2 className="font-display text-xl font-semibold tracking-tight">
          Imported {saved} transaction{saved === 1 ? '' : 's'}
        </h2>
        <p className="mt-1 text-sm text-muted">
          They’re in Transactions now. Anything uncategorised can be fixed there.
        </p>
        <div className="mt-5 flex flex-wrap gap-2">
          <Link
            to="/transactions"
            className="inline-flex h-10 items-center rounded-lg bg-accent px-4 text-sm font-medium text-accent-ink"
          >
            See transactions
          </Link>
          <Link
            to="/transactions/import"
            reloadDocument
            className="inline-flex h-10 items-center rounded-lg border border-line px-4 text-sm font-medium hover:bg-sunken"
          >
            Import another file
          </Link>
        </div>
      </section>

      {suggestions.length > 0 && <SuggestionList suggestions={suggestions} />}
    </div>
  )
}
