// What a customer reads, writes and buys after a sale, and what the made-up shop says of it: their own page answers for them alone, a price that changed is asked
// again, nobody writes about an order that is not theirs, and a piece that is there once is sold once, at the counter and on the web.
import { readFileSync } from 'node:fs'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { careOf, isDue, mayTell } from '../workspace/src/after/care.ts'
import { offer, open, step } from '../workspace/src/after/claim.ts'
import { goOn, planErrand, signed } from '../workspace/src/after/errand.ts'
import { inCover } from '../workspace/src/after/sold.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Claim, Order, OrderLine } from '../workspace/src/base/model.ts'
import { everyDue } from '../workspace/src/calls/who.ts'
import { bring } from '../workspace/src/order-rules/acts.ts'
import { newLine, newOrder } from '../workspace/src/order-rules/new.ts'
import { answer, pictures } from '../workspace/src/outside/answer.ts'
import type { Ctx } from '../workspace/src/outside/draw.ts'
import { KEY } from '../workspace/src/doors/keys.ts'
import { shop as made } from '../workspace/src/sample/shop/open.ts'
import { hasGone, lineUp, stillWanted } from '../workspace/src/server/due.ts'
import { goodsIn } from '../workspace/src/shop/goods.ts'
import { mostShown } from '../workspace/src/shop/lib/cart.ts'
import { byBatch, numberThem } from '../workspace/src/stock/goods.ts'
import { markOwn, ownForSale } from '../workspace/src/stock/own.ts'
import { stands } from '../workspace/src/talk/stands.ts'
import { add, emptyBasket } from '../workspace/src/till/basket.ts'
import { goodOfPiece, goodsOf, lineFor, ownGoods } from '../workspace/src/till/goods.ts'
import { shop } from './workspace-deliver-kit.ts'

const NOW = new Date('2027-03-03T10:00:00').getTime(), DAY = 86_400_000
beforeEach(() => { setLocale('en'); vi.useFakeTimers({ now: NOW }) })
const buy = (box: Box, lines: OrderLine[], part: Partial<Order> = {}): Order => { const one = box.put('order', newOrder(box, { who: 'Ada Moss', lines, ...part })); for (const to of ['confirmed', 'ready', 'over'] as const) bring(box, one.id, to); return box.one('order', one.id)! }
const mug = (count = 1) => newLine({ words: 'Mug', count, price: 1200, stock: 'mug' }, '20')
const ctx = (box: Box, key: string, more: Partial<Ctx> = {}): Ctx => ({ box, now: Date.now(), key, zone: 'Europe/London', href: (to) => `/o/${to}`, pic: (ref) => ref, file: (id) => `/f/${id}`, known: () => false, slow: () => false, ...more })
const sent = (values: Record<string, string>, files = {}) => ({ values: Object.fromEntries(Object.entries(values).map(([key, one]) => [key, [one]])), files }), claimOf = (one: ReturnType<typeof open>) => { if (typeof one === 'string') throw new Error(one); return one }

describe('their own page of a repair', () => {
  const quoted = () => { const { box } = shop(), order = buy(box, [mug()]), claim = claimOf(open(box, { who: '', order: order.id, line: order.lines[0]!.id, words: 'The <b>handle</b> came off', here: true })); step(box, claim.id, 'seen'); offer(box, claim.id, [{ id: 'a', words: 'New handle', count: 2, price: 450 }]); return { box, claim: () => box.one('claim', claim.id)! } }
  it('says what it costs, and their yes makes the order they pay', () => {
    const { box, claim } = quoted(), { key, quote } = claim(), page = answer(ctx(box, key), [key], {}); expect(page.html).toContain('£9<'); expect(page.html).toContain('&lt;b&gt;handle'); expect(page.html).not.toContain('<b>handle')
    const done = answer(ctx(box, key), [key, 'yes'], {}, sent({ say: 'yes', of: String(quote!.at) })); expect(done.status).toBe(200); expect(claim().quote!.said).toMatchObject({ yes: true }); expect(claim().quote!.said!.by).toBeUndefined()
    expect(box.one('order', claim().bill)).toMatchObject({ state: 'confirmed', who: 'Ada Moss', taxIn: true }); expect(answer(ctx(box, key), [key, 'yes'], {}, sent({ say: 'no', of: String(quote!.at) })).status).toBe(409); expect(claim().quote!.said!.yes).toBe(true)
  })
  it('takes no yes to a price that changed while they read, and none from us', () => {
    const { box, claim } = quoted(), was = claim().quote!.at; vi.setSystemTime(NOW + 60_000); offer(box, claim().id, [{ id: 'a', words: 'New handle', count: 1, price: 2900 }]); const { key, quote } = claim()
    const late = answer(ctx(box, key), [key, 'yes'], {}, sent({ say: 'yes', of: String(was) })); expect(late.status).toBe(409); expect(late.html).toContain('£29<'); expect(claim().quote!.said).toBeUndefined()
    expect(answer(ctx(box, key, { staff: true }), [key, 'yes'], {}, sent({ say: 'yes', of: String(quote!.at) })).status).toBe(403); expect(claim().quote!.said).toBeUndefined(); expect(answer(ctx(box, key), [key, 'yes'], {}, sent({ say: 'maybe', of: String(quote!.at) })).status).toBe(409)
  })
  it('never says what it costs us, who works on it or where it lies', () => {
    const { box, claim } = quoted(); box.patch('claim', claim().id, { lies: 'Shelf Nine', parts: [{ id: 'p', row: 'mug', n: 1, by: 'me', at: NOW }] }); const { html } = answer(ctx(box, claim().key), [claim().key], {}); expect(html).not.toContain('Shelf Nine'); expect(html).not.toMatch(/Our cost|only we/)
  })
})

describe('something is wrong with what they bought', () => {
  const KEY_ = 'a-key-nobody-can-guess-1', web = { key: KEY_, by: 'site', at: NOW }
  it('is written down by themselves, of their order, with a picture', () => {
    const { box } = shop(), order = buy(box, [mug(), newLine({ words: 'Delivery', count: 1, price: 500 })], { web }), page = answer(ctx(box, KEY_), [KEY_, 'wrong'], {}); expect(page.html).toContain('Mug'); expect(page.html).not.toContain('Delivery')
    const done = answer(ctx(box, KEY_), [KEY_, 'wrong'], {}, sent({ line: order.lines[0]!.id, words: 'It leaks' }, { photos: [{ id: 'shot', name: 'a.jpg', type: 'image/jpeg', size: 9 }, { id: 'bad', name: 'a.svg', type: 'image/svg+xml', size: 9 }] })), [claim] = box.all('claim') as [Claim]
    expect([done.status, done.to]).toEqual([200, claim.key]); expect(claim).toMatchObject({ web: true, by: '', state: 'asked', words: 'It leaks', photos: ['kept:shot'], order: order.id, good: 'mug' }); expect([...pictures(ctx(box, claim.key), claim.key)]).toEqual(['kept:shot'])
    expect(answer(ctx(box, KEY_), [KEY_, 'wrong'], {}, sent({ line: order.lines[0]!.id, words: 'Again' })).status).toBe(422); expect(box.all('claim')).toHaveLength(1)
  })
  it('is only of an order that was handed over, and only of a line that is on it', () => {
    const { box } = shop(), one = box.put('order', newOrder(box, { who: 'Ada', lines: [mug()], web })); bring(box, one.id, 'confirmed'); expect(answer(ctx(box, KEY_), [KEY_, 'wrong'], {}).status).toBe(404); expect(answer(ctx(box, KEY_), [KEY_], {}).status).toBe(404)
    bring(box, one.id, 'ready'); bring(box, one.id, 'over'); expect(answer(ctx(box, KEY_), [KEY_, 'wrong'], {}, sent({ line: 'other', words: 'It leaks' })).status).toBe(422); expect(answer(ctx(box, KEY_), [KEY_, 'wrong'], {}, sent({ line: one.lines[0]!.id, words: ' ' })).status).toBe(422); expect(box.all('claim')).toEqual([])
  })
})

it('gives them a sheet of the visit, and shows what was signed only there', () => {
  const { box } = shop(), one = planErrand(box, { what: 'fit', about: 'Shelf', who: 'Ada', place: '1 Quay', start: NOW + DAY, end: NOW + DAY + 3_600_000, people: ['me'] }); if (typeof one === 'string') throw new Error(one)
  expect(answer(ctx(box, one.key), [one.key], {}).html).toContain('1 Quay'); goOn(box, one.id, 'going'); goOn(box, one.id, 'there'); expect(signed(box, one.id, 'Ada Moss', 'data:image/png;base64,AAAA')).toBe(true)
  expect(answer(ctx(box, one.key), [one.key], {}).html).toContain('Ada Moss'); expect([...pictures(ctx(box, one.key), one.key)]).toEqual(['data:image/png;base64,AAAA']); expect(answer(ctx(box, one.key), [one.key, 'x'], {}).status).toBe(404); expect(stands(box, { of: 'errand', id: one.id })!.key).toBe('there')
})

describe('one only', () => {
  const laid = () => { const { box } = shop(), one = markOwn(box, 'mug', { is: 'used', fault: 'A chip', cents: 700 }); if ('ok' in one) throw new Error(one.why); return { box, one } }
  it('is a thing of its own at the counter, by its number too, and goes into a basket once', () => {
    const { box, one } = laid(), [good] = ownGoods(box); expect(good).toMatchObject({ id: one.id, name: 'Mug, used', price: 700, left: 1 }); expect(goodOfPiece(box, ' s-1 ')?.id).toBe(one.id)
    const line = lineFor(good!, 3); expect(line).toMatchObject({ count: 1, price: 700, stock: 'mug', pieces: [one.id], note: 'A chip' }); const once = add(emptyBasket(true), line); expect(add(once, lineFor(good!)).lines).toHaveLength(1); buy(box, [line]); expect(ownGoods(box)).toEqual([]); expect(goodOfPiece(box, 'S-1')).toBeUndefined()
  })
  it('offers one of it on the web, whatever the shop says of how many there are', () => {
    const { box, one } = laid(), its = goodsIn(box).products.find((each) => each.id === one.id)!.variants[0]!; expect(mostShown(its)).toBe(1); expect(its.note).toBeTruthy()
  })
  it('reads the number of a new one as that one', () => { const { box } = shop(); byBatch(box, 'pan', { pieces: true }); numberThem(box, 'pan', box.all('batch').find((one) => one.row === 'pan')!.id, '', ['P-1', 'P-2']); const [piece] = box.all('piece'); expect(lineFor(goodOfPiece(box, 'p-1')!)).toMatchObject({ stock: 'pan', pieces: [piece!.id], count: 1 }) })
  it('stands in the shop beside the new ones as long as it is there', () => {
    const { box, one } = laid(), found = () => goodsIn(box).products.find((each) => each.id === one.id); expect(found()).toMatchObject({ name: 'Mug, used', price: 700, state: 'in', variants: [{ free: 1, piece: one.id, stock: 'mug' }] }); expect(goodsIn(box).products.find((each) => each.id === 'mug')!.variants[0]!.free).toBe(39)
    buy(box, [lineFor(ownGoods(box)[0]!)]); expect(found()).toBeUndefined()
  })
  it('says the same word at the counter and in the shop', () => { const { box } = shop(); buy(box, [mug(38)]); const at = goodsOf(box).find((one) => one.id === 'mug')!; expect(at.word).toMatchObject({ is: 'few', n: 2 }); expect(goodsIn(box).products.find((one) => one.id === 'mug')!.variants[0]!.word).toEqual(at.word) })
})

it('tells of the care that is due only who said yes, once, and lets nobody call for it after', async () => {
  const { box } = shop(); box.put('table', { id: 'people', name: 'People', icon: 'Users', order: 2, by: 'me', at: NOW, fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'mail', name: 'Mail', type: 'email' }, { id: 'ask', name: 'May be asked', type: 'check', ask: true }], views: [] } as never)
  const who = (id: string, ask: boolean) => box.put('row', { id, table: 'people', order: 1, values: { name: id, mail: `${id}@home.test`, ask }, by: 'me', at: NOW, made: NOW } as never); who('ada', true); who('ben', false)
  box.patch('row', 'mug', { after: { again: [{ id: 'f', words: 'New filter', months: 6 }] } }); for (const id of ['ada', 'ben']) buy(box, [mug()], { who: id, row: id }); vi.setSystemTime(new Date('2027-09-04T10:00:00')); box.patch('house', 'house', { care: { tell: true } })
  const put: { to: string; once: string; kind: string; about?: string; words: string }[] = [], send = { rules: async () => ({ on: { email: true } }) as never, since: async () => 0, add: async (one: never) => { put.push(one); return { id: 'x' } } } as never
  const may = careOf(box).filter((one) => mayTell(box, one)).map((one) => one.who); expect(careOf(box).filter(isDue)).toHaveLength(2); await lineUp(box, send, {}); expect(put.map((one) => one.to)).toEqual(may.map((one) => `${one}@home.test`)); expect(may).toEqual(['ada'])
  const leaving = { kind: 'care', about: put[0]!.about!, once: put[0]!.once }; expect(stillWanted(box, leaving)).toBe(true); hasGone(box, leaving); expect(stillWanted(box, leaving)).toBe(false); await lineUp(box, send, {}); expect(put).toHaveLength(1)
  expect(everyDue(box, Date.now()).filter((one) => one.why === 'care').map((one) => one.id).sort()).toEqual(['ada', 'ben'])
})

describe.each([['en', 'GBP'], ['vi', 'VND']] as const)('the made-up shop in %s', (lang, currency) => {
  let box: Box
  beforeAll(async () => { vi.useFakeTimers({ now: new Date(2026, 5, 16, 15, 20) }); box = new Box(memorySource(), await made({ now: Date.now(), house: { lang, currency } })) })
  beforeEach(() => { vi.setSystemTime(new Date(2026, 5, 16, 15, 20)) })
  it('has a week of claims at the bench, one visit this week, one piece for sale as it is and three cares due', () => {
    const [claim, ...others] = box.all('claim'), [visit, ...rest] = box.all('errand'); expect(rest).toHaveLength(0); expect(claim).toMatchObject({ state: 'parts' }); expect(inCover(claim!)).toBe(true)
    const day = box.one('day', visit!.day)!; expect(day.start).toBeGreaterThan(Date.now()); expect(day.start).toBeLessThan(Date.now() + 7 * DAY); expect(ownForSale(box)).toHaveLength(1); expect(careOf(box).filter(isDue)).toHaveLength(3); expect([claim!.key, visit!.key, ...others.map((one) => one.key)].every((one) => KEY.test(one))).toBe(true)
    // Each came back after it was sold, went its way in order and stands where its last step says; one waits for a yes to its price.
    expect(new Set(others.map((one) => one.state))).toEqual(new Set(['asked', 'seen', 'ready', 'back'])); expect(others.filter((one) => one.quote && !one.quote.said)).toHaveLength(1)
    for (const one of box.all('claim')) { const times = one.steps.map((step) => step.at); expect(one.cover.from! <= one.cover.on).toBe(true); expect(times).toEqual([...times].sort((a, z) => a - z)); expect(times.at(-1)).toBeLessThanOrEqual(Date.now()); expect(one.steps.at(-1)!.to).toBe(one.state) }
  })
})
it.each([[2026, 11, 25, 1], [2027, 1, 28, 9], [2026, 8, 6, 20], [2027, 4, 2, 13], [2026, 9, 31, 23], [2028, 1, 29, 8]])('has three cares due whenever it is opened: %i, month %i, day %i', async (year, month, day, hour) => {
  vi.useFakeTimers({ now: new Date(year, month, day, hour) }); const box = new Box(memorySource(), await made({ now: Date.now(), house: { lang: 'en', currency: 'USD' } }))
  expect([careOf(box).filter(isDue).length, box.all('errand').length, ownForSale(box).length]).toEqual([3, 1, 1]); expect(box.all('claim').length).toBeGreaterThan(4); expect(box.all('claim').every((one) => one.cover.from! <= one.cover.on && one.steps.at(-1)!.at <= Date.now())).toBe(true); vi.useRealTimers()
}, 30_000)
it('is made of our own words only', () => { expect(readFileSync(new URL('../workspace/src/sample/shop/after.ts', import.meta.url), 'utf8')).toMatch(/^\/\/ origin: \w+ build/) })
