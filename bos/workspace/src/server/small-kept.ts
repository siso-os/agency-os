// origin: siso build. The small kinds as one person gets them, kept. An opening needs all of them, weighed and cut for whoever opens. In a large business that
// are tens of thousands of records, half a second in one go, and everybody who saves waits for it. Here it is made once per person, a few milliseconds at a
// time, and after a save only what hangs on that save is made again. What a verdict read is written down while it is made, so nothing is guessed: `sees` and
// `asSeen` still decide on every record.
import { KINDS, type Kind, type Kinds, type Person } from '../base/model.ts'
import { dayKey } from '../fields/values.ts'
import { isTalent } from '../talent/who.ts'
import { BIG_KINDS, type BigKind, type BigTables } from './big-tables.ts'
import { AS_A_ROLE } from './looks.ts'
import { asSeen, sees, type Here } from './sight.ts'

export const SMALL_KINDS: readonly Kind[] = KINDS.filter((of) => of !== 'past' && !BIG_KINDS.has(of))
export interface SmallLook { box: Here; here: Here; me: Person; as: Person | undefined }
export interface Small { smallHeld: Record<string, unknown[]>; counts: Partial<Record<Kind, number>>; recent: { kind: Kind; at: number }[] }

type One = Kinds[Kind]
interface Part {
  /** The records as they stood when this was made, and what this person gets of each. `null`: nothing. */
  had: Map<string, { raw: One; is: One | null }>
  /** What small records the verdicts looked at: `kind/id`, or `kind` for all of them. When one of those changes, all of this part is made again. */
  small: Set<string>
  /** The large kinds of which a verdict asked for everything. */
  wide: Set<Kind>
  raw: readonly One[] | undefined
  /** Is `items` what `had` and `raw` say? */
  clean: boolean
  /** Never written in: a change makes a new one. */
  items: One[]
  latest: number
}
interface Mine {
  /** The number of the last change that was looked at. What it touched is taken out of `had` at that moment, so what is missing there is still to be made. */
  pos: number
  day: string
  parts: Map<Kind, Part>
  /** `order/id`, or `customer/id` for "has this customer an order": which small records hang on it. */
  hang: Map<string, Set<string>>
  used: number
}
/** So many changes behind, it is made anew. */
const MOST_BEHIND = 2_000
/** So many records of all people together, and so long for nobody. */
const MOST_KEPT = 1_000_000, KEPT_FOR = 10 * 60_000, AT_ONCE = 40
interface Kept { people: Map<string, Mine>; turn: Promise<unknown>; sweep?: ReturnType<typeof setInterval> }
const keeps = new WeakMap<BigTables, Kept>()
const keptBy = (big: BigTables): Kept => { let had = keeps.get(big); if (!had) keeps.set(big, (had = { people: new Map(), turn: Promise.resolve() })); return had }
const calledIn = (one: Person | undefined) => (!one ? '' : one.id === AS_A_ROLE ? JSON.stringify(one) : one.id)
const isBig = (of: Kind): of is BigKind => BIG_KINDS.has(of)
const blank = (): Part => ({ had: new Map(), small: new Set(), wide: new Set(), raw: undefined, clean: false, items: [], latest: 0 })
const empty = (big: BigTables): Mine => ({ pos: big.logN(), day: dayKey(Date.now()), parts: new Map(), hang: new Map(), used: Date.now() })

/** Takes out whatever hangs on what was written since. False: that cannot be told, make all of it anew. */
function catchUp(big: BigTables, mine: Mine): boolean {
  if (mine.day !== dayKey(Date.now())) return false
  const until = big.logN()
  if (until === mine.pos) return true
  if (until < mine.pos) return false
  const since = big.changes(mine.pos, MOST_BEHIND)
  if (!since) return false
  const again = (part: Part) => { part.had = new Map(); part.small = new Set(); part.wide = new Set(); part.clean = false }
  const drop = (key: string) => {
    const all = mine.hang.get(key)
    if (!all) return
    mine.hang.delete(key)
    for (const each of all) { const cut = each.indexOf('/'), part = mine.parts.get(each.slice(0, cut) as Kind); if (part?.had.delete(each.slice(cut + 1))) part.clean = false }
  }
  for (const { of: said, item, was } of since) {
    if (!KINDS.includes(said as Kind)) return false
    const of = said as Kind
    if (isBig(of)) {
      for (const part of mine.parts.values()) if (part.wide.has(of)) again(part)
      drop(`${of}/${item}`)
      if (of === 'order') for (const row of [was?.row, big.one('order', item)?.row]) if (typeof row === 'string') drop(`customer/${row}`)
      continue
    }
    for (const [kind, part] of mine.parts) { if (part.small.has(of) || part.small.has(`${of}/${item}`)) again(part); else if (kind === of && part.had.delete(item)) part.clean = false }
  }
  mine.pos = until
  return true
}

/** The same two worlds, that write down what is asked of them while one record is weighed. */
function weigher(big: BigTables, { box, here, me, as }: SmallLook, mine: Mine, kind: Kind, part: Part) {
  let now = ''
  const hang = (key: string) => { const each = `${kind}/${now}`, had = mine.hang.get(key); if (had) had.add(each); else mine.hang.set(key, new Set([each])) }
  const watch = (world: Here): Here & { hasOrderForRow(id: string): boolean } => ({
    hasOrderForRow(id) { hang(`customer/${id}`); return big.idsBy('order', 'row', id).length > 0 },
    one: ((of: Kind, id: string | null | undefined) => {
      if (id) { if (isBig(of)) hang(`${of}/${id}`); else if (of !== kind || id !== now) part.small.add(`${of}/${id}`) }
      return world.one(of, id)
    }) as Here['one'],
    all: ((of: Kind) => { if (isBig(of)) part.wide.add(of); else part.small.add(of); return world.all(of) }) as Here['all'],
  })
  const eyes = watch(here), own = here === box ? eyes : watch(box), who = (as ?? me).id
  return (one: One): One | null => {
    now = one.id
    // Who they are is in it, also where no rule had to ask.
    part.small.add(`person/${me.id}`); part.small.add(`person/${who}`)
    if (as && one.id !== AS_A_ROLE && !sees(own, me.id, kind, one)) return null
    return sees(eyes, who, kind, one) ? (asSeen(eyes, who, kind, one) ?? null) : null
  }
}

/** Brings what is kept of this person up to now. It may stop anywhere: what is not made yet is missing in `had`, and `items` is only given out by whoever got
 *  to the end without a pause. */
function* keep(big: BigTables, look: SmallLook): Generator<void, Mine> {
  const { people } = keptBy(big), name = `${calledIn(look.me)}\0${calledIn(look.as)}`
  for (;;) {
    let mine = people.get(name), paused = false
    if (!mine || !catchUp(big, mine)) mine = empty(big)
    people.delete(name); people.set(name, mine); mine.used = Date.now()
    for (const kind of SMALL_KINDS) {
      const raw = look.here.all(kind) as readonly One[]
      let part = mine.parts.get(kind)
      if (!part) { if (!raw.length) continue; mine.parts.set(kind, (part = blank())) }
      if (part.clean && part.raw === raw) continue
      let weigh = weigher(big, look, mine, kind, part), made = 0
      const fill = (one: One) => { const had = part.had.get(one.id); if (had?.raw === one) return had.is; const is = weigh(one); made += 1; part.had.set(one.id, { raw: one, is }); return is }
      for (const one of raw) {
        fill(one)
        // After a pause the world may be another one: nothing that was worked out along the way is taken over.
        if (made >= AT_ONCE) { made = 0; paused = true; yield; weigh = weigher(big, look, mine, kind, part) }
      }
      const items: One[] = []
      let latest = 0
      for (const one of raw) { const is = fill(one); if (!is) continue; items.push(is); if ('at' in is && typeof is.at === 'number' && is.at > latest) latest = is.at }
      if (part.had.size > raw.length) { const there = new Set(raw.map((one) => one.id)); for (const id of part.had.keys()) if (!there.has(id)) part.had.delete(id) }
      part.items = items; part.latest = latest; part.raw = raw; part.clean = true
    }
    // Once more round for what was written in the pauses.
    if (!paused) { tidy(big, name); return mine }
  }
}
function tidy(big: BigTables, name: string) {
  const kept = keptBy(big), sizeOf = (one: Mine) => { let n = 0; for (const part of one.parts.values()) n += part.had.size; return n }
  let many = 0
  for (const one of kept.people.values()) many += sizeOf(one)
  for (const [key, one] of kept.people) { if (many <= MOST_KEPT || key === name) break; kept.people.delete(key); many -= sizeOf(one) }
  if (kept.sweep) return
  kept.sweep = setInterval(() => {
    const now = Date.now()
    for (const [key, one] of kept.people) if (now - one.used > KEPT_FOR) kept.people.delete(key)
    if (!kept.people.size) { clearInterval(kept.sweep); kept.sweep = undefined }
  }, KEPT_FOR / 5)
  ;(kept.sweep as { unref?: () => void }).unref?.()
}
const given = (mine: Mine): Small => {
  const out: Small = { smallHeld: {}, counts: {}, recent: [] }
  for (const kind of SMALL_KINDS) { const part = mine.parts.get(kind); if (!part?.items.length) continue; out.smallHeld[kind] = part.items; out.counts[kind] = part.items.length; if (part.latest) out.recent.push({ kind, at: part.latest }) }
  return out
}

/** Somebody from outside has rules of their own, and gets little: for them it is made each time. */
export const keepsSmall = ({ me, as }: SmallLook) => !isTalent(as ?? me) && !isTalent(me)
/** A few milliseconds at a time. */
export function* smallInBites(big: BigTables, look: SmallLook): Generator<void, Small> { return given(yield* keep(big, look)) }
/** Now. Little is left to do when it was made in bites just before. Only while the disk and the world in memory say the same. */
export function smallNow(big: BigTables, look: SmallLook): Small { const work = smallInBites(big, look); for (;;) { const step = work.next(); if (step.done) return step.value } }
/** One after another: ten who come back at once take turns, and those who save go between them. */
export function smallTurn<T>(big: BigTables, work: () => Promise<T>): Promise<T> { const kept = keptBy(big), mine = kept.turn.then(work); kept.turn = mine.catch(() => {}); return mine }
/** Somebody was erased: nothing of what was kept stays in memory. */
export const forgetSmall = (big: BigTables) => { keptBy(big).people.clear() }
