// origin: siso build. Our own things for the stage, each the drawn scene of the same name with a back to it: the cup, the gift, and the key to the door.
import { arc, block, plate, rod, star, turned, type Solid, type Spot } from './shapes.ts'

/** A soft line through these points. */
const bent = (side: [number, number][]): [number, number][] => side.slice(1).flatMap((to, n) => { const from = side[n]!, before = side[n - 1] ?? from, after = side[n + 2] ?? to; return Array.from({ length: 5 }, (_, k): [number, number] => { const t = (k + 1) / 5, at = (i: 0 | 1) => .5 * (2 * from[i] + (to[i] - before[i]) * t + (2 * before[i] - 5 * from[i] + 4 * to[i] - after[i]) * t * t + (3 * from[i] - before[i] - 3 * to[i] + after[i]) * t ** 3); return [Math.max(0, at(0)), at(1)] }) })
const turn = (path: Spot[], degrees: number): Spot[] => { const a = (degrees * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a); return path.map(([x, y, z]) => [x * c + z * s, y, z * c - x * s]) }
const loop = (way: number): Spot[] => { const path = Array.from({ length: 33 }, (_, n): Spot => { const a = (n / 32) * Math.PI * 2, r = 1 - Math.cos(a); return [way * r * .3, 1.12 + Math.sin(a) * .2 + r * .13, 0] }); return path }

export const THINGS = {
  cup: (): Solid[] => [
    turned('gold', [[0, -.42], [.13, -.42], ...bent([[.13, -.42], [.14, -.2], [.22, -.08], [.42, .04], [.6, .22], [.7, .5], [.74, .8], [.76, 1]]), [.75, 1.04], [.69, 1.04], [.67, 1], ...bent([[.67, 1], [.62, .5], [.48, .22], [.2, .1], [0, .08]])], .8),
    turned('gold', [[0, -.62], [.4, -.62], [.42, -.58], [.38, -.52], [.18, -.46], [.13, -.4], [0, -.4]], .8),
    ...[1, -1].map((way) => rod('gold', arc([way * .68, .58, 0], way * .4, .33, 112, -118, 30), .06, { gloss: .8 })),
    block('deep', [.98, .34, .98], .07, [0, -.79, 0], .2), block('main', [1.2, .14, 1.2], .06, [0, -1, 0], .2),
    plate('paper', star(5, .22, .1), .08, [0, .62, .71], 0),
  ],
  gift: (): Solid[] => [
    block('main', [1.5, 1.12, 1.5], .06, [0, 0, 0], .15), block('deep', [1.68, .32, 1.68], .07, [0, .66, 0], .15),
    block('gold', [.3, 1.13, 1.52], .02, [0, 0, 0], .3), block('gold', [1.52, 1.13, .3], .02, [0, 0, 0], .3), block('gold', [.3, .345, 1.705], .03, [0, .66, 0], .3), block('gold', [1.705, .345, .3], .03, [0, .66, 0], .3),
    ...[1, -1].map((way) => rod('gold', turn(loop(way), 32), .06, { deep: .15, ring: true, up: turn([[0, 0, 1]], 32)[0]!, gloss: .3 })), block('gold', [.24, .2, .24], .08, [0, .96, 0], .3),
  ],
  key: (): Solid[] => [
    rod('gold', arc([0, .72, 0], .42, .42, 0, 351, 40), .13, { ring: true, gloss: .8 }), turned('gold', [[0, .02], [.17, .02], [.2, .06], [.2, .16], [.17, .2], [0, .2]], .8), rod('gold', [[0, .1, 0], [0, -1.12, 0]], .1, { gloss: .8 }),
    block('gold', [.4, .16, .15], .03, [.24, -1, 0], .8), block('gold', [.28, .16, .15], .03, [.18, -.72, 0], .8),
    rod('soft', arc([.3, .42, 0], .2, .2, 20, 371, 28).map(([x, y]): Spot => [x, y, (y - .42) * .9]), .035, { ring: true, gloss: .5 }), block('main', [.5, .7, .12], .05, [.5, -.06, -.1], .2), block('paper', [.28, .07, .02], .01, [.5, -.02, -.03]), block('paper', [.18, .07, .02], .01, [.45, -.18, -.03]),
  ],
} satisfies Record<string, () => Solid[]>
export type ThingName = keyof typeof THINGS
export const isThing = (name: string): name is ThingName => Object.hasOwn(THINGS, name)
