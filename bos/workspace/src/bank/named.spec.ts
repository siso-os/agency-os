import { expect, it } from 'vitest'
import type { Entry } from '../base/model.ts'
import { withReferences } from './books.ts'
import { guesses, type Due, type World } from './match.ts'

const invoice = (n: number, cents: number, customer = 'a'): Due => ({ of: 'bill', id: String(n), number: 'INV-' + n, cents, whole: cents, customer, who: 'Customer', way: 'in', from: '2026-01-01', due: '2026-01-02' })
const line = (words: string, cents: number): Entry => ({ id: 'line', on: '2026-01-02', n: 1, account: 'main', statement: 's', by: 'me', at: 1, words, cents })
const world = (): World => ({ currency: 'VND', dues: [invoice(1, 300000), invoice(2, 200000), invoice(3, 200000, 'b'), invoice(9, 480000)], spent: [], spares: [], others: [], habits: [], past: [], noted: [], accounts: [] })
it.each(['INV-1-INV-2', 'inv-1 inv-2', 'transfer INV-2 INV-1 INV-2'])('makes one exact bundle for %s', words => {
  const all = guesses(line(words, 500000), world())
  expect(all).toHaveLength(1)
  expect(all[0]).toMatchObject({ sure: true, worth: 100 })
  expect(all[0]?.acts.map(one => one.cents).sort()).toEqual([200000, 300000])
})
it.each([
  ['INV-1-INV-2', 480000, 'short'], ['INV-1 INV-2', 500001, 'over'], ['INV-1 INV-3', 500000, 'mixed_customers'],
  ['INV-1-INV-99', 480000, 'unknown_code'], ['INV-1-INV-2 INV-3', 480000, 'multiple_groups'],
] as const)('keeps the reason for %s and suppresses amount guesses', (words, cents, issue) => {
  const one = line(words, cents), w = world()
  expect(withReferences(one, w).refIssue).toBe(issue)
  expect(guesses(one, w)).toEqual([])
})
it('checks already paid before collection and identity, and never groups anonymous buyers', () => {
  const w = world(), one = line('INV-1 INV-2', 500000)
  delete w.dues[0]!.customer
  expect(withReferences(one, w).refIssue).toBe('mixed_customers')
  w.dues[0]!.supplierCollected = true
  expect(withReferences(one, w).refIssue).toBe('supplier_collected')
  w.spent.push(w.dues.splice(1, 1)[0]!)
  expect(withReferences(one, w).refIssue).toBe('already_paid')
  expect(guesses(one, w)).toEqual([])
})
it('takes the name on the invoices where a customer has no record, and never a blank one', () => {
  const w = world(), one = line('INV-1 INV-2', 500000)
  for (const due of w.dues.slice(0, 2)) delete due.customer
  expect(guesses(one, w)[0]).toMatchObject({ sure: true })
  w.dues[1]!.who = 'Somebody else'
  expect(withReferences(one, w).refIssue).toBe('mixed_customers')
  for (const due of w.dues.slice(0, 2)) due.who = ''
  expect(withReferences(one, w).refIssue).toBe('mixed_customers')
})
it('keeps the order a payment names, also where an invoice has the same number', () => {
  const w = world()
  w.dues = [{ ...invoice(1007, 80000, 'b'), who: 'Other' }, { ...invoice(1007, 120000), of: 'order', id: 'o', number: '1007' }]
  expect(guesses(line('Order 1007', 120000), w)[0]).toMatchObject({ sure: true, acts: [{ do: 'pay', of: 'order', id: 'o', cents: 120000 }] })
})
