import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { arrived, setOut, took } from '../workspace/src/debts/acts.ts'
import { debtors } from '../workspace/src/debts/owed.ts'
import { onTheWay } from '../workspace/src/debts/way.ts'

const TODAY = '2026-06-18'
const bill = { id: 'inv', way: 'in', number: 'INV-1', who: 'Alder', currency: 'VND', lines: [{ id: 'l', words: 'Beans', count: 1, price: 200_000 }], tax: '0', state: 'sent', sent: '2026-06-01', due: '2026-06-10', by: 'u', at: 1 }
const opening = { id: 'ob', number: 'OB-0001', who: 'Alder', cents: 200_000, currency: 'VND', on: '2026-06-01', due: '2026-06-10', words: 'Old book', by: 'u', at: 1 }
const shop = (more: object) => new Box(memorySource(), { house: [{ id: 'house', name: 'Quay', currency: 'VND', lang: 'en', zone: 'UTC', me: 'u' } as never], ...more })
const owes = (box: Box) => debtors(box, TODAY)[0]?.owes ?? 0

beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date(`${TODAY}T09:00:00Z`)) })
afterEach(() => { vi.useRealTimers() })

// An agent or a bulk paste writes several things in one millisecond; the clock cannot say which came first.
describe.each([['an invoice', { bill: [bill] }, { bill: 'inv' }], ['an opening balance', { openingDebt: [opening] }, { opening: 'ob' }]])('cash and a transfer written down in the same moment, on %s', (_, more, on) => {
  it('does not take the cash for the transfer', () => {
    const box = shop(more)
    expect(took(box, debtors(box, TODAY)[0]!.pieces, 50_000, 'cash')).toBeUndefined()
    setOut(box, { how: 'transfer', cents: 150_000, currency: 'VND', ...on, on: TODAY })
    expect(onTheWay(box, TODAY).map((one) => one.left)).toEqual([150_000])
    expect(owes(box)).toBe(0)
  })
  it('still sees the transfer arrive in that moment, once', () => {
    const box = shop(more)
    setOut(box, { how: 'transfer', cents: 150_000, currency: 'VND', ...on, on: TODAY })
    expect(arrived(box, onTheWay(box, TODAY)[0]!, 'transfer')).toBeUndefined()
    expect(onTheWay(box, TODAY)).toEqual([])
    expect(owes(box)).toBe(50_000)
  })
})
