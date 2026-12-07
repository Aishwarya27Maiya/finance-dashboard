import { useEffect, useRef, useState } from 'react'

/*
  A number that glides to its new value (used by the dashboard tiles and the
  Subscriptions 12-month total). Shown straight away for anyone whose system
  asks for reduced motion.
*/
export const reducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** A number that glides from where it was to `target` */
export function useCountUp(target, duration = 900) {
  const [shown, setShown] = useState(reducedMotion() ? target : 0)
  const from = useRef(0)
  useEffect(() => {
    if (target == null || reducedMotion()) return
    const start = performance.now()
    const begin = from.current
    let frame
    const step = (t) => {
      const p = Math.min(1, (t - start) / duration)
      const eased = 1 - (1 - p) ** 3
      const v = begin + (target - begin) * eased
      setShown(v)
      from.current = v
      if (p < 1) frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [target, duration])
  // With reduced motion the number is simply shown, no counting
  return reducedMotion() ? target : shown
}
