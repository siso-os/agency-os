// The first sale of a day by somebody who only sells, over a real server: the drawer opens empty, nothing on the way refuses the sale, and a count
// that is typed goes as far as the button beside it.
import './in-a-page.ts'
import { act, createElement } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { floatOf } from '../workspace/src/till/drawer.ts'
import { Open } from '../workspace/src/till/drawer.tsx'
import { mostOf } from '../workspace/src/till/goods.ts'
import { tillStorage, type Sale } from '../workspace/src/till/kept.ts'
import { Pay } from '../workspace/src/till/pay.tsx'
import { Sell } from '../workspace/src/till/sell.tsx'
import { mayBill, setCounter } from '../workspace/src/till/use.ts'
import { deskOf, draw, shop } from './money-screens-kit.ts'
import { shutAll } from './workspace-ways-kit.ts'

let shut: (() => void)[] = []
afterEach(async () => { for (const one of shut) one(); shut = []; vi.unstubAllGlobals(); vi.restoreAllMocks(); await shutAll() })
/** What the browser keeps of a sale until it is in the book: jsdom has no such store. */
const keeps = () => {
  const all = new Map<string, Sale>()
  vi.spyOn(tillStorage, 'append').mockImplementation(async (one) => !all.has(one.idempotencyKey) && !!all.set(one.idempotencyKey, one)); vi.spyOn(tillStorage, 'pending').mockImplementation(async () => [...all.values()])
  vi.spyOn(tillStorage, 'ack').mockImplementation(async (key) => { all.delete(key) }); vi.spyOn(tillStorage, 'amend').mockImplementation(async (one) => { all.set(one.idempotencyKey, one) })
}
/** Bob sells and sees no invoice. `bills`: he may write them. `till`: it is open already. `past`: the shop sells what its book says is gone.
 *  `payto`: it has written down where it is paid. */
const seller = async ({ bills = false, till = false, past = true, payto }: { bills?: boolean; till?: boolean; past?: boolean; payto?: 'cash' } = {}) => {
  keeps(); const made = await shop(), role = made.os.box.one('role', 'senior')!, house = made.os.box.one('house', 'house')!
  if (till) made.os.box.put('drawer', { id: 'd1', till: 'Till 1', currency: made.currency, by: 'bob', at: 1, float: 0, moves: [] })
  made.os.box.put('house', { ...house, ...(payto ? { payto } : {}), till: { ...house.till, selling: { ...house.till!.selling!, sellZero: past } } })
  made.os.box.put('role', { ...role, opens: ['orders', 'till'], parts: { ...role.parts, ...(bills ? { bills: { sees: 'all' as const, add: true, change: true } } : {}) } }); await made.os.box.settled()
  const desk = await deskOf(made.os, made.bob); shut.push(desk.shut)
  return { ...made, desk }
}
const main = () => document.querySelector<HTMLButtonElement>('.ws-pos-main')!
const basket = (id: string, count = 1) => act(async () => setCounter({ basket: { id, taxIn: true, lines: [{ id: `${id}-1`, stock: 'item1', words: 'Mixer', count, price: 10_000, tax: '0' }] }, parts: [] }))

describe('the first sale of a day', () => {
  it('opens an empty drawer with nothing typed, and refuses only what is no sum', async () => {
    expect([floatOf('', 0), floatOf('  ', 0), floatOf('0', 0), floatOf('200', 20_000), floatOf('abc', 0), floatOf('12 or 13', 0)]).toEqual([0, 0, 0, 20_000, undefined, undefined])
    const { os, desk } = await seller(), page = await draw(desk.box, () => createElement(Open, {})); shut.push(page.shut)
    await page.press('Open with an empty drawer'); await page.until(() => os.box.all('drawer').length, 'the drawer')
    expect(os.box.all('drawer')).toMatchObject([{ float: 0, by: 'bob' }]); expect(page.text()).not.toContain('Enter the counted cash')
  }, 90_000)

  it('takes the money of a seller who may not write invoices, and does not offer them one', async () => {
    const { os, desk } = await seller({ till: true })
    expect(mayBill(desk.box, desk.box.one('person', 'bob')!)).toBe(false)
    const page = await draw(desk.box, () => createElement(Pay, { drawer: desk.box.one('drawer', 'd1')! })); shut.push(page.shut); await basket('s1')
    expect(page.text()).not.toContain('They want an invoice')
    await act(async () => { main().click() }); await page.until(() => os.box.one('order', 's1'), 'the sale')
    expect(os.box.all('payment').filter((one) => one.order === 's1')).toMatchObject([{ way: 'cash', amount: 10_000 }]); expect(os.box.all('bill')).toEqual([])
  }, 90_000)

  it('still writes the invoice with the sale for whoever may, and says before the money is taken when the shop has no account', async () => {
    for (const payto of [undefined, 'cash'] as const) {
      const { os, desk } = await seller({ till: true, bills: true, ...(payto ? { payto } : {}) }); expect(mayBill(desk.box, desk.box.one('person', 'bob')!)).toBe(true)
      const page = await draw(desk.box, () => createElement(Pay, { drawer: desk.box.one('drawer', 'd1')! })), tick = () => act(async () => { page.field('They want an invoice').click() }); await basket('s2')
      await tick(); await page.fill('Name', 'Mai Tran'); expect(main().disabled).toBe(!payto)
      // The book refuses an invoice that does not say where to pay, and the whole sale with it.
      if (!payto) { expect(document.getElementById('ws-pos-why')!.textContent).toContain('account of the shop'); await tick(); expect(main().disabled).toBe(false) }
      await act(async () => { main().click() }); await page.until(() => os.box.one('order', 's2'), 'the sale')
      expect(os.box.all('bill').map((one) => [one.order, one.who, one.state])).toEqual(payto ? [['s2', 'Mai Tran', 'paid']] : [])
      page.shut(); desk.shut()
    }
  }, 90_000)

  it('takes a typed count past what the book says is there, unless the shop does not sell that way', async () => {
    expect([mostOf(0, 1, true), mostOf(3, 1, true), mostOf(undefined, 1, false), mostOf(3, 1, false), mostOf(24, 12, false), mostOf(0, 1, false)]).toEqual([9999, 9999, 9999, 3, 2, 1])
    for (const [past, comes] of [[true, '12'], [false, '10']] as const) {
      const { desk } = await seller({ past }), page = await draw(desk.box, () => createElement(Sell, { see: 'basket', busy: false })); await basket(`s-${comes}`)
      const box = document.querySelector<HTMLInputElement>('.ws-pos-many input')!
      await act(async () => { box.focus(); Object.getOwnPropertyDescriptor(Object.getPrototypeOf(box), 'value')!.set!.call(box, '12'); box.dispatchEvent(new window.Event('input', { bubbles: true })) }); await act(async () => { box.blur() })
      expect(box.value).toBe(comes); expect(document.querySelector('.ws-pos-line')!.textContent!.includes('10 left'), 'it says how many the book has').toBe(past)
      page.shut(); desk.shut()
    }
  }, 90_000)
})
