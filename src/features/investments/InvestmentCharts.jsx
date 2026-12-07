import { useId } from 'react'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { formatMoney } from '@/lib/money'

const colorOf = (name, slotOf) => (name === 'Other' ? 'var(--cat-rest)' : `var(--cat-${slotOf.get(name) ?? 1})`)

const axisProps = {
  tickLine: false,
  tick: { fill: 'var(--muted)', fontSize: 12 },
}

/** What you put in each month (or year), split by where it went (stacked bars) */
export function MonthlyInvestedChart({
  months,
  destinations,
  slotOf,
  currency,
  title = 'Each month',
  description = 'The last 12 months, by where the money went',
  emptyText = 'Nothing in the last 12 months.',
  unit = 'month',
}) {
  const empty = months.every((m) => destinations.every((d) => !m[d]))
  const top = destinations[destinations.length - 1]
  return (
    <section aria-labelledby="monthly-heading" className="rounded-2xl border border-line bg-surface p-6">
      <h2 id="monthly-heading" className="font-display text-lg font-semibold tracking-tight">
        {title}
      </h2>
      <p className="text-sm text-muted">{description}</p>

      {empty ? (
        <p className="mt-6 text-sm text-muted">{emptyText}</p>
      ) : (
        <>
          {destinations.length > 1 && (
            <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-1.5 text-sm" aria-label="Legend">
              {destinations.map((d) => (
                <li key={d} className="flex items-center gap-2">
                  <span className="size-2.5 rounded-sm" style={{ background: colorOf(d, slotOf) }} aria-hidden />
                  {d}
                </li>
              ))}
            </ul>
          )}
          <div className="mt-4 h-60" role="img" aria-label={`Stacked bar chart of money invested per ${unit}`}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={months} margin={{ top: 4, right: 8, bottom: 0, left: 0 }}>
                <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
                <XAxis
                  dataKey="label"
                  {...axisProps}
                  axisLine={{ stroke: 'var(--line)' }}
                  interval="preserveStartEnd"
                  minTickGap={4}
                />
                <YAxis
                  width={56}
                  {...axisProps}
                  axisLine={false}
                  tickFormatter={(v) => formatMoney(v, currency, { compact: true })}
                />
                <Tooltip
                  cursor={{ fill: 'var(--sunken)', opacity: 0.6, stroke: 'none' }}
                  content={(props) => (
                    <MonthTooltip {...props} destinations={destinations} slotOf={slotOf} currency={currency} />
                  )}
                />
                {destinations.map((d) => (
                  <Bar
                    key={d}
                    dataKey={d}
                    stackId="stack"
                    fill={colorOf(d, slotOf)}
                    stroke="var(--surface)"
                    strokeWidth={1}
                    radius={d === top ? [4, 4, 0, 0] : 0}
                    maxBarSize={32}
                    isAnimationActive={false}
                  />
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </>
      )}
    </section>
  )
}

function MonthTooltip({ active, payload, destinations, slotOf, currency }) {
  if (!active || !payload?.length) return null
  const m = payload[0].payload
  const parts = destinations.filter((d) => m[d] !== 0) // money taken out shows as minus
  return (
    <div className="min-w-44 rounded-lg border border-line bg-surface px-3 py-2 text-sm shadow-lg">
      <p className="font-medium">{m.fullLabel}</p>
      <ul className="mt-1 space-y-0.5">
        {parts.map((d) => (
          <li key={d} className="flex items-center gap-2">
            <span className="size-2 rounded-sm" style={{ background: colorOf(d, slotOf) }} aria-hidden />
            <span className="flex-1 text-muted">{d}</span>
            <span className="tabular">{formatMoney(m[d], currency)}</span>
          </li>
        ))}
      </ul>
      {parts.length > 1 && (
        <p className="mt-1 flex justify-between border-t border-line pt-1 font-medium tabular">
          <span>Total</span> {formatMoney(m.total, currency)}
        </p>
      )}
    </div>
  )
}

/** Everything you've put in so far, growing month by month */
export function RunningTotalChart({ points, currency }) {
  const gradient = useId().replace(/[:«»]/g, '') // ids with colons break url(#…)
  return (
    <section aria-labelledby="running-heading" className="rounded-2xl border border-line bg-surface p-6">
      <h2 id="running-heading" className="font-display text-lg font-semibold tracking-tight">
        Put in so far
      </h2>
      <p className="text-sm text-muted">Running total of what you’ve invested, not what it’s worth today</p>

      {points.length === 0 ? (
        <p className="mt-6 text-sm text-muted">Nothing yet.</p>
      ) : (
        <div className="mt-5 h-60" role="img" aria-label="Area chart of the running total invested">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={points} margin={{ top: 4, right: 8, bottom: 0, left: 0 }}>
              <defs>
                <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--cat-1)" stopOpacity={0.25} />
                  <stop offset="100%" stopColor="var(--cat-1)" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
              <XAxis
                dataKey="label"
                {...axisProps}
                axisLine={{ stroke: 'var(--line)' }}
                interval="preserveStartEnd"
                minTickGap={24}
              />
              <YAxis
                width={56}
                {...axisProps}
                axisLine={false}
                tickFormatter={(v) => formatMoney(v, currency, { compact: true })}
              />
              <Tooltip
                cursor={{ stroke: 'var(--faint)', strokeDasharray: '4 4' }}
                content={(props) => <TotalTooltip {...props} currency={currency} />}
              />
              <Area
                type="monotone"
                dataKey="total"
                stroke="var(--cat-1)"
                strokeWidth={2}
                fill={`url(#${gradient})`}
                activeDot={{ r: 5, strokeWidth: 2, stroke: 'var(--surface)' }}
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  )
}

function TotalTooltip({ active, payload, currency }) {
  if (!active || !payload?.length) return null
  const p = payload[0].payload
  return (
    <div className="rounded-lg border border-line bg-surface px-3 py-2 text-sm shadow-lg">
      <p className="font-medium">{p.fullLabel}</p>
      <p className="tabular text-muted">{formatMoney(p.total, currency)} put in so far</p>
    </div>
  )
}
