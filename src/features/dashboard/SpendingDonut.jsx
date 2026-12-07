import { useId, useState } from 'react'
import { clsx } from 'clsx'
import { Cell, Pie, PieChart, ResponsiveContainer } from 'recharts'
import { formatMoney } from '@/lib/money'

/**
 * Spending by category as a donut, with the total in the middle.
 * Slices of similar size are hard to tell apart by eye, so the list under it
 * gives every category's exact amount and share. With `onPick`, each slice and
 * each category in the list is clickable (the Transactions page uses it to filter).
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
  onPick, // optional: clicking a slice or a category in the list calls onPick(id), e.g. to filter by it
  picked = [], // the categories currently picked (an id or a list of ids), shown as selected
}) {
  const headingId = useId()
  const [active, setActive] = useState(null)
  const total = items.reduce((s, i) => s + i.amount, 0)
  const slices = items.map((i) => ({
    ...i,
    color: i.id === 'rest' ? 'var(--cat-rest)' : `var(--cat-${slotOf.get(i.id) ?? 1})`,
  }))
  const hovered = slices.find((s) => s.id === active)
  const pickAt = (e) => {
    const paths = [...e.currentTarget.querySelectorAll('.recharts-sector')]
    const slice = slices[paths.indexOf(document.elementFromPoint(e.clientX, e.clientY))]
    if (slice && pickable(slice)) onPick(pickValue(slice))
  }
  const isPickedId = (id) => (Array.isArray(picked) ? picked.includes(id) : picked === id)
  // "Everything else" stands for several categories (its `ids`): picked when all of them are
  const isPicked = (id) => {
    const rest = id === 'rest' ? slices.find((x) => x.id === 'rest') : null
    return rest ? (rest.ids?.length ?? 0) > 0 && rest.ids.every(isPickedId) : isPickedId(id)
  }
  const pickable = (s) => s.id !== 'rest' || (s.ids?.length ?? 0) > 0
  const pickValue = (s) => (s.id === 'rest' ? s.ids : s.id)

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
            className="relative mx-auto mt-4 aspect-square w-full max-w-52 [&_svg]:outline-none"
            // Hovering a slice makes the chart redraw it, and the browser then drops the
            // click, so the slice under the pointer is picked when the button comes up.
            onMouseUp={onPick ? (e) => e.button === 0 && pickAt(e) : undefined}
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
                    <Cell
                      key={s.id}
                      fill={s.color}
                      opacity={active ? (active === s.id ? 1 : 0.35) : picked.length && !isPicked(s.id) ? 0.35 : 1}
                      style={onPick && pickable(s) ? { cursor: 'pointer', outline: 'none' } : { outline: 'none' }}
                    />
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

          <ul className="mt-5 space-y-1 text-sm" aria-label="Categories">
            {slices.map((s) => {
              const row = (
                <>
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="size-2.5 shrink-0 rounded-sm" style={{ background: s.color }} aria-hidden />
                    <span className="truncate">{s.name}</span>
                  </span>
                  <span className="shrink-0 tabular">
                    {formatMoney(s.amount, currency)}
                    <span className="ml-2 inline-block w-9 text-right text-muted">{Math.round(s.share)}%</span>
                  </span>
                </>
              )
              const rowClass = clsx(
                'flex w-full items-center justify-between gap-3 rounded-md px-1.5 py-1 text-left',
                (active === s.id || isPicked(s.id)) && 'bg-sunken',
                isPicked(s.id) && 'font-medium',
              )
              return (
                <li key={s.id} onMouseEnter={() => setActive(s.id)} onMouseLeave={() => setActive(null)}>
                  {onPick && pickable(s) ? (
                    <button
                      type="button"
                      onClick={() => onPick(pickValue(s))}
                      aria-pressed={isPicked(s.id)}
                      title={isPicked(s.id) ? `Take ${s.name} out of the filter` : `Add ${s.name} to the filter`}
                      className={clsx(rowClass, 'hover:bg-sunken focus-visible:outline-2 focus-visible:outline-ink')}
                    >
                      {row}
                    </button>
                  ) : (
                    <div className={rowClass}>{row}</div>
                  )}
                </li>
              )
            })}
          </ul>
        </>
      )}
    </section>
  )
}
