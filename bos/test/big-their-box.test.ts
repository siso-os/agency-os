// What an agent, an app, a print page or a calendar reads for somebody is looked up on the disk (server/their-box.ts) instead of being built whole. It is held
// here against the old way: all there is, each put to `sees` and `asSeen`. And what is tried in a trial stays there.
import { afterAll, describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { combinedFile } from '../workspace/src/booking/feeds.ts'
import { defaultRules } from '../workspace/src/calendar/sources.ts'
import { kindsOf, paperOf, type PaperOf } from '../workspace/src/print/papers.ts'
import { KINDS, type Held, type Kind, type Kinds } from '../workspace/src/base/model.ts'
import { trial } from '../workspace/src/hands/trial.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { bigBoxBacking, isBigKind } from '../workspace/src/server/big-tables.ts'
import { asSeen, sees } from '../workspace/src/server/sight.ts'
import { heldUp, itStands, patiently, theirDoor } from '../workspace/src/server/their-box.ts'
import { veilHeld } from '../workspace/src/server/veil.ts'
import { BIG, CHANGES, tidyWorlds, world, type Any, type Put, type World } from './big-world-kit.ts'

afterAll(tidyWorlds)
const WHO = ['olga', 'p-manager', 'p-sales', 'plain', 'own', 'lead', 'mixed2', 'guest', 'gone', 'bot', 'bot-owner', 'bot-manager', 'bot-seller', 'bot-plain']
/** The old way. */
function whole(w: World, who: string, shut = false): Held {
  const all = Object.fromEntries(KINDS.map((of) => { const every = w.box.all(of); return [of, every] })) as Held
  const here = { one: w.box.one, all: ((of: Kind) => all[of]) as typeof w.box.all }
  const seen = Object.fromEntries(KINDS.map((of) => [of, (all[of] as Kinds[Kind][]).filter((one) => sees(here, who, of, one)).map((one) => asSeen(here, who, of, one))])) as Held
  return shut ? veilHeld(seen) : seen
}
const small = (held: Held) => Object.fromEntries(Object.entries(held).filter(([of]) => !isBigKind(of as Kind))) as Held
const boxOf = (w: World) => Object.assign(Object.create(null), { ...w.box, linked: (of: Kind, field: string, value: string) => (isBigKind(of) ? bigBoxBacking(w.big).linked!(of, field, value) : undefined), between: () => undefined }) as Box
/** As a seat has it. */
function seat(w: World, who: string, shut = false) {
  const door = theirDoor({ box: boxOf(w), big: w.big, who, shut, settled: () => true }), held = whole(w, who, shut), box = new Box(memorySource(), small(held))
  box.attachBacking(door); box.me = who; box.heed(itStands, true)
  return { box, door, held }
}
const foundIn = (held: Held, box: Box, where: string, w: World) => {
  for (const of of BIG) {
    const want = [...held[of]!].sort((a, z) => (a.id < z.id ? -1 : 1)), got = box.all(of)
    expect(got.map((one) => one.id), `${where}, ${of}`).toEqual(want.map((one) => one.id))
    expect(got, `${where}, ${of}`).toEqual(want)
    const mine = new Map(want.map((one) => [one.id, one]))
    for (const id of w.ids[of]) expect(box.one(of, id), `${where}, ${of}/${id}`).toEqual(mine.get(id))
  }
  for (const order of w.ids.order.slice(0, 12)) for (const kind of ['bill', 'payment'] as const) {
    const some = box.linked(kind, 'order', order)
    if (some) expect(some.map((one) => one.id).sort(), `${where}, ${kind} of ${order}`).toEqual(held[kind]!.filter((one) => one.order === order).map((one) => one.id).sort())
  }
}

describe('somebody’s own view of the long lists, looked up', () => {
  it.each([1, 2])('is the old one, record for record, after every kind of change (made-up business %i)', async (seed) => {
    const w = await world(seed, 60), before = heldUp.n
    const seats = new Map(WHO.map((who) => [who, seat(w, who).door]))
    const look = async (when: string) => {
      for (const who of WHO) {
        const held = whole(w, who), box = new Box(memorySource(), small(held))
        box.attachBacking(seats.get(who)!); box.me = who
        await patiently(() => foundIn(held, box, `${when}: ${who}`, w))
      }
    }
    await look('at first')
    for (const [what, change] of CHANGES) { const puts = change(w); if (puts.length) await w.save(...puts); await look(what) }
    for (let n = 0; n < 15; n++) { const puts = w.pick(CHANGES.slice(0, 12))[1](w); if (puts.length) await w.save(...puts) }
    await look('after a heap')
    expect(heldUp.n).toBe(before)
    await w.keep.close?.()
  }, 60_000)

  it('says nothing of pay to whoever works through an app', async () => {
    const w = await world(4, 60)
    for (const who of WHO) { const { box, held } = seat(w, who, true); await patiently(() => foundIn(held, box, `an app of ${who}`, w)) }
    await w.keep.close?.()
  }, 60_000)

  it('a planted leak is caught', async () => {
    const w = await world(5, 80), { box, door, held } = seat(w, 'p-sales'), foreign = w.big.allOf('order').find((one) => !held.order!.some((each) => each.id === one.id))!
    await patiently(() => foundIn(held, box, 'whole', w))
    const list = box.all('order') as Kinds['order'][]
    list.push(foreign)
    expect(() => foundIn(held, box, 'one too many', w)).toThrow()
    list.pop()
    foundIn(held, box, 'whole again', w)
    const { one } = door
    Object.assign(door, { one: ((of: Kind, id: string) => (id === foreign.id ? foreign : one(of, id))) as typeof one })
    expect(() => foundIn(held, box, 'one that opens', w)).toThrow()
    await w.keep.close?.()
  }, 60_000)

  it('what is at hand in one turn ends with the first edit made in it', async () => {
    const w = await world(6, 80), all = Object.fromEntries(KINDS.filter((of) => !isBigKind(of)).map((of) => [of, w.box.all(of)])) as Held
    const shared = new Box(memorySource(), all); shared.attachBacking(bigBoxBacking(w.big)); shared.me = 'olga'
    const door = theirDoor({ box: shared, big: w.big, who: 'p-sales', settled: () => true }); await door.prepare()
    const mine = door.all('order')[0]!, same = door.one('order', mine.id); expect(same).toBe(mine)
    // Changed in the same turn, and not on the disk yet.
    shared.put('order', { ...mine, who: 'Changed just now' }); expect(door.one('order', mine.id)?.who).toBe('Changed just now')
    await shared.settled(); await new Promise((done) => setTimeout(done, 5))
    // A right that is gone in the same turn: nothing of the list is shown any more.
    expect(door.all('order').length).toBeGreaterThan(0)
    const role = shared.one('role', 'r-sales')!, none = { sees: 'none' }; shared.put('role', { ...role, parts: { orders: none, bills: none, customers: none }, rest: none } as never)
    expect(sees(shared, 'p-sales', 'order', shared.one('order', mine.id)!)).toBe(false); expect(door.one('order', mine.id)).toBeUndefined()
    await w.keep.close?.()
  }, 60_000)

  it('many looked up one by one are read as a list, once', async () => {
    const w = await world(7, 700), { box, held } = seat(w, 'olga'), before = heldUp.n; let begun = 0
    const got = await patiently(() => { begun += 1; return w.ids.order.map((id) => box.one('order', id)?.id) })
    expect(got).toEqual(w.ids.order.map((id) => held.order!.find((one) => one.id === id)?.id)); expect(begun).toBe(2); expect(heldUp.n).toBe(before)
    await w.keep.close?.()
  }, 60_000)

  it('begins again until its lists are there, and never once something of it stands', async () => {
    const w = await world(6, 60), { box } = seat(w, 'p-manager')
    let runs = 0
    const said = await patiently(() => { runs += 1; try { return box.all('order').length + box.all('bill').length } catch { return -1 } })
    expect(said).toBe(whole(w, 'p-manager').order!.length + whole(w, 'p-manager').bill!.length)
    expect(runs).toBe(3)
    const before = heldUp.n; runs = 0
    await patiently(() => { runs += 1; box.put('notice', { id: `n${runs}`, to: 'olga', by: 'olga', at: 1, words: '' }); return box.all('payment').length })
    expect([runs, heldUp.n - before]).toEqual([1, 1])
    await w.keep.close?.()
  }, 60_000)
})

describe('what is made of it is the same', () => {
  /** A house that can put its name on paper, orders with a day, and customers with a card. */
  async function printing(seed: number) {
    const w = await world(seed, 60), start = bare({ name: 'Made up', currency: 'VND' }, { id: 'olga', name: 'Olga' }), people = w.ids.row.filter((id) => w.box.one('row', id)?.table === 'people')
    await w.save(['house', 'house', { ...(start.house![0] as unknown as Any), ...(w.box.one('house', 'house') as unknown as Any) }], ['agenda', 'agenda', { ...defaultRules, phone: true } as unknown as Any],
      ...w.box.all('table').map((one): Put => ['table', one.id, { ...(one as unknown as Any), views: [{ id: 'v', name: 'All', kind: 'table', tests: [], sort: [], hides: [], hidden: [] }] }]),
      ...w.ids.order.slice(0, 30).map((id): Put => ['order', id, { ...(w.box.one('order', id) as unknown as Any), state: 'confirmed', day: `2026-12-${String(1 + (w.ids.order.indexOf(id) % 28)).padStart(2, '0')}` }]),
      ...w.ids.bill.map((id): Put => ['bill', id, { ...(w.box.one('bill', id) as unknown as Any), row: w.pick(people), way: w.pick(['in', 'in', 'out']), state: w.pick(['sent', 'paid', 'draft', 'void']), paid: '2026-02-01' }]))
    return w
  }
  it.each([21, 22])('every paper and the calendar, for everybody (made-up business %i)', async (seed) => {
    const w = await printing(seed), now = Date.parse('2026-12-10T09:00:00Z'), before = heldUp.n
    let papers = 0, dated = 0
    for (const who of WHO) {
      const { box, held } = seat(w, who), old = new Box(memorySource(), held); old.me = who
      const wishes = [...w.ids.order.map((id) => ['order', id] as const), ...w.ids.bill.map((id) => ['bill', id] as const), ...['goods', 'people', 'jobs', 'notes'].map((id) => ['table', id] as const)]
      for (const [of, id] of wishes) {
        const kinds = kindsOf(old, of as PaperOf, id)
        expect(await patiently(() => kindsOf(box, of as PaperOf, id)), `${who}, ${of}/${id}`).toEqual(kinds)
        for (const kind of kinds) { const want = paperOf(old, { of, id, kind, now }); if (want) papers += 1; expect(await patiently(() => paperOf(box, { of, id, kind, now })), `${who}, ${kind} of ${of}/${id}`).toEqual(want) }
      }
      const want = combinedFile(old, defaultRules, now); dated += want.split('BEGIN:VEVENT').length - 1
      expect(await patiently(() => combinedFile(box, defaultRules, now)), who).toBe(want)
    }
    expect(papers).toBeGreaterThan(300); expect(dated).toBeGreaterThan(20); expect(heldUp.n).toBe(before)
    await w.keep.close?.()
  }, 60_000)
})

describe('a trial stays a trial', () => {
  const change = (of: Kind, one: Any): Any => (of === 'row' ? { ...one, values: { ...(one.values as object), name: 'tried' } } : of === 'payment' ? { ...one, amount: 777 } : { ...one, who: 'tried' })
  it.each(BIG)('what is done to %s in it is read back there, and is nowhere else', async (of) => {
    const w = await world(8, 60)
    for (const who of ['olga', 'p-sales', 'bot-owner']) {
      const { box, door } = seat(w, who); await door.prepare()
      const real = box.all(of), [first, second] = real as unknown as Any[]
      if (!first || !second) { expect(who).not.toBe('olga'); continue }
      const as = JSON.stringify(real), { on, step } = trial(box, who, (_box, me, kind, item) => sees(w.box, me, kind, item))
      const fresh = { ...first, id: 'tried-new' } as never, other = change(of, first), tried = () => {
        expect(on.one(of, first.id)).toEqual(other)
        expect(on.one(of, second.id)).toBeUndefined()
        const now = on.all(of) as unknown as Any[]
        // In its place, without the one that is gone, and the new one last.
        expect(now.map((one) => one.id)).toEqual([...(real as unknown as Any[]).map((one) => one.id).filter((id) => id !== second.id), 'tried-new'])
        expect(now[0]).toEqual(other)
      }
      on.together(() => { on.put(of, other as never); on.drop(of, second.id); on.put(of, fresh); tried() })
      await on.settled()
      // Also when the trial has "saved" it, which it does nowhere.
      tried()
      expect(step().map((one) => [one.item, !!one.was, !!one.now])).toEqual([[first.id, true, true], [second.id, true, false], ['tried-new', false, true]])
      expect(JSON.stringify(box.all(of))).toBe(as)
      expect(box.one(of, 'tried-new')).toBeUndefined()
      expect(JSON.stringify(box.one(of, first.id))).toBe(JSON.stringify(first))
      expect(JSON.stringify(w.big.one(of, second.id))).not.toBe(undefined)
      expect([box.unsaved, box.changes.length]).toEqual([0, 0])
      // Refused halfway: what it had done by then stands nowhere either, and the next trial begins from what is real.
      const { on: next } = trial(box, who, (_box, me, kind, item) => sees(w.box, me, kind, item))
      expect(() => next.together(() => { next.put(of, other as never); expect(next.one(of, first.id)).toEqual(other); throw new Error('no') })).toThrow('no')
      const { on: after } = trial(box, who, (_box, me, kind, item) => sees(w.box, me, kind, item))
      expect(JSON.stringify(after.all(of))).toBe(as)
      expect(JSON.stringify(box.all(of))).toBe(as)
      expect(JSON.stringify(w.big.one(of, first.id)).includes('tried')).toBe(false)
    }
    await w.keep.close?.()
  }, 60_000)
})
