// A revenue share invoice stands in Money as one ordinary bill: owed, due, chased when late, and paid or cancelled in either place for both.
import { expect, it } from 'vitest'
import { memorySource } from '../workspace/src/base/browser.ts'
import { Box } from '../workspace/src/base/box.ts'
import type { Bill } from '../workspace/src/base/model.ts'
import type { ShareInvoice } from '../workspace/src/revshare/index.ts'
import { addRate, addSale, closeInvoice, makeInvoice } from '../workspace/src/revshare/acts.ts'
import { billId, standing } from '../workspace/src/revshare/kept.ts'
import { agencyOps } from '../workspace/src/sample/agency-ops.ts'
import { judge } from '../workspace/src/server/sight.ts'

const DAY = 86_400_000
/** The made-up agency with one more sale nobody has billed yet, and a rate to bill it at. */
const ready = () => {
  const box = new Box(memorySource(), agencyOps({ lang: 'en', currency: 'GBP' }, { examples: true })), now = Date.now()
  expect(addSale(box, { client: 'cl-kit', on: now - DAY, currency: 'GBP', net: 100_000, words: 'A private set', state: 'settled' })).toBeUndefined()
  return { box, said: { id: 'inv-new', client: 'cl-kit', from: now - 2 * DAY, until: now, currency: 'GBP', bps: 2000 } }
}
const invoice = (box: Box) => box.one('shareinvoice', 'inv-new')!, bill = (box: Box) => box.one('bill', billId(invoice(box)))!
const shown = (box: Box) => standing(invoice(box), box.one('bill', billId(invoice(box)))).state

it('issues one bill with the invoice, due later, and never a second', () => {
  const { box, said } = ready(), before = box.all('bill').length
  expect(makeInvoice(box, said)).toBeUndefined()
  expect(box.all('bill').length).toBe(before + 1)
  expect(bill(box)).toMatchObject({ way: 'in', state: 'sent', currency: 'GBP', who: 'Kit Marlow', row: 'cl-kit' })
  expect(bill(box).lines.map((line) => line.count * line.price)).toEqual([invoice(box).share])
  expect(bill(box).due > bill(box).sent).toBe(true)
  expect(makeInvoice(box, said)).toBe('overlap')
  expect(makeInvoice(box, { ...said, id: 'inv-again' })).toBe('overlap')
  expect(box.all('bill').length).toBe(before + 1)
})

it('is paid for both, from the invoice or from Money', () => {
  const first = ready()
  makeInvoice(first.box, first.said)
  closeInvoice(first.box, invoice(first.box), 'paid')
  expect([shown(first.box), bill(first.box).state, !!bill(first.box).paid]).toEqual(['paid', 'paid', true])
  const second = ready()
  makeInvoice(second.box, second.said)
  second.box.put('bill', { ...bill(second.box), state: 'paid', paid: bill(second.box).sent })
  expect(shown(second.box)).toBe('paid')
})

it('is cancelled for both, from the invoice or from Money, and may then be issued again', () => {
  const first = ready()
  makeInvoice(first.box, first.said)
  closeInvoice(first.box, invoice(first.box), 'void', 'Wrong period')
  expect([shown(first.box), bill(first.box).state]).toEqual(['void', 'void'])
  const second = ready()
  makeInvoice(second.box, second.said)
  second.box.put('bill', { ...bill(second.box), state: 'void' })
  expect(shown(second.box)).toBe('void')
  expect(makeInvoice(second.box, { ...second.said, id: 'inv-again' })).toBeUndefined()
})

it('is held to it by the server: no invoice without its bill, and no other figure on the bill', () => {
  const { box, said } = ready(), me = box.me
  makeInvoice(box, said)
  const made: ShareInvoice = invoice(box), its: Bill = bill(box)
  const alone = new Box(memorySource(), agencyOps({ lang: 'en', currency: 'GBP' }, { examples: true }))
  for (const sale of box.all('sharesale').filter((one) => one.client === 'cl-kit')) alone.put('sharesale', sale)
  expect(judge(alone, me, { of: 'shareinvoice', was: null, now: made })).not.toBe(true)
  alone.put('bill', its)
  expect(judge(alone, me, { of: 'shareinvoice', was: null, now: made })).toBe(true)
  expect(judge(box, me, { of: 'bill', was: its, now: { ...its, lines: [{ ...its.lines[0]!, price: 1 }] } })).not.toBe(true)
  expect(judge(box, me, { of: 'bill', was: its, now: null })).not.toBe(true)
  expect(judge(box, me, { of: 'bill', was: its, now: { ...its, state: 'paid', paid: its.sent } })).toBe(true)
})

it('stands behind every invoice the made-up agency already has', () => {
  const box = new Box(memorySource(), agencyOps({ lang: 'en' }, { examples: true }))
  expect(box.all('shareinvoice').length).toBeGreaterThan(1)
  for (const one of box.all('shareinvoice')) expect([box.one('bill', billId(one))?.lines[0]?.price, box.one('bill', billId(one))?.state], one.id).toEqual([one.share, one.state === 'paid' ? 'paid' : 'sent'])
})
