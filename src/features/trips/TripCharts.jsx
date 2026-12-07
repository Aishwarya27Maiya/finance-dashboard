import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { tripBuckets } from '@/features/trips/calc'
import { formatDay } from '@/lib/dates'
import { formatMoney } from '@/lib/money'

/** Each part of a trip keeps one colour on every trip: its place in the list of parts */
const colorOf = (name) => `var(--cat-${tripBuckets.indexOf(name) + 1})`

/**
 * Where the trip's money went: one bar split into parts, then a list with the amounts.
 * Every part is named in the list, so colour is never the only clue.
 */
export function TripBreakdown({ breakdown, total, currency }) {
  return (
    <section aria-labelledby="breakdown-heading" className="rounded-2xl border border-line bg-surface p-6">
      <h3 id="breakdown-heading" className="font-display text-lg font-semibold tracking-tight">
        Where it went
      </h3>
      {breakdown.length === 0 ? (
        <p className="mt-4 text-sm text-muted">No purchases on this trip yet.</p>
      ) : (
        <>
          <div className="mt-4 flex h-3 gap-0.5 overflow-hidden rounded-full" aria-hidden>
            {breakdown.map((b) => (
              <div key={b.name} style={{ flexGrow: b.amount, background: colorOf(b.name) }} />
            ))}
          </div>
          <ul className="mt-4 divide-y divide-line text-sm">
            {breakdown.map((b) => (
              <li key={b.name} className="flex items-center gap-3 py-2">
                <span className="size-2.5 shrink-0 rounded-full" style={{ background: colorOf(b.name) }} aria-hidden />
                <span className="flex-1">{b.name}</span>
                <span className="text-muted tabular">{Math.round((b.amount / total) * 100)}%</span>
                <span className="w-24 text-right font-medium tabular">{formatMoney(b.amount, currency)}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}

/** Spending on each day of the trip, plus bookings made before it */
export function TripDaysChart({ days, perDay, currency }) {
  const empty = days.every((d) => d.amount === 0)
  return (
    <section aria-labelledby="days-heading" className="rounded-2xl border border-line bg-surface p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 id="days-heading" className="font-display text-lg font-semibold tracking-tight">
          Day by day
        </h3>
        <p className="text-sm text-muted tabular">{formatMoney(perDay, currency)} a day on average</p>
      </div>
      {empty ? (
        <p className="mt-4 text-sm text-muted">Nothing spent yet.</p>
      ) : (
        <div className="mt-5 h-56" role="img" aria-label="Bar chart of trip spending per day">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={days} margin={{ top: 4, right: 8, bottom: 0, left: 0 }}>
              <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
              <XAxis
                dataKey="label"
                tickLine={false}
                axisLine={{ stroke: 'var(--line)' }}
                tick={{ fill: 'var(--muted)', fontSize: 12 }}
                interval="preserveStartEnd"
                minTickGap={8}
              />
              <YAxis
                width={56}
                tickLine={false}
                axisLine={false}
                tick={{ fill: 'var(--muted)', fontSize: 12 }}
                tickFormatter={(v) => formatMoney(v, currency, { compact: true })}
              />
              <Tooltip
                cursor={{ fill: 'var(--sunken)', opacity: 0.6, stroke: 'none' }}
                content={(props) => <DayTooltip {...props} currency={currency} />}
              />
              <Bar
                dataKey="amount"
                fill="var(--cat-1)"
                radius={[4, 4, 0, 0]}
                maxBarSize={32}
                isAnimationActive={false}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  )
}

function DayTooltip({ active, payload, currency }) {
  if (!active || !payload?.length) return null
  const d = payload[0].payload
  const isDate = /^\d{4}-\d{2}-\d{2}$/.test(d.fullLabel)
  return (
    <div className="rounded-lg border border-line bg-surface px-3 py-2 text-sm shadow-lg">
      <p className="font-medium">{isDate ? `${d.label}, ${formatDay(d.fullLabel)}` : d.fullLabel}</p>
      <p className="tabular text-muted">{formatMoney(d.amount, currency)} spent</p>
    </div>
  )
}
