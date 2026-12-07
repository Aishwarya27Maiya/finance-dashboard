import { useState } from 'react'
import { ResponsiveContainer, Tooltip, Treemap } from 'recharts'
import { formatMoney } from '@/lib/money'
import { reducedMotion, useCountUp } from '@/lib/useCountUp'

/** "Other" is a catch-all, so it gets neutral grey instead of a colour that could look like a warning */
function colorsFor(group, slot) {
  if (group === 'Other') return { color: 'var(--cat-rest)', ink: 'var(--ink)' }
  // White text on the colours, dark on yellow (slot 4) where white is hard to read
  return { color: `var(--cat-${slot})`, ink: slot === 4 ? '#0b0b0b' : '#ffffff' }
}

const percent = (n) => (n > 0 && n < 1 ? '<1%' : `${Math.round(n)}%`)

/**
 * Every bill and subscription you pay as a box, sized by what it costs per month
 * and coloured by its group. Big boxes are where most of your money goes.
 * The list under it gives each group's exact total.
 *
 * On load the boxes grow in one after another, biggest first, and the monthly
 * total counts up. Hovering a box lifts it and dims the rest, like the
 * "Last 12 months" bars. No motion for anyone who asks for reduced motion.
 */
export function SubscriptionTreemap({ items, slotOf, currency }) {
  const [hovered, setHovered] = useState(null)
  const total = items.reduce((s, i) => s + i.amount, 0)
  const shownTotal = useCountUp(total)
  // Biggest first, so the order the boxes appear in matches how much they cost
  const order = new Map(
    items
      .filter((i) => i.amount > 0)
      .sort((a, b) => b.amount - a.amount)
      .map((i, n) => [i.id ?? i.name, n]),
  )
  const groups = new Map()
  for (const i of items) {
    if (i.amount <= 0) continue
    const leaf = {
      ...i,
      size: i.amount,
      ...colorsFor(i.group, slotOf.get(i.group) ?? 1),
      share: (i.amount / total) * 100,
    }
    groups.set(i.group, [...(groups.get(i.group) ?? []), leaf])
  }
  const data = [...groups.entries()]
    .map(([name, children]) => ({ name, children, total: children.reduce((s, c) => s + c.size, 0) }))
    .sort((a, b) => b.total - a.total)

  return (
    <section aria-labelledby="treemap-heading" className="rounded-2xl border border-line bg-surface p-6">
      <div className="flex items-baseline justify-between gap-4">
        <div>
          <h2 id="treemap-heading" className="font-display text-lg font-semibold tracking-tight">
            Where it goes
          </h2>
          <p className="text-sm text-muted">What you pay each month, by item and group</p>
        </div>
        {total > 0 && (
          <p className="text-right font-display text-xl font-semibold tracking-tight tabular">
            {formatMoney(shownTotal, currency)}
            <span className="block font-sans text-xs font-normal text-muted">per month</span>
          </p>
        )}
      </div>

      {data.length === 0 ? (
        <p className="mt-6 text-sm text-muted">Add a bill or subscription you pay to see this.</p>
      ) : (
        <>
          <div
            className="mt-4 h-64"
            onPointerLeave={() => setHovered(null)}
            role="img"
            aria-label={`Treemap of monthly cost. ${items
              .filter((i) => i.amount > 0)
              .sort((a, b) => b.amount - a.amount)
              .map((i) => `${i.name} ${formatMoney(i.amount, currency)}`)
              .join(', ')}.`}
          >
            <ResponsiveContainer width="100%" height="100%">
              <Treemap
                data={data}
                dataKey="size"
                nameKey="name"
                isAnimationActive={false}
                content={(node) => (
                  <Box
                    node={node}
                    currency={currency}
                    order={order.get(node.id ?? node.name) ?? 0}
                    hovered={hovered}
                    onHover={setHovered}
                  />
                )}
              >
                <Tooltip content={(props) => <BoxTooltip {...props} currency={currency} />} />
              </Treemap>
            </ResponsiveContainer>
          </div>

          <ul className="mt-4 grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2" aria-label="Groups">
            {data.map((g, i) => (
              <li
                key={g.name}
                className="treemap-row flex items-center justify-between gap-3"
                style={{ animationDelay: `${300 + i * 50}ms` }}
              >
                <span className="flex min-w-0 items-center gap-2">
                  <span
                    className="size-2.5 shrink-0 rounded-sm"
                    style={{ background: g.children[0].color }}
                    aria-hidden
                  />
                  <span className="truncate">{g.name}</span>
                </span>
                <span className="shrink-0 tabular">
                  {formatMoney(g.total, currency)}
                  <span className="ml-2 inline-block w-9 text-right text-muted">
                    {percent((g.total / total) * 100)}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}

/** One box. Only items (depth 2) are drawn; groups are just their coloured boxes together. */
function Box({ node, currency, order, hovered, onHover }) {
  const { x, y, width, height, depth } = node
  if (depth !== 2) return <g />
  const leaf = node
  const key = leaf.id ?? leaf.name
  const showName = width > 56 && height > 26
  const showAmount = width > 56 && height > 44
  const lifted = hovered === key
  const dimmed = hovered != null && !lifted
  return (
    // The outer group grows in on load; the inner one handles hover
    <g className="treemap-box" style={{ animationDelay: `${order * 45}ms` }}>
      <g
        onMouseEnter={() => onHover(key)}
        onMouseLeave={() => onHover(null)}
        style={{
          opacity: dimmed ? 0.35 : 1,
          transform: lifted ? 'translateY(-3px)' : 'none',
          transition: reducedMotion() ? 'none' : 'transform 120ms ease-out, opacity 120ms ease-out',
        }}
      >
        <rect
          x={x}
          y={y}
          width={width}
          height={height}
          rx={4}
          style={{ fill: leaf.color, stroke: 'var(--surface)', strokeWidth: 2 }}
        />
        {showName && (
          <text x={x + 8} y={y + 18} style={{ fill: leaf.ink }} fontSize={12} fontWeight={500}>
            {fit(leaf.name, width - 16)}
          </text>
        )}
        {showAmount && (
          <text x={x + 8} y={y + 34} style={{ fill: leaf.ink }} fillOpacity={0.85} fontSize={11}>
            {formatMoney(leaf.size, currency)}
          </text>
        )}
      </g>
    </g>
  )
}

/** Shortens a label to fit a box, about 6.5px per character at 12px */
function fit(text, px) {
  const max = Math.floor(px / 6.5)
  return text.length <= max ? text : `${text.slice(0, Math.max(max - 1, 1))}…`
}

function BoxTooltip({ active, payload, currency }) {
  if (!active || !payload?.length) return null
  const leaf = payload[0].payload
  if (!leaf?.group) return null
  return (
    <div className="rounded-lg bg-[var(--tooltip-bg)] px-2.5 py-1.5 text-xs text-[var(--tooltip-ink)] shadow-lg">
      <p className="flex items-center gap-2 font-medium">
        <span className="size-2 rounded-sm" style={{ background: leaf.color }} aria-hidden />
        {leaf.name} · {formatMoney(leaf.size, currency)} a month
      </p>
      <p className="opacity-80">
        {leaf.group} · {percent(leaf.share)} of the total
      </p>
    </div>
  )
}
