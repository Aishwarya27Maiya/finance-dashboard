import { useState } from 'react'
import { Bar, BarChart, Rectangle, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { formatMoney } from '@/lib/money'
import { reducedMotion, useCountUp } from '@/lib/useCountUp'

/*
  What your bills and subscriptions actually charged, month by month, from your transactions.

  A quiet chart: no grid or money axis, just rounded bars. Hovering a bar lifts it
  and dims the others; the dark tooltip gives the amount and the change from the
  month before. Above it, the 12-month total counts up, with the last 6 months
  compared with the 6 before. A hidden table gives screen readers every month.
*/
export function CostHistoryChart({ months, currency }) {
  const [hovered, setHovered] = useState(null)
  const empty = months.every((m) => m.total === 0)
  const total = months.reduce((s, m) => s + m.total, 0)
  const shownTotal = useCountUp(total)
  const recent = months.slice(6).reduce((s, m) => s + m.total, 0)
  const earlier = months.slice(0, 6).reduce((s, m) => s + m.total, 0)
  const halfChange = earlier > 0 ? Math.round(((recent - earlier) / earlier) * 100) : null
  const still = reducedMotion()

  const data = months.map((m, i) => {
    const before = i > 0 ? months[i - 1].total : 0
    return {
      ...m,
      // The last month is this one, so it isn't over yet
      current: i === months.length - 1,
      change: i > 0 && before > 0 ? Math.round(((m.total - before) / before) * 100) : null,
    }
  })

  const renderBar = (props) => {
    const dimmed = hovered != null && hovered !== props.index
    return (
      <Rectangle
        {...props}
        radius={[6, 6, 0, 0]}
        fill="var(--chart-bar)"
        onMouseEnter={() => setHovered(props.index)}
        onMouseLeave={() => setHovered(null)}
        style={{
          opacity: dimmed ? 0.35 : 1,
          transform: hovered === props.index ? 'translateY(-3px)' : 'none',
          transition: still ? 'none' : 'transform 120ms ease-out, opacity 120ms ease-out',
        }}
      />
    )
  }

  return (
    <section aria-labelledby="history-heading" className="rounded-2xl border border-line bg-surface p-6">
      <h2 id="history-heading" className="text-sm font-medium text-muted">
        Last 12 months
      </h2>

      {empty ? (
        <p className="mt-3 text-sm text-muted">
          No charges found yet. Charges show up here once your transactions include them.
        </p>
      ) : (
        <>
          <div className="mt-1 flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <p className="font-display text-4xl font-semibold tracking-tight tabular sm:text-5xl">
              {formatMoney(shownTotal, currency)}
            </p>
            <p className="text-sm text-muted tabular">
              {halfChange == null
                ? 'charged by your bills and subscriptions'
                : halfChange === 0
                  ? 'about the same in the last 6 months as the 6 before'
                  : `${halfChange > 0 ? '▲' : '▼'} ${Math.abs(halfChange)}% in the last 6 months vs the 6 before`}
            </p>
          </div>

          {/* Bars can miss their own mouseleave when the pointer exits fast; the wrapper always sees it */}
          <div className="mt-5 h-52" aria-hidden onPointerLeave={() => setHovered(null)}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data} margin={{ top: 8, right: 0, bottom: 0, left: 0 }}>
                <XAxis
                  dataKey="label"
                  tickLine={false}
                  axisLine={false}
                  tick={{ fill: 'var(--muted)', fontSize: 11 }}
                  interval="preserveStartEnd"
                  minTickGap={4}
                />
                <YAxis hide domain={[0, 'auto']} />
                <Tooltip cursor={false} content={(p) => <MonthTooltip {...p} currency={currency} />} />
                <Bar
                  dataKey="total"
                  shape={renderBar}
                  maxBarSize={40}
                  isAnimationActive={!still}
                  animationDuration={600}
                  animationEasing="ease-out"
                />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <table className="sr-only">
            <caption>Bill and subscription charges per month</caption>
            <tbody>
              {data.map((m) => (
                <tr key={m.key}>
                  <th scope="row">{m.fullLabel}</th>
                  <td>{formatMoney(m.total, currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </section>
  )
}

function MonthTooltip({ active, payload, currency }) {
  const m = payload?.[0]?.payload
  if (!active || !m) return null
  return (
    <div className="rounded-lg bg-[var(--tooltip-bg)] px-2.5 py-1.5 text-xs text-[var(--tooltip-ink)] shadow-lg">
      <p className="font-medium tabular">
        {m.fullLabel}
        {m.current && ' so far'} · {formatMoney(m.total, currency)}
      </p>
      <p className="opacity-80">
        {m.change == null
          ? 'Nothing the month before'
          : m.change === 0
            ? 'Same as the month before'
            : `${m.change > 0 ? '▲' : '▼'} ${Math.abs(m.change)}% vs the month before`}
      </p>
    </div>
  )
}
