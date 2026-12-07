/** A month written as "YYYY-MM", e.g. "2026-12". Every page shows data for the selected month. */

export function monthKeyOf(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

export function shiftMonth(month, by) {
  const [year, m] = month.split('-').map(Number)
  return monthKeyOf(new Date(year, m - 1 + by, 1))
}

export function formatMonth(month, style = 'long') {
  const [year, m] = month.split('-').map(Number)
  return new Date(year, m - 1, 1).toLocaleDateString('en-US', { month: style, year: 'numeric' })
}
