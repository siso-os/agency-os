// origin: siso build. The person in a talk, as far as this one account knows them: what they bought here, what they come back for, what we promised, when
// they write, and one thing to do next that cannot be wrong. What the same person does with another account is never looked up. No page here.
import type { Order, Thread, Turn } from '../base/model.ts'
import { DAY, HOUR, wall, zoneOf } from '../base/clock.ts'
import { briefOf } from '../inbox/brief.ts'
import { goodHour, thereOf } from '../inbox/there.ts'
import { heapOf } from '../inbox/threads.ts'
import { openPromise } from './over.ts'
import type { Has } from './shifts.ts'

export type Next = { do: 'keep'; words: string } | { do: 'answer' } | { do: 'wait'; until: number } | { do: 'ask'; item: string } | { do: 'rest' }
export interface Them { bought: Order[]; likes: { words: string; n: number }[]; promised?: string; wants?: string; /** The part of their day most of their words came in, by its first hour. */ hour?: number; next: Next }
const LEAST = 4
/** Only orders made from this very talk, or put down for this account under the same row. */
export const boughtHere = (orders: Order[], thread: Thread): Order[] => orders.filter((one) => one.state !== 'draft' && one.state !== 'cancelled' && (one.thread === thread.id || (!!thread.desk && one.desk === thread.desk && !!thread.row && one.row === thread.row))).sort((a, z) => z.at - a.at)
/** The three hours they write in most, once they wrote often enough to say. */
export function hourOf(turns: Turn[], zone: string): number | undefined {
  const at = turns.map((one) => new Date(wall(one.at, zone)).getUTCHours()); if (at.length < LEAST) return
  let best = 0, first = 0
  for (let from = 0; from < 24; from++) { const n = at.filter((one) => (one - from + 24) % 24 < 3).length; if (n > best) { best = n; first = from } }
  return best * 2 >= at.length ? first : undefined
}
export function themOf(box: Has, thread: Thread, now: number): Them {
  const turns = box.all('turn').filter((one) => one.thread === thread.id), bought = boughtHere(box.all('order'), thread), there = thereOf(box, thread.who, now), zone = there?.zones.length === 1 ? there.zones[0]! : zoneOf(box), count = new Map<string, number>()
  for (const order of bought) for (const line of order.lines) count.set(line.words, (count.get(line.words) ?? 0) + line.count)
  const likes = [...count].map(([words, n]) => ({ words, n })).sort((a, z) => z.n - a.n).slice(0, 3), promised = openPromise(turns, thread.id), brief = briefOf(box, thread), hour = hourOf(turns.filter((one) => one.way === 'in'), zone), last = bought[0], waits = heapOf(thread, now) === 'open' && !!thread.since
  const lastOut = turns.filter((one) => one.way === 'out').reduce((n, one) => Math.max(n, one.at), 0)
  const next: Next = waits ? { do: 'answer' } : promised ? { do: 'keep', words: promised } : there?.night === 'all' ? { do: 'wait', until: goodHour(box.one('house', 'house'), zone, now) } : last?.lines[0] && !thread.stop && now - last.at > 3 * DAY && now - last.at < 30 * DAY && lastOut < last.at + 3 * DAY && now - (thread.heard ?? 0) < 24 * HOUR ? { do: 'ask', item: last.lines[0].words } : { do: 'rest' }
  return { bought, likes, ...(promised ? { promised } : {}), ...(brief.wants ? { wants: brief.wants } : {}), ...(hour !== undefined ? { hour } : {}), next }
}
