// What happens after the goods are gone, where it goes wrong: a piece that is laid apart and sold twice, a warranty that is counted from the wrong day, a
// repair nobody said yes to, a care that comes back in the wrong month, a visit that ends without its steps, and every edit asked of the server too.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { answered, isOpen, mayStep, offer, open, partsCost, putPart, sealedClaim, step, swapFor, theirFault, usePart, wrongClaim, type ClaimStop } from '../workspace/src/after/claim.ts'
import { careDone, careOf, mayTell, roundOn, wrongCare } from '../workspace/src/after/care.ts'
import { anotherDay, answerAt, goOn, planErrand, signed, usualSteps, wrongErrand } from '../workspace/src/after/errand.ts'
import { lifeOf } from '../workspace/src/after/life.ts'
import { coverOf, inCover, piecesCalled } from '../workspace/src/after/sold.ts'
import type { Box } from '../workspace/src/base/box.ts'
import type { Claim, Errand, Order, OrderLine, Row, Serial, Table } from '../workspace/src/base/model.ts'
import { bring, comeBack, pay } from '../workspace/src/order-rules/acts.ts'
import { newLine, newOrder } from '../workspace/src/order-rules/new.ts'
import { byBatch, keptFor, numberThem, whereabouts } from '../workspace/src/stock/goods.ts'
import { asNew, changeOwn, markOwn, ownForSale, ownIn, wrongPiece } from '../workspace/src/stock/own.ts'
import { levelOf, lotsOf } from '../workspace/src/stock/stock.ts'
import { RULE, sayShelf, shelfRule, shelfWord, wordFor } from '../workspace/src/stock/word.ts'
import { giveBack, openDrawer, sell } from '../workspace/src/till/acts.ts'
import { add, change, emptyBasket } from '../workspace/src/till/basket.ts'
import { left, row, shop } from './workspace-deliver-kit.ts'

const DAY = 86_400_000
beforeEach(() => { setLocale('en'); vi.useFakeTimers({ now: new Date('2027-03-03T10:00:00') }) })
const on = (day: string) => vi.setSystemTime(new Date(`${day}T10:00:00`))
const isClaim = (one: Claim | ClaimStop): Claim => { if (typeof one === 'string') throw new Error(one); return one }
const isPiece = (one: ReturnType<typeof markOwn>): Serial => { if ('ok' in one) throw new Error(one.why); return one }
const isErrand = (one: ReturnType<typeof planErrand>): Errand => { if (typeof one === 'string') throw new Error(one); return one }
const table = (box: Box) => box.one('table', 'goods') as Table, free = (box: Box, id = 'mug') => lotsOf(box, table(box), box.one('row', id)!)?.free
/** Twelve of them, each with a number, two years of warranty. */
function numbered() { const made = shop(); byBatch(made.box, 'pan', { pieces: true, months: 24 }); const batch = made.box.all('batch').find((one) => one.row === 'pan')!; const done = numberThem(made.box, 'pan', batch.id, '', ['P-1', 'P-2', 'P-3']); if (!done.ok) throw new Error(JSON.stringify(done)); return { ...made, piece: (code: string) => made.box.all('piece').find((one) => one.code === code)! } }
function buy(box: Box, lines: OrderLine[], part: Partial<Order> = {}): Order { const one = box.put('order', newOrder(box, { who: 'Ada Moss', lines, ...part })); for (const to of ['confirmed', 'ready', 'over'] as const) { const stop = bring(box, one.id, to); if (stop) throw new Error(stop) } return box.one('order', one.id)! }
const pan = (piece?: string, more: Partial<OrderLine> = {}) => newLine({ words: 'Pan', count: 1, price: 3500, stock: 'pan', ...(piece ? { pieces: [piece] } : {}), ...more }, '20')

describe('a piece that is laid apart', () => {
  it('takes one from those that are sold as new, and there are as many as before', () => {
    const { box, no } = shop(), one = isPiece(markOwn(box, 'mug', { is: 'opened', fault: 'Box torn', cents: 900 }))
    expect([left(box), free(box), one.code, one.own!.is]).toEqual([40, 39, 'S-1', 'opened']); expect(no).toEqual([])
    expect(ownForSale(box).map((each) => [each.piece.code, each.own.cents])).toEqual([['S-1', 900]])
  })
  it('keeps the number it has, and another piece keeps its place', () => {
    const { box, no, piece } = numbered(); isPiece(markOwn(box, 'pan', { is: 'shown', piece: piece('P-2').id, cents: 3000 }))
    expect(whereabouts(box, box.one('row', 'pan')!).map((one) => [one.piece.code, one.here, !!one.piece.own])).toEqual([['P-1', true, false], ['P-2', true, true], ['P-3', true, false]]); expect([free(box, 'pan'), no]).toEqual([11, []])
  })
  it('is not laid apart twice, nor under a number that is there, nor when none is left, nor for a price that is none', () => {
    const { box, piece } = numbered(), id = piece('P-1').id; isPiece(markOwn(box, 'pan', { is: 'used', piece: id }))
    expect(markOwn(box, 'pan', { is: 'used', piece: id })).toMatchObject({ why: 'twice' }); expect(markOwn(box, 'pan', { is: 'used', code: 'p-3' })).toMatchObject({ why: 'twice' }); expect(markOwn(box, 'mug', { is: 'used', cents: -1 })).toMatchObject({ why: 'none' })
    for (let n = 0; n < 40; n += 1) isPiece(markOwn(box, 'mug', { is: 'used' })); expect(markOwn(box, 'mug', { is: 'used' })).toMatchObject({ why: 'few' }); expect([left(box), free(box)]).toEqual([40, 0])
  })
  it('is known and not offered as long as it has no price', () => {
    const { box } = shop(), one = isPiece(markOwn(box, 'mug', { is: 'used' })); expect([ownIn(box, box.one('row', 'mug')!).length, ownForSale(box).length]).toEqual([1, 0])
    expect(changeOwn(box, one.id, { cents: 700 })).toBe(true); expect(ownForSale(box)).toHaveLength(1); expect(changeOwn(box, one.id, { cents: 0 })).toBe(false)
  })
  it('is never what somebody gets who buys a new one', () => {
    const { box, no } = shop(); isPiece(markOwn(box, 'mug', { is: 'used', cents: 500 })); buy(box, [newLine({ words: 'Mug', count: 39, price: 1200, stock: 'mug' })])
    expect([left(box), free(box), ownForSale(box).length, no]).toEqual([1, 0, 1, []])
  })
  it('is sold as itself, once, and is offered again when it comes back', () => {
    const { box, no } = shop(), one = isPiece(markOwn(box, 'mug', { is: 'used', cents: 500 })), line = () => newLine({ words: 'Mug', count: 1, price: 500, stock: 'mug', pieces: [one.id] })
    const order = buy(box, [line(), newLine({ words: 'Mug', count: 2, price: 1200, stock: 'mug' })]); expect([left(box), free(box), ownForSale(box).length]).toEqual([37, 37, 0])
    const other = box.put('order', newOrder(box, { who: 'Ben', lines: [line()] })); bring(box, other.id, 'confirmed'); bring(box, other.id, 'ready'); expect(bring(box, other.id, 'over')).toBe('shelf')
    comeBack(box, order.id, [{ line: order.lines[0]!.id, count: 1 }], { shelf: true }); expect([left(box), free(box), ownForSale(box).length, no]).toEqual([38, 37, 1, []])
  })
  it('comes back as a new one where the new one came back', () => {
    const { box } = shop(), one = isPiece(markOwn(box, 'mug', { is: 'used', cents: 500 })), order = buy(box, [newLine({ words: 'Mug', count: 1, price: 500, stock: 'mug', pieces: [one.id] }), newLine({ words: 'Mug', count: 2, price: 1200, stock: 'mug' })])
    comeBack(box, order.id, [{ line: order.lines[1]!.id, count: 2 }], { shelf: true }); expect([left(box), free(box), ownForSale(box).length]).toEqual([39, 39, 0])
  })
  it('is kept for whoever ordered it, and free again when they call it off', () => {
    const { box, no } = shop(), one = isPiece(markOwn(box, 'mug', { is: 'used', cents: 500 })), order = box.put('order', newOrder(box, { who: 'Ada', lines: [newLine({ words: 'Mug', count: 1, price: 500, stock: 'mug', pieces: [one.id] }), newLine({ words: 'Mug', count: 3, price: 1200, stock: 'mug' })] }))
    bring(box, order.id, 'confirmed'); expect([keptFor(box, 'mug', order.id), ownForSale(box).length, free(box)]).toEqual([4, 0, 36]); bring(box, order.id, 'cancelled'); expect([keptFor(box, 'mug', order.id), ownForSale(box).length, free(box), no]).toEqual([0, 1, 39, []])
  })
  it('goes over the counter once, however many tills have it in the basket', () => {
    const { box, no } = shop(), one = isPiece(markOwn(box, 'mug', { is: 'shown', cents: 500 })), drawer = openDrawer(box, 'Till 1', 0); if (typeof drawer === 'string') throw new Error(drawer)
    const line = newLine({ words: 'Mug', count: 1, price: 500, stock: 'mug', pieces: [one.id] }), basket = add(add(emptyBasket(false), line), { ...line, id: 'again' }); expect(basket.lines).toHaveLength(1); expect(change(basket, line.id, { count: 5 }).lines[0]!.count).toBe(1)
    expect(sell(box, basket, [{ way: 'cash', amount: 500 }], drawer)).toMatchObject({ state: 'over' }); expect(sell(box, { ...basket, id: 'other' }, [{ way: 'cash', amount: 500 }], drawer)).toBe('shelf'); expect([left(box), ownForSale(box).length]).toEqual([39, 0])
    expect(giveBack(box, basket.id, [{ line: line.id, count: 1 }], drawer, { shelf: true })).toBeUndefined(); expect([left(box), free(box), ownForSale(box).length, no]).toEqual([40, 39, 1, []])
  })
  it('is one of the new ones again when somebody says so', () => { const { box, no } = shop(), one = isPiece(markOwn(box, 'mug', { is: 'opened', cents: 1 })); expect(asNew(box, one.id)).toBe(true); expect([free(box), ownIn(box, box.one('row', 'mug')!).length, no]).toEqual([40, 0, []]) })
  it('does not move to the batch of something else, and nobody signs for another', () => {
    const { box } = shop(), one = isPiece(markOwn(box, 'mug', { is: 'opened' })), was = { ...one, own: undefined, batch: 'nowhere' }
    expect(wrongPiece(box, was as Serial, one, 'me')).toBe('fixed'); expect(wrongPiece(box, one, { ...one, own: { ...one.own!, cents: 5 } }, 'you')).toBe('name'); expect(wrongPiece(box, one, { ...one, row: 'pan' }, 'me')).toBe('fixed'); expect(wrongPiece(box, one, { ...one, code: 'X' }, 'me')).toBeUndefined()
  })
})

describe('the word on the shelf', () => {
  it('says the first that fits', () => {
    expect(wordFor({ free: 0, coming: 0 }, RULE)).toEqual({ is: 'out' }); expect(wordFor({ free: 0, coming: 5, day: '2027-03-09' }, RULE)).toEqual({ is: 'coming', more: true, day: '2027-03-09' }); expect(wordFor({ free: 3, coming: 0 }, RULE)).toEqual({ is: 'few', n: 3 }); expect(wordFor({ free: 4, coming: 0, since: 0 }, RULE)).toEqual({ is: 'new' })
    expect(wordFor({ free: 4, coming: 0, since: 14 }, RULE)).toEqual({ is: 'here' }); expect(wordFor({ free: -2, coming: 0 }, RULE)).toEqual({ is: 'out' }); expect(wordFor({ free: 0.4, coming: 0 }, RULE)).toEqual({ is: 'out' })
  })
  it('goes by what the house says, and by what is usual where that means nothing', () => { expect(shelfRule({ shelf: { few: 0, fresh: 30 } })).toEqual({ few: 0, fresh: 30 }); expect(shelfRule({ shelf: { few: -1, fresh: 1.5 } })).toEqual(RULE); expect(wordFor({ free: 1, coming: 0 }, { few: 0, fresh: 0 })).toEqual({ is: 'here' }) })
  it('counts neither what is kept for somebody nor what is sold as itself', () => {
    const { box } = shop(); for (let n = 0; n < 2; n += 1) isPiece(markOwn(box, 'pan', { is: 'used' })); expect(shelfWord(box, table(box), box.one('row', 'pan')!)!.is).toBe('here')
    const order = box.put('order', newOrder(box, { who: 'Ada', lines: [newLine({ words: 'Pan', count: 8, price: 1, stock: 'pan' })] })); bring(box, order.id, 'confirmed'); expect(shelfWord(box, table(box), box.one('row', 'pan')!)).toEqual({ is: 'few', n: 2 })
  })
  it('says nothing of what nobody counts', () => { const { box } = shop(); box.put('row', row('tea', { name: 'Tea', price: 100 })); expect(shelfWord(box, table(box), box.one('row', 'tea')!)).toBeUndefined() })
  it('is said in both languages', () => { expect([sayShelf({ is: 'few', n: 2 }, false), sayShelf({ is: 'few', n: 2 }, true), sayShelf({ is: 'coming', day: 'x' }, false)]).toEqual(['Only 2 left', 'Chỉ còn 2', 'On the way, x']) })
})

describe('warranty', () => {
  it('runs from the day it was handed over, not the day it was ordered', () => {
    const { box, piece } = numbered(), id = piece('P-1').id, one = box.put('order', newOrder(box, { who: 'Ada', lines: [pan(id)] })); bring(box, one.id, 'confirmed'); on('2027-03-31'); bring(box, one.id, 'ready'); bring(box, one.id, 'over')
    expect(coverOf(box, { piece: id }, '2028-01-01')).toEqual({ on: '2028-01-01', from: '2027-03-31', until: '2029-03-31' }); expect(whereabouts(box, box.one('row', 'pan')!)[0]!.until).toBe('2029-03-31')
  })
  it('ends on its last day, and not before', () => { const cover = { from: '2027-02-28', until: '2029-02-28' }; expect(inCover({ cover: { ...cover, on: '2029-02-28' } })).toBe(true); expect(inCover({ cover: { ...cover, on: '2029-03-01' } })).toBe(false); expect(inCover({ cover: { on: '2027-01-01' } })).toBe(false) })
  it('is what the piece itself has, where that is laid apart', () => { const { box, piece } = numbered(), id = piece('P-1').id; isPiece(markOwn(box, 'pan', { is: 'used', piece: id, cents: 100, months: 3 })); buy(box, [pan(id)]); expect(coverOf(box, { piece: id }, '2027-03-03').until).toBe('2027-06-03') })
  it('is of a thing without a number, by its line', () => { const { box } = shop(); box.patch('row', 'mug', { after: { months: 12 } }); const order = buy(box, [newLine({ words: 'Mug', count: 1, price: 1, stock: 'mug' })]); expect(coverOf(box, { order: order.id, line: order.lines[0]!.id }, '2027-03-03').until).toBe('2028-03-03') })
  it('is said by the server, whatever a page sends', () => {
    const { box, piece } = numbered(), id = piece('P-1').id; buy(box, [pan(id)]); const one = isClaim(open(box, { who: 'Ada', piece: id, words: 'Dents' })), lie = { ...one, cover: { on: one.cover.on, until: '2099-01-01' } }
    expect(sealedClaim(box, null, lie).cover.until).toBe('2029-03-03'); expect(sealedClaim(box, one, lie).cover.until).toBe('2029-03-03'); box.patch('row', 'pan', { lots: { ...box.one('row', 'pan')!.lots!, months: 1 } }); expect(sealedClaim(box, one, { ...one, day: '2027-03-09' }).cover.until).toBe('2029-03-03')
  })
  it('goes on with what came in its place', () => {
    const { box, piece, no } = numbered(); buy(box, [pan(piece('P-1').id)]); on('2028-03-03'); const one = isClaim(open(box, { who: 'Ada', piece: piece('P-1').id, words: 'Broke', here: true })); step(box, one.id, 'seen'); expect(swapFor(box, one.id, piece('P-2').id)).toBeUndefined(); expect(step(box, one.id, 'ready', { end: 'replaced' })).toBeUndefined(); step(box, one.id, 'back')
    expect(coverOf(box, { piece: piece('P-2').id }, '2028-04-01').until).toBe('2029-03-03'); expect(lifeOf(box, piece('P-2').id)).toMatchObject({ at: 'theirs', who: 'Ada', until: '2029-03-03' }); expect(no).toEqual([])
  })
})

describe('something is wrong with it', () => {
  const inside = () => { const made = numbered(); buy(made.box, [pan(made.piece('P-1').id)]); return { ...made, claim: isClaim(open(made.box, { who: '', piece: made.piece('P-1').id, words: 'The handle is loose', here: true })) } }
  const outside = () => { const made = numbered(); buy(made.box, [pan(made.piece('P-1').id)]); on('2030-01-10'); return { ...made, claim: isClaim(open(made.box, { who: '', piece: made.piece('P-1').id, words: 'The handle is loose', here: true })) } }
  it('fills in whom and what from the piece', () => { const { claim } = inside(); expect(claim).toMatchObject({ number: '1001', who: 'Ada Moss', what: 'Pan', good: 'pan', state: 'in' }); expect(claim.order).toBeTruthy(); expect(claim.line).toBeTruthy() })
  it('goes one step after another, and to its end once', () => {
    const { box, claim, no } = inside(); expect(step(box, claim.id, 'ready', { end: 'mended' })).toBe('road'); expect(step(box, claim.id, 'back')).toBe('road'); expect(step(box, claim.id, 'seen')).toBeUndefined(); expect(step(box, claim.id, 'parts')).toBeUndefined(); expect(step(box, claim.id, 'ready')).toBe('end'); expect(step(box, claim.id, 'ready', { end: 'mended' })).toBeUndefined(); expect(step(box, claim.id, 'back')).toBeUndefined()
    for (const to of ['asked', 'in', 'seen', 'parts', 'ready', 'back', 'off'] as const) expect(step(box, claim.id, to, { why: 'x', end: 'no' })).toBe('road'); expect(isOpen(box.one('claim', claim.id)!)).toBe(false); expect(no).toEqual([])
  })
  it('asks nothing for what is under warranty', () => { const { box, claim } = inside(); expect(offer(box, claim.id, [{ id: 'a', words: 'Handle', count: 1, price: 900 }])).toBe('covered') })
  it('asks them first when it is not, and the repair is an order they pay', () => {
    const { box, claim, no } = outside(); step(box, claim.id, 'seen'); expect(step(box, claim.id, 'ready', { end: 'mended' })).toBe('quote'); expect(offer(box, claim.id, [{ id: 'a', words: 'Handle', count: 2, price: 900 }, { id: 'b', words: ' ', count: 1, price: 5 }])).toBeUndefined()
    expect(step(box, claim.id, 'ready', { end: 'mended' })).toBe('waits'); expect(answered(box, claim.id, true)).toBeUndefined(); const now = box.one('claim', claim.id)!, bill = box.one('order', now.bill)!; expect([bill.state, bill.lines.length, bill.taxIn, bill.lines[0]!.tax]).toEqual(['confirmed', 1, true, '20']); expect(answered(box, claim.id, false)).toBe('closed'); expect(offer(box, claim.id, [{ id: 'a', words: 'More', count: 1, price: 9900 }])).toBe('closed')
    expect(step(box, claim.id, 'ready', { end: 'mended' })).toBeUndefined(); expect(step(box, claim.id, 'back')).toBe('unpaid'); expect(typeof pay(box, { order: bill.id, way: 'card', amount: 1800 })).toBe('object'); expect(step(box, claim.id, 'back')).toBeUndefined(); expect(box.one('order', bill.id)!.state).toBe('over'); expect(no).toEqual([])
  })
  it('can go back unpaid when somebody writes why', () => { const { box, claim } = outside(); step(box, claim.id, 'seen'); offer(box, claim.id, [{ id: 'a', words: 'Handle', count: 1, price: 900 }]); answered(box, claim.id, true); step(box, claim.id, 'ready', { end: 'mended' }); expect(step(box, claim.id, 'back', { why: 'On account' })).toBeUndefined() })
  it('goes back as it is when they say no', () => { const { box, claim, no } = outside(); step(box, claim.id, 'seen'); offer(box, claim.id, [{ id: 'a', words: 'Handle', count: 1, price: 900 }]); answered(box, claim.id, false, 'Too dear'); expect(step(box, claim.id, 'ready', { end: 'mended' })).toBe('quote'); expect(step(box, claim.id, 'ready', { end: 'no', why: 'They do not want it' })).toBeUndefined(); expect(box.one('claim', claim.id)!.bill).toBeUndefined(); expect(no).toEqual([]) })
  it('is not under warranty any more when it is their own doing, and that has a reason', () => { const { box, claim } = inside(); step(box, claim.id, 'seen'); expect(theirFault(box, claim.id, ' ')).toBe('why'); expect(theirFault(box, claim.id, 'Dropped')).toBeUndefined(); expect(step(box, claim.id, 'ready', { end: 'mended' })).toBe('quote'); expect(offer(box, claim.id, [{ id: 'a', words: 'Handle', count: 1, price: 900 }])).toBeUndefined(); expect(theirFault(box, claim.id, undefined)).toBe('quote') })
  it('takes parts off the shelf and brings back what was not needed', () => {
    const { box, claim, no } = inside(); expect(usePart(box, 'claim', claim.id, 'mug', 3)).toBeUndefined(); expect(usePart(box, 'claim', claim.id, 'mug', 99)).toBe('few'); expect([left(box), box.one('claim', claim.id)!.parts!.length]).toEqual([37, 1])
    const part = box.one('claim', claim.id)!.parts![0]!; expect(putPart(box, 'claim', claim.id, part.id)).toBe(true); expect(putPart(box, 'claim', claim.id, part.id)).toBe(false); expect([left(box), no]).toEqual([40, []])
  })
  it('knows what the parts cost, and says nothing where nobody said it', () => {
    const { box, claim } = inside(); byBatch(box, 'mug', {}); const batch = box.all('batch').find((one) => one.row === 'mug')!; usePart(box, 'claim', claim.id, 'mug', 2); expect(partsCost(box, claim.id, box.one('claim', claim.id)!.parts)).toBeUndefined()
    box.put('batch', { ...batch, cents: 250 }); expect(partsCost(box, claim.id, box.one('claim', claim.id)!.parts)).toBe(500)
  })
  it('lays back what an order brought over from another app had sold', () => {
    const come = (batches: boolean) => {
      const { box } = shop(); if (batches) byBatch(box, 'mug'); const was = left(box)
      const order = box.put('order', { ...newOrder(box, { who: 'Ada', lines: [newLine({ words: 'Mug', count: 3, price: 1200, stock: 'mug' })] }), state: 'over' })
      const line = order.lines[0]!.id, seen = [0]; for (const count of [1, 2]) { comeBack(box, order.id, [{ line, count }], { shelf: true }); seen.push(left(box)! - was!) }
      comeBack(box, order.id, [{ line, count: 1 }], { shelf: true }); return [...seen, left(box)! - was!]
    }
    expect([come(false), come(true)]).toEqual([[0, 1, 3, 3], [0, 1, 3, 3]])
  })
  it('gives money back only over the order', () => { const { box, claim } = inside(); step(box, claim.id, 'seen'); expect(step(box, claim.id, 'ready', { end: 'money' })).toBe('back'); comeBack(box, claim.order!, [{ line: claim.line!, count: 1 }]); expect(step(box, claim.id, 'ready', { end: 'money' })).toBeUndefined() })
  it('is not the server’s to take when it skips, signs for another or changes what was agreed', () => {
    const { box, claim } = outside(), at = Date.now(), jump = { ...claim, state: 'ready' as const, end: 'mended' as const, steps: [...claim.steps, { id: 'x', to: 'ready' as const, by: 'me', at, end: 'mended' as const }] }
    expect(wrongClaim(box, claim, jump, 'me')).toBe('step'); expect(wrongClaim(box, claim, { ...claim, steps: [{ ...claim.steps[0]!, at: 1 }] }, 'me')).toBe('fixed'); expect(wrongClaim(box, claim, { ...claim, state: 'seen', steps: [...claim.steps, { id: 'x', to: 'seen', by: 'you', at }] }, 'me')).toBe('name'); expect(wrongClaim(box, claim, { ...claim, number: '7' }, 'me')).toBe('fixed'); expect(wrongClaim(box, claim, { ...claim, bill: 'o' }, 'me')).toBe('fixed'); expect(wrongClaim(box, null, { ...claim, web: true }, 'me')).toBe('fixed')
    offer(box, claim.id, [{ id: 'a', words: 'Handle', count: 1, price: 900 }]); answered(box, claim.id, true); const now = box.one('claim', claim.id)!; expect(wrongClaim(box, now, { ...now, quote: { ...now.quote!, lines: [{ ...now.quote!.lines[0]!, price: 9 }] } }, 'me')).toBe('fixed'); expect(wrongClaim(box, now, null, 'me')).toBe('fixed'); expect(mayStep(box, now, 'back')).toBe('road')
  })
})

describe('the care that comes back', () => {
  const filter = (months = 6) => { const made = shop(); made.box.patch('row', 'pan', { after: { again: [{ id: 'f', words: 'New filter', months, good: 'mug' }] } }); return made }
  it('is counted from the day it was handed over each time, also at the end of a month', () => {
    expect(roundOn('2027-08-31', 6, '2028-02-22')).toEqual({ round: 1, day: '2028-02-29' }); expect(roundOn('2027-08-31', 6, '2028-02-21')).toBeUndefined(); expect(roundOn('2027-08-31', 6, '2028-08-31')).toEqual({ round: 2, day: '2028-08-31' }); expect(roundOn('2027-08-31', 0, '2028-08-31')).toBeUndefined()
  })
  it('makes one for each line, worth what they would buy', () => { const { box } = filter(); buy(box, [pan(undefined, { count: 2 }), newLine({ words: 'Mug', count: 1, price: 1, stock: 'mug' })]); expect(careOf(box)).toEqual([]); on('2027-09-03'); expect(careOf(box)).toMatchObject([{ round: 1, day: '2027-09-03', is: 'due', worth: 240_000, count: 2, who: 'Ada Moss' }]) })
  it('is not for what came back or was called off', () => { const { box } = filter(), order = buy(box, [pan()]); comeBack(box, order.id, [{ line: order.lines[0]!.id, count: 1 }]); on('2027-09-03'); expect(careOf(box)).toEqual([]) })
  it('is done when they bought again, by themselves or because we asked', () => { const { box, no } = filter(); buy(box, [pan()]); on('2027-09-01'); careDone(box, careOf(box)[0]!, 'called'); expect(careOf(box)[0]!.is).toBe('told'); buy(box, [newLine({ words: 'Mug', count: 1, price: 1200, stock: 'mug' })]); expect(careOf(box)[0]!.is).toBe('bought'); on('2028-03-03'); expect(careOf(box)[0]).toMatchObject({ round: 2, is: 'due' }); expect(no).toEqual([]) })
  it('comes again after a no, and never after a never', () => { const { box } = filter(); buy(box, [pan()]); on('2027-09-03'); careDone(box, careOf(box)[0]!, 'no'); expect(careOf(box)[0]!.is).toBe('no'); on('2028-03-03'); expect(careOf(box)[0]!.is).toBe('due'); careDone(box, careOf(box)[0]!, 'never'); on('2028-09-03'); expect(careOf(box)[0]!.is).toBe('never') })
  it('is not told to anybody who did not say yes', () => { const { box } = filter(); buy(box, [pan()]); on('2027-09-03'); box.patch('house', 'house', { care: { tell: true } }); expect(mayTell(box, careOf(box)[0]!)).toBe(false) })
  it('is only added to', () => { const { box } = filter(); buy(box, [pan()]); on('2027-09-03'); const one = careDone(box, careOf(box)[0]!, 'called'); expect(wrongCare(one, { ...one, did: [] }, 'me')).toBe('fixed'); expect(wrongCare(null, { ...one, id: 'x' }, 'me')).toBe('fixed'); expect(wrongCare(one, { ...one, did: [...one.did, { id: 'b', is: 'no', by: 'you', at: 1 }] }, 'me')).toBe('name') })
})

describe('a visit at theirs', () => {
  const start = () => Date.now() + DAY, going = (more = {}) => { const { box, no } = shop(); return { box, no, one: isErrand(planErrand(box, { what: 'fit', about: 'Pan', who: 'Ada', place: '4 Mill Lane', start: start(), end: start() + 3_600_000, people: ['me'], ...more })) } }
  it('stands in the calendar, and moves with it', () => { const { box, one, no } = going(); expect(box.one('day', one.day)).toMatchObject({ title: 'Fit: Pan, Ada', place: '4 Mill Lane', people: ['me'] }); expect(anotherDay(box, one.id, start() + DAY, start() + DAY + 60_000, ['me'])).toBeUndefined(); expect(box.one('day', one.day)!.start).toBe(start() + DAY); expect(no).toEqual([]) })
  it('needs a place, a time and somebody who goes', () => { const { box } = shop(), base = { what: 'fit' as const, about: 'Pan', who: 'Ada', place: 'x', start: 1, end: 2, people: ['me'] }; expect(planErrand(box, { ...base, place: ' ' })).toBe('words'); expect(planErrand(box, { ...base, end: 1 })).toBe('words'); expect(planErrand(box, { ...base, people: [] })).toBe('who') })
  it('is done when every step is, and they signed or somebody says why not', () => {
    const { box, one, no } = going(); expect(goOn(box, one.id, 'done')).toBe('road'); goOn(box, one.id, 'there'); expect(goOn(box, one.id, 'done')).toBe('steps'); for (const each of one.steps) answerAt(box, one.id, each.id, each.ask === 'tick' ? true : 'x'); expect(goOn(box, one.id, 'done')).toBe('sign'); expect(signed(box, one.id, 'Ada', 'javascript:alert(1)')).toBe(false); expect(signed(box, one.id, 'Ada', 'data:image/png;base64,AAAA')).toBe(true); expect(goOn(box, one.id, 'done')).toBeUndefined()
    const done = box.one('errand', one.id)!; expect(wrongErrand(done, { ...done, did: 'More' }, 'me')).toBe('fixed'); expect(no).toEqual([])
  })
  it('takes what was written down without a signal in one go', () => { const { box, one } = going(), at = Date.now(), answers = Object.fromEntries(one.steps.map((each) => [each.id, { value: each.ask === 'tick' ? true : 'x', by: 'me', at }])), now: Errand = { ...one, state: 'done', answers, sign: { name: 'Ada', ink: 'data:image/png;base64,AAAA', by: 'me', at }, trail: [...one.trail, { id: 'a', to: 'there', by: 'me', at }, { id: 'b', to: 'done', by: 'me', at }] }; expect(wrongErrand(one, now, 'me')).toBeUndefined(); expect(wrongErrand(one, { ...now, trail: [...one.trail, { id: 'b', to: 'done', by: 'me', at }] }, 'me')).toBe('step'); expect(wrongErrand(one, now, 'you')).toBe('name'); void box })
  it('can be missed, for a reason, and gets another day', () => { const { box, one } = going(); expect(goOn(box, one.id, 'missed')).toBe('why'); goOn(box, one.id, 'missed', 'Nobody home'); expect(anotherDay(box, one.id, start(), start() + 1000, ['me'])).toBeUndefined(); expect(box.one('errand', one.id)!.state).toBe('open') })
  it('ends the care it was for', () => { const { box } = shop(); box.patch('row', 'pan', { after: { again: [{ id: 'f', words: 'Service', months: 6, visit: true }] } }); buy(box, [pan()]); on('2027-09-03'); const due = careOf(box)[0]!, one = isErrand(planErrand(box, { what: 'care', about: 'Pan', who: 'Ada', place: 'x', start: 1, end: 2, people: ['me'], care: due.id })); goOn(box, one.id, 'there'); for (const each of one.steps) answerAt(box, one.id, each.id, each.ask === 'tick' ? true : 'x'); goOn(box, one.id, 'done', 'Signed on paper'); expect(careOf(box)[0]!.is).toBe('bought') })
  it('has steps for each kind in both languages', () => { for (const kind of ['fit', 'mend', 'measure', 'care'] as const) expect(usualSteps(kind, true).map((one) => one.ask)).toEqual(usualSteps(kind, false).map((one) => one.ask)) })
})

describe('one piece, its whole life', () => {
  it('tells where it is and all that happened, in order', () => {
    const { box, piece } = numbered(), id = piece('P-1').id; expect(lifeOf(box, id)).toMatchObject({ at: 'here', name: 'Pan' }); on('2027-03-04'); const order = buy(box, [pan(id)], { row: 'mug' }); expect(lifeOf(box, id)).toMatchObject({ at: 'theirs', who: 'Ada Moss', person: 'mug', until: '2029-03-04', left: 731 })
    on('2027-05-01'); const claim = isClaim(open(box, { who: '', piece: id, words: 'Loose', here: true })); expect(lifeOf(box, id)).toMatchObject({ at: 'mend', claim: claim.id }); on('2027-05-02'); step(box, claim.id, 'seen'); step(box, claim.id, 'ready', { end: 'mended' }); step(box, claim.id, 'back'); on('2027-06-01'); comeBack(box, order.id, [{ line: order.lines[0]!.id, count: 1 }], { shelf: true })
    const life = lifeOf(box, id)!; expect(life.at).toBe('here'); expect(life.past.map((one) => one.claim ?? one.is).slice(0, 6)).toEqual(['back', 'back', 'ready', 'seen', 'in', 'sold']); expect(life.past.at(-1)!.is === 'came' || life.past.at(-1)!.is === 'sold').toBe(true)
  })
  it('is found by its number however that is typed', () => { const { box } = numbered(); expect(piecesCalled(box, ' p-1 ').map((one) => one.code)).toEqual(['P-1']); expect(piecesCalled(box, '')).toEqual([]) })
  it('says once that it was laid apart', () => { const { box, piece } = numbered(); isPiece(markOwn(box, 'pan', { is: 'used', piece: piece('P-1').id, fault: 'Scratched' })); expect(lifeOf(box, piece('P-1').id)!.past.filter((one) => one.is === 'own')).toHaveLength(1); expect(levelOf(box, table(box), box.one('row', 'pan') as Row)).toBe(12) })
})
