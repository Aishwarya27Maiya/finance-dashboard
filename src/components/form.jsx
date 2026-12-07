import { clsx } from 'clsx'
import { useId } from 'react'

const fieldClass =
  'mt-1.5 block h-10 w-full rounded-lg border border-line bg-surface px-3 text-sm text-ink outline-none focus:border-ink disabled:cursor-not-allowed disabled:bg-sunken disabled:text-muted'

/** A labelled dropdown. */
export function SelectField({ label, hint, className, children, ...select }) {
  const id = useId()
  return (
    <div className={className}>
      <label htmlFor={id} className="block text-sm font-medium">
        {label}
      </label>
      <select id={id} aria-describedby={hint ? `${id}-hint` : undefined} {...select} className={fieldClass}>
        {children}
      </select>
      {hint && (
        <p id={`${id}-hint`} className="mt-1.5 text-xs text-muted">
          {hint}
        </p>
      )}
    </div>
  )
}

/** A row of buttons where exactly one is chosen, e.g. Expense | Income | Transfer. */
export function Segmented({ label, value, options, onChange, size = 'md' }) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={clsx('flex rounded-lg border border-line bg-sunken p-0.5', size === 'md' ? 'h-10' : 'h-9')}
    >
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={clsx(
            'flex-1 rounded-md px-3 text-sm font-medium',
            value === o.value ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-ink',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

/** A labelled text input. Pass `hint` for help text under the field. */
export function TextField({ label, hint, className, ...input }) {
  const id = useId()
  const hintId = hint ? `${id}-hint` : undefined
  return (
    <div className={className}>
      <label htmlFor={id} className="block text-sm font-medium">
        {label}
      </label>
      <input id={id} aria-describedby={hintId} {...input} className={`${fieldClass} placeholder:text-faint`} />
      {hint && (
        <p id={hintId} className="mt-1.5 text-xs text-muted">
          {hint}
        </p>
      )}
    </div>
  )
}

export function Button({ children, variant = 'primary', busy = false, className, ...button }) {
  return (
    <button
      {...button}
      disabled={busy || button.disabled}
      aria-busy={busy || undefined}
      className={clsx(
        'inline-flex h-10 items-center justify-center gap-2 rounded-lg px-4 text-sm font-medium',
        'disabled:cursor-not-allowed disabled:opacity-60',
        variant === 'primary' && 'bg-accent text-accent-ink',
        variant === 'secondary' && 'border border-line bg-surface text-ink enabled:hover:bg-sunken',
        variant === 'danger' && 'border border-line bg-surface text-negative enabled:hover:bg-sunken',
        className,
      )}
    >
      {children}
    </button>
  )
}

/** A message box under a form. "error" for problems, "success" for confirmations. */
export function FormMessage({ tone, children }) {
  return (
    <p
      role={tone === 'error' ? 'alert' : 'status'}
      className={clsx(
        'rounded-lg border px-3 py-2.5 text-sm',
        tone === 'error' ? 'border-negative/30 text-negative' : 'border-positive/30 text-positive',
      )}
    >
      {children}
    </p>
  )
}

/** Turns Supabase's technical error messages into plain instructions. */
export function friendlyAuthError(message) {
  const m = message.toLowerCase()
  if (m.includes('invalid login credentials')) return 'The email or password is wrong. Check them and try again.'
  if (m.includes('email not confirmed')) return 'Confirm your email first: open the link we sent you, then sign in.'
  if (m.includes('already registered')) return 'An account with this email already exists. Sign in instead.'
  if (m.includes('password should be')) return 'Use a password with at least 8 characters.'
  if (m.includes('rate limit') || m.includes('too many')) return 'Too many attempts. Wait a few minutes and try again.'
  if (m.includes('failed to fetch'))
    return 'Could not reach Supabase. Check your internet connection and the URL in .env.local.'
  return message
}
