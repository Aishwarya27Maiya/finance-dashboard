import { clsx } from 'clsx'
import { ArrowRight, ArrowUp, Info } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useCountUp } from '@/lib/useCountUp'

/*
  The four coloured tiles at the top of the dashboard.

  Each tile: a label with an (i) tip, a big number that counts up to its value,
  a change pill against the month before, and a link under a dashed line. Colours come from --tile-* in src/styles/theme.css.

  Motion (rising in and the count-up) is skipped for
  anyone whose system asks for reduced motion.
*/

export function KpiTiles({ tiles }) {
  return (
    <section aria-label="This month in numbers" className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
      {tiles.map((t, i) => (
        <KpiTile key={t.label} index={i} {...t} />
      ))}
    </section>
  )
}

function KpiTile({ index, tone, label, tip, value, format, change, note, link }) {
  const shown = useCountUp(value)
  return (
    <article
      className="kpi-tile grid min-w-0 content-between gap-3 rounded-[22px] px-5 pb-4 pt-[18px] text-[var(--tile-ink)] transition-transform duration-500 ease-out hover:-translate-y-[3px] motion-reduce:transition-none motion-reduce:hover:translate-y-0 max-sm:gap-2 max-sm:p-3.5"
      style={{ background: `var(--tile-${tone})`, animationDelay: `${index * 70}ms` }}
    >
      <h3 className="flex items-center gap-1.5 text-[13px] font-semibold text-[var(--tile-muted)]">
        {label}
        <span
          tabIndex={0}
          role="note"
          aria-label={tip}
          title={tip}
          className="inline-grid place-items-center rounded-full opacity-80 focus-visible:outline-2 focus-visible:outline-[var(--tile-ink)]"
        >
          <Info size={14} aria-hidden />
        </span>
      </h3>

      <div className="grid min-w-0 gap-2">
        <p className="truncate font-display text-[26px] leading-[1.1] font-semibold tracking-[-0.025em] tabular max-sm:text-[21px]">
          {value == null ? '—' : format(shown)}
        </p>
        <p className="flex flex-wrap items-center gap-1.5 text-[12.5px] text-[var(--tile-muted)]">
          {change ? (
            <>
              <ChangePill {...change} />
              <span className="max-sm:hidden">vs {change.against}</span>
            </>
          ) : (
            <span>{note}</span>
          )}
        </p>
      </div>

      <Link
        to={link.to}
        className="inline-flex w-full items-center gap-1.5 border-t border-dashed border-[var(--tile-line)] pt-2.5 text-[12.5px] font-semibold text-[var(--tile-muted)] underline decoration-[var(--tile-line)] underline-offset-[3px] hover:text-[var(--tile-ink)] hover:decoration-current max-sm:text-xs"
      >
        {link.label} <ArrowRight size={13} aria-hidden />
      </Link>
    </article>
  )
}

/** ▲ 12% in green when the change is good, ▼ in red when it isn't */
function ChangePill({ amount, unit, good }) {
  const rounded = Math.round(amount)
  if (rounded === 0) return <span className="kpi-pill">About the same</span>
  const up = rounded > 0
  return (
    <span className={clsx('kpi-pill', good ? 'kpi-pill-good' : 'kpi-pill-bad')}>
      <ArrowUp size={12} strokeWidth={2.4} aria-hidden className={up ? '' : 'rotate-180'} />
      <span className="sr-only">{up ? 'up ' : 'down '}</span>
      {Math.abs(rounded)}
      {unit}
    </span>
  )
}
