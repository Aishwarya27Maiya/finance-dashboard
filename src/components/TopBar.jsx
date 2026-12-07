import { clsx } from 'clsx'
import { ChevronLeft, ChevronRight, Menu, Moon, Plus, Search, Sun } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { formatMonth, shiftMonth } from '@/lib/month'
import { usePreferences } from '@/lib/preferences'
import { useTheme } from '@/lib/theme'

/** The bar across the top: page title, the month you are viewing, currency, theme and quick actions. */
export function TopBar({ title, onOpenMenu }) {
  const navigate = useNavigate()
  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-line bg-bg/90 px-4 backdrop-blur md:px-8">
      <button
        type="button"
        onClick={onOpenMenu}
        className="-ml-1 rounded-lg p-2 text-muted hover:bg-sunken hover:text-ink md:hidden"
        aria-label="Open menu"
      >
        <Menu size={20} />
      </button>

      <h1 className="min-w-0 truncate font-display text-xl font-semibold tracking-tight">{title}</h1>

      <div className="ml-auto flex shrink-0 items-center gap-2">
        <form
          role="search"
          onSubmit={(e) => {
            e.preventDefault()
            const q = new FormData(e.currentTarget).get('q')?.toString().trim()
            navigate(q ? `/transactions?q=${encodeURIComponent(q)}` : '/transactions')
          }}
          className="hidden h-9 w-56 items-center gap-2 rounded-lg border border-line bg-surface px-3 text-sm text-faint focus-within:border-ink xl:flex"
        >
          <Search size={16} aria-hidden />
          <label htmlFor="topbar-search" className="sr-only">
            Search transactions
          </label>
          <input
            id="topbar-search"
            name="q"
            type="search"
            placeholder="Search transactions"
            className="w-full bg-transparent text-ink outline-none placeholder:text-faint"
          />
        </form>
        <MonthPicker />
        <CurrencySwitch className="hidden sm:flex" />
        <ThemeButton />
        <button
          type="button"
          onClick={() => navigate('/transactions?new=1')}
          className="hidden h-9 items-center gap-1.5 rounded-lg bg-accent px-3.5 text-sm font-medium text-accent-ink lg:inline-flex"
        >
          <Plus size={16} aria-hidden />
          Add transaction
        </button>
      </div>
    </header>
  )
}

function MonthPicker() {
  const { month, setMonth, currentMonth } = usePreferences()
  const isCurrent = month === currentMonth
  const btn = 'grid size-8 place-items-center rounded-md text-muted hover:bg-sunken hover:text-ink'

  return (
    <div className="flex h-9 items-center gap-0.5 rounded-lg border border-line bg-surface px-0.5">
      <button type="button" className={btn} onClick={() => setMonth(shiftMonth(month, -1))} aria-label="Previous month">
        <ChevronLeft size={16} />
      </button>
      <button
        type="button"
        onClick={() => setMonth(currentMonth)}
        disabled={isCurrent}
        title={isCurrent ? undefined : 'Back to this month'}
        aria-live="polite"
        className="rounded-md px-1 text-center text-sm font-medium tabular enabled:hover:bg-sunken disabled:cursor-default sm:min-w-[8.5rem]"
      >
        <span className="sm:hidden">{formatMonth(month, 'short')}</span>
        <span className="hidden sm:inline">{formatMonth(month)}</span>
      </button>
      <button type="button" className={btn} onClick={() => setMonth(shiftMonth(month, 1))} aria-label="Next month">
        <ChevronRight size={16} />
      </button>
    </div>
  )
}

const currencies = [
  { value: 'USD', label: '$ USD' },
  { value: 'INR', label: '₹ INR' },
]

function CurrencySwitch({ className }) {
  const { currency, setCurrency } = usePreferences()
  return (
    <div
      role="radiogroup"
      aria-label="Show amounts in"
      className={clsx('h-9 items-center rounded-lg border border-line bg-surface p-0.5', className)}
    >
      {currencies.map((c) => (
        <button
          key={c.value}
          type="button"
          role="radio"
          aria-checked={currency === c.value}
          onClick={() => setCurrency(c.value)}
          className={clsx(
            'h-full rounded-md px-2.5 text-xs font-semibold',
            currency === c.value ? 'bg-accent text-accent-ink' : 'text-muted hover:text-ink',
          )}
        >
          {c.label}
        </button>
      ))}
    </div>
  )
}

function ThemeButton() {
  const { theme, toggleTheme } = useTheme()
  const label = theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'
  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={label}
      title={label}
      className="grid size-9 place-items-center rounded-lg border border-line bg-surface text-muted hover:text-ink"
    >
      {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
    </button>
  )
}
