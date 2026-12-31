import { beforeEach, describe, expect, it } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import type { Commission, House, Person } from '../workspace/src/base/model.ts'
import { asksFrom } from './workspace-bespoke-kit.ts'
import { columnsOf, daysOf, finished, isLate, seen, tableFile } from '../workspace/src/bespoke/board.ts'
import { agree, answered, clockOf, leads, mark, markDone, marksIn, moneyOf, nextOf, open, secondIn, show, step, toChange, wrongCommission } from '../workspace/src/bespoke/piece.ts'
import { dayFor, partOfCents, priceOf, workDay, wrongMade } from '../workspace/src/bespoke/price.ts'
import { keeperOf, waitsFor } from '../workspace/src/bespoke/waits.ts'
import { bring, pay } from '../workspace/src/order-rules/acts.ts'
import { weigh } from '../workspace/src/hands/may.ts'
import { judge } from '../workspace/src/server/sight.ts'

const { box: boxOf, made } = asksFrom
let box: Box
const piece = (id: string) => box.one('commission', id)!, as = (who: string) => { box.me = who }
function begun(cents = 20_000, first = 50): string { const one = open(box, { who: 'Ruth', title: 'Birthday cake', words: 'Three layers, lemon' }) as Commission; expect(agree(box, one.id, { cents, first, day: '2030-01-10', maker: 'mo' })).toBeUndefined(); return one.id }
beforeEach(() => { box = boxOf(); as('lea') })

describe('from the wish to the hand-over', () => {
  it('goes the whole way: price, part ahead, version, a yes, the rest', () => {
    const id = begun(), order = piece(id).order!
    expect(moneyOf(box, piece(id))).toMatchObject({ is: 'known', worth: 20_000, paid: 0, owes: 20_000, first: 10_000 }); expect(nextOf(box, piece(id))).toBe('pay')
    as('mo'); expect(step(box, id, 'making')).toBe('first')
    pay(box, { order, way: 'card', amount: 9_999 }); expect(step(box, id, 'making')).toBe('first')
    pay(box, { order, way: 'card', amount: 1 }); expect(step(box, id, 'making')).toBeUndefined()
    expect(step(box, id, 'check')).toBe('version'); expect(show(box, id, { file: 'f1' })).toBeUndefined(); expect(piece(id).state).toBe('check')
    expect(step(box, id, 'ready')).toBe('yes'); expect(answered(box, id, false)).toBe('why'); expect(answered(box, id, false, 'Blue, not green')).toBeUndefined()
    expect(piece(id)).toMatchObject({ state: 'making', tries: [{ said: { yes: false, by: 'mo', why: 'Blue, not green' } }] })
    show(box, id, { file: 'f2' }); expect(answered(box, id, true)).toBeUndefined(); expect(piece(id).state).toBe('ready'); expect(box.one('order', order)!.state).toBe('ready')
    expect(step(box, id, 'over')).toBe('rest'); pay(box, { order, way: 'cash', amount: 10_000 }); expect(nextOf(box, piece(id))).toBe('over'); expect(step(box, id, 'over')).toBeUndefined()
    expect(box.one('order', order)!.state).toBe('over'); expect(piece(id).steps.map((one) => one.to)).toEqual(['asked', 'agreed', 'making', 'check', 'making', 'check', 'ready', 'over'])
  })
  it('keeps no sum of its own: the order is asked, also after its price changed', () => {
    const id = begun(), order = box.one('order', piece(id).order!)!; expect(JSON.stringify(piece(id))).not.toMatch(/20000|10000/)
    box.patch('order', order.id, { lines: [{ ...order.lines[0]!, price: 26_000 }] }); expect(moneyOf(box, piece(id))).toMatchObject({ worth: 26_000 })
  })
  it('takes no more than it costs, whoever says so', () => { const id = begun(), order = piece(id).order!; expect(pay(box, { order, way: 'transfer', amount: 20_001 })).toBe('over'); expect(typeof pay(box, { order, way: 'transfer', amount: 20_000 })).toBe('object'); expect(pay(box, { order, way: 'transfer', amount: 1 })).toBe('over') })
  it('goes past the money only by somebody who leads, with a reason that stands there', () => {
    const id = begun(); as('mo'); expect(step(box, id, 'making', { past: true, why: 'Old friend' })).toBe('lead')
    as('bot'); expect(step(box, id, 'making', { past: true, why: 'Quick' })).toBe('lead')
    as('lea'); expect(step(box, id, 'making', { past: true })).toBe('why'); expect(step(box, id, 'making', { past: true, why: 'Pays on Friday' })).toBeUndefined(); expect(piece(id).steps.at(-1)).toMatchObject({ past: 'first', why: 'Pays on Friday', by: 'lea' })
    expect([leads(box, box.one('person', 'own')), leads(box, box.one('person', 'lea')), leads(box, box.one('person', 'mo')), leads(box, box.one('person', 'bot'))]).toEqual([true, true, false, false])
  })
  it('never takes money it cannot see for money that is here', () => { const id = begun(); box.patch('commission', id, { order: 'elsewhere' }); expect(moneyOf(box, piece(id)).is).toBe('unknown'); expect(step(box, id, 'making')).toBe('unknown') })
  it('is free only when somebody said so', () => { const one = open(box, { who: 'Ruth', title: 'Hem', words: 'Take in 2 cm' }) as Commission; expect(step(box, one.id, 'agreed')).toBe('price'); agree(box, one.id, { cents: 0, first: 50 }); expect(piece(one.id)).toMatchObject({ free: true }); expect(piece(one.id).order).toBeUndefined(); expect(step(box, one.id, 'making')).toBeUndefined() })
  it('is called off with a reason, and its order with it', () => { const id = begun(); expect(step(box, id, 'off')).toBe('why'); expect(step(box, id, 'off', { why: 'The party is off' })).toBeUndefined(); expect(box.one('order', piece(id).order!)!.state).toBe('cancelled'); expect(step(box, id, 'making')).toBe('road') })
  it('stands still when its order was cancelled elsewhere', () => { const id = begun(); bring(box, piece(id).order!, 'cancelled', 'x'); expect(step(box, id, 'making')).toBe('order') })
})

describe('marks', () => {
  it('reads the moment out of what they wrote', () => {
    expect([secondIn('0:12, spell it with K'), secondIn('at 1:02:03 it stops'), secondIn('at 14 o’clock'), secondIn('1:75')]).toEqual([12, 3723, undefined, undefined]); expect([clockOf(12), clockOf(3723)]).toEqual(['0:12', '1:02:03'])
    const film = { id: 't', file: 'f', film: true as const, by: 'mo', at: 1 }; expect(marksIn('Lovely!\n0:12, spell it with K\n0:40 - louder', film, '', 5)).toMatchObject([{ sec: 12, words: 'spell it with K', by: '' }, { sec: 40, words: 'louder' }]); expect(marksIn('0:12 K', { ...film, film: undefined }, '', 5)).toEqual([])
  })
  it('sets one on a picture and ticks it off once', () => { const id = begun(100, 0); step(box, id, 'making'); show(box, id, { file: 'f' }); const on = piece(id).tries[0]!.id; expect(mark(box, id, { try: on, x: 0.2, y: 0.4 }, ' ')).toBe('words'); expect(mark(box, id, { try: 'no' }, 'x')).toBe('gone'); mark(box, id, { try: on, x: 0.2, y: 0.4 }, 'Higher'); expect(toChange(piece(id))).toHaveLength(1); markDone(box, id, piece(id).marks[0]!.id); expect(toChange(piece(id))).toHaveLength(0) })
})

describe('price and day', () => {
  it('is dearer by size and by speed, to the cent', () => {
    expect(priceOf(made, { sort: 'cake' })).toEqual({ cents: 4_999, days: 3 }); expect(priceOf(made, { sort: 'cake', size: 'big' })).toEqual({ cents: 7_499, days: 3 })
    expect(priceOf(made, { sort: 'cake', size: 'big', fast: true })).toEqual({ cents: 9_374, days: 2 }); expect(priceOf(made, { sort: 'none' })).toBeUndefined()
    expect([partOfCents(9_999, 50), partOfCents(1, 1), partOfCents(0, 50)]).toEqual([5_000, 1, 0])
  })
  it('counts working days and closed days', () => { const house = box.one('house', 'house'); expect(workDay(house, '2030-01-04', 0)).toBe('2030-01-04'); expect(workDay(house, '2030-01-05', 0)).toBe('2030-01-07'); expect(workDay(house, '2030-01-04', 1)).toBe('2030-01-07') })
  it('gives the first day a maker has room, and passes one who is off', () => {
    expect(dayFor(box, { days: 3, from: '2030-01-07' })).toEqual({ day: '2030-01-10', maker: 'lea' }); begun(100, 0) // Mo makes one a day, and that is the 10th.
    expect(dayFor(box, { days: 3, from: '2030-01-07', maker: 'mo' })).toEqual({ day: '2030-01-11', maker: 'mo' })
    box.put('leave', { id: 'l', who: 'mo', from: '2030-01-11', until: '2030-01-14', kind: 'holiday', state: 'yes', at: 1 }); expect(dayFor(box, { days: 3, from: '2030-01-07', maker: 'mo' }).day).toBe('2030-01-15')
  })
  it('says what does not hold in a price list', () => { expect(wrongMade(made)).toBeUndefined(); expect(wrongMade({ ...made, first: 101 })).toBe('percent'); expect(wrongMade({ ...made, sorts: [{ ...made.sorts[0]!, cents: 1.5 }] })).toBe('price'); expect(wrongMade({ ...made, sorts: [{ ...made.sorts[0]!, name: ' ' }] })).toBe('name') })
})

describe('the board', () => {
  const one = (id: string, more: Partial<Commission>): Commission => ({ id, number: id, who: 'Ruth', title: id, words: '', state: 'agreed', steps: [{ id: 's', to: 'asked', by: 'lea', at: 1 }], tries: [], marks: [], key: id, by: 'lea', at: 1, ...more })
  const all = [one('late', { day: '2030-01-01', maker: 'mo' }), one('soon', { day: '2030-01-09', maker: 'mo' }), one('open', { maker: 'lea' }), one('done', { state: 'over', maker: 'mo' }), one('wish', { state: 'asked', wants: '2030-01-05', exact: 'Zoë' })]
  it('has the late ones first, and the finished ones not at all', () => { const columns = columnsOf(all, {}); expect(columns.map((each) => each.state)).toEqual(['asked', 'agreed', 'making', 'check', 'ready']); expect(columns[1]!.all.map((each) => each.id)).toEqual(['late', 'soon', 'open']); expect(columns.flatMap((each) => each.all).some((each) => each.id === 'done')).toBe(false); expect(finished(all, {}).map((each) => each.id)).toEqual(['done']); expect(isLate(all[0]!, '2030-01-07')).toBe(true) })
  it('shows one maker, nobody’s, and what is looked for', () => { expect(seen(all, { maker: 'mo' }).map((each) => each.id)).toEqual(['late', 'soon', 'done']); expect(seen(all, { maker: '-' }).map((each) => each.id)).toEqual(['wish']); expect(seen(all, { words: 'zoe' }).map((each) => each.id)).toEqual(['wish']) })
  it('gives a maker their days, what is late under today', () => { expect(daysOf(all, 'mo', '2030-01-07').map(({ day, all: some }) => [day, some.map((each) => each.id)])).toEqual([['2030-01-07', ['late']], ['2030-01-09', ['soon']]]) })
  it('writes a file that no spreadsheet runs', () => { expect(tableFile([['=1+1', 'a,"b"', 3]])).toBe('\ufeff\'=1+1,"a,""b""",3\r\n') })
  it('says what waits, and for whom', () => {
    const day = 86_400_000, now = 10 * day, today = '2030-01-08'
    expect(waitsFor(one('a', { state: 'asked', at: now - day }), now, today)).toBe('wish'); expect(waitsFor(one('a', { state: 'asked', at: now - day + 1 }), now, today)).toBeUndefined()
    expect(waitsFor(one('b', { day: '2030-01-09' }), now, today)).toBe('begin'); expect(waitsFor(one('b', { day: '2030-01-10' }), now, today)).toBeUndefined(); expect(waitsFor(one('b', { day: '2030-01-09', state: 'making' }), now, today)).toBeUndefined()
    const tried = { id: 't', file: 'f', by: 'mo', at: now - 3 * day }; expect(waitsFor(one('c', { state: 'check', tries: [tried] }), now, today)).toBe('look'); expect(waitsFor(one('c', { state: 'check', tries: [{ ...tried, seen: now - day }] }), now, today)).toBeUndefined()
    expect(keeperOf(box, one('b', { maker: 'mo' }), 'begin')).toEqual(['mo']); expect(keeperOf(box, one('w', { by: '', web: true }), 'wish')).toEqual(['own'])
  })
})

describe('the wall on the server', () => {
  const who = (id: string): Person => box.one('person', id)!
  it('lets nobody write in the name of another, skip a step or change what was said', () => {
    const id = begun(), was = piece(id), at = 5; as('mo')
    const go = (now: Commission | null, me = 'mo') => wrongCommission(box, was, now, who(me))
    expect(go({ ...was, state: 'making', steps: [...was.steps, { id: 'x', to: 'making', by: 'mo', at }] })).toBe('step'); expect(go({ ...was, state: 'making' })).toBe('step')
    expect(go({ ...was, state: 'making', steps: [...was.steps, { id: 'x', to: 'making', by: 'lea', at, past: 'first', why: 'so' }] })).toBe('name'); expect(go({ ...was, state: 'making', steps: [...was.steps, { id: 'x', to: 'making', by: 'lea', at, past: 'first', why: 'so' }] }, 'lea')).toBeUndefined()
    expect(go({ ...was, words: 'Something else' })).toBe('fixed'); expect(go({ ...was, order: 'other' })).toBe('fixed'); expect(go({ ...was, steps: was.steps.slice(1) })).toBe('fixed'); expect(go({ ...was, key: 'k' })).toBe('fixed'); expect(go(null)).toBe('fixed'); expect(go({ ...was, maker: 'lea' })).toBeUndefined()
  })
  it('keeps versions and answers as they were', () => {
    const id = begun(100, 0); step(box, id, 'making'); show(box, id, { file: 'a' }); const was = piece(id), first = was.tries[0]!, go = (now: Commission) => wrongCommission(box, was, now, who('lea'))
    expect(go({ ...was, tries: [{ ...first, file: 'b' }] })).toBe('fixed'); expect(go({ ...was, tries: [] })).toBe('fixed'); expect(go({ ...was, tries: [{ ...first, seen: 4 }] })).toBe('fixed'); expect(go({ ...was, tries: [{ ...first, said: { yes: true, by: '', at: 1 } }] })).toBe('name')
    expect(go({ ...was, marks: [{ id: 'm', try: first.id, words: 'x', by: 'mo', at: 1 }] })).toBe('name'); expect(go({ ...was, marks: [{ id: 'm', try: 'none', words: 'x', by: 'lea', at: 1 }] })).toBe('name')
    answered(box, id, true); expect(wrongCommission(box, piece(id), { ...piece(id), tries: [{ ...piece(id).tries[0]!, said: { yes: false, by: 'lea', at: 9 } }] }, who('lea'))).toBe('fixed')
  })
  it('is asked by the server too, and an agent waits with a price', () => {
    const id = begun(), was = piece(id); expect(judge(box, 'mo', { of: 'commission', was, now: { ...was, state: 'making', steps: [...was.steps, { id: 'x', to: 'making', by: 'mo', at: 1 }] } })).toBe('stepped'); expect(judge(box, 'mo', { of: 'commission', was, now: { ...was, maker: 'lea' } })).toBe(true)
    const change = (a: Partial<Commission>, z: Partial<Commission>) => [{ of: 'commission' as const, item: id, was: { ...was, ...a }, now: { ...was, ...z } }], bot = { ...who('bot'), may: { rows: 'alone' as const, money: 'alone' as const, setup: 'alone' as const } }
    expect(weigh(bot, change({ order: undefined }, {}) as never).leash).toBe('asks'); expect(weigh(bot, change({}, { maker: 'lea' }) as never).leash).toBe('alone')
    const house = box.one('house', 'house')! as House; expect(weigh(bot, [{ of: 'house', item: 'house', was: house, now: { ...house, made: { ...made, first: 10 } } }] as never).leash).toBe('asks')
  })
})
