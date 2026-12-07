import { AlertTriangle, ArrowRight } from 'lucide-react'
import { monthLabel } from '@/features/analytics/calc'
import { formatDay } from '@/lib/dates'
import { formatMoney } from '@/lib/money'

/** One higher-than-usual month and why. `onOpen` adds a link to that month's review. */
export function SpikeCard({ spike, currency, onOpen }) {
  return (
    <article className="flex flex-col rounded-2xl border border-line bg-surface p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-medium">{spike.label}</h3>
          <p className="mt-0.5 flex items-center gap-1.5 text-sm text-warning">
            <AlertTriangle size={14} aria-hidden /> {formatMoney(spike.extra, currency)} more than a usual month
          </p>
        </div>
        <p className="shrink-0 font-display text-xl font-semibold tracking-tight tabular">
          {formatMoney(spike.spent, currency)}
        </p>
      </div>
      <ul className="mt-4 space-y-2 text-sm">
        {spike.reasons.map((r) => (
          <li key={`${r.kind}-${r.id}`} className="flex gap-3">
            <span className="min-w-0 flex-1">
              {r.kind === 'trip' ? (
                <>
                  <span className="font-medium">{r.name}</span> <span className="text-muted">(trip)</span>
                </>
              ) : (
                <>
                  <span className="font-medium">{r.name}</span>
                  {r.example && (
                    // Bank descriptions can run to hundreds of characters: one line, full text on hover
                    <span className="block truncate text-xs text-muted" title={r.example.merchant ?? undefined}>
                      Biggest: {r.example.merchant ?? 'a purchase'}, {formatDay(r.example.occurred_on)}
                    </span>
                  )}
                </>
              )}
            </span>
            <span className="shrink-0 tabular">
              {r.kind === 'trip' ? formatMoney(r.amount, currency) : `+${formatMoney(r.extra, currency)}`}
            </span>
          </li>
        ))}
        {spike.reasons.length === 0 && <li className="text-muted">Spending was spread across many categories.</li>}
      </ul>
      {onOpen && (
        <button
          type="button"
          onClick={onOpen}
          className="mt-4 flex items-center gap-1 self-start text-sm text-muted underline-offset-4 hover:text-ink hover:underline"
        >
          Open the {monthLabel(spike.key)} review <ArrowRight size={14} aria-hidden />
        </button>
      )}
    </article>
  )
}
