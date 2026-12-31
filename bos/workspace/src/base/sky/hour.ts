// origin: siso build. The hour as the business's own sky shows it: where the sun and moon stand over its city, and how bright it is.
// The city is that of its time zone, so nobody is asked where they are and nothing is fetched.
import { DAY, HOUR, dayIn, fromWall, wallOf } from '../../calendar/clock.ts'
import { byClock } from './by-clock.ts'
import { placeOf } from './places.ts'
import { moonAt, moonPhase, sunAt, sunDay, type Aloft } from './sun.ts'

export interface Sky {
  sun: Aloft; moon: Aloft; phase: number; lit: number
  /** Before the sun's highest point of the day. */ rising: boolean
  /** South of the sun's path the picture looks north, and the sun crosses it from right to left. */ north: boolean
  /** The sun's highest point of the day: when, and how high. */ noon: number; top: number
  /** Known only when the zone is a place. */ rise?: number; set?: number; placed: boolean
}

/** With no place to go by, the clock alone (`by-clock.ts`). */
export function skyOf(at: number, zone: string): Sky {
  const spot = placeOf(zone), { lit, phase } = moonPhase(at)
  if (!spot) {
    const sun = byClock(at, zone), noon = fromWall(wallOf(dayIn(at, zone)) + 12 * HOUR, zone)
    return { sun, moon: byClock(at - phase * DAY, zone), lit, phase, rising: sun.bearing < 180, north: false, noon, top: byClock(noon, zone).height, placed: false }
  }
  const noon = fromWall(wallOf(dayIn(at, zone)) + 12 * HOUR, zone), { top, rise, set } = sunDay(noon, spot), sun = sunAt(at, spot), high = sunAt(top, spot)
  return { sun, moon: moonAt(at, spot), lit, phase, rising: at < top, north: high.bearing < 90 || high.bearing > 270, noon: top, top: high.height, placed: true, ...(rise ? { rise } : {}), ...(set ? { set } : {}) }
}

/** What the sun does next, for a line beside the date. Nothing where that is not known, and nothing late at night. */
export function sunNext(at: number, { rise, set }: Pick<Sky, 'rise' | 'set'>): { what: 'rises' | 'sets'; at: number } | undefined {
  if (!rise || !set) return undefined
  return at < rise ? { what: 'rises', at: rise } : at < set ? { what: 'sets', at: set } : undefined
}
