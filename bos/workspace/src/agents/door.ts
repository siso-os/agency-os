// origin: siso build. Every way into the house for something that is not a person at a page: a key of an agent, somebody's own AI app, a key of
// their own. One list, whose it is and when it last came in, and each can be shut alone or all of them at once.
import type { AppFor, Linked } from '../apps/names.ts'
import type { AgentKey, Source } from '../base/model.ts'

export { monthAt, purseOf } from './purse.ts'
export interface Way { id: string; is: 'agent' | 'app' | 'key'; /** Whoever it works as: an agent, or the person it belongs to. */ who: string; name: string; for?: AppFor; /** It changes nothing. */ reads: boolean; at: number; used?: number; until?: number; end?: string }
/** Not used for so long: a door nobody needs. */
export const IDLE = 30 * 86_400_000
export const waysOf = (keys: AgentKey[], apps: Linked[]): Way[] => [
  ...keys.map(({ id, agent, name, at, used, end }): Way => ({ id, is: 'agent', who: agent, name, reads: false, at, used, end })),
  ...apps.map(({ id, person, kind, for: what, name, reads, at, used, until, end }): Way => ({ id, is: kind, who: person, name, for: what, reads, at, used, until, ...(end ? { end } : {}) })),
].sort((a, z) => (z.used ?? z.at) - (a.used ?? a.at))
export const isIdle = (one: Way, now: number) => now - (one.used ?? one.at) > IDLE
type Doors = Pick<Source, 'keys' | 'apps'>
export const shutOne = (source: Doors, one: Way): Promise<void> => (one.is === 'agent' ? source.keys!.end(one.id) : source.apps!.end(one.id))
/** All of them. One that does not shut keeps nobody from shutting the rest; those that are still open are given back. */
export async function shutAll(source: Doors, all: Way[]): Promise<Way[]> {
  const own = all.filter((one) => one.is === 'agent'), theirs = all.filter((one) => one.is !== 'agent')
  const left = await Promise.all([...own.map((one) => shutOne(source, one).then(() => [], () => [one])), ...(theirs.length ? [source.apps!.endAll(null).then(() => [], () => theirs)] : [])])
  return left.flat()
}
