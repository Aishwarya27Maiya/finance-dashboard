import { Check, Repeat } from 'lucide-react'
import { useState } from 'react'
import { Button, FormMessage } from '@/components/form'
import { addSuggestedSubscription } from '@/features/subscriptions/api'
import { frequencyLabels } from '@/features/subscriptions/calc'
import { formatDay } from '@/lib/dates'
import { formatMoney } from '@/lib/money'

/** Repeating charges found in your transactions, each with an Add button */
export function SuggestionList({
  suggestions,
  title = 'These look like subscriptions',
  description = 'Add them to track what you pay for on repeat. You’ll see them on Subscriptions & bills.',
}) {
  const [added, setAdded] = useState(new Set())
  const [error, setError] = useState(null)

  async function add(s) {
    setError(null)
    try {
      await addSuggestedSubscription(s)
      setAdded((prev) => new Set(prev).add(s.key))
    } catch (e) {
      setError(e.message)
    }
  }

  return (
    <section className="rounded-2xl border border-line bg-surface p-6">
      <div className="flex items-center gap-2">
        <Repeat size={18} aria-hidden />
        <h2 className="font-display text-lg font-semibold tracking-tight">{title}</h2>
      </div>
      <p className="mt-1 text-sm text-muted">{description}</p>
      {error && (
        <div className="mt-4">
          <FormMessage tone="error">{error}</FormMessage>
        </div>
      )}
      <ul className="mt-4 divide-y divide-line">
        {suggestions.map((s) => (
          <li key={s.key} className="flex items-center gap-4 py-3">
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{s.name}</p>
              <p className="text-sm text-muted">
                {formatMoney(s.amount, s.currency)} · {frequencyLabels[s.frequency].toLowerCase()} · {s.group}. Charged{' '}
                {s.charges} times, next around {formatDay(s.nextDue)}
              </p>
            </div>
            {added.has(s.key) ? (
              <span className="flex items-center gap-1 text-sm text-positive">
                <Check size={16} aria-hidden /> Added
              </span>
            ) : (
              <Button variant="secondary" onClick={() => void add(s)}>
                Add
              </Button>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
