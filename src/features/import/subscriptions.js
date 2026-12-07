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
const states =
  'al|ak|az|ar|ca|co|ct|de|fl|ga|hi|id|il|in|ia|ks|ky|la|me|md|ma|mi|mn|ms|mo|mt|ne|nv|nh|nj|nm|ny|nc|nd|oh|ok|or|pa|ri|sc|sd|tn|tx|ut|vt|va|wa|wv|wi|wy|dc'

/**
 * Bank noise at the end of a name: "PPD ID: 0000213249", "WEB ID: ...", "DES:...",
 * a date ("11/16" or "11 16") and the state before it ("PA").
 * "XFINITY MOBILE PA 11/16" → "XFINITY MOBILE", "Comcast Xfinity Cable Svcs Ppd Id:" → "Comcast Xfinity Cable Svcs"
 */
export function withoutBankNoise(name) {
  return (
    name
      .replace(/\s*\b(ppd|web|ccd|tel)\s*id\b:?.*$/i, '')
      .replace(/\s*\bdes:.*$/i, '')
      // a date at the end, with the state before it if there is one
      .replace(new RegExp(`(\\s+(${states}))?\\s+\\d{1,2}[/ ]\\d{1,2}([/ ]\\d{2,4})?\\s*$`, 'i'), '')
      .trim()
  )
}

function displayName(raw) {
  return withoutBankNoise(raw)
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
    if (t.type !== 'expense' || t.refund || !t.merchant) continue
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

/** What a charge really pays for, when the description doesn't say: the Discover card only pays for Spotify */
export const paysFor = [[/discover cap ?one|discover e-?payment/i, 'Spotify']] // the same card as subscriptionCards in categorize.js

/** Yearly memberships, for a merchant charged only once so far */
const yearlyWords = /annual|yearly|renewal|membership|costco|sam'?s club/i

/** Reference codes stuck to a merchant name: "Amazon Prime*AB12C" → "Amazon Prime" */
export const withoutCodes = (raw) => raw.replace(/\*\s*\w*\d\w*/g, ' ').replace(/\b(?=\w*\d)(?=\w*[a-z])\w+\b/gi, ' ')

/**
 * Everything you filed under the Subscriptions category, one item per subscription,
 * ready for the Subscriptions & bills list. Unlike findSubscriptions() a single
 * charge is enough: you already said it's a subscription.
 *
 * - One merchant can be two subscriptions: "APPLE.COM/BILL" at $2.99 (iCloud) and
 *   $9.99 (Apple TV) are kept apart by price (more than 30% apart).
 * - How often: from the gaps between charges. With one charge, it's yearly when the
 *   name says so (annual, renewal, membership, Costco), or when your transactions
 *   run on more than 35 days past it with no second charge (a monthly one would
 *   have charged again); otherwise monthly.
 * - A subscription whose next charge is long overdue in your transactions comes
 *   back with `active: false`, so it lands in the cancelled list. "Overdue" is
 *   measured to your latest transaction, not today, so a statement you haven't
 *   imported yet doesn't make everything look cancelled.
 *
 * `isTracked(key, name)` says whether it's already on the list.
 */
export function subscriptionsFromCategory(transactions, categoryId, today, isTracked = () => false) {
  const dataEnd = transactions.reduce((max, t) => (t.occurred_on > max ? t.occurred_on : max), '') || today
  const byMerchant = new Map()
  for (const t of transactions) {
    if (t.type !== 'expense' || t.refund || !t.merchant || !categoryId || t.category_id !== categoryId) continue
    // The first two words: reference codes and store numbers after them don't split a merchant.
    // A card that only pays for one thing is that thing, whatever the payment says ("DISCOVER
    // CAP ONE" and "DISCOVER E-PAYMENT" are both Spotify).
    const alias = paysFor.find(([p]) => p.test(t.merchant))?.[1]
    const key = alias
      ? alias.toLowerCase()
      : merchantKey(withoutCodes(t.merchant)).split(' ').slice(0, 2).join(' ') || t.merchant.toLowerCase()
    byMerchant.set(key, [...(byMerchant.get(key) ?? []), t])
  }

  const found = []
  const aliases = new Set(paysFor.map(([, name]) => name.toLowerCase()))
  for (const [merchant, all] of byMerchant) {
    // Split by price: charges within 30% of each other are the same subscription (a price rise still is).
    // Not for a card that pays for one thing: its payments vary (a month's catch-up, an old plan),
    // but it's still one subscription, priced at its latest payment.
    const clusters = aliases.has(merchant) ? [[...all]] : []
    for (const t of aliases.has(merchant) ? [] : [...all].sort((a, b) => a.amount - b.amount)) {
      const c = clusters.find((c) => t.currency === c[0].currency && t.amount <= c[0].amount * 1.3)
      if (c) c.push(t)
      else clusters.push([t])
    }

    // A lone odd-priced charge next to a regular one (a $2.18 part-month charge beside a
    // $16.40 monthly plan) is a one-off, not a second subscription
    const regular = clusters.some((c) => c.length > 1)
    for (const cluster of clusters) {
      if (regular && cluster.length === 1) continue
      const charges = cluster.sort((a, b) => a.occurred_on.localeCompare(b.occurred_on))
      const last = charges[charges.length - 1]
      const key = clusters.length > 1 ? `${merchant} ${Math.round(last.amount)}` : merchant
      const name =
        paysFor.find(([p]) => p.test(last.merchant))?.[1] ?? (displayName(withoutCodes(last.merchant)) || last.merchant)
      if (isTracked(key, name)) continue

      const gaps = charges.slice(1).map((c, i) => daysBetween(charges[i].occurred_on, c.occurred_on))
      const gap = gaps.length ? median(gaps) : null
      const onceYearly = yearlyWords.test(last.merchant) || daysBetween(last.occurred_on, dataEnd) > 35
      const match =
        (gap != null && intervals.find((iv) => gap >= iv.min && gap <= iv.max)) ||
        intervals.find((iv) => iv.frequency === (gap == null && onceYearly ? 'yearly' : 'monthly'))

      let next = step(last.occurred_on, match.frequency)
      while (next < today) next = step(next, match.frequency)

      found.push({
        key,
        merchant,
        name,
        amount: last.amount,
        currency: last.currency,
        frequency: match.frequency,
        nextDue: next,
        group: groups.find(([, p]) => p.test(`${last.merchant} ${name}`.toLowerCase()))?.[0] ?? 'Other',
        accountId: last.account_id,
        active: daysBetween(last.occurred_on, dataEnd) <= match.days * 1.6,
      })
    }
  }
  return found.sort((a, b) => a.name.localeCompare(b.name) || a.amount - b.amount)
}

/** The merchant part of a name, as subscriptionsFromCategory() groups it */
export const merchantOf = (name) => merchantKey(withoutCodes(name)).split(' ').slice(0, 2).join(' ')

/**
 * Tidies items an earlier version of the automatic adding saved once per charge,
 * named with the charge's reference code ("Amazon Prime Er4qa9du3", "Amazon Prime
 * Ot2k", ...). For each subscription found in your Subscriptions category, the
 * coded items of the same merchant become one: the closest in price is updated
 * to the right name, price, frequency and next charge, and the others are removed.
 * Items you named yourself (no code in the name) are never touched.
 *
 * Returns { update: [{ id, values }], remove: [id], covered: Set of item keys }.
 */
export function tidyCodedItems(bills, items) {
  const coded = bills.filter((b) => withoutCodes(b.name).replace(/\s+/g, ' ').trim() !== b.name.trim())
  const update = []
  const remove = []
  const covered = new Set()
  const merchants = new Set(items.map((i) => i.merchant))
  for (const merchant of merchants) {
    const mine = coded.filter((b) => merchantOf(b.name) === merchant)
    if (!mine.length) continue
    const left = [...mine]
    for (const item of items.filter((i) => i.merchant === merchant)) {
      if (!left.length) break
      left.sort((a, b) => Math.abs(a.amount - item.amount) - Math.abs(b.amount - item.amount))
      const keep = left.shift()
      covered.add(item.key)
      update.push({
        id: keep.id,
        values: {
          name: item.name,
          amount: item.amount,
          currency: item.currency,
          frequency: item.frequency,
          next_due_on: item.nextDue,
          active: item.active,
        },
      })
    }
    remove.push(...left.map((b) => b.id))
  }
  return { update, remove, covered }
}

/** Your items whose names still carry bank noise, with the cleaned name: [{ id, values: { name } }] */
export function tidyNames(bills) {
  return bills
    .map((b) => ({ b, name: withoutBankNoise(b.name) }))
    .filter(({ b, name }) => name && name !== b.name.trim())
    .map(({ b, name }) => ({ id: b.id, values: { name } }))
}
