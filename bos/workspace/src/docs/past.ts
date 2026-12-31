// origin: siso build. A page as it was. When somebody begins to write, the page as they found it is put away once; what they write in one
// sitting is one version. A version keeps only what the one after it changed, and the older they are the fewer there are.
import type { Box } from '../base/box.ts'
import { same } from '../base/merge.ts'
import { newId, type Change, type Deed, type Doc, type Past } from '../base/model.ts'
import type { Block } from './write.ts'

const HOUR = 3_600_000, DAY = 24 * HOUR
/** A pause this long ends a sitting, and so does this much of one. */
const PAUSE = HOUR / 3, LONG = 3 * HOUR
export const MOST = 60

export const inTime = (list: Past[]) => [...list].sort((a, z) => a.at - z.at)
export const pastOf = (box: Box, doc: string): Past[] => inTime(box.all('past').filter((one) => one.doc === doc))
/** The pages in full, oldest first: each looks up in the one after it what it left out. */
export function bodies(list: Past[]): Block[][] {
  const out: Block[][] = []; let next = new Map<string, Block>()
  for (let n = list.length - 1; n >= 0; n--) { const body = (list[n]!.body as (Block | string)[]).flatMap((one) => (typeof one === 'string' ? next.get(one) ?? [] : [one])); out[n] = body; next = new Map(body.map((one) => [one.id, one])) }
  return out
}
const slimmed = (body: Block[], next: Block[]): unknown[] => { const there = new Map(next.map((one) => [one.id, one])); return body.map((one) => (one.id && same(there.get(one.id), one) ? one.id : one)) }

/** One version after another as they were read: who wrote it, when they were done, and what it said then. The last is the page as it is. */
export interface Stage { id: string; at: number; who: string[]; title: string; body: Block[]; deeds: string[]; back?: number }
export function stagesOf(doc: Doc, list: Past[]): Stage[] {
  const all = bodies(list), wrote = (n: number) => { const one = list[n]; return one ? { who: one.who, deeds: one.deeds ?? [], back: one.back } : { who: [list[0]?.had.by ?? doc.by], deeds: [] } }
  return [...list.map((one, n): Stage => ({ id: one.id, at: one.had.at, title: one.title, body: all[n]!, ...wrote(n - 1) })), { id: 'now', at: doc.at, title: doc.title, body: doc.body as Block[], ...wrote(list.length - 1) }]
}

/** Which versions stand for one another by now: all of them for two days, then one a day, a week, a month. */
const heapOf = (one: Past, now: number) => { const age = now - one.at; return age < 2 * DAY ? one.id : age < 31 * DAY ? `d${Math.floor(one.at / DAY)}` : age < 366 * DAY ? `w${Math.floor(one.at / (7 * DAY))}` : `m${Math.floor(one.at / (30 * DAY))}` }
const uniq = <T>(list: T[]) => [...new Set(list)]
/** What is left of them. The first of a heap stays, with everybody who wrote in it, so the page as it was before all of it is there. */
export function thinned(list: Past[], now: number, most = MOST): Past[] {
  const all = bodies(list), left: { one: Past; body: Block[]; heap: string }[] = []
  const add = (to: Past, more: Past): Past => { const deeds = uniq([...(to.deeds ?? []), ...(more.deeds ?? [])]); return { ...to, who: uniq([...to.who, ...more.who]), ...(deeds.length ? { deeds: deeds.slice(-5) } : {}) } }
  list.forEach((one, n) => { const heap = heapOf(one, now), last = left.at(-1); if (last?.heap === heap) last.one = add(last.one, one); else left.push({ one, body: all[n]!, heap }) })
  while (left.length > most) { const [, more] = left.splice(1, 1); left[0]!.one = add(left[0]!.one, more?.one ?? left[0]!.one) }
  return left.map(({ one, body }, n) => { const next = left[n + 1]?.body, kept = next ? slimmed(body, next) : body; return same(kept, one.body) ? one : { ...one, body: kept } })
}

/** Is this writing part of a sitting that is written down already? Several who write at once are in one sitting, each with a version of their own. */
function sitting(list: Past[], who: string, was: Doc, at: number) {
  if (at - was.at > PAUSE) return false
  if (!list.length) return was.by === who && at - was.made < LONG
  const since = list.slice(list.findLastIndex((one) => one.deeds || one.back !== undefined) + 1)
  return since.some((one) => at - one.at < LONG && one.who.includes(who))
}
/** Keeps the versions of what is written in this box. A page does it for a workspace in the browser, the server for its own. */
export function keepPast(box: Box) {
  const heard = (step: Change[]) => {
    const deeds = step.flatMap((one) => (one.of === 'deed' && one.now ? [one.now as Deed] : []))
    for (const { of, item, was: old, now: next, by, at } of step) {
      const was = old as Doc | null, now = next as Doc | null
      if (of !== 'doc' || !was || !now || (was.title === now.title && same(was.body, now.body))) continue
      const list = pastOf(box, item), last = list.at(-1), deed = deeds.find((one) => one.changes.some((change) => change.of === 'doc' && change.item === item)), who = deed?.state === 'back' ? deed.said?.by ?? by : now.by, back = now.back !== was.back ? now.back : undefined
      if (!deed && back === undefined && sitting(list, who, was, at)) continue
      // A page nobody had written on yet is not a version.
      if (!list.length && !was.title && !was.body.length) continue
      const one: Past = { id: newId(), doc: item, at: Math.max(at, (last?.at ?? 0) + 1), who: [who], had: { by: was.by, at: was.at }, title: was.title, body: was.body, ...(deed ? { deeds: [deed.id] } : {}), ...(back === undefined ? {} : { back }) }
      box.quietly(() => { const left = thinned([...list, one], at), has = new Map(left.map((each) => [each.id, each])); for (const had of list) if (!has.has(had.id)) box.drop('past', had.id); for (const each of left) if (!list.includes(each)) box.put('past', each) })
    }
  }
  return { heard, stop: box.heed(heard, true) }
}
/** The page as it was then, by whoever says so. What came after stays in the line as versions of its own. */
export const putBack = (box: Box, doc: string, stage: Stage) => box.patch('doc', doc, { title: stage.title, body: stage.body, back: stage.at, also: undefined, by: box.me, at: Date.now() })
