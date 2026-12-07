/*
  The starting balance that makes an account match your bank today.
  Plain function, tested in tests/accounts.test.js.

  The app's balance is: starting balance + everything that happened since.
  So if you know today's real balance:
    starting balance = today's real balance − (app's balance now − starting balance now)
*/
export function openingForToday(todayBalance, balanceNow, openingNow) {
  const moved = balanceNow - openingNow
  return Math.round((todayBalance - moved) * 100) / 100
}
