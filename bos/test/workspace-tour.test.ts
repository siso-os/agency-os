// The guided tour follows real pages available to this person and remembers the last destination.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { modulesFor } from '../workspace/src/all.tsx'
import { bare } from '../workspace/src/bare.ts'
import type { Doc, Held, Person } from '../workspace/src/base/model.ts'
import { shop } from '../workspace/src/sample/shop/open.ts'
import { sample } from '../workspace/src/sample.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'
import { dayKey } from '../workspace/src/fields/values.ts'
import { TOLD } from '../workspace/src/tour/say.ts'
import { places } from '../workspace/src/tour/places.ts'
import { advance, resumeAt, MOST, PLACES, isNew, sellsHere, stopsOf, toReadOf, wantedBy } from '../workspace/src/tour/tour.ts'

const NOW = Date.UTC(2026, 10, 20, 9), DAY = 86_400_000
const person = (id: string, more: Partial<Person> = {}): Person => ({ id, name: id, role: '', team: 'Shop', email: `${id}@team.test`, access: 'member', ...more })
const all = (id: string) => PLACES.includes(id), some = (...ids: string[]) => (id: string) => ids.includes(id)
const asked = (has: (id: string) => boolean, toRead = 0, report = false) => ({ has, toRead, report })

describe('whose first day it is', () => {
  it('somebody new, once', () => expect([isNew(person('a'), NOW), isNew(person('a', { toured: 5 }), NOW)]).toEqual([true, false]))
  it('not somebody who was here before it', () => expect([1, 14, 15, 400].map((days) => isNew(person('a', { since: dayKey(NOW - days * DAY) }), NOW))).toEqual([true, true, false, false]))
  it('nor an agent, a guest or whoever left', () => expect([{ agent: true }, { access: 'guest' as const }, { left: 3 }].map((more) => isNew(person('a', more), NOW))).toEqual([false, false, false]))
})
describe('what it shows', () => {
  const role = { roles: ['r'] }
  it('without a role, the counter where their team stands at it, and else what everybody needs', () => {
    const people = [person('a'), person('b'), person('c', { team: 'Office' })], drawers = [{ by: 'b' }], of = (me: Person) => wantedBy(me, { ...asked(all), sells: sellsHere(drawers, people, me) }).filter(one => one !== 'home' && one !== 'day').slice(0, 2)
    expect([of(people[0]!), of(people[2]!)]).toEqual([['till', 'customers'], ['calendar', 'talk']])
  })
  it('begins with what somebody does here', () => {
    const first = (me: Person, has: (id: string) => boolean) => wantedBy(me, asked(has)).filter(one => one !== 'home' && one !== 'day').slice(0, 2)
    expect([first(person('a', role), some('till', 'orders', 'day')), first(person('b', role), some('buying', 'orders', 'day')), first(person('c', role), some('money', 'files')), first(person('d', { access: 'owner' }), all)]).toEqual([['till', 'orders'], ['buying', 'orders'], ['money', 'files'], ['yes', 'inbox']])
  })
  it('guides only when there are some to read, and the report only when it is waited for', () => {
    expect([wantedBy(person('a'), asked(all)), wantedBy(person('a'), asked(all, 2, true))].map((list) => ['ways', 'daily'].filter((one) => list.includes(one)))).toEqual([[], ['ways', 'daily']])
    const guide = (id: string, more: Partial<Doc>): Doc => ({ id, parent: null, order: 1, title: id, body: [], by: 'z', at: 10, made: 1, way: '', must: 10, ...more })
    expect(toReadOf([guide('1', {}), guide('2', { way: 'Store' }), guide('3', { seen: { a: 20 } }), guide('4', { only: ['z'] }), guide('5', { bin: 4 })], person('a'))).toBe(1)
  })
  it('chooses ten distinct destinations in role order even if the business pins one twice', () => {
    const wanted = wantedBy(person('a', role), { ...asked(all, 2, true), front: ['orders', 'orders', 'till'] })
    const ids = stopsOf(wanted)
    expect(MOST).toBe(10)
    expect(ids).toEqual(['home', 'day', 'till', 'money', 'ways', 'daily', 'orders', 'buying', 'inbox', 'customers'])
  })
  it('leaves out forbidden pins and anything that would pad a short tour', () => {
    const wanted = wantedBy(person('a', role), { ...asked(some('day', 'home', 'orders', 'ways', 'daily')), front: ['money', 'orders', 'ways', 'daily'] })
    expect(wanted).toEqual(['home', 'day', 'orders'])
    expect(stopsOf([...wanted, 'unknown'])).toEqual(['home', 'day', 'orders'])
    expect(stopsOf([])).toEqual([])
    expect(wantedBy(person('a'), asked(() => false))).toEqual([])
  })
  it('resumes by place after a menu reorder and falls back to the first allowed place after access is withdrawn', () => {
    const stops = stopsOf(['day', 'day', 'home', 'orders'])
    expect(stops).toEqual(['day', 'home', 'orders'])
    expect(resumeAt(stops, 'orders')).toBe(2)
    expect(resumeAt(stops, 'money')).toBe(0)
    expect(resumeAt(stops)).toBe(0)
  })
})
describe('the page has what it points at', () => {
  it('assigns a real page target and clay object to every destination', () => {
    expect(Object.keys(places).sort()).toEqual([...PLACES].sort())
    for (const [clay, selector] of Object.values(places)) { expect(clay).toBeTruthy(); expect(selector).toBeTruthy() }
  })
  it('an owner can see orders, conversations and reports even with many pins', () => {
    const ids = stopsOf(wantedBy(person('a', { access: 'owner' }), { ...asked(all, 2, true), front: PLACES }))
    expect(ids).toEqual(['home', 'yes', 'inbox', 'orders', 'customers', 'goods', 'calendar', 'money', 'people', 'numbers'])
    expect(ids).toHaveLength(10)
  })
  it('every place, with words for it in both languages', () => { for (const lang of ['en', 'vi'] as const) { const has = new Map(modulesFor(lang).map((one) => [one.id, one.label])); expect(PLACES.filter((id) => !has.get(id))).toEqual([]) }; for (const told of [TOLD.en, TOLD.vi]) expect(PLACES.filter((id) => !told[id as keyof typeof told])).toEqual([]) })
})
describe('walking between pages', () => {
  const walk = { ids: ['home', 'orders', 'inbox'], key: 'person', index: 0, origin: '#/orders/42?tab=items' }
  it('keeps the original address across Next and Back and stops at the first page', () => {
    expect(advance(walk, 'back').walk).toEqual(walk)
    const second = advance(walk, 'next').walk!
    expect(second).toEqual({ ...walk, index: 1 })
    expect(advance(second, 'back').walk).toEqual(walk)
  })
  it('only Done clears progress, including on a one-stop tour', () => {
    const one = { ...walk, ids: ['home'] }
    expect(advance(one, 'skip')).toEqual({ walk: null, done: false })
    expect(advance(one, 'next')).toEqual({ walk: null, done: true })
    expect(advance({ ...walk, index: 2 }, 'next')).toEqual({ walk: null, done: true })
  })
})
describe('on the server', () => {
  let dir = '', os: Served | undefined; afterEach(() => { os?.close(); rmSync(dir, { recursive: true, force: true }) })
  it('is kept with the person: by them, and by no colleague for them', async () => {
    dir = mkdtempSync(join(tmpdir(), 'tour-')); const base = bare({ name: 'Team' }, { id: 'ann', name: 'ann' }), held: Held = { ...base, person: [...base.person!, person('bo'), person('cy')] }; os = await serve({ keep: sqliteKeep(dir), first: () => held })
    const was = os.box.one('person', 'bo')!, put = (who: string) => os!.write(who, [{ id: `t-${who}`, of: 'person', item: 'bo', was, now: { ...was, toured: 7 }, by: who, at: 1 }])
    await expect(put('cy')).rejects.toThrow(); await put('bo'); expect(os.box.one('person', 'bo')?.toured).toBe(7)
  })
})
describe('in the businesses to look at', () => {
  it('only whoever just began is met by it', async () => { const now = Date.now(), fresh = (held: { person?: Person[] }) => held.person!.filter((one) => isNew(one, now)).map((one) => one.id), of = (start: object) => ('held' in start ? start.held : start) as Held; expect([fresh(of(sample())), fresh(of(await shop()))]).toEqual([['noor'], ['nell']]) })
})
