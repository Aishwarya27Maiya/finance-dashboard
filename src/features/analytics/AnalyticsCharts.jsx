import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { formatMoney } from '@/lib/money'

const axis = { tickLine: false, tick: { fill: 'var(--muted)', fontSize: 12 } }
const moneyAxis = (currency) => ({
  width: 56,
  ...axis,
  axisLine: false,
  tickFormatter: (v) => formatMoney(v, currency, { compact: true }),
})

function Legend({ items }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-sm" aria-label="Legend">
      {items.map((i) => (
        <li key={i.label} className="flex items-center gap-2">
          <span
            className={i.line ? 'h-0.5 w-4 rounded-full' : 'size-2.5 rounded-sm'}
            style={{
              background: i.color,
              ...(i.dashed ? { background: 'none', borderTop: `2px dashed ${i.color}` } : {}),
            }}
            aria-hidden
          />
          {i.label}
        </li>
      ))}
    </ul>
  )
}

/**
 * Spending per month: everyday spending with trip spending stacked on top.
 * The dashed line is a usual month; months well above it get a ▲.
 */
export function MonthlySpendChart({ rows, usual, spikeKeys, currency }) {
  const data = rows.map((r) => ({ ...r, everyday: r.spent - r.onTrips, spike: spikeKeys.has(r.key) }))
  const hasTrips = rows.some((r) => r.onTrips > 0)
  return (
    <>
      <Legend
        items={[
          { label: 'Everyday spending', color: 'var(--cat-1)' },
          ...(hasTrips ? [{ label: 'Trips', color: 'var(--cat-2)' }] : []),
          { label: 'A usual month', color: 'var(--muted)', line: true, dashed: true },
          ...(spikeKeys.size > 0 ? [{ label: '▲ Higher than usual', color: 'transparent' }] : []),
        ]}
      />
      <div
        className="mt-4 h-64"
        role="img"
        aria-label="Bar chart of spending per month, with higher-than-usual months marked"
      >
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 20, right: 8, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
            <XAxis
              dataKey="label"
              {...axis}
              axisLine={{ stroke: 'var(--line)' }}
              interval="preserveStartEnd"
              minTickGap={4}
            />
            <YAxis {...moneyAxis(currency)} />
            <Tooltip
              cursor={{ fill: 'var(--sunken)', opacity: 0.6, stroke: 'none' }}
              content={(p) => <MonthTooltip {...p} usual={usual} currency={currency} />}
            />
            {usual > 0 && (
              <ReferenceLine y={usual} stroke="var(--muted)" strokeDasharray="4 4" ifOverflow="extendDomain" />
            )}
            <Bar
              dataKey="everyday"
              stackId="m"
              fill="var(--cat-1)"
              stroke="var(--surface)"
              strokeWidth={1}
              radius={hasTrips ? 0 : [4, 4, 0, 0]}
              maxBarSize={32}
              isAnimationActive={false}
            />
            {hasTrips && (
              <Bar
                dataKey="onTrips"
                stackId="m"
                fill="var(--cat-2)"
                stroke="var(--surface)"
                strokeWidth={1}
                radius={[4, 4, 0, 0]}
                maxBarSize={32}
                isAnimationActive={false}
              />
            )}
            {data
              .filter((d) => d.spike)
              .map((d) => (
                <ReferenceDot key={d.key} x={d.label} y={d.spent} r={0} shape={SpikeMark} ifOverflow="extendDomain" />
              ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </>
  )
}

/** The ▲ above a month that cost more than usual */
function SpikeMark({ cx, cy }) {
  if (cx == null || cy == null) return null
  return (
    <text x={cx} y={cy - 6} textAnchor="middle" fontSize={11} fill="var(--warning)">
      ▲
    </text>
  )
}

function MonthTooltip({ active, payload, usual, currency }) {
  if (!active || !payload?.length) return null
  const m = payload[0].payload
  return (
    <div className="min-w-48 rounded-lg border border-line bg-surface px-3 py-2 text-sm shadow-lg">
      <p className="font-medium">{m.fullLabel}</p>
      <p className="flex justify-between gap-4 tabular">
        <span className="text-muted">Spent</span> {formatMoney(m.spent, currency)}
      </p>
      {m.onTrips > 0 && (
        <p className="flex justify-between gap-4 tabular">
          <span className="text-muted">of which trips</span> {formatMoney(m.onTrips, currency)}
        </p>
      )}
      {m.spike && (
        <p className="mt-1 text-xs text-warning">▲ {formatMoney(m.spent - usual, currency)} more than a usual month</p>
      )}
    </div>
  )
}

/** This year's spending against last year's, month by month */
export function YearChart({ rows, year, currency }) {
  return (
    <>
      <Legend
        items={[
          { label: String(year), color: 'var(--cat-1)', line: true },
          { label: String(year - 1), color: 'var(--cat-rest)', line: true },
        ]}
      />
      <div className="mt-4 h-56" role="img" aria-label={`Line chart of spending per month in ${year} and ${year - 1}`}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={rows} margin={{ top: 4, right: 8, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
            <XAxis dataKey="label" {...axis} axisLine={{ stroke: 'var(--line)' }} interval="preserveStartEnd" />
            <YAxis {...moneyAxis(currency)} />
            <Tooltip
              cursor={{ stroke: 'var(--faint)', strokeDasharray: '4 4' }}
              content={(p) => <YearTooltip {...p} year={year} currency={currency} />}
            />
            <Line
              dataKey="lastYear"
              stroke="var(--cat-rest)"
              strokeWidth={2}
              dot={false}
              activeDot={{ r: 4, strokeWidth: 2, stroke: 'var(--surface)' }}
              isAnimationActive={false}
            />
            <Line
              dataKey="thisYear"
              stroke="var(--cat-1)"
              strokeWidth={2}
              dot={false}
              connectNulls={false}
              activeDot={{ r: 5, strokeWidth: 2, stroke: 'var(--surface)' }}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </>
  )
}

function YearTooltip({ active, payload, year, currency }) {
  if (!active || !payload?.length) return null
  const m = payload[0].payload
  return (
    <div className="min-w-40 rounded-lg border border-line bg-surface px-3 py-2 text-sm shadow-lg">
      <p className="font-medium">{m.label}</p>
      <p className="flex justify-between gap-4 tabular">
        <span className="text-muted">{year}</span> {m.thisYear == null ? 'Not yet' : formatMoney(m.thisYear, currency)}
      </p>
      <p className="flex justify-between gap-4 tabular">
        <span className="text-muted">{year - 1}</span> {formatMoney(m.lastYear, currency)}
      </p>
    </div>
  )
}
