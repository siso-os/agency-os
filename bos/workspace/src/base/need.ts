// origin: siso build. The order of all that waits for one person. First by what it is: harm to a person, all of the business at stake, money lost
// today, somebody who waits for an answer, what is late, and the rest. Inside each whoever waits longest stands first. Pure and small: the frame, the phone and every page ask it.

export const RANKS = ['harm', 'loss', 'money', 'answer', 'late', 'rest'] as const
export type Rank = (typeof RANKS)[number]
/** What of an ask the order is made of. `need`: the module says itself what it is, where that does not follow from the rest. */
export interface Needing { id: string; at: number; until?: number; by?: string; yes?: unknown; need?: Rank }
export function rankOf(one: Needing, now = Date.now(), me?: string): Rank {
  if (one.need) return one.need
  // A page that is due to be read again keeps nobody waiting.
  if (one.id.startsWith('look ')) return 'rest'
  if (one.by && one.by !== me) return 'answer'
  if (one.until !== undefined && one.until < now) return 'late'
  return one.yes ? 'answer' : 'rest'
}
/** Since when it waits. A time nobody knows is not a young one: it stands before those that are known. */
const since = (one: Needing) => (Number.isFinite(one.at) ? one.at : -Infinity)
const oldest = (a: number, z: number) => (a === z ? 0 : a < z ? -1 : 1)
export const byNeed = (now = Date.now(), me?: string) => (a: Needing, z: Needing): number => RANKS.indexOf(rankOf(a, now, me)) - RANKS.indexOf(rankOf(z, now, me)) || oldest(since(a), since(z)) || oldest(a.until ?? Infinity, z.until ?? Infinity)
/** The same thing twice is one thing: by its name, or by the page it opens where one of the two is a task. */
export function once<T extends Needing & { href: string; task?: unknown }>(all: T[]): T[] {
  const ids = new Set<string>(), asked = new Set(all.filter((one) => !one.task).map((one) => one.href))
  return all.filter((one) => { if (ids.has(one.id) || (one.task && asked.has(one.href))) return false; ids.add(one.id); return true })
}
