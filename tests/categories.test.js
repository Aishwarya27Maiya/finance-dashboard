// Tests for switching to the credit card's category names. Run with: npm test
import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  cardCategories,
  incomeCardCategories,
  planCardCategories,
  planIsEmpty,
} from '../src/features/categories/cardCategories.js'

const expense = (id, name) => ({ id, name, kind: 'expense' })

test('old starter list: renamed, Health removed, the rest added', () => {
  const plan = planCardCategories([
    expense('1', 'Rent'),
    expense('2', 'Utilities'),
    expense('3', 'Groceries'),
    expense('4', 'Dining out'),
    expense('5', 'Shopping'),
    expense('6', 'Health'),
    expense('7', 'Travel'),
    expense('8', 'Gifts'),
    { id: '9', name: 'Salary', kind: 'income' },
  ])
  assert.deepEqual(plan.rename, [
    { id: '4', name: 'Food & Drink' },
    { id: '8', name: 'Gifts & Donations' },
    { id: '2', name: 'Bills & Utilities' },
  ])
  assert.deepEqual(plan.remove, ['6'])
  assert.deepEqual(plan.add, [
    { kind: 'expense', name: 'Personal' },
    { kind: 'expense', name: 'Gas' },
    { kind: 'expense', name: 'Professional Services' },
    { kind: 'expense', name: 'Home' },
    { kind: 'expense', name: 'Health & Wellness' },
    { kind: 'expense', name: 'Entertainment' },
    { kind: 'expense', name: 'Other' },
    { kind: 'expense', name: 'Transfer to India' },
    { kind: 'expense', name: 'Tax' },
    { kind: 'expense', name: 'Investment' },
    { kind: 'income', name: 'Payment done' },
    { kind: 'income', name: 'Other income' },
    { kind: 'income', name: 'Tax' },
  ])
})

test('after the switch there is nothing left to do', () => {
  const plan = planCardCategories([
    ...cardCategories.map((name, i) => expense(String(i), name)),
    ...incomeCardCategories.map((name) => ({ id: name, name, kind: 'income' })),
  ])
  assert.ok(planIsEmpty(plan))
})

test('new name already there: the old one is removed instead of renamed', () => {
  const plan = planCardCategories([expense('a', 'Dining out'), expense('b', 'Food & Drink')])
  assert.deepEqual(plan.rename, [])
  assert.deepEqual(plan.remove, ['a'])
  assert.ok(!plan.add.some((a) => a.name === 'Food & Drink'))
})

test('names match whatever the case, and income categories are never touched', () => {
  const plan = planCardCategories([expense('a', 'dining out'), { id: 'b', name: 'Health', kind: 'income' }])
  assert.deepEqual(plan.rename, [{ id: 'a', name: 'Food & Drink' }])
  assert.deepEqual(plan.remove, [])
})

test('Payment done is an income category, even if an expense one has that name', () => {
  const plan = planCardCategories([expense('x', 'Payment done')])
  assert.ok(plan.add.some((a) => a.kind === 'income' && a.name === 'Payment done'))
})
