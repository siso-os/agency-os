// origin: siso build. Talent: whose hold is first, what a sure booking frees, a split that never changes a month that was sent, statements that add up to the
// cent and turn round, finding by wishes, and that a talent's own login is given nothing of anybody else.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Booking, Held, Kind, Kinds, Person, Row, Table, Talent, TStatement } from '../workspace/src/base/model.ts'
import { weigh } from '../workspace/src/hands/may.ts'
import { answer } from '../workspace/src/outside/answer.ts'
import type { Ctx } from '../workspace/src/outside/draw.ts'
import { asSeen, judge, mayWrite, sees, type Here } from '../workspace/src/server/sight.ts'
import { apart, bothSides, due, fits, giveLogin, hold, holdLiked, makeSure, notFree, send, shortlist, sign, splitAs, stepOn } from '../workspace/src/talent/acts.ts'
import { talentAsks } from '../workspace/src/talent/asks.ts'
import { clashOf, goodSpan, isDate, lanes, matterOf, moveTo, rankOf, standOf, warns } from '../workspace/src/talent/dates.ts'
import { find, readWish, readWishes } from '../workspace/src/talent/find.ts'
import { earnedIn, isOf, linesFor, mayStep, monthEnd, owedOf, partsOf, readBps, splitOn, sumsOf } from '../workspace/src/talent/shares.ts'

const NOW = Date.parse('2026-06-15T09:00:00Z'), HOUR = 3_600_000
beforeEach(() => { vi.useFakeTimers({ now: NOW }) }); afterEach(() => { vi.useRealTimers() })
const base = { by: 'iris', at: 1 }
const who = (id: string, part: Partial<Person> = {}): Person => ({ id, name: `${id} Name`, role: '', team: '', email: `${id}@x.test`, access: 'member', ...part })
const talent = (id: string, part: Partial<Talent> = {}): Talent => ({ ...base, id, stage: id.toUpperCase(), craft: ['Actor'], languages: ['English'], skills: [], zone: 'UTC', keeper: 'oscar', papers: [], splits: [{ id: `s-${id}`, from: '2026-01-01', bps: 7000, ...base }], state: 'working', ...part })
const booking = (id: string, part: Partial<Booking> = {}): Booking => ({ ...base, id, talent: 'lux', client: 'Brand', title: id, from: '2026-06-20', until: '2026-06-21', state: 'hold', fee: 0, costs: 0, currency: 'GBP', ...part })
async function open(held: Held = {}, me = 'iris'): Promise<Box> {
  const start = bare({ lang: 'en' } as never) as Held, house = { ...start.house![0]!, me, zone: 'UTC', currency: 'GBP', lang: 'en' as const }
  const people = [who('iris', { access: 'owner' }), who('oscar'), who('lena'), who('bot', { agent: true, boss: 'iris' }), who('lu', { access: 'guest', talent: 'lux' }), who('ren', { access: 'guest', talent: 'rio' }), who('out', { access: 'guest' })]
  return Box.open(memorySource(), () => ({ ...held, house: [house], person: people, talent: held.talent ?? [talent('lux', { real: 'Real Lux', notes: [{ id: 'n', words: 'late twice', ...base }] }), talent('rio')] }))
}
const all = (box: Box) => box.all('booking')

describe('holds', () => {
  it('the first is who came first; one that ran out moves the others up', () => {
    const a = booking('a', { at: 1, lapses: NOW + HOUR }), b = booking('b', { at: 2, from: '2026-06-21', until: '2026-06-22' }), c = booking('c', { at: 3, from: '2026-06-22', until: '2026-06-22' }), some = [c, b, a]
    expect([a, b, c].map((one) => rankOf(one, some, NOW))).toEqual([1, 2, 2])
    expect([a, b, c].map((one) => standOf(one, some, NOW, '2026-06-15'))).toEqual(['first', 'later', 'later'])
    expect([a, b, c].map((one) => standOf(one, some, NOW + 2 * HOUR, '2026-06-15'))).toEqual(['lapsed', 'first', 'later'])
    expect([warns(a, NOW), warns(b, NOW), warns(a, NOW + 2 * HOUR)]).toEqual([true, false, false])
  })
  it('says what is in the way: days said no to, what is sure, and who was before', () => {
    const lux = talent('lux', { off: ['2026-06-23'] }), some = [booking('s', { state: 'sure', from: '2026-06-24', until: '2026-06-24' }), booking('h', { at: 5 }), booking('x', { talent: 'rio' })]
    const clash = clashOf(lux, { from: '2026-06-21', until: '2026-06-24' }, some, NOW)
    expect([clash.off, clash.sure.map((one) => one.id), clash.held.map((one) => one.id)]).toEqual([['2026-06-23'], ['s'], ['h']])
    expect(clashOf(lux, { from: '2026-06-20', until: '2026-06-20', id: 'e', at: 2 }, some, NOW).held).toEqual([])
  })
  it('one that is sure frees the others and tells them, in one step that undo takes back', async () => {
    const box = await open({ booking: [booking('a', { at: 1 }), booking('b', { at: 2, by: 'oscar' }), booking('far', { at: 3, from: '2026-07-20', until: '2026-07-20' })] })
    expect(makeSure(box, box.one('booking', 'a')!).map((one) => one.id)).toEqual(['b'])
    expect([box.one('booking', 'a')!.state, box.one('booking', 'b')!.state, box.one('booking', 'b')!.why, box.one('booking', 'far')!.state]).toEqual(['sure', 'off', 'freed', 'hold'])
    expect(box.all('notice').map((one) => one.to).sort()).toEqual(['lu', 'oscar'])
    box.undo(); expect([box.one('booking', 'a')!.state, box.one('booking', 'b')!.state]).toEqual(['hold', 'hold'])
  })
  it('moves by whole days, over the end of a month and a summer clock', () => {
    expect(moveTo({ from: '2026-03-28', until: '2026-03-30' }, '2026-10-24')).toEqual({ from: '2026-10-24', until: '2026-10-26' })
    expect([isDate('2026-02-29'), isDate('2028-02-29'), goodSpan({ from: '2026-06-02', until: '2026-06-01' })]).toEqual([false, true, false])
    const some = [{ id: 'a', from: '2026-06-01', until: '2026-06-03' }, { id: 'b', from: '2026-06-03', until: '2026-06-04' }, { id: 'c', from: '2026-06-04', until: '2026-06-05' }]
    expect([...lanes(some)]).toEqual([['a', 0], ['b', 1], ['c', 0]])
  })
  it('says the one thing that matters', () => {
    const lux = talent('lux'), sure = (from: string) => booking('s', { state: 'sure', from, until: from }), is = (one: Talent, some: Booking[]) => matterOf(one, some, NOW, '2026-06-15')
    expect(is({ ...lux, papers: [{ id: 'p', title: 'Visa', until: '2026-06-20', at: 1 }] }, [])).toEqual({ is: 'paper', title: 'Visa', until: '2026-06-20', over: false })
    expect([is(lux, []).is, is(lux, [sure('2026-06-15')]).is, is(lux, [sure('2026-06-18')]).is, is(lux, [sure('2026-06-01')]).is]).toEqual(['idle', 'on', 'next', 'free'])
    expect(is(lux, [sure('2026-05-01')])).toEqual({ is: 'idle', days: 45 })
  })
})

describe('money', () => {
  it('the parts make the whole again, whatever the split and the fee', () => {
    for (const fee of [0, 1, 99, 100, 33_333, 999_999_999]) for (const costs of [0, 1, 50, 200]) for (const bps of [0, 1, 3333, 6667, 7000, 9999, 10_000]) { const { theirs, ours } = partsOf({ fee, costs }, bps); expect(theirs + ours).toBe(fee - costs); expect(theirs).toBeGreaterThanOrEqual(0); expect(Number.isInteger(theirs)).toBe(true) }
    expect(partsOf({ fee: 100_00, costs: 10_00, extra: 20_00 }, 7000)).toEqual({ client: 120_00, fee: 100_00, costs: 10_00, left: 90_00, theirs: 63_00, ours: 27_00, extra: 20_00 })
    expect(owedOf(booking('a', { fee: 100_00, costs: 0, pays: 'talent' }), 7000)).toBe(-30_00)
  })
  it('reads a split as people write it, and takes the one of that day', () => {
    expect([readBps('70'), readBps('72,5%'), readBps('101'), readBps('x')]).toEqual([7000, 7250, undefined, undefined])
    const splits = [{ id: 'b', from: '2026-06-01', bps: 8000, ...base }, { id: 'a', from: '2026-01-01', bps: 7000, ...base }]
    expect([splitOn(splits, '2025-12-31')?.bps, splitOn(splits, '2026-05-31')?.bps, splitOn(splits, '2026-06-01')?.bps]).toEqual([undefined, 7000, 8000])
    expect([monthEnd('2026-02'), monthEnd('2028-02'), monthEnd('2026-12')]).toEqual(['2026-02-28', '2028-02-29', '2026-12-31'])
  })
  const done = (id: string, part: Partial<Booking> = {}) => booking(id, { state: 'sure', from: '2026-05-10', until: '2026-05-11', fee: 1000_01, costs: 100_00, ...part })
  it('writes both sides in one press, once, and keeps the split of that day', async () => {
    const box = await open({ booking: [done('a', { extra: 50_00 })] }), made = bothSides(box, box.one('booking', 'a')!)!
    expect([made.toClient!.way, made.toClient!.state, made.toClient!.lines.map((one) => one.price)]).toEqual(['in', 'draft', [1000_01, 50_00]])
    expect([made.toTalent.way, made.toTalent.who, made.toTalent.lines[0]!.price]).toEqual(['out', 'LUX', 630_01])
    expect(bothSides(box, box.one('booking', 'a')!)).toBeNull(); expect(box.all('bill')).toHaveLength(2)
    splitAs(box, box.one('talent', 'lux')!, 9000, '2026-05-01'); expect(box.one('booking', 'a')!.bps).toBe(7000)
  })
  it('a statement adds up, stays as it was sent, and the next one puts right what changed', async () => {
    const box = await open({ booking: [done('a'), done('b', { fee: 333_33, costs: 0 }), done('c', { currency: 'EUR' })] }); for (const one of all(box)) bothSides(box, one)
    expect(due(box, '2026-05').map((one) => [one.talent.id, one.currency])).toEqual([['lux', 'EUR'], ['lux', 'GBP']]); expect(due(box, '2026-06')).toEqual([])
    const sent = send(box, box.one('talent', 'lux')!, '2026-05', 'GBP')!, sums = sumsOf(sent.lines)
    expect(sums).toEqual({ fee: 1333_34, costs: 100_00, theirs: 863_34, ours: 370_00, owed: 863_34, paid: 0, net: 863_34 }); expect(sums.fee - sums.costs).toBe(sums.theirs + sums.ours)
    expect(splitAs(box, box.one('talent', 'lux')!, 8000, '2026-05-20')).toBe('2026-06-01'); expect(splitAs(box, box.one('talent', 'lux')!, 8000, '2026-06-01')).toBeNull()
    expect(send(box, box.one('talent', 'lux')!, '2026-05', 'GBP')).toEqual(sent)
    apart(box, box.one('booking', 'b')!); box.patch('booking', 'b', { fee: 300_00, bps: undefined, toClient: undefined, toTalent: undefined }); bothSides(box, box.one('booking', 'b')!)
    vi.setSystemTime(Date.parse('2026-07-02T09:00:00Z'))
    const next = linesFor(box.one('talent', 'lux')!, '2026-06', 'GBP', all(box), box.all('tstatement'), (id) => box.one('bill', id), '2026-07-02')
    expect(next).toEqual([expect.objectContaining({ booking: 'b', mends: true, owed: 210_00 - 233_33, fee: 0 })]); expect(sumsOf(next).net).toBe(-23_33); expect(box.one('tstatement', sent.id)!.lines).toEqual(sent.lines)
  })
  it('turns round when the client paid the talent, who says "I paid" and is not believed before the house looks', async () => {
    const box = await open({ booking: [done('a', { pays: 'talent', costs: 0, fee: 1000_00 })] }); const made = bothSides(box, all(box)[0]!)!
    expect([made.toClient, made.toTalent.way, made.toTalent.lines[0]!.price]).toEqual([undefined, 'in', 300_00])
    const one = send(box, box.one('talent', 'lux')!, '2026-05', 'GBP')!; expect(sumsOf(one.lines).net).toBe(-300_00)
    expect([mayStep(one, 'claimed', 'them'), mayStep(one, 'settled', 'them'), mayStep(one, 'settled', 'house')]).toEqual([true, false, true])
    // Settling carries the seen sum: if the live sum changed meanwhile, it is refused and shows the new sum (client and server).
    expect(stepOn(box, one, 'settled', undefined, -200_00)).toEqual({ changed: -300_00 })
    expect(isOf(box.one('tstatement', one.id)!)).toBe('sent')
    const staleSettle = { ...one, steps: [...one.steps, { to: 'settled' as const, by: 'iris', at: NOW, seen: -200_00 }] }
    expect(mayWrite(box, 'iris', { of: 'tstatement', was: one, now: staleSettle })).toContain('£300.00')
    // An agent cannot settle a talent statement.
    box.me = 'bot'; expect(stepOn(box, one, 'settled', undefined, -300_00)).toBe('agent'); box.me = 'iris'
    expect(stepOn(box, one, 'settled', undefined, -300_00)).toBeUndefined()
    expect([isOf(box.one('tstatement', one.id)!), box.one('bill', made.toTalent.id)!.state]).toEqual(['settled', 'paid'])
    expect(earnedIn(box.one('talent', 'lux')!, all(box), '2026-05-01', '2026-05-31')).toEqual([{ currency: 'GBP', fee: 1000_00, costs: 0, theirs: 700_00, ours: 300_00, many: 1 }])
  })
})

describe('wishes', () => {
  it('reads several at once, in both languages', () => {
    expect(readWishes('speaks Spanish, free on Friday and has a horse licence', '2026-06-15').map((one) => (one.is === 'free' ? one.span : one.parts))).toEqual([['spanish'], { from: '2026-06-19', until: '2026-06-19' }, ['horse', 'licence']])
    expect(readWishes('nói tiếng Anh, rảnh thứ sáu', '2026-06-15').map((one) => (one.is === 'free' ? one.span : one.parts))).toEqual([['anh'], { from: '2026-06-19', until: '2026-06-19' }])
    expect(readWish('free next week', '2026-06-17')).toMatchObject({ span: { from: '2026-06-22', until: '2026-06-28' } }); expect(readWish('  ', '2026-06-15')).toBeNull()
  })
  it('keeps the near misses and says what they lack', () => {
    const lux = talent('lux', { languages: ['Spanish'], skills: ['Horse licence'] }), rio = talent('rio', { languages: ['Spanish'], skills: ['Horse licence'] }), found = find([lux, rio], readWishes('spanish, horse, free on Friday', '2026-06-15'), [booking('s', { state: 'sure', from: '2026-06-19', until: '2026-06-19', talent: 'rio' })], NOW)
    expect([found.all.map((one) => one.talent.id), found.near.map((one) => [one.talent.id, one.lacks[0]!.is])]).toEqual([['lux'], [['rio', 'free']]])
  })
})

describe('walls', () => {
  const task: Table = { id: 'work', name: 'Work', icon: 'ListTodo', order: 1, views: [], fields: [{ id: 'n', name: 'Task', type: 'text' }, { id: 'w', name: 'Who', type: 'person' }, { id: 's', name: 'State', type: 'choice', options: [{ id: 'todo', label: 'To do', tone: 'neutral' }, { id: 'ok', label: 'Done', tone: 'ok' }] }, { id: 'c', name: 'Inside', type: 'long' }], by: 'iris', at: 1 } as unknown as Table
  const row = (id: string, w: string[]): Row => ({ id, table: 'work', order: 1, values: { n: id, w, s: 'todo', c: 'SECRET' }, by: 'iris', at: 1, made: 1 })
  const held = (): Held => ({ table: [task], row: [row('mine', ['lu']), row('other', ['oscar'])], booking: [booking('a', { fee: 100_00, extra: 20_00, note: 'SECRET', state: 'sure' }), booking('b', { talent: 'rio' })], tstatement: [{ ...base, id: 'lux.2026-05.GBP', talent: 'lux', month: '2026-05', currency: 'GBP', lines: [], steps: [{ to: 'sent', by: 'iris', at: 1 }] }, { ...base, id: 'lux.2026-04.GBP', talent: 'lux', month: '2026-04', currency: 'GBP', lines: [], steps: [] }] as TStatement[] })
  const whole = (box: Box): Here => ({ one: ((of: Kind, id: string) => box.one(of, id)) as Here['one'], all: ((of: Kind) => box.all(of)) as Here['all'] })
  const seen = (box: Box, me: string, of: Kind) => (box.all(of) as Kinds[Kind][]).filter((one) => sees(whole(box), me, of, one)).map((one) => one.id)
  it('a talent sees their own and nothing of anybody else, of the margin or of the notes', async () => {
    const box = await open(held()), here = whole(box)
    expect([seen(box, 'lu', 'talent'), seen(box, 'lu', 'booking'), seen(box, 'lu', 'person'), seen(box, 'lu', 'tstatement'), seen(box, 'lu', 'row'), seen(box, 'lu', 'shortlist')]).toEqual([['lux'], ['a'], ['oscar', 'lu'], ['lux.2026-05.GBP'], ['mine'], []])
    for (const of of ['deed', 'room', 'message', 'doc', 'board', 'panel', 'day', 'thread', 'bill', 'role', 'gate'] as Kind[]) expect(seen(box, 'lu', of), of).toEqual([])
    const all = JSON.stringify([asSeen(here, 'lu', 'talent', box.one('talent', 'lux')!), asSeen(here, 'lu', 'booking', box.one('booking', 'a')!), asSeen(here, 'lu', 'row', box.one('row', 'mine')!), asSeen(here, 'lu', 'table', task), asSeen(here, 'lu', 'house', box.one('house', 'house')!)])
    for (const word of ['SECRET', 'late twice', '"extra"', 'Inside', 'toClient']) expect(all).not.toContain(word); expect(all).toContain('Real Lux')
    expect([seen(box, 'out', 'talent'), seen(box, 'out', 'booking')]).toEqual([[], []])
  })
  it('staff see names and days; money and the own name only a few', async () => {
    const box = await open(held()), here = whole(box), as = (me: string) => [asSeen(here, me, 'talent', box.one('talent', 'lux')!), asSeen(here, me, 'booking', box.one('booking', 'a')!)] as const
    expect([as('lena')[0].real, as('lena')[0].splits, as('lena')[1].fee, as('lena')[1].extra]).toEqual([undefined, [], 0, undefined]); expect([as('oscar')[0].real, as('oscar')[1].fee]).toEqual(['Real Lux', 100_00]); expect(as('bot')[0].real).toBeUndefined()
    expect([seen(box, 'lena', 'tstatement'), seen(box, 'oscar', 'tstatement').length]).toEqual([[], 2])
  })
  const says = (box: Box, me: string, of: Kind, id: string, part: object | null) => { const was = box.one(of, id) as Kinds[Kind], now = part && ({ ...was, ...part } as Kinds[Kind]); return judge(whole(box), me, { of, was, now }) }
  it('a talent signs, says when they are not free and ticks; nothing more', async () => {
    const paper = { id: 'p', title: 'Terms', words: 'x', signs: true as const, at: 1 }, box = await open({ ...held(), talent: [talent('lux', { papers: [paper] }), talent('rio')] })
    expect(says(box, 'lu', 'talent', 'lux', { off: ['2026-06-20'] })).toBe(true); expect(says(box, 'lu', 'talent', 'lux', { papers: [{ ...paper, signed: { name: 'Lu Lux', by: 'lu', at: 2 } }] })).toBe(true)
    expect(says(box, 'lu', 'talent', 'lux', { papers: [{ ...paper, words: 'y', signed: { name: 'Lu Lux', by: 'lu', at: 2 } }] })).toBe('theirs')
    expect([says(box, 'lu', 'talent', 'lux', { splits: [] }), says(box, 'lu', 'booking', 'a', { fee: 1 }), says(box, 'lu', 'booking', 'b', { fee: 1 }), says(box, 'lu', 'talent', 'rio', { off: [] }), says(box, 'lu', 'house', 'house', { name: 'x' }), says(box, 'lu', 'person', 'lu', { access: 'owner' }), says(box, 'lu', 'person', 'lu', { talent: 'rio' })]).toEqual(['theirs', 'guest', 'gone', 'gone', 'guest', 'theirs', 'theirs'])
    expect([says(box, 'lu', 'row', 'mine', { values: { n: 'mine', w: ['lu'], s: 'ok', c: 'SECRET' } }), says(box, 'lu', 'row', 'mine', { values: { n: 'new', w: ['lu'], s: 'ok', c: 'SECRET' } })]).toEqual([true, 'guest'])
    expect(says(box, 'lu', 'tstatement', 'lux.2026-05.GBP', { steps: [{ to: 'sent', by: 'iris', at: 1 }, { to: 'asked', by: 'lu', at: 2, words: 'Why?' }] })).toBe(true)
    expect(says(box, 'lu', 'tstatement', 'lux.2026-05.GBP', { steps: [{ to: 'sent', by: 'iris', at: 1 }, { to: 'settled', by: 'lu', at: 2 }] })).toBe('fixed')
  })
  it('what was signed, sent and split stands; a first hold is not run over; an agent asks', async () => {
    const signed = { id: 'p', title: 'Terms', signs: true as const, signed: { name: 'L', by: 'lu', at: 1 }, at: 1 }, box = await open({ ...held(), talent: [talent('lux', { papers: [signed] }), talent('rio')], booking: [booking('a', { at: 1 }), booking('b', { at: 2, by: 'lena' })] })
    expect([says(box, 'iris', 'talent', 'lux', { papers: [] }), says(box, 'iris', 'talent', 'lux', { splits: [] }), says(box, 'lena', 'talent', 'lux', { splits: [{ id: 'z', from: '2026-07-01', bps: 1, by: 'lena', at: 2 }] })]).toEqual(['fixed', 'fixed', 'owner'])
    expect(says(box, 'iris', 'talent', 'lux', { splits: [...box.one('talent', 'lux')!.splits, { id: 'z', from: '2026-05-20', bps: 1, by: 'iris', at: 2 }] })).toBe('agreed')
    expect([says(box, 'lena', 'booking', 'b', { state: 'sure' }), says(box, 'oscar', 'booking', 'b', { state: 'sure' }), says(box, 'lena', 'booking', 'a', { state: 'sure' }), says(box, 'bot', 'booking', 'a', { state: 'sure' }), says(box, 'lena', 'booking', 'b', { at: 0 })]).toEqual(['first', true, true, 'agent', 'fixed'])
    const bot = box.one('person', 'bot')!, change = (of: Kind, was: unknown, now: unknown) => weigh(bot, [{ id: 'c', of, item: 'x', by: 'bot', at: 1, was, now } as never]).leash
    expect([change('booking', null, booking('n')), change('booking', null, booking('n', { fee: 5 })), change('talent', talent('lux'), talent('lux', { splits: [] })), change('talent', talent('lux'), talent('lux', { skills: ['x'] })), change('shortlist', null, {})]).toEqual(['alone', 'asks', 'asks', 'alone', 'asks'])
  })
  it('the acts of both sides pass the judge', async () => {
    const box = await open({ ...held(), talent: [talent('lux', { papers: [{ id: 'p', title: 'T', signs: true, at: 1 }] }), talent('rio')] }, 'lu'); expect(box.me).toBe('lu')
    notFree(box, box.one('talent', 'lux')!, '2026-06-20', true); sign(box, box.one('talent', 'lux')!, box.one('talent', 'lux')!.papers[0]!, 'Lu Lux')
    expect([box.one('talent', 'lux')!.off, box.one('talent', 'lux')!.papers[0]!.signed!.by, box.all('notice').map((one) => one.to)]).toEqual([['2026-06-20'], 'lu', ['oscar', 'oscar']])
  })
  it('a login of theirs opens only their space', async () => { const box = await open({ talent: [talent('new')] }), one = giveLogin(box, box.one('talent', 'new')!, 'a@b.test'); expect([one.access, one.talent, giveLogin(box, box.one('talent', 'new')!, 'c@d.test').id]).toEqual(['guest', 'new', one.id]) })
})

describe('a page for a client', () => {
  it('shows the stage names, takes the choice, and holds the days for whom they chose', async () => {
    const box = await open({ talent: [talent('lux', { real: 'Real Lux', wont: ['stunts'], notes: [{ id: 'n', words: 'SECRET', ...base }] }), talent('rio')] }), one = shortlist(box, { title: 'Spring', client: 'Brand', talents: ['lux', 'rio'], until: '2026-06-20', days: { from: '2026-07-01', until: '2026-07-01' } })
    const on = { box, now: NOW, zone: 'UTC', key: one.key, href: (to: string) => `/o/${to}`, pic: () => undefined, file: () => undefined, known: () => false, slow: () => false } as unknown as Ctx, got = answer(on, [one.key], {})
    expect(got.status).toBe(200); for (const word of ['LUX', 'RIO', 'Spring']) expect(got.html).toContain(word); for (const word of ['Real Lux', 'SECRET', 'stunts', '7000']) expect(got.html).not.toContain(word)
    const said = answer(on, [one.key, 'like'], {}, { values: { like: ['lux', 'stranger'], words: ['Love it'] }, files: {} }); expect(said.status).toBe(200)
    expect([box.one('shortlist', one.id)!.liked, box.one('shortlist', one.id)!.said, box.all('notice').length]).toEqual([['lux'], 'Love it', 1])
    expect(holdLiked(box, box.one('shortlist', one.id)!).map((each) => each.talent)).toEqual(['lux']); expect(holdLiked(box, box.one('shortlist', one.id)!)).toEqual([])
    box.patch('shortlist', one.id, { off: NOW }); expect(answer(on, [one.key], {}).status).toBe(404)
  })
})
it('what waits: a hold that runs out, work without a bill, a question', async () => {
  const box = await open({ booking: [booking('a', { lapses: NOW + HOUR }), booking('d', { state: 'sure', from: '2026-06-01', until: '2026-06-01', fee: 5 })], tstatement: [{ ...base, id: 'lux.2026-05.GBP', talent: 'lux', month: '2026-05', currency: 'GBP', lines: [], steps: [{ to: 'sent', by: 'iris', at: 1 }, { to: 'asked', by: 'lu', at: 2, words: 'Why?' }] }] }, 'oscar')
  expect(talentAsks(box, 'en', NOW).map((one) => one.id)).toEqual(['hold-a', 'sides-d', 'statement-lux.2026-05.GBP']); expect(fits(box, box.one('booking', 'a')!, { from: '2026-08-01', until: '2026-08-01' })).toBe(true)
  box.me = 'lu'; expect(talentAsks(box, 'en', NOW)).toEqual([])
})
