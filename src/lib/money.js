const formatters = new Map()

function formatter(currency, compact) {
  const key = `${currency}-${compact}`
  let f = formatters.get(key)
  if (!f) {
    // en-IN groups rupees the Indian way: ₹1,23,456
    f = new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-US', {
      style: 'currency',
      currency,
      ...(compact ? { notation: 'compact', maximumFractionDigits: 1 } : {}),
    })
    formatters.set(key, f)
  }
  return f
}

/** 1234.5 → "$1,234.50" or "₹1,234.50" */
export function formatMoney(amount, currency, opts = {}) {
  const text = formatter(currency, opts.compact ?? false).format(Math.abs(amount))
  if (amount < 0) return `−${text}`
  if (opts.signed && amount > 0) return `+${text}`
  return text
}

/** Rounds to cents, avoiding floating-point leftovers like 0.30000000000000004 */
export const roundCents = (n) => Math.round(n * 100) / 100

/**
 * Converts between USD and INR.
 * usdToInr is the rate for the transaction's date (see features/rates).
 */
export function convert(amount, from, to, usdToInr) {
  if (from === to) return amount
  if (!usdToInr) return null
  return from === 'USD' ? amount * usdToInr : amount / usdToInr
}

export const currencySymbol = (c) => (c === 'INR' ? '₹' : '$')

/**
 * Reads an amount typed into a form: "1,250.5", "$40" or "₹ 2000".
 * Returns null when it isn't a number, or is zero or less (unless allowZero).
 */
export function parseAmount(text, { allowZero = false } = {}) {
  if (text == null || String(text).trim() === '') return null
  const n = Number(String(text).replace(/[,\s$₹]/g, ''))
  if (!Number.isFinite(n) || n < 0 || (n === 0 && !allowZero)) return null
  return Math.round(n * 100) / 100
}
