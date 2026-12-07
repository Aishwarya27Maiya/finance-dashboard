// Tests for setting an account's balance to match the bank. Run with: npm test
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { openingForToday } from '../src/features/accounts/calc.js'

test('the starting balance is worked out from what the bank shows today', () => {
  // Starting balance was typed as today's $8,000, then a year of imports added $3,200 more
  assert.equal(openingForToday(8000, 11200, 8000), 4800)
  // Started at 0: the app shows −$1,250.40 from imports, the bank shows $2,100.10
  assert.equal(openingForToday(2100.1, -1250.4, 0), 3350.5)
  // A card: owes $420 today, the app thinks −$900 from a starting −$100
  assert.equal(openingForToday(-420, -900, -100), 380)
})
