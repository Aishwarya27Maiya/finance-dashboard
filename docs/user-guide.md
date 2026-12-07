# How to use the app

A plain guide to every page and the everyday steps. It explains how to use the app, not how it's built:
for that, see the numbered notes in this folder.

The month you're looking at is picked in the top bar. Every page follows it.

---

## Everyday steps

### Adding new transactions from Chase (about once a month)

1. **Download from Chase.** Get the activity CSV for **each** account (credit card and checking). Start
   the date range **on or before** the last date you imported. Overlapping is fine. Keep the files in
   Downloads, not in the project folder.
2. **Transactions → Import.** Choose the **credit card** account, then pick its CSV.
3. Lines you've imported before say **"Already imported"** and are skipped by themselves.
4. **Untick anything you added by hand** since the last import. The app can't tell that a line you
   typed is the same as the bank's line, so it would be counted twice.
5. **Check the categories.** Fix any that are wrong. The app remembers your fix for that shop next time.
   Card payments and refunds are picked out for you.
6. Click **Import**.
7. Do steps 2–6 again for the **checking** file.
8. **Accounts & cards:** compare each balance with Chase. If they match, you're done. If not, find the
   missing or doubled line. **Don't** type a new "Balance today" to force it.
9. **Subscriptions & bills:** new repeating charges are added for you. Delete any that aren't real;
   the app remembers and won't add them again.

### Adding a transaction by hand (between imports)

**Transactions → Add transaction**, then pick the tab:

| Tab          | Use it for                                                   |
| ------------ | ------------------------------------------------------------ |
| **Expense**  | Something you bought or paid                                 |
| **Income**   | Salary, tax refund, interest                                 |
| **Refund**   | Money back on a purchase, e.g. an Amazon return              |
| **Transfer** | Money between your own accounts, e.g. paying the credit card |

- Type the amount **without a minus sign**. The tab already says which way the money goes (a minus
  sign is ignored if you type one).
- For a **Refund**, "Comes off" is the category of the original purchase (e.g. Shopping). It lowers
  that category's spending instead of counting as income.
- **Remember:** at the next import, untick the bank's copy of every line you added by hand.

### Why Chase and the app can differ for a day or two

New purchases and refunds are **Pending** at Chase for 1–3 days, and the main balance in the Chase app
leaves them out. If you've added them here by hand, the app is ahead of Chase until they post.

### Setting up an account balance (once only)

When you first add an account, **import its transactions first, then enter "Balance today"**. The app
works out the starting balance from that. Entering it again later, after adding more transactions,
counts them twice.

---

## Each page

### Dashboard

Your month at a glance.

- **Four tiles:** balance across all accounts, money in, money out and savings rate (the share of
  income you didn't spend). The small ▲/▼ compares with the same days of last month; green is good
  news, red is bad.
- **Month / Year filters** at the top right. **All months** shows the whole year against last year.
- **Cash flow chart:** money in and out over 7 days, 30 days or 12 months. "Show as table" lists the
  numbers.
- **Spending donut:** where the money went, by category.

**Cards**

- **All cards:** the total spent on all your cards in the month, with a coloured bar showing each
  card's share.
- One picture per card, with what was spent on it this month.
- **Click a card** to list its purchases for the month (newest first, with category); **Close** hides
  the list. **All accounts** opens Accounts & cards.
- It counts purchases only: card payments and refunds aren't in this number. For what you owe, see
  the balance on Accounts & cards.

**Due in the next 30 days**

- Bills and subscriptions that charge in the next 30 days, soonest first, with the date and amount.
- **Click a bill** to open it on Subscriptions & bills, ready to edit.
- **You pay** is the total of the ones you pay; your partner's shared bills are listed but add $0.
- Items marked **Cancelled** or **Still using? No** aren't listed.

**Recent transactions**

- The 6 newest transactions in the month you're looking at: shop, date, category and account.
- Money in and refunds are green with a +, spending has a −, and transfers (like paying the card) are
  grey.
- **Click a transaction** to open it on the Transactions page, ready to edit.
- **See all** opens the Transactions page.

**Goals**

- Up to 4 goals, each with a progress bar, the percentage saved, "$X of $Y" and the deadline.
- **Click a goal** (or **All goals**) to open the Goals page, where you add money or new goals.

**Leave out trips**

- A tick box next to the month filters. Tick it to take trip spending out of money out, the cash
  flow chart and the donut, so a holiday doesn't make a month look expensive.
- **It only appears once a purchase is linked to a trip.** To get it: add a trip on the **Trips**
  page, then add purchases to it (press **Add to trip**, or pick the trip when adding a
  transaction). Until then there's no trip spending to leave out, so the box is hidden.

### Budget board

The month as four columns:

| Column        | What's in it                                       |
| ------------- | -------------------------------------------------- |
| **Income**    | What came in, grouped by who paid it               |
| **Committed** | Bills you still have to pay this month             |
| **Spent**     | Spending by category, next to its budget           |
| **Left**      | Income − spent − bills still to pay                |

- A bill moves to Spent by itself when its charge is imported. You can also drag it there or press
  **Mark paid** (and **Undo**).
- **Set budget** on a category gives it a monthly limit; the bar turns red when you go over.
- A new month starts with no budgets: press **Use last month's budgets**.

### Monthly review

A short report on the picked month against the month before: a one-line summary, money in and out,
what you kept, **why this month cost more** (if it did), what changed most, the biggest expenses,
trips, and new or pricier subscriptions.

### Transactions

Every transaction, newest first.

- Search and filter by month, account, type and category. Click a row to edit or delete it.
- **Add transaction** and **Import** are at the top.
- **Card payments** are tinted light blue: "✓ Card payment" on the credit card and "Paid card bill" on
  checking. They're transfers, so they're never counted as money in or out (the spending was the
  purchases).
- **Refunds** show in green with "· Refund" after the category.

### Accounts & cards

- Each card shows **This month** (what you spent on it this month) and **Balance**.
- On a credit card, the balance is **what you owe** (shown as minus): everything bought, minus refunds,minus payments. It's never zero, because each payment covers older purchases while the newest ones wait for the next bill.
- **Edit** changes the name, last 4 digits or balance. Only the last 4 digits of a card are stored.

### Subscriptions & bills

- Everything that charges you on repeat, with **per month** and **per year** totals (a yearly price is
  spread over 12 months).
- **Treemap:** bigger box, bigger cost.
- **Next 30 days:** a running total of what will charge and when.
- **Last 12 months:** what your bills actually charged.
- **Still using? No** = you *plan* to cancel it. It's still in your totals (you're still paying), but
  it drops off "Next 30 days" here and "Due in the next 30 days" on the Dashboard.
- **Cancelled** (tick it in the item's Edit form) = you *have* cancelled it. It leaves the totals, the
  Dashboard and the Budget board; press **Show cancelled** to see it again.
- **Shared** items are visible to your partner. Items your partner pays count as $0 for you. See
  [Sharing with your partner](#sharing-with-your-partner).

**How items get on the list**

There are three ways:

1. **Added for you, automatically.** Any transaction filed under the **Subscriptions**         category becomes an item on this list by itself. Example: "AMAZON PRIME" is in    Subscriptions, so
   **Amazon Prime $16.40** appears here without you doing anything.
2. **Found for you, you choose.** At the bottom, under **Missing something?**, press
   **Look for subscriptions**. The app looks through all your transactions for charges that come back
   every month or year at about the same price, and lists the ones not on your list yet under
   **Found in your transactions**. Some are real subscriptions (e.g. Google One), some aren't (e.g. a coffee shop you visit every week). **Add** only the real ones; ignore the rest.
3. **Added by you.** Press **Add** at the top and type it in (e.g. rent, insurance).

**Deleting an item for good**

If the app added something automatically (way 1) and it isn't really a subscription, **delete it**. The
app remembers that you deleted it and **won't add it back**, even when more charges from that shop
come in. Example: if a one-off purchase was filed under Subscriptions by mistake and appeared here,
delete it once and it stays gone. (Better still, also move that transaction to the right category.)

If you stopped paying for something real, don't delete it: tick **Cancelled** instead, so its history
stays.

### Trips

- Add a trip with its dates and an optional budget.
- **Found during this trip** suggests purchases from those dates (and flights or hotels booked up to
  60 days before). Untick what doesn't belong and press **Add to trip**.
- **Where it went:** the trip money split into flights, stay, food, getting around, activities,
  shopping and other.
- **Day by day:** a bar chart of how much you spent on each day of the trip, using only the purchases
  linked to it.
  - One bar per day: **Day 1** is the first day of the trip, **Day 2** the next, and so on. Point at a
    bar to see its date and amount.
  - A day with no bar means nothing was spent that day (it still shows, at $0).
  - **Before** (the first bar, if there is one) is what you paid before the trip started, like flights
    or hotels booked weeks earlier. It's kept separate so a big flight doesn't make Day 1 look huge.
  - **"… a day on average"** at the top is everything spent on the trip (including Before) divided by
    the number of trip days. Example: $1,400 over a 5-day trip is $280 a day.

### Goals

- A target, what you've saved so far and an optional deadline.
- **Add money** whenever you put money aside: any amount, any month. Some months can be bigger,
  some smaller, some nothing.
- With a deadline, the goal shows what's **left to save** and **about how much a month** that is on
  average (what's left ÷ months to the deadline). It's a guide, not a fixed amount: only the total by the
  deadline counts. Example: $7,000 left with about 13 months to go is about $547.76 a month on average.
- **On track** compares how much you've saved with how much of the time has passed. After a smaller
  month a goal may show **Behind**; a bigger month later puts it back on track.

### Investments

- What you put in (and took out) each month and year, by where the money went.
- Money taken out shows as minus.

### Analytics

The last 12 months:

- **Spending each month**, with trips on top and a dashed line for a usual month.
- Months at least 30% above a usual month are marked, with the reasons (trips, categories that cost
  more).
- **This year against last year**, **where your money came from** and **where you spent the most**.

### Settings

- **Profile:** your name and the currency totals are shown in (USD or INR).
- **Partner:** link your partner's account with an invite code. They see only bills and subscriptions
  marked Shared; everything else stays private. See [Sharing with your partner](#sharing-with-your-partner).
- **Categories:** add or rename. Renaming updates every transaction in it.
- **Sample data:** try the app with made-up data, and remove it later.
- **Export and backup:** download your data to keep a copy or open it in a spreadsheet.

---

## Sharing with your partner

Only items on **Subscriptions & bills** can be shared. **Transactions, accounts, cards, goals, trips and
budgets always stay private** to whoever added them.

### Setting it up

1. **Link your accounts (once).** In **Settings → Partner**, one of you creates an invite code and
   the other enters it in their own Settings.
2. **Mark a bill as Shared.** On **Subscriptions & bills**, add or edit a bill, tick **Shared**, and
   choose **Paid by**: **Me** or **Partner**.

### What each of you sees

Example: rent of $3,538.83, Shared, **paid by you**.

| Where                                   | Your screen                     | Your partner's screen                                   |
| --------------------------------------- | ------------------------------- | ------------------------------------------------------- |
| Subscriptions & bills list              | Rent, $3,538.83                 | Rent, shown as **"Paid by" your name**                  |
| Per month / per year totals             | Includes $3,538.83              | **$0** for it: they don't pay it                        |
| Dashboard: Due in the next 30 days      | Listed and counted in **You pay** | Listed, but adds $0                                   |
| Budget board: Committed                 | Counted as a bill still to pay  | Listed under **"Paid by" your name, "$0 to you"**        |
| Who can edit it                         | You, because you added it       | Only you: they see "Added by" your name and no Edit button |

A shared bill your partner pays works the same way, the other way round. It shows on both screens, but
**only the person who pays it counts the money**, so it's never counted twice.

| Item                   | Who sees it          | Counts for you                    |
| ---------------------- | -------------------- | --------------------------------- |
| Private, yours         | Only you             | Its full price                    |
| Shared, you pay        | Both of you          | Its full price                    |
| Shared, partner pays   | Both of you          | $0, shown as "Paid by partner"    |
| Partner's private item | Only your partner    | Never shown to you                |

The **Paid by** filter (All / Me / Partner) on Subscriptions & bills and on the Dashboard changes what's
listed. The totals always show only what you pay.

### The real payment stays private

A shared bill is a **reminder of what's due and who pays it**. The money that actually leaves the bank,
like the "Bilt Rent" transaction, is only in the transactions of the person who paid it. Your partner
never sees your transactions, balances or cards, and you never see theirs. So your partner can see that
rent is paid and by whom, but not your bank account or your other spending.

### Stopping sharing

If either of you leaves the household (**Settings → Partner**), every shared item becomes **private
again** and goes back to only the person who added it.

---

## Things to keep in mind

- **Never put bank files or card numbers in the project folder** or on GitHub.
- The **2025** numbers start on Aug 1, 2025, so comparing 2026 with 2025 looks bigger than it is.
- A payment to a card the app doesn't track (e.g. Macy's) counts as spending.
