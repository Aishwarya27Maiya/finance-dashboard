import { useId, useState } from 'react'
import { clsx } from 'clsx'
import { Cell, Pie, PieChart, ResponsiveContainer } from 'recharts'
import { formatMoney } from '@/lib/money'

/**
 * Spending by category as a donut, with the total in the middle.
 * Slices of similar size are hard to tell apart by eye, so the list under it
 * gives every category's exact amount and share.
 */
export function SpendingDonut({
  items,
  slotOf,
  currency,
  period,
  title = 'Where it went',
  description,
  centerLabel = 'Spent',
  emptyText = 'No spending recorded for this month yet.',
}) {
  const headingId = useId()
  const [active, setActive] = useState(null)
  const total = items.reduce((s, i) => s + i.amount, 0)
  const slices = items.map((i) => ({
    ...i,
    color: i.id === 'rest' ? 'var(--cat-rest)' : `var(--cat-${slotOf.get(i.id) ?? 1})`,
  }))
  const hovered = slices.find((s) => s.id === active)

  return (
    <section aria-labelledby={headingId} className="rounded-2xl border border-line bg-surface p-6">
      <h2 id={headingId} className="font-display text-lg font-semibold tracking-tight">
        {title}
      </h2>
      <p className="text-sm text-muted">{description ?? `Spending by category, ${period}`}</p>

      {slices.length === 0 ? (
        <p className="mt-6 text-sm text-muted">{emptyText}</p>
      ) : (
        <>
          <div
            className="relative mx-auto mt-4 aspect-square w-full max-w-52"
            role="img"
            aria-label={`Donut chart: ${title}. ${slices.map((s) => `${s.name} ${Math.round(s.share)}%`).join(', ')}.`}
          >
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={slices}
                  dataKey="amount"
                  nameKey="name"
                  innerRadius="66%"
                  outerRadius="100%"
                  startAngle={90}
                  endAngle={-270}
                  stroke="var(--surface)"
                  strokeWidth={2}
                  cornerRadius={4}
                  isAnimationActive={false}
                  onMouseEnter={(_, index) => setActive(slices[index].id)}
                  onMouseLeave={() => setActive(null)}
                >
                  {slices.map((s) => (
                    <Cell key={s.id} fill={s.color} opacity={active && active !== s.id ? 0.35 : 1} />
                  ))}
                </Pie>
              </PieChart>
            </ResponsiveContainer>
            {/* The hole shows the total, or the slice you're pointing at */}
            <div
              className="pointer-events-none absolute inset-0 grid place-content-center px-8 text-center"
              aria-live="polite"
            >
              <p className="truncate text-xs text-muted">{hovered ? hovered.name : centerLabel}</p>
              <p className="font-display text-xl font-semibold tracking-tight tabular">
                {formatMoney(hovered ? hovered.amount : total, currency, {
                  compact: (hovered?.amount ?? total) >= 100_000,
                })}
              </p>
              {hovered && <p className="text-xs text-muted tabular">{Math.round(hovered.share)}% of total</p>}
            </div>
          </div>

          <ul className="mt-5 space-y-2 text-sm" aria-label="Categories">
            {slices.map((s) => (
              <li
                key={s.id}
                onMouseEnter={() => setActive(s.id)}
                onMouseLeave={() => setActive(null)}
                className={clsx(
                  'flex items-center justify-between gap-3 rounded-md px-1.5 py-0.5',
                  active === s.id && 'bg-sunken',
                )}
              >
                <span className="flex min-w-0 items-center gap-2">
                  <span className="size-2.5 shrink-0 rounded-sm" style={{ background: s.color }} aria-hidden />
                  <span className="truncate">{s.name}</span>
                </span>
                <span className="shrink-0 tabular">
                  {formatMoney(s.amount, currency)}
                  <span className="ml-2 inline-block w-9 text-right text-muted">{Math.round(s.share)}%</span>
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}
