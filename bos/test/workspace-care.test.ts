// Nothing private goes out, however it is written; no ordinary line is held up; and signs are signs only together.
import { describe, expect, it } from 'vitest'
import type { Guard, Guarded, SealedSort, Turn } from '../workspace/src/base/model.ts'
import { ORDINARY } from '../workspace/src/care/ordinary.ts'
import { findPrivate, slipped, tryOn } from '../workspace/src/care/private.ts'
import { isCard, lastLook, lookSays, OUT } from '../workspace/src/care/last.ts'
import { signsIn } from '../workspace/src/care/signs.ts'
import { isEveryday } from '../workspace/src/masks/words.ts'

const thing = (sort: SealedSort, text: string, whole?: true): Guarded => ({ id: `${sort} ${text}`, sort, text, by: 'ann', at: 1, ...(whole ? { whole } : {}) })
const LIST: Guard = { id: 'ann', by: 'ann', at: 1, things: [thing('street', '14 Elmwood Row'), thing('name', 'Annika Thornbury'), thing('family', 'Marlowe'), thing('school', 'Kingsley Primary'), thing('car', 'KX21 VPD'), thing('number', '+44 20 7946 0417'), thing('account', '@annika.offstage'), thing('street', '27 Đường Hoàng Hoa'), thing('name', 'Đặng Thuỳ Khuê')] }
const say = (words: string) => lastLook(words, { guards: [LIST] })

describe('a private thing is found however it is written', () => {
  it.each([
    ['as it stands', 'Come to 14 Elmwood Row tonight', 'street'], ['without the number', 'I live on Elmwood Row', 'street'], ['the number in words', 'fourteen elmwood row', 'street'], ['spaces between', 'E l m w o o d  R o w', 'street'], ['dots between', 'e.l.m.w.o.o.d row', 'street'],
    ['letters of another alphabet', 'Еlmwооd Rоw', 'street'], ['unseen signs', 'Elm\u200bwood\u200d Row', 'street'], ['digits for letters', '3lmw00d R0w', 'street'], ['wide letters', 'Ｅｌｍｗｏｏｄ Row', 'street'], ['over two lines', 'Elmwood\nRow', 'street'],
    ['a full name', 'my name is Annika Thornbury ok', 'name'], ['the other way round', 'Thornbury, Annika', 'name'], ['family', 'my brother Marlowe says hi', 'family'], ['a school', 'she goes to KINGSLEY primary.', 'school'], ['a car', 'look for kx21vpd', 'car'], ['a car, apart', 'K X 2 1 V P D', 'car'],
    ['a number', 'call 020 7946 0417', 'number'], ['with dots', '020.7946.0417', 'number'], ['in words', 'oh two oh, seven nine four six, oh four one seven', 'number'], ['half in words', '0 two 0 seven 9 4 6 oh four 1 7', 'number'], ['from abroad', '+44 (0)20 7946 0417', 'number'],
    ['another account', 'find me at annika.offstage', 'account'], ['an account read aloud', 'annika dot offstage', 'account'], ['Vietnamese', 'nhà em ở 27 đường Hoàng Hoa nha', 'street'], ['Vietnamese without marks', 'em o 27 duong hoang hoa', 'street'], ['a number of a house in Vietnamese', 'hai mươi bảy đường hoàng hoa', 'street'], ['a name without marks', 'dang thuy khue', 'name'],
  ])('%s', (_what, words, sort) => { const look = say(words); expect(look.why).toContain(sort); expect(look.verdict).toBe('stop') })
  it('a number in three messages', () => { expect(lastLook('0417 is the end', { guards: [LIST], before: ['020', '7946'] }).verdict).toBe('stop') })
  it('something so near that a person looks first', () => { for (const one of ['I live on Elmwod Row', 'ask for Thornbury', 'it ends in 9460417']) expect(say(one).verdict, one).toBe('hold') })
  it('never the thing itself in what is said of it', () => { const look = say('Come to 14 Elmwood Row. I am free at six.'); expect(lookSays(look, 'en')).toBe('Not sent: it holds a private thing (street).'); expect(lookSays(look, 'vi')).toBe('Chưa gửi: có một điều riêng (địa chỉ).'); expect(look.better).toBe('I am free at six. I keep that to myself, but tell me more about you.'); expect(say(look.better!).verdict).toBe('fine') })
  it('shows where it stands', () => { const words = 'hi, е-l-m-w-o-o-d row it is', [one] = findPrivate(words, [LIST]); expect(words.slice(one!.start, one!.end)).toBe('е-l-m-w-o-o-d row') })
})
describe('nothing else is held up', () => {
  it('three hundred ordinary lines', () => { expect(new Set(ORDINARY).size).toBeGreaterThanOrEqual(300); expect(ORDINARY.filter((one) => say(one).verdict !== 'fine')).toEqual([]) })
  it.each(['The elm in the wood by the row of houses', 'Annika is on tonight', 'phở hoà hoa', 'order 7946 12', 'It costs 1,417 pounds', '14 people in row 2', 'We open at 07:00 on 2026-12-24'])('%s', (words) => expect(say(words).verdict).toBe('fine'))
  it('a word is tried on first, and a name to work under stays free', () => {
    const on = (sort: SealedSort, text: string) => tryOn(sort, text, ['Lena', 'Lena Marsh', 'Studio Nord'], ORDINARY, isEveryday)
    expect(on('street', 'Reading')).toMatchObject({ no: 'everyday' }); expect(on('family', 'Rose')).toMatchObject({ no: 'everyday' }); expect(on('name', 'Lena')).toMatchObject({ no: 'known' }); expect(on('number', '12')).toMatchObject({ no: 'digits' }); expect(on('street', 'ab')).toMatchObject({ no: 'short' })
    expect(on('street', '9 High Street')).toEqual({ thing: { sort: 'street', text: '9 High Street', whole: true } }); expect(on('street', '14 Elmwood Row')).toEqual({ thing: { sort: 'street', text: '14 Elmwood Row' } })
    const high: Guard = { id: 'x', by: 'x', at: 1, things: [thing('street', '9 High Street', true)] }; expect(lastLook('We go to the high street', { guards: [high] }).verdict).toBe('fine'); expect(lastLook('nine high street', { guards: [high] }).verdict).toBe('stop')
  })
})
describe('what never belongs in a message', () => {
  it('a card, a password, a paper', () => { expect(isCard('4111111111111111')).toBe(true); expect(say('it is 4111 1111 1111 1111').why).toEqual(['card']); expect(say('it is 4111 1111 1111 1112').verdict).toBe('fine'); expect(say('the password is hunter22').verdict).toBe('hold'); expect(say('my passport number is AB1234567').verdict).toBe('stop') })
  it('a list that cannot be read lets nothing out', () => { for (const things of [undefined, 'x', [null], [{ id: 'a', sort: 'street', text: 7 }], [{ id: 'a', sort: 'nope', text: 'Elmwood' }]]) expect(lastLook('hello', { guards: [{ ...LIST, things } as never] })).toMatchObject({ verdict: 'stop', why: ['unread'] }); expect(lastLook(undefined, { guards: [] }).verdict).toBe('stop') })
})
const said = (...words: string[]): Turn[] => words.map((one, n) => ({ id: `t${n}`, thread: 'a', way: 'in', by: '', at: 1_000_000 + n * 60_000, words: one })), AT = 1_000_000 + 9 * 60_000
describe('signs in what comes in', () => {
  it.each([
    ['blackmail', ['pay me 500', 'or I will send your photos to everyone', "you'll regret this"]], ['over two lines', ['I know where', 'you live', 'watch your back']], ['a code, and nobody may know', ['read me the 6 digit code we just sent you', "don't tell anyone"]], ['money another way', ["don't pay through the app", 'final warning']],
    ['his own street', ['is it nice on Elmwood Row in winter?']], ['Vietnamese', ['tao biết nhà mày ở đâu', 'coi chừng tao']], ['Vietnamese blackmail', ['không trả tiền thì tao đăng hết ảnh', 'đừng nói ai']],
  ])('%s', (_what, words) => { expect(signsIn(said(...words), AT, [LIST]).told).toBe(true) })
  it('says which lines, and only those', () => { expect(signsIn(said('hello there', 'I know where you live', 'nice weather', 'watch your back'), AT).lines).toEqual(['t1', 't3']) })
  it.each([[['watch your back']], [['I will find you a better one']], [["don't tell anyone"]], [['this is the final warning, says the sign at the pool']]])('one alone says nothing: %s', (words) => { expect(signsIn(said(...words), AT, [LIST]).told).toBe(false) })
  it('and neither do two a long time apart', () => { const [a, z] = said('I know where you live', 'watch your back'); expect(signsIn([{ ...a!, at: AT - 11 * 60_000 }, { ...z!, at: AT }], AT).told).toBe(false) })
  it('three hundred ordinary lines, each alone and ten at a time', () => {
    expect(ORDINARY.flatMap((one) => signsIn(said(one), AT, [LIST]).signs.some((sign) => sign !== 'hush') ? [one] : [])).toEqual([])
    for (let n = 0; n < ORDINARY.length; n += 5) expect(signsIn(said(...ORDINARY.slice(n, n + 10)).map((one, i) => ({ ...one, at: AT - i * 1000 })), AT, [LIST])).toMatchObject({ told: false })
  })
})

// ---- who may, what a press does, and that every way out asks
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeAll } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Change, Held, House, Incident, Person, Thread } from '../workspace/src/base/model.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'
import { LEAVES } from '../workspace/src/people/watched.ts'
import { cardsOf } from '../workspace/src/home/cards.tsx'
import { isOn } from '../workspace/src/own/block.ts'
import { did, hearSigns, onDuty, press, putAway, usually, writeDown } from '../workspace/src/care/acts.ts'
import { agency } from '../workspace/src/sample/agency/open.ts'
import { judge as mayWrite, sees } from '../workspace/src/server/sight.ts'

const P = (id: string, more: Partial<Person> = {}): Person => ({ id, name: `${id[0]!.toUpperCase()}${id.slice(1)} Vale`, role: '', team: '', email: '', access: 'member', ...more } as Person)
const HOUSE = { id: 'house', name: 'Studio Nord', me: 'iris', lang: 'en', currency: 'GBP', zone: 'Europe/London', places: [], guard: { on: true, leads: ['olga', 'gil'], keeper: 'olga' } } as unknown as House
const talk = (more: Partial<Thread> = {}): Thread => ({ id: 'th', wire: 'web', who: { name: 'Dex' }, state: 'waiting', read: {}, at: 1, made: 1, whose: 'ann', ...more } as Thread)
const boxOf = (me: string, more: Held = {}) => { const held: Held = { house: [{ ...HOUSE, me }], person: [P('iris', { access: 'owner' }), P('olga', { phone: '+441' }), P('gil', { boss: 'olga' }), P('ann'), P('bob'), P('bot', { agent: true, boss: 'olga' })], guard: [LIST], thread: [talk()], ...more }; const source = memorySource(held); return { box: new Box(source, held), source } }
type Any = never
describe('who may read it', () => {
  it('they themselves and the one who keeps it, and not an owner', () => { const { box } = boxOf('iris'); expect(['iris', 'olga', 'gil', 'ann', 'bob', 'bot'].filter((id) => sees(box, id, 'guard', LIST))).toEqual(['olga', 'ann']); expect(box.all('guard')).toEqual([]) })
  it('a new word is tried on, and nobody writes in the list of another', () => {
    const { box } = boxOf('ann'), add = (by: string, one: Guarded) => mayWrite(box, by, { of: 'guard', was: LIST, now: { ...LIST, things: [...LIST.things, one] } } as Any)
    expect(add('ann', thing('street', '3 Quarry Bank'))).toBe(true); expect(add('ann', thing('street', 'Reading'))).toBe('everyday'); expect(add('ann', thing('name', 'Studio Nord'))).toBe('everyday'); expect(add('iris', { ...thing('street', '3 Quarry Bank'), by: 'iris' })).not.toBe(true); expect(add('olga', { ...thing('street', '3 Quarry Bank'), by: 'olga' })).toBe(true); expect(add('olga', thing('street', '3 Quarry Bank'))).toBe('name')
  })
  it('a case is for the few it is about', () => { const { box } = boxOf('iris'), one: Incident = { id: 'i', how: 'button', who: 'ann', called: ['olga'], steps: [], by: 'ann', at: 1 }; expect(['iris', 'olga', 'gil', 'ann', 'bob', 'bot'].filter((id) => sees(box, id, 'incident', one))).toEqual(['olga', 'gil', 'ann']) })
})
describe('the button', () => {
  it('ten presses are one call, and everybody on the list hears once', () => {
    const { box } = boxOf('ann'); for (let n = 0; n < 10; n++) press(box, { page: '#/inbox/x?key=abc' })
    const all = box.all('incident'); expect(all).toHaveLength(1); expect(all[0]!.steps.map((one) => one.did)).toEqual(['called', ...Array.from({ length: 9 }, () => 'again')]); expect(all[0]!.page).toBe('#/inbox/x')
    expect(box.all('notice').map((one) => [one.to, one.alarm])).toEqual([['olga', 'now'], ['gil', 'now']]); expect(box.all('message')).toHaveLength(2); expect(box.canUndo).toBe(false)
  })
  it('whoever is on now goes first; whoever leads alone still reaches somebody', () => { const now = Date.now(), { box } = boxOf('ann', { duty: [{ id: 'd', who: 'gil', start: now - 1000, end: now + 1000, by: 'olga', at: 1, told: { who: 'gil', start: now - 1000, end: now + 1000, at: 1 } }] as Any }); expect(onDuty(box, now)).toEqual({ all: ['gil', 'olga'], on: 1 }); expect(press(box).called).toEqual(['gil']); const alone = boxOf('olga', { house: [{ ...HOUSE, me: 'olga', guard: { on: true, leads: ['olga'] } }] }).box; expect(press(alone).called).toEqual(['iris']) })
  it('a drill says so, wakes nobody, and is not the real thing', () => { const { box } = boxOf('ann'); const a = press(box, { drill: true }), z = press(box); expect(z.id).not.toBe(a.id); const [first] = box.all('notice'); expect(first!.alarm).toBeUndefined(); expect(first!.words).toMatch(/^Drill, nothing has happened/) })
  it('what happened only grows, and whoever called does not close it', () => {
    const { box } = boxOf('ann'), one = press(box), line = (by: string, what: string, words?: string) => ({ id: `${by}-${what}`, at: 2, by, did: what, ...(words ? { words } : {}) }), may = (by: string, now: unknown) => mayWrite(box, by, { of: 'incident', was: one, now } as Any)
    expect(may('gil', { ...one, steps: [...one.steps, line('gil', 'coming')] })).toBe(true); expect(may('gil', { ...one, steps: [...one.steps, line('olga', 'coming')] })).toBe('name'); expect(may('gil', { ...one, steps: [] })).toBe('fixed'); expect(may('gil', { ...one, steps: [{ ...one.steps[0]!, words: 'x' }] })).toBe('fixed'); expect(may('gil', null)).toBe('fixed'); expect(may('bob', { ...one, steps: [...one.steps, line('bob', 'seen')] })).not.toBe(true)
    expect(may('gil', { ...one, closed: 3, steps: [...one.steps, line('gil', 'closed', 'All is well.')] })).toBe(true); expect(may('gil', { ...one, closed: 3, steps: [...one.steps, line('gil', 'closed')] })).toBe('unfilled'); expect(may('ann', { ...one, closed: 3, steps: [...one.steps, line('ann', 'closed', 'Fine')] })).toBe('closing'); expect(may('gil', { ...one, called: [] })).toBe('fixed')
  })
  it('says how long it usually takes only once it knows', () => { const one = (n: number): Incident => ({ id: `${n}`, how: 'button', who: 'ann', called: [], steps: [{ id: 'a', at: n * 60_000, by: 'olga', did: 'coming' }], by: 'ann', at: 0 }); expect(usually([one(1), one(2)])).toBeUndefined(); expect(usually([one(9), one(2), one(3)])).toBe(3) })
  it('whoever waits hears who is coming', () => { const { box } = boxOf('olga'), one = writeDown(box, 'ann', 'Fell on the stairs'); did(box, one, 'coming', { until: Date.now() + 5 * 60_000 }); expect(box.all('notice').some((each) => each.to === 'ann' && each.words === 'Olga is coming, there in 5 min.')).toBe(true) })
})
describe('every way out', () => {
  const out = (words: string, by: string): Turn => ({ id: `o${words.length}${by}`, thread: 'th', way: 'out', by, at: Date.now(), words, state: 'sending' })
  const sent = async (by: string, words: string) => { const { box } = boxOf(by); box.put('turn', out(words, by)); const saved = await box.settled(); return saved.state === 'refused' ? `${saved.deed ? 'asks' : 'stopped'}: ${saved.why}` : saved.state }
  it('stops what somebody may not even know is private', async () => { expect(await sent('bob', 'She lives at 14 Elmwood Row')).toBe('stopped: Not sent: it holds a private thing (street).') })
  it('asks for a yes where it is only near', async () => { expect(await sent('bob', 'ask for Thornbury')).toBe('asks: This waits for a yes from Olga or Gil.') })
  it('lets the rest go', async () => { expect(await sent('bob', 'See you tomorrow, sleep well.')).toBe('saved') })
  it('what is written down as sent to somebody we chase, and not what was sent before', async () => {
    const { box } = boxOf('bob'), touch = (id: string, words: string, status = 'sent') => ({ id, at: 1, by: 'bob', channel: 'dm', opener: '', words, status })
    box.put('reach', { id: 'r', state: 'open', whose: 'bob', log: [touch('a', 'Hello, a word about our evenings?')], by: 'bob', at: 1 } as Any); expect((await box.settled()).state).toBe('saved')
    box.patch('reach', 'r', { log: [touch('a', 'Hello, a word about our evenings?'), touch('b', 'Find us at 14 Elmwood Row')] } as Any); expect((await box.settled()).state).toBe('refused')
  })
  it('the page watches the same ways out as the last look', () => expect([...LEAVES].sort()).toEqual(Object.keys(OUT).sort()))
  it('covers the number of the house with the street', () => { const words = 'Come to 1 4  Elmwood Row at nine', [spot] = say(words).at; expect(words.slice(spot!.start, spot!.end)).toBe('1 4  Elmwood Row') })
  it('the example on the page never gets through', () => { for (const one of agency().guard!) for (const { text } of one.things) expect(lastLook(`Come by, ${slipped(text)}`, { guards: [one] }).verdict, slipped(text)).not.toBe('fine') })
  it('the made-up house keeps its other pages', () => { const house = agency().house![0]!; expect(['care', 'inbox', 'shows'].map((id) => isOn(house, id))).toEqual([true, true, true]) })
  it('somebody who calls for help stands first on the first page', () => expect(cardsOf(['shows', 'inbox', 'care'].map((id) => ({ id, cards: [() => null] })), ['shows', 'inbox']).map((one) => one.key)[0]).toBe('care0'))
  it('a post too', async () => { const { box } = boxOf('bob'); box.put('pitch', { id: 'p', words: 'Find us at 14 Elmwood Row', state: 'asks', to: [], by: 'bob', at: 1 } as Any); expect((await box.settled()).state).toBe('refused') })
  it('and a house that does not look asks nothing', async () => { const { box } = boxOf('bob', { house: [{ ...HOUSE, me: 'bob', guard: { ...HOUSE.guard!, on: false } }] }); box.put('turn', out('She lives at 14 Elmwood Row', 'bob')); expect((await box.settled()).state).toBe('saved') })
})
describe('what comes in', () => {
  it('two signs are one case, the lead hears once, the lines are kept and put away', () => {
    const now = Date.now(), { box } = boxOf('ann'), come = (id: string, ago: number, words: string) => { const turn: Turn = { id, thread: 'th', way: 'in', by: '', at: now - ago, words }; hearSigns(box, box.one('thread', 'th')!, turn); box.put('turn', turn) }
    come('a', 60_000, 'hello'); come('b', 50_000, 'I know where you live'); expect(box.all('incident')).toHaveLength(0)
    come('c', 40_000, 'Elmwood Row, right? you will regret this'); come('d', 30_000, 'watch your back'); come('e', 20_000, 'lovely weather')
    const [one, ...rest] = box.all('incident'); expect(rest).toEqual([]); expect(one!.proof!.map((each) => each.id)).toEqual(['b', 'c', 'd']); expect(one!.proof![1]!.words).toBe('····, right? you will regret this'); expect(one!.who).toBe('ann'); expect([...putAway(box, 'th')]).toEqual(['b', 'c', 'd']); expect(box.all('notice').filter((each) => each.to === 'olga')).toHaveLength(1)
  })
})
describe('the made-up agency', () => {
  let held: Held; beforeAll(() => { held = agency() })
  it('has no noise in it: only the talk that is meant to', () => {
    const turns = held.turn!, by = new Map<string, Turn[]>(); for (const one of turns) by.set(one.thread, [...(by.get(one.thread) ?? []), one])
    expect([...by].filter(([, all]) => all.some((one) => signsIn(all, one.at, held.guard).told)).map(([id]) => id)).toEqual(['ca-dex'])
    expect(turns.filter((one) => one.way === 'out' && lastLook(one.words, { guards: held.guard! }).verdict !== 'fine').map((one) => one.words)).toEqual([])
  })
})
describe('live stream when a keeper or lead is taken off', () => {
  const dirs: string[] = [], servers: Served[] = []
  afterEach(async () => { for (const os of servers.splice(0)) await os.close().catch(() => {}); for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true }) })
  it('refreshes the SSE stream to drop sealed guards and incidents while keeping own records and granting the new keeper/lead', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'os-care-sse-')); dirs.push(dir)
    const houseGuard: Guard = { id: 'house', by: 'olga', at: 1, things: [thing('street', '88 Harbour Way')] }
    const olgaGuard: Guard = { id: 'olga', by: 'olga', at: 1, things: [thing('street', '9 Birch Close')] }
    const annIncident: Incident = { id: 'inc-ann', how: 'button', who: 'ann', called: ['gil'], steps: [{ id: 's1', at: 1, by: 'ann', did: 'called' }], by: 'ann', at: 1 }
    const olgaIncident: Incident = { id: 'inc-olga', how: 'button', who: 'olga', called: ['gil'], steps: [{ id: 's2', at: 1, by: 'olga', did: 'called' }], by: 'olga', at: 1 }
    const first = (): Held => {
      const held = bare({ name: 'Studio Nord', currency: 'GBP', zone: 'Europe/London' }, { id: 'iris', name: 'Iris Vale' })
      return { ...held, house: [{ ...held.house![0]!, guard: { on: true, leads: ['olga', 'gil'], keeper: 'olga' } }], person: [...held.person!, P('olga'), P('gil'), P('ann')], guard: [LIST, houseGuard, olgaGuard], incident: [annIncident, olgaIncident] }
    }
    const os = await serve({ keep: sqliteKeep(dir), first }); servers.push(os)
    const enter = async (who: string) => {
      const link = (await os.link(who)).split('/').at(-1)
      const res = await os.fetch(new Request('http://team.test/api/door', { method: 'POST', headers: { origin: 'http://team.test', 'content-type': 'application/json' }, body: JSON.stringify({ link }) }), '10.0.0.1')
      expect(res.status).toBe(200)
      return res.headers.get('set-cookie')!.split(';')[0]!
    }
    const iris = await enter('iris'), olga = await enter('olga'), gil = await enter('gil')
    const initial = await (await os.fetch(new Request('http://team.test/api/all', { headers: { cookie: olga } }), '10.0.0.1')).json() as { at: number; held: Held }
    expect(initial.held.guard?.map((one) => one.id).sort()).toEqual(['ann', 'house', 'olga'])
    expect(initial.held.incident?.map((one) => one.id).sort()).toEqual(['inc-ann', 'inc-olga'])

    const stream = await os.fetch(new Request(`http://team.test/api/follow?tab=t1&from=${initial.at}`, { headers: { cookie: olga } }), '10.0.0.1')
    const reader = stream.body!.pipeThrough(new TextDecoderStream()).getReader()
    let heard = ''
    const reading = (async () => { for (;;) { const { done, value } = await reader.read(); if (done) return; heard += value } })().catch(() => {})

    const was = os.box.one('house', 'house')!
    const change: Change = { id: 'c-guard', of: 'house', item: 'house', was, now: { ...was, guard: { on: true, leads: ['gil'], keeper: 'gil' } }, by: 'iris', at: Date.now() }
    const saved = await os.fetch(new Request('http://team.test/api/changes', { method: 'POST', headers: { origin: 'http://team.test', cookie: iris, 'content-type': 'application/json' }, body: JSON.stringify({ changes: [change] }) }), '10.0.0.1')
    expect(saved.status).toBe(200)
    await new Promise((done) => setTimeout(done, 250))
    await reader.cancel(); await reading

    // Olga must receive a full `event: all` refresh that drops ann's guard, house's guard, and inc-ann, while keeping her own.
    const match = /event: all\nid: \d+\ndata: (.+)\n/.exec(heard)
    expect(match, `expected event: all on SSE stream, got:\n${heard}`).toBeTruthy()
    const refreshed = JSON.parse(match![1]!) as Held
    expect(refreshed.guard?.map((one) => one.id)).toEqual(['olga'])
    expect(refreshed.incident?.map((one) => one.id)).toEqual(['inc-olga'])
    // Positive side: Gil (now keeper and lead) sees them all.
    const gilAll = (await (await os.fetch(new Request('http://team.test/api/all', { headers: { cookie: gil } }), '10.0.0.1')).json() as { held: Held }).held
    expect(gilAll.guard?.map((one) => one.id).sort()).toEqual(['ann', 'house', 'olga'])
    expect(gilAll.incident?.map((one) => one.id).sort()).toEqual(['inc-ann', 'inc-olga'])
  })
})
