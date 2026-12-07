/*
  Month and Year dropdowns, shared by the Dashboard and Transactions.

  The month is the one in the top bar (usePreferences), so every page shows the
  same month. "All months" means that whole year; the page keeps that in its
  address as ?period=year.
*/
const monthNames = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]

const selectClass = 'h-9 rounded-lg border border-line bg-surface px-2.5 text-sm outline-none focus:border-ink'

/**
 * `month` "2026-11", `wholeYear` true for All months.
 * `onChange(month, wholeYear)` is called with the new choice.
 */
export function PeriodPicker({ month, wholeYear, currentMonth, onChange }) {
  const year = month.slice(0, 4)
  // The last ten years, plus the one being viewed
  const thisYear = Number(currentMonth.slice(0, 4))
  const years = [...new Set([...Array.from({ length: 10 }, (_, i) => thisYear - i), Number(year)])].sort(
    (a, b) => b - a,
  )
  return (
    <>
      <select
        aria-label="Month"
        value={wholeYear ? 'all' : month.slice(5, 7)}
        onChange={(e) =>
          e.target.value === 'all' ? onChange(month, true) : onChange(`${year}-${e.target.value}`, false)
        }
        className={selectClass}
      >
        <option value="all">All months</option>
        {monthNames.map((name, i) => (
          <option key={name} value={String(i + 1).padStart(2, '0')}>
            {name}
          </option>
        ))}
      </select>
      <select
        aria-label="Year"
        value={year}
        onChange={(e) => onChange(`${e.target.value}-${month.slice(5, 7)}`, wholeYear)}
        className={selectClass}
      >
        {years.map((y) => (
          <option key={y} value={y}>
            {y}
          </option>
        ))}
      </select>
    </>
  )
}
