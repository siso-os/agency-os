// origin: siso build. Two clocks: what an hour of ours is where somebody else is, and whether it is night there. One that comes round again keeps our hour, so
// theirs may move with the seasons: that is said too. Pure.
import type { Box } from '../base/box.ts'
import type { Day } from '../base/model.ts'
import { DAY, HOUR, MINUTE, isNight, keyOf, repeats, timesOf, wall, wallOf, zoneOf } from './times.ts'

/** `from` and `until` are what the clock there shows; `days` how far its day is from ours. `later`: from that day of ours on it begins at another hour there. */
export interface Clock { zone: string; who: string[]; from: number; until: number; days: number; night: boolean; later?: { day: string; from: number; night: boolean } }
type Here = Pick<Box, 'one'>
/** Our clock as the page shows it: whoever looks may sit somewhere else than the house. */
export const pageWall = (at: number) => at - new Date(at).getTimezoneOffset() * MINUTE
/** Some of it is at night there. */
const sleeps = (from: number, until: number) => { for (let at = from; at < until; at += HOUR) if (isNight(at)) return true; return isNight(Math.max(from, until - MINUTE)) }
const hourOf = (shown: number) => shown % DAY
/** Everybody asked whose clock shows something else than ours, one line to a clock. None for a whole day, and none where both show the same. */
export function clocksOf(here: Here, day: Pick<Day, 'start' | 'end' | 'all' | 'people'> & Partial<Day>, ours: (at: number) => number = pageWall): Clock[] {
  if (day.all) return []
  const by = new Map<string, string[]>()
  for (const id of day.people) { const one = here.one('person', id); if (one?.zone && !one.agent && !one.left) by.set(one.zone, [...(by.get(one.zone) ?? []), id]) }
  // A year of it, by the clock of the house, which is the one a rule is counted on.
  const again = by.size && repeats(day as Day) ? timesOf([{ id: 'x', title: '', tone: 'neutral', by: '', ...day } as Day], day.start, day.start + 366 * DAY, zoneOf(here)) : []
  return [...by].flatMap(([zone, who]): Clock[] => {
    const from = wall(day.start, zone), until = wall(day.end, zone), own = ours(day.start), turn = again.find((one) => hourOf(wall(one.start, zone)) !== hourOf(from))
    if (from === own && !turn) return []
    const next = turn && wall(turn.start, zone)
    return [{ zone, who, from, until, days: Math.round((wallOf(keyOf(from)) - wallOf(keyOf(own))) / DAY), night: sleeps(from, until), ...(turn && next !== undefined ? { later: { day: keyOf(ours(turn.start)), from: next, night: sleeps(next, wall(turn.end, zone)) } } : {}) }]
  }).sort((a, z) => Number(z.night) - Number(a.night) || a.from - z.from)
}
/** "Asia/Ho_Chi_Minh" as a place. */
export const placeOfZone = (zone: string) => (zone.split('/').at(-1) ?? zone).replace(/_/g, ' ')
/** Every clock there is, by its place. */
export const everyZone = (): string[] => { const all = (Intl as unknown as { supportedValuesOf?: (of: 'timeZone') => string[] }).supportedValuesOf?.('timeZone') ?? []; return all.filter((one) => one.includes('/') && !one.startsWith('Etc/')).sort((a, z) => placeOfZone(a).localeCompare(placeOfZone(z))) }
