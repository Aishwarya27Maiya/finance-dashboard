import { clsx } from 'clsx'
import { formatMoney } from '@/lib/money'

export const cardSwatches = [
  '#26262b',
  '#3b4252',
  '#1f4e5f',
  '#2f5d3a',
  '#2c3e8f',
  '#5b3b8c',
  '#8a2f52',
  '#9a5b1e',
  '#b8b8bd',
  '#e8e4dc',
]

export const defaultCardColor = cardSwatches[0]

/** Light card colours get dark text, dark ones get light text */
export function textOn(hex) {
  const m = hex.replace('#', '').match(/^([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i)
  if (!m) return 'light'
  const [r, g, b] = m.slice(1).map((h) => parseInt(h, 16) / 255)
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b
  return lum > 0.6 ? 'dark' : 'light'
}

/**
 * A picture of a card. Only a nickname and the last 4 digits are shown,
 * because that is all the app ever stores.
 */
export function CardVisual({ account, spent, displayCurrency, selected = false, onSelect }) {
  const color = account.color || defaultCardColor
  const dark = textOn(color) === 'dark'

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      aria-label={`${account.name}, ${spent == null ? '' : `${formatMoney(spent, displayCurrency)} spent this month`}`}
      className={clsx(
        'relative flex aspect-[1.586] w-full flex-col justify-between overflow-hidden rounded-2xl p-5 text-left',
        'transition-transform duration-150 hover:-translate-y-0.5 motion-reduce:transition-none',
        selected ? 'ring-2 ring-ink ring-offset-2 ring-offset-bg' : '',
        dark ? 'text-[#1c1c1f]' : 'text-white',
      )}
      style={{ background: color }}
    >
      {/* Soft light across the card so flat colours look like plastic, not a rectangle */}
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(120% 80% at 100% 0%, rgba(255,255,255,0.18), transparent 55%), radial-gradient(90% 70% at 0% 100%, rgba(0,0,0,0.18), transparent 60%)',
        }}
      />
      <span className="relative flex items-start justify-between gap-3">
        <span className="min-w-0">
          <span className="block truncate font-display text-lg font-semibold leading-tight">{account.name}</span>
          {account.institution && (
            <span className={clsx('block truncate text-xs', dark ? 'text-black/60' : 'text-white/70')}>
              {account.institution}
            </span>
          )}
        </span>
        <span className={clsx('shrink-0 text-xs font-medium', dark ? 'text-black/60' : 'text-white/70')}>
          {account.kind === 'credit_card' ? 'Credit' : 'Debit'}
        </span>
      </span>

      {/* Chip */}
      <span
        aria-hidden
        className={clsx('relative h-7 w-9 rounded-md', dark ? 'bg-black/15' : 'bg-white/25')}
        style={{ boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.15)' }}
      />

      <span className="relative flex items-end justify-between gap-3">
        <span className="font-display text-sm tracking-[0.18em] tabular">
          {account.last4 ? `•••• ${account.last4}` : '•••• ••••'}
        </span>
        <span className="text-right">
          <span className={clsx('block text-[11px]', dark ? 'text-black/60' : 'text-white/70')}>This month</span>
          <span className="block font-display text-lg font-semibold tabular leading-tight">
            {spent == null ? '…' : formatMoney(spent, displayCurrency)}
          </span>
        </span>
      </span>
    </button>
  )
}
