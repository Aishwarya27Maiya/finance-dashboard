/*
  Guessing a category for an imported line.

  1. If you've categorised this merchant before, use the same category.
  2. Otherwise match keywords in the description against your category names.
  3. Otherwise leave it uncategorised for you to fill in.
*/
import { merchantKey } from './parse.js'

/** Keywords for the starter categories. Matched against the lower-cased description. */
const keywords = {
  Groceries:
    /whole ?foods|trader joe|safeway|kroger|costco|walmart|aldi|instacart|big ?basket|blinkit|zepto|dmart|grocery|supermarket/,
  'Dining out':
    /restaurant|cafe|coffee|starbucks|chipotle|mcdonald|doordash|uber ?eats|grubhub|swiggy|zomato|pizza|bar & grill|kitchen/,
  Transport: /uber|lyft|ola|rapido|metro|transit|shell|chevron|exxon|bp |fuel|petrol|gas station|parking|toll|fastag/,
  Shopping: /amazon|amzn|target|best buy|ikea|flipkart|myntra|ajio|etsy|ebay|apple store/,
  Subscriptions:
    /netflix|spotify|hulu|disney|hbo|max\.com|youtube|prime video|openai|chatgpt|anthropic|claude|midjourney|github|notion|adobe|icloud|google one|dropbox|hotstar|jiocinema/,
  Utilities:
    /electric|power|water|gas co|comcast|xfinity|verizon|at&t|t-mobile|internet|broadband|airtel|jio|bescom|utility/,
  Rent: /rent|lease|apartment|property management|landlord/,
  Health: /pharmacy|cvs|walgreens|apollo|hospital|clinic|dental|doctor|medical|insurance/,
  Travel:
    /airline|airways|delta|united|american air|southwest|indigo|air india|vistara|hotel|marriott|hilton|airbnb|booking\.com|expedia|makemytrip/,
  Gifts: /gift|flowers|florist/,
  Salary: /payroll|salary|direct dep/,
  Freelance: /upwork|fiverr|invoice|consulting/,
  'Interest & dividends': /interest|dividend/,
}

export function guessCategory(
  description,
  type,
  categories,
  history, // merchantKey → category id you used before
) {
  const key = merchantKey(description)
  const remembered = history.get(key)
  if (remembered && categories.some((c) => c.id === remembered && c.kind === type)) return remembered

  const text = description.toLowerCase()
  for (const c of categories) {
    if (c.kind !== type) continue
    const pattern = keywords[c.name]
    if (pattern?.test(text)) return c.id
    // Your own categories match by name, e.g. a "Pets" category matches "PETCO PETS"
    if (!pattern && c.name.length > 3 && text.includes(c.name.toLowerCase())) return c.id
  }
  return null
}
