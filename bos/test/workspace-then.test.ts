// The past: taking edits back gives what stood there, going forward again gives what stands now, and nobody sees more of it than they may.
import { describe, expect, it, vi } from 'vitest'
import { Box, back } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { same } from '../workspace/src/base/merge.ts'
import { KINDS, type Change, type Doc, type Held, type Kind, type Message, type Person, type Room, type Row, type Table } from '../workspace/src/base/model.ts'
import { sample } from '../workspace/src/sample.ts'
import { bring, lostAt } from '../workspace/src/then/bring.ts'
import { localStretch } from '../workspace/src/then/local.ts'
import { heldOf, standingAt, stretchOf } from '../workspace/src/then/stretch.ts'
import { Then } from '../workspace/src/then/then.ts'
import { seenThen } from '../workspace/src/server/then.ts'
import { dayStart } from '../workspace/src/base/words.ts'

const HOUR = 3_600_000, NOW = new Date(2026, 11, 24, 15, 30).getTime()
const at = (hours: number) => NOW - hours * HOUR
/** A small business and everything done in it, one edit after another, with how it stood after each. */
function lived() {
  let held = new Map<string, unknown>(); const log: Change[] = [], stood: { at: number; held: Map<string, unknown> }[] = []
  const put = (hours: number, by: string, of: Kind, item: string, now: unknown) => { const key = `${of}/${item}`; log.push({ id: `c${log.length}`, of, item, by, at: at(hours), was: (held.get(key) ?? null) as Change['was'], now: now as Change['now'] }); held = new Map(held); if (now) held.set(key, now); else held.delete(key); stood.push({ at: at(hours), held }) }
  return { put, log, stood, now: () => heldOf(held as never) }
}
const person = (id: string, access: Person['access'], more: Partial<Person> = {}) => ({ id, name: id, access, hue: 1, ...more }) as unknown as Person
const row = (id: string, values: Row['values'], more: Partial<Row> = {}): Row => ({ id, table: 't', order: 1, values, by: 'ann', at: at(40), made: at(40), ...more })
const table = { id: 't', name: 'Jobs', one: 'Job', icon: 'Table2:action', order: 1, by: 'ann', at: at(48), fields: [{ id: 'name', name: 'Job', type: 'text' }, { id: 'state', name: 'State', type: 'text' }], views: [] } as unknown as Table
const inOrder = (held: Held) => Object.fromEntries(KINDS.map((of) => [of, [...(held[of] ?? [])].sort((a, z) => (a.id < z.id ? -1 : 1))]).filter(([, list]) => (list as unknown[]).length))

describe('taking it back', () => {
  it('stands at any hour as it stood, and forward again as it stands', () => {
    const { put, log, stood, now } = lived()
    put(50, 'ann', 'house', 'house', { id: 'house', me: 'ann', name: 'Quay' }); put(50, 'ann', 'person', 'ann', person('ann', 'owner')); put(48, 'ann', 'table', 't', table)
    put(30, 'ann', 'row', 'r1', row('r1', { name: 'Roof', state: 'new' })); put(20, 'bo', 'row', 'r1', row('r1', { name: 'Roof', state: 'on' }, { at: at(20), by: 'bo' })); put(12, 'ann', 'row', 'r2', row('r2', { name: 'Door' }))
    put(9, 'ann', 'row', 'r1', row('r1', { name: 'Roof, north side', state: 'on' }, { at: at(9) })); put(6, 'bo', 'row', 'r2', null); put(2, 'ann', 'row', 'r1', row('r1', { name: 'Roof, north side', state: 'done' }, { at: at(2) }))
    for (const from of [35, 25, 15, 8, 3, 1]) {
      const stretch = stretchOf(now(), log.filter((one) => one.at > at(from)), at(from), NOW), was = stood.findLast((one) => one.at <= at(from))!.held
      expect(inOrder(stretch.held)).toEqual(inOrder(heldOf(was as never)))
      expect(inOrder(heldOf(new Map(KINDS.flatMap((of) => standingAt(new Box(memorySource(), now()), stretch).all(of).map((one) => [`${of}/${one.id}`, one] as const)))))).toEqual(inOrder(now()))
    }
  })
  it('knows by its own hour what nobody wrote down the making of', () => {
    const message = (id: string, hours: number) => ({ id, room: 'r', by: 'ann', at: at(hours), words: id, marks: {} }) as Message
    const { held, steps } = stretchOf({ message: [message('old', 30), message('new', 3)] }, [], at(10), NOW)
    expect(held.message?.map((one) => one.id)).toEqual(['old']); expect(steps.map((one) => [one.item, one.at, one.was])).toEqual([['new', at(3), null]])
  })
  it('a workspace laid down whole was there before it was laid down here', () => {
    const { put, log, now } = lived(); put(2, 'ann', 'house', 'house', { id: 'house', me: 'ann' }); put(2, 'ann', 'table', 't', table); put(2, 'ann', 'row', 'r1', row('r1', { name: 'Roof' })); put(1, 'ann', 'row', 'r1', row('r1', { name: 'Door' }))
    const { held, steps } = stretchOf(now(), log, at(20), NOW)
    expect(held.table).toHaveLength(1); expect(held.row?.[0]?.values.name).toBe('Roof'); expect(steps).toHaveLength(1)
  })
  it('a page says what it said, from its versions, where a browser kept no writing', () => {
    const said = (words: string) => [{ id: 'b', type: 'paragraph', content: [{ type: 'text', text: words, styles: {} }] }], doc = { id: 'd', title: 'Plan', body: said('third'), by: 'bo', at: at(1), made: at(90) } as unknown as Doc
    const past = [{ id: 'p1', doc: 'd', at: at(5), who: ['bo'], had: { by: 'ann', at: at(30) }, title: 'Plan', body: said('first') }]
    const { held, steps } = localStretch({ doc: [doc], past }, [], at(10), NOW)
    expect(JSON.stringify(held.doc?.[0]?.body)).toContain('first'); expect(held.doc?.[0]?.at).toBe(at(30)); expect(steps.filter((one) => one.of === 'doc').at(-1)?.by).toBe('bo')
  })
})

describe('the past on the page', () => {
  const open = async () => { vi.setSystemTime(NOW); const box = await Box.open(memorySource(), () => sample({ lang: 'en' })); return { box, then: await Then.open(box, dayStart(NOW) - 6 * HOUR) } }
  it('moves to and fro, and writes nothing', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    try {
      const { box, then } = await open(), end = then.stretch.until, said = () => then.box.all('message').length, late = said()
      then.to(then.stretch.from + 1); const early = said(), stood = JSON.stringify(then.box.all('row')); expect(early).toBeLessThan(late); expect(late).toBeLessThan(box.all('message').length)
      let tried = 0; then.tried = () => { tried++ }; then.box.put('message', { ...box.all('message')[0]!, id: 'mine' }); then.box.patch('row', 'portal', { order: 9 }); expect(tried).toBe(2); expect(then.box.one('message', 'mine')).toBeUndefined(); then.box.quietly(() => then.box.put('message', { ...box.all('message')[0]!, id: 'mine' })); expect(tried).toBe(2)
      then.to(end); expect(said()).toBeGreaterThanOrEqual(late); then.to(then.stretch.from + 1); expect(said()).toBe(early); expect(JSON.stringify(then.box.all('row'))).toBe(stood)
      expect(box.all('message').some((one) => one.id === 'mine')).toBe(false); expect(then.box.undo()).toBeNull()
    } finally { vi.useRealTimers() }
  })
  it('brings back what is gone and what was changed, in one step', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    try {
      const { box, then } = await open(), was = then.box.all('row').find((one) => one.table === 'projects' && !one.bin)!, other = then.box.all('row').find((one) => one.table === 'projects' && !one.bin && one.id !== was.id)!
      box.patch('row', was.id, { bin: NOW }); box.patch('row', other.id, { values: { ...other.values, name: 'Spoilt' } })
      const lost = lostAt(then.box, box, ['tables', 'projects']); expect(lost.find((one) => one.id === was.id)?.bits).toBeUndefined(); expect(lost.find((one) => one.id === other.id)?.bits).toContain('Project')
      bring(then.box, box, lost); expect(box.one('row', was.id)?.bin).toBeUndefined(); expect(box.one('row', other.id)?.values.name).toBe(other.values.name); expect(lostAt(then.box, box, ['tables', 'projects'])).toEqual([])
      box.undo(); expect(box.one('row', was.id)?.bin).toBe(NOW); expect(box.one('row', other.id)?.values.name).toBe('Spoilt')
    } finally { vi.useRealTimers() }
  })
})

describe('who may know it', () => {
  const people = [person('ann', 'owner'), person('bo', 'member'), person('cy', 'member')], room = (id: string, who: string[], more: Partial<Room> = {}) => ({ id, name: id, kind: 'room', people: who, by: 'ann', at: at(90), ...more }) as unknown as Room
  const said = (id: string, where: string, hours: number) => ({ id, room: where, by: 'ann', at: at(hours), words: `secret ${id}`, marks: {} }) as Message
  const here = (held: Held) => { const box = new Box(memorySource(), held); box.whole = true; return box }
  const told = (held: Held, log: Change[], who: string, from = 20) => JSON.stringify(seenThen(here(held), stretchOf(held, log, at(from), NOW), who))
  const edit = (id: string, of: Kind, item: string, hours: number, was: unknown, now: unknown): Change => ({ id, of, item, by: 'ann', at: at(hours), was: was as Change['was'], now: now as Change['now'] })
  it('not what was said in a room before it was closed to them, nor while it was', () => {
    const closed = { closed: true } as Partial<Room>, now = room('r', ['ann'], closed), then = room('r', ['ann', 'bo'], closed), held = { person: people, room: [now], message: [said('m1', 'r', 30), said('m2', 'r', 2)] }
    const log = [edit('c1', 'room', 'r', 5, then, now)]
    expect(told(held, log, 'bo')).not.toContain('secret'); expect(told(held, log, 'ann')).toContain('secret m1')
    // Let in since: they see it from the hour they were let in.
    const open = { person: people, room: [then], message: held.message }, stretch = seenThen(here(open), stretchOf(open, [edit('c2', 'room', 'r', 5, now, then)], at(20), NOW), 'bo')
    expect(JSON.stringify(stretch.held)).not.toContain('secret'); expect(stretch.steps.find((one) => one.item === 'm1')).toMatchObject({ at: at(5), was: null })
  })
  it('not a message that was deleted from a room they are no longer in', () => {
    const closed = { closed: true } as Partial<Room>, held = { person: people, room: [room('r', ['ann'], closed)], message: [] }
    expect(told(held, [edit('c1', 'room', 'r', 5, room('r', ['ann', 'bo'], closed), held.room[0]), edit('c2', 'message', 'm', 4, said('m', 'r', 30), null)], 'bo')).not.toContain('secret')
  })
  it('not a private event by its name, nor a field that has been taken away', () => {
    const day = { id: 'e', title: 'Doctor', start: at(3), end: at(2), people: ['ann'], tone: 'info', by: 'ann' }, wide = { ...table, fields: [...table.fields, { id: 'pay', name: 'Pay', type: 'text' }] }
    const held = { person: people, day: [{ ...day, private: true }], table: [table], row: [row('r1', { name: 'Roof' })] } as unknown as Held
    const log = [edit('c1', 'day', 'e', 6, day, { ...day, private: true }), edit('c2', 'table', 't', 5, wide, table), edit('c3', 'row', 'r1', 5, row('r1', { name: 'Roof', pay: '900 a day' }), row('r1', { name: 'Roof' }))]
    const bo = told(held, log, 'bo'); expect(bo).not.toContain('Doctor'); expect(bo).not.toContain('900 a day'); expect(bo).not.toContain('Pay'); expect(bo).toContain('Roof')
    const ann = told(held, log, 'ann'); expect(ann).toContain('Doctor'); expect(ann).toContain('900 a day')
  })
  it('for the owner it is all of it, step for step', () => {
    vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(NOW)
    try {
      const { steps: _, ...held } = sample({ lang: 'en' }), log = (sample({ lang: 'en' }).steps ?? []), whole = stretchOf(held, log, at(30), NOW), seen = seenThen(here(held), whole, 'ines'), forward = (one: { held: Held; steps: Change[] }) => { const box = here(one.held); box.hear(one.steps, true); return box }
      const a = forward(whole), z = forward(seen); for (const of of ['row', 'doc', 'board', 'bill', 'table'] as const) for (const one of a.all(of)) { const other = z.one(of, one.id); if (other) expect(same(one, other), `${of}/${one.id}`).toBe(true) }
      expect(z.all('row')).toHaveLength(a.all('row').length); z.hear(back(seen.steps), true); expect(z.all('row')).toHaveLength(seen.held.row?.length ?? 0)
    } finally { vi.useRealTimers() }
  })
})
