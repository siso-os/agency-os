// origin: siso build. The business as it stood at an hour, for one person's agent, where it is too much to go through while everybody waits. The
// rules are those of `then.ts` and `stretch.ts`, word for word: only the work is done in bites, with everybody's saves between them.
import { lets, type Bites } from '../base/bites.ts'
import { Box, type BoxBacking } from '../base/box.ts'
import { memorySource } from '../base/browser.ts'
import { KINDS, PAGED, type Change, type Held, type Kind, type Kinds, type Person, type Stretch } from '../base/model.ts'
import { saidBy, tells, together, type Were } from '../masks/left.ts'
import { keyOf, MANY, standsAs, stretchInBites } from '../then/stretch.ts'
import { inBites, theirRecords } from './big-query.ts'
import { isBigKind, type BigKind, type BigTables } from './big-tables.ts'
import { bitesFor, onceIn, RULES } from './their-box.ts'
import type { Here } from './sight.ts'
import { seenInBites } from './then.ts'
import { veilHeld } from './veil.ts'

export interface Asks { box: Box; big: BigTables; who: string; /** Whose seat it is: what is worked out there is for nobody else. */ seat: string; shut: boolean; settled: () => boolean; /** So many changes at most, and what to say when there are more. */ most: number; tooMany: () => Error; since: number }
const TRIES = 6

/** How it all stood at that hour: what came after it is taken off again. Nothing is told of how it came there (`steps` is empty). */
export const stoodAt = (asks: Asks, live: Box, hour: number): Promise<Stretch> => onceIn(`${asks.seat} stood ${hour}`, () => make(asks, live, hour))

async function make({ box, big, who, seat, shut, settled, most, tooMany, since }: Asks, live: Box, hour: number): Promise<Stretch> {
  const records = theirRecords(big, () => { const me = box.one('person', who) as Person | undefined; return me && !me.left ? { box, here: box, me, as: undefined, shows: 'all' } : undefined }, settled)
  for (let n = 0; ; n++) {
    const rules = RULES.map((of) => box.all(of))
    const lists = await atHand(records)
    // From here to the first pause nobody else does anything, so the lists and the log are of one moment.
    const held: Record<string, readonly unknown[]> = {}, until = big.logN()
    for (const of of KINDS) if (of !== 'past') held[of] = lists.get(of as BigKind) ?? box.all(of)
    const made = await inBites(() => true, () => work(held as Held, until))
    if (RULES.every((of, i) => box.all(of) === rules[i]) || n >= TRIES) return made!
  }

  function* work(held: Held, until: number): Bites<Stretch> {
    const log: Change[] = []
    for (let from: { at: number; n: number } | undefined = { at: hour, n: Infinity }; from;) {
      const some = big.later(from, until, MANY)
      for (const one of some) if (one.change.of !== 'past') log.push(one.change)
      if (log.length > most) throw tooMany()
      const last = some.at(-1)
      from = some.length < MANY || !last ? undefined : { at: last.change.at, n: last.n }
      yield
    }
    const now = yield* today(held), was = yield* stretchInBites(held, log, hour, hour, since), seen = yield* seenInBites(now, was, who), small: Record<string, unknown[]> = {}, long = new Map<Kind, Kinds[Kind][]>()
    for (const [of, list] of Object.entries(seen.held) as [Kind, Kinds[Kind][]][]) {
      let out = list
      if (shut) { out = []; for (let n = 0; n < list.length; n += MANY) { out.push(...((veilHeld({ [of]: list.slice(n, n + MANY) } as Held)[of] ?? []) as Kinds[Kind][])); yield } }
      if (isBigKind(of)) long.set(of, out); else small[of] = out
    }
    const past = new Box(memorySource(), { ...small, person: live.all('person'), house: live.all('house') } as Held)
    past.attachBacking(yield* backing(long))
    past.me = live.me; past.whole = live.whole; past.still = () => {}
    lets(past, bitesFor(box, `${seat} stood ${hour}`, settled))
    tells(past, yield* saidOf(was.held, log))
    return standsAs({ ...seen, steps: [] }, past)
  }

  /** Whoever was called something else then, or is gone: what the changed records said on that day, and all rows of a table that was read in another way. */
  function* saidOf(then: Held, log: readonly Change[]): Bites<Were> {
    const changed = new Set(log.map(keyOf)), tables = new Map((then.table ?? []).map((one) => [one.id, one])), out: Were[] = []
    const old = { all: box.all, one: ((of: Kind, id: string) => (of === 'table' ? tables.get(id) : box.one(of, id))) as Box['one'] }
    let n = 0
    for (const of of KINDS) for (const one of then[of] ?? []) { if (!(++n % MANY)) yield; if (changed.has(`${of}/${one.id}`) || (of === 'row' && changed.has(`table/${(one as Kinds['row']).table}`))) out.push(saidBy(of, one, old)) }
    return together(out)
  }

  /** As it stands at the moment this began. Long lists are not asked of the disk one by one. */
  function* today(held: Held): Bites<Here> {
    const by = new Map<Kind, Map<string, unknown>>()
    let n = 0
    for (const of of PAGED) { const map = new Map<string, unknown>(); by.set(of, map); for (const one of held[of] ?? []) { map.set(one.id, one); if (!(++n % MANY)) yield } }
    return { one: ((of: Kind, id: string) => (by.has(of) ? by.get(of)!.get(id) : box.one(of, id))) as Here['one'], all: ((of: Kind) => (by.has(of) ? held[of] : box.all(of))) as Here['all'] }
  }
}

/** All four of them, as they stand at one moment. */
async function atHand(records: ReturnType<typeof theirRecords>): Promise<Map<BigKind, readonly unknown[]>> {
  for (let n = 0; ; n++) {
    const out = new Map<BigKind, readonly unknown[]>()
    for (const of of PAGED as readonly BigKind[]) { const list = records.now(of); if (list) out.set(of, list) }
    if (out.size === PAGED.length) return out
    if (n > 40) throw new Error('The records could not be read. Try again.')
    for (const of of PAGED as readonly BigKind[]) if (!out.has(of)) await records.ready(of)
  }
}

function* backing(long: ReadonlyMap<Kind, Kinds[Kind][]>): Bites<BoxBacking> {
  const by = new Map<Kind, Map<string, Kinds[Kind]>>()
  let n = 0
  for (const of of PAGED) { const map = new Map<string, Kinds[Kind]>(); by.set(of, map); for (const one of long.get(of) ?? []) { map.set(one.id, one); if (!(++n % MANY)) yield } }
  return { mine: true, apart: true, has: (of) => by.has(of), one: (of, id) => by.get(of)?.get(id) as never, all: (of) => (long.get(of) ?? []) as never, count: (of) => by.get(of)?.size ?? 0 }
}
