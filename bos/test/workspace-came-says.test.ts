// What stands beside a bill on the page where a payment is agreed to: the pieces it is for are here, some are not here yet, or nobody waits for the rest.
import { describe, expect, test } from 'vitest'
import { cameSays } from '../workspace/src/buying/came-says.ts'
import type { Buy } from '../workspace/src/buying/kinds.ts'

const buy = (id: string, more: Partial<Buy> = {}): Buy => ({ id, number: id, who: 'Longtable Glass', state: 'in', day: '2026-12-20', currency: 'EUR', placed: { at: 1, by: 'ana' }, lines: [{ id: `${id}-1`, stock: 'jar', words: 'Jar', count: 10 }], steps: [], by: 'ana', at: 1, ...more })
const says = (one: Buy, others: Buy[] = [], lang: 'en' | 'vi' = 'en') => cameSays([one, ...others], [one], lang)
const two = [{ id: 'r-1', stock: 'jar', words: 'Jar', count: 2 }]

describe('whether what a bill asks for is here', () => {
  test('all of it arrived', () => { expect(says(buy('a'))).toBe('Arrived in full'); expect(says(buy('a'), [], 'vi')).toBe('Đã về đủ') })
  test('two are not here yet, and it does not promise them', () => {
    const rest = buy('b', { state: 'draft', rest: 'a', lines: two })
    expect(says(buy('a'), [rest])).toBe('Arrived, 2 pieces not here yet'); expect(says(buy('a'), [rest], 'vi')).toBe('Đã về, 2 món chưa về')
  })
  test('closed short: nothing about pieces, and never "in full"', () => {
    expect(says(buy('a'), [buy('b', { state: 'off', rest: 'a', lines: two })])).toBe('Arrived')
    expect(says(buy('a', { remainingBuy: 'gone' }))).toBe('Arrived')
  })
  test('a rest that came in two goes counts only what is still open', () => {
    expect(says(buy('a'), [buy('b', { rest: 'a' }), buy('c', { state: 'draft', rest: 'b', lines: two })])).toBe('Arrived, 2 pieces not here yet')
    expect(says(buy('a'), [buy('b', { rest: 'a' })])).toBe('Arrived in full')
  })
  test('never ordered, only written down: arrived, and no word on how much', () => expect(says(buy('a', { placed: undefined }))).toBe('Arrived'))
  test('cancelled, not here at all, and a payment for two purchases that stand differently', () => {
    expect([says(buy('a', { state: 'off' })), says(buy('a', { state: 'off' }), [], 'vi'), says(buy('a', { state: 'draft' })), cameSays([], [], 'en')]).toEqual(['Cancelled', 'Đã huỷ', 'Not here yet', ''])
    const here = buy('a'), both = (other: Buy) => cameSays([here, other], [here, other], 'en'); expect([both(buy('z')), both(buy('z', { state: 'draft' })), both(buy('z', { state: 'off' }))]).toEqual(['Arrived in full', 'Some of it is not here yet', 'Part of it is cancelled'])
  })
})
