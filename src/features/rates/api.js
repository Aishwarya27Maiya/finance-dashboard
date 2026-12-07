import { useQuery } from '@tanstack/react-query'
import { useCallback } from 'react'
import { addDays, daysBetween, todayISO } from '@/lib/dates'
import { convert } from '@/lib/money'
import { usePreferences } from '@/lib/preferences'
import { keys } from '@/lib/queries'
import { supabase } from '@/lib/supabase' // sorted by date

/*
  USD → INR exchange rates, one per working day.

  1. Look in our exchange_rates table for the dates we need.
  2. If there are gaps, ask frankfurter.dev (free European Central Bank data)
     for that date range and save the answer with save_exchange_rates().
  3. Weekends and holidays have no rate; we use the most recent earlier one.

  Rates are saved once and never change, so a total from March stays the
  same even if the rupee moves later.
*/

async function readSaved(from, to) {
  const { data, error } = await supabase
    .from('exchange_rates')
    .select('rate_date, usd_to_inr')
    .gte('rate_date', from)
    .lte('rate_date', to)
    .order('rate_date')
  if (error) throw new Error(error.message)
  return { dates: data.map((r) => r.rate_date), rates: data.map((r) => Number(r.usd_to_inr)) }
}

/** True when the saved rates leave a gap longer than a long weekend */
function hasGaps(table, from, to) {
  const { dates } = table
  if (dates.length === 0) return true
  if (daysBetween(from, dates[0]) > 4) return true
  if (daysBetween(dates[dates.length - 1], to) > 4) return true
  for (let i = 1; i < dates.length; i++) if (daysBetween(dates[i - 1], dates[i]) > 5) return true
  return false
}

async function downloadAndSave(from, to) {
  const res = await fetch(`https://api.frankfurter.dev/v1/${from}..${to}?base=USD&symbols=INR`)
  if (!res.ok) throw new Error(`Exchange-rate service answered ${res.status}`)
  const body = await res.json()
  const rows = Object.entries(body.rates).map(([date, r]) => ({ date, rate: r.INR }))
  if (rows.length) await supabase.rpc('save_exchange_rates', { rates: rows })
}

async function loadRates(from, to) {
  // Start a week early so the first days of the range have an earlier rate to fall back on
  const start = addDays(from, -7)
  const end = to > todayISO() ? todayISO() : to
  let table = await readSaved(start, end)
  if (hasGaps(table, start, end)) {
    try {
      await downloadAndSave(start, end)
      table = await readSaved(start, end)
    } catch {
      // Offline or the service is down: carry on with whatever rates we have
    }
  }
  // Nothing saved in range (e.g. a future month)? Use the latest known rate.
  if (table.dates.length === 0) {
    const { data } = await supabase
      .from('exchange_rates')
      .select('rate_date, usd_to_inr')
      .order('rate_date', { ascending: false })
      .limit(1)
    if (data?.[0]) table = { dates: [data[0].rate_date], rates: [Number(data[0].usd_to_inr)] }
  }
  return table
}

/** Rate on a date: that day's, else the closest earlier one, else the closest later one */
function rateOn(table, date) {
  const { dates, rates } = table
  if (dates.length === 0) return null
  let lo = 0
  let hi = dates.length - 1
  let best = -1
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    if (dates[mid] <= date) {
      best = mid
      lo = mid + 1
    } else hi = mid - 1
  }
  return rates[best === -1 ? 0 : best]
}

/**
 * Gives a function that turns any amount into the currency picked in the top bar.
 *
 *   const { toDisplay } = useConverter(from, to)
 *   toDisplay(500, 'INR', '2026-12-01') // → about 5.41 when showing USD
 */
export function useConverter(from, to) {
  const { currency: display } = usePreferences()
  const query = useQuery({ queryKey: keys.rates(from, to), queryFn: () => loadRates(from, to), staleTime: Infinity })
  const table = query.data

  const toDisplay = useCallback(
    (amount, currency, date) => convert(amount, currency, display, table ? rateOn(table, date) : null),
    [display, table],
  )

  return { display, toDisplay, ready: query.isSuccess, rateOn: (date) => (table ? rateOn(table, date) : null) }
}
