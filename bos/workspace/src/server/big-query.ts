// origin: siso build. Permission-checked SQLite paging and FTS5 search for the four large kinds
// (order, bill, payment, row). Keeps server.ts small while preserving exact sight, View As, role,
// veil and snapshot-consistency rules.
import { getHeapStatistics } from 'node:v8'
import type { Box } from '../base/box.ts'
import { isOwner } from '../base/line.ts'
import { PAGED, type Bill, type Kind, type Kinds, type Order, type Person, type Row, type SearchHit, type Table } from '../base/model.ts'
import { ledBy } from '../base/teams.ts'
import { dayKey } from '../fields/values.ts'
import { leashOf } from '../hands/may.ts'
import { sellers } from '../roles/assignment.ts'
import { hiddenSupplier, limitsOf, raises, showsOwed, teamRestricted } from '../roles/rights.ts'
import { lotOf, tableLot } from '../roles/things.ts'
import { isTalent } from '../talent/who.ts'
import { hushed } from '../trade/hush.ts'
import { isBigKind, type BigKind, type BigTables, type LinkField, type SearchBigKind } from './big-tables.ts'
import { changedIds, idsOfAny, MOST_BEHIND, put, rowsHolding, rowsOf } from './big-shared.ts'
import { ERASED } from './chain.ts'
import { AS_A_ROLE } from './looks.ts'
import type { Snapshot } from './pages.ts'
import { asSeen, sees, type Here } from './sight.ts'
import { veiled } from './veil.ts'

export type Visibility = 'all' | 'none' | 'some'

function personVisibility(world: Here, p: Person | undefined, kind: BigKind): Visibility {
  if (!p || p.left) return 'none'
  if (isTalent(p)) return 'some'
  if (p.access === 'guest') return 'none'
  if (hushed(world, p)) return 'some'
  const limits = limitsOf(world, p)
  if (teamRestricted(world, limits)) return 'some'
  const tills = !p.agent || leashOf(p, 'money') !== 'never'
  if (kind === 'order') {
    if (!tills) return 'none'
    if (!limits.length) return 'all'
    if (limits.some((l) => l.roles.every((r) => lotOf(r, 'orders').sees === 'none'))) return 'none'
    if (limits.every((l) => l.roles.some((r) => lotOf(r, 'orders').sees === 'all'))) return 'all'
    return 'some'
  }
  if (kind === 'bill') {
    if (isOwner(p)) return 'all'
    // Of the bills they are shown those to customers, and no others.
    if (tills && showsOwed(limits) && !limits.every((l) => l.roles.some((r) => lotOf(r, 'bills').sees === 'all'))) return 'some'
    if (p.agent) {
      if (!tills) return 'none'
      if (!limits.length) return 'all'
      if (limits.some((l) => l.roles.every((r) => lotOf(r, 'bills').sees === 'none'))) return 'none'
      if (limits.every((l) => l.roles.some((r) => lotOf(r, 'bills').sees === 'all'))) return 'all'
      return 'some'
    }
    if (limits.length) {
      if (limits.some((l) => l.roles.every((r) => lotOf(r, 'bills').sees === 'none'))) return 'none'
      if (raises(limits, p, 'bill')) return 'all'
    }
    return 'some'
  }
  if (kind === 'payment') {
    if (!tills) return 'none'
    const orderVis = personVisibility(world, p, 'order')
    const billVis = personVisibility(world, p, 'bill')
    // One that is only for a bill is seen by whoever sees that bill, so seeing all orders is not enough.
    if (!limits.length && orderVis === 'all' && billVis === 'all') return 'all'
    if (billVis === 'all' && orderVis === 'all' && limits.every((l) => l.roles.some((r) => lotOf(r, 'bills').sees === 'all'))) return 'all'
    if (orderVis === 'none' && billVis === 'none' && (!limits.length || limits.some((l) => l.roles.every((r) => lotOf(r, 'bills').sees !== 'all')))) return 'none'
    return 'some'
  }
  // row
  if (!limits.length) return 'all'
  if (hiddenSupplier(limits)) return 'some'
  const tables = world.all('table')
  if (limits.every((l) => tables.every((t) => l.roles.some((r) => tableLot(r, t.id).sees === 'all')) && l.roles.some((r) => (r.rest?.sees ?? 'none') === 'all'))) return 'all'
  if (limits.some((l) => tables.every((t) => l.roles.every((r) => tableLot(r, t.id).sees === 'none')) && l.roles.every((r) => (r.rest?.sees ?? 'none') === 'none'))) return 'none'
  return 'some'
}

export function bigVisibility(box: Here, here: Here, me: Person, as: Person | undefined, kind: BigKind): Visibility {
  const targetVis = personVisibility(here, as ?? me, kind)
  if (!as) return targetVis
  const ownerVis = personVisibility(box, me, kind)
  if (ownerVis === 'none' || targetVis === 'none') return 'none'
  if (ownerVis === 'all' && targetVis === 'all') return 'all'
  return 'some'
}

/** Merges SQLite keyset order (`PK(kind, id)`) with a snapshot's write-delta overlay for items changed after `snap.at`. */
function* mergedBigStream<K extends BigKind>(big: BigTables, kind: K, afterId: string, overlay: Map<string, Kinds[Kind] | null> | undefined): Generator<Kinds[K]> {
  const prefix = `${kind}/`
  const ovEntries: [string, Kinds[K] | null][] = []
  if (overlay?.size) {
    for (const [k, v] of overlay) {
      if (!k.startsWith(prefix)) continue
      const id = k.slice(prefix.length)
      if (id > afterId) ovEntries.push([id, v as Kinds[K] | null])
    }
    ovEntries.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
  }
  if (!ovEntries.length) {
    yield* big.iterate(kind, afterId)
    return
  }
  const ovMap = new Map(ovEntries)
  let ovIdx = 0
  for (const row of big.iterate(kind, afterId)) {
    while (ovIdx < ovEntries.length && ovEntries[ovIdx]![0] < row.id) {
      const pre = ovEntries[ovIdx]![1]
      if (pre) yield pre
      ovIdx++
    }
    if (ovIdx < ovEntries.length && ovEntries[ovIdx]![0] === row.id) {
      const pre = ovEntries[ovIdx]![1]
      if (pre) yield pre
      ovIdx++
      continue
    }
    if (ovMap.has(row.id)) continue
    yield row
  }
  while (ovIdx < ovEntries.length) {
    const pre = ovEntries[ovIdx]![1]
    if (pre) yield pre
    ovIdx++
  }
}

/** Projects a snapshot-consistent view of a `Here` over a snapshot's write-delta overlay for permission checks. */
function snapHere(base: Here, overlay: Map<string, Kinds[Kind] | null> | undefined): Here {
  if (!overlay?.size) return base
  return {
    one: ((of: Kind, id: string | null | undefined) => {
      if (!id) return undefined
      const k = `${of}/${id}`
      return overlay.has(k) ? (overlay.get(k) ?? undefined) : base.one(of, id)
    }) as Here['one'],
    all: ((of: Kind) => base.all(of)) as Here['all'],
  }
}

// ---- what each person may see of the large kinds, kept
//
// Whoever sees only some of the orders used to have all of them read and weighed for every opening and every first page. Now the ids they see are
// kept for each person. `sees` still decides on every single record: SQL only proposes which ones to put to it, and only where the role leaves no
// doubt that the others are out (`propose`); otherwise all are put to it, once. After that the log says what was written since, and only
// what hangs on that is weighed again. What the rules read is written down while they decide (`eyesFor`), so a change of anything they looked
// at that has no index of its own ends the list, and it is made anew.

/** So many ids are kept in all, over everybody. The list nobody asked for the longest goes first. */
const MOST_KEPT = 4_000_000
const AT_ONCE = 100
const FIRST_ORDERS = 100
/** Which field of a large record names which other large record. */
const LEADS: { readonly [K in BigKind]?: readonly (readonly [field: LinkField, to: BigKind])[] } = {
  order: [['row', 'row']],
  bill: [['order', 'order'], ['row', 'row']],
  payment: [['order', 'order'], ['bill', 'bill']],
}

export interface Look { box: Here; here: Here; me: Person; as: Person | undefined
  /** The records themselves are wanted, as this person gets them. `all`: as they stand on the disk, for nobody. */ shows?: 'plain' | 'veiled' | 'all' }
export interface SeenList {
  readonly kind: BigKind
  /** In order. Never written in: a change makes a new one, so whoever holds one keeps what they had. */
  ids: readonly string[]
  /** The newest `at` among them. Nothing: it is to be looked up again. */
  latest: number | undefined
  pos: number
  readonly day: string
  /** The small kinds the rules looked at. */
  readonly small: Map<Kind, Set<string> | 'all'>
  /** `order.row`: a verdict read the record at the end of that field. */
  readonly along: Set<string>
  /** Read in a way no index tells of: `kind/id` or `run/id`, and which of ours hang on it. */
  readonly odd: Map<string, Set<string>>
  /** A verdict asked for all of a large kind. Then nothing can be kept. */
  wide: boolean
  /** The records as they get them, by id, and in the order of `ids` once somebody asked for that. A change makes a new row of them too. */
  shown?: Map<string, Kinds[BigKind]>
  row?: Kinds[BigKind][]
  /** When somebody last asked for them. */
  used?: number
}
const listOf = (kind: BigKind, pos: number, day: string): SeenList => ({ kind, ids: [], latest: undefined, pos, day, small: new Map(), along: new Set(), odd: new Map(), wide: false })

/** The same world, that writes down what is asked of it while one record is weighed. */
function eyesFor(big: BigTables, look: Look, list: SeenList) {
  let now: Kinds[BigKind] | undefined, got: { kind: BigKind; one: Kinds[BigKind] }[] = [], bigReads = 0
  /** Records that are in memory anyway, and are as they stand on the disk for as long as nobody else gets a turn. */
  let near: ReadonlyMap<Kind, ReadonlyMap<string, Kinds[BigKind]>> | undefined
  /** What the ones being weighed lead to, read together instead of one by one. */
  let ahead: Map<Kind, Map<string, Kinds[BigKind]>> | undefined
  function readAhead(some: readonly Kinds[BigKind][]) {
    const out = new Map<Kind, Map<string, Kinds[BigKind]>>()
    const lead = (kind: BigKind, ones: Iterable<Kinds[BigKind]>) => {
      for (const [field, to] of LEADS[kind] ?? []) {
        if (!list.along.has(`${kind}.${field}`)) continue
        const known = out.get(to) ?? new Map<string, Kinds[BigKind]>(), ids = new Set<string>()
        for (const one of ones) { const id = (one as unknown as Record<string, unknown>)[field]; if (typeof id === 'string' && !known.has(id) && !near?.get(to)?.has(id)) ids.add(id) }
        if (!ids.size) continue
        const found = big.many(to, [...ids])
        for (const [id, one] of found) known.set(id, one)
        out.set(to, known)
        lead(to, found.values())
      }
    }
    lead(list.kind, some)
    return out
  }
  const hang = (key: string) => { const had = list.odd.get(key); if (had) had.add(now!.id); else list.odd.set(key, new Set([now!.id])) }
  const watch = (world: Here): Here & { hasOrderForRow(id: string): boolean } => ({
    // A supplier only counts as a customer while at least one sale links to it.
    hasOrderForRow(id) {
      bigReads++
      if (now) hang('customer/' + id)
      return big.idsBy('order', 'row', id).length > 0
    },
    one: ((of: Kind, id: string | null | undefined) => {
      const found = (near && id && (world === look.box || world === look.here) && look.box === look.here ? near.get(of)?.get(id) ?? ahead?.get(of)?.get(id) : undefined) ?? world.one(of, id)
      if (!id) return found
      if (!isBigKind(of)) {
        const had = list.small.get(of)
        if (!had) list.small.set(of, new Set([id])); else if (had !== 'all') had.add(id)
        return found
      }
      bigReads += 1
      if (now && !(of === list.kind && id === now.id)) {
        const way = got.flatMap((each) => (LEADS[each.kind] ?? []).filter(([field, to]) => to === of && (each.one as unknown as Record<string, unknown>)[field] === id).map(([field]) => `${each.kind}.${field}`))
        if (way.length) for (const step of way) list.along.add(step)
        else hang(`${of}/${id}`)
        if (found) got.push({ kind: of, one: found as Kinds[BigKind] })
      }
      return found
    }) as Here['one'],
    all: ((of: Kind) => {
      if (!isBigKind(of)) { list.small.set(of, 'all'); return world.all(of) }
      bigReads += 1
      // What a payment run comes to: the rules look for the bills of the same run among all of them (`inRun`).
      const run = of === 'bill' && now && list.kind === 'bill' ? (now as Bill).run : undefined
      if (run) { hang(`run/${run}`); return big.allBy('bill', 'run', run) }
      list.wide = true
      return world.all(of)
    }) as Here['all'],
  })
  const box = watch(look.box), here = look.as ? watch(look.here) : box, { me, as } = look, who = (as ?? me).id
  /** What they get of it is worked out while it is weighed, so what that hangs on is written down with the rest. */
  const show = (one: Kinds[BigKind]) => {
    const seen = look.shows === 'all' ? one : asSeen(here, who, list.kind, one), some = look.shows === 'veiled' ? veiled(list.kind, one, seen) : seen
    if (some) list.shown!.set(one.id, some); else list.shown!.delete(one.id)
    return !!some
  }
  const weigh = (one: Kinds[BigKind]): boolean => {
    if (look.shows === 'all') return show(one)
    if (look.shows) { const yes = verdict(one, true); if (!yes) list.shown!.delete(one.id); return yes }
    return verdict(one)
  }
  const verdict = (one: Kinds[BigKind], shows = false) => {
    now = one; got = [{ kind: list.kind, one }]
    try {
      if (shows) return (!as || one.id === AS_A_ROLE || sees(box, me.id, list.kind, one)) && sees(here, who, list.kind, one) && show(one)
      return (!as || one.id === AS_A_ROLE || sees(box, me.id, list.kind, one)) && sees(here, who, list.kind, one)
        && (!isTalent(as ?? me) || !!asSeen(here, who, list.kind, one))
    } finally { now = undefined }
  }
  return {
    weigh,
    /** One after another, without a pause: until it is done nothing on the disk changes, so what is in memory of it is asked first. */
    each(some: Iterable<Kinds[BigKind]>, yes: (one: Kinds[BigKind]) => void) { near = atHand(big, look) ?? new Map(); const all = [...some]; ahead = look.box === look.here ? readAhead(all) : undefined; try { for (const one of all) if (weigh(one)) yes(one) } finally { near = ahead = undefined } },
    /** For one of a kind of which they see all (`bigVisibility`): only what they get of it is still to be worked out. */
    shown(one: Kinds[BigKind]): boolean { now = one; got = [{ kind: list.kind, one }]; try { return show(one) } finally { now = undefined } },
    /** The same two worlds, for whoever proposes: what they look at counts as looked at too. */
    look: { ...look, box, here } satisfies Look,
    /** One stands for all that have the same in `field`, as long as nothing else about it was looked at. Nothing: they have to be weighed one by one. */
    weighAlike(one: Kinds[BigKind], field: LinkField): boolean | undefined {
      let more = false
      const before = bigReads
      const shy = new Proxy(one, {
        get(on, key) { if (key !== field) more = true; return Reflect.get(on, key) as unknown },
        has(on, key) { more = true; return Reflect.has(on, key) },
        ownKeys(on) { more = true; return Reflect.ownKeys(on) },
        getOwnPropertyDescriptor(on, key) { more = true; return Reflect.getOwnPropertyDescriptor(on, key) },
      })
      const says = (!as || sees(box, me.id, list.kind, shy)) && sees(here, who, list.kind, shy)
      return more || bigReads !== before || isTalent(as ?? me) ? undefined : says
    },
  }
}

/** Everybody whose things may count as somebody's own (`near` in roles/rights.ts): themselves, the agents that work for them, the teams they lead. Rather too many. */
function nearTo(world: Here, who: Person): Set<string> {
  const out = new Set([who.id, ...ledBy(world, who.id)])
  for (const one of world.all('person')) if (one.agent && one.boss === who.id) out.add(one.id)
  return out
}
/** The limit that lets least through: of this part its roles show their own at most. */
const ownOnly = (limits: ReturnType<typeof limitsOf>, part: 'orders' | 'bills') => limits.find((limit) => limit.roles.every((role) => lotOf(role, part).sees !== 'all'))

type Proposal = { ids: Set<string> }
/** Which records could be theirs at all. Every other one is out for certain, by the rule named at each line. Nothing: no telling, so all are weighed. */
function* propose(big: BigTables, look: Look, kind: BigKind, along: Set<string>, visible: (kind: BigKind) => Generator<void, readonly string[] | undefined>): Generator<void, Proposal | undefined> {
  const { me, as } = look, who = as ?? me, world = as ? look.here : look.box
  // Talents, guests and whoever stands before a wall of a customer group see by rules of their own.
  if (isTalent(who) || who.access === 'guest' || hushed(world, who)) return undefined
  const limits = limitsOf(world, who)
  // A team id need not contain a single member id. The seller index cannot narrow this set.
  if (teamRestricted(world, limits)) return undefined
  if (kind === 'order') {
    // lets(): `ours(by) || ours(whose) || ownRow(row)`.
    const limit = ownOnly(limits, 'orders')
    if (!limit) return undefined
    // Left out because of its row, so when that row changes it has to be put to them after all.
    along.add('order.row')
    const near = nearTo(world, limit.who), ids = new Set<string>()
    for (const one of near) { for (const id of big.idsBy('order', 'by', one)) ids.add(id); for (const id of big.idsBy('order', 'whose', one)) ids.add(id) }
    yield
    // An open pool includes rows with no active seller. Those rows need
    // not contain the reader's id anywhere. Follow only their indexed sales.
    for (const table of world.all('table')) {
      const rule = table.assignment
      if (!rule || !rule.unassigned || (rule.follows && !rule.follows.includes('orders'))) continue
      const rows = yield* rowsOf(big, table.id)
      for (let i = 0; i < rows.length; i += AT_ONCE) {
        for (const row of big.many('row', rows.slice(i, i + AT_ONCE)).values()) {
          if (sellers(world, row.values[rule.field])?.length !== 0) continue
          for (const id of big.idsBy('order', 'row', row.id)) ids.add(id)
        }
        yield
      }
    }
    // ownRow(): somebody near is its maker, or stands in a field for a person. Either way the id is written in the row.
    if (near.size > 200) return undefined
    const rows = yield* rowsHolding(big, near, () => world.all('person').map((one) => one.id))
    for (const id of yield* idsOfAny(big, 'order', 'row', rows)) ids.add(id)
    return { ids }
  }
  if (kind === 'payment') {
    // roleSees(): the order or the invoice it is for is seen. One for neither is only for who sees all bills.
    if (!ownOnly(limits, 'bills')) return undefined
    for (const [from, ways] of Object.entries(LEADS)) for (const [field] of ways) along.add(`${from}.${field}`)
    const ids = new Set<string>()
    for (const paper of ['order', 'bill'] as const) {
      const seen = yield* visible(paper)
      if (!seen) return undefined
      for (const id of yield* idsOfAny(big, 'payment', paper, seen)) ids.add(id)
    }
    return { ids }
  }
  return undefined
}

/** Which records of the list's kind hang on this one, by what the verdicts really followed. */
function hangingOn(big: BigTables, list: SeenList, of: BigKind, id: string, out: Set<string>, was?: Record<string, unknown> | null, seen = new Set<string>()) {
  const key = `${of}/${id}`
  if (seen.has(key)) return
  seen.add(key)
  if (of === list.kind) out.add(id)
  for (const one of list.odd.get(key) ?? []) out.add(one)
  if (of === 'order' && list.kind === 'row' && list.odd.size) {
    for (const row of [was?.row, big.one('order', id)?.row]) {
      if (typeof row === 'string') for (const one of list.odd.get('customer/' + row) ?? []) out.add(one)
    }
  }
  if (of === 'bill') for (const run of [(big.one('bill', id) as Bill | undefined)?.run, was?.run]) if (typeof run === 'string') for (const one of list.odd.get(`run/${run}`) ?? []) out.add(one)
  for (const kind of ['order', 'bill', 'payment'] as const) for (const [field, to] of LEADS[kind]!) {
    if (to === of && list.along.has(`${kind}.${field}`)) for (const one of big.idsBy(kind, field, id)) hangingOn(big, list, kind, one, out, null, seen)
  }
}

type Kept = { lists: Map<string, SeenList>; making: Map<string, Promise<void>>; turn: Promise<unknown>; sweep?: ReturnType<typeof setInterval> }
const keeps = new WeakMap<BigTables, Kept>()
const keptBy = (big: BigTables): Kept => { let had = keeps.get(big); if (!had) keeps.set(big, (had = { lists: new Map(), making: new Map(), turn: Promise.resolve() })); return had }
const calledIn = (one: Person | undefined) => (!one ? '' : one.id === AS_A_ROLE ? JSON.stringify(one) : one.id)
const nameOf = ({ me, as, shows }: Look, kind: BigKind) => (shows === 'all' ? `${kind}\0` : `${kind}\0${calledIn(me)}\0${calledIn(as)}${shows ? `\0${shows}` : ''}`)

/** The one copy of each record that all share, of the kinds of which it is there and is what the disk says now. */
function atHand(big: BigTables, look: Look): ReadonlyMap<Kind, ReadonlyMap<string, Kinds[BigKind]>> | undefined {
  const { lists } = keptBy(big), out = new Map<Kind, ReadonlyMap<string, Kinds[BigKind]>>()
  for (const of of PAGED) { const every = lists.get(`${of}\0`); if (every?.shown && catchUp(big, { ...look, shows: 'all' }, every)) out.set(of, every.shown) }
  return out.size ? out : undefined
}

/** Brings a list up to what is on the disk. False: it cannot be, make it anew. */
function catchUp(big: BigTables, look: Look, list: SeenList): boolean {
  if (list.day !== dayKey(Date.now())) return false
  const since = big.changes(list.pos, MOST_BEHIND)
  if (!since) return false
  if (!since.length) return true
  const touched = new Set<string>(), seen = new Set<string>()
  for (const { of, item, was } of since) {
    if (of === ERASED) return false
    if (isBigKind(of)) { hangingOn(big, list, of, item, touched, was, was?.run ? new Set() : seen); continue }
    const read = list.small.get(of)
    if (read === 'all' || read?.has(item)) return false
  }
  if (touched.size) {
    const eyes = eyesFor(big, look, list), says = new Map<string, boolean>(), ones = big.many(list.kind, [...touched])
    for (const id of touched) {
      const one = ones.get(id), yes = !!one && eyes.weigh(one)
      says.set(id, yes)
      if (list.latest === undefined) continue
      const at = yes && 'at' in one && typeof one.at === 'number' ? one.at : 0
      // Whether it was the newest is not known any more.
      if (at >= list.latest) list.latest = at
      else list.latest = undefined
    }
    if (list.wide) return false
    for (const [id, yes] of says) if (!yes) list.shown?.delete(id)
    const had = list.ids, row = list.row
    list.ids = changedIds(had, says)
    // The same ids: only the records that changed are new.
    if (row && list.ids === had) { list.row = [...row]; for (const [id, yes] of says) if (yes) list.row[put(had, id)] = list.shown!.get(id)! } else delete list.row
  }
  list.pos = since.at(-1)!.n
  return true
}

/** Makes a list, a bit at a time. What is written meanwhile is made good afterwards, from the log. */
function* make(big: BigTables, look: Look, kind: BigKind): Generator<void, SeenList | undefined> {
  const list = listOf(kind, big.logN(), dayKey(Date.now()))
  if (look.shows) list.shown = new Map()
  const eyes = eyesFor(big, look, list), ids: string[] = []
  const weigh = (some: Iterable<Kinds[BigKind]>) => eyes.each(some, (one) => { ids.push(one.id) })
  if (look.shows && look.shows !== 'all') {
    // Which of them are theirs is known or is worked out first, without the records. What they get is made of one copy of each record that all share.
    const { shows: _, ...plain } = look, world = eyes.look, vis = bigVisibility(world.box, world.here, look.me, look.as, kind), mine = vis === 'some' ? yield* keep(big, plain, kind) : undefined
    // An empty projection still depends on records ruled out by the id
    // list. A handover can admit a previously invisible order or payment.
    if (mine) {
      for (const field of mine.along) list.along.add(field)
      for (const [key, ids] of mine.odd) list.odd.set(key, new Set(ids))
      for (const kind of mine.small.keys()) list.small.set(kind, 'all')
    }
    // Who they are is in this too, also when there is no record to weigh.
    world.box.one('person', look.me.id); world.here.one('person', (look.as ?? look.me).id)
    if (vis === 'none') { /* No record is read to say so. */ }
    else if (mine && (big.count(kind) > mostHeld() || mine.ids.length * 4 < big.count(kind))) for (let n = 0; n < mine.ids.length; n += AT_ONCE) { weigh(big.many(kind, mine.ids.slice(n, n + AT_ONCE)).values()); yield }
    else {
      const every = (yield* keep(big, { ...plain, shows: 'all' }, kind))!, some = mine?.ids ?? every.ids
      every.used = Date.now()
      for (let n = 0; n < some.length; n += AT_ONCE) { const ones = some.slice(n, n + AT_ONCE).flatMap((id) => every.shown!.get(id) ?? []); if (vis === 'all') { for (const one of ones) if (eyes.shown(one)) ids.push(one.id) } else weigh(ones); yield }
    }
  } else if (kind === 'row' && !look.shows) {
    // Most roles show a whole table or nothing of it. Then one row of it speaks for all.
    const tables = eyes.look.box.all('table')
    for (const table of tables) {
      const all = yield* rowsOf(big, table.id)
      if (!all.length) continue
      const first = big.one('row', all[0]!), alike = first && eyes.weighAlike(first, 'table')
      if (alike !== undefined) { if (alike) for (const id of all) ids.push(id); yield; continue }
      for (let n = 0; n < all.length; n += AT_ONCE) { weigh(big.many('row', all.slice(n, n + AT_ONCE)).values()); yield }
    }
    // A row of a table that is not there any more is nobody's, but that is for the rules to say.
    const known = new Set(tables.map((one) => one.id))
    for (const t of big.valuesOf('row', 'table')) if (!known.has(t)) weigh(big.many('row', big.idsBy('row', 'table', t)).values())
  } else {
    // What is proposed is what the one looked at could see. Somebody looking as them may see a payment by its bill and they by its order, so the two are not put together before the end.
    const could = look.shows ? undefined : yield* propose(big, eyes.look, kind, list.along, function* (of) {
      const alone: Look = { box: look.here, here: look.here, me: look.as ?? look.me, as: undefined }
      const vis = personVisibility(eyes.look.here, alone.me, of)
      // All of them: going through the payments themselves is shorter.
      return vis === 'none' ? [] : vis === 'all' ? undefined : (yield* keep(big, alone, of))?.ids
    })
    if (could) {
      const all = [...could.ids]
      for (let n = 0; n < all.length; n += AT_ONCE) { weigh(big.many(kind, all.slice(n, n + AT_ONCE)).values()); yield }
    } else {
      for (let after = ''; ;) {
        const some = big.page(kind, after, AT_ONCE)
        weigh(some)
        if (some.length < AT_ONCE || list.wide) break
        after = some.at(-1)!.id
        yield
      }
    }
  }
  if (list.wide) return undefined
  list.ids = ids.sort((a, z) => (a < z ? -1 : a > z ? 1 : 0))
  return list
}

/** The list as it is on the disk now: kept, brought up to date or made. Nothing: it cannot be kept, and whoever asks has to weigh everything. */
function* keep(big: BigTables, look: Look, kind: BigKind): Generator<void, SeenList | undefined> {
  if (!big.linksReady()) return undefined
  const { lists } = keptBy(big), name = nameOf(look, kind)
  for (;;) {
    let had = lists.get(name)
    if (had && !catchUp(big, look, had)) had = undefined
    lists.delete(name)
    if (had) { lists.set(name, had); if (had.shown) had.used = Date.now(); return had }
    const made = yield* make(big, look, kind)
    if (!made) return undefined
    lists.set(name, made)
    if (made.shown) { made.used = Date.now(); letGo(big); letGoOver(big, name) }
    let many = 0
    for (const one of lists.values()) many += one.ids.length
    for (const [key, one] of lists) { if (many <= MOST_KEPT || key === name) break; lists.delete(key); many -= one.ids.length }
    // Once more round: what was written while it was made.
  }
}
/** Records are held for whoever is at work with them, and for nobody else. */
const HELD_FOR = 90_000
/** So many are held for all of them together, about: a look at a record costs some 3 kB. Who asked longest ago lets go first. */
export const mostHeld = () => Math.min(120_000, Math.floor(getHeapStatistics().heap_size_limit / 10_000))
function letGoOver(big: BigTables, but: string) {
  const { lists } = keptBy(big), shown = [...lists].filter(([, one]) => one.shown).sort(([, a], [, z]) => (a.used ?? 0) - (z.used ?? 0))
  let many = shown.reduce((n, [, one]) => n + one.ids.length, 0)
  for (const [key, one] of shown) { if (many <= mostHeld() * 3) break; if (key === but) continue; lists.delete(key); many -= one.ids.length }
}
function letGo(big: BigTables) {
  const kept = keptBy(big)
  if (kept.sweep) return
  kept.sweep = setInterval(() => {
    const now = Date.now()
    let some = false
    for (const [key, one] of kept.lists) if (one.shown) { if (now - (one.used ?? 0) > HELD_FOR) kept.lists.delete(key); else some = true }
    if (!some) { clearInterval(kept.sweep); kept.sweep = undefined }
  }, HELD_FOR / 3)
  ;(kept.sweep as { unref?: () => void }).unref?.()
}
const atOnce = <T>(work: Generator<void, T>): T => { for (;;) { const step = work.next(); if (step.done) return step.value } }

/** What this person sees of a large kind, as it stands now. */
export const seenList = (big: BigTables, look: Look, kind: BigKind): SeenList | undefined => atOnce(keep(big, look, kind))

/** The newest `at` among what they see, found from the newest end. */
export function latestOf(big: BigTables, list: SeenList): number {
  if (list.latest !== undefined) return list.latest
  let latest = 0
  if (list.ids.length) {
    // Few: ask for each. Many: the first that is theirs comes soon.
    if (list.ids.length <= 200) for (const one of big.many(list.kind, list.ids).values()) { if ('at' in one && typeof one.at === 'number' && one.at > latest) latest = one.at }
    else for (const row of big.stream("SELECT id, COALESCE(json_extract(value, '$.at'), 0) AS at FROM items WHERE kind = ? ORDER BY COALESCE(json_extract(value, '$.at'), 0) DESC, id ASC", list.kind)) {
      const id = String(row.id)
      if (list.ids[put(list.ids, id)] === id) { latest = Number(row.at); break }
    }
  }
  return (list.latest = latest)
}

/** A few milliseconds of work, then whoever waits, and so on. */
export async function inBites<T>(settled: () => boolean, start: () => Generator<void, T> | undefined): Promise<T | undefined> {
  const pause = () => new Promise<void>(done => setImmediate(() => setImmediate(done)))
  while (!settled()) await pause()
  const steps = start()
  if (!steps) return undefined
  for (;;) {
    // Several openings, the book and a report may all be advancing together.
    // Batch cheap steps, then leave a full turn for sockets and compression.
    if (settled()) {
      const until = performance.now() + 1
      do { const step = steps.next(); if (step.done) return step.value } while (performance.now() < until)
    }
    await pause()
  }
}

/** The records of a large kind as one person gets them, for work that has to go through them. `now`: they are at hand, or can be brought up to
 *  date from the log. `ready`: reads them in bites, one reader after another. `atOnce`: reads them now, and everybody waits. */
export function theirRecords(big: BigTables, lookNow: () => Look | undefined, settled: () => boolean) {
  const inOrder = (list: SeenList) => (list.row ??= list.ids.map((id) => list.shown!.get(id)!))
  /** For whom nothing can be kept (`wide`): read for this once. */
  function* once(look: Look, kind: BigKind): Generator<void, Kinds[BigKind][]> {
    const list = listOf(kind, 0, ''), out: Kinds[BigKind][] = []
    list.shown = new Map()
    const eyes = eyesFor(big, look, list)
    for (let after = ''; ;) {
      const some = big.page(kind, after, AT_ONCE)
      for (const one of some) if (eyes.weigh(one)) out.push(list.shown.get(one.id)!)
      list.shown.clear()
      if (some.length < AT_ONCE) return out
      after = some.at(-1)!.id
      yield
    }
  }
  function* read(look: Look, kind: BigKind): Generator<void, { list?: SeenList; row?: Kinds[BigKind][] }> {
    const list = yield* keep(big, look, kind)
    return list ? { list } : { row: yield* once(look, kind) }
  }
  return {
    /** Which of them this person may see, without the records. Nothing: nothing can be kept for them, and each has to be weighed. */
    *ids(kind: BigKind): Generator<void, readonly string[] | undefined> {
      const look = lookNow()
      if (!look) return []
      const { shows: _, ...plain } = look
      return (yield* keep(big, plain, kind))?.ids
    },
    now(kind: BigKind): Kinds[BigKind][] | undefined {
      const look = lookNow()
      if (!look) return []
      if (!settled() || !big.linksReady()) return undefined
      const { lists } = keptBy(big), had = lists.get(nameOf(look, kind))
      if (!had || !catchUp(big, look, had)) return undefined
      had.used = Date.now()
      return inOrder(had)
    },
    ready(kind: BigKind): Promise<Kinds[BigKind][] | undefined> {
      const kept = keptBy(big), mine = kept.turn.then(() => inBites(settled, () => { const look = lookNow(); return look && read(look, kind) }))
      kept.turn = mine.catch(() => {})
      return mine.then((said) => said?.row)
    },
    atOnce(kind: BigKind): Kinds[BigKind][] { const look = lookNow(); if (!look) return []; if (!settled()) return atOnce(once(look, kind)); const { list, row } = atOnce(read(look, kind)); return list ? inOrder(list) : row! },
  }
}

/** A read-only first look. Do not count, or put a partial list in the cache. The time index
 *  gives the order, and the same rules as for a full list decide who can see each record. */
export function* newestOrders(big: BigTables, look: Look, shut: boolean, firstScreen = false): Generator<void, Order[]> {
  const { box, here, me, as } = look
  if (!big.kindAtReady() || !big.linksReady()) return []
  const visibility = bigVisibility(box, here, me, as, 'order')
  if (visibility === 'none') return []
  const visible = (one: Order) => {
    const who = (as ?? me).id
    if ((as && !sees(box, me.id, 'order', one)) || !sees(here, who, 'order', one)) return
    const seen = asSeen(here, who, 'order', one)
    return shut ? veiled('order', one, seen) : seen
  }
  if (firstScreen) {
    // Home requests the full snapshot next. For the first screen, stop
    // at five visible sales and never build a customer index or collect ids.
    // Read and project in the same turn so there is no stale permission to reuse.
    const out: Order[] = []
    let last: Order | undefined
    const size = visibility === 'all' ? 5 : AT_ONCE
    for (let read = 0; read < 500; read += size) {
      const page = big.pageByAt('order', size, last && (last.at ?? 0), last?.id)
      // Permission checks follow the customer. Warm those lookups together.
      if (visibility === 'some') big.getByIds('row', page.flatMap(one => one.row ? [one.row] : []))
      for (const one of page) {
        const shown = visible(one)
        if (shown) out.push(shown)
        if (out.length === 5) return out
      }
      if (page.length < size) break
      last = page.at(-1)
    }
    return out
  }
  const list = listOf('order', big.logN(), dayKey(Date.now())), eyes = eyesFor(big, { box, here, me, as }, list)
  const found: string[] = [], weigh = (orders: Iterable<Order>) => eyes.each(orders, (one) => found.push(one.id))
  type Place = Pick<Order, 'id' | 'at'>
  const newest = (a: Place, b: Place) => (b.at ?? 0) - (a.at ?? 0) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
  let through: Place | undefined
  for (let read = 0; ; read += AT_ONCE) {
    const page = big.pageByAt('order', AT_ONCE, through && (through.at ?? 0), through?.id)
    weigh(page)
    through = page.length < AT_ONCE ? undefined : page.at(-1)
    if (!through || found.length >= FIRST_ORDERS || list.wide) break
    yield
    if (read + AT_ONCE !== 2_000) continue
    // Few sales of their own. Follow the seller and their customers instead of reading the whole shop.
    const possible = yield* propose(big, eyes.look, 'order', list.along, function* () { return undefined })
    if (!possible) continue
    const ids = [...possible.ids], rest: Place[] = []
    for (let n = 0; n < ids.length; n += AT_ONCE) {
      const some = ids.slice(n, n + AT_ONCE)
      for (const row of big.stream(`SELECT id, COALESCE(json_extract(value, '$.at'), 0) AS at FROM items WHERE kind = 'order' AND id IN (${some.map(() => '?')})`, ...some)) {
        const one = { id: String(row.id), at: Number(row.at) }
        if (newest(through, one) < 0) rest.push(one)
      }
      yield
    }
    rest.sort(newest)
    through = undefined
    for (let n = 0; n < rest.length; n += AT_ONCE) {
      const some = rest.slice(n, n + AT_ONCE)
      weigh(big.many('order', some.map(one => one.id)).values())
      if (found.length >= FIRST_ORDERS) { through = some.at(-1); break }
      yield
    }
    break
  }
  // Include new sales and handovers during the walk. Recheck and project in the same turn as the reply.
  list.ids = [...new Set(found)].sort()
  if (list.wide || !catchUp(big, look, list)) return []
  const orders = [...big.many('order', list.ids).values()].filter(one => !through || newest(one, through) <= 0).sort(newest)
  const out: Order[] = []
  for (const one of orders) {
    const shown = visible(one)
    if (shown) out.push(shown)
    if (out.length === FIRST_ORDERS) break
  }
  return out
}

/** Makes what this person needs before they ask, a few milliseconds at a time, so nobody else waits for it. `settled`: the disk and the
 *  world in memory say the same just now. Without that a list could be made of the old rules and the new number. */
export async function makeReady(big: BigTables, lookNow: () => Look | undefined, settled: () => boolean, only?: BigKind): Promise<void> {
  if (!big.linksReady() || !big.datesReady()) return
  const kept = keptBy(big)
  // Queue one list at a time. A page can join the work for its list without
  // waiting for all the bills, payments and rows for every other opening.
  // Orders and their customers can open while the money lists are still being made.
  const kinds: readonly BigKind[] = only ? [only] : ['order', 'row', 'bill', 'payment']
  for (const kind of kinds) {
    const look = lookNow()
    if (!look || bigVisibility(look.box, look.here, look.me, look.as, kind) !== 'some') continue
    const name = nameOf(look, kind), list = kept.lists.get(name)
    if (list && settled() && catchUp(big, look, list)) continue
    const had = kept.making.get(name)
    if (had) { await had; continue }
    const work = async () => {
      await inBites(settled, () => {
        const now = lookNow()
        return now && bigVisibility(now.box, now.here, now.me, now.as, kind) === 'some' ? keep(big, now, kind) : undefined
      })
    }
    const mine = kept.turn.then(work).finally(() => { kept.making.delete(name) })
    kept.making.set(name, mine)
    kept.turn = mine.catch(() => {})
    await mine
  }
}

/** Somebody waits for a page of theirs. Work that nobody waits for with a page goes after it. */
export const someoneWaits = (big: BigTables) => !!keeps.get(big)?.making.size

/** What a page that was opened before some writes goes on showing. The writes since are in `overlay`, as things stood before them. */
const frozen = new WeakMap<Snapshot, Map<Kind, readonly string[]>>()
function idsAt(big: BigTables, look: Look, kind: BigKind, snap: Snapshot): readonly string[] | undefined {
  let had = frozen.get(snap)
  if (!had) frozen.set(snap, (had = new Map()))
  const known = had.get(kind)
  if (known) return known
  const list = seenList(big, look, kind)
  if (!list) return undefined
  let ids = list.ids
  if (snap.overlay?.size) {
    const back = new Set<string>()
    for (const key of snap.overlay.keys()) { const cut = key.indexOf('/'), of = key.slice(0, cut) as Kind; if (isBigKind(of)) hangingOn(big, list, of, key.slice(cut + 1), back, snap.overlay.get(key) as unknown as Record<string, unknown> | null) }
    const was: Look = { ...look, box: snapHere(look.box, snap.overlay), here: snapHere(look.here, snap.overlay) }
    const eyes = eyesFor(big, was, listOf(kind, 0, '')), says = new Map<string, boolean>()
    for (const id of back) { const one = was.box.one(kind, id); says.set(id, !!one && eyes.weigh(one)) }
    ids = changedIds(ids, says)
  }
  had.set(kind, ids)
  return ids
}

export function readBigPage(params: {
  big: BigTables
  box: Here
  here: Here
  me: Person
  as: Person | undefined
  shut: boolean
  kind: BigKind
  snap: Snapshot
  offset: number
  limit: number
  token: (key: string, kind: Kind, start: number) => string
  key: string
}): { rows: Kinds[BigKind][]; at: number; total: number; nextCursor: string | null } | undefined {
  const { big, box, here, me, as, shut, kind, snap, offset, limit, token, key } = params
  const whoId = (as ?? me).id
  const sBox = snapHere(box, snap.overlay)
  const sHere = as ? snapHere(here, snap.overlay) : sBox
  const vis = bigVisibility(sBox, sHere, me, as, kind)
  const project = (one: Kinds[BigKind]): Kinds[BigKind] | null => {
    const shown = asSeen(sHere, whoId, kind, one)
    return (shut ? veiled(kind, shown, shown) : shown) as Kinds[BigKind] | null
  }
  const canSee = (one: Kinds[BigKind]) => (!as || one.id === AS_A_ROLE || sees(sBox, me.id, kind, one)) && sees(sHere, whoId, kind, one)

  // Whoever sees only some of them: from the ids that are kept for them. Each one that goes out is still put to the rules.
  const ids = vis === 'some' && !(box as Partial<Box>).hasStaged?.(kind) ? idsAt(big, { box, here: as ? here : box, me, as }, kind, snap) : undefined
  if (ids) {
    if (offset > 0 && offset >= ids.length) return undefined
    const rows: Kinds[BigKind][] = []
    let bytes = 0, next = offset
    for (const end = Math.min(ids.length, offset + limit); next < end;) {
      const some = ids.slice(next, Math.min(end, next + 200))
      // Keep frequently opened first pages in the bounded record cache. Never
      // cache the verdict or projection, or fill the cache with a whole report.
      const live = offset === 0 && limit <= AT_ONCE ? big.getByIds(kind, some) : big.many(kind, some)
      let full = false
      for (const id of some) {
        const key = `${kind}/${id}`, one = snap.overlay?.has(key) ? (snap.overlay.get(key) as Kinds[BigKind] | null) : live.get(id)
        const shown = one && canSee(one) ? project(one) : null
        if (shown && limit > 250) {
          bytes += Buffer.byteLength(JSON.stringify(shown)) + 1
          if (rows.length > 0 && bytes > 2_000_000) { full = true; break }
        }
        next += 1
        if (shown) rows.push(shown)
      }
      if (full) break
    }
    return { rows, at: snap.at, total: ids.length, nextCursor: next < ids.length ? token(key, kind, next) : null }
  }

  let totals = snap.totals
  if (!totals) snap.totals = totals = new Map()
  let offsets = snap.offsets
  if (!offsets) snap.offsets = offsets = new Map()
  let kindOffsets = offsets.get(kind)
  if (!kindOffsets) offsets.set(kind, kindOffsets = new Map([[0, '']]))

  let total = totals.get(kind)
  if (total === undefined) {
    if (vis === 'none') {
      total = 0
    } else if (vis === 'all' && !shut) {
      total = big.count(kind)
      if (snap.overlay?.size) {
        // Adjust count for items added/deleted after snap.at (rare: only when a write landed before first read of this kind).
        const prefix = `${kind}/`
        for (const [k, pre] of snap.overlay) {
          if (!k.startsWith(prefix)) continue
          const id = k.slice(prefix.length)
          const live = big.one(kind, id) !== undefined
          if (pre && !live) total += 1
          else if (!pre && live) total -= 1
        }
      }
    } else {
      let n = 0
      for (const item of mergedBigStream(big, kind, '', snap.overlay)) {
        if (canSee(item) && project(item)) n++
      }
      total = n
    }
    totals.set(kind, total)
  }

  if (offset > 0 && offset >= total) return undefined
  if (total === 0) return { rows: [], at: snap.at, total: 0, nextCursor: null }

  const afterId = kindOffsets.get(offset)
  if (afterId === undefined) return undefined

  const rows: Kinds[BigKind][] = []
  let bytes = 0
  let lastId = afterId

  // Fast path: visibility === 'all' and no write-delta overlay for this kind -> direct keyset SQL query!
  const hasKindOverlay = !!snap.overlay?.size && [...snap.overlay.keys()].some((k) => k.startsWith(`${kind}/`))
  if (vis === 'all' && !hasKindOverlay) {
    const raw = big.page(kind, afterId, limit)
    for (let i = 0; i < raw.length; i++) {
      const shown = project(raw[i]!)
      if (!shown) continue
      if (limit > 250) {
        bytes += Buffer.byteLength(JSON.stringify(shown)) + 1
        if (rows.length > 0 && bytes > 2_000_000) break
      }
      rows.push(shown)
      lastId = raw[i]!.id
    }
  } else {
    for (const item of mergedBigStream(big, kind, afterId, snap.overlay)) {
      if (vis !== 'all' && !canSee(item)) continue
      const shown = project(item)
      if (!shown) continue
      if (limit > 250) {
        bytes += Buffer.byteLength(JSON.stringify(shown)) + 1
        if (rows.length > 0 && bytes > 2_000_000) break
      }
      rows.push(shown)
      lastId = item.id
      if (rows.length >= limit) break
    }
  }

  const nextOffset = offset + rows.length
  const hasMore = nextOffset < total && rows.length > 0
  if (hasMore) kindOffsets.set(nextOffset, lastId)
  return { rows, at: snap.at, total, nextCursor: hasMore ? token(key, kind, nextOffset) : null }
}

export function findBigKind<K extends SearchBigKind>(params: {
  big: BigTables
  kind: K
  tokens: readonly string[]
  per: number
  safe: <T extends Kind>(kind: T, item: Kinds[T]) => Kinds[T] | null
  fits: (text: string) => boolean
  tables?: Map<string, Table>
  say: (en: string, vi: string) => string
}): SearchHit[] | null {
  const { big, kind, tokens, per, safe, fits, tables, say } = params
  if (!big.ftsReady()) return null

  const out: SearchHit[] = []
  const seenIds = new Set<string>()

  const checkOne = (raw: Kinds[K]): boolean => {
    if (seenIds.has(raw.id)) return false
    seenIds.add(raw.id)
    if (kind === 'row') {
      const row = raw as Row
      if (row.bin) return false
      const table = tables?.get(row.table)
      if (!table) return false
      const one = safe('row', row)
      if (!one) return false
      const visibleVals = table.fields
        .map((f) => one.values[f.id])
        .filter((v) => typeof v === 'string' || typeof v === 'number')
        .map(String)
      if (!visibleVals.length || !fits(visibleVals.join(' '))) return false
      out.push({ id: one.id, kind: 'row', title: visibleVals[0]!, line: table.name, href: `#/tables/${table.id}/${one.id}`, group: table.name })
      return out.length >= per
    }
    const one = safe(kind, raw) as Order | Bill | null
    if (!one) return false
    const text = `${one.who ?? ''} ${one.number ?? ''} ${(one.lines ?? []).map((l) => l.words).join(' ')}`
    if (!fits(text)) return false
    if (kind === 'order') {
      out.push({ id: one.id, kind: 'order', title: one.who || one.number || one.id, line: one.number, href: `#/orders/${one.id}`, group: say('Orders', 'Đơn hàng') })
    } else {
      out.push({ id: one.id, kind: 'bill', title: one.who || one.number || one.id, line: one.number, href: `#/money/${one.id}`, group: say('Bills', 'Hoá đơn') })
    }
    return out.length >= per
  }

  const cleanTokens = tokens.filter((t) => t.length > 0 && !/[\x00-\x1f]/.test(t))
  if (!cleanTokens.length) return out

  // Fail-closed table & restricted-column ACL pre-filter before touching FTS5!
  let ftsOpts: import('./big-tables.ts').SearchFtsOptions | undefined
  if (kind === 'row') {
    if (!tables || tables.size === 0) return out
    const allowedTables = [...tables.keys()]
    const restrictedTables: string[] = []
    for (const [tableId, visibleTable] of tables) {
      if (big.canSeeRestrictedTable(tableId, visibleTable)) restrictedTables.push(tableId)
    }
    ftsOpts = { tables: allowedTables, restrictedTables }
  }

  // Prefer FTS5 for ALL 3+ char queries AND 1-2 char Vietnamese ("ao", "ly", "da", "ca") / CJK ("茶", "咖啡") queries!
  const found = big.searchFts(kind, cleanTokens, 400, ftsOpts)
  if (found) {
    if (!found.capped) {
      found.rows.sort((a, b) => (b.at - a.at) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
      for (let i = 0; i < found.rows.length; i += 25) {
        const slice = found.rows.slice(i, i + 25)
        const byId = big.getByIds(kind, slice.map((r) => r.id))
        for (const r of slice) {
          const item = byId.get(r.id)
          if (item && checkOne(item)) return out
        }
      }
      return out
    }
    // Broad query (>= 400 matches): check the newest 250 via items_kind_at first (sub-ms for common words!).
    const newest = big.pageByAt(kind, 250)
    for (const item of newest) if (checkOne(item)) return out
    // Fallback for broad queries whose matches are all older than the newest 250: bounded top-K ordered FTS5 IDs.
    const scanOrdered = (rows: { id: string; at: number }[]) => {
      for (let i = 0; i < rows.length; i += 50) {
        const slice = rows.slice(i, i + 50).filter((r) => !seenIds.has(r.id))
        if (!slice.length) continue
        const byId = big.getByIds(kind, slice.map((r) => r.id))
        for (const r of slice) {
          const item = byId.get(r.id)
          if (item && checkOne(item)) return true
        }
      }
      return false
    }
    const fastLimit = Math.max(250, per * 50)
    const fastOrdered = big.searchFtsOrdered(kind, cleanTokens, { ...ftsOpts, limit: fastLimit })
    if (!fastOrdered) return null
    if (scanOrdered(fastOrdered) || fastOrdered.length < fastLimit) return out
    const widerOrdered = big.searchFtsOrdered(kind, cleanTokens, ftsOpts)
    if (widerOrdered) scanOrdered(widerOrdered)
    return out
  }

  // Fallback only for non-indexable tokens (e.g. single Latin char or punctuation-only): bounded newest-first walk via items_kind_at.
  let afterAt: number | undefined
  let afterId: string | undefined
  for (;;) {
    const batch = big.pageByAt(kind, 250, afterAt, afterId)
    if (!batch.length) break
    for (const item of batch) if (checkOne(item)) return out
    if (batch.length < 250) break
    const last = batch.at(-1)!
    afterAt = 'at' in last && typeof last.at === 'number' ? last.at : 0
    afterId = last.id
  }
  return out
}
