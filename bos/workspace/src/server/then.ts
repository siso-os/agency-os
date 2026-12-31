// origin: siso build. The past as one person may know it: what they could see at that hour and may still see today. Rights are always
// those of today, and what a field held that has been taken away since stays gone for all but the owner.
import { toTheEnd, type Bites } from '../base/bites.ts'
import { onto, same, slim } from '../base/merge.ts'
import type { Change, Kind, Kinds, Person, Row, Stretch, Table } from '../base/model.ts'
import type { DayKind } from '../base/model-source.ts'
import { stretchOf } from '../then/stretch.ts'
import { isOwner } from '../base/line.ts'
import { asSeen, sees, told, turnsSight, type Here } from './sight.ts'

type Item = Kinds[Kind]
/** Who somebody is, and what the house allows, is never asked of the past. */
const TODAY = new Set<Kind>(['person', 'house', 'role'])
/** Versions of a page are asked for one page at a time. */
const LEFT = new Set<Kind>(['past'])

export const seenThen = (now: Here, stretch: Stretch, who: string): Stretch => toTheEnd(seenInBites(now, stretch, who))
/** The same, and it can be left for a moment on the way. */
export function* seenInBites(now: Here, { held, steps, ...rest }: Stretch, who: string): Bites<Stretch> {
  let n = 0
  const stood = new Map<Kind, Map<string, Item>>(), of = (kind: Kind) => { let one = stood.get(kind); if (!one) stood.set(kind, one = new Map()); return one }
  for (const [kind, list] of Object.entries(held) as [Kind, Item[]][]) for (const one of list) { of(kind).set(one.id, one); if (!(++n % 500)) yield }
  /** The rules ask for whole lists of the few kinds they go by, for each thing anew. */
  const lists = new Map<Kind, Item[]>()
  const then: Here = {
    one: ((kind: Kind, id: string) => (id ? (TODAY.has(kind) ? now.one(kind, id) : undefined) ?? of(kind).get(id) : undefined)) as Here['one'],
    all: ((kind: Kind) => (TODAY.has(kind) ? now.all(kind) : lists.get(kind) ?? (lists.set(kind, [...of(kind).values()]), lists.get(kind)))) as Here['all'],
  }
  /** Today, with what is gone by now as it was. */
  const left: Here = { one: ((kind: Kind, id: string) => now.one(kind, id) ?? of(kind).get(id)) as Here['one'], all: ((kind: Kind) => now.all(kind)) as Here['all'] }
  const owner = isOwner(now.one('person', who) as Person)
  const shown = (kind: Kind, item: Item | undefined): Item | null => {
    if (!item || LEFT.has(kind)) return null
    const today = (now.one(kind, item.id) ?? item) as Item
    if (!sees(then, who, kind, item as never) || !sees(left, who, kind, today as never)) return null
    const seen = asSeen(then, who, kind, item), some = kind === 'duty' ? seen : told(left, who, kind, today, seen)
    if (owner || (kind !== 'row' && kind !== 'table')) return some
    const fields = now.one('table', kind === 'row' ? (item as Row).table : item.id)?.fields
    if (!fields) return some
    const known = new Set(fields.map((one) => one.id))
    if (kind === 'table') return { ...(some as Table), fields: (some as Table).fields.filter((one) => known.has(one.id)) }
    return { ...(some as Row), values: Object.fromEntries(Object.entries((some as Row).values).filter(([key]) => known.has(key))) }
  }
  const given = new Map<string, Item>(), first: Record<string, Item[]> = {}, out: Change[] = []
  for (const [kind, some] of stood) for (const one of some.values()) { if (!(++n % 100)) yield; const seen = shown(kind, one); if (seen) { given.set(`${kind}/${one.id}`, seen); (first[kind] ??= []).push(seen) } }
  for (const step of steps) {
    const some = of(step.of), next = onto(step.was, step.now, some.get(step.item) ?? null)
    if (next) some.set(step.item, next); else some.delete(step.item)
    lists.delete(step.of)
    const tell = (kind: Kind, id: string, name: string) => {
      const key = `${kind}/${id}`, was = given.get(key) ?? null, seen = shown(kind, of(kind).get(id))
      if (was === seen || (was && seen && same(was, seen))) return
      if (seen) given.set(key, seen); else given.delete(key)
      out.push({ id: name, of: kind, item: id, by: step.by, at: step.at, ...slim(was, seen) } as Change)
    }
    tell(step.of, step.item, step.id)
    if (!TODAY.has(step.of) && turnsSight(then, who, step)) for (const [kind, all] of stood) for (const id of [...all.keys()]) if (kind !== step.of || id !== step.item) tell(kind, id, `${step.id} ${kind}/${id}`)
  }
  return { ...rest, held: first as Stretch['held'], steps: out }
}

/** A day of activity, not a shop-wide balance. Never enumerate a disk-backed list. */
export function seenDay(now: Here, who: string, from: number, until: number, first: number, log: Change[], kind?: DayKind): Stretch {
  const held: Record<string, readonly Item[]> = { person: now.all('person'), house: now.all('house'), role: now.all('role'), table: now.all('table') }
  const touched = new Map<Kind, Set<string>>()
  for (const step of log) {
    if (step.of === 'table' || step.at > until) continue
    const ids = touched.get(step.of) ?? new Set<string>()
    ids.add(step.item)
    touched.set(step.of, ids)
  }
  for (const [of, ids] of touched) {
    const list: Item[] = []
    for (const id of ids) { const item = now.one(of, id); if (item) list.push(item) }
    held[of] = list
  }
  const seen = seenThen(now, stretchOf(held, log, from, until, first), who)
  return { ...seen, window: 'day', ...(kind ? { kind } : {}) }
}
