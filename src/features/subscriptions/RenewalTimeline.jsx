import { useId, useRef, useState } from 'react'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { formatDay } from '@/lib/dates'
import { formatMoney } from '@/lib/money'

/*
  What leaves your account over the next 30 days, as a running total.
  The line starts at $0 today and steps up on each day something charges,
  so you can read "by the 15th I'll have paid $X". A dot marks each charge
  day; point at it for a quick look, or click it to list that day's charges
  under the chart.
*/

export function RenewalTimeline({ days, currency }) {
  const gradientId = useId().replace(/:/g, '')
  const charges = days.reduce((s, d) => s + d.items.length, 0)
  const [selected, setSelected] = useState(null)
  // Set when a dot itself was clicked, so the chart-wide click below doesn't override it
  const dotClicked = useRef(false)

  const points = []
  for (const d of days) {
    const before = points.length ? points[points.length - 1].runningTotal : 0
    const [, m, day] = d.date.split('-').map(Number)
    const label = new Date(2000, m - 1, day).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
    points.push({ ...d, label, runningTotal: before + d.total })
  }
  const total = points.length ? points[points.length - 1].runningTotal : 0
  const chosen = points.find((p) => p.date === selected)

  /** A click anywhere on the chart picks the charge day closest to it */
  function pick(index) {
    let best
    for (const [i, p] of points.entries()) {
      if (!p.items.length) continue
      if (!best || Math.abs(i - index) < Math.abs(points.indexOf(best) - index)) best = p
    }
    if (best) setSelected(best.date === selected ? null : best.date)
  }

  return (
    <section aria-labelledby="timeline-heading" className="rounded-2xl border border-line bg-surface p-6">
      <div className="flex items-baseline justify-between gap-4">
        <div>
          <h2 id="timeline-heading" className="font-display text-lg font-semibold tracking-tight">
            Next 30 days
          </h2>
          <p className="text-sm text-muted">
            {charges === 0
              ? 'Nothing renews in the next 30 days.'
              : `What you’ll have paid, adding up as each of ${charges} charges comes out`}
          </p>
        </div>
        {charges > 0 && (
          <p className="text-right font-display text-xl font-semibold tracking-tight tabular">
            {formatMoney(total, currency)}
            <span className="block font-sans text-xs font-normal text-muted">by {points[points.length - 1].label}</span>
          </p>
        )}
      </div>

      {charges > 0 && (
        <div
          className="mt-5 h-56"
          role="img"
          aria-label={`Running total of charges over the next 30 days, reaching ${formatMoney(total, currency)}. ${days
            .filter((d) => d.items.length)
            .map((d) => `${formatDay(d.date)}: ${d.items.map((x) => x.name).join(', ')}`)
            .join('; ')}.`}
        >
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart
              data={points}
              margin={{ top: 8, right: 12, bottom: 0, left: 0 }}
              onClick={(state) => {
                if (dotClicked.current) {
                  dotClicked.current = false
                  return
                }
                const index = Number(state?.activeTooltipIndex)
                if (Number.isFinite(index)) pick(index)
              }}
              style={{ cursor: 'pointer' }}
            >
              <defs>
                <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" style={{ stopColor: 'var(--cat-1)', stopOpacity: 0.25 }} />
                  <stop offset="100%" style={{ stopColor: 'var(--cat-1)', stopOpacity: 0 }} />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
              <XAxis
                dataKey="label"
                tickLine={false}
                axisLine={{ stroke: 'var(--line)' }}
                tick={{ fill: 'var(--muted)', fontSize: 12 }}
                interval={6}
              />
              <YAxis
                width={56}
                tickLine={false}
                axisLine={false}
                tick={{ fill: 'var(--muted)', fontSize: 12 }}
                tickFormatter={(v) => formatMoney(v, currency, { compact: true })}
              />
              <Tooltip
                cursor={{ stroke: 'var(--muted)', strokeWidth: 1, strokeDasharray: '3 3' }}
                content={(props) => <DayTooltip {...props} currency={currency} />}
              />
              <Area
                type="stepAfter"
                dataKey="runningTotal"
                name="Paid so far"
                stroke="var(--cat-1)"
                strokeWidth={2}
                fill={`url(#${gradientId})`}
                isAnimationActive={false}
                // A dot only on days something is charged
                dot={(props) =>
                  points[props.index ?? 0]?.items.length ? (
                    <g
                      key={props.index}
                      onClick={() => {
                        const date = points[props.index ?? 0].date
                        dotClicked.current = true
                        setSelected(date === selected ? null : date)
                      }}
                      style={{ cursor: 'pointer' }}
                    >
                      {/* A bigger invisible circle so the dot is easy to click */}
                      <circle
                        cx={props.cx}
                        cy={props.cy}
                        r={12}
                        style={{ fill: 'transparent', pointerEvents: 'all' }}
                      />
                      <circle
                        cx={props.cx}
                        cy={props.cy}
                        r={points[props.index ?? 0].date === selected ? 6 : 4}
                        style={{
                          fill: points[props.index ?? 0].date === selected ? 'var(--ink)' : 'var(--cat-1)',
                          stroke: 'var(--surface)',
                          strokeWidth: 2,
                        }}
                      />
                    </g>
                  ) : (
                    <g key={props.index} />
                  )
                }
                activeDot={{
                  r: 5,
                  fill: 'var(--cat-1)',
                  stroke: 'var(--surface)',
                  strokeWidth: 2,
                  pointerEvents: 'none',
                }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}

      {charges > 0 &&
        (chosen ? (
          <div className="mt-4 rounded-xl bg-sunken p-4 text-sm" aria-live="polite">
            <div className="mb-2 flex items-baseline justify-between gap-4">
              <p className="font-medium">
                {formatDay(chosen.date)}
                <span className="ml-2 font-normal text-muted">{inDays(chosen.date, days[0].date)}</span>
              </p>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="text-xs text-muted underline underline-offset-4 hover:text-ink"
              >
                Close
              </button>
            </div>
            <ul className="divide-y divide-line">
              {chosen.items.map((x) => (
                <li key={x.id} className="flex justify-between gap-4 py-1.5">
                  <span className="truncate">{x.name}</span>
                  <span className="shrink-0 tabular">{formatMoney(x.amount, currency)}</span>
                </li>
              ))}
            </ul>
            <p className="mt-2 flex justify-between gap-4 border-t border-line pt-2">
              <span className="text-muted">
                {chosen.items.length > 1 ? `Total that day (${chosen.items.length} charges)` : 'Total that day'}
              </span>
              <span className="font-medium tabular">{formatMoney(chosen.total, currency)}</span>
            </p>
            <p className="mt-1 flex justify-between gap-4 text-xs text-muted">
              <span>Paid so far by then</span>
              <span className="tabular">{formatMoney(chosen.runningTotal, currency)}</span>
            </p>
          </div>
        ) : (
          <p className="mt-3 text-xs text-muted">Click a dot to see what you’re paying for that day.</p>
        ))}

      {/* The same days as buttons, for keyboards and screen readers */}
      {charges > 0 && (
        <div className="sr-only focus-within:not-sr-only focus-within:mt-3 focus-within:flex focus-within:flex-wrap focus-within:gap-2">
          {points
            .filter((p) => p.items.length)
            .map((p) => (
              <button
                key={p.date}
                type="button"
                onClick={() => setSelected(p.date)}
                className="rounded-md border border-line px-2 py-1 text-xs"
              >
                Show charges on {formatDay(p.date)}
              </button>
            ))}
        </div>
      )}
    </section>
  )
}

function inDays(date, today) {
  const n = Math.round((Date.parse(date) - Date.parse(today)) / 86_400_000)
  return n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : `In ${n} days`
}

function DayTooltip({ active, payload, currency }) {
  if (!active || !payload?.length) return null
  const p = payload[0].payload
  return (
    <div className="max-w-64 rounded-lg border border-line bg-surface px-3 py-2.5 text-sm shadow-lg">
      <p className="mb-1 font-medium">{formatDay(p.date)}</p>
      {p.items.length === 0 ? (
        <p className="text-muted">Nothing charged</p>
      ) : (
        <ul className="space-y-0.5">
          {p.items.map((x) => (
            <li key={x.id} className="flex justify-between gap-4">
              <span className="truncate">{x.name}</span>
              <span className="shrink-0 tabular">{formatMoney(x.amount, currency)}</span>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-1.5 flex justify-between gap-4 border-t border-line pt-1.5">
        <span className="text-muted">Paid so far</span>
        <span className="tabular">{formatMoney(p.runningTotal, currency)}</span>
      </p>
    </div>
  )
}
