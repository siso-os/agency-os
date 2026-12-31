// @vitest-environment jsdom
// Who is here, and where: what each may know of it, what a page does with it, and where an agent stands after a tool.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { newId, type Air, type Change, type Held, type Person, type Place, type Spot } from '../workspace/src/base/model.ts'
import { whereIs } from '../workspace/src/hands/where.ts'
import { Live, huesOf, liveOf, thingAt, together } from '../workspace/src/live/live.ts'
import { pretend } from '../workspace/src/live/pretend.ts'
import { bare } from '../workspace/src/bare.ts'
import { sample } from '../workspace/src/sample.ts'
import { openAir, readPlace, spotFor } from '../workspace/src/server/air.ts'

afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); location.hash = '' })
const PERSON = (id: string, part: Partial<Person> = {}): Person => ({ id, name: id, role: '', team: '', email: '', access: 'member', ...part })
const team = (): Held => { const held = bare({ name: 'Team' }, { id: 'ann', name: 'Ann' }); return { ...held, person: [...held.person!, PERSON('bob'), PERSON('cy'), PERSON('gus', { access: 'guest' }), PERSON('scout', { agent: true, boss: 'ann' })], room: [{ id: 'pair', name: '', kind: 'direct', people: ['bob', 'cy'], order: 1, read: {} }, { id: 'hall', name: 'Hall', kind: 'room', people: ['ann'], order: 2, read: {} }], table: [{ id: 'jobs', name: 'Jobs', one: 'Job', icon: 'Table2', order: 1, by: 'ann', at: 1, views: [], fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'state', name: 'State', type: 'text' }] }], row: [{ id: 'roof', table: 'jobs', order: 1, values: { name: 'Roof' }, by: 'ann', at: 1, made: 1 }] } }
const spot = (who: string, part: Partial<Spot> = {}): Spot => ({ who, tab: `${who}-tab`, path: 'home', at: Date.now(), ...part })
function hand() { let run: (all: Spot[]) => void = () => {}; const said: Place[] = [], air: Air = { say: (one) => { said.push(one) }, hear(hears) { run = hears; return () => {} } }; return { air, said, tell: (...all: Spot[]) => run(all) } }

describe('what one may know of another', () => {
  const box = new Box(memorySource(), team())
  it('a page you may open, whole; one you may not, only that they are in', () => {
    expect(spotFor(box, 'ann', spot('bob', { path: 'tables/jobs', of: 'table', item: 'jobs', on: 'roof/state', does: 'writes' }))).toMatchObject({ path: 'tables/jobs', on: 'roof/state', does: 'writes' })
    const pair = spotFor(box, 'ann', spot('bob', { path: 'talk/pair', of: 'room', item: 'pair', on: 'write', does: 'writes' }))
    expect(pair).toEqual({ who: 'bob', tab: 'bob-tab', at: expect.any(Number), path: '' })
    expect(spotFor(box, 'cy', spot('bob', { path: 'talk/pair', of: 'room', item: 'pair' }))?.path).toBe('talk/pair')
  })
  it('never an address that nobody could check, and never yourself', () => {
    expect(spotFor(box, 'ann', spot('bob', { path: 'money/bill-of-somebody' }))?.path).toBe('money')
    expect(spotFor(box, 'ann', spot('bob', { path: 'docs/gone', of: 'doc', item: 'gone' }))?.path).toBe('')
    expect(spotFor(box, 'ann', spot('ann'))).toBeNull(); expect(spotFor(box, 'ann', spot('stranger'))).toBeNull()
  })
  it('a row that is not there is left out, the table is not', () => { expect(spotFor(box, 'ann', spot('bob', { path: 'tables/jobs/row/no', of: 'table', item: 'jobs', on: 'no/' }))).toEqual({ who: 'bob', tab: 'bob-tab', at: expect.any(Number), path: 'tables/jobs', of: 'table', item: 'jobs' }) })
  it('reads only what is a place', () => {
    expect(readPlace({ path: 'docs/a', of: 'doc', item: 'a', on: 'b/3', does: 'writes', who: 'ann' })).toEqual({ path: 'docs/a', of: 'doc', item: 'a', on: 'b/3', does: 'writes' })
    expect(readPlace({ path: 'x'.repeat(400) })).toBeNull(); expect(readPlace({})).toBeNull(); expect(readPlace({ path: 'home', of: 'nonsense', item: 'a', does: 'dances' })).toEqual({ path: 'home' })
  })
  it('a window that shuts is gone after a moment, one that reloads is not, and an agent stays a while', () => {
    vi.useFakeTimers()
    const heard: Spot[][] = [], ann = { who: 'ann', tab: 'a', here: (all: Spot[]) => { heard.push(all) } }, bob = { who: 'bob', tab: 'b' }, ears = new Set<{ who: string; tab?: string; here?(all: Spot[]): void }>([ann, bob]), air = openAir(box, ears), now = () => heard.at(-1)!.map((one) => one.who)
    air.say('bob', 'b', { path: 'home' }); air.say('scout', null, { path: 'tables/jobs', of: 'table', item: 'jobs' }); vi.advanceTimersByTime(200); expect(now()).toEqual(['bob', 'scout'])
    ears.delete(bob); air.look(); vi.advanceTimersByTime(1_000); ears.add({ who: 'bob', tab: 'b' }); air.look(); vi.advanceTimersByTime(8_000); expect(now()).toEqual(['bob', 'scout'])
    for (const one of ears) if (one.who === 'bob') ears.delete(one)
    air.look(); vi.advanceTimersByTime(8_000); expect(now()).toEqual(['scout'])
    vi.advanceTimersByTime(60_000); expect(now()).toEqual([])
  })
})

describe('a page and those who are here', () => {
  it('knows what an address opens', () => {
    const box = new Box(memorySource(), team())
    expect(thingAt(box, ['tables', 'jobs', 'row', 'roof'])).toEqual({ of: 'table', item: 'jobs', on: 'roof/' }); expect(thingAt(box, ['talk', 'pair'])).toEqual({ of: 'room', item: 'pair' }); expect(thingAt(box, ['docs', 'none'])).toEqual({}); expect(thingAt(box, ['home'])).toEqual({})
    expect(together({ path: 'tables/jobs', of: 'table', item: 'jobs' }, { path: 'tables/jobs/board', of: 'table', item: 'jobs' })).toBe(true); expect(together({ path: '' }, { path: '' })).toBe(false)
  })
  it('two windows of one person are one, where they did something last', () => {
    const box = new Box(memorySource(), team()), { air, tell } = hand(), live = new Live(box); live.breathe(air)
    tell(spot('bob', { tab: '1', path: 'home', at: 1 }), spot('bob', { tab: '2', path: 'files', at: 2 }), spot('ann', { tab: '3' }), spot('nobody'))
    expect(live.spots.map((one) => [one.who, one.path])).toEqual([['bob', 'files']])
  })
  it('says where it is, not more often than somebody can follow', () => {
    vi.useFakeTimers(); const { air, said } = hand(), live = new Live(new Box(memorySource(), team())); live.breathe(air)
    for (let n = 0; n < 50; n++) live.say({ path: 'tables/jobs', of: 'table', item: 'jobs', on: `roof/${n}` })
    vi.advanceTimersByTime(1_000); expect(said).toEqual([{ path: 'tables/jobs', of: 'table', item: 'jobs', on: 'roof/49' }])
    live.say({ on: 'roof/49' }); vi.advanceTimersByTime(1_000); expect(said).toHaveLength(1)
  })
  it('goes where they go, until you go somewhere yourself or they leave', () => {
    const { air, tell } = hand(), live = new Live(new Box(memorySource(), team())); live.breathe(air)
    tell(spot('scout', { path: 'tables/jobs' })); live.follow('scout'); expect(location.hash).toBe('#/tables/jobs')
    tell(spot('scout', { path: 'docs/plan' })); expect(location.hash).toBe('#/docs/plan'); live.moved(); expect(live.with).toBe('scout')
    location.hash = '#/files'; live.moved(); expect(live.with).toBeNull(); tell(spot('scout', { path: 'home' })); expect(location.hash).toBe('#/files')
    live.follow('scout'); tell(); expect(live.with).toBeNull()
  })
  it('lights up what others wrote: the field, one line after the other, and not for long', () => {
    vi.useFakeTimers(); const box = new Box(memorySource(), team()), live = liveOf(box), row = box.one('row', 'roof')!
    const write = (by: string, values: Record<string, unknown>): Change => ({ id: newId(), of: 'row', item: 'roof', was: box.one('row', 'roof')!, now: { ...row, values: { ...row.values, ...values } }, by, at: Date.now() })
    box.hear([write('scout', { state: 'done' }), { id: newId(), of: 'row', item: 'wall', was: null, now: { ...row, id: 'wall' }, by: 'scout', at: 1 }])
    expect([...live.glows.keys()].sort()).toEqual(['row/roof', 'row/roof/state', 'row/wall', 'row/wall/name']); expect(live.glows.get('row/roof')).toMatchObject({ who: 'scout', turn: 0, made: false }); expect(live.glows.get('row/wall')).toMatchObject({ turn: 1, made: true })
    vi.advanceTimersByTime(10_000); expect(live.glows.size).toBe(0)
    box.patch('row', 'roof', { values: { name: 'mine' } }); expect(live.glows.size).toBe(0)
  })
  it('everybody has a colour of their own', () => { const hues = [...huesOf(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map((id) => PERSON(id))).values()].sort((a, z) => a - z); for (const [n, one] of hues.entries()) if (n) expect(one - hues[n - 1]!).toBeGreaterThan(20) })
})

describe('where an agent stands', () => {
  const box = new Box(memorySource(), team()); box.me = 'scout'
  const call = (name: string, given: Record<string, unknown>) => ({ method: 'tools/call', params: { name, arguments: given } })
  it('at what it wrote last, at what it opened, or at the front door', () => {
    const row = box.one('row', 'roof')!, step: Change[] = [{ id: '1', of: 'row', item: 'roof', was: row, now: { ...row, values: { ...row.values, state: 'done' } }, by: 'scout', at: 1 }, { id: '2', of: 'notice', item: 'n', was: null, now: { id: 'n', to: 'ann', by: 'scout', at: 1, words: '' }, by: 'scout', at: 1 }]
    expect(whereIs(box, call('put_rows', { table: 'Jobs' }), step)).toEqual({ path: 'tables/jobs', of: 'table', item: 'jobs', on: 'roof/state', does: 'writes' })
    expect(whereIs(box, call('open', { what: 'row/roof' }), [])).toEqual({ path: 'tables/jobs', of: 'table', item: 'jobs', on: 'roof/' })
    expect(whereIs(box, call('rows', { table: 'jobs' }), [])).toMatchObject({ path: 'tables/jobs' }); expect(whereIs(box, call('rows', { table: 'unicorns' }), [])).toBeNull()
    expect(whereIs(box, call('look', {}), [])).toEqual({ path: 'home' }); expect(whereIs(box, { method: 'tools/list' }, [])).toBeNull(); expect(whereIs(box, null, [])).toBeNull()
  })
})

describe('the made-up company', () => {
  it('works while you look: an agent fills the empty column, a page gets a line, a room gets an answer', async () => {
    vi.useFakeTimers(); const box = new Box(memorySource(), await sample({})), live = liveOf(box); live.breathe(pretend(box))
    vi.advanceTimersByTime(4_000); await Promise.resolve(); expect(live.spots.length).toBeGreaterThan(3)
    const empty = () => box.all('row').filter((one) => one.table === 'tasks' && !one.values.rank).length, before = empty(), pages = box.one('doc', 'plan')!.body.length, said = box.all('message').length
    live.say({ path: 'tables/tasks/all', of: 'table', item: 'tasks' }); await vi.advanceTimersByTimeAsync(9_000); expect(empty()).toBeLessThan(before - 2); expect(live.spots.find((one) => one.who === 'scout')).toMatchObject({ item: 'tasks' })
    live.say({ path: 'docs/plan', of: 'doc', item: 'plan' }); await vi.advanceTimersByTimeAsync(12_000); expect(box.one('doc', 'plan')!.body.length).toBe(pages + 1); expect(JSON.stringify(box.one('doc', 'plan')!.body)).toContain('Thursday evening.')
    live.say({ path: 'talk/work', of: 'room', item: 'work' }); await vi.advanceTimersByTimeAsync(3_400); expect(live.spots.some((one) => one.does === 'writes' && one.on === 'write')).toBe(true); await vi.advanceTimersByTimeAsync(9_000); expect(box.all('message').length).toBe(said + 2)
    const cards = box.all('card').length
    live.say({ path: 'numbers', on: undefined, does: undefined, ...thingAt(box, ['numbers']) }); expect(live.mine).toMatchObject({ of: 'panel', item: 'first' }); await vi.advanceTimersByTimeAsync(5_000); expect(box.all('card').length).toBe(cards + 1); expect(live.glows.get(`card/${box.all('card').find((one) => one.by === 'scout')!.id}`)?.made).toBe(true)
  })
  it('an agent you go with goes on', async () => {
    vi.useFakeTimers(); const box = new Box(memorySource(), await sample({})), live = liveOf(box); live.breathe(pretend(box)); await vi.advanceTimersByTimeAsync(3_000)
    live.follow('scout'); const been = new Set<string>()
    for (let n = 0; n < 60; n++) { const [module, id] = location.hash.replace('#/', '').split('/'); been.add(`${module}/${id}`); live.say({ path: location.hash.replace('#/', ''), of: undefined, item: undefined, ...thingAt(box, [module!, id!]) }); await vi.advanceTimersByTimeAsync(1_000) }
    expect(been.size).toBeGreaterThan(2)
  })
})
