# Personal Finance Dashboard: plan

## 1. Goal
A personal finance website where you and your partner each log in separately and track your own income, spending, cards, subscriptions, trips, goals and investments, in USD and INR. Rent, utilities and subscriptions can be marked shared, so each of you can see who pays them.

## 2. Look and feel
- Ideas from the reference designs, with our own layout and colours. No single design is copied.
- Light/dark toggle.
- Colours: placeholder greys for now, all kept in `src/styles/theme.css`. Real colours are chosen as we go.
- Collapsible left sidebar, top bar with search, rounded cards, small coloured status labels (Paid, Due, Overdue, Shared, Paid by partner).

## 3. Users and sharing
- **Separate logins.** Transactions, accounts, cards, goals, trips and investments are private to their owner.
- **Household link:** invite your partner from Settings; this connects the two logins.
- **Shared items:** only bills and subscriptions marked **"Shared"**.
  - Whoever adds a shared item picks **who pays**.
  - It appears on both dashboards. If your partner pays, yours shows **"Paid by partner"** and it is not counted in your totals.
  - Only the person who added an item can edit it.
- **"Paid by" filter (Me / Partner / All)** on the dashboard and on Subscriptions & Bills.
- No "who owes whom" and no combined finances.

## 4. Currency
- USD by default, INR supported.
- Each transaction is saved in its original currency.
- Dashboards convert to USD by default, with a USD/INR switch.
- The exchange rate is saved each day, so past totals don't change when rates move.
- USD↔INR transfers between your own accounts count as transfers, not spending.

## 5. Pages

### Dashboard
- Top number cards: total balance, income this month, spending this month, savings rate, each vs last month
- Cash-flow chart: income vs expenses, with a 7-day / 30-day / 12-month switch
- Spending by category: donut chart with a list
- Cards panel: card pictures with the combined total
- Upcoming bills and subscriptions, including "Paid by partner" items
- Recent transactions
- Goals progress
- Filters: "Exclude trips" and "Paid by"

### Budget Board
Columns follow your money through the month: **Income → Committed → Spent → Saved / Left**
- Each column shows its total; the last shows what's left to spend.
- Committed = bills and subscriptions due. Spent = what you actually bought.
- Drag a bill from Committed to Spent to mark it paid.
- Cards show who pays, currency and status.
- Month switcher to look back.

### Transactions
- Searchable, sortable table; filters for date, category, card or account, type, trip and currency
- Add, edit and delete by hand
- CSV import from your bank: match columns once, pick the card or account, preview, import
- Repeated charges spotted during import and suggested as subscriptions

### Accounts & Cards
- Card pictures with nickname, type, colour and optional last 4 digits. Full card number, expiry and CVV are never stored.
- "All cards" summary on top: combined total and split across cards
- Click a card to see only its transactions and top categories
- Bank, cash and investment accounts with balances

### Subscriptions & Bills
- Groups: Housing, Utilities, Entertainment, AI tools, Shopping, Software, Insurance, Other, plus your own
- Summary: cost per month, cost per year, active count, renewals in the next 7 days
- Charts: treemap of what you pay (boxes sized by monthly cost, coloured by group), 12-month cost bars, 30-day running total of upcoming charges
- Table: name, group, price, how often it repeats (yearly also shown monthly), currency, next charge, shared or not, who pays, "still using?"
- Price-increase alerts
- "Paid by: Me / Partner / All" filter

### Trips
- Name, dates, budget, currency
- Purchases during the trip dates suggested for it; you confirm
- Spent vs budget, breakdown (flights, stay, food, activities, shopping), spend per day
- Trip spending can be left out of normal monthly totals

### Goals
- Target, amount saved, deadline, on-track or behind

### Investments
- One entry per month: amount, currency, where it went (401k, SIP, stocks…)
- Charts: amount per month and running total
- No holdings or stock prices

### Analytics
- Month and year comparisons, income sources, top merchants
- Spending spikes: months well above average are highlighted, with the reason

### Monthly Review
- What changed most, biggest expense, savings rate, new subscriptions, why spending spiked, trip spending

### Settings
- Profile, default currency, categories, theme, invite partner, export or back up data

## 6. Tech stack
| Part | Choice |
|---|---|
| App | React + Vite (plain JavaScript, .jsx files) |
| Styling | Tailwind CSS (+ shadcn/ui pieces when needed) |
| Charts | Recharts |
| Tables | TanStack Table |
| Database and login | Supabase (Postgres, Auth, RLS privacy rules) |
| CSV reading | Papa Parse |
| Exchange rates | Free daily rates service, saved in the database |
| Hosting | Vercel (free), done last |

## 7. How Supabase fits in
```
React app ──login──▶ Supabase Auth (who you are)
    │
    └──read/write──▶ Postgres tables
                        └─ RLS rules: "you only see your own rows
                           + shared items in your household"
```
- Tables and rules are readable SQL files in `supabase/migrations/`.
- `docs/` holds beginner notes: how login works, how RLS works, how the app reads data.
- You create the free Supabase account yourself and paste two keys into `.env.local`.

## 8. Database tables
| Table | Main fields | Who can see it |
|---|---|---|
| profiles | name, default currency | Owner |
| households | links you and your partner | Both members |
| accounts | name, type (bank, card, cash, investment), currency, colour, last 4 digits | Owner |
| categories | name, colour, icon, income or expense | Owner |
| transactions | date, amount, currency, type (income, expense, transfer), category, account, merchant, note, trip | Owner |
| bills_subscriptions | name, group, amount, currency, how often, next due, shared, paid_by, created_by | Owner, plus partner if shared |
| budgets | category, month, limit | Owner |
| goals | name, target, saved, deadline | Owner |
| trips | name, dates, budget, currency | Owner |
| investments | month, amount, currency, where | Owner |
| exchange_rates | date, USD→INR rate | Everyone |

## 9. Folder layout
```
finance-dashboard/
├── PLAN.md                 ← this plan
├── docs/                   ← beginner notes on Supabase, login, RLS
├── supabase/migrations/    ← SQL for tables and privacy rules
├── src/
│   ├── app/                ← routes and the layout (sidebar, top bar)
│   ├── pages/              ← one file per page
│   ├── components/         ← shared building blocks
│   ├── features/           ← logic per area (transactions, subscriptions, trips…)
│   ├── lib/                ← theme, preferences, Supabase connection, currency, CSV
│   └── styles/theme.css    ← all colours in one place
└── .env.local              ← your Supabase keys (never committed)
```

## 10. Dropped
Send / Top up / Request / Quick payment, AI Money Coach (maybe later), "Who owes whom", detailed investments, "Add widget".

## 11. Build order (pause for review after each step)
1. ✅ **Setup:** folder, React + Vite + Tailwind, sidebar and top bar, light/dark toggle, placeholder colours
2. ✅ **Supabase:** you create the account; tables, privacy rules, login and sign-up, partner invite, docs
3. ✅ **Data:** accounts and cards (with card pictures), categories, transactions, typed entry, CSV import, USD/INR
4. ✅ **Dashboard** with charts and the cards panel
5. ✅ **Subscriptions & Bills**, with shared items and "Paid by" filter
6. ✅ **Budget Board**
7. ✅ **Trips, Goals, Investments**
8. ✅ **Analytics** with spike explanations, and **Monthly Review**
9. **Polish and put it online** (Vercel)
