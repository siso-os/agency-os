// origin: siso build. A made-up business on the disk, with every ready-made role, mixed roles, agents and all sorts of changes, and the sure way to say what
// somebody may see of it. Used wherever something that is kept or looked up is held against that.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { slim } from '../workspace/src/base/merge.ts'
import type { Kind, Kinds, Person, Table } from '../workspace/src/base/model.ts'
import { draftOf, READY } from '../workspace/src/roles/ready.ts'
import type { Look } from '../workspace/src/server/big-query.ts'
import type { BigKind, BigTables } from '../workspace/src/server/big-tables.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { AS_A_ROLE } from '../workspace/src/server/looks.ts'
import { pages } from '../workspace/src/server/pages.ts'
import { sees, type Here } from '../workspace/src/server/sight.ts'
import type { Written } from '../workspace/src/server/sql.ts'

export const BIG = ['order', 'bill', 'payment', 'row'] as const
const folders: string[] = []
export const tidyWorlds = () => { for (const one of folders) rmSync(one, { recursive: true, force: true }) }

export type Any = Record<string, unknown> & { id: string }
export type Put = [of: Kind, id: string, next: Any | null]
/** The same numbers every time, so a failure can be looked into. */
const dice = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
export async function world(seed: number, many: number) {
  const folder = mkdtempSync(join(tmpdir(), 'big-lists-')); folders.push(folder)
  const keep = sqliteKeep(folder), big = keep.big as BigTables, small = new Map<Kind, Map<string, Any>>(), lists = new Map<Kind, Any[]>(), snaps = pages(1_000)
  const isBig = (of: Kind): of is BigKind => (BIG as readonly Kind[]).includes(of)
  const box: Here = {
    one: ((of: Kind, id: string | undefined) => (!id ? undefined : isBig(of) ? big.one(of, id) : small.get(of)?.get(id))) as Here['one'],
    all: ((of: Kind) => { if (isBig(of)) return big.allOf(of); let had = lists.get(of); if (!had) lists.set(of, (had = [...(small.get(of)?.values() ?? [])])); return had }) as Here['all'],
  }
  let n = 0
  const save = async (...puts: Put[]) => {
    const step = puts.map(([of, item, next]) => {
      const had = (box.one(of, item) ?? null) as Any | null
      return { n: ++n, id: `c${n}`, of, item, by: 'olga', at: n, ...slim(had, next), had, whole: next }
    })
    snaps.record(step.map(({ of, item, had }) => ({ of, item, had: had as Kinds[Kind] | null })))
    await keep.write(step.map(({ had: _had, ...one }) => one) as unknown as Written[])
    for (const [of, id, next] of puts) if (!isBig(of)) { let by = small.get(of); if (!by) small.set(of, (by = new Map())); if (next) by.set(id, next); else by.delete(id); lists.delete(of) }
  }
  const roll = dice(seed), pick = <T,>(from: readonly T[]): T => from[Math.floor(roll() * from.length)]!, maybe = <T,>(p: number, one: () => T) => (roll() < p ? one() : undefined)

  // ---- who works here
  const field = (id: string, name: string, type: string, more = {}) => ({ id, name, type, ...more })
  const tables = [
    { id: 'goods', name: 'Goods', fields: [field('name', 'Name', 'text'), field('left', 'Left', 'number'), field('cost', 'Cost', 'number')], stock: { field: 'left', moves: [] } },
    { id: 'people', name: 'Customers', fields: [field('name', 'Name', 'text'), field('phone', 'Phone', 'phone'), field('rep', 'Looked after by', 'person')] },
    { id: 'jobs', name: 'Jobs', fields: [field('name', 'Name', 'text'), field('who', 'Who', 'person', { many: true })] },
    { id: 'notes', name: 'Notes', fields: [field('name', 'Name', 'text')] },
  ].map((one) => ({ views: [], ...one })) as unknown as Any[]
  await save(['house', 'house', { id: 'house', name: 'Made up', currency: 'VND', me: 'olga', teams: [{ id: 't1', name: 'North', lead: 'lead' }], groups: [{ id: 'vip', name: 'VIP' }], upTo: 500_000 }], ...tables.map((one): Put => ['table', one.id, one]))
  const drafts = READY.map((id) => ({ ...draftOf(box, id, false), id: `r-${id}`, order: 1, by: 'olga', at: 1 }) as unknown as Any)
  const own = { sees: 'own', add: true, change: true }
  const roles = [...drafts, { id: 'r-own', name: 'Own only', icon: 'User', order: 1, by: 'olga', at: 1, opens: ['orders'], parts: { orders: own, bills: own, customers: own }, tables: { goods: { sees: 'none' }, jobs: own }, rest: own } as unknown as Any,
    // Whoever sells and asks for the money: every order, and of the bills those to customers.
    { id: 'r-owed', name: 'Asks for the money', icon: 'User', order: 1, by: 'olga', at: 1, opens: ['orders', 'debts'], parts: { orders: { sees: 'all', add: true }, owed: { sees: 'all', add: true, change: true }, bills: { sees: 'none' }, customers: own }, tables: { goods: { sees: 'none' }, people: own }, rest: { sees: 'all' }, hideSuppliers: true } as unknown as Any]
  await save(...roles.map((one): Put => ['role', one.id, one]))
  const person = (id: string, more: object = {}): Any => ({ id, name: id, role: '', team: '', email: '', access: 'member', ...more })
  const staff: Any[] = [
    person('olga', { access: 'owner' }),
    ...READY.map((id) => person(`p-${id}`, { roles: [`r-${id}`], boss: 'olga' })),
    person('lead', { roles: ['r-sales'], team: 'North', boss: 'p-manager' }), person('north', { roles: ['r-sales'], team: 'North', boss: 'lead' }),
    person('mixed', { roles: ['r-sales', 'r-warehouse'] }), person('mixed2', { roles: ['r-own', 'r-sales'] }), person('own', { roles: ['r-own'], boss: 'lead' }), person('books', { roles: ['r-own', 'r-accounts'] }),
    person('asks', { roles: ['r-owed'], team: 'North', boss: 'lead' }), person('bot-asks', { agent: { does: 'work' }, boss: 'asks', roles: ['r-owed'] }),
    person('plain', { boss: 'olga' }), person('chief', { boss: 'olga' }), person('under', { boss: 'chief' }),
    person('bot', { agent: { does: 'work', leash: { money: 'ask' } }, boss: 'north' }),
    // An agent works for each sort of person there is, and sees no more than they do.
    person('bot-owner', { agent: { does: 'work' }, boss: 'olga' }), person('bot-manager', { agent: { does: 'work' }, boss: 'p-manager', roles: ['r-manager'] }), person('bot-seller', { agent: { does: 'work' }, boss: 'p-sales', roles: ['r-sales'] }), person('bot-plain', { agent: { does: 'work' }, boss: 'plain' }),
    person('gone', { roles: ['r-sales'], left: '2026-01-01' }), person('guest', { access: 'guest' }),
  ]
  await save(...staff.map((one): Put => ['person', one.id, one]))
  const names = staff.map((one) => one.id), sellers = ['p-sales', 'lead', 'north', 'mixed', 'mixed2', 'own', 'bot', 'gone', 'under']

  // ---- what they do
  const ids: Record<BigKind, string[]> = { order: [], bill: [], payment: [], row: [] }
  let made = 0
  const fresh = (of: BigKind) => { const id = `${of[0]}${Math.floor(roll() * 36 ** 6).toString(36)}${made++}`; ids[of].push(id); return id }
  const at = () => 1_780_000_000_000 + Math.floor(roll() * 9e9)
  const row = (id: string): Any => { const table = pick(['goods', 'people', 'people', 'people', 'jobs', 'notes']); return { id, table, by: pick(names), maker: pick(names), at: at(), made: 1, body: [], values: { name: `n${id}`, ...(table === 'people' ? { rep: maybe(0.7, () => pick(sellers)) } : {}), ...(table === 'jobs' ? { who: [pick(names), pick(names)] } : {}), ...(table === 'goods' ? { left: 3 } : {}) } } }
  const order = (id: string): Any => ({ id, number: id, who: 'Somebody', lines: [{ id: 'l', words: 'x', count: 1, price: 1000 }], currency: 'VND', state: pick(['draft', 'confirmed', 'over']), steps: [], by: pick(sellers), at: at(), whose: maybe(0.3, () => pick(names)), row: maybe(0.7, () => pick(ids.row)) })
  const bill = (id: string): Any => { const way = pick(['in', 'out', 'out']); return { id, way, number: id, who: 'Somebody', lines: [{ id: 'l', words: 'x', count: 1, price: pick([1000, 400_000, 900_000]) }], tax: '0', currency: 'VND', sent: '2026-01-01', due: '2026-01-02', state: 'sent', by: pick(names), at: at(), order: way === 'in' ? maybe(0.7, () => pick(ids.order)) : undefined, seller: maybe(0.1, () => pick(names)), run: way === 'out' ? maybe(0.2, () => pick(['run1', 'run2'])) : undefined } }
  const payment = (id: string): Any => ({ id, dir: 'in', way: 'cash', for: 'part', amount: 1000, currency: 'VND', by: pick(names), at: at(), order: maybe(0.8, () => pick(ids.order)), bill: maybe(0.3, () => pick(ids.bill)) })
  const clean = (one: Any) => JSON.parse(JSON.stringify(one)) as Any
  const makes = { row, order, bill, payment }
  for (const [of, share] of [['row', 0.6], ['order', 1], ['bill', 0.5], ['payment', 1]] as const) await save(...Array.from({ length: Math.round(many * share) }, (): Put => { const id = fresh(of); return [of, id, clean(makes[of](id))] }))
  await big.ready()

  const role = (id: string): Person => ({ ...person(AS_A_ROLE), roles: [id] }) as unknown as Person
  const lookers = (): { name: string; look: Look }[] => {
    const one = (id: string) => box.one('person', id)!
    const asRole = (id: string): Here => { const target = role(id); return { one: ((of: Kind, key: string) => (of === 'person' && key === AS_A_ROLE ? target : box.one(of, key))) as Here['one'], all: ((of: Kind) => (of === 'person' ? [...box.all('person'), target] : box.all(of))) as Here['all'] } }
    return [
      ...names.map((id) => ({ name: id, look: { box, here: box, me: one(id), as: undefined } })),
      ...['p-sales', 'own', 'lead', 'mixed2', 'gone', 'bot'].map((id) => ({ name: `olga as ${id}`, look: { box, here: box, me: one('olga'), as: one(id) } })),
      { name: 'chief as north', look: { box, here: box, me: one('chief'), as: one('north') } },
      { name: 'lead as own', look: { box, here: box, me: one('lead'), as: one('own') } },
      ...['r-sales', 'r-own', 'r-desk'].map((id) => ({ name: `olga as role ${id}`, look: { box, here: asRole(id), me: one('olga'), as: role(id) } })),
    ]
  }
  return { folder, keep, big, box, save, roll, pick, ids, fresh, makes, clean, names, sellers, lookers, snaps }
}
export type World = Awaited<ReturnType<typeof world>>

/** The sure way: all of them, one by one. */
const may = ({ box, here, me, as }: Look, kind: BigKind, one: Kinds[BigKind]) => (!as || sees(box, me.id, kind, one)) && sees(here, (as ?? me).id, kind, one)
export function sure(all: Record<BigKind, Kinds[BigKind][]>, look: Look, kind: BigKind) {
  // What every rule asks for again and again (a run's bills) is read once here, or the sure way takes minutes.
  const once = (on: Here): Here => ({ one: on.one, all: ((of: Kind) => (of in all ? all[of as BigKind] : on.all(of))) as Here['all'] })
  const box = once(look.box), here = look.here === look.box ? box : once(look.here), seen = all[kind].filter((one) => may({ ...look, box, here }, kind, one))
  return { ids: seen.map((one) => one.id), latest: Math.max(0, ...seen.map((one) => (one as { at?: number }).at ?? 0)) }
}
export const allOf = (big: BigTables) => Object.fromEntries(BIG.map((kind) => [kind, big.allOf(kind)])) as Record<BigKind, Kinds[BigKind][]>

/** One change, of every sort there is. */
export const CHANGES: [string, (w: World) => Put[]][] = [
  ['new ones', (w) => (['row', 'order', 'bill', 'payment'] as const).map((of): Put => { const id = w.fresh(of); return [of, id, w.clean(w.makes[of](id))] })],
  ['an edit', (w) => { const id = w.pick(w.ids.order); const had = w.box.one('order', id) as unknown as Any; return had ? [['order', id, { ...had, who: 'Somebody else', at: 1_790_000_000_000 }]] : [] }],
  ['another seller', (w) => Array.from({ length: 5 }, () => w.pick(w.ids.order)).filter((id, n, all) => all.indexOf(id) === n && w.box.one('order', id)).map((id): Put => ['order', id, { ...(w.box.one('order', id) as unknown as Any), by: w.pick(w.sellers) }])],
  ['looked after by another', (w) => { const id = w.pick(w.ids.order), had = w.box.one('order', id) as unknown as Any; return had ? [['order', id, { ...had, whose: w.pick(w.names) }]] : [] }],
  ['the customer goes to another', (w) => w.ids.row.filter((id) => w.box.one('row', id)?.table === 'people').slice(0, 6).map((id): Put => { const had = w.box.one('row', id) as unknown as Any; return ['row', id, { ...had, maker: 'olga', values: { ...(had.values as object), rep: w.pick(w.sellers) } }] })],
  ['an order for another customer', (w) => { const id = w.pick(w.ids.order), had = w.box.one('order', id) as unknown as Any; return had ? [['order', id, { ...had, row: w.pick(w.ids.row) }]] : [] }],
  ['an order gone', (w) => { const id = w.pick(w.ids.order); return w.box.one('order', id) ? [['order', id, null]] : [] }],
  ['a customer gone', (w) => { const id = w.pick(w.ids.row); return w.box.one('row', id) ? [['row', id, null]] : [] }],
  ['a bill for another order', (w) => { const id = w.pick(w.ids.bill), had = w.box.one('bill', id) as unknown as Any; return had ? [['bill', id, { ...had, order: w.pick(w.ids.order), by: w.pick(w.names) }]] : [] }],
  ['a bill gone, and one of a run dearer', (w) => { const id = w.ids.bill.find((one) => w.box.one('bill', one)?.run), other = w.ids.bill.find((one) => one !== id && w.box.one('bill', one)?.run), had = other && (w.box.one('bill', other) as unknown as Any); return [...(id ? [['bill', id, null] as Put] : []), ...(had ? [['bill', other, { ...had, lines: [{ id: 'l', words: 'x', count: 1, price: 700_000 }] }] as Put] : [])] }],
  ['a payment for another', (w) => { const id = w.pick(w.ids.payment), had = w.box.one('payment', id) as unknown as Any; return had ? [['payment', id, w.clean({ ...had, order: w.pick(w.ids.order), bill: undefined })]] : [] }],
  ['a payment gone', (w) => { const id = w.pick(w.ids.payment); return w.box.one('payment', id) ? [['payment', id, null]] : [] }],
  ['a role shows more', (w) => { const had = w.box.one('role', 'r-sales') as unknown as Any; return [['role', 'r-sales', { ...had, parts: { ...(had.parts as object), bills: { sees: 'own', add: true } } }]] }],
  ['somebody gets another role', (w) => [['person', 'north', { ...(w.box.one('person', 'north') as unknown as Any), roles: ['r-own'] }]]],
  ['somebody changes teams', (w) => [['person', 'own', { ...(w.box.one('person', 'own') as unknown as Any), team: 'North' }]]],
  ['another leads the team', (w) => [['house', 'house', { ...(w.box.one('house', 'house') as unknown as Any), teams: [{ id: 't1', name: 'North', lead: 'p-sales' }] }]]],
  ['a column for a person', (w) => { const had = w.box.one('table', 'notes') as unknown as Table; return [['table', 'notes', { ...had, fields: [...had.fields, { id: 'name', name: 'By', type: 'person' }] } as unknown as Any], ...w.ids.row.filter((id) => w.box.one('row', id)?.table === 'notes').slice(0, 9).map((id): Put => { const row = w.box.one('row', id) as unknown as Any; return ['row', id, { ...row, values: { name: 'own' } }] })] }],
  ['somebody leaves', (w) => [['person', 'mixed2', { ...(w.box.one('person', 'mixed2') as unknown as Any), left: '2026-12-01' }]]],
  ['a boss is away', (w) => [['person', 'chief', { ...(w.box.one('person', 'chief') as unknown as Any), away: { until: '2999-01-01', cover: 'plain' } }]]],
  ['a wall around a customer group', (w) => { const rows = w.ids.row.filter((id) => w.box.one('row', id)?.table === 'people').slice(0, 9); const house = w.box.one('house', 'house') as unknown as Any; return [['house', 'house', { ...house, groups: [{ id: 'vip', name: 'VIP', hush: ['r-desk'] }] }], ...rows.map((id): Put => ['buyer', id, { id, group: 'vip', by: 'olga', at: 1 }])] }],
]
