// origin: siso build. The past of everything: from how it stands now back to how it stood at an hour, and what changed since, oldest
// first. A server and a browser tell it the same way; who may know what of it is the server's (server/then.ts).
import { toTheEnd, type Bites } from '../base/bites.ts'
import { Box } from '../base/box.ts'
import { onto, slim } from '../base/merge.ts'
import { KINDS, type Change, type Held, type Kind, type Kinds, type Stretch } from '../base/model.ts'

type Item = Kinds[Kind]
export const keyOf = ({ of, item }: Pick<Change, 'of' | 'item'>) => `${of}/${item}`
/** A workspace that has just begun is laid down whole: that is no making of each thing in it. */
export const LAID = 10_000
/** When a thing came to be, for one nobody wrote down the making of: it was brought in, or it is older than what is kept. */
const BORN: { [K in Kind]?: (one: Kinds[K]) => number | undefined } = {
  message: (one) => one.at, turn: (one) => one.at, remark: (one) => one.at, notice: (one) => one.at, file: (one) => one.at, ran: (one) => one.at, deed: (one) => one.at,
  job: (one) => one.at, later: (one) => one.at, round: (one) => one.at, visit: (one) => one.at, past: (one) => one.at, row: (one) => one.made, doc: (one) => one.made, board: (one) => one.made, shift: (one) => one.start,
}
const byOf = (one: Item) => { const { by, who } = one as { by?: unknown; who?: unknown }; return typeof by === 'string' ? by : typeof who === 'string' ? who : '' }

/** `log` is every edit after `from`, as far as it was kept. */
export const stretchOf = (held: Held, log: readonly Change[], from: number, until: number, since = from): Stretch => toTheEnd(stretchInBites(held, log, from, until, since))
/** The same, and it can be left for a moment on the way. */
export const MANY = 500
export function* stretchInBites(held: Held, log: readonly Change[], from: number, until: number, since = from): Bites<Stretch> {
  let n = 0
  const here = new Map<string, Item>(), begun = log.find((one) => one.of === 'house' && !one.was)?.at ?? -Infinity
  for (const of of KINDS) for (const one of held[of] ?? []) { here.set(`${of}/${one.id}`, one); if (!(++n % MANY)) yield }
  const kept = log.filter((one) => one.at > from && (one.was || one.at > begun + LAID) && (one.now || (one.was && 'id' in one.was))), first = new Map<string, number>(), made = new Set<string>()
  for (const one of kept) { const key = keyOf(one); first.set(key, Math.min(first.get(key) ?? Infinity, one.at)); if (!one.was) made.add(key) }
  // Somebody from outside is there from the first thing said with them.
  const said = new Map<string, number>(), born: Change[] = []
  for (const one of held.turn ?? []) said.set(one.thread, Math.min(said.get(one.thread) ?? Infinity, one.at))
  for (const [key, one] of here) {
    if (!(++n % MANY)) yield
    const of = key.slice(0, key.indexOf('/')) as Kind, at = of === 'thread' ? said.get(one.id) : (BORN[of] as ((one: Item) => number | undefined) | undefined)?.(one)
    if (at !== undefined && at > from && !made.has(key)) born.push({ id: `born ${key}`, of, item: one.id, by: byOf(one), at: Math.min(at, (first.get(key) ?? Infinity) - 1), was: null, now: one })
  }
  const steps = [...born, ...kept].sort((a, z) => a.at - z.at).map((one) => ({ id: one.id, of: one.of, item: one.item, by: one.by, at: one.at, was: one.was, now: one.now }))
  for (let n = steps.length - 1; n >= 0; n--) {
    if (!(n % MANY)) yield
    const step = steps[n]!, key = keyOf(step), had = here.get(key) ?? null
    // What was made is what is there once all that came after is taken off it, whatever was written down of it.
    if (!step.was) { step.now = had; here.delete(key); continue }
    const was = onto(step.now, step.was, had)
    if (was) here.set(key, was); else here.delete(key)
  }
  return { from, until, since: Math.min(since, from), held: yield* heldInBites(here), steps: steps.filter((one) => one.at <= until && (one.was || one.now)) }
}
export const heldOf = (here: ReadonlyMap<string, Item>): Held => toTheEnd(heldInBites(here))
function* heldInBites(here: ReadonlyMap<string, Item>): Bites<Held> {
  const held: Record<string, Item[]> = {}
  let n = 0
  for (const [key, one] of here) { if (!(++n % MANY)) yield; (held[key.slice(0, key.indexOf('/'))] ??= []).push(one) }
  return held as Held
}

const laid = new WeakMap<Stretch, Box>()
/** For whoever has the box of a stretch made already. */
export const standsAs = (stretch: Stretch, box: Box): Stretch => { laid.set(stretch, box); return stretch }
/** A box as it stood at the end of a stretch, to read from. Who is who, and what the house allows, is as today. */
export function standingAt(live: Box, stretch: Stretch): Box {
  const { held, steps } = stretch, ready = laid.get(stretch)
  if (ready) return ready
  const box = new Box({ read: async () => held, write: async () => {} }, { ...held, person: live.all('person'), house: live.all('house') })
  box.me = live.me; box.whole = live.whole; box.still = () => {}
  box.hear(steps.filter((one) => one.of !== 'person' && one.of !== 'house'), true)
  return box
}

const PLAIN = new Set<Kind>(['past', 'notice', 'house', 'row'])
/** What a browser keeps of an edit of anything but a row: not the writing of a page, its versions have that. */
export function thin(step: Change[]): Change[] {
  return step.flatMap((one) => {
    if (PLAIN.has(one.of)) return []
    if (!one.was) return [{ ...one, now: { id: one.item } as Change['now'] }]
    const { was, now } = one.now ? slim(one.was, one.now) : one
    if (one.of !== 'doc') return [{ ...one, was, now }]
    const bare = (part: Change['now']) => { if (!part) return null; const { body: _body, ...rest } = part as unknown as Record<string, unknown>; return rest as unknown as Change['now'] }, left = bare(now)
    return left && Object.keys(left).every((key) => key === 'at' || key === 'by') ? [] : [{ ...one, was: bare(was), now: left }]
  })
}
