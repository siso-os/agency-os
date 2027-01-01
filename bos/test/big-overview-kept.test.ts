// origin: siso build. The figures of the first page are kept up to date (server/big-overview.ts) instead of counted anew after every save. Here
// they are held against the one way that reads everything (server/overview.ts), on made-up orders, bills, payments and goods, after every kind of change.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest'
import type { Box } from '../workspace/src/base/box.ts'
import { slim } from '../workspace/src/base/merge.ts'
import { KINDS, type Held, type Kind, type Person } from '../workspace/src/base/model.ts'
import { draftOf } from '../workspace/src/roles/ready.ts'
import { bigReady, createBigOverview } from '../workspace/src/server/big-overview.ts'
import { formerSql, linkedSql, linkSql, sameMomentSql, type BigKind, type BigTables } from '../workspace/src/server/big-tables.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { overview } from '../workspace/src/server/overview.ts'
import { asSeen, sees } from '../workspace/src/server/sight.ts'
import type { Written } from '../workspace/src/server/sql.ts'

const BIG = ['order', 'bill', 'payment', 'row'] as const, DAY = 86_400_000
const folders: string[] = []
afterAll(() => { for (const one of folders) rmSync(one, { recursive: true, force: true }) })
afterEach(() => { vi.useRealTimers() })

type Any = Record<string, unknown> & { id: string }
type Put = [of: Kind, id: string, next: Any | null]
/** The same numbers every time, so a failure can be looked into. */
const dice = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
const clean = (one: Any) => JSON.parse(JSON.stringify(one)) as Any
const dayOf = (at: number) => { const d = new Date(at); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }

async function world(seed: number, many: number) {
  const folder = mkdtempSync(join(tmpdir(), 'big-overview-')); folders.push(folder)
  let keep = sqliteKeep(folder), big = keep.big as BigTables, summaries = createBigOverview(big), n = 0
  const small = new Map<Kind, Map<string, Any>>(), lists = new Map<Kind, Any[]>(), isBig = (of: Kind): of is BigKind => (BIG as readonly Kind[]).includes(of)
  const box = {
    one: (of: Kind, id: string | undefined) => (!id ? undefined : isBig(of) ? big.one(of, id) : small.get(of)?.get(id)), hasStaged: () => false,
    all: (of: Kind) => { if (isBig(of)) return big.allOf(of); let had = lists.get(of); if (!had) lists.set(of, (had = [...(small.get(of)?.values() ?? [])])); return had },
  } as unknown as Box
  const save = async (...puts: Put[]) => {
    const step = puts.map(([of, item, next]) => ({ n: ++n, id: `c${n}`, of, item, by: 'olga', at: n, ...slim((box.one(of, item) ?? null) as Any | null, next), whole: next }))
    await keep.write(step as unknown as Written[])
    for (const [of, id, next] of puts) if (!isBig(of)) { let by = small.get(of); if (!by) small.set(of, (by = new Map())); if (next) by.set(id, next); else by.delete(id); lists.delete(of) }
  }
  const roll = dice(seed), pick = <T,>(from: readonly T[]): T => from[Math.floor(roll() * from.length)]!, maybe = <T,>(p: number, one: () => T) => (roll() < p ? one() : undefined)
  const field = (id: string, name: string, type: string, more = {}) => ({ id, name, type, ...more })
  await save(['house', 'house', { id: 'house', name: 'Made up', currency: 'VND', me: 'olga', teams: [], days: 7 }],
    ...([
      { id: 'goods', name: 'Goods', views: [], fields: [field('name', 'Name', 'text'), field('left', 'Left', 'number'), field('low', 'Low', 'number')], stock: { field: 'left', low: 'low', moves: [] } },
      { id: 'more', name: 'More goods', views: [], fields: [field('name', 'Name', 'text'), field('left', 'Left', 'number'), field('low', 'Low', 'number')], stock: { field: 'left', low: 'low', moves: [] } },
      { id: 'people', name: 'Customers', views: [], fields: [field('name', 'Name', 'text'), field('phone', 'Phone', 'phone')] },
      { id: 'uses', name: 'Uses', views: [], fields: [field('what', 'What', 'link', { table: 'goods' }), field('count', 'Count', 'number')] },
    ] as unknown as Any[]).map((one): Put => ['table', one.id, one]))
  const roleOf = (id: 'manager' | 'sales'): Put => ['role', `r-${id}`, { ...draftOf(box, id, false), id: `r-${id}`, order: 1, by: 'olga', at: 1 } as unknown as Any]
  await save(roleOf('manager'), roleOf('sales'))
  const person = (id: string, more: object = {}): Put => ['person', id, { id, name: id, role: '', team: '', email: '', access: 'member', ...more }]
  await save(person('olga', { access: 'owner' }), person('manager', { roles: ['r-manager'], boss: 'olga' }), person('plain', { boss: 'olga' }), person('seller', { roles: ['r-sales'], boss: 'olga' }))

  const ids: Record<BigKind, string[]> = { order: [], bill: [], payment: [], row: [] }
  let made = 0
  const fresh = (of: BigKind) => { const id = `${of[0]}${Math.floor(roll() * 36 ** 6).toString(36)}${made++}`; ids[of].push(id); return id }
  const at = () => Date.now() - Math.floor(roll() ** 2 * 80 * DAY), day = (from = -20, to = 10) => dayOf(Date.now() + (from + Math.floor(roll() * (to - from))) * DAY)
  const line = () => ({ id: 'l', words: 'x', count: pick([1, 2, 3]), price: pick([1000, 2000, 50_000]), ...(roll() < 0.1 ? { off: { kind: 'percent', n: 10 } } : {}) })
  const currency = () => (roll() < 0.92 ? 'VND' : 'USD'), who = () => pick(['Somebody', 'Another', 'A third'])
  const makes: Record<BigKind, (id: string) => Any> = {
    row: (id) => { const table = pick(['goods', 'goods', 'more', 'people', 'people']); return { id, table, by: 'olga', at: at(), made: 1, body: [], values: { name: `n${id}`, ...(table === 'people' ? {} : { left: pick([0, 1, 5, 9]), low: maybe(0.6, () => pick([1, 5])) }) } } },
    order: (id) => {
      const state = pick(['draft', 'confirmed', 'ready', 'over', 'over', 'over', 'cancelled']), when = at()
      return { id, number: id, who: who(), lines: [line(), ...(roll() < 0.4 ? [{ ...line(), id: 'm' }] : [])], currency: currency(), state, steps: state === 'draft' ? [] : [{ id: 's', to: 'confirmed', by: 'olga', at: when }, ...(state === 'over' ? [{ id: 'o', to: 'over', by: 'olga', at: Math.floor((when + Date.now()) / 2) }] : [])], by: pick(['olga', 'seller']), at: when, day: maybe(0.5, () => day()), row: maybe(0.7, () => pick(ids.row)), tax: '0',
        quote: state === 'draft' ? maybe(0.2, () => ({ state: 'draft' })) : undefined, parts: maybe(0.1, () => [{ on: day(-30, -5), cents: 1000 }, { on: day(5, 30), cents: 1000 }]), back: state === 'over' ? maybe(0.1, () => [{ id: 'b', by: 'olga', at: when, lines: [{ line: 'l', count: 1 }], credit: maybe(0.5, () => 1000) }]) : undefined }
    },
    bill: (id) => { const way = pick(['in', 'in', 'out']); return { id, way, number: id, who: who(), lines: [line()], tax: '0', currency: currency(), sent: day(-30, 0), due: day(), state: pick(['draft', 'sent', 'sent', 'paid', 'void']), by: pick(['olga', 'seller']), at: at(), row: maybe(0.3, () => pick(ids.row)), order: way === 'in' ? maybe(0.75, () => pick(ids.order)) : undefined } },
    payment: (id) => { const order = maybe(0.7, () => pick(ids.order)), whole = order ? box.one('order', order) : undefined; return { id, dir: roll() < 0.9 ? 'in' : 'back', way: pick(['cash', 'card', 'transfer', 'other']), for: 'part', amount: whole ? pick([1, 1, 0.5, 2]) * whole.lines.reduce((sum, one) => sum + one.count * one.price, 0) : pick([1000, 50_000]), currency: whole?.currency ?? currency(), by: 'olga', at: at(), order, bill: !order || roll() < 0.1 ? pick(ids.bill) : undefined } },
  }
  for (const [of, share] of [['row', 1], ['order', 1], ['bill', 0.6], ['payment', 0.9]] as const) await save(...Array.from({ length: Math.round(many * share) }, (): Put => { const id = fresh(of); return [of, id, clean(makes[of](id))] }))
  await big.ready()
  await summaries.build(box, () => true)

  const lookers = (): { name: string; me: Person; as?: Person }[] => {
    const one = (id: string) => box.one('person', id)!
    return [{ name: 'olga', me: one('olga') }, { name: 'manager', me: one('manager') }, { name: 'plain', me: one('plain') }, { name: 'olga as manager', me: one('olga'), as: one('manager') }]
  }
  const heldFor = (me: Person, as: Person | undefined, kinds: readonly Kind[]): Held => Object.fromEntries(kinds.filter((of) => of !== 'past').map((of) => {
    const seen = box.all(of).filter((one) => (!as || sees(box, me.id, of, one)) && sees(box, (as ?? me).id, of, one)).map((one) => asSeen(box, (as ?? me).id, of, one))
    return [of, of === 'house' ? seen.map((one) => ({ ...one, me: (as ?? me).id })) : seen]
  })) as Held
  const smallKinds = KINDS.filter((of) => !isBig(of))
  return {
    get big() { return big }, get summaries() { return summaries }, box, save, roll, pick, ids, fresh, makes, lookers, day,
    kept: (me: Person, as: Person | undefined, now: number) => { const said = summaries.read({ box, here: box, me, as, shut: false, at: n, now, smallHeld: heldFor(me, as, smallKinds), orderCount: big.hasStats() ? big.stats().order.n : -1 }); if (said === 'soon') throw new Error('nobody waits for figures here'); return said },
    /** What is worked out before somebody's turn, step by step: others save in between. */
    early: (me: Person, as: Person | undefined, now: number) => summaries.prepare({ box, here: box, me, as, now, from: n, smallHeld: heldFor(me, as, smallKinds) }),
    sure: (me: Person, as: Person | undefined, now: number) => overview(heldFor(me, as, KINDS), now),
    at: () => n, close: () => keep.close?.(),
    async fresher() { summaries = createBigOverview(big); await summaries.build(box, () => true) },
    async again() { await keep.close?.(); keep = sqliteKeep(folder); big = keep.big as BigTables; summaries = createBigOverview(big); await big.ready(); await summaries.build(box, () => true) },
  }
}
type World = Awaited<ReturnType<typeof world>>
/** Two ways of paying that brought in the same may stand either way round. */
function plain(one: ReturnType<World['sure']>) {
  const out = clean({ id: '', ...one }) as unknown as { came?: { ways?: { way: string }[] }; last?: { ways?: { way: string }[] } }
  for (const came of [out.came, out.last]) came?.ways?.sort((a, z) => (a.way < z.way ? -1 : 1))
  return out
}
/** Everybody who has figures at all. Gives how many had some. */
function compare(w: World, when: string) {
  let some = 0
  for (const { name, me, as } of w.lookers()) {
    const now = Date.now(), want = w.sure(me, as, now)
    if (want) some += 1
    expect(plain(w.kept(me, as, now)), `${when}: ${name}`).toEqual(plain(want))
  }
  return some
}

const has = (w: World, of: BigKind) => { const id = w.pick(w.ids[of]); return w.box.one(of, id) as unknown as Any | undefined }
const edit = (of: BigKind, more: (w: World, had: Any) => object) => (w: World): Put[] => { const had = has(w, of); return had ? [[of, had.id, clean({ ...had, ...more(w, had) })]] : [] }
const goods = (w: World) => w.ids.row.filter((id) => w.box.one('row', id)?.table === 'goods')
const rowsOf = (w: World, table: string) => w.ids.row.filter((id) => { const one = w.box.one('row', id); return one?.table === table && !one.bin })
/** The goods get a field that says where they come from, and the first few point at a row of `table`. */
const from = (w: World, table: string): Put[] => {
  const had = w.box.one('table', 'goods') as unknown as Any & { fields: Any[]; stock: object }, there = rowsOf(w, table)
  return [['table', 'goods', { ...had, fields: [...had.fields.filter((one) => one.id !== 'from'), { id: 'from', name: 'From', type: 'link', table }], stock: { ...had.stock, from: 'from' } }],
    ...rowsOf(w, 'goods').slice(0, 5).map((id, n): Put => { const row = w.box.one('row', id) as unknown as Any; return ['row', id, { ...row, values: { ...(row.values as object), from: there[n % there.length] } }] })]
}
const old = (w: World, id: string, cents: number, more: object) => ({ id, number: id, who: `Old ${id}`, ...(w.ids.row.length && id === 'od1' ? { row: rowsOf(w, 'people')[0] } : {}), cents, currency: 'VND', on: '2020-01-01', words: 'From before', by: 'olga', at: 1, ...more }) as Any
const way = (more: object) => ({ how: 'transfer', on: '2026-01-01', by: 'olga', at: 1, ...more }) as unknown as Any
const CHANGES: [string, (w: World) => Put[]][] = [
  ['new ones', (w) => (['row', 'order', 'bill', 'payment'] as const).map((of): Put => { const id = w.fresh(of); return [of, id, clean(w.makes[of](id))] })],
  ['an order goes on', edit('order', (w) => ({ state: w.pick(['confirmed', 'ready', 'over', 'cancelled']), steps: [{ id: 's', to: 'confirmed', by: 'olga', at: Date.now() - 1000 }], at: Date.now() - 1000 }))],
  ['an order for another customer', edit('order', (w) => ({ row: w.pick(w.ids.row), who: 'Another' }))],
  ['an order dearer', edit('order', () => ({ lines: [{ id: 'l', words: 'x', count: 7, price: 9000 }] }))],
  ['an order in other money', edit('order', (_w, had) => ({ currency: had.currency === 'VND' ? 'USD' : 'VND' }))],
  ['an order gone', (w) => { const had = has(w, 'order'); return had ? [['order', had.id, null]] : [] }],
  ['a bill for another order', edit('bill', (w) => ({ order: w.pick(w.ids.order), way: 'in' }))],
  ['a bill sent, paid or void', edit('bill', (w) => ({ state: w.pick(['sent', 'paid', 'void']) }))],
  ['a bill due another day', edit('bill', (w) => ({ due: w.day() }))],
  ['a bill gone', (w) => { const had = has(w, 'bill'); return had ? [['bill', had.id, null]] : [] }],
  ['a payment for another order', edit('payment', (w) => ({ order: w.pick(w.ids.order), bill: undefined }))],
  ['a payment for a bill', edit('payment', (w) => ({ order: undefined, bill: w.pick(w.ids.bill) }))],
  ['a payment gone', (w) => { const had = has(w, 'payment'); return had ? [['payment', had.id, null]] : [] }],
  ['a customer gone', (w) => { const id = w.ids.row.find((one) => w.box.one('row', one)?.table === 'people' && w.ids.order.some((order) => w.box.one('order', order)?.row === one)); return id ? [['row', id, null]] : [] }],
  ['fewer on the shelf', (w) => goods(w).slice(0, 4).map((id): Put => { const had = w.box.one('row', id) as unknown as Any; return ['row', id, { ...had, values: { ...(had.values as object), left: w.pick([0, 2, 8]), low: 3 } }] })],
  ['terms with a customer', (w) => { const row = w.ids.order.map((id) => w.box.one('order', id)?.row).find((id) => id && w.box.one('row', id)); return row ? [['accord', 'a1', { id: 'a1', number: 'A1', row, who: 'x', days: 30, currency: 'VND', from: '2020-01-01', until: '2999-01-01', state: 'signed', by: 'olga', at: 1 }]] : [] }],
  ['other terms with them', (w) => { const had = w.box.one('accord', 'a1') as unknown as Any | undefined; return had ? [['accord', 'a1', { ...had, days: 1 }]] : [] }],
  ['a customer in a group', (w) => { const row = w.ids.row.find((id) => w.box.one('row', id)?.table === 'people'); return row ? [['buyer', row, { id: row, code: 'B1', group: 'vip', by: 'olga', at: 1 }]] : [] }],
  // Old debts and money on its way are small records beside the papers, and change what is late (never what is owed on a paper).
  ['old debts, with a day and without', (w) => [['openingDebt', 'od1', old(w, 'od1', 70_000, { due: w.day(-20, -5) })], ['openingDebt', 'od2', old(w, 'od2', 900_000, {})], ['openingDebt', 'od3', old(w, 'od3', 5_000, { due: w.day(5, 20) })]]],
  ['a transfer on its way for an order', (w) => { const had = has(w, 'order'); return had ? [['transit', `w-${had.id}`, way({ id: `w-${had.id}`, order: had.id, cents: 4_000, currency: had.currency })]] : [] }],
  ['a transfer on its way for an invoice', (w) => { const had = has(w, 'bill'); return had ? [['transit', `w-${had.id}`, way({ id: `w-${had.id}`, bill: had.id, cents: 1_000_000, currency: had.currency })]] : [] }],
  ['a transfer on its way for an old debt', (w) => (w.box.one('openingDebt', 'od1') ? [['transit', 'w-od1', way({ id: 'w-od1', opening: 'od1', cents: 30_000, currency: 'VND' })]] : [])],
  ['one on its way that is called off', (w) => { const had = w.box.all('transit').find((one) => !one.off) as unknown as Any | undefined; return had ? [['transit', had.id, { ...had, off: { by: 'olga', at: 2, why: 'It never set out' } }]] : [] }],
  ['the house has other terms', (w) => [['house', 'house', { ...(w.box.one('house', 'house') as unknown as Any), days: 21 }]]],
  ['something kept by batch', (w) => goods(w).slice(0, 3).flatMap((id, n): Put[] => [
    ['row', id, { ...(w.box.one('row', id) as unknown as Any), lots: { by: 'soon', at: 1, on: '2020-01-01' } }],
    ['batch', `ba${n}`, { id: `ba${n}`, row: id, code: `C${n}`, came: '2026-01-01', until: w.day(-3, 9), by: 'olga', at: 1 }],
    ['trip', `t${n}`, { id: `t${n}`, row: id, batch: `ba${n}`, do: 'in', n: 5, on: w.day(-9, -5), at: Date.now() - 9 * DAY, by: 'olga' }],
  ])],
  ['some of a batch goes out', (w) => { const batch = w.box.one('batch', 'ba0'); return batch ? [['trip', 't-out', { id: 't-out', row: batch.row, batch: 'ba0', do: 'out', n: 5, on: w.day(-2, -1), at: Date.now() - DAY, by: 'olga' }]] : [] }],
  ['that is taken back', () => [['trip', 't-out', null]]],
  ['things come from a row of another list', (w) => from(w, 'people')],
  ['a thing comes from another thing', (w) => from(w, 'more')],
  ['and that one is changed', (w) => { const id = rowsOf(w, 'more')[0], had = id && (w.box.one('row', id) as unknown as Any); return had ? [['row', id, { ...had, values: { ...(had.values as object), left: 0 } }]] : [] }],
  ['a batch keeps longer', (w) => { const had = w.box.one('batch', 'ba1') as unknown as Any | undefined; return had ? [['batch', 'ba1', { ...had, until: '2999-01-01' }]] : [] }],
  ['somebody without a role gets another boss', (w) => [['person', 'plain', { ...(w.box.one('person', 'plain') as unknown as Any), boss: 'manager' }]]],
  ['bills become their affair', (w) => [['person', 'seller', { ...(w.box.one('person', 'seller') as unknown as Any), boss: 'plain' }]]],
  ['a table is no shelf any more', (w) => { const { stock: _stock, ...had } = w.box.one('table', 'more') as unknown as Any; return [['table', 'more', had as Any]] }],
  ['rows of another table take from it', (w) => { const had = w.box.one('table', 'goods') as unknown as Any; return [['table', 'goods', { ...had, stock: { field: 'left', low: 'low', moves: [{ id: 'm', table: 'uses', link: 'what', count: 'count' }] } }]] }],
  ['one such row', (w) => goods(w).slice(0, 2).map((what): Put => { const id = w.fresh('row'); return ['row', id, { id, table: 'uses', by: 'olga', at: Date.now(), made: 1, body: [], values: { what: [what], count: 4 } }] })],
  ['one such row gone', (w) => { const id = w.ids.row.find((one) => w.box.one('row', one)?.table === 'uses'); return id ? [['row', id, null]] : [] }],
]
const heap = async (w: World, many: number) => { for (let n = 0; n < many; n++) { const puts = w.pick(CHANGES.slice(0, 15))[1](w); if (puts.length) await w.save(...puts) } }

describe('the kept figures say what counting everything says', () => {
  it.each([1, 2, 3, 4])('after every kind of change (made-up business %i)', async (seed) => {
    const w = await world(seed, 120)
    expect(compare(w, 'at first')).toBeGreaterThan(2)
    for (let round = 0; round < 2; round++) for (const [what, change] of CHANGES.slice(0, 15)) { const puts = change(w); if (puts.length) await w.save(...puts); compare(w, `${what} (${round})`) }
    for (const [what, change] of CHANGES.slice(15)) { const puts = change(w); if (puts.length) await w.save(...puts); compare(w, what) }
    await heap(w, 25)
    compare(w, 'after a heap of changes')
    await w.close()
  }, 60_000)

  it.each([[false, 14, 3], [true, 15, 8]] as const)('with something saved while they are worked out (things that take from each other: %s)', async (knit, seed, least) => {
    const w = await world(seed, 1_200), by = (what: string) => CHANGES.find(([name]) => name === what)![1]
    if (knit) await w.save(...by('rows of another table take from it')(w))
    const between = [by('something kept by batch'), by('fewer on the shelf'), by('a table is no shelf any more'), by('an order goes on')]
    let halfway = 0
    for (let n = 0; n < 12; n += 1) {
      // Nothing is kept yet, as after a start, and the write comes after another number of steps each time.
      await w.fresher()
      const { me, as } = w.lookers()[0]!, work = w.early(me, as, Date.now())
      let done = false
      for (let k = 0; k <= n && !done; k += 1) done = !!work.next().done
      if (!done) halfway += 1
      await w.save(...between[n % between.length]!(w))
      for (let k = 0; !done; k += 1) { done = !!work.next().done; expect(k).toBeLessThan(5_000) }
      compare(w, `saved after ${n} steps`)
    }
    expect(halfway).toBeGreaterThanOrEqual(least)
    await w.close()
  }, 60_000)

  it('with other terms of payment while they are worked out: what is late is late by the new ones, for everybody', async () => {
    const w = await world(16, 1_200); let halfway = 0
    for (let n = 0; n < 24; n += 1) for (const { name, me, as } of w.lookers()) {
      await w.fresher()
      // The small records in hand are from before. At nought steps they were read, and the work on them had not begun.
      const work = w.early(me, as, Date.now()), house = w.box.one('house', 'house') as unknown as Any; let done = false
      for (let k = 0; k < n && !done; k += 1) done = !!work.next().done
      if (!done) halfway += 1
      await w.save(['house', 'house', { ...house, days: house.days === 3 ? 60 : 3 }])
      while (!done) done = !!work.next().done
      const at = Date.now()
      expect(w.kept(me, as, at)?.owed, `${name}, other terms after ${n} steps`).toEqual(w.sure(me, as, at)?.owed)
    }
    expect(halfway).toBeGreaterThan(20)
    // A second page of the same person has the figures first, by the new terms, and orders come after that. The first one must not work those out by the old.
    for (const { name, me, as } of w.lookers()) {
      w.kept(me, as, Date.now())
      const work = w.early(me, as, Date.now()), house = w.box.one('house', 'house') as unknown as Any
      await w.save(['house', 'house', { ...house, days: house.days === 3 ? 60 : 3 }]); w.kept(me, as, Date.now())
      await w.save(...w.ids.order.flatMap((id): Put[] => { const one = w.box.one('order', id) as unknown as Any; return one ? [['order', id, { ...one, note: 'later' }]] : [] }))
      while (!work.next().done);
      const at = Date.now()
      expect(w.kept(me, as, at)?.owed, `${name}, a second page`).toEqual(w.sure(me, as, at)?.owed)
    }
    await w.close()
  }, 60_000)

  it('an order written long ago and done today is sold today, and an invoice sells by itself only while no order stands behind it', async () => {
    const w = await world(21, 20), now = Date.now(), base = { who: 'Slow', lines: [{ id: 'l', words: 'x', count: 1, price: 7_000 }], currency: 'VND', tax: '0', by: 'olga' }, month = () => { const { me, as } = w.lookers()[0]!, said = w.kept(me, as, Date.now()); compare(w, 'slow ones'); return said!.sales.month.sold.cents }
    const first = month()
    await w.save(['order', 'slow', clean({ ...base, id: 'slow', number: 'S1', state: 'over', at: now - 200 * DAY, steps: [{ id: 'a', to: 'confirmed', by: 'olga', at: now - 200 * DAY }, { id: 'b', to: 'over', by: 'olga', at: now - 1000 }] })])
    expect(month() - first).toBe(7_000)
    // The same after a start, when only what is recent is read.
    await w.again(); expect(month() - first).toBe(7_000)
    await w.save(['bill', 'by-itself', clean({ ...base, id: 'by-itself', way: 'in', number: 'B1', sent: dayOf(now), due: dayOf(now), state: 'sent', at: now - 200 * DAY, order: 'to-come' })])
    expect(month() - first).toBe(14_000); await w.fresher(); expect(month() - first).toBe(14_000)
    await w.save(['order', 'to-come', clean({ ...base, id: 'to-come', number: 'S2', state: 'confirmed', at: now, steps: [{ id: 'a', to: 'confirmed', by: 'olga', at: now }] })])
    expect(month() - first).toBe(7_000)
    await w.save(['order', 'to-come', null]); expect(month() - first).toBe(14_000)
    await w.close()
  }, 60_000)

  it('after a start, from what was written down, and with changes since', async () => {
    const w = await world(8, 200)
    compare(w, 'at first')
    await w.again(); compare(w, 'started again')
    await heap(w, 20); await w.again(); compare(w, 'started again, behind')
    await heap(w, 700); compare(w, 'many later'); await w.again(); compare(w, 'written down a second time')
    await w.close()
  }, 60_000)

  it('on the days after, with nothing written', async () => {
    const w = await world(9, 150)
    compare(w, 'today')
    for (const days of [1, 4, 20, 40]) { vi.useFakeTimers({ now: Date.now() + days * DAY, toFake: ['Date'] }); compare(w, `${days} days on`); vi.useRealTimers() }
    await w.close()
  }, 60_000)

  it('made beforehand in small steps, with writes and readers in between', async () => {
    const w = await world(10, 450)
    let settled = true
    const making = w.lookers().map(({ me, as }) => bigReady({ big: w.big, lookNow: () => ({ box: w.box, here: w.box, me, as }), settled: () => settled, summaries: w.summaries }))
    for (let n = 0; n < 60; n++) {
      settled = false; await heap(w, 1); settled = true
      await new Promise((done) => setImmediate(done))
      if (n % 7 === 3) compare(w, `halfway ${n}`)
    }
    await Promise.all(making); compare(w, 'made beforehand')
    await w.close()
  }, 60_000)

  it('notices a change that was passed over', async () => {
    const w = await world(12, 120)
    compare(w, 'whole')
    // The book is told it has seen everything already, so it never looks at the new order.
    const changes = w.big.changes.bind(w.big), id = w.fresh('order')
    await w.save(['order', id, clean({ ...w.makes.order(id), state: 'confirmed', day: '2020-01-01', currency: 'VND' })])
    w.big.changes = () => []
    expect(() => compare(w, 'passed over')).toThrow()
    w.big.changes = changes
    await w.save(['order', id, null])
    compare(w, 'whole again')
    await w.close()
  }, 60_000)

  it('goes through a changed thing only, also when things come from a row of another list', async () => {
    const w = await world(14, 300)
    await w.save(...from(w, 'people')); compare(w, 'with where they come from')
    const [id] = rowsOf(w, 'goods'), had = w.box.one('row', id) as unknown as Any, idsBy = w.big.idsBy.bind(w.big), asked: string[] = []
    expect(rowsOf(w, 'people').length).toBeGreaterThan(0)
    await w.save(['row', id!, { ...had, values: { ...(had.values as object), left: 0, low: 3 } }])
    w.big.idsBy = ((...given: Parameters<typeof idsBy>) => { asked.push(given.join(' ')); return idsBy(...given) }) as typeof idsBy
    const { me, as } = w.lookers()[0]!
    w.kept(me, as, Date.now()); w.big.idsBy = idsBy
    expect(asked.filter((one) => one.startsWith('row table'))).toEqual([])
    compare(w, 'after it')
    await w.close()
  }, 60_000)

  it('pages by the day exactly as the whole list stands, with many on one moment and one written while somebody pages', async () => {
    const w = await world(15, 60), when = Date.now() - DAY
    // Nine on the same moment, so a page ends among them, and one without a moment.
    for (let n = 0; n < 9; n++) await w.save(['order', `same${n}`, clean({ ...w.makes.order(`same${n}`), at: when })])
    const none = clean(w.makes.order('none')); delete none.at; await w.save(['order', 'none', none])
    const whole = () => [...w.big.allOf('order')].sort((a, z) => (z.at ?? 0) - (a.at ?? 0) || (a.id < z.id ? -1 : 1)).map((one) => one.id)
    const paged = async (size: number, between?: (page: number) => Promise<void>) => { const out: string[] = []; let last: { id: string; at?: number } | undefined; for (let n = 0; ; n++) { const page = w.big.pageByAt('order', size, last && (last.at ?? 0), last?.id); out.push(...page.map((one) => one.id)); if (page.length < size) return out; last = page.at(-1)!; await between?.(n) } }
    for (const size of [1, 2, 3, 4, 7, 100]) expect(await paged(size), `pages of ${size}`).toEqual(whole())
    const before = whole(), got = await paged(4, async (n) => { if (n === 1) await w.save(['order', 'new', clean({ ...w.makes.order('new'), at: Date.now() + DAY })], ['order', 'same99', clean({ ...w.makes.order('same99'), at: when })]) })
    // What is newer than the page somebody is on is not in the pages after it. What belongs further down is, once.
    expect(got).toEqual(whole().filter((id) => id !== 'new')); expect(got.filter((id) => id !== 'same99')).toEqual(before)
    const plan = (sql: string, ...given: (string | number)[]) => [...w.big.stream(`EXPLAIN QUERY PLAN ${sql}`, ...given)].map((one) => String(one.detail)).join('; '), AT = "COALESCE(json_extract(value, '$.at'), 0)"
    await w.big.ready()
    expect(w.big.pageByAt.toString()).not.toMatch(/ OR /)
    const plans = [plan(sameMomentSql(true), 'order', when, 'x', 5), plan(`SELECT id, value FROM items WHERE kind = ? AND ${AT} < ? ORDER BY ${AT} DESC, id ASC LIMIT ?`, 'order', when, 5)]
    expect(plans[0]).toMatch(/items_kind_at \(kind=\? AND <expr>=\? AND id>\?\)/); expect(plans[1]).toMatch(/items_kind_at \(kind=\? AND <expr><\?\)/)
    for (const plan of plans) expect(plan).not.toContain('TEMP B-TREE')
    await w.close()
  }, 60_000)

  it('does not say that money came where a debt was settled without any', async () => {
    const w = await world(41, 0), at = Date.now() - 1, pay = (id: string, amount: number, more: object = {}): Put => ['payment', id, { id, order: 'a', amount, dir: 'in', for: 'part', way: 'other', currency: 'VND', by: 'olga', at, ...more }]
    await w.save(['order', 'a', { id: 'a', number: 'a', who: 'Somebody', lines: [{ id: 'l', words: 'x', count: 1, price: 9000 }], currency: 'VND', state: 'over', steps: [], by: 'olga', at }],
      pay('cash', 2000, { way: 'cash' }), pay('two', 300, { offset: 'x' }), pay('three', 400, { instead: 'three' }), pay('thing', 500), ['tradeIn', 't', { id: 't', order: 'a', payment: 'thing', state: 'received', by: 'olga', at }])
    await w.fresher(); compare(w, 'settled without money')
    expect(w.kept(w.lookers()[0]!.me, undefined, Date.now())?.came).toEqual({ cents: 2000, many: 1, ways: [{ way: 'cash', cents: 2000 }] })
    await w.close()
  })

  it('reads former names by log number without scanning every kind for each page', async () => {
    const w = await world(4, 0)
    const plan = [...w.big.stream(`EXPLAIN QUERY PLAN ${formerSql}`, 1000, 2000)].map(one => one.detail)
    expect(plan).toEqual(['SEARCH log USING INTEGER PRIMARY KEY (rowid>? AND rowid<?)'])
    await w.close()
  })

  it('recounts a book from before conversation balances once', async () => {
    const w = await world(4, 0)
    const order = (id: string, thread: string): Put => ['order', id, { id, thread, who: 'Same', number: id, lines: [{ id: 'l', words: 'x', count: 1, price: 1000 }], tax: '0', currency: 'VND', state: 'over', by: 'olga', steps: [], at: 1 }]
    await w.save(order('a', 'first'), order('b', 'second'), ['payment', 'p', { id: 'p', order: 'a', amount: 2000, dir: 'in', for: 'part', way: 'cash', currency: 'VND', by: 'olga', at: 2 }])
    // The metadata written by version 2 for these three records. It netted the credit on a against b.
    w.big.writeMeta('open_papers', JSON.stringify({ as: 2, pos: w.at(), currency: 'VND', papers: ['order/a', 'order/b'], out: [] }))
    const writes = vi.spyOn(w.big, 'writeMeta')
    for (let n = 0; n < 2; n++) {
      await w.fresher()
      expect(w.kept(w.lookers()[0]!.me, undefined, Date.now())?.owed?.cents).toBe(1000)
      expect(writes.mock.calls.filter(([key]) => key === 'open_papers')).toHaveLength(1)
    }
    await w.close()
  })

  it('leaves nothing of the figures an older version kept, with whole bills in them', async () => {
    const w = await world(16, 20)
    await w.big.ready(); w.big.writeMeta('overview_daily', '{"outDueBills":[{"who":"made up"}]}'); expect(w.big.readMeta('overview_daily')).toBeDefined()
    await w.again(); expect(w.big.readMeta('overview_daily')).toBeUndefined()
    compare(w, 'after it'); await w.close()
  }, 60_000)

  it('looks a link up in its index, never through the whole kind', async () => {
    const w = await world(13, 20)
    for (const sql of [linkSql('bill', 'order'), linkedSql('bill', 'order'), linkedSql('payment', 'order'), linkedSql('payment', 'bill'), linkSql('row', 'table'), linkSql('order', 'by'), linkSql('payment', 'turns')]) {
      const plan = [...w.big.stream(`EXPLAIN QUERY PLAN ${sql}`, 'x')].map((one) => String(one.detail)).join('; ')
      expect(plan, sql).toMatch(/COVERING INDEX items_(bill|payment|row|order)_/)
      expect(plan, sql).not.toMatch(/PRIMARY KEY \(kind=\?\)/)
    }
    // Many at a time as well. With the index left to SQLite, two or more were looked for in the whole kind: 0.4 s for every 100 orders of 300,000.
    for (const [kind, field] of [['bill', 'order'], ['payment', 'order'], ['payment', 'bill']] as const) for (const many of [2, 100, 500]) {
      const sql = linkedSql(kind, field, many), plan = [...w.big.stream(`EXPLAIN QUERY PLAN ${sql}`, ...Array.from({ length: many }, (_, n) => `x${n}`))].map((one) => String(one.detail)).join('; ')
      expect(plan, `${many} of ${kind}.${field}`).toContain(`COVERING INDEX items_${kind}_${field}`)
      expect(plan, `${many} of ${kind}.${field}`).not.toMatch(/PRIMARY KEY \(kind=\?\)(;|$)/)
    }
    await w.close()
  })
})
