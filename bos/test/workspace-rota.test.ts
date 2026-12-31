// origin: siso build. The rota: the sums over midnight and summer time, what a rule says, who fills a hole, what is told to whom, who may
// see and change what, and that a plan everybody hears about waits for a person.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { Box } from '../workspace/src/base/box.ts'
import { agree as sayYes } from '../workspace/src/hands/answer.ts'
import { act } from '../workspace/src/hands/deeds.ts'
import { REACHES } from '../workspace/src/hands/may.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Duty, Held, Person, Post } from '../workspace/src/base/model.ts'
import { add, agree, ahead, cannot, change, changed, copyWeek, decline, keep, newsOf, offer, putBack, take, takeOut, takePuts, tellAll, untake } from '../workspace/src/rota/acts.ts'
import { gives } from '../workspace/src/rota/asks.ts'
import { shiftsOf } from '../workspace/src/rota/own.ts'
import { fill } from '../workspace/src/rota/fill.ts'
import { HOUR, axisOf, costOf, coverOf, dayAt, holesOf, laid, mondayOn, moment, needSpans, rulesOf, truthOf, weekFrom } from '../workspace/src/rota/plan.ts'
import { layNeeds, readNeeds, sayDays } from '../workspace/src/rota/read.ts'
import { sayNews } from '../workspace/src/rota/say.ts'
import { dutiesFor, mayPlan } from '../workspace/src/rota/who.ts'
import { plans } from '../workspace/src/rota/word.ts'
import { asSeen, mayWrite, sees, told, turnsSight } from '../workspace/src/server/sight.ts'
import { sample } from '../workspace/src/sample.ts'

const PERSON = (id: string, part: Partial<Person> = {}): Person => ({ id, name: `${id[0]!.toUpperCase()}${id.slice(1)} Test`, role: '', team: '', email: '', access: 'member', presence: 'here', ...part })
const POST = (id: string, part: Partial<Post> = {}): Post => ({ id, name: id === 'bar' ? 'Bar' : 'Kitchen', tone: 'action', order: 1, who: [], needs: [], by: 'boss', at: 0, ...part })
const ZONE = 'Europe/Berlin', MON = '2026-10-19', at = (day: string, hour: number) => moment(day, hour * 60, ZONE)
const duty = (id: string, who: string | undefined, day: string, from: number, until: number, part: Partial<Duty> = {}): Duty => ({ id, ...(who ? { who } : {}), start: at(day, from), end: at(day, until), post: 'bar', by: 'boss', at: 0, ...part })
const asTold = (one: Duty): Duty => ({ ...one, told: { ...(one.who ? { who: one.who } : {}), start: one.start, end: one.end, post: one.post, at: 1 } })
const house = (held: Partial<Held> = {}, me = 'boss') => new Box(memorySource(), {
  house: [{ id: 'house', name: 'Test', look: 'harbour', mode: 'light', currency: 'EUR', zone: ZONE, lang: 'en', ground: '', places: [], me }],
  person: [PERSON('boss', { access: 'owner' }), PERSON('mia', { boss: 'boss' }), PERSON('ana', { boss: 'mia' }), PERSON('ben', { boss: 'mia' }), PERSON('cem', { boss: 'mia', hours: 20 }), PERSON('dot', { boss: 'mia', agent: true }), PERSON('eva', { boss: 'boss' })],
  post: [POST('bar', { needs: [{ id: 'n1', days: [5], from: '18:00', until: '23:00', many: 2 }] }), POST('kit')], ...held,
} as Held)
const as = (box: Box, who: string) => { box.me = who; return box }

beforeEach(() => { setLocale('en'); vi.useFakeTimers({ now: Date.UTC(2026, 9, 20, 8), toFake: ['Date'] }) })
afterEach(() => vi.useRealTimers())

describe('the hours', () => {
  it('a night stands whole in the day it began on, and is as long as it really was', () => {
    // The clocks go back on Sunday the 25th: Saturday's night has an hour more.
    const night = duty('a', 'ana', '2026-10-24', 22, 30), days = weekFrom(MON), axis = axisOf([{ from: Date.UTC(2026, 9, 24, 22), until: Date.UTC(2026, 9, 25, 6) }])
    expect((night.end - night.start) / HOUR).toBe(9)
    expect(laid([night], days, axis, ZONE)).toMatchObject([{ day: 5, from: 22 * 60, until: 30 * 60 }])
    expect(dayAt(night.start, ZONE)).toBe('2026-10-24')
    expect(axis.span).toBeLessThan(1440)
  })
  it('a day is drawn without the hours nobody works, and a place open day and night is drawn whole', () => {
    const hour = (from: number, until: number) => ({ from: from * HOUR, until: until * HOUR })
    const shop = axisOf([hour(9, 17), hour(11, 20)]); expect(shop.cut).toBeLessThanOrEqual(9 * 60); expect(shop.cut + shop.span).toBeGreaterThanOrEqual(20 * 60); expect(shop.span).toBeLessThan(15 * 60)
    expect(axisOf([hour(6, 14), hour(14, 22), hour(22, 30)])).toEqual({ cut: 6 * 60, span: 1440 })
  })
  it('counts who is in against who is needed, and a hole is one shift for each who is missing', () => {
    const box = house({ duty: [duty('a', 'ana', '2026-10-23', 18, 21)] }), days = weekFrom(MON), posts = box.all('post'), axis = axisOf(needSpans(posts, days)), from = Date.UTC(2026, 9, 19) + axis.cut * 60_000, holes = holesOf(coverOf(box.all('duty'), posts, from, from + 7 * 24 * HOUR, ZONE), axis)
    expect(holes.map((one) => [new Date(one.from).toISOString().slice(8, 16), new Date(one.until).toISOString().slice(11, 16)])).toEqual([['23T18:00', '23:00'], ['23T21:00', '23:00']])
  })
  it('one date in place of the usual day', () => {
    const post = POST('bar', { needs: [{ id: 'n', days: [5], from: '18:00', until: '02:00', many: 2 }], dates: { '2026-10-23': [] } }), spans = needSpans([post], ['2026-10-23', '2026-10-30'])
    expect(spans).toHaveLength(1); expect((spans[0]!.until - spans[0]!.from) / HOUR).toBe(8)
  })
})

describe('what stands in the way', () => {
  const wrong = (held: Partial<Held>, one: Duty) => { const box = house(held); return rulesOf(box, box.all('duty'), MON).wrong(one).map((each) => each.what) }
  it('off, asked off, twice, too little rest, another appointment, hours and the job', () => {
    const thu = '2026-10-22', fri = '2026-10-23', leave = (state: 'yes' | 'asked') => [{ id: 'l', who: 'ana', from: fri, until: fri, kind: 'holiday' as const, state, at: 0 }]
    expect(wrong({ leave: leave('yes') }, duty('x', 'ana', fri, 9, 17))).toEqual(['off'])
    expect(wrong({ leave: leave('asked') }, duty('x', 'ana', fri, 9, 17))).toEqual(['asked'])
    // A night that runs into the first free morning does too.
    expect(wrong({ leave: leave('yes') }, duty('x', 'ana', thu, 22, 31))).toEqual(['off'])
    expect(wrong({ leave: leave('yes') }, duty('x', 'ana', thu, 18, 25))).toEqual([])
    expect(wrong({ duty: [duty('a', 'ana', fri, 16, 20)] }, duty('x', 'ana', fri, 9, 17))).toEqual(['twice'])
    expect(wrong({ duty: [duty('a', 'ana', thu, 14, 23)] }, duty('x', 'ana', fri, 8, 16))).toEqual(['rest'])
    expect(wrong({ duty: [duty('a', 'ana', fri, 8, 12)] }, duty('x', 'ana', fri, 17, 21))).toEqual([])
    expect(wrong({ duty: [duty('a', 'cem', thu, 8, 22)] }, duty('x', 'cem', '2026-10-24', 8, 16))).toEqual(['hours'])
    expect(wrong({ post: [POST('bar', { who: ['ben'] })] }, duty('x', 'ana', fri, 9, 17))).toEqual(['cannot'])
    const day = { id: 'd', title: 'Dentist', start: at(fri, 10), end: at(fri, 11), people: ['ana'], by: 'ana', at: 0 }
    expect(wrong({ day: [day] as never }, duty('x', 'ana', fri, 9, 17))).toEqual(['busy'])
    expect(wrong({ day: [{ ...day, repeat: { every: 'week' } }] as never }, duty('x', 'ana', fri, 9, 17))).toEqual([])
  })
  it('a shift does not stand in its own way', () => { const one = duty('a', 'ana', '2026-10-23', 9, 17); expect(wrong({ duty: [one] }, { ...one, start: one.start + HOUR })).toEqual([]) })
})

describe('filling it', () => {
  const run = (held: Partial<Held>, me = 'boss') => { const box = house(held, me), days = weekFrom(MON); return { box, ...fill(box, box.all('duty'), days, axisOf(needSpans(box.all('post'), days)), MON, (who) => mayPlan(box, me, who)) } }
  it('says the same every time, breaks no rule and says why', () => {
    const held = { leave: [{ id: 'l', who: 'ana', from: '2026-10-23', until: '2026-10-23', kind: 'sick' as const, state: 'yes' as const, at: 0 }] }, a = run(held), z = run(held)
    expect(a.puts).toEqual(z.puts); expect(a.puts).toHaveLength(2); expect(a.left).toHaveLength(0)
    expect(a.puts.map((one) => one.who)).not.toContain('ana'); expect(new Set(a.puts.map((one) => one.who)).size).toBe(2)
    expect(a.puts.every((one) => one.why.what)).toBe(true)
    const rules = rulesOf(a.box, a.box.all('duty'), MON); for (const put of a.puts) expect(rules.wrong(put)).toEqual([])
  })
  it('gives the late one to whoever had fewest, and moves somebody to make room', () => {
    const past = ['2026-10-02', '2026-10-09', '2026-10-16'].flatMap((day, n) => ['boss', 'mia', 'ana', 'ben', 'eva'].map((who) => duty(`${who}${n}`, who, day, 18, 23))), { puts } = run({ duty: past })
    expect(puts[0]!.who).toBe('cem'); expect(puts[0]!.why).toMatchObject({ what: 'late', n: 0 })
    // Only Ana can do both; Ben can do the bar alone. So Ben has the bar and Ana the kitchen.
    const need = (id: string) => [{ id, days: [5], from: '18:00', until: '23:00', many: 1 }], both = run({ post: [POST('bar', { who: ['ana', 'ben'], needs: need('a') }), POST('kit', { who: ['ana'], needs: need('b') })] })
    expect(both.puts.map((one) => [one.post, one.who]).sort()).toEqual([['bar', 'ben'], ['kit', 'ana']]); expect(both.left).toHaveLength(0)
  })
  it('leaves open what nobody can, and takes an open shift before it makes a new one', () => {
    expect(run({ post: [POST('bar', { who: ['ana'], needs: [{ id: 'n', days: [5], from: '18:00', until: '23:00', many: 2 }] })] })).toMatchObject({ puts: [{ who: 'ana' }], left: [{ post: 'bar' }] })
    const { box, puts } = run({ duty: [duty('open', undefined, '2026-10-23', 18, 23)] })
    expect(puts.some((one) => one.into === 'open')).toBe(true); takePuts(box, puts); expect(box.all('duty')).toHaveLength(2); expect(box.all('duty').every((one) => one.who && changed(one))).toBe(true)
    box.undo(); expect(box.one('duty', 'open')?.who).toBeUndefined(); expect(box.all('duty')).toHaveLength(1)
  })
  it('a manager fills with their own people only', () => { expect(run({}, 'mia').puts.map((one) => one.who).every((who) => ['mia', 'ana', 'ben', 'cem'].includes(who))).toBe(true) })
  it('is quick with sixty people', () => {
    const person = [PERSON('boss', { access: 'owner' }), ...Array.from({ length: 60 }, (_, n) => PERSON(`p${n}`, { boss: 'boss' }))], days = [1, 2, 3, 4, 5, 6, 7], box = house({ person, post: [POST('bar', { needs: [{ id: 'a', days, from: '07:00', until: '15:00', many: 20 }, { id: 'b', days, from: '15:00', until: '23:00', many: 20 }] })] }), start = performance.now()
    const { puts } = fill(box, [], weekFrom(MON), { cut: 360, span: 1080 }, MON, () => true); expect(puts.length).toBeGreaterThan(200); expect(performance.now() - start).toBeLessThan(4000)
  })
})

describe('telling everybody', () => {
  const FRI = '2026-10-23'
  it('each person hears only what is different for them, once', () => {
    const box = house({ duty: [asTold(duty('a', 'ana', FRI, 9, 17)), asTold(duty('b', 'ben', FRI, 9, 17)), asTold(duty('c', 'cem', FRI, 9, 17)), duty('over', 'eva', MON, 9, 17)] })
    change(box, 'a', { start: at(FRI, 10), end: at(FRI, 18) }); change(box, 'b', { who: 'eva' }); add(box, { who: 'eva', start: at('2026-10-24', 9), end: at('2026-10-24', 17), post: 'bar' })
    expect(ahead(newsOf(box.all('duty'))).map((one) => [one.who, one.lines.length]).sort()).toEqual([['ana', 1], ['ben', 1], ['eva', 2]])
    expect(tellAll(box, box.all('duty'), MON)).toBe(3)
    const words = Object.fromEntries(box.all('notice').map((one) => [one.to, one.words]))
    expect(words.ana).toBe('moved your shift from Fri 23 Oct, 09:00 – 17:00 to 10:00 – 18:00'); expect(words.ben).toBe('took you off Fri 23 Oct, 09:00 – 17:00'); expect(words.eva).toBe('gave you 2 shifts in the week of 19 Oct'); expect(words.cem).toBeUndefined()
    expect(box.all('duty').some(changed)).toBe(false); expect(tellAll(box, box.all('duty'), MON)).toBe(0)
  })
  it('a shift that is taken out stays until it is told, and can be put back as it was', () => {
    const box = house({ duty: [asTold(duty('a', 'ana', FRI, 9, 17)), duty('b', 'ben', FRI, 9, 17)] })
    takeOut(box, box.one('duty', 'a')!); takeOut(box, box.one('duty', 'b')!); expect(box.one('duty', 'b')).toBeUndefined(); expect(shiftsOf(box, 'ana')).toHaveLength(1)
    putBack(box, box.one('duty', 'a')!); expect(changed(box.one('duty', 'a')!)).toBe(false)
    takeOut(box, box.one('duty', 'a')!); tellAll(box, box.all('duty'), MON); expect(box.all('duty')).toHaveLength(0); expect(box.all('notice')).toHaveLength(1)
  })
  it('says it in Vietnamese in a Vietnamese house', () => { const one = duty('a', 'ana', FRI, 9, 17); expect(sayNews([{ id: 'a', now: one }], new Map([['bar', POST('bar')]]), ZONE, 'vi', MON)).toContain('09:00 – 17:00, Bar') })
  it('last week again, without its sick days and at the same hour over a change of the clocks', () => {
    const box = house({ duty: [duty('a', 'ben', FRI, 9, 17, { for: 'ana' }), duty('b', 'cem', '2026-10-24', 9, 13), duty('open', undefined, FRI, 9, 12)], leave: [{ id: 'l', who: 'cem', from: '2026-10-31', until: '2026-10-31', kind: 'sick', state: 'yes', at: 0 }] })
    expect(copyWeek(box, MON, '2026-10-26')).toBe(2)
    const next = box.all('duty').filter((one) => one.start > at('2026-10-26', 0)); expect(next.map((one) => [one.who, dayAt(one.start, ZONE)])).toEqual([['ana', '2026-10-30'], [undefined, '2026-10-31']]); expect(next[0]!.start).toBe(at('2026-10-30', 9)); expect(next.every((one) => !one.told)).toBe(true)
  })
})

describe('a shift changes hands', () => {
  const FRI = '2026-10-23', start = () => house({ duty: [asTold(duty('a', 'ana', FRI, 9, 17)), asTold(duty('b', 'ben', FRI, 12, 20))] })
  it('given, taken, agreed, and both know', () => {
    const box = as(start(), 'ana'), one = () => box.one('duty', 'a')!
    offer(box, one(), 'cem'); expect(box.all('notice')[0]).toMatchObject({ to: 'cem', words: 'asks if you can take Fri 23 Oct, 09:00 – 17:00' })
    as(box, 'cem'); take(box, one()); expect(one().give).toMatchObject({ by: 'ana', to: 'cem', taker: 'cem', wrong: undefined })
    expect(gives(as(box, 'boss'))).toHaveLength(0); expect(gives(as(box, 'mia')).map((each) => each.id)).toEqual(['a'])
    agree(box, 'a'); expect(one()).toMatchObject({ who: 'cem', for: 'ana', told: { who: 'cem' } }); expect(one().give).toBeUndefined(); expect(changed(one())).toBe(false)
    expect(box.all('notice').map((each) => each.to)).toEqual(['cem', 'cem', 'ana'])
  })
  it('asks the same rules as a drag', () => { const box = as(start(), 'ana'); offer(box, box.one('duty', 'a')!); as(box, 'ben'); take(box, box.one('duty', 'a')!); expect(box.one('duty', 'a')!.give?.wrong).toBe('twice'); untake(box, box.one('duty', 'a')!); expect(box.one('duty', 'a')!.give).toEqual({ by: 'ana', at: expect.any(Number) as number, to: undefined }) })
  it('no is no, and who cannot come waits with whoever plans', () => {
    const box = as(start(), 'ana'); offer(box, box.one('duty', 'a')!); as(box, 'cem'); take(box, box.one('duty', 'a')!); as(box, 'mia'); decline(box, 'a'); expect(box.one('duty', 'a')).toMatchObject({ who: 'ana', give: { by: 'ana' } }); expect(gives(box)).toHaveLength(0)
    as(box, 'ana'); keep(box, box.one('duty', 'a')!); cannot(box, box.one('duty', 'a')!, 'A cold'); expect(gives(as(box, 'mia'))).toHaveLength(1)
    change(box, 'a', { who: 'cem' }); expect(box.one('duty', 'a')).toMatchObject({ who: 'cem', for: 'ana', give: undefined })
  })
})

describe('who sees and may what', () => {
  const FRI = '2026-10-23', a = asTold(duty('a', 'ana', FRI, 9, 17)), box = () => { const it = house({ duty: [{ ...a, start: a.start + HOUR, end: a.end + HOUR, note: 'secret' }, duty('draft', 'ben', FRI, 9, 17), duty('evas', 'eva', FRI, 9, 17)], wage: [{ id: 'ana', cents: 2000, by: 'boss', at: 0 }, { id: 'week', cents: 90000, by: 'boss', at: 0 }] }); it.whole = true; return it }
  it('an unfinished plan is for whoever plans it', () => {
    const it = box(), one = it.one('duty', 'a')!, draft = it.one('duty', 'draft')!
    expect(sees(it, 'mia', 'duty', draft)).toBe(true); expect(sees(it, 'ana', 'duty', draft)).toBe(false); expect(sees(it, 'mia', 'duty', it.one('duty', 'evas')!)).toBe(false); expect(sees(it, 'dot', 'duty', draft)).toBe(true)
    expect(asSeen(it, 'ana', 'duty', one)).toMatchObject({ start: a.start, end: a.end }); expect((asSeen(it, 'ana', 'duty', one) as Duty).note).toBeUndefined()
    expect(told(it, 'ana', 'duty', one, { start: one.start })).toEqual({ give: undefined }); expect(told(it, 'ana', 'duty', one, { told: { ...a.told!, start: 5 } })).toMatchObject({ start: 5, told: { start: 5 } })
    expect(dutiesFor(it, 'ana').map((each) => each.id)).toEqual(['a']); expect(dutiesFor(it, 'ana')[0]!.start).toBe(a.start); expect(dutiesFor(it, 'boss')).toHaveLength(3)
    // Given to somebody she does not plan for, it is a told shift like any other to her.
    expect(turnsSight(it, 'mia', { of: 'duty', item: 'draft', was: { who: 'eva' }, now: { who: 'ben' } })).toBe(true); expect(turnsSight(it, 'boss', { of: 'duty', item: 'draft', was: { who: 'eva' }, now: { who: 'ben' } })).toBe(false)
  })
  it('only whoever plans writes it, and people give away what is theirs', () => {
    const it = box(), one = it.one('duty', 'a')!, write = (who: string, was: Duty | null, now: Duty | null) => mayWrite(it, who, { of: 'duty', was, now }) === true
    expect(write('mia', one, { ...one, who: 'ben' })).toBe(true); expect(write('mia', one, { ...one, who: 'eva' })).toBe(false); expect(write('ana', one, { ...one, who: 'ben' })).toBe(false); expect(write('eva', one, null)).toBe(false)
    expect(write('ana', one, { ...one, give: { by: 'ana', at: 1 } })).toBe(true); expect(write('ben', one, { ...one, give: { by: 'ana', at: 1 } })).toBe(false); expect(write('ana', one, { ...one, give: { by: 'ana', at: 1, taker: 'ben' } })).toBe(false)
    const given: Duty = { ...one, give: { by: 'ana', at: 1, to: 'cem' } }; expect(write('cem', given, { ...given, give: { ...given.give!, taker: 'cem' } })).toBe(true); expect(write('ben', given, { ...given, give: { ...given.give!, taker: 'ben' } })).toBe(false); expect(write('cem', given, { ...given, give: { ...given.give!, taker: 'ben' } })).toBe(false)
    expect(write('dot', one, { ...one, start: one.start + HOUR })).toBe(true); expect(write('dot', one, { ...one, told: { ...one.told!, start: 1 } })).toBe(false)
    expect(plans(it, 'ana')).toBe(false); expect(plans(it, 'dot')).toBe(true)
  })
  it('what somebody costs is for an owner and whoever is above them', () => {
    const it = box(), wage = it.one('wage', 'ana')!, most = it.one('wage', 'week')!
    expect(['boss', 'mia', 'ana', 'eva', 'dot'].map((who) => sees(it, who, 'wage', wage))).toEqual([true, true, false, false, false]); expect(sees(it, 'mia', 'wage', most)).toBe(false)
    expect(mayWrite(it, 'mia', { of: 'wage', was: most, now: { ...most, cents: 1, by: 'mia' } })).not.toBe(true)
    expect(costOf(it, 'boss', it.all('duty'), it.all('wage'))).toMatchObject({ cents: 16000, most: 90000, blank: 2 }); expect(costOf(it, 'ana', it.all('duty'), it.all('wage'))).toBeUndefined()
  })
})

describe('an agent', () => {
  const FRI = '2026-10-23', may = Object.fromEntries(REACHES.map((one) => [one, 'alone'])), start = (held: Partial<Held> = {}) => { const box = house(held); box.patch('person', 'dot', { may }); return box }, say = (box: Box, input: unknown) => act(box, 'dot', 'rota', input), fine = (box: Box, input: unknown) => { const told = say(box, input); expect(told.wrong, told.text).toBeFalsy(); return told }
  it('reads the week with what is missing and who could', () => {
    const { text } = fine(start({ duty: [asTold(duty('a', 'ana', FRI, 18, 23))] }), {}); expect(text).toContain('Mon 19 Oct to Sun 25 Oct: 1 shifts, 50 % of the hours needed are filled'); expect(text).toContain('duty/a 18:00 – 23:00 Ana Test, Bar'); expect(text).toMatch(/Missing\nFri 23 Oct 18:00 – 23:00 Bar: \w+ Test could: /); expect(text).not.toContain('draft')
  })
  it('puts somebody in, says what is wrong with that, and cannot do what no person could', () => {
    const box = start({ leave: [{ id: 'l', who: 'ben', from: FRI, until: FRI, kind: 'holiday', state: 'yes', at: 0 }], duty: [duty('late', 'ana', '2026-10-22', 15, 23)] })
    expect(fine(box, { put: [{ who: 'Ana', day: FRI, from: '08:00', until: '12:00', as: 'bar' }] }).text).toMatch(/^duty\/\S+ Fri 23 Oct 08:00 – 12:00 Ana Test, Bar ! .*9 h/); const made = box.all('duty').find((one) => one.id !== 'late')!; expect(made).toMatchObject({ who: 'ana', by: 'dot' }); expect(made.told).toBeUndefined()
    fine(box, { put: [{ shift: `duty/${made.id}`, from: '20:00', until: '02:00', who: 'nobody' }] }); expect(box.one('duty', made.id)).toMatchObject({ start: at(FRI, 20), end: at(FRI, 26) }); expect(box.one('duty', made.id)!.who).toBeUndefined()
    for (const [put, words] of [[{ who: 'Ben', day: FRI, from: '09:00', until: '12:00' }, 'Ben Test'], [{ who: 'Eva', day: FRI, from: '09:00', until: '12:00' }, 'You do not plan for Eva Test'], [{ who: 'Ana', day: FRI, from: '09:00', until: '12:00', as: 'door' }, 'There is no job door'], [{ who: 'Ana', day: 'Friday' }, 'day is 2026']] as const) { const told = say(box, { put: [put] }); expect(told.wrong).toBe(true); expect(told.text).toContain(words) }
    fine(box, { put: [{ shift: made.id, out: true }] }); expect(box.one('duty', made.id)).toBeUndefined()
  })
  it('fills the week as a draft, and telling everybody waits for a person', () => {
    const box = start(); expect(fine(box, { need: 'Sat 10-16: 1 kitchen', fill: true }).text).toContain('Needed Sat 10:00–16:00: 1 kitchen'); expect(box.all('duty')).toHaveLength(3); expect(box.all('duty').some((one) => one.told)).toBe(false); expect(box.all('notice')).toHaveLength(0)
    const told = fine(box, { tell: true }); expect(box.all('duty').some((one) => one.told)).toBe(false); expect(box.all('notice').filter((one) => one.on?.of === 'duty')).toHaveLength(0); const waits = box.one('deed', told.deed)!; expect(waits.state).toBe('asks')
    box.me = 'boss'; sayYes(box, waits); expect(box.all('duty').every((one) => one.told)).toBe(true); expect(box.all('notice').some((one) => one.on?.of === 'duty')).toBe(true)
  })
})

describe('what was, and what is said', () => {
  it('who is late, who is not there and who stayed; nobody is judged who never presses a clock', () => {
    const one = duty('a', 'ana', '2026-10-20', 8, 16), now = at('2026-10-20', 10), old = { id: 'o', who: 'ana', start: at(MON, 9), end: at(MON, 17) }
    expect(truthOf(one, [old], now)).toMatchObject({ missing: true, late: 120, now: true }); expect(truthOf(one, [], now)).toBeUndefined()
    expect(truthOf(one, [old, { id: 's', who: 'ana', start: at('2026-10-20', 8.5) }], now)).toMatchObject({ late: 30, now: true })
    expect(truthOf(one, [old, { id: 's', who: 'ana', start: at('2026-10-20', 8), end: at('2026-10-20', 17) }], at('2026-10-20', 20))).toMatchObject({ stayed: 60, late: undefined })
  })
  it('reads how many are needed as it is said', () => {
    const read = (words: string) => { const one = readNeeds(words, '2026-10-20'); return one && [one.date ?? sayDays(one.days, 'en'), one.from, one.until, one.needs.map((each) => `${each.many} ${each.name}`).join(', ')] }
    expect(read('Fri 18:00 to 23:00: 2 bar, 1 kitchen')).toEqual(['Fri', '18:00', '23:00', '2 bar, 1 kitchen']); expect(read('Mon–Fri 9-17 1 Till')).toEqual(['Mon – Fri', '09:00', '17:00', '1 Till']); expect(read('weekends 6pm-2am: 3 bar and 2 door')).toEqual(['Sat, Sun', '18:00', '02:00', '3 bar, 2 door'])
    expect(read('T6 18–23: 2 quầy bar, 1 bếp')).toEqual(['Fri', '18:00', '23:00', '2 quầy bar, 1 bếp']); expect(read('Thứ hai đến thứ sáu 8h30-17h: 1 Thu ngân')).toEqual(['Mon – Fri', '08:30', '17:00', '1 Thu ngân']); expect(read('24 Dec 10-16: 4 till')).toEqual(['2026-12-24', '10:00', '16:00', '4 till']); expect(read('mỗi ngày 7-15: bếp')).toEqual(['Mon – Sun', '07:00', '15:00', '1 bếp'])
    for (const words of ['', 'Fri', '18-23: 2 bar', 'Fri 18-23', 'Fri 25-99: 2 bar', '31 Feb 9-17: 1 bar']) expect(readNeeds(words, '2026-10-20')).toBeUndefined()
  })
  it('the same hours said again are changed, not doubled', () => {
    const box = house(); layNeeds(box, readNeeds('Fri 18-23: 3 bar, 1 door', MON)!); expect(box.one('post', 'bar')!.needs).toMatchObject([{ many: 3, days: [5] }]); expect(box.all('post').map((one) => one.name)).toContain('Door')
    layNeeds(box, readNeeds('2026-10-23 18-23: 5 bar', MON)!); expect(box.one('post', 'bar')!.dates).toMatchObject({ '2026-10-23': [{ many: 5 }] }); expect(box.one('post', 'bar')!.needs).toMatchObject([{ many: 3 }])
  })
})

describe('the made-up week', () => {
  for (const [name, now] of [['a Thursday', Date.UTC(2026, 11, 17, 14, 20)], ['a Sunday night', Date.UTC(2026, 11, 20, 23, 50)], ['a Monday morning', Date.UTC(2026, 11, 14, 0, 5)]] as const) it(`has a hole, somebody late and a swap waiting on ${name}`, () => {
    vi.setSystemTime(now)
    const box = new Box(memorySource(), sample()), zone = box.one('house', 'house')!.zone, monday = mondayOn(dayAt(now, zone)), late = box.all('duty').filter((one) => { const truth = truthOf(one, box.all('shift'), now); return truth?.missing && truth.now })
    expect(late.map((one) => one.who)).toEqual(['amara']); expect(gives(box).map((one) => one.id)).toEqual(['du-swap'])
    for (const week of [monday]) { const twice = rulesOf(box, box.all('duty'), week); expect(box.all('duty').filter((one) => twice.wrong(one).some((each) => each.what === 'twice')).map((one) => one.id)).toEqual([]) }
  })
})
