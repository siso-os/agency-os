// origin: siso build. When the day of the house began.
import { dayIn, fromWall, wallOf, zoneOf } from '../base/clock.ts'
import type { Has } from './shifts.ts'

export const dayStartIn = (box: Pick<Has, 'one'>, now: number) => fromWall(wallOf(dayIn(now, zoneOf(box))), zoneOf(box))
