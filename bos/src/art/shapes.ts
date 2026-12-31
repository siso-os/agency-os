// The outlines an emblem can have, worked out rather than drawn, so every one is as round and as heavy as the next.
// A 96 by 96 box, middle at 48. Erasable types only.
type Point = readonly [number, number]
const n = (v: number) => Math.round(v * 100) / 100
const at = (r: number, deg: number, cy = 48): Point => [48 + r * Math.sin((deg * Math.PI) / 180), cy - r * Math.cos((deg * Math.PI) / 180)]

/** A closed shape through these corners, each rounded by up to `r`. */
export function rounded(points: readonly Point[], r: number): string {
  let d = ''
  points.forEach((corner, i) => {
    const before = points[(i + points.length - 1) % points.length]!, after = points[(i + 1) % points.length]!
    const near = (other: Point): Point => {
      const dx = other[0] - corner[0], dy = other[1] - corner[1], long = Math.hypot(dx, dy) || 1, k = Math.min(r, long / 2) / long
      return [corner[0] + dx * k, corner[1] + dy * k]
    }
    const a = near(before), b = near(after)
    d += `${i ? 'L' : 'M'}${n(a[0])} ${n(a[1])}Q${n(corner[0])} ${n(corner[1])} ${n(b[0])} ${n(b[1])}`
  })
  return `${d}Z`
}
const polygon = (sides: number, r: number, turn = 0, cy = 48) => Array.from({ length: sides }, (_, i) => at(r, turn + (i * 360) / sides, cy))
const burst = (points: number, out: number, into: number) => Array.from({ length: points * 2 }, (_, i) => at(i % 2 ? into : out, (i * 180) / points))
/** Bumps round a circle, like a wax seal or a bottle cap. */
function scallop(count: number, r: number, bump: number): string {
  const p = polygon(count, r, 180 / count)
  return p.map((q, i) => (i ? `A${bump} ${bump} 0 0 1 ${n(q[0])} ${n(q[1])}` : `M${n(q[0])} ${n(q[1])}`)).join('') + `A${bump} ${bump} 0 0 1 ${n(p[0]![0])} ${n(p[0]![1])}Z`
}

export const EMBLEM_SHAPES = {
  circle: 'M48 7a41 41 0 1 0 0 82a41 41 0 1 0 0-82Z',
  hex: rounded(polygon(6, 44), 9),
  shield: 'M48 6.5C58.5 13.5 70.5 16.6 81 16.8A4 4 0 0 1 85 20.8V45.5C85 67.5 69.8 82 50 89.4A5.6 5.6 0 0 1 46 89.4C26.2 82 11 67.5 11 45.5V20.8A4 4 0 0 1 15 16.8C25.5 16.6 37.5 13.5 48 6.5Z',
  diamond: rounded(polygon(4, 45), 13),
  crest: rounded([[13, 11], [83, 11], [83, 57], [48, 90], [13, 57]], 10),
  star: rounded(burst(5, 47, 28), 8),
  seal: scallop(12, 39, 11),
  burst: rounded(burst(12, 44, 37.5), 4),
  tile: rounded([[9, 9], [87, 9], [87, 87], [9, 87]], 25),
  gem: rounded([[29, 10], [67, 10], [88, 38], [48, 89], [8, 38]], 7),
} as const
export type EmblemShape = keyof typeof EMBLEM_SHAPES

/** The rays behind the highest tier. */
export const RAYS = rounded(burst(16, 48, 41), 2)

/** A branch of leaves up the left side; mirror it for the right. */
export const LAUREL = (() => {
  let d = ''
  for (let i = 0; i < 7; i++) {
    const deg = 190 + i * 18, foot = at(42, deg), tip = at(50, deg + 21), out = at(53, deg + 5), into = at(41, deg + 17)
    d += `M${n(foot[0])} ${n(foot[1])}Q${n(out[0])} ${n(out[1])} ${n(tip[0])} ${n(tip[1])}Q${n(into[0])} ${n(into[1])} ${n(foot[0])} ${n(foot[1])}Z`
  }
  return d
})()
/** A five-pointed star of radius `r` round a point. */
export const starAt = (cx: number, cy: number, r: number) => rounded(burst(5, r, r * .5).map(([x, y]) => [x - 48 + cx, y - 48 + cy] as Point), r * .16)
