// An old one taken in as part of the payment, from the screens: at the order and at the till. What is left to pay is the book's own sum, before and after.
import './in-a-page.ts'
import { act, createElement } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ordersAsks } from '../workspace/src/orders/asks.ts'
import { potFor } from '../workspace/src/order-rules/pay.ts'
import { agree } from '../workspace/src/hands/answer.ts'
import { paperOf } from '../workspace/src/print/papers.ts'
import { slipOf } from '../workspace/src/till/slip.ts'
import { handedIn, heldIn } from '../workspace/src/till/trade-in.ts'
import { TakenIn } from '../workspace/src/till/trade-in-view.tsx'
import { tillStorage, type Sale } from '../workspace/src/till/kept.ts'
import { Pay } from '../workspace/src/till/pay.tsx'
import { exact } from '../workspace/src/till/said.ts'
import { setCounter } from '../workspace/src/till/use.ts'
import { OldThings } from '../workspace/src/till/trade-in-list.tsx'
import type { Payment } from '../workspace/src/base/model.ts'
import { deskOf, draw, shop } from './money-screens-kit.ts'
import { came, edit, shutAll } from './workspace-ways-kit.ts'

const DOOR = '/api/modules/till/trade-in'
let shut: (() => void)[] = []
afterEach(async () => { for (const one of shut) one(); shut = []; vi.unstubAllGlobals(); vi.restoreAllMocks(); await shutAll() })
/** What the browser keeps of a sale until it is in the book: jsdom has no such store. */
const keeps = () => {
  const all = new Map<string, Sale>()
  vi.spyOn(tillStorage, 'append').mockImplementation(async (one) => !all.has(one.idempotencyKey) && !!all.set(one.idempotencyKey, one)); vi.spyOn(tillStorage, 'pending').mockImplementation(async () => [...all.values()])
  vi.spyOn(tillStorage, 'ack').mockImplementation(async (key) => { all.delete(key) }); vi.spyOn(tillStorage, 'amend').mockImplementation(async (one) => { all.set(one.idempotencyKey, one) })
  return all
}
/** Bob stands at an open till, unless he does not: what goes back over a counter needs no second person. */
const listed = async (till = true) => { const made = await shop(); if (till) { made.os.box.put('drawer', { id: 'd1', till: 'Till 1', currency: made.currency, by: 'bob', at: 1, float: 0, moves: [] }); await made.os.box.settled() } expect((await made.ann.say('POST', DOOR, { action: 'catalog', name: 'Old stove', cents: 3000 })).status).toBe(200); return { ...made, kind: made.os.box.one('house', 'house')!.tradeInCatalog![0]!.id, owes: (id: string) => potFor(made.os.box, { order: id })!.owes } }
const screen = async (made: Awaited<ReturnType<typeof shop>>, who: 'ann' | 'bob', id: string) => {
  const desk = await deskOf(made.os, made[who]), page = await draw(desk.box, () => createElement(TakenIn, { order: desk.box.one('order', id)!, closeLabel: 'Close' })); shut.push(page.shut, desk.shut)
  return { ...desk, page }
}

describe('an old one taken in as part of the payment', () => {
  it('comes from the list, goes off what is left to pay once, and is undone with a reason', async () => {
    const made = await listed(); await made.lay(made.order('a', 10_000, { state: 'confirmed', steps: [{ id: 's', to: 'confirmed', by: 'bob', at: 1 }] }))
    expect(made.owes('a')).toBe(10_000)
    const { page, asked } = await screen(made, 'bob', 'a')
    await page.press('Take in an old one'); await page.fill('What they hand in', made.kind); await page.fill('State', 'one ring dead')
    expect(page.text()).toMatch(/Left to pay.*100.*70/); expect(() => page.field('What we give for it'), 'only an owner types another sum').toThrow()
    await page.press('Take it in', 2); await page.until(() => made.os.box.all('tradeIn').length, 'what was handed in')
    expect(asked.filter((one) => one.path === DOOR && one.method === 'POST')).toHaveLength(1)
    const [one] = made.os.box.all('tradeIn'); expect(one).toMatchObject({ state: 'received', cents: 3000, description: 'Old stove, one ring dead', kindId: made.kind, by: 'bob' })
    expect(made.owes('a')).toBe(7000); expect(made.os.box.one('order', 'a')!.lines[0]!.price, 'the price and its tax stay').toBe(10_000)
    // Sent again after a lost connection: still one.
    expect((await made.bob.say('POST', DOOR, asked.find((each) => each.path === DOOR && each.method === 'POST')!.body)).status).toBe(200)
    expect(made.os.box.all('tradeIn')).toHaveLength(1); expect(made.os.box.all('payment')).toHaveLength(1); expect(made.owes('a')).toBe(7000)
    page.shut(); shut = []

    const again = await screen(made, 'bob', 'a'); expect(again.page.text()).toContain('Old stove, one ring dead')
    await again.page.press('Take it off'); await again.page.fill('Why it comes off', 'Wrong order'); await again.page.press('Take it off', 2)
    await again.page.until(() => made.os.box.one('tradeIn', one!.id)!.state === 'undone', 'the undoing')
    expect(made.os.box.one('tradeIn', one!.id)!.undone).toMatchObject({ by: 'bob', why: 'Wrong order' }); expect(made.owes('a')).toBe(10_000); expect(made.os.box.all('payment')).toHaveLength(2)
  }, 90_000)

  it('refuses more than is left, a sum of their own from a seller, and a guest, in words that say what to do', async () => {
    const made = await listed(); await made.lay(made.order('b', 2000, { state: 'confirmed', steps: [{ id: 's', to: 'confirmed', by: 'bob', at: 1 }] }))
    const { page } = await screen(made, 'bob', 'b'); await page.press('Take in an old one'); await page.fill('What they hand in', made.kind)
    expect(page.text()).toContain('That is more than is left to pay.'); expect(page.button('Take it in')!.disabled).toBe(true)
    expect(await made.bob.say('POST', DOOR, { action: 'record', order: 'b', kindId: made.kind, atCounter: true })).toMatchObject({ status: 422, why: 'exceeds' })
    expect(await made.bob.say('POST', DOOR, { action: 'record', order: 'b', cents: 500, description: 'Kettle', atCounter: true })).toMatchObject({ status: 403, why: 'custom' })
    expect((await made.gus.say('POST', DOOR, { action: 'record', order: 'b', cents: 500, description: 'Kettle', atCounter: true })).status).toBe(404)
    expect(made.os.box.all('payment')).toEqual([]); expect(made.owes('b')).toBe(2000)
  }, 90_000)

  it('writes no thing without its payment, and gives no thing back while the money for it is out', async () => {
    const made = await listed(), order = made.order('c', 10_000, { state: 'confirmed', steps: [{ id: 's', to: 'confirmed', by: 'bob', at: 1 }] }); await made.lay(order)
    const kind = made.os.box.one('house', 'house')!.tradeInCatalog![0]!, pay = { id: 'p1', dir: 'in' as const, way: 'other' as const, for: 'deposit' as const, amount: 3000, currency: made.currency, order: 'c', by: 'bob', at: Date.now() }
    const thing = heldIn('t9', 'bob', order, 3000, kind, 'Old stove', { payment: 'p1' })
    expect((await made.bob.put(edit('tradeIn', null, thing))).status, 'no payment').not.toBe(200)
    expect((await made.bob.put(edit('payment', null, pay), edit('tradeIn', null, thing))).status, 'both in one step, as the till does').toBe(200)
    expect(made.owes('c')).toBe(7000)
    const was = made.os.box.one('tradeIn', 't9')!
    expect((await made.bob.put(edit('tradeIn', was, { ...was, state: 'undone', undone: { by: 'bob', at: 1, why: 'just so' } }))).status, 'undone with the money still in').not.toBe(200)
  }, 90_000)

  it('is given back when the sale is called off, and no money is handed out for it', async () => {
    const made = await listed(); await made.lay(made.order('d', 10_000, { state: 'confirmed', steps: [{ id: 's', to: 'confirmed', by: 'bob', at: 1 }] }))
    await made.bob.say('POST', DOOR, { action: 'record', id: 't1', order: 'd', kindId: made.kind, atCounter: true })
    const was = made.os.box.one('order', 'd')!, off = { ...was, state: 'cancelled' as const, steps: [...was.steps, { id: 'x', to: 'cancelled' as const, by: 'bob', at: Date.now(), why: 'Changed their mind' }] }
    expect((await made.bob.put(edit('order', was, off))).status, 'part of it is paid, so a second person looks').toBe(202); await made.lay(off)
    const bobs = await deskOf(made.os, made.bob); expect(ordersAsks(bobs.box, 'en').map((ask) => ask.title).join()).toMatch(/Give back Old stove/); bobs.shut()
    const { page } = await screen(made, 'bob', 'd'); expect(page.button('Take it off')).toBeUndefined()
    await page.press('Give it back'); await page.until(() => made.os.box.one('tradeIn', 't1')!.state === 'returned', 'giving it back')
    expect(potFor(made.os.box, { order: 'd' })).toMatchObject({ spare: 0, paid: 0 })
    expect(await made.bob.say('POST', DOOR, { action: 'undo', id: 't1', why: 'Again' })).toMatchObject({ status: 409, why: 'state' })
  }, 90_000)

  it('waits for what is fetched later, and once the goods are theirs only its writer or an owner takes it off', async () => {
    const made = await listed(); await made.lay(made.order('e', 10_000, { state: 'over', by: 'ann', steps: [{ id: 's', to: 'over', by: 'ann', at: 1 }] }))
    expect((await made.ann.say('POST', DOOR, { action: 'record', id: 't2', order: 'e', cents: 1500, description: 'Kettle', pickupAddress: '12 Main St' })).status).toBe(200)
    expect(made.os.box.one('tradeIn', 't2')).toMatchObject({ state: 'waiting', pickupAddress: '12 Main St' }); expect(made.owes('e'), 'a promise takes nothing off yet').toBe(10_000)
    const { page } = await screen(made, 'bob', 'e'); expect(page.text()).toContain('Not here yet'); expect(page.button('Take it off')).toBeUndefined()
    expect(await made.bob.say('POST', DOOR, { action: 'undo', id: 't2', why: 'Not mine' })).toMatchObject({ status: 403, why: 'late' })
    await page.press('It is here'); await page.until(() => made.os.box.one('tradeIn', 't2')!.state === 'received', 'receiving it'); expect(made.owes('e')).toBe(8500)
    expect(await made.ann.say('POST', DOOR, { action: 'receive', id: 't2' })).toMatchObject({ status: 409, why: 'state' }); expect(made.os.box.all('payment')).toHaveLength(1)
  }, 90_000)

  it('worth more than one person may hand out in cash still comes off at a till, for no money leaves the drawer; the same sum in cash waits', async () => {
    const made = await listed(); expect((await made.ann.say('POST', DOOR, { action: 'catalog', name: 'Old range', cents: 500_000 })).status).toBe(200)
    const dear = made.os.box.one('house', 'house')!.tradeInCatalog!.find((one) => one.cents === 500_000)!.id; await made.lay(made.order('r', 900_000, { state: 'confirmed', steps: [{ id: 's', to: 'confirmed', by: 'bob', at: 1 }] }))
    expect((await made.bob.say('POST', DOOR, { action: 'record', id: 't9', order: 'r', kindId: dear, atCounter: true })).status).toBe(200); expect(made.owes('r')).toBe(400_000)
    const [paid] = made.os.box.all('payment'), back: Payment = { id: 'cash-back', dir: 'back', way: 'cash', for: 'rest', amount: 500_000, currency: made.currency, order: 'r', drawer: 'd1', turns: paid!.id, reason: 'other', why: 'Wrong thing', by: 'bob', at: Date.now() }
    expect((await made.bob.put(edit('payment', null, back))).status, 'cash is not an old thing').not.toBe(200)
    expect((await made.bob.say('POST', DOOR, { action: 'undo', id: 't9', why: 'Wrong thing' })).status).toBe(200)
    expect(made.os.box.one('tradeIn', 't9')!.state).toBe('undone'); expect(made.owes('r')).toBe(900_000)
    // The sale is called off, with the yes of a second person: the thing goes back to them, and nobody has to agree again.
    expect((await made.bob.say('POST', DOOR, { action: 'record', id: 't10', order: 'r', kindId: dear, atCounter: true })).status).toBe(200)
    await made.lay({ ...made.os.box.one('order', 'r')!, state: 'cancelled', steps: [...made.os.box.one('order', 'r')!.steps, { id: 'x', to: 'cancelled', by: 'bob', at: Date.now(), why: 'Changed their mind' }] })
    expect((await made.bob.say('POST', DOOR, { action: 'return', id: 't10' })).status).toBe(200); expect(made.os.box.one('tradeIn', 't10')!.state).toBe('returned')
  }, 90_000)

  it('waits for a second person where nobody stands at a till, says so, and comes off with their yes', async () => {
    const made = await listed(false); await made.lay(made.order('g', 10_000, { state: 'confirmed', steps: [{ id: 's', to: 'confirmed', by: 'bob', at: 1 }] })); await made.bob.say('POST', DOOR, { action: 'record', id: 't3', order: 'g', kindId: made.kind, atCounter: true }); expect(made.owes('g')).toBe(7000)
    const { page } = await screen(made, 'bob', 'g'); await page.press('Take it off'); await page.fill('Why it comes off', 'Wrong order'); await page.press('Take it off'); await page.until(() => page.text().includes('Waiting:'), 'the word that it waits')
    expect(page.text()).not.toContain('That sum is owed again.'); expect(made.os.box.one('tradeIn', 't3')!.state).toBe('received'); expect(made.owes('g')).toBe(7000); page.shut(); shut = []
    // The one it names, who is no owner: whoever is asked can also do it.
    const owner = await deskOf(made.os, await came(made.os, 'cy')), deed = owner.box.all('deed').find((one) => one.state === 'asks')!; expect(agree(owner.box, deed)).toBe('done'); expect((await owner.box.settled()).state).toBe('saved'); owner.shut()
    expect(made.os.box.one('tradeIn', 't3')!.state).toBe('undone'); expect(made.owes('g')).toBe(10_000)
  }, 90_000)

  it('takes nothing off when they have paid all of it before it came', async () => {
    const made = await listed(); await made.lay(made.order('h', 4000, { state: 'confirmed', steps: [{ id: 's', to: 'confirmed', by: 'bob', at: 1 }] })); await made.bob.say('POST', DOOR, { action: 'record', id: 't4', order: 'h', kindId: made.kind })
    made.os.box.put('payment', { id: 'all', dir: 'in', way: 'transfer', for: 'rest', amount: 4000, currency: made.currency, order: 'h', by: 'ann', at: Date.now() }); await made.os.box.settled()
    const { page } = await screen(made, 'bob', 'h'); await page.press('It is here'); await page.until(() => page.text().includes('That is more than is left to pay.'), 'the refusal'); expect(made.os.box.one('tradeIn', 't4')!.state).toBe('waiting'); expect(made.os.box.all('payment')).toHaveLength(1)
  }, 90_000)

  it('keeps the list in the settings, for an owner only, and in the money of the house only', async () => {
    const made = await listed(), desk = await deskOf(made.os, made.ann), page = await draw(desk.box, () => createElement(OldThings)); shut.push(page.shut, desk.shut)
    await page.fill('Name', 'Old stove'); await page.fill('What we give', '20'); await page.press('Add to the list'); await page.until(() => page.text().includes('That name is on the list already.'), 'the refusal')
    await page.fill('Name', 'Old fridge'); await page.press('Add to the list', 2); await page.until(() => made.os.box.one('house', 'house')!.tradeInCatalog!.length === 2, 'the second one')
    expect(made.os.box.one('house', 'house')!.tradeInCatalog!.map((one) => [one.name, one.cents, one.active])).toEqual([['Old stove', 3000, true], ['Old fridge', 2000, true]])
    page.shut(); desk.shut(); shut = []
    const bobs = await deskOf(made.os, made.bob), none = await draw(bobs.box, () => createElement(OldThings)); shut.push(none.shut, bobs.shut); expect(none.text()).not.toContain('Old ones we take in')
    expect((await made.bob.say('POST', DOOR, { action: 'catalog', name: 'Mine', cents: 1 })).status).toBe(403)
    await made.lay(made.order('f', 10_000, { currency: made.currency === 'JPY' ? 'EUR' : 'JPY', state: 'confirmed', steps: [{ id: 's', to: 'confirmed', by: 'bob', at: 1 }] }))
    expect(await made.bob.say('POST', DOOR, { action: 'record', order: 'f', kindId: made.kind, atCounter: true })).toMatchObject({ status: 400, why: 'kind' })
  }, 90_000)

  it('counts as a payment at the till: the rest is asked, one sale is written on two presses, and what came in stands beside its payment', async () => {
    const made = await listed(), kept = keeps(); made.os.box.patch('role', 'senior', { opens: ['orders', 'till'] }); await made.os.box.settled()
    const desk = await deskOf(made.os, made.bob, 40); shut.push(desk.shut)
    const basket = (id: string, price: number) => setCounter({ basket: { id, taxIn: true, lines: [{ id: `${id}-1`, stock: 'item1', words: 'Mixer', count: 1, price, tax: '0' }] }, parts: [] })
    const till = await draw(desk.box, () => createElement(Pay, { drawer: desk.box.one('drawer', 'd1')! })); shut.push(till.shut)
    const main = () => document.querySelector<HTMLButtonElement>('.ws-pos-main')!, sum = (cents: number) => exact(cents, made.currency)
    // Worth more than what they buy: it says so and nothing can be sent.
    await act(async () => basket('small', 2000)); await till.fill('What they hand in', made.kind); expect(main().disabled).toBe(true); expect(document.getElementById('ws-pos-why')!.textContent).toContain(sum(1000))
    await act(async () => basket('s1', 10_000)); expect(main().disabled).toBe(false); expect(main().textContent).toBe(`Take payment · ${sum(7000)}`)
    await act(async () => { main().click(); main().click() }); await till.until(() => made.os.box.one('order', 's1') && made.os.box.all('tradeIn').length, 'the sale')
    const paid = made.os.box.all('payment').filter((one) => one.order === 's1'), took = made.os.box.all('tradeIn')
    expect(paid.map((one) => [one.way, one.dir, one.amount]).sort()).toEqual([['cash', 'in', 7000], ['other', 'in', 3000]]); expect(made.owes('s1')).toBe(0)
    expect(took).toMatchObject([{ order: 's1', cents: 3000, kindId: made.kind, state: 'received', payment: paid.find((one) => one.way === 'other')!.id }])
    await till.until(() => !kept.size, 'the browser to forget the sale it kept, once it was written')
    // Whoever reads the receipt, on the screen, on the till's roll or on paper, reads what they gave, and not that they paid "another way".
    const { box } = made.os, house = box.one('house', 'house')!, order = box.one('order', 's1')!, pot = potFor(box, { order: 's1' })!, name = took[0]!.description
    const says = (lang: 'en' | 'vi') => slipOf(house, order, pot, lang, '', handedIn(box, 's1')).rows.map((row) => row.left)
    expect(says('en')).toContain(`Handed in: ${name}`); expect(says('vi')).toContain(`Thu đồ cũ: ${name}`); expect(says('en').join()).not.toContain('Another way')
    const paper = JSON.stringify(paperOf(box, { of: 'order', id: 's1', kind: 'receipt' })); expect(paper).toContain(`"text":"Handed in","small":"${name}"`); expect(paper).not.toContain('Another way')
  }, 90_000)
})
