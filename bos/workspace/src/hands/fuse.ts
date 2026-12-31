// origin: siso build. When an agent stops by itself: more than so many acts in an hour, or so many wishes refused one after the other. An owner sets both, and lets it go on.
import { withinCap } from '../server/foundation.ts'
import { reachOf } from './may.ts'
import type { Change, Deed, Person, Reach } from '../base/model.ts'

export const HOURLY = 400, FUSE = 5
const HOUR = 3_600_000
type Has = { all(of: 'deed'): Deed[] }
/** Its own acts: of somebody with an app, only those of that app. */
const actsOf = (box: Has, who: string, app?: string) => box.all('deed').filter((one) => one.by === who && one.app?.id === app)
/** Taking something back is an act too. */
export const inHour = (box: Has, who: string, app?: string, now = Date.now()): number => actsOf(box, who, app).reduce((n, one) => n + (one.at > now - HOUR ? 1 : 0) + (one.state === 'back' && !!one.said && one.said.at > now - HOUR && one.said.by === who && one.said.app === app ? 1 : 0), 0)
/** How many were refused one after the other, up to now. One yes, or a person who lets it go on, begins anew; an app tries again after an hour. */
export function refused(box: Has, agent: Person, app?: string, now = Date.now()): number {
  let n = 0
  const since = app ? now - HOUR : (agent.lit ?? 0)
  for (const one of actsOf(box, agent.id, app).filter((each) => each.said && each.said.at > since && (each.state === 'no' || (each.state === 'done' && each.said.by !== agent.id) || (!!app && each.state === 'done'))).reverse().sort((a, z) => z.said!.at - a.said!.at)) { if (one.state !== 'no') break; n++ }
  return n
}
export const isBlown = (box: Has, agent: Person, app?: string, now = Date.now()): boolean => refused(box, agent, app, now) >= (agent.fuse ?? FUSE)

/** Use the same kinds of work as the owner's permission switches. A request for
 * approval counts when made. Replaying a deed does not spend another place. */
export const perHour = (agent: Person, reach: Reach) => agent.trust?.hourly?.[reach] ?? (reach === 'delete' ? 25 : HOURLY)
export const reverseChanges = (changes: Change[]) => changes.map(one => ({ ...one, was: one.now, now: one.was }))
export function fitsHour(box: Has, agent: Person, changes: Change[], app?: string, now = Date.now(), { replacing, jobIds }: { replacing?: string; jobIds?: () => string[] } = {}) {
  const used = new Map<Reach, number>(), asked = new Map<Reach, number>()
  function add(totals: Map<Reach, number>, step: Change[]) {
    for (const change of step) {
      const key = reachOf(change)
      totals.set(key, (totals.get(key) ?? 0) + 1)
    }
  }
  add(asked, changes)
  // Progress reports go straight into a job. A job also recorded in a deed
  // consumes one place, even when we see both the deed and its committed log.
  const reports = asked.has('talk') && jobIds ? new Set(jobIds()) : undefined
  for (const deed of actsOf(box, agent.id, app)) {
    if (deed.at > now - HOUR && deed.id !== replacing) {
      add(used, deed.changes)
      if (reports) for (const change of deed.changes) reports.delete(change.id)
    }
    if (deed.state === 'back' && deed.said && deed.said.at > now - HOUR && deed.said.by === agent.id && deed.said.app === app) add(used, reverseChanges(deed.changes))
  }
  if (reports?.size) used.set('talk', (used.get('talk') ?? 0) + reports.size)
  return [...asked].every(([kind, many]) => withinCap(kind, perHour(agent, kind), used.get(kind) ?? 0, many))
}
