// Keeps the dashboard's lists clickable, and the pages they open able to open the item.
// Run with: npm test
//
// There's no browser here, so this reads the page files: every dashboard list item
// must be a link, and the page it points at must read the ?edit= it's given.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

const read = (path) => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8')
const dashboard = read('pages/DashboardPage.jsx')

/** The source of one component in the dashboard file, up to the next one */
function component(name) {
  const start = dashboard.indexOf(`function ${name}(`)
  assert.ok(start >= 0, `${name} is missing from the dashboard`)
  const end = dashboard.indexOf('\nfunction ', start + 1)
  return dashboard.slice(start, end < 0 ? undefined : end)
}

/** Each item in the component's list (`<li …>` to `</li>`) is wrapped in a link */
function everyItemIsALink(name) {
  const items = component(name).match(/<li\b[\s\S]*?<\/li>/g) ?? []
  assert.ok(items.length > 0, `${name} has no list items`)
  for (const item of items) assert.match(item, /<Link\b/, `an item in ${name} can't be clicked`)
}

test('a goal on the dashboard opens Goals', () => {
  everyItemIsALink('GoalsPanel')
  assert.match(component('GoalsPanel'), /to="\/goals"/)
})

test('a bill due soon opens that bill on Subscriptions & bills', () => {
  everyItemIsALink('UpcomingBills')
  assert.match(component('UpcomingBills'), /\/subscriptions\?edit=\$\{b\.id\}/)
  assert.match(read('pages/SubscriptionsPage.jsx'), /params\.get\('edit'\)/)
})

test('a recent transaction opens that transaction on Transactions', () => {
  everyItemIsALink('RecentTransactions')
  assert.match(component('RecentTransactions'), /\/transactions\?edit=\$\{t\.id\}/)
  assert.match(read('pages/TransactionsPage.jsx'), /params\.get\('edit'\)/)
})

test('a page that fails to open shows a message, not a blank screen', () => {
  const layout = read('app/Layout.jsx')
  assert.match(layout, /<PageError\b[\s\S]*<Outlet \/>[\s\S]*<\/PageError>/)
})
