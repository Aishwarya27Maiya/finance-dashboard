/*
  Guessing a category for an imported line.

  1. Money moving between your own accounts is saved as a transfer, so it isn't
     counted as income or spending (see ownTransfer below):
       paying off a credit card              -> Payment done
       money to or from Robinhood            -> Investment
  2. Fixed rules you asked for always win (see fixedRules below): money sent
     to your Indian account is Transfer to India (counted as money out), memberships
     like Amazon Prime are Subscriptions, Costco Gas is Gas, Bilt is Rent, PG&E
     is Bills & Utilities, Zelle and Venmo are Other, anything about tax is Tax.
  3. If you've categorised this merchant before, use the same category.
  4. Otherwise, if the file has a Category column (credit cards often do) and
     you have a category with that exact name, use it.
  5. Otherwise match keywords in the description against your category names.
  6. Otherwise leave it uncategorised for you to fill in.
*/
import { merchantKey } from './parse.js'
import { investment, paymentDone } from '../categories/cardCategories.js'

/**
 * Keywords for the starter categories, matched against the lower-cased description.
 * Checked in this order, so a more specific category wins: "Uber Eats" is
 * Food & Drink before Transport sees "Uber", "Prime Video" is a subscription
 * before Shopping sees "Amazon".
 */
const keywords = [
  [
    'Subscriptions',
    /netflix|spotify|hulu|disney|hbo|max\.com|youtube|prime video|openai|chatgpt|anthropic|claude|midjourney|github|notion|adobe|icloud|google one|dropbox|hotstar|jiocinema/,
  ],
  [
    'Groceries',
    /whole ?foods|wholefds|trader joe|sprouts|publix|wegmans|h-e-b|safeway|kroger|costco|walmart|aldi|instacart|big ?basket|blinkit|zepto|dmart|grocery|supermarket/,
  ],
  [
    'Food & Drink',
    /restaurant|cafe|coffee|starbucks|chipotle|mcdonald|doordash|uber ?eats|grubhub|swiggy|zomato|pizza|bar & grill|kitchen|dunkin|panera|chick-fil-a|subway|taco bell|tst\*|bakery/,
  ],
  ['Gas', /shell|chevron|exxon|mobil|\bbp\b|arco|valero|\b76\b|fuel|petrol|gas station|indian oil|hpcl|bpcl/],
  ['Transport', /uber(?! ?eats)|lyft|\bola\b|rapido|metro|transit|caltrain|bart|clipper|parking|toll|fastag/],
  ['Shopping', /amazon|amzn|target|best buy|ikea|flipkart|myntra|ajio|etsy|ebay|apple store/],
  [
    'Bills & Utilities',
    /electric|power|water|gas co|comcast|xfinity|verizon|at&t|t-mobile|internet|broadband|airtel|jio|bescom|utility|pg&e|pge|con ?ed|insurance/,
  ],
  ['Rent', /\brent\b|lease|apartment|property management|landlord/],
  [
    'Health & Wellness',
    /pharmacy|cvs|walgreens|rite aid|apollo|hospital|clinic|dental|dentist|doctor|medical|optometr|vision|gym|fitness|yoga|peloton|equinox|24 hour fitness|planet fitness/,
  ],
  ['Personal', /salon|barber|haircut|\bspa\b|nails?\b|sephora|ulta|cosmetic/],
  [
    'Home',
    /home depot|lowe'?s|ace hardware|wayfair|bed bath|crate & barrel|pottery barn|west elm|furniture|hardware|pepperfry|urban ladder/,
  ],
  [
    'Entertainment',
    /cinema|movie|theat(er|re)|\bamc\b|regal|fandango|ticketmaster|stubhub|eventbrite|concert|bowling|steam ?games|playstation|xbox|nintendo|bookmyshow|pvr|inox/,
  ],
  ['Professional Services', /attorney|lawyer|law office|legalzoom|\bcpa\b|accountant|notary|ups store|fedex office/],
  [
    'Travel',
    /airline|airways|delta|united|american air|southwest|indigo|air india|vistara|hotel|marriott|hilton|airbnb|booking\.com|expedia|makemytrip/,
  ],
  ['Gifts & Donations', /gift|flowers|florist|donation|donate|charity|gofundme|red cross|unicef/],
  ['Salary', /payroll|salary|direct dep/],
  ['Freelance', /upwork|fiverr|invoice|consulting/],
  ['Interest & dividends', /interest|dividend/],
]
const patternFor = new Map(keywords)

/** The category the card or bank already gave a line, e.g. "Food & Drink", if you have one with that name */
export function categoryFromBank(bankCategory, type, categories) {
  const name = bankCategory?.trim().toLowerCase()
  if (!name) return null
  return categories.find((c) => c.kind === type && c.name.trim().toLowerCase() === name)?.id ?? null
}

export function guessCategory(
  description,
  type,
  categories,
  history, // merchantKey → category id you used before
  bankCategory = null, // the card's own category for this line, when the file has one
  accountKind = null, // the kind of account the file is from, e.g. 'credit_card'
) {
  // Money between your own accounts: saved as a transfer, labelled with its category
  const transfer = ownTransfer(description, type, accountKind)
  if (transfer) return categoryIdNamed(categories, transfer.category)

  // Money back on a card (a refund) goes under the spending category it came off, e.g. Travel
  if (isCardRefund(description, type, accountKind))
    return guessCategory(description, 'expense', categories, history, bankCategory, accountKind)

  // Your fixed rules win over everything else
  const fixed = fixedCategory(description, type)
  if (fixed) {
    const id = categoryIdNamed(categories, fixed, type)
    if (id) return id
  }

  const key = merchantKey(description)
  const remembered = history.get(key)
  if (remembered && categories.some((c) => c.id === remembered && c.kind === type)) return remembered

  const fromBank = categoryFromBank(bankCategory, type, categories)
  if (fromBank) return fromBank

  const text = description.toLowerCase()
  const mine = categories.filter((c) => c.kind === type)
  for (const [name, pattern] of keywords) {
    const c = mine.find((x) => x.name === name)
    if (c && pattern.test(text)) return c.id
  }
  // Your own categories match by name, e.g. a "Pets" category matches "PETCO PETS"
  for (const c of mine) {
    if (!patternFor.has(c.name) && c.name.length > 3 && text.includes(c.name.toLowerCase())) return c.id
  }
  return null
}

/** The id of your category with this name (of this kind, when given), or null */
export function categoryIdNamed(categories, name, kind = null) {
  const lower = name.toLowerCase()
  return categories.find((c) => c.name.toLowerCase() === lower && (!kind || c.kind === kind))?.id ?? null
}

/** The id of your Payment done category, or null */
export function paymentDoneId(categories) {
  return categoryIdNamed(categories, paymentDone)
}

/*
  Paying off a credit card shows up twice, once on each statement:
    on the card:  money in,  "Payment Thank You-Mobile", "AUTOMATIC PAYMENT - THANK"   -> side 'card'
    on the bank:  money out, "CHASE CREDIT CRD AUTOPAY"   -> side 'bank'
  Neither is income or spending (the spending was the purchases on the card),
  so both are saved as transfers, which every total leaves out.
  The same patterns are in supabase/migrations/20261203000006_card_categories.sql.
*/
const thankYou = /payment\s*-?\s*thank\s*you/i
// Card side: money in on a card that says it's a payment. Other money in on a card is a refund.
const paymentIn = /payment|auto ?pay|pymt|\bpmt\b|thank you/i
// Bank side: a card word and a payment word, or a card-only brand and a payment word
// ("Payment to Chase card ending 1234", "MACYS ONLINE PMT")
const cardWords = /credit ?(card|crd)|card ?member|cc ?(payment|pymt|pmt|bill)|card ending|payment to .{0,40}card/i
const cardBrands = /amex|american express|discover|apple ?card|applecard|macy'?s/i
const paymentWords = /pay|pymt|pmt|bill/i

/** 'card', 'bank' or null: whether this line is paying off a credit card, and which statement it's on */
export function cardPaymentSide(description, type, accountKind) {
  if (
    type === 'income' &&
    (thankYou.test(description) || (accountKind === 'credit_card' && paymentIn.test(description)))
  )
    return 'card'
  if (
    type === 'expense' &&
    accountKind !== 'credit_card' &&
    (cardWords.test(description) || cardBrands.test(description)) &&
    paymentWords.test(description)
  )
    return 'bank'
  return null
}

/**
 * Money out to your Indian account: Wise ("Wise Ltd TrnWise", "CONSUMER ONLINE"),
 * Remitly, wires and their fee ("ONLINE DOMESTIC WIRE FEE") and anything else
 * that says "transfer".
 */
const toIndia = /\bwise\b|trnwise|remitly|consumer online|wire fee|transfer/i
/**
 * Paying a card that only pays for one subscription is that subscription, not a
 * card payment: the Discover card ("DISCOVER CAP ONE", "DISCOVER E-PAYMENT") only pays for Spotify.
 */
export const subscriptionCards = /discover cap ?one|discover e-?payment/i

/** Money to or from Robinhood */
const toInvestments = /robinhood/i

/**
 * Money moving between your own accounts, as { side, category }, or null:
 *   paying off a credit card       -> Payment done (side 'card' or 'bank', see cardPaymentSide)
 *   money to or from Robinhood     -> Investment (side 'bank' going out, 'card' coming in)
 * Side 'card' means the money came into this account; 'bank' means it left.
 * Both are saved as transfers, which no total counts as income or spending.
 */
export function ownTransfer(description, type, accountKind) {
  if (type === 'expense' && subscriptionCards.test(description)) return null // see subscriptionCards
  const side = cardPaymentSide(description, type, accountKind)
  if (side) return { side, category: paymentDone }
  if (toInvestments.test(description)) return { side: type === 'income' ? 'card' : 'bank', category: investment }
  return null
}

/**
 * Money back on a credit card that isn't a payment ("AIRBNB * HM…" on the card's
 * statement): a refund. It's saved as money in under the spending category it came
 * off, and every total takes it off your spending (see toTransaction in
 * transactions/api.js), so a refunded booking doesn't count as spent.
 */
export function isCardRefund(description, type, accountKind) {
  return type === 'income' && accountKind === 'credit_card' && !ownTransfer(description, type, accountKind)
}

/**
 * Rules you asked for, checked before your history and the card's own category.
 * [category, kind it applies to, pattern]. Memberships first, so
 * "COSTCO *ANNUAL RENEWAL" is a subscription and "COSTCO GAS #123" is Gas.
 */
const taxWords = /tax(?!i)|\birs\b|ark penny|turbo ?tax|h ?& ?r block/i

export const fixedRules = [
  [
    'Subscriptions',
    'expense',
    /amazon ?prime|amzn ?prime|prime ?video|prime membership|costco.*(renewal|membership)|sam'?s club.*(renewal|membership)/i,
  ],
  // Money sent to India is money out (spending), filed under Transfer to India
  ['Transfer to India', 'expense', toIndia],
  ['Gas', 'expense', /costco gas/i],
  ['Subscriptions', 'expense', subscriptionCards],
  ['Rent', 'expense', /\bbilt\b|biltrent/i],
  ['Bills & Utilities', 'expense', /pgande|pg ?& ?e|pg and e|xfinity|comcast/i],
  ['Other', 'expense', /zelle|venmo/i],
  ['Other income', 'income', /zelle|venmo/i],
  // Anything about tax, paid or refunded: "FRANCHISE TAX BD CASTTAXRFD", "IRS TREAS 310 TAX REF",
  // "STATEOFMICHIGAN INCOME TAX", "IN *ARK PENNY CORP". "Taxi" isn't tax.
  ['Tax', 'expense', taxWords],
  ['Tax', 'income', taxWords],
]

/** The category name a fixed rule gives this line, or null */
export function fixedCategory(description, type) {
  return fixedRules.find(([, kind, pattern]) => kind === type && pattern.test(description))?.[0] ?? null
}

/**
 * An imported line as a transfer (see ownTransfer). The other side is left
 * empty because that account may not be imported, or is in another currency;
 * balances still come out right (the bank goes down, the card's debt goes down).
 */
export function asTransfer(row, side, accountId) {
  if (side === 'card') return { ...row, type: 'transfer', account_id: null, transfer_account_id: accountId }
  if (side === 'bank') return { ...row, type: 'transfer', account_id: accountId, transfer_account_id: null }
  return row
}

/** Memberships (Amazon Prime, Costco annual renewal) are always Subscriptions */
export const isMembership = (description) => fixedRules[0][2].test(description)

export const asCardPayment = asTransfer
