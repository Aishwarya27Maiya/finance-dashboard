import { createContext, useContext, useState } from 'react'
import { monthKeyOf } from '@/lib/month'

const CURRENCY_KEY = 'fd-currency'
const TRIPS_KEY = 'fd-leave-out-trips'

const PreferencesContext = createContext(null)

/** The display currency (USD by default), the month being viewed and the trips switch, shared by every page. */
export function PreferencesProvider({ children }) {
  const [currency, setCurrencyState] = useState(() => (localStorage.getItem(CURRENCY_KEY) === 'INR' ? 'INR' : 'USD'))
  const [currentMonth] = useState(() => monthKeyOf(new Date()))
  const [month, setMonth] = useState(currentMonth)
  // Leave trip spending out of the dashboard's monthly totals (remembered in this browser)
  const [leaveOutTrips, setLeaveOutTripsState] = useState(() => localStorage.getItem(TRIPS_KEY) === '1')

  function setLeaveOutTrips(on) {
    localStorage.setItem(TRIPS_KEY, on ? '1' : '0')
    setLeaveOutTripsState(on)
  }

  function setCurrency(c) {
    localStorage.setItem(CURRENCY_KEY, c)
    setCurrencyState(c)
  }

  return (
    <PreferencesContext.Provider
      value={{ currency, setCurrency, month, setMonth, currentMonth, leaveOutTrips, setLeaveOutTrips }}
    >
      {children}
    </PreferencesContext.Provider>
  )
}

export function usePreferences() {
  const ctx = useContext(PreferencesContext)
  if (!ctx) throw new Error('usePreferences must be used inside <PreferencesProvider>')
  return ctx
}
