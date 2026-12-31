// origin: siso build. Work that goes through a long list, and says where it can be left for a moment. Everywhere it simply runs to its end. On
// the server, for one person's work, saves are let in at those places, and whoever needs the answer begins again when it is there. Pure.

import type { Box } from './box.ts'
import type { Kind, Kinds } from './model.ts'

/** Every `yield` is a place where somebody else may go first. It holds on to what it began with. */
export type Bites<T> = Generator<void, T>
export type InBites = <T>(name: string, start: () => Bites<T>, /** It reads only what is kept, so nothing changed in this very piece of work is in it. */ kept?: boolean) => T
const ways = new WeakMap<object, InBites>()
/** For work on this very world, and on no copy or cover of it. */
export const lets = (world: object, way: InBites): void => { ways.set(world, way) }
export const letsOf = (world: object): InBites | undefined => ways.get(world)
export const toTheEnd = <T>(steps: Bites<T>): T => { for (;;) { const step = steps.next(); if (step.done) return step.value } }
/** Standalone async work (including PDF drawing in the browser). Let timers and I/O run, not just promise continuations. */
export async function finishInBites<T>(steps: Bites<T>): Promise<T> {
  for (;;) {
    const until = performance.now() + 6
    do {
      const step = steps.next()
      if (step.done) return step.value
    } while (performance.now() < until)
    await new Promise<void>((done) => setTimeout(done, 0))
  }
}
/** `name` has to tell apart whatever comes out differently in one piece of work: what is worked out, and of what. */
export function worked<T>(world: object, name: string, start: () => Bites<T>, kept = false): T {
  const way = ways.get(world)
  return way ? way(name, start, kept) : toTheEnd(start())
}

/** Which of a long list can have all of these words at all, where an index says so. Rather too many: whoever asks still looks at each, in the same
 *  order as the whole list. */
export type MayHave = (of: 'order' | 'bill', words: readonly string[]) => readonly string[] | undefined
const finds = new WeakMap<object, MayHave>()
export const letsFind = (world: object, way: MayHave): void => { finds.set(world, way) }
export const findOf = (world: object): MayHave | undefined => finds.get(world)
/** One question would go through more than the server can hold for it. The words are for whoever asked. */
export class TooMuch extends Error { constructor() { super('That is too much for one question. Ask for a shorter time, one customer or one table.') } }

/** Which of them are wanted at least. Only a hint, so that fewer are read: whoever asks still looks at each. */
export interface Sieve { table?: string; state?: readonly string[]; bin?: true; /** This stands in it somewhere, or, with `make`, it is made of something. */ says?: string; make?: true; /** As they are kept, without what this question changed itself. */ kept?: true; /** They are kept while the question is answered, so they count as held. */ keep?: true }
/** Does this with all of a kind, some at a time, and none of them is held longer than that. In no order that counts. */
export function* throughAll<K extends Kind>(box: Pick<Box, 'all' | 'pages'>, of: K, sieve: Sieve, each: (one: Kinds[K]) => void): Bites<void> {
  const pages = box.pages(of, sieve, sieve.kept)
  if (pages) { for (const some of pages) { for (const one of some) each(one); yield } return }
  let n = 0
  for (const one of box.all(of)) { if (++n % 100 === 0) yield; each(one) }
}
/** The same with those that can have all of these words. */
export function* throughFound<K extends 'order' | 'bill'>(box: Pick<Box, 'one' | 'all' | 'pages'>, of: K, words: readonly string[], each: (one: Kinds[K]) => void): Bites<void> {
  const ids = finds.get(box)?.(of, words)
  if (!ids) { yield* throughAll(box, of, {}, each); return }
  let n = 0
  for (const id of ids) { if (++n % 100 === 0) yield; const one = box.one(of, id); if (one) each(one) }
}
/** Is there one at all? */
export function* anyOf(box: Pick<Box, 'all' | 'pages'>, of: Kind): Bites<boolean> {
  const pages = box.pages(of, {})
  if (!pages) return box.all(of).length > 0
  for (const some of pages) { if (some.length) return true; yield }
  return false
}
/** The orders something is still to happen with or to be paid for, with their invoices and payments, and the invoices that stand alone. Where the
 *  long lists are not held it is these three lists and no more; everywhere else, all there is. What is settled adds nothing to what is open. */
export function openPapers<W extends Pick<Box, 'all' | 'one'>>(world: W): W | Pick<Box, 'all' | 'one'> {
  const lists = (world as Partial<Pick<Box, 'stillOpen'>>).stillOpen?.() as Partial<Record<Kind, readonly { id: string }[]>> | undefined
  if (!lists) return world
  const ones = new Map(Object.entries(lists).map(([of, some]) => [of, new Map(some!.map((one) => [one.id, one]))]))
  return { all: ((of: Kind) => lists[of] ?? world.all(of)) as Box['all'], one: ((of: Kind, id: string) => ones.get(of)?.get(id) ?? world.one(of, id)) as Box['one'] }
}
