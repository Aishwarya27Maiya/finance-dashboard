import { useId, useState } from 'react'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Segmented } from '@/components/form'
import { formatMoney } from '@/lib/money'

const series = [
  { key: 'income', name: 'Money in', color: 'var(--series-in)' },
  { key: 'spent', name: 'Money out', color: 'var(--series-out)' },
]

/**
 * Money in vs money out, as two shaded lines (an area chart).
 * Hover anywhere on the chart for exact amounts; "Show as table" gives the same numbers as text.
 */
export function CashFlowChart({ points, range, onRangeChange, currency }) {
  const [asTable, setAsTable] = useState(false)
  const gradientId = useId().replace(/:/g, '')
  const empty = points.every((p) => p.income === 0 && p.spent === 0)

  return (
    <section aria-labelledby="cashflow-heading" className="rounded-2xl border border-line bg-surface p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 id="cashflow-heading" className="font-display text-lg font-semibold tracking-tight">
            Cash flow
          </h2>
          <ul className="mt-2 flex gap-4 text-sm text-muted" aria-label="Legend">
            {series.map((s) => (
              <li key={s.key} className="flex items-center gap-2">
                <span className="size-2.5 rounded-sm" style={{ background: s.color }} aria-hidden />
                {s.name}
              </li>
            ))}
          </ul>
        </div>
        <div className="w-full sm:w-72">
          <Segmented
            label="Time range"
            size="sm"
            value={range}
            onChange={onRangeChange}
            options={[
              { value: '7d', label: '7 days' },
              { value: '30d', label: '30 days' },
              { value: '12m', label: '12 months' },
            ]}
          />
        </div>
      </div>

      {empty ? (
        <p className="grid h-64 place-items-center text-sm text-muted">Nothing in or out in this period yet.</p>
      ) : asTable ? (
        <div className="mt-5 max-h-72 overflow-y-auto">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-surface text-left text-xs text-muted">
              <tr>
                <th scope="col" className="py-2 font-medium">
                  {range === '12m' ? 'Month' : 'Day'}
                </th>
                <th scope="col" className="py-2 text-right font-medium">
                  Money in
                </th>
                <th scope="col" className="py-2 text-right font-medium">
                  Money out
                </th>
              </tr>
            </thead>
            <tbody>
              {points.map((p) => (
                <tr key={p.key} className="border-t border-line">
                  <td className="py-2">{p.fullLabel}</td>
                  <td className="py-2 text-right tabular">{formatMoney(p.income, currency)}</td>
                  <td className="py-2 text-right tabular">{formatMoney(p.spent, currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div
          className="mt-5 h-64"
          role="img"
          aria-label={`Area chart of money in and out over the last ${range === '12m' ? '12 months' : range === '7d' ? '7 days' : '30 days'}`}
        >
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={points} margin={{ top: 8, right: 16, bottom: 0, left: 0 }}>
              <defs>
                {/* Soft shading under each line, fading out towards the bottom */}
                {series.map((s) => (
                  <linearGradient key={s.key} id={`${gradientId}-${s.key}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" style={{ stopColor: s.color, stopOpacity: 0.28 }} />
                    <stop offset="100%" style={{ stopColor: s.color, stopOpacity: 0 }} />
                  </linearGradient>
                ))}
              </defs>
              <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
              <XAxis
                dataKey="label"
                tickLine={false}
                axisLine={{ stroke: 'var(--line)' }}
                tick={{ fill: 'var(--muted)', fontSize: 12 }}
                interval={range === '30d' ? 4 : 0}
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
                content={(props) => <FlowTooltip {...props} currency={currency} />}
              />
              {series.map((s) => (
                <Area
                  key={s.key}
                  type="monotone"
                  dataKey={s.key}
                  name={s.name}
                  stroke={s.color}
                  strokeWidth={2}
                  fill={`url(#${gradientId}-${s.key})`}
                  dot={false}
                  activeDot={{ r: 4.5, fill: s.color, stroke: 'var(--surface)', strokeWidth: 2 }}
                  isAnimationActive={false}
                />
              ))}
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}

      {!empty && range === '12m' && points[points.length - 1]?.partial && (
        <p className="mt-3 text-xs text-muted">
          {points[points.length - 1].label} isn’t over yet, so it shows only the days so far.
        </p>
      )}

      {!empty && (
        <button
          type="button"
          onClick={() => setAsTable(!asTable)}
          className="mt-3 text-xs text-muted underline underline-offset-4 hover:text-ink"
        >
          {asTable ? 'Show as chart' : 'Show as table'}
        </button>
      )}
    </section>
  )
}

function FlowTooltip({ active, payload, currency }) {
  if (!active || !payload?.length) return null
  const point = payload[0].payload
  const net = point.income - point.spent
  return (
    <div className="rounded-lg border border-line bg-surface px-3 py-2.5 text-sm shadow-lg">
      <p className="mb-1.5 font-medium">{point.fullLabel}</p>
      {series.map((s) => (
        <p key={s.key} className="flex items-center justify-between gap-6">
          <span className="flex items-center gap-2 text-muted">
            <span className="size-2 rounded-sm" style={{ background: s.color }} aria-hidden />
            {s.name}
          </span>
          <span className="tabular">{formatMoney(point[s.key], currency)}</span>
        </p>
      ))}
      <p className="mt-1.5 flex justify-between gap-6 border-t border-line pt-1.5">
        <span className="text-muted">Difference</span>
        <span className="tabular">{formatMoney(net, currency, { signed: true })}</span>
      </p>
    </div>
  )
}
