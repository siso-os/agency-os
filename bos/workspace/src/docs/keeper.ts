// origin: siso build. Somebody keeps a page, and on a day it has to be looked at again. Which pages wait, and what nobody opens.
import type { Box } from '../base/box.ts'
import { untrue, type Untrue } from '../base/facts.ts'
import type { Doc } from '../base/model.ts'
import { dayKey } from '../fields/values.ts'
import { shown } from './pages.ts'

export const EVERY = [1, 3, 6, 12] as const
export const keeperOf = (doc: Doc) => doc.keeper ?? doc.look?.by ?? doc.by
/** So many months on; from the 31st to the last day of a shorter one. */
export function monthsOn(from: number, many: number): string { const day = new Date(from), next = new Date(day.getFullYear(), day.getMonth() + many, 1); next.setDate(Math.min(day.getDate(), new Date(next.getFullYear(), next.getMonth() + 1, 0).getDate())); return dayKey(next.getTime()) }
export const isDue = (doc: Doc, today = dayKey(Date.now())) => !!doc.look && doc.look.next <= today
/** Every so many months; 0 is never again. Whoever sets it keeps the page when nobody did. */
export const lookEvery = (box: Box, doc: Doc, every: number) => box.patch('doc', doc.id, every ? { look: { every, next: monthsOn(Date.now(), every), by: box.me, at: Date.now() }, keeper: doc.keeper ?? box.me } : { look: undefined })
export const stillRight = (box: Box, doc: Doc) => { if (doc.look) box.patch('doc', doc.id, { look: { ...doc.look, next: monthsOn(Date.now(), doc.look.every), by: box.me, at: Date.now() } }) }
export const handOver = (box: Box, ids: string[], keeper: string) => box.together(() => { for (const id of ids) box.patch('doc', id, { keeper }) })

export interface Waiting { doc: Doc; /** The sentences that are no longer true. Without any it is its day. */ wrong: Untrue[] }
/** What this person has to look at again. */
export const waiting = (box: Box, who: string): Waiting[] => shown(box.all('doc')).filter((one) => keeperOf(one) === who).flatMap((doc) => { const wrong = untrue(box, doc.body); return wrong.length || isDue(doc) ? [{ doc, wrong }] : [] })

const DAY = 86_400_000
/** Once a day is enough to know whether anybody reads it. A guest leaves nothing behind. */
export function opened(box: Box, doc: Doc) { const me = box.one('person', box.me); if (me && me.access !== 'guest' && !doc.bin && Date.now() - (doc.opened?.[box.me] ?? 0) > DAY) box.quietly(() => box.patch('doc', doc.id, { opened: { ...doc.opened, [box.me]: Date.now() } })) }
/** Nobody but whoever wrote it last has opened it for this long. */
export const unread = (doc: Doc, now: number, days = 30) => now - doc.made > days * DAY && !Object.entries(doc.opened ?? {}).some(([who, at]) => who !== doc.by && now - at < days * DAY)
