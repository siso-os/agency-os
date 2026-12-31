import { expect, it } from 'vitest'
import { bare } from '../bare.ts'
import { Box } from '../base/box.ts'
import { memorySource } from '../base/browser.ts'
import type { Bill, Change } from '../base/model.ts'
import { papers } from './check.ts'
import { approveReceived, previewReceived } from './received.ts'
import { wrongLine } from './wrong.ts'

const open = () => {
  const data = bare({ currency: 'VND' })
  const bill: Bill[] = [200000, 300000, 500000].map((price, i) => ({
    id: String(i), number: 'INV-' + (3 - i), way: 'in', who: 'Market', by: 'me', at: 1, state: 'sent',
    sent: '2026-01-01', due: '2026-01-02', currency: 'VND', tax: '0', lines: [{ id: 'l', words: 'Sale', count: 1, price }],
  }))
  const held = { ...data, bill, transit: bill.map(one => ({ id: one.id, bill: one.id, how: 'carrier' as const, holder: 'Express', on: one.sent, by: 'me', at: 1, currency: one.currency, cents: one.lines[0]!.price })) }
  return new Box(memorySource(held), held)
}
const day = '2026-02-02', rows = (box: Box) => papers(box, [], day)
it('previews the visible column without writing, books full receipts and a separate fee once', async () => {
  const box = open(), preview = previewReceived(rows(box), '180000\n275000\n500000\n99999')
  expect(preview).toMatchObject({ received: 955000, shortfall: 45000, extra: 1, invalid: [] })
  expect(box.all('payment')).toHaveLength(0)
  const steps: Change[][] = []
  box.heed(step => steps.push(step))
  expect(approveReceived(box, preview, day)).toBe(true)
  expect(await box.settled()).toEqual({ state: 'saved' })
  expect(steps).toHaveLength(1)
  expect(wrongLine(open(), steps[0]!)).toBeUndefined()
  expect(wrongLine(open(), steps[0]!.filter(one => one.of !== 'report'))).toBeTruthy()
  expect(box.all('payment').map(one => one.amount)).toEqual([200000, 300000, 500000])
  expect(box.all('bill').at(-1)?.lines[0]?.price).toBe(45000)
  expect(rows(box).every(one => one.state === 'done')).toBe(true)
  expect(approveReceived(box, preview, day)).toBe(false)
  expect(box.all('report')).toHaveLength(1)
})
it('keeps holes in a sorted paste and refuses invalid cells or stale rows as a unit', () => {
  const box = open(), all = rows(box).reverse()
  const preview = previewReceived(all, '500.000\n\n190,000')
  expect(preview.lines.map(one => one.paper.number)).toEqual(['INV-1', 'INV-3'])
  for (const value of ['0', '1.25', '999999', '-5', '=1', '2\t3']) expect(approveReceived(box, previewReceived(all, '500000\n' + value), day)).toBe(false)
  box.patch('bill', '0', { state: 'paid' })
  expect(approveReceived(box, preview, day)).toBe(false)
  expect(box.all('payment')).toHaveLength(0)
})

import { addRole, draftOf } from '../roles/ready.ts'
import { judge } from '../server/sight.ts'
import type { Odd } from '../base/model.ts'

it('only the owner or named accountant can let a payment through, and only the owner reviews', () => {
  const box = open(), role = addRole(box, draftOf(box, 'accounts', false))
  const keeper = { ...box.one('person', 'me')!, access: 'member' as const, id: 'keeper', roles: [role.id] }
  box.put('person', keeper)
  const odd: Odd = { id: 'x', on: { of: 'payment', id: 'p' }, day, by: keeper.id, at: 1, cents: 1, currency: 'VND', why: 'Signed slip' }
  const ask = () => judge(box, keeper.id, { of: 'odd', was: null, now: odd })
  expect(ask()).toBe('owner')
  box.patch('house', 'house', { exceptionKeeper: keeper.id })
  expect(ask()).toBe(true)
  const review = (by: string) => judge(box, by, { of: 'odd', was: odd, now: { ...odd, seen: { by, at: 2 } } })
  expect(review(keeper.id)).toBe('owner')
  expect(review('me')).toBe(true)
})

it('keeps supplier collections out of pasted carrier payments, including a change after preview', () => {
  const box = open(), preview = previewReceived(rows(box), '180000')
  const steps: Change[][] = []
  box.heed(step => steps.push(step))
  expect(approveReceived(box, preview, day)).toBe(true)
  const changed = open()
  changed.patch('transit', '0', { collector: 'supplier' })
  expect(approveReceived(changed, preview, day)).toBe(false)
  expect(wrongLine(changed, steps[0]!)).toBe('sum')
  expect(changed.all('payment')).toHaveLength(0)
})
