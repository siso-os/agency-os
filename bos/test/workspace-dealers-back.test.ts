// Goods that went back to whoever sold them, and both sides of what is owed. Every sum here is a paper's: what is taken off a purchase is what stood on it.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Buy, BuyLine, Held, StoreSlip, Table } from '../workspace/src/base/model.ts'
import { backsBy, backSum, onPaper } from '../workspace/src/buying/back.ts'
import { asksBy, owedOn, staleIn } from '../workspace/src/buying/owed.ts'
import { payables } from '../workspace/src/cash/payables.ts'
import { buysOf, papersOf, sidesOf, writes } from '../workspace/src/trade/offset.ts'

const NOW = new Date('2027-03-03T10:00:00').getTime(), DAY = 86_400_000, TODAY = '2027-03-03'
beforeEach(() => { vi.useFakeTimers({ now: NOW }) })
const base = { by: 'me', at: 1 }
const MAKERS = { ...base, id: 'makers', name: 'Suppliers', one: 'supplier', icon: 'Table2', order: 1, views: [], fields: [{ id: 'name', name: 'Name', type: 'text' }] } as Table
const line = (id: string, stock: string, count: number, price: number, more: Partial<BuyLine> = {}): BuyLine => ({ id, stock, words: stock, count, price, ...more })
const buy = (id: string, days: number, lines: BuyLine[], more: Partial<Buy> = {}): Buy => ({ id, number: id.toUpperCase(), from: 'mill', who: 'Mill', state: 'in', day: TODAY, currency: 'EUR', lines, steps: [{ to: 'in', by: 'me', at: NOW - days * DAY }], ...base, ...more })
const slip = (id: string, days: number, lines: [string, number][], more: Partial<StoreSlip> = {}): StoreSlip => ({ id, number: `OUT-${id}`, do: 'out', state: 'done', why: 'back', who: 'Mill', store: 'main', lines: lines.map(([row, n]) => ({ row, words: row, n })), steps: [{ to: 'draft', by: 'me', at: NOW - days * DAY - 5 }, { to: 'done', by: 'me', at: NOW - days * DAY }], ...base, ...more })
const open = (more: Held) => { const held = bare({ name: 'House' }); return new Box(memorySource(), { ...held, house: [{ ...held.house![0]!, currency: 'EUR', me: 'me' }], table: [MAKERS], row: [{ ...base, id: 'mill', table: 'makers', made: 1, order: 1, values: { name: 'Mill' } }], ...more } as Held) }
const owed = (box: Box, id: string) => owedOn(box.one('buy', id)!, asksBy(box.all('bill')).get(id), TODAY, backsBy(box).get(id))

describe('goods sent back', () => {
  it('lower what we owe by what they cost on the paper: with what came off and the tax, without the van', () => {
    const box = open({ buy: [buy('a', 9, [line('1', 'chair', 10, 1_000), line('2', 'lamp', 3, 333)], { off: 100, extra: 700, vat: 2_000 })], slip: [slip('s', 2, [['chair', 4]])] }), paper = onPaper(box.one('buy', 'a')!)
    expect(paper.reduce((n, one) => n + one, 0)).toBe(10_999 - 100 + 2_000); expect(owed(box, 'a')).toMatchObject({ all: 10_999 - 100 + 700 + 2_000 - Math.round(paper[0]! * .4), spare: 0 })
  })
  it('piece by piece it is the whole line to the cent, however it is cut up', () => { const lines = [line('1', 'nail', 3, 100, { off: 1 })], cut = open({ buy: [buy('a', 9, lines)], slip: [slip('s', 3, [['nail', 1]]), slip('t', 2, [['nail', 1]]), slip('u', 1, [['nail', 1]])] }); expect(backsBy(cut).get('a')!.map((one) => one.cents)).toEqual([100, 99, 100]); expect(owed(cut, 'a').owes).toBe(0) })
  it('the last purchase first, never more than was bought, never one that came after it went or that is somebody else’s', () => {
    const box = open({ buy: [buy('old', 9, [line('1', 'chair', 5, 900)]), buy('new', 5, [line('1', 'chair', 2, 1_000)]), buy('later', 0, [line('1', 'chair', 50, 1_000)]), buy('other', 4, [line('1', 'chair', 50, 1)], { who: 'Forge', from: 'forge' }), buy('off', 4, [line('1', 'chair', 9, 1)], { state: 'off' })], slip: [slip('s', 2, [['chair', 9]])] })
    expect([...backsBy(box)].map(([id, all]) => [id, all.map((one) => one.n), backSum(all)])).toEqual([['new', [2], 2_000], ['old', [5], 4_500]]); expect([owed(box, 'later').owes, owed(box, 'other').owes]).toEqual([50_000, 50])
  })
  it('a draft, one that was called off, waste and a load to another store take nothing off', () => {
    const goods = [line('1', 'chair', 5, 900)]; for (const more of [{ state: 'draft' as const }, { state: 'off' as const }, { why: 'waste' as const }, { why: 'own' as const }, { do: 'carry' as const, why: undefined }]) expect(backsBy(open({ buy: [buy('a', 9, goods)], slip: [slip('s', 2, [['chair', 2]], more)] })).size).toBe(0)
  })
  it('paid already: they owe it to us, and nothing goes below nothing', () => { const box = open({ buy: [buy('a', 9, [line('1', 'chair', 2, 1_000)], { paid: { cents: 1_500, way: 'transfer' } })], slip: [slip('s', 2, [['chair', 1]])] }); expect(owed(box, 'a')).toMatchObject({ all: 1_000, owes: 0, spare: 500 }); expect(payables(box, TODAY)).toEqual([]) })
  it('a request to pay the whole of it is stale once some went back, so nobody agrees to more than is owed', () => {
    const box = open({ buy: [buy('a', 9, [line('1', 'chair', 2, 1_000)])], slip: [slip('s', 2, [['chair', 1]])] }), ask = { id: 'q', lines: [{ id: 'l', words: 'A', count: 1, price: 2_000, buy: 'a' }] }; expect(staleIn(box, ask)).toBe('a'); expect(staleIn(box, { ...ask, lines: [{ ...ask.lines[0]!, price: 1_000 }] })).toBeUndefined()
  })
  it('the same figure stands on both sides, and a set-off is never more than is left of it', () => { const box = open({ buy: [buy('a', 9, [line('1', 'chair', 2, 1_000)])], slip: [slip('s', 2, [['chair', 1]])] }); expect(sidesOf(box, 'x', 'mill', 'EUR', TODAY).ours).toBe(1_000); expect(buysOf(box, 'mill', 'EUR', TODAY)[0]!.owes).toBe(payables(box, TODAY)[0]!.owes) })
})
it('a set-off names each paper it touches, before and after somebody agreed', () => {
  const CUST = { ...MAKERS, id: 'cust', order: 2 } as Table, box = open({ table: [MAKERS, CUST], row: [{ ...base, id: 'mill', table: 'makers', made: 1, order: 1, values: { name: 'Mill' } }, { ...base, id: 'm2', table: 'cust', made: 1, order: 1, values: { name: 'Mill' } }], buy: [buy('a', 9, [line('1', 'chair', 1, 700)]), buy('b', 8, [line('1', 'chair', 1, 900)])], buyer: [{ id: 'm2', code: 'C', seller: 'mill', ...base }],
    bill: ['one', 'two'].map((id, n) => ({ id, way: 'in' as const, number: `I-${id}`, who: 'Mill', row: 'm2', lines: [{ id: 'l', words: 'x', count: 1, price: 600 }], tax: '0', currency: 'EUR', sent: `2027-02-0${n + 1}`, due: `2027-02-1${n + 1}`, state: 'sent' as const, ...base })) })
  const one = { id: 'o', number: 'S1', row: 'm2', seller: 'mill', who: 'Mill', cents: 1_000, currency: 'EUR', was: sidesOf(box, 'm2', 'mill', 'EUR', TODAY), why: 'even', state: 'asks' as const, steps: [{ to: 'asks' as const, by: 'me', at: NOW }], by: 'me', at: NOW }, before = papersOf(box, one, 'me')
  expect(before.theirs.map((each) => [each.number, each.cents])).toEqual([['I-one', 600], ['I-two', 400]]); expect(before.ours.map((each) => [each.number, each.cents])).toEqual([['A', 700], ['B', 300]])
  const { pays, bill } = writes(box, one, 'me'); for (const pay of pays) box.put('payment', pay); box.put('bill', bill); expect(papersOf(box, { ...one, state: 'done', did: { pays: pays.map((pay) => pay.id), bill: bill.id } }, 'me')).toEqual(before)
})
it('a line nobody wrote a price at takes nothing off, and nothing becomes a sum that is none', () => { const box = open({ buy: [buy('a', 9, [line('1', 'chair', 2, 1_000), { id: '2', stock: 'lamp', words: 'lamp', count: 3 } as BuyLine])], slip: [slip('s', 2, [['lamp', 1], ['chair', 1]])] }); expect(backSum(backsBy(box).get('a'))).toBe(1_000) })
it('asking for the money of a purchase asks for no more than is left once some went back', async () => { const { askFor } = await import('../workspace/src/buying/acts.ts'), box = open({ buy: [buy('a', 9, [line('1', 'chair', 2, 1_000)])], slip: [slip('s', 2, [['chair', 1]])] }); expect(askFor(box, [{ id: 'a', amount: 2_000 }])).toEqual([]); expect(askFor(box, [{ id: 'a', amount: 1_000 }])).toHaveLength(1) })
