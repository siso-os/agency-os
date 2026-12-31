// origin: siso build. Who can take something over this minute: whoever is away, asleep where they live, outside their own hours or between two shifts
// would only find it later. Pure: from what they said themselves, the rota and the clock where they are.
import type { Person } from '../base/model.ts'
import { DAY, MINUTE, NIGHT, fromWall, isNight, keyOf, wall, wallOf, zoneOf } from '../calendar/times.ts'
import { known } from '../rota/who.ts'
import { awayNow, works, type World } from '../base/line.ts'

const NEAR = 14 * DAY
export type Off =
  | { is: 'away'; until: string }
  /** The clock where they are, and when they wake. */ | { is: 'asleep'; clock: number; next: number }
  /** Outside their hours, or no shift now. */ | { is: 'off'; next?: number }
  /** They said they are done for today. */ | { is: 'done' }
const minutes = (clock: string) => { const [h = 0, m = 0] = clock.split(':').map(Number); return h * 60 + m }
/** The next time a shown clock says these minutes after midnight, on one of these days (1 is Monday). */
function nextAt(shown: number, zone: string, at: number, days?: number[]): number | undefined {
  for (let n = 0; n < 8; n += 1) { const day = wallOf(keyOf(shown)) + n * DAY, then = day + at * MINUTE; if (then > shown && (!days || days.includes(new Date(day).getUTCDay() || 7))) return fromWall(then, zone) }
  return undefined
}
/** Why somebody would not see it now, or nothing. `seen`: they have this workspace open, so none of it holds but that they said it themselves. */
export function offNow(box: World, one: Person, now = Date.now(), seen = false): Off | undefined {
  const away = awayNow(box, one, now)
  if (away) return { is: 'away', until: away.until }
  if (seen) return undefined
  const zone = one.zone ?? zoneOf(box), shown = wall(now, zone), at = new Date(shown), clock = at.getUTCHours() * 60 + at.getUTCMinutes()
  const near = known(box).filter((each) => each.who === one.id && Math.abs(each.start - now) < NEAR), on = near.some((each) => each.start <= now && each.end > now), next = near.filter((each) => each.start > now).sort((a, z) => a.start - z.start)[0]?.start
  if (on) return undefined
  if (isNight(shown)) return { is: 'asleep', clock: shown, next: nextAt(shown, zone, NIGHT.until * 60)! }
  if (one.presence === 'off') return { is: 'done' }
  // Whoever is in the rota works when it says so. Whoever wrote down hours of their own keeps those.
  if (near.length) return { is: 'off', ...(next ? { next } : {}) }
  if (!one.work) return undefined
  const { days, from, until } = one.work, starts = minutes(from), ends = minutes(until), today = at.getUTCDay() || 7, before = today === 1 ? 7 : today - 1
  const open = starts <= ends ? days.includes(today) && clock >= starts && clock < ends : (days.includes(today) && clock >= starts) || (days.includes(before) && clock < ends)
  return open || !days.length ? undefined : { is: 'off', next: nextAt(shown, zone, starts, days) }
}
/** Who is there instead: those who do the same first, then those with the least on their table. Never an agent, never a guest. */
export function awakeFor(box: World, { among, not = [], like, load = () => 0, seen = () => false, most = 2 }: { /** Only one of these. */ among?: string[]; not?: string[]; like?: Person; load?: (one: Person) => number; seen?: (id: string) => boolean; most?: number }, now = Date.now()): Person[] {
  const alike = (one: Person) => Number(!!like && one.role === like.role && !!one.role) * 2 + Number(!!like && one.team === like.team && !!one.team)
  return box.all('person').filter((one) => works(one) && !one.agent && one.access !== 'guest' && one.presence !== 'busy' && !not.includes(one.id) && (!among || among.includes(one.id)) && !offNow(box, one, now, seen(one.id)))
    .map((one) => ({ one, alike: alike(one), load: load(one) })).sort((a, z) => z.alike - a.alike || a.load - z.load || a.one.name.localeCompare(z.one.name)).slice(0, most).map(({ one }) => one)
}
/** Nobody is there now: who is the first to be, and when. */
export function firstBack(box: World, { among, not = [] }: { among?: string[]; not?: string[] }, now = Date.now()): { one: Person; at: number } | undefined {
  return box.all('person').flatMap((one) => { if (!works(one) || one.agent || one.access === 'guest' || not.includes(one.id) || (among && !among.includes(one.id))) return []; const off = offNow(box, one, now); return off && 'next' in off && off.next ? [{ one, at: off.next }] : [] }).sort((a, z) => a.at - z.at)[0]
}
