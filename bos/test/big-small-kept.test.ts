// origin: siso build. The small kinds are kept per person (server/small-kept.ts) instead of weighed anew at every opening. Here that is held against the
// slow, sure way, record for record and field for field: for every ready-made role, View As, a person who left and more, after every kind of change, and
// with saves that come in while it is being made.
import { afterAll, describe, expect, it, vi } from 'vitest'
import { bigBoot, smallFor } from '../workspace/src/server/big-overview.ts'
import type { Look } from '../workspace/src/server/big-query.ts'
import { forgetSmall, smallInBites, smallNow, type Small } from '../workspace/src/server/small-kept.ts'
import { CHANGES, tidyWorlds, world, type Any, type Put, type World } from './big-world-kit.ts'

afterAll(tidyWorlds)
const sure = ({ box, here, me, as }: Look) => smallFor(box, here, me, as, false)
const same = (got: Small, want: Small, where: string) => {
  // First how many of each, so that a failure says where without the records themselves.
  expect(got.counts, where).toEqual(want.counts); expect(got.recent, where).toEqual(want.recent)
  for (const kind of Object.keys(want.smallHeld)) expect(got.smallHeld[kind], `${where}, ${kind}`).toEqual(want.smallHeld[kind])
}
const everybody = (w: World, when: string) => { for (const { name, look } of w.lookers()) same(smallNow(w.big, look), sure(look), `${when}: ${name}`) }

const rowIn = (w: World, table: string) => w.pick(w.ids.row.filter((id) => w.box.one('row', id)?.table === table))
let made = 0
/** What lies on a shelf, went on or off it, was bought, and who else is known: each hangs on a large record. */
const ONES: ((w: World, id: string) => Put)[] = [
  (w, id) => ['batch', id, { id, row: rowIn(w, 'goods'), code: id, at: 5, by: w.pick(w.names), cost: 700 }],
  (w, id) => ['trip', id, { id, row: rowIn(w, 'goods'), batch: 'b', do: 'in', n: 3, at: 6 + made, by: w.pick(w.names), cost: 700, order: w.pick(w.ids.order) }],
  (w, id) => ['buy', id, { id, number: id, who: 'A supplier', state: 'draft', currency: 'VND', steps: [], lines: [{ id: 'l', words: 'x', count: 1, price: 500, stock: rowIn(w, 'goods') }], by: w.pick(w.names), at: 7 + made }],
  (w, id) => ['buyer', id, { id, row: rowIn(w, 'people'), name: 'Somebody', at: 8, by: w.pick(w.names) }],
  (w, id) => ['errand', id, { id, what: 'other', state: 'open', row: rowIn(w, 'people'), who: 'Somebody', by: w.pick(w.names), at: 9 + made, steps: [], people: [w.pick(w.names)] }],
  (w, id) => { const to = w.pick(w.names); return ['notice', id, { id, to, by: to === 'olga' ? 'chief' : 'olga', how: 'told', at: 10 + made, on: { of: 'order', id: w.pick(w.ids.order) } }] },
]
const small: string[][] = []
const more = (w: World, many: number): Put[] => Array.from({ length: many }, () => { const one = w.pick(ONES)(w, `s${made++}`); small.push([one[0], one[1]]); return one })
const SMALLER: [string, (w: World) => Put[]][] = [
  ['new small ones', (w) => more(w, 4)],
  ['a small one of something else', (w) => { const [of, id] = w.pick(small) as [Put[0], string], had = w.box.one(of, id) as unknown as Any | undefined; return had?.row ? [[of, id, { ...had, row: rowIn(w, of === 'batch' || of === 'trip' ? 'goods' : 'people') }]] : [] }],
  ['a small one gone', (w) => { const [of, id] = w.pick(small) as [Put[0], string]; return w.box.one(of, id) ? [[of, id, null]] : [] }],
  ['one person is kept from something', (w) => { const id = w.pick(['p-sales', 'north', 'own']), had = w.box.one('person', id) as unknown as Any; return [['person', id, { ...had, exception: { deny: [w.pick(['people.rep', 'people.phone', 'goods.cost'])], rights: ['orders.change'] } }]] }],
  ['goods gone', (w) => { const id = rowIn(w, 'goods'); return [['row', id, null]] }],
]
const start = async (seed: number, many = 160) => { small.length = 0; const w = await world(seed, 90); await w.save(...more(w, many)); return w }

describe('the kept small kinds say what the rules say', () => {
  it.each([1, 2])('after every kind of change (made-up business %i)', async (seed) => {
    const w = await start(seed)
    everybody(w, 'at first')
    for (const [what, change] of [...SMALLER, ...CHANGES.slice(0, -1), ...SMALLER]) { const puts = change(w); if (puts.length) await w.save(...puts); everybody(w, what) }
    for (let n = 0; n < 25; n++) { const puts = w.pick([...SMALLER, ...CHANGES.slice(0, 12)])[1](w); if (puts.length) await w.save(...puts) }
    everybody(w, 'after a heap of changes')
    const [what, change] = CHANGES.at(-1)!
    await w.save(...change(w)); everybody(w, what)
    await w.keep.close?.()
  }, 60_000)

  it('with saves in every pause, and somebody else who asks in the middle', async () => {
    const w = await start(3, 900)
    let pauses = 0
    for (const { name, look } of w.lookers().slice(0, 14)) {
      const work = smallInBites(w.big, look)
      for (let n = 0; ; n++) {
        const step = work.next()
        if (step.done) { same(step.value, sure(look), `in bites: ${name}`); break }
        pauses += 1
        if (n < 6) { const puts = w.pick([...SMALLER, ...CHANGES.slice(0, 12)])[1](w); if (puts.length) await w.save(...puts) }
        if (n === 2) same(smallNow(w.big, look), sure(look), `in a pause: ${name}`)
      }
    }
    expect(pauses).toBeGreaterThan(30)
    await w.keep.close?.()
  }, 60_000)

  it('a sale makes nothing again that does not hang on it, and an erasure leaves nothing behind', async () => {
    const w = await start(4), look = w.lookers().find((one) => one.name === 'p-sales')!.look, first = smallNow(w.big, look), all = Object.keys(first.smallHeld)
    expect(all.length).toBeGreaterThan(4)
    const [[of, id]] = CHANGES[0]![1](w).filter(([kind]) => kind === 'order') as [Put]
    await w.save([of, id, { ...(CHANGES[0]![1](w).find(([kind]) => kind === 'order')![2] as Any), id }])
    const next = smallNow(w.big, look)
    expect(all.filter((kind) => next.smallHeld[kind] === first.smallHeld[kind]).length).toBe(all.length)
    forgetSmall(w.big)
    const anew = smallNow(w.big, look)
    expect(all.some((kind) => anew.smallHeld[kind] === first.smallHeld[kind])).toBe(false); same(anew, sure(look), 'made anew')
    await w.keep.close?.()
  }, 60_000)

  it('a supplier who buys for the first time comes into view with what hangs on them, and goes again', async () => {
    const w = await start(5), role = w.box.one('role', 'r-sales') as unknown as Any, look = w.lookers().find((one) => one.name === 'p-sales')!.look
    const firm: Any = { id: 'firm', table: 'people', by: 'olga', at: 1, values: { name: 'A firm', paper: ['deal'], rep: 'p-sales' } }, order = w.box.one('order', w.pick(w.ids.order)) as unknown as Any
    const people = w.box.one('table', 'people') as unknown as Any
    await w.save(['table', 'people', { ...people, fields: [...people.fields as object[], { id: 'paper', name: 'Paper', type: 'files' }] }], ['role', 'r-sales', { ...role, hideSuppliers: true }], ['row', 'firm', firm],
      ['supply', 'list', { id: 'list', seller: 'firm', lines: [], by: 'olga', at: 2 }],
      ['file', 'deal', { id: 'deal', name: 'deal.pdf', kind: 'application/pdf', size: 1, by: 'olga', at: 3 }])
    const held = () => { const got = smallNow(w.big, look); same(got, sure(look), 'a supplier'); return JSON.stringify(got.smallHeld) }
    const before = held()
    await w.save(['order', 'first', { ...order, id: 'first', number: 'first', row: 'firm' }])
    const after = held()
    expect(after === before, 'nothing came into view: this test looks at nothing').toBe(false)
    await w.save(['order', 'first', null])
    expect(held() === before).toBe(true)
    await w.keep.close?.()
  }, 60_000)

  it('is made anew on a new day, when it is too far behind, and when something it does not know was written', async () => {
    const w = await start(6), { look } = w.lookers().find((one) => one.name === 'p-sales')!, kinds = (one: Small) => Object.keys(one.smallHeld), kept = (one: Small, two: Small) => kinds(two).filter((kind) => one.smallHeld[kind] === two.smallHeld[kind]).length
    let had = smallNow(w.big, look)
    const anew = (what: string) => { const next = smallNow(w.big, look); same(next, sure(look), what); expect(kept(had, next), what).toBe(0); had = next; const again = smallNow(w.big, look); expect(kept(had, again), what).toBe(kinds(again).length) }
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 86_400_000 })
    try { anew('a new day') } finally { vi.useRealTimers() }
    anew('back to today')
    const changes = w.big.changes.bind(w.big)
    await w.save(...more(w, 1)); w.big.changes = () => undefined; try { anew('too far behind') } finally { w.big.changes = changes }
    await w.save(...more(w, 1)); w.big.changes = (from, most) => changes(from, most)?.map((one) => ({ ...one, of: 'something-new' as never })); try { anew('unknown') } finally { w.big.changes = changes }
    await w.keep.close?.()
  }, 60_000)
})

it('an opening with something not saved yet does not get what is kept: a role that changes with it counts already', async () => {
  const w = await start(6), look = w.lookers().find(({ name }) => name === 'own')!.look; smallNow(w.big, look)
  const role = { ...(w.box.one('role', 'r-own') as unknown as Any), parts: {}, tables: {}, rest: { sees: 'none' } } as unknown as Any
  const box = { one: (of: string, id: string) => (of === 'role' && id === 'r-own' ? role : w.box.one(of as never, id)), all: (of: string) => (of === 'role' ? w.box.all('role').map((one) => (one.id === 'r-own' ? role : one)) : w.box.all(of as never)), hasStaged: (of: string) => of === 'role' } as unknown as Look['box']
  let got: Record<string, unknown[]> = {}
  bigBoot({ big: w.big, box: box as never, me: look.me, as: undefined, shut: false, at: w.big.logN(), installationId: 'x', lookHere: () => box, wantParts: true, wantPreview: false, remember: (held) => { got = held as never; return 'key' }, summaries: { read: () => undefined } as never })
  const want = smallFor(box as never, box, look.me, undefined, false).smallHeld, before = smallFor(w.box as never, w.box, look.me, undefined, false).smallHeld
  const many = (held: Record<string, unknown[]>) => Object.fromEntries(Object.keys(before).map((kind) => [kind, held[kind]?.length ?? 0]))
  expect(many(before)).not.toEqual(many(want)); expect(many(got)).toEqual(many(want))
  await w.keep.close?.()
}, 60_000)
