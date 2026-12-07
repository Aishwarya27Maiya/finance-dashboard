/*
  Turning a bank's CSV export into transactions.

  Every bank formats its CSV differently, so the steps are:
  1. findTable()       find the header row (some files start with a few lines of account info)
  2. guessMapping()    guess which column is the date, description and amount
  3. detectDateFormat() work out whether 03/04/2026 means March 4 or 3 April
  4. buildRows()       turn each line into { date, description, amount, type, bankCategory }

  The person importing can correct any guess before saving.
  This file has no React or Supabase in it, so it can be tested on its own
  (see tests/import.test.js, run with npm test).
*/

export const dateFormats = [
  { value: 'MM/DD/YYYY', label: 'Month first (12/31/2026), usual in the US' },
  { value: 'DD/MM/YYYY', label: 'Day first (31/12/2026), usual in India' },
  { value: 'YYYY-MM-DD', label: 'Year first (2026-12-31)' },
  { value: 'DD MMM YYYY', label: 'Month as a word (31 Dec 2026)' },
]

/* ----------------------------------------------------------------------------
   1. Find the header row
---------------------------------------------------------------------------- */

const looksNumeric = (s) => /^[\s$₹€£(+-]*[\d,]+(\.\d+)?\)?\s*(cr|dr)?$/i.test(s.trim())

/** Picks the first row with at least 3 filled cells that are mostly words, not numbers. */
export function findTable(cells) {
  const clean = cells.map((r) => r.map((c) => (c ?? '').trim()))
  let headerIndex = 0
  for (let i = 0; i < Math.min(clean.length, 25); i++) {
    const filled = clean[i].filter(Boolean)
    if (filled.length >= 3 && filled.filter((c) => !looksNumeric(c)).length >= filled.length * 0.7) {
      headerIndex = i
      break
    }
  }
  const headers = clean[headerIndex].map((h, i) => h || `Column ${i + 1}`)
  const rows = clean.slice(headerIndex + 1).filter((r) => r.some(Boolean) && r.length >= 2)
  return { headers, rows }
}

/* ----------------------------------------------------------------------------
   2. Guess the columns from their names
---------------------------------------------------------------------------- */

function findColumn(headers, patterns, skip = []) {
  for (const p of patterns) {
    const i = headers.findIndex((h, idx) => !skip.includes(idx) && p.test(h.toLowerCase()))
    if (i !== -1) return i
  }
  return -1
}

/** "Credit or Debit", "Debit/Credit", "Dr/Cr": one column holding both money in and out */
const bothWays = /credit.*debit|debit.*credit|\bdr\b.*\bcr\b|\bcr\b.*\bdr\b|money in.*out|\bin\s*\/\s*out\b/

/** Share of the filled cells in column `i` that pass `test` */
function share(rows, i, test) {
  const filled = rows
    .slice(0, 50)
    .map((r) => (r[i] ?? '').trim())
    .filter(Boolean)
  return filled.length ? filled.filter(test).length / filled.length : 0
}

const looksLikeDate = (s) => detectDateFormat([s]) !== null

/**
 * Guesses the date, description and amount columns: by their names first,
 * then by what's in them, so a file with unusual headings still works.
 * Returns null only when no column holds dates or no column holds amounts.
 */
export function guessMapping(headers, rows) {
  const names = headers.map((h) => h.toLowerCase())
  const columns = names.map((_, i) => i)

  let date = findColumn(headers, [/^(transaction |txn |trans\.? )?date$/, /posted|posting date|value date/, /date/])
  if (date === -1) date = columns.find((i) => share(rows, i, looksLikeDate) >= 0.8) ?? -1
  if (date === -1) return null

  // One column with both directions, e.g. "Credit or Debit" holding -54.20 and 2,500.00
  const combined = columns.find((i) => i !== date && bothWays.test(names[i]) && share(rows, i, looksNumeric) >= 0.8)
  const taken = [date, combined ?? -1]

  let description = findColumn(
    headers,
    [/description|narration|details|particulars/, /merchant|payee|name/, /memo|reference|remarks/],
    taken,
  )
  // A "Details" column holding only DEBIT / CREDIT isn't a description
  if (description !== -1 && isTypeLabel(rows, description)) description = -1
  // Never fall back to the card's Category column as the description
  const categoryNamed = columns.filter((i) => /category/.test(names[i]))
  if (description === -1) description = longestTextColumn(rows, columns, [...taken, ...categoryNamed])

  let amountMode
  if (combined != null) amountMode = { kind: 'single', column: combined, negativeIs: 'expense' }
  else {
    const skip = [date, description]
    const debit = findColumn(headers, [/debit|withdrawal|money out|paid out|^dr\b/], skip)
    const credit = findColumn(headers, [/credit|deposit|money in|paid in|^cr\b/], [...skip, debit])
    let amount = findColumn(headers, [/^amount$/, /amount/, /^value$/], [...skip, debit, credit])
    if (debit !== -1 && credit !== -1) amountMode = { kind: 'split', debit, credit }
    else {
      // No "Amount" heading: the first column that is all numbers
      if (amount === -1)
        amount =
          [debit, credit, ...columns].find(
            (i) => i !== -1 && !skip.includes(i) && share(rows, i, looksNumeric) >= 0.8,
          ) ?? -1
      if (amount === -1) return null
      amountMode = { kind: 'single', column: amount, negativeIs: 'expense' }
    }
  }

  const samples = rows.slice(0, 50).map((r) => r[date] ?? '')
  const finalDescription = description === -1 ? (columns.find((i) => !taken.includes(i)) ?? 0) : description
  // The card's own category ("Food & Drink", "Gas"…), when the file has one
  const used = [date, finalDescription, ...Object.values(amountMode).filter((v) => typeof v === 'number')]
  const category = findColumn(headers, [/^(transaction )?category$/, /category/], used)
  return {
    date,
    description: finalDescription,
    amount: amountMode,
    dateFormat: detectDateFormat(samples) ?? 'MM/DD/YYYY',
    category: category === -1 ? null : category,
  }
}

/** A column of a few one-word labels like DEBIT / CREDIT / CHECK */
function isTypeLabel(rows, i) {
  const filled = rows
    .slice(0, 50)
    .map((r) => (r[i] ?? '').trim())
    .filter(Boolean)
  return filled.length > 0 && new Set(filled).size <= 4 && filled.every((v) => /^[a-z]+$/i.test(v))
}

function averageLength(rows, i) {
  const filled = rows
    .slice(0, 50)
    .map((r) => (r[i] ?? '').trim())
    .filter(Boolean)
  return filled.length ? filled.reduce((s, c) => s + c.length, 0) / filled.length : 0
}

/** The column with the longest text that isn't dates or numbers: almost always the description */
function longestTextColumn(rows, columns, skip) {
  let best = -1
  let bestLength = 0
  for (const i of columns) {
    if (skip.includes(i) || share(rows, i, (s) => looksNumeric(s) || looksLikeDate(s)) > 0.5) continue
    const length = averageLength(rows, i)
    if (length > bestLength) [best, bestLength] = [i, length]
  }
  return best
}

/**
 * A warning when one amount column has no minus signs and no CR/DR marks:
 * then everything would read as one direction, all money in or all money out.
 */
export function amountWarning(rows, mapping) {
  if (mapping.amount.kind !== 'single') return null
  const values = rows
    .slice(0, 200)
    .map((r) => (r[mapping.amount.column] ?? '').trim())
    .filter(Boolean)
  if (values.length < 3 || values.some((v) => /^[\s$₹€£]*[-(]|\b(cr|dr)$/i.test(v))) return null
  return 'No amount in this column is negative, so every line would count as the same direction. If your bank marks money in and out another way, check the preview below.'
}

/**
 * A warning when the chosen description column holds dates or amounts, because
 * then nothing can be categorised. Null when the column looks fine.
 */
export function descriptionWarning(rows, column) {
  if (share(rows, column, looksLikeDate) > 0.5)
    return 'This column holds dates, so categories can’t be guessed from it.'
  if (share(rows, column, looksNumeric) > 0.5)
    return 'This column holds amounts, so categories can’t be guessed from it.'
  return null
}

/* ----------------------------------------------------------------------------
   3. Dates
---------------------------------------------------------------------------- */

const monthNames = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']

function fullYear(y) {
  return y < 100 ? 2000 + y : y
}

function valid(y, m, d) {
  if (!(m >= 1 && m <= 12 && d >= 1 && d <= 31 && y >= 1990 && y <= 2100)) return null
  const date = new Date(y, m - 1, d)
  if (date.getMonth() !== m - 1) return null // e.g. 31 February
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

/** Reads a date in the given format and returns "YYYY-MM-DD", or null if it doesn't fit. */
export function parseDate(text, format) {
  const full = text.trim()
  // "2026-12-03 14:05" or "2026-12-03T14:05" → just the date part
  const s = format === 'DD MMM YYYY' ? full : full.split(/[ T]/)[0]
  if (format === 'DD MMM YYYY') {
    const m = s.match(/^(\d{1,2})[\s\-/]([a-z]{3})[a-z]*[\s\-/,]+(\d{2,4})/i)
    if (!m) return null
    const month = monthNames.indexOf(m[2].toLowerCase()) + 1
    return month ? valid(fullYear(Number(m[3])), month, Number(m[1])) : null
  }
  const parts = s.split(/[/\-.]/).map(Number)
  if (parts.length !== 3 || parts.some((n) => !Number.isInteger(n))) return null
  const [a, b, c] = parts
  if (format === 'YYYY-MM-DD') return valid(a, b, c)
  if (format === 'MM/DD/YYYY') return valid(fullYear(c), a, b)
  return valid(fullYear(c), b, a) // DD/MM/YYYY
}

/** The format that reads every sample. If two fit (e.g. all days ≤ 12), month-first wins. */
export function detectDateFormat(samples) {
  const filled = samples.filter((s) => s.trim())
  if (!filled.length) return null
  const order = ['YYYY-MM-DD', 'MM/DD/YYYY', 'DD/MM/YYYY', 'DD MMM YYYY']
  return order.find((f) => filled.every((s) => parseDate(s, f) !== null)) ?? null
}

/** True when both month-first and day-first read every sample, so the person should check. */
export function isDateAmbiguous(samples) {
  const filled = samples.filter((s) => s.trim())
  return (
    filled.length > 0 &&
    filled.every((s) => parseDate(s, 'MM/DD/YYYY') !== null) &&
    filled.every((s) => parseDate(s, 'DD/MM/YYYY') !== null)
  )
}

/* ----------------------------------------------------------------------------
   4. Amounts and rows
---------------------------------------------------------------------------- */

/** "$1,234.50" → 1234.5, "(45.00)" → −45, "120.00 DR" → −120, "" → null */
export function parseAmount(text) {
  if (!text) return null
  let s = text.trim()
  if (!s) return null
  let sign = 1
  if (/\bdr$/i.test(s)) {
    sign = -1
    s = s.replace(/\s*dr$/i, '')
  } else if (/\bcr$/i.test(s)) {
    s = s.replace(/\s*cr$/i, '')
  }
  if (/^\(.*\)$/.test(s)) {
    sign = -sign
    s = s.slice(1, -1)
  }
  s = s.replace(/[$₹€£,\s]|rs\.?|inr|usd/gi, '')
  if (s.startsWith('-')) {
    sign = -sign
    s = s.slice(1)
  } else if (s.startsWith('+')) s = s.slice(1)
  if (!/^\d*\.?\d+$/.test(s)) return null
  return (sign * Math.round(Number(s) * 100)) / 100
}

export function buildRows(rows, mapping, firstLine = 2) {
  return rows.map((r, i) => {
    const line = firstLine + i
    const description = (r[mapping.description] ?? '').replace(/\s+/g, ' ').trim()
    const dateText = r[mapping.date] ?? ''
    const date = parseDate(dateText, mapping.dateFormat)

    let amount = null
    let type = null
    if (mapping.amount.kind === 'split') {
      const debit = parseAmount(r[mapping.amount.debit])
      const credit = parseAmount(r[mapping.amount.credit])
      if (debit) {
        amount = Math.abs(debit)
        type = 'expense'
      } else if (credit) {
        amount = Math.abs(credit)
        type = 'income'
      }
    } else {
      const value = parseAmount(r[mapping.amount.column])
      if (value) {
        amount = Math.abs(value)
        const negative = value < 0
        type = negative === (mapping.amount.negativeIs === 'expense') ? 'expense' : 'income'
      }
    }

    let error = null
    if (!date) error = dateText ? `Can’t read the date “${dateText}”` : 'No date'
    else if (amount == null) error = 'No amount'

    const bankCategory = mapping.category == null ? null : (r[mapping.category] ?? '').trim() || null
    return { line, date, description, amount, type, bankCategory, error }
  })
}

/* ----------------------------------------------------------------------------
   Duplicate protection
---------------------------------------------------------------------------- */

/** Lower-case words only: "AMZN Mktp US*2K4 Seattle" → "amzn mktp us seattle" */
export function merchantKey(description) {
  return description
    .toLowerCase()
    .replace(/[^a-z\s]/g, ' ')
    .replace(/\b(pos|debit|credit|card|purchase|payment|upi|ach|txn|ref|online|www|com)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * A fingerprint for each imported line. The database refuses a second row with
 * the same fingerprint, so re-importing a file (or an overlapping one) adds
 * only the new lines. Two genuinely identical lines in one file get different
 * fingerprints thanks to the "occurrence" counter.
 */
export async function importHashes(rows, accountId) {
  const seen = new Map()
  const out = []
  for (const r of rows) {
    const base = `${accountId}|${r.date}|${r.amount.toFixed(2)}|${r.type}|${r.description.toLowerCase()}`
    const n = (seen.get(base) ?? 0) + 1
    seen.set(base, n)
    const bytes = new TextEncoder().encode(`${base}|${n}`)
    const digest = await crypto.subtle.digest('SHA-256', bytes)
    out.push(Array.from(new Uint8Array(digest).slice(0, 16), (b) => b.toString(16).padStart(2, '0')).join(''))
  }
  return out
}
