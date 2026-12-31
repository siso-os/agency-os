import { expect, it } from 'vitest'
import { exact } from '../till/said.ts'
import { paysWords } from './stands-say.ts'

it('omits only the full unpaid total and retains the balance after a partial payment', () => {
  const pot = { worth: 6100, owes: 6100, spare: 0, currency: 'USD' }
  expect(paysWords(pot, 'en')).toBe('to pay')
  expect(paysWords(pot, 'vi')).toBe('còn phải thu')
  expect(paysWords({ ...pot, owes: 2000 }, 'en')).toBe(exact(2000, 'USD') + ' to pay')
  expect(paysWords({ ...pot, owes: 2000 }, 'vi')).toBe(exact(2000, 'USD') + ' còn phải thu')
  expect(paysWords({ ...pot, owes: 0 }, 'en')).toBe('Paid')
})
