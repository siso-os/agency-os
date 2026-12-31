// Somebody comes to work here, and somebody goes: what is ticked and by whom, whose move it is, what an invitation did, and that nobody who left gets in.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { asksFor } from '../workspace/src/asks.ts'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { onto, slim } from '../workspace/src/base/merge.ts'
import { newId, type Change, type Held, type Kind, type Kinds, type Order, type Person, type Role, type Stay, type StayStep, type Table, type Thread } from '../workspace/src/base/model.ts'
import { countMonth } from '../workspace/src/pay/run.ts'
import { linkState } from '../workspace/src/people/asking.ts'
import { comeBack, endOf, handOver, heapsOf, leaveDue, planLeave, suggest } from '../workspace/src/people/leaving.ts'
import { look } from '../workspace/src/people/seen.ts'
import { wrongStay, wrongTick } from '../workspace/src/people/stay-may.ts'
import { deedNow, doneIn, nextOf, standOf, waitsFor } from '../workspace/src/people/stay.ts'
import { addTeam, dropTeam, hasTeam, mineOf, setTeam, teamsOf } from '../workspace/src/base/teams.ts'
import { bringIn, opensWhat, stepsFor } from '../workspace/src/people/ways-in.ts'
import { shop } from '../workspace/src/sample/shop/open.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'
import { fits } from '../workspace/src/fields/values.ts'

const at = (moment: string) => Date.parse(`${moment}:00Z`), HOUR = 3_600_000, DAY = 24 * HOUR
const person = (id: string, more: Partial<Person> = {}): Person => ({ id, name: id, role: '', team: '', email: `${id}@team.test`, access: 'member', boss: 'ann', ...more })
const STEPS: StayStep[] = [{ id: 'link', words: 'Invite', whose: 'owner', sees: 'link' }, { id: 'in', words: 'Signs in', whose: 'them', sees: 'in', after: ['link'] }, { id: 'form', words: 'Form', whose: 'them', sees: 'form', after: ['in'], fill: [{ id: 'phone', words: 'Phone', ask: 'words' }, { id: 'account', words: 'Account', ask: 'words', hush: true }] }, { id: 'key', words: 'Key', whose: 'above' }, { id: 'read', words: 'Reads the rules', whose: 'them' }, { id: 'shift', words: 'First shift', whose: 'them', sees: 'shift', after: ['in'] }]
const stay = (id: string, more: Partial<Stay> = {}): Stay => ({ id, first: '2026-03-02', steps: STEPS, trail: [], by: 'ann', at: 1, ...more })
/** Ann owns it. Bo leads the counter, Cy and Di stand at it, Eve is new under Bo. */
const heldOf = (more: Partial<Held> = {}, house: Partial<Kinds['house']> = {}): Held => { const base = bare({ name: 'Team', zone: 'UTC' }, { id: 'ann', name: 'ann' }); return { ...base, person: [...base.person!, person('bo', { team: 'Counter', role: 'Lead' }), person('cy', { boss: 'bo', team: 'Counter', role: 'Assistant' }), person('di', { boss: 'bo', team: 'Counter', role: 'Assistant' }), person('eve', { boss: 'bo', team: 'Counter', role: 'Assistant' })], stay: [stay('eve')], ...more, house: [{ ...base.house![0]!, ...house }] } }
async function boxOf(held = heldOf(), me = 'ann') { const box = await Box.open(memorySource(held), () => held); box.me = me; return box }
const ticked = (one: Stay, step: string, by: string, did: 'done' | 'again' = 'done', why?: string): Stay => ({ ...one, trail: [...one.trail, deedNow(step, did, by, why)] })

describe('the steps of somebody new', () => {
  it('a step that waits says for which, and what somebody can do themselves goes first', async () => {
    const box = await boxOf(), eve = box.one('stay', 'eve')!
    expect(standOf(eve).find((one) => one.step.id === 'form')).toMatchObject({ is: 'held', held: [{ id: 'in' }] })
    expect(nextOf(box, eve)?.step.id).toBe('link'); expect(nextOf(box, eve, 'bo')?.step.id).toBe('key'); expect(nextOf(box, eve, 'eve')?.step.id).toBe('read')
    expect(waitsFor(box, eve, STEPS[0]!)).toEqual(['ann']); expect(waitsFor(box, eve, STEPS[3]!)).toContain('bo'); expect(waitsFor(box, eve, STEPS[4]!)).toEqual(['eve'])
  })
  it('two who tick at the same moment both keep their tick', async () => {
    const base = stay('eve'), one = ticked(base, 'key', 'bo'), other = ticked(base, 'read', 'eve'), from = slim(base, one)
    const both = onto<object>(from.was, from.now, other) as Stay
    expect(both.trail.map((deed) => deed.step).sort()).toEqual(['key', 'read'])
  })
  it('nobody ticks for somebody else’s part, says the system saw it, or does a step before its time', async () => {
    const box = await boxOf(), eve = box.one('stay', 'eve')!, wrong = (step: string, me: string, more = {}) => wrongTick(box, eve, { ...deedNow(step, 'done', me), ...more }, me)
    expect(wrong('key', 'bo')).toBeUndefined(); expect(wrong('read', 'eve')).toBeUndefined()
    expect(wrong('key', 'eve')).toBe('own'); expect(wrong('key', 'cy')).toBe('above'); expect(wrong('form', 'bo')).toBe('held'); expect(wrong('key', 'bo', { did: 'saw' })).toBe('server'); expect(wrong('key', 'bo', { by: 'ann' })).toBe('name')
  })
  it('opening it again asks why, and what was done stays written', async () => {
    const box = await boxOf(), done = ticked(box.one('stay', 'eve')!, 'key', 'bo')
    expect(wrongTick(box, done, deedNow('key', 'again', 'bo'), 'bo')).toBe('why'); expect(wrongTick(box, done, deedNow('key', 'again', 'bo', 'It was the wrong key'), 'bo')).toBeUndefined()
    const again = ticked(done, 'key', 'bo', 'again', 'It was the wrong key'); expect(standOf(again).find((one) => one.step.id === 'key')).toMatchObject({ is: 'next', back: { why: 'It was the wrong key' } })
    // An old tick is not taken out of the trail.
    const old = { ...done, trail: done.trail.map((one) => ({ ...one, at: Date.now() - 2 * HOUR })) }; expect(wrongStay(box, old, { ...old, trail: [] }, 'bo', false)).toBe('fixed'); expect(wrongStay(box, done, { ...done, trail: [] }, 'bo', false)).toBeUndefined()
  })
  it('what the system sees it ticks itself, in nobody’s name, one after the other', async () => {
    const box = await boxOf(heldOf({ stay: [stay('eve', { link: { by: 'ann', at: at('2026-02-20T09:00'), until: at('2026-02-27T09:00'), used: at('2026-02-21T09:00') }, answers: { phone: { value: '0123', by: 'eve', at: at('2026-02-21T09:05') }, account: { value: '12', by: 'eve', at: at('2026-02-21T09:05') } } })], shift: [{ id: 's', who: 'eve', start: at('2026-03-02T09:00'), end: at('2026-03-02T17:00') }] }))
    expect(look(box)).toBe(3); const now = box.one('stay', 'eve')!
    expect(now.trail.map((one) => [one.step, one.did, one.by])).toEqual([['link', 'saw', ''], ['in', 'saw', ''], ['shift', 'saw', '']])
    // An account of two figures is none.
    box.patch('stay', 'eve', { answers: { ...now.answers, account: { value: 'GB00 1234 5678', by: 'eve', at: Date.now() } } }); expect(look(box)).toBe(1); expect(look(box)).toBe(0)
  })
  it('a shift from before the first day is not the first one', async () => { const box = await boxOf(heldOf({ stay: [stay('eve', { steps: [STEPS[5]!].map((one) => ({ ...one, after: [] })) })], shift: [{ id: 's', who: 'eve', start: at('2026-02-27T09:00'), end: at('2026-02-27T17:00') }] })); expect(look(box)).toBe(0) })
})

describe('what somebody new starts with', () => {
  const ROLE: Role = { id: 'desk', name: 'Desk', icon: 'Store', order: 1, opens: ['orders'], parts: {}, tables: {}, by: 'ann', at: 1 }
  it('comes from the team, else from the house, and a role that is gone gives nothing', async () => {
    const box = await boxOf(heldOf({ role: [ROLE, { ...ROLE, id: 'till', name: 'Till' }] }, { joins: { roles: ['desk', 'lost'] }, teams: [{ id: 't', name: 'Counter', tone: 'ok', roles: ['till'] }] }))
    expect(bringIn(box, { name: 'Flo', team: 'Counter' }).roles).toEqual(['till']); expect(bringIn(box, { name: 'Gil' }).roles).toEqual(['desk'])
    expect(box.all('stay').find((one) => one.id !== 'eve')?.steps.length).toBe(stepsFor(box.one('house', 'house')!).length)
  })
  it('says in words what that opens, and warns only a house that has roles', async () => {
    const none = await boxOf(), some = await boxOf(heldOf({ role: [ROLE] })), eve = { access: 'member' as const }
    expect(opensWhat(none, eve, 'en')).toMatchObject({ open: false }); expect(opensWhat(some, eve, 'en')).toMatchObject({ open: true }); expect(opensWhat(some, { ...eve, roles: ['desk'] }, 'en').open).toBe(false); expect(opensWhat(some, { access: 'owner' }, 'vi').open).toBe(false)
  })
})

describe('teams', () => {
  it('are there before anybody writes them down, and a new name goes with everybody in it', async () => {
    const box = await boxOf(); expect(teamsOf(box).map((one) => one.name)).toEqual(['Counter'])
    expect(setTeam(box, teamsOf(box)[0]!, { name: 'Front', lead: 'bo', tone: 'warn' })).toBe(true); expect(box.one('person', 'cy')!.team).toBe('Front'); expect(teamsOf(box)).toHaveLength(1)
    expect(addTeam(box, 'front')).toBe(false); expect(addTeam(box, 'Back')).toBe(true); expect(setTeam(box, teamsOf(box)[1]!, { name: 'Front' })).toBe(false)
    dropTeam(box, teamsOf(box)[0]!); expect(box.one('person', 'cy')!.team).toBe('')
  })
  it('“my team” is whoever I lead and whoever stands beside me, and no question where it is everybody', async () => {
    const box = await boxOf(heldOf({}, { teams: [{ id: 't', name: 'Counter', tone: 'ok', lead: 'ann' }] })); expect([...mineOf(box, 'cy')].sort()).toEqual(['bo', 'cy', 'di', 'eve']); expect(mineOf(box, 'ann').has('cy')).toBe(true)
    expect(hasTeam(box, 'cy')).toBe(true); expect(hasTeam(box, 'ann')).toBe(false)
  })
})

const TASKS: Table = { id: 'tasks', name: 'Tasks', one: 'task', icon: 'Table2', order: 1, by: 'ann', at: 0, views: [], fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'who', name: 'Who', type: 'person' }] }
const task = (id: string, who: string) => ({ id, table: 'tasks', order: 1, values: { name: id, who }, by: 'ann', at: 1, made: 1 })
const order = (id: string, whose: string): Order => ({ id, number: id, who: 'Quay', lines: [], state: 'new', currency: 'GBP', whose, by: 'ann', at: 1, made: 1 }) as unknown as Order
const thread = (id: string, whose: string): Thread => ({ id, who: { name: id }, state: 'open', whose, at: 1 }) as unknown as Thread
const FULL = (): Held => heldOf({ table: [TASKS], row: [task('a', 'cy'), task('b', 'cy'), task('c', 'di')], order: [order('o', 'cy')], thread: [thread('t', 'cy')], gate: [{ id: 'g', on: 'order', does: 'new', tests: [], who: ['cy'], by: 'ann', at: 1 } as never], terms: ['cy', 'di'].map((who) => ({ id: `t-${who}`, who, from: '2026-01-01', is: 'month', cents: 310_000, by: 'ann', at: 1 }) as never) })

describe('somebody leaves', () => {
  it('everything on them has somebody to go to: work to whoever does the same and has least, the rest to whoever is above', async () => {
    const box = await boxOf(FULL()), heaps = heapsOf(box, 'cy'), to = (id: string) => suggest(box, 'cy', heaps.find((one) => one.id === id)!)
    expect(heaps.map((one) => one.id)).toEqual(expect.arrayContaining(['rows tasks', 'orders', 'customers', 'yes']))
    expect(to('rows tasks')).toEqual({ to: 'eve', same: true }); expect(to('yes')).toEqual({ to: 'bo' })
    handOver(box, 'cy', Object.fromEntries(heaps.map((one) => [one.id, suggest(box, 'cy', one).to])))
    expect(heapsOf(box, 'cy')).toEqual([]); expect(box.one('row', 'a')!.values.who).toEqual(['eve']); expect(box.one('gate', 'g')!.who).toEqual(['bo']); expect(box.one('order', 'o')!.whose).toBe('di')
    box.undo(); expect(box.one('person', 'cy')!.left).toBeUndefined(); expect(box.one('order', 'o')!.whose).toBe('cy')
  })
  it('a planned last day changes nothing until it is over, then all of it at once, and pay ends with that day', async () => {
    const box = await boxOf(FULL()); planLeave(box, 'cy', '2026-03-10', { 'rows tasks': 'di' })
    expect(leaveDue(box, at('2026-03-10T20:00'))).toBe(0); expect(leaveDue(box, at('2026-03-11T00:00'))).toBe(1); expect(box.one('person', 'cy')!.left).toBe(endOf(box, '2026-03-10')); expect(box.one('row', 'a')!.values.who).toEqual(['di']); expect(box.one('stay', 'cy')!.leaves).toBeUndefined()
    expect(leaveDue(box, at('2026-03-12T00:00'))).toBe(0)
    const due = (month: string) => countMonth(box, month, [], at('2026-06-01T00:00')).lines.find((one) => one.who === 'cy')?.due ?? 0; expect(due('2026-03')).toBe(100_000); expect(due('2026-04')).toBe(0)
  })
  it('the only owner stays, whatever was planned', async () => { const box = await boxOf(); planLeave(box, 'ann', '2026-03-10', {}); expect(leaveDue(box, at('2026-04-01T00:00'))).toBe(0); expect(box.one('person', 'ann')!.left).toBeUndefined() })
  it('whoever comes back finds their history, is paid nothing for the days between, and does the first steps again', async () => {
    const box = await boxOf({ ...FULL(), stay: [ticked(stay('cy'), 'key', 'bo')] }); planLeave(box, 'cy', '2026-03-10', {}); leaveDue(box, at('2026-03-11T00:00')); comeBack(box, 'cy', '2026-03-21', 'Back again', at('2026-03-20T09:00'))
    expect(box.one('person', 'cy')).toMatchObject({ gaps: [{ from: '2026-03-11', until: '2026-03-20' }] }); expect(box.one('person', 'cy')!.left).toBeUndefined()
    expect(countMonth(box, '2026-03', [], at('2026-06-01T00:00')).lines.find((one) => one.who === 'cy')?.due).toBe(210_000)
    const after = box.one('stay', 'cy')!; expect(after.trail).toHaveLength(2); expect(standOf(after).find((one) => one.step.id === 'key')).toMatchObject({ is: 'next', back: { why: 'Back again' } })
  })
})

describe('on Home', () => {
  it('each finds the one step that is theirs, and nobody finds somebody else’s', async () => {
    const box = await boxOf(heldOf({ stay: [ticked(ticked(stay('eve'), 'link', 'ann'), 'in', 'eve')] })), of = (me: string) => { box.me = me; return asksFor('en').people(box).map((one) => [one.title, one.by]) }
    expect(of('eve')).toEqual([['Form', undefined]]); expect(of('bo')).toEqual([['Key', 'eve']]); expect(of('di')).toEqual([])
  })
  it('an owner says yes or no to who asks to come in; the others are not asked', async () => {
    const box = await boxOf(heldOf({ stay: [{ id: 'new', steps: [], trail: [], asks: { name: 'Fay', email: 'fay@team.test', at: 1 }, by: 'new', at: 1 }] })); box.me = 'bo'; expect(asksFor('en').people(box)).toEqual([])
    box.me = 'ann'; const [ask] = asksFor('en').people(box); ask!.yes!.run(); expect(box.one('person', 'new')).toMatchObject({ name: 'Fay', access: 'member', boss: 'ann' }); expect(box.one('stay', 'new')!.asks).toBeUndefined()
  })
})
describe('the made-up shop', () => {
  it('has somebody half way in, somebody who left with their pay cut at that day, and teams with a lead', async () => {
    const now = new Date(2026, 5, 16, 15, 20).getTime(), held = await shop({ now }), box = await boxOf(held, held.person!.find((one) => one.access === 'owner' && !one.agent)!.id), nell = box.one('stay', 'nell')!, jory = box.one('person', 'jory')!
    expect([doneIn(nell), nell.steps.length]).toEqual([4, 9]); expect(nell.steps.some((one) => one.sees === 'course')).toBe(true); expect(nell.first! > '2026-06-16').toBe(true); expect(jory.left! < now).toBe(true)
    // The hours of the last month end at the last day, so there are fewer of them than in the month before.
    const hours = held.payrun!.map((run) => run.lines.find((one) => one.who === 'jory')!.parts.find((one) => one.is === 'hours')!.n!); expect(hours[1]).toBeGreaterThan(0); expect(hours[1]).toBeLessThan(hours[0]! * .75)
    expect(heapsOf(box, 'jory')).toEqual([]); const teams = teamsOf(box); expect(teams.length).toBeGreaterThan(2); expect(teams.every((one) => one.lead && box.one('person', one.lead))).toBe(true)
  })
  it('a list can be looked at “my team”', async () => {
    const box = await boxOf(), table = { id: 't', name: 'T', one: 't', fields: [{ id: 'who', name: 'Who', type: 'person' }], views: [], order: 0, by: 'ann', at: 0 } as unknown as Table, row = (who: string) => ({ id: who, table: 't', order: 0, by: '', at: 0, made: 0, values: { who: [who] } })
    box.me = 'cy'; expect(['ann', 'bo', 'cy', 'di'].filter((who) => fits(box, table, row(who), [{ field: 'who', is: 'team' }]))).toEqual(['bo', 'cy', 'di'])
  })
})
describe('on a server', () => {
  const AT = 'http://team.test', folders: string[] = [], opened: Served[] = []
  afterEach(async () => { vi.restoreAllMocks(); for (const os of opened.splice(0)) await os.close().catch(() => {}); for (const one of folders.splice(0)) rmSync(one, { recursive: true, force: true }) })
  async function open(held = heldOf()) { const data = mkdtempSync(join(tmpdir(), 'os-joiners-')); folders.push(data); const os = await serve({ keep: sqliteKeep(data), first: () => held }); opened.push(os); return os }
  class Browser {
    cookie = ''; readonly os: Served; readonly from: string
    constructor(os: Served, from = '10.0.0.1') { this.os = os; this.from = from }
    async ask(method: string, path: string, body?: unknown) { const answer = await this.os.fetch(new Request(`${AT}/api${path}`, { method, headers: { ...(method === 'GET' ? {} : { origin: AT }), ...(this.cookie ? { cookie: this.cookie } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) }), this.from), set = answer.headers.get('set-cookie'); if (set) this.cookie = set.split(';')[0]!; return { status: answer.status, said: (await answer.json().catch(() => null)) as Record<string, never> } }
    put = (...changes: Change[]) => this.ask('POST', '/changes', { changes })
    async held() { return (await this.ask('GET', '/all')).said.held as unknown as Held }
  }
  const enter = async (os: Served, who: string) => { const one = new Browser(os), link = (await os.link(who)).split('/').at(-1); expect((await one.ask('POST', '/door', { link })).status).toBe(200); return one }
  const edit = <K extends Kind>(of: K, was: Kinds[K] | null, now: Kinds[K] | null): Change => ({ id: newId(), of, item: (now ?? was)!.id, was, now, by: 'x', at: 1 })
  const invite = async (ann: Browser, person: string) => String((await ann.ask('POST', '/invite', { person })).said.link).split('/').at(-1)!

  it('an invitation is sent, opened and used, and each of it is written down by the server alone', async () => {
    const os = await open(), ann = await enter(os, 'ann'), one = () => os.box.one('stay', 'eve')!, old = await invite(ann, 'eve'), link = await invite(ann, 'eve'), eve = new Browser(os)
    expect(linkState(one().link)).toBe('sent'); expect((await eve.ask('POST', '/door/look', { link: old })).status).toBe(410); expect(linkState(one().link)).toBe('sent')
    await eve.ask('POST', '/door/look', { link }); expect(linkState(one().link)).toBe('opened'); expect((await eve.ask('POST', '/door', { link })).status).toBe(200); expect(linkState(one().link)).toBe('used')
    expect(standOf(one()).filter((each) => each.is === 'done').map((each) => [each.step.id, each.done!.did])).toEqual([['link', 'saw'], ['in', 'saw']])
    expect((await ann.put(edit('stay', one(), { ...one(), link: { ...one().link!, off: 5 } }))).status).toBe(403)
    expect(linkState({ by: 'ann', at: 1, until: 2 })).toBe('over')
  })
  it('called back, it opens nothing, and only an owner calls it back', async () => {
    const os = await open(), ann = await enter(os, 'ann'), bo = await enter(os, 'bo'), link = await invite(ann, 'eve'); expect((await bo.ask('DELETE', '/invite/eve')).status).toBe(403)
    expect((await ann.ask('DELETE', '/invite/eve')).status).toBe(200); expect((await new Browser(os).ask('POST', '/door', { link })).status).toBe(410); expect(linkState(os.box.one('stay', 'eve')!.link)).toBe('off')
  })
  it('who asks to come in waits for an owner, and comes in by the same link after the yes', async () => {
    const os = await open(heldOf({}, { joins: { open: { key: 'k'.repeat(24), by: 'ann', at: 1 } } })), ann = await enter(os, 'ann'), bo = await enter(os, 'bo'), flo = new Browser(os, '192.0.2.9')
    expect((await flo.ask('POST', '/door/look', { link: 'k'.repeat(24) })).said).toMatchObject({ asks: true }); expect((await flo.ask('POST', '/door/ask', { key: 'k'.repeat(23) + 'x', name: 'Flo', email: 'flo@team.test' })).status).toBe(410); expect((await flo.ask('POST', '/door/ask', { key: 'k'.repeat(24), name: 'Flo', email: 'flo' })).status).toBe(400)
    const link = String((await flo.ask('POST', '/door/ask', { key: 'k'.repeat(24), name: 'Flo', email: 'flo@team.test' })).said.link), asks = os.box.all('stay').find((one) => one.asks)!
    expect(flo.cookie).toBe(''); expect((await flo.ask('POST', '/door/look', { link })).said).toMatchObject({ waits: true }); expect((await flo.ask('POST', '/door', { link })).status).toBe(410); expect(os.box.all('person').some((one) => one.name === 'Flo')).toBe(false)
    expect((await bo.held()).stay!.map((one) => one.id)).toEqual(['eve']); expect((await bo.held()).house![0]!.joins?.open).toBeUndefined(); expect((await ann.held()).notice!.some((one) => one.words.includes('Flo'))).toBe(true)
    expect((await bo.put(edit('person', null, person(asks.id, { name: 'Flo', boss: undefined })))).status).toBe(403)
    expect((await ann.put(edit('person', null, person(asks.id, { name: 'Flo', boss: undefined })), edit('stay', asks, { ...asks, asks: undefined, steps: STEPS }))).status).toBe(200)
    expect((await flo.ask('POST', '/door', { link })).said).toMatchObject({ who: asks.id }); expect(linkState(os.box.one('stay', asks.id)!.link)).toBe('used')
  })
  it('one address does not fill the house with names', async () => {
    const os = await open(heldOf({}, { joins: { open: { key: 'k'.repeat(24), by: 'ann', at: 1 } } })), flo = new Browser(os, '192.0.2.9'), said: number[] = []; for (let n = 0; n < 22; n += 1) said.push((await flo.ask('POST', '/door/ask', { key: 'k'.repeat(24), name: `Flo ${n}`, email: 'flo@team.test' })).status)
    expect(said.slice(0, 20)).toEqual(Array(20).fill(200)); expect(said.slice(20)).toEqual([429, 429])
    // Somebody there who has a link of their own still comes in.
    expect((await new Browser(os, '192.0.2.9').ask('POST', '/door', { link: (await os.link('eve')).split('/').at(-1) })).status).toBe(200)
  })
  it('letting people in by themselves needs a role they start with, whatever the switch says', async () => {
    const joins = { roles: ['desk'], open: { key: 'k'.repeat(24), by: 'ann', at: 1, free: true as const } }, role = { id: 'desk', name: 'Desk', icon: 'Store', order: 1, opens: ['orders'], parts: {}, tables: {}, by: 'ann', at: 1 } satisfies Role
    for (const [held, comes] of [[heldOf({}, { joins }), false], [heldOf({ role: [role] }, { joins }), true]] as const) { const os = await open(held), flo = new Browser(os), link = (await flo.ask('POST', '/door/ask', { key: 'k'.repeat(24), name: 'Flo', email: 'flo@team.test' })).said.link; expect((await flo.ask('POST', '/door', { link })).status).toBe(comes ? 200 : 410); expect(os.box.all('person').find((one) => one.name === 'Flo')?.roles).toEqual(comes ? ['desk'] : undefined) }
  })
  it('whose last day is over is signed out by the clock, without anybody pressing anything', async () => {
    const os = await open({ ...FULL(), stay: [] }), ann = await enter(os, 'ann'), cy = await enter(os, 'cy'), today = new Date().toISOString().slice(0, 10)
    expect((await ann.put(edit('stay', null, { id: 'cy', steps: [], trail: [], leaves: { on: today, to: { 'rows tasks': 'di' }, by: 'ann', at: Date.now() }, by: 'ann', at: Date.now() }))).status).toBe(200)
    expect((await cy.held()).stay!.find((one) => one.id === 'cy')?.leaves).toBeUndefined(); const link = await invite(ann, 'cy')
    const now = Date.now(); vi.spyOn(Date, 'now').mockReturnValue(now + DAY); await ann.ask('POST', '/jobs/stays')
    expect(os.box.one('person', 'cy')!.left).toBeTruthy(); expect(os.box.one('row', 'a')!.values.who).toEqual(['di']); expect((await cy.ask('GET', '/all')).status).toBe(401); expect((await new Browser(os).ask('POST', '/door', { link })).status).toBe(403)
  })
  it('the account is for them and whoever pays, not for whoever is above them', async () => {
    const os = await open(heldOf({ stay: [stay('eve', { answers: { phone: { value: '0123', by: 'eve', at: 1 } } })] })), eve = await enter(os, 'eve'), bo = await enter(os, 'bo'), ann = await enter(os, 'ann'), cy = await enter(os, 'cy'), was = os.box.one('stay', 'eve')!
    expect((await eve.put(edit('stay', was, { ...was, answers: { ...was.answers, account: { value: 'GB00 1234 5678', by: 'eve', at: 2 } } }))).status).toBe(200)
    const seen = async (one: Browser) => Object.keys((await one.held()).stay!.find((each) => each.id === 'eve')?.answers ?? {}).sort(); expect(await seen(ann)).toEqual(['account', 'phone']); expect(await seen(eve)).toEqual(['account', 'phone']); expect(await seen(bo)).toEqual(['phone']); expect(await seen(cy)).toEqual([])
    // Whoever cannot read it neither overwrites it nor takes its cover off, and ticks their own step all the same.
    const now = os.box.one('stay', 'eve')!, his = { ...now, answers: { phone: now.answers!.phone! } }; expect((await bo.put(edit('stay', his, { ...his, answers: { ...his.answers, account: { value: 'mine now', by: 'bo', at: 3 } } }))).status).toBe(403)
    expect((await bo.put(edit('stay', his, { ...his, steps: his.steps.map((one) => ({ ...one, fill: one.fill?.map(({ hush: _hush, ...rest }) => rest) })) }))).status).toBe(403); expect((await bo.put(edit('stay', his, ticked(his, 'key', 'bo')))).status).toBe(200); expect(os.box.one('stay', 'eve')!.answers!.account!.value).toBe('GB00 1234 5678')
  })
})
