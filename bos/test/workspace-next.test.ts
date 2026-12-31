// The one thing to do next, read off the money, the papers and the goods: what comes before what, what is missing, and that nothing unknown is called missing.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Claim, Order, OrderState, Row, Table } from '../workspace/src/base/model.ts'
import { nextClaim } from '../workspace/src/after/claim.ts'
import { doNext } from '../workspace/src/orders/next-say.ts'
import { lacks, nextFor } from '../workspace/src/order-rules/next.ts'
import { tillOf } from '../workspace/src/order-rules/pay.ts'

const TODAY = '2026-12-10', AT = Date.parse(`${TODAY}T10:00:00Z`)
beforeEach(() => { setLocale('en'); vi.useFakeTimers({ now: AT }); return () => { vi.useRealTimers() } })
const THINGS: Table = { id: 'things', name: 'Things', one: 'Thing', icon: 'Table2', order: 1, by: 'me', at: 0, views: [], fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'here', name: 'In stock', type: 'number' }], stock: { field: 'here' } } as unknown as Table
const mug = (here?: number, more: Partial<Row> = {}) => ({ id: 'mug', table: 'things', order: 1, values: { name: 'Mug', ...(here === undefined ? {} : { here }) }, by: 'me', at: 0, made: 0, ...more }) as Row
const WAY: Record<OrderState, OrderState[]> = { draft: [], confirmed: ['confirmed'], ready: ['confirmed', 'ready'], over: ['confirmed', 'ready', 'over'], cancelled: ['confirmed', 'cancelled'] }
const order = (state: OrderState, more: Partial<Order> = {}): Order => ({ id: 'o', number: '1041', who: 'Ada', lines: [{ id: 'l', words: 'Mug', count: 3, price: 500, tax: '0', stock: 'mug' }], currency: 'EUR', state, steps: WAY[state].map((to, n) => ({ id: `s${n}`, to, by: 'me', at: n })), by: 'me', at: 0, ...more })
const open = (one: Order, more: Record<string, unknown[]> = {}) => new Box(memorySource(), { ...bare({ name: 'House', currency: 'EUR' }), table: [THINGS], row: [mug(20)], order: [one], ...more } as never)
const next = (one: Order, more?: Record<string, unknown[]>) => { const box = open(one, more); return nextFor(box, box.one('order', 'o')!, tillOf(box).order(one), TODAY) }
const pays = (amount: number) => ({ id: 'p', dir: 'in', way: 'card', for: 'rest', amount, currency: 'EUR', by: 'me', at: 1, order: 'o' }), web = (pay: string, more = {}) => ({ way: 'door', phone: '1', pay, lang: 'en', thread: 't', ...more }) as Order['placed']

describe('the next step of an order', () => {
  it('goes its plain road when nothing stands in the way', () => {
    expect(next(order('draft'))).toEqual({ does: 'confirmed' }); expect(next(order('confirmed'))).toEqual({ does: 'ready' }); expect(next(order('ready'))).toEqual({ does: 'over' }); expect(next(order('over'))).toEqual({ does: 'pay' }); expect(next(order('over'), { payment: [pays(1500)] })).toBeUndefined()
  })
  it('wants words and a count before a yes', () => { expect(next(order('draft', { lines: [{ id: 'l', words: ' ', count: 1, price: 0, tax: '0' }] }))).toEqual({ does: 'confirmed', missing: { is: 'lines' }, shut: true }) })
  it('takes the money first where it was to be sent first, and not from somebody who has days to pay', () => {
    expect(next(order('confirmed', { placed: web('transfer') }))).toEqual({ does: 'pay', missing: { is: 'money', cents: 1500 } }); expect(next(order('confirmed', { placed: web('transfer') }), { payment: [pays(1500)] })).toEqual({ does: 'ready' })
    expect(next(order('confirmed', { placed: web('delivery') }))).toEqual({ does: 'ready' }); const box = open(order('confirmed', { placed: web('transfer') })); box.patch('house', 'house', { days: 14 }); expect(nextFor(box, box.one('order', 'o')!, tillOf(box).order(order('confirmed', { placed: web('transfer') })), TODAY)).toEqual({ does: 'ready' })
  })
  it('asks only for what was agreed to come first', () => {
    expect(next(order('confirmed', { deposit: 400 }))).toEqual({ does: 'pay', missing: { is: 'money', cents: 400 } }); expect(next(order('confirmed', { deposit: 400 }), { payment: [pays(400)] })).toEqual({ does: 'ready' })
    expect(next(order('confirmed', { parts: [{ on: TODAY, cents: 500 }, { on: '2027-01-10', cents: 1000 }] }))).toMatchObject({ does: 'pay', missing: { cents: 500 } }); expect(next(order('confirmed', { parts: [{ on: '2027-01-10', cents: 1500 }] }))).toEqual({ does: 'ready' })
  })
  it('waits for their name under it, as long as that can still come', () => {
    const letter = (more = {}) => ({ letter: [{ id: 'x', key: 'k', on: { of: 'order', id: 'o' }, sheet: {}, hash: '', who: 'Ada', sign: true, by: 'me', at: 0, ...more }] })
    expect(next(order('confirmed'), letter())).toEqual({ does: 'ready', missing: { is: 'name' }, shut: true }); expect(next(order('confirmed'), letter({ signed: { name: 'Ada', at: 1 } }))).toEqual({ does: 'ready' }); expect(next(order('confirmed'), letter({ until: '2026-12-01' }))).toEqual({ does: 'ready' }); expect(next(order('confirmed'), letter({ off: 1 }))).toEqual({ does: 'ready' })
  })
  it('says which goods are missing and who brings them, else has them bought', () => {
    const things = [{ id: 'mug', words: 'Mug', n: 1 }]
    expect(next(order('confirmed'), { row: [mug(2)] })).toEqual({ does: 'buy', missing: { is: 'goods', things }, at: 'mug' })
    expect(next(order('confirmed'), { row: [mug(2)], buy: [{ id: 'b', number: 'P1', who: 'Mill', state: 'draft', day: TODAY, currency: 'EUR', lines: [], order: 'o', steps: [], by: 'me', at: 0 }] })).toEqual({ does: 'ready', missing: { is: 'goods', things, buy: 'b' }, shut: true })
    expect(next(order('confirmed'), { row: [mug(2, { coming: { n: 5, at: 0, by: 'me' } })] })).toEqual({ does: 'ready', missing: { is: 'goods', things, comes: true }, shut: true })
  })
  it('buys what is missing on the page this business buys on: for the sale by hand, or for the shelf', () => {
    vi.stubGlobal('location', { hash: '' }); const one = order('confirmed'), seller = { id: 'me', name: 'Ada', access: 'member', roles: ['shop'] }
    const press = (house: object, person: object = seller) => { const box = open(one, { row: [mug(2)], house: [{ ...bare({ name: 'House', currency: 'EUR' }).house![0]!, ...house }], person: [person] }); doNext(box, one, nextFor(box, one, tillOf(box).order(one), TODAY)!); return location.hash }
    const byHand = { sellingPolicy: { manualBuying: true }, settings: { rules: { buyToSell: ['shop'] } } }
    expect(press({})).toBe('#/buying/order/mug'); expect(press(byHand)).toBe('#/orders/supplier/o')
    expect(press(byHand, { ...seller, roles: ['store'] })).toBe('#/buying/order/mug'); expect(press(byHand, { ...seller, roles: [], access: 'owner' })).toBe('#/orders/supplier/o')
    vi.unstubAllGlobals()
  })
  it('does not call missing what nobody counts', () => { const one = order('confirmed'); expect(lacks(open(one, { row: [mug()] }), one)).toEqual([]); expect(next(order('confirmed', { lines: [{ id: 'l', words: 'Work', count: 1, price: 900, tax: '0' }] }))).toEqual({ does: 'ready' }) })
  it('is with whoever brings it while it is on its way, and with the money where it is fetched', () => {
    const parcel = (state: string) => ({ parcel: [{ id: 'q', order: 'o', number: '1041-1', carrier: 'own', state, steps: [], to: { name: 'Ada' }, cod: 0, currency: 'EUR', by: 'me', at: 0 }] })
    expect(next(order('ready'), parcel('out'))).toEqual({ does: 'way', at: 'q' }); expect(next(order('ready'), parcel('off'))).toEqual({ does: 'over' }); expect(next(order('ready', { placed: web('delivery', { pickup: true }) }))).toEqual({ does: 'pay', missing: { is: 'money', cents: 1500 } })
  })
  it('gives back what was too much, and asks nothing of one that is off', () => { expect(next(order('over'), { payment: [pays(2000)] })).toEqual({ does: 'give' }); expect(next(order('cancelled'), { payment: [pays(100)] })).toEqual({ does: 'give' }); expect(next(order('cancelled'))).toBeUndefined() })
})

describe('the next step of a claim', () => {
  const claim = (state: Claim['state'], more: Partial<Claim> = {}): Claim => ({ id: 'c', number: '1', who: 'Ada', what: 'Mug', words: 'It leaks', state, steps: [], cover: { on: TODAY, until: '2026-01-01' }, key: 'k', by: 'me', at: 0, ...more }) as Claim, box = () => open(order('over')), quote = (said?: { yes: boolean }) => ({ lines: [{ id: 'q', words: 'Work', count: 1, price: 900 }], currency: 'EUR', by: 'me', at: 1, ...(said ? { said: { ...said, at: 2, by: 'me' } } : {}) }) as Claim['quote']
  it('names a price before it is mended, and waits for their answer', () => {
    expect(nextClaim(box(), claim('asked'))).toEqual({ does: 'in' }); expect(nextClaim(box(), claim('seen'))).toEqual({ does: 'quote' }); expect(nextClaim(box(), claim('seen', { quote: quote() }))).toEqual({ does: 'ready', shut: 'waits' }); expect(nextClaim(box(), claim('parts', { quote: quote({ yes: true }) }))).toEqual({ does: 'ready' }); expect(nextClaim(box(), claim('seen', { quote: quote({ yes: false }) }))).toEqual({ does: 'ready' })
  })
  it('takes the money before it goes back to them', () => { expect(nextClaim(box(), claim('ready', { bill: 'o' }))).toEqual({ does: 'pay' }); expect(nextClaim(open(order('over'), { payment: [pays(1500)] }), claim('ready', { bill: 'o' }))).toEqual({ does: 'back' }); expect(nextClaim(box(), claim('back'))).toBeUndefined() })
})
