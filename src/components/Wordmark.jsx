/** The app's name and logo mark. Rename the app here. */
export function Wordmark() {
  return (
    <span className="flex items-center gap-2.5 font-display text-lg font-semibold tracking-tight">
      <svg viewBox="0 0 32 32" className="size-7" aria-hidden>
        <rect width="32" height="32" rx="8" fill="var(--accent)" />
        <path d="M9 21h14M9 16h9M9 11h5" stroke="var(--accent-ink)" strokeWidth="2.5" strokeLinecap="round" />
      </svg>
      Finance
    </span>
  )
}
