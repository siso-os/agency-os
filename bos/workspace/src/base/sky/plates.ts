// origin: siso build. Which of the eight paintings of the lake are seen at a moment, and how much of each. The light goes by the height of
// the sun and not by the clock, so a short winter day and a long summer one both have their own dawn and dusk. Never more than two at once:
// a phone loads those two and no other.
import type { World } from './worlds.ts'
import { HOUR } from '../../calendar/clock.ts'
import type { Sky } from './hour.ts'

export const HOURS = ['predawn', 'sunrise', 'morning', 'noon', 'afternoon', 'sunset', 'dusk', 'night'] as const
export type Hour = (typeof HOURS)[number]
/** The nearest painting, the other one, and how much of that other one lies over it: 0 to .5. */
export interface Mix { near: Hour; far: Hour; share: number }

const soft = (from: number, to: number, v: number) => { const t = Math.min(1, Math.max(0, (v - from) / (to - from))); return t * t * (3 - 2 * t) }
type Ladder = [height: number, plate: Hour][]
/** Where the sun stands highest at 15 degrees that is its noon, so the steps of the day come closer together there. */
const ladder = (rising: boolean, top: number): Ladder => {
  const day = Math.max(6, Math.min(12, top * .45)), noon = Math.max(day + 2, Math.min(36, top * .88))
  return rising ? [[-15, 'night'], [-7, 'predawn'], [1, 'sunrise'], [day, 'morning'], [noon, 'noon']] : [[-14, 'night'], [-6, 'dusk'], [.5, 'sunset'], [day, 'afternoon'], [noon, 'noon']]
}
function onto(all: Map<Hour, number>, steps: Ladder, height: number, much: number) {
  const add = (plate: Hour, share: number) => { if (share > 0) all.set(plate, (all.get(plate) ?? 0) + share) }
  const over = steps.findIndex(([at]) => at > height)
  if (over === 0) return add(steps[0]![1], much)
  if (over < 0) return add(steps.at(-1)![1], much)
  const [low, under] = steps[over - 1]!, [high, above] = steps[over]!, t = soft(low, high, height)
  add(under, much * (1 - t)); add(above, much * t)
}
/** Morning and evening light meet at noon and at midnight. Where the sun is then neither high nor deep, as in a northern winter, one passes into the other over two hours. */
export function mixOf(sky: Pick<Sky, 'sun' | 'noon' | 'top'>, at: number): Mix {
  const past = (((at - sky.noon) / HOUR + 36) % 24) - 12, all = new Map<Hour, number>()
  const evening = past > 6 || past < -6 ? 1 - soft(-1, 1, past > 0 ? past - 12 : past + 12) : soft(-1, 1, past)
  if (evening < 1) onto(all, ladder(true, sky.top), sky.sun.height, 1 - evening)
  if (evening > 0) onto(all, ladder(false, sky.top), sky.sun.height, evening)
  const [first, next] = [...all].sort((a, z) => z[1] - a[1])
  return next ? { near: first![0], far: next[0], share: next[1] / (first![1] + next[1]) } : { near: first![0], far: first![0], share: 0 }
}

/** All that is fetched to draw a place: its two paintings of this hour and the mask, and its lamps once they are lit. Nothing of another place, ever. */
export const sheetsOf = ({ links, lamps }: World, { near, far }: Mix, lit: boolean) => ({ needs: [links[near], links[far], links.land] as const, lamps: lit ? lamps : undefined })
