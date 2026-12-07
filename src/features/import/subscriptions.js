/*
  Spotting subscriptions in your transactions.

  A charge looks like a subscription when the same merchant charges you
  about the same amount (within 25%, so a price rise still counts) at a regular interval: weekly, monthly,
  every three months or yearly, and the last charge was recent.
*/
import { merchantKey } from './parse.js'

const intervals = [
  { frequency: 'weekly', days: 7, min: 6, max: 8, minCharges: 4 },
  { frequency: 'monthly', days: 30, min: 26, max: 35, minCharges: 3 },
  { frequency: 'quarterly', days: 91, min: 84, max: 98, minCharges: 2 },
  { frequency: 'yearly', days: 365, min: 350, max: 380, minCharges: 2 },
]

const groups = [
  ['AI tools', /openai|chatgpt|anthropic|claude|midjourney|perplexity|cursor|copilot|gemini/],
  [
    'Entertainment',
    /netflix|spotify|hulu|disney|hbo|max|youtube|prime video|apple tv|hotstar|jiocinema|audible|playstation|xbox|nintendo/,
  ],
  ['Shopping', /amazon prime|amzn prime|prime membership|costco|walmart\+|instacart/],
  ['Software', /github|notion|adobe|icloud|google one|google storage|dropbox|microsoft|figma|1password|canva/],
  ['Utilities', /electric|water|comcast|xfinity|verizon|at&t|t-mobile|internet|airtel|jio|broadband|phone/],
  ['Insurance', /insurance|geico|state farm|progressive|lic\b/],
  ['Housing', /rent|lease|hoa|property/],
]

function daysBetween(a, b) {
  const [ay, am, ad] = a.split('-').map(Number)
  const [by, bm, bd] = b.split('-').map(Number)
  return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / 86_400_000)
}

/** One step forward: 7 days for weekly, otherwise whole calendar months (Jan 31 → Feb 28) */
function step(iso, frequency) {
  const [y, m, d] = iso.split('-').map(Number)
  if (frequency === 'weekly') return new Date(Date.UTC(y, m - 1, d + 7)).toISOString().slice(0, 10)
  const months = frequency === 'monthly' ? 1 : frequency === 'quarterly' ? 3 : 12
  const lastDay = new Date(Date.UTC(y, m - 1 + months + 1, 0)).getUTCDate()
  return new Date(Date.UTC(y, m - 1 + months, Math.min(d, lastDay))).toISOString().slice(0, 10)
}

const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b)
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2
}

/** "NETFLIX.COM" → "Netflix", "OPENAI *CHATGPT SUBSCR 4471" → "Openai Chatgpt Subscr" */
function displayName(raw) {
  return raw
    .replace(/^(upi|imps|neft( cr| dr)?|ach( d| c)?|nach|pos|ecom)[\s\-:/]+/i, '') // bank payment-method prefixes
    .replace(/[-/]/g, ' ')
    .replace(/\.(com|net|io|in|co)\b/gi, '')
    .replace(/[*#_]/g, ' ')
    .replace(/\d{3,}/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 40)
    .toLowerCase()
    .split(' ')
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : w))
    .join(' ')
}

export function findSubscriptions(transactions, today) {
  const byMerchant = new Map()
  for (const t of transactions) {
    if (t.type !== 'expense' || !t.merchant) continue
    const key = merchantKey(t.merchant).split(' ').slice(0, 3).join(' ')
    if (key.length < 3) continue
    const list = byMerchant.get(key) ?? []
    list.push(t)
    byMerchant.set(key, list)
  }

  const found = []
  for (const [key, all] of byMerchant) {
    const charges = [...all].sort((a, b) => a.occurred_on.localeCompare(b.occurred_on))
    if (charges.length < 2) continue

    // Keep the charges close to the typical amount (allows a price rise, ignores one-off bigger purchases)
    const typical = median(charges.map((c) => c.amount))
    const regular = charges.filter((c) => Math.abs(c.amount - typical) <= typical * 0.25)
    if (regular.length < 2) continue

    const gaps = regular.slice(1).map((c, i) => daysBetween(regular[i].occurred_on, c.occurred_on))
    const gap = median(gaps)
    const match = intervals.find((iv) => gap >= iv.min && gap <= iv.max)
    if (!match || regular.length < match.minCharges) continue
    // Most gaps should fit the pattern
    if (gaps.filter((g) => g >= match.min && g <= match.max).length < gaps.length * 0.7) continue

    const last = regular[regular.length - 1]
    // Stopped long ago? Then it's probably cancelled
    if (daysBetween(last.occurred_on, today) > match.days * 1.6) continue

    let next = step(last.occurred_on, match.frequency)
    while (next < today) next = step(next, match.frequency)

    const name = displayName(last.merchant)
    const text = last.merchant.toLowerCase()
    found.push({
      key,
      name,
      amount: last.amount,
      currency: last.currency,
      frequency: match.frequency,
      lastCharged: last.occurred_on,
      nextDue: next,
      charges: regular.length,
      group: groups.find(([, p]) => p.test(text))?.[0] ?? 'Other',
      accountId: last.account_id,
    })
  }
  return found.sort((a, b) => b.amount - a.amount)
}
