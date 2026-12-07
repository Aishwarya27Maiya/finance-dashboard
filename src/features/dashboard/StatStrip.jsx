import { clsx } from 'clsx'
import { percentChange } from '@/features/dashboard/calc'
import { formatMoney } from '@/lib/money'
import { useCountUp } from '@/lib/useCountUp'

/**
 * A row of headline numbers. With `countUp`, each number glides up to its value
 * when the page opens (used on Analytics).
 */
export function StatStrip({ stats, currency, comparedWith, countUp = false }) {
  return (
    <dl className="grid gap-px overflow-hidden rounded-2xl border border-line bg-line sm:grid-cols-2 xl:grid-cols-4">
      {stats.map((s) => (
        <div key={s.label} className="bg-surface p-5">
          <dt className="text-sm text-muted">{s.label}</dt>
          <dd className="mt-1 font-display text-2xl font-semibold tracking-tight tabular">
            {countUp ? <CountingValue stat={s} currency={currency} /> : formatStat(s, s.value, currency)}
          </dd>
          <dd className="mt-1 text-xs text-muted">{s.note ?? <Change stat={s} comparedWith={comparedWith} />}</dd>
        </div>
      ))}
    </dl>
  )
}

function Change({ stat, comparedWith }) {
  if (stat.value == null || stat.before == null) return <>Nothing to compare with yet</>

  // Percentages are compared in points (40% → 45% is "5 pts"), money in percent
  const diff = stat.kind === 'percent' ? stat.value - stat.before : percentChange(stat.value, stat.before)
  if (diff == null) return <>Nothing in {comparedWith} to compare with</>

  const rounded = Math.round(diff)
  if (rounded === 0) return <>About the same as {comparedWith}</>
  const good = rounded > 0 === (stat.upIsGood ?? true)
  const unit = stat.kind === 'percent' ? ' pts' : '%'

  return (
    <>
      <span className={clsx('font-medium', good ? 'text-positive' : 'text-negative')}>
        {rounded > 0 ? '▲' : '▼'} {Math.abs(rounded)}
        {unit}
      </span>{' '}
      vs {comparedWith}
    </>
  )
}

function formatStat(stat, value, currency) {
  if (value == null) return '—'
  if (stat.kind === 'money') return formatMoney(value, currency)
  if (stat.kind === 'count') return Math.round(value)
  return `${Math.round(value)}%`
}

function CountingValue({ stat, currency }) {
  const shown = useCountUp(stat.value)
  return formatStat(stat, stat.value == null ? null : shown, currency)
}
