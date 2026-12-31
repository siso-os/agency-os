// origin: siso build. How the road is drawn: rows that wind back and forth where there is room, one winding line down on a phone. Every
// step has its place on it, and so does whoever stands between two of them. Numbers only, so it can be tried without a page.
export interface Spot { x: number; y: number }
type Curve = [Spot, Spot, Spot, Spot]
export interface Way {
  d: string; high: number; /** One row across, or one line down with the words beside it. */ down: boolean
  steps: Spot[]
  /** Where somebody stands who has done so many steps and that share of the next, as a part of the whole length. */
  along: (done: number, share: number) => number
  /** That part of the length as a place. */
  spot: (part: number) => Spot; long: number
}
const at = ([a, b, c, d]: Curve, t: number): Spot => { const u = 1 - t, k = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t] as const; return { x: a.x * k[0] + b.x * k[1] + c.x * k[2] + d.x * k[3], y: a.y * k[0] + b.y * k[1] + c.y * k[2] + d.y * k[3] } }
const FINE = 32
/** `clear`: how far from the middle of a step nobody stands, so a face never lies on its picture. */
export function wayFor(many: number, wide: number, { clear = 78 }: { clear?: number } = {}): Way {
  const across = wide >= 1080 ? 4 : wide >= 720 ? 3 : wide >= 540 ? 2 : 1, down = across === 1, steps: Spot[] = [], curves: Curve[] = []
  const ROW = 262, TALL = 148, side = down ? 0 : Math.max(120, wide / across / 2), gap = across > 1 ? (wide - side * 2) / (across - 1) : 0
  for (let n = 0; n < many; n += 1) {
    const row = Math.floor(n / across), col = n % across, back = row % 2 === 1
    steps.push(down ? { x: 58 + (n % 2 ? 16 : 0), y: 118 + n * TALL } : { x: side + (back ? across - 1 - col : col) * gap, y: 92 + row * ROW + (col % 2 ? 26 : 0) })
  }
  const first = steps[0], last = steps.at(-1)
  if (first && last) {
    const from = down ? { x: 58, y: 8 } : { x: 6, y: first.y - 18 }
    curves.push(down ? [from, { x: 40, y: 48 }, { x: 40, y: first.y - 40 }, first] : [from, { x: from.x + first.x * .4, y: from.y }, { x: first.x * .6, y: first.y }, first])
    for (let n = 1; n < steps.length; n += 1) {
      const a = steps[n - 1]!, z = steps[n]!
      if (down) { const lean = n % 2 ? 26 : -26; curves.push([a, { x: a.x + lean, y: a.y + TALL * .4 }, { x: z.x + lean, y: z.y - TALL * .4 }, z]) }
      else if (n % across) { const half = (z.x - a.x) / 2; curves.push([a, { x: a.x + half, y: a.y }, { x: z.x - half, y: z.y }, z]) }
      else { const out = (Math.floor((n - 1) / across) % 2 ? -1 : 1) * Math.min(side * 1.12, 210); curves.push([a, { x: a.x + out, y: a.y }, { x: z.x + out, y: z.y }, z]) }
    }
    // It goes on after the last one.
    const row = Math.floor((steps.length - 1) / across), way = row % 2 ? -1 : 1
    curves.push(down ? [last, { x: last.x - 20, y: last.y + 50 }, { x: last.x - 10, y: last.y + 90 }, { x: last.x - 14, y: last.y + 128 }] : [last, { x: last.x + way * 70, y: last.y }, { x: last.x + way * 110, y: last.y + 20 }, { x: last.x + way * Math.min(170, side - 26), y: last.y + 46 }])
  }
  const lines = curves.map((one) => Array.from({ length: FINE + 1 }, (_, n) => at(one, n / FINE))), longs = lines.map((dots) => dots.slice(1).reduce((sum, dot, n) => sum + Math.hypot(dot.x - dots[n]!.x, dot.y - dots[n]!.y), 0)), long = longs.reduce((sum, one) => sum + one, 0)
  const say = (one: Spot) => `${one.x.toFixed(1)} ${one.y.toFixed(1)}`
  return {
    steps, down, long, high: last ? last.y + (down ? 132 : 170) : 0, d: curves.length ? `M${say(curves[0]![0])}${curves.map((one) => `C${one.slice(1).map(say).join(' ')}`).join('')}` : '',
    along(done, share) {
      if (!long) return 0
      const n = Math.min(done, longs.length - 1), its = longs[n]!, begin = n ? Math.min(clear, its * .42) : 26, end = n === longs.length - 1 ? 26 : Math.min(clear, its * .42), room = Math.max(0, its - begin - end)
      return (longs.slice(0, n).reduce((sum, one) => sum + one, 0) + begin + room * Math.max(0, Math.min(1, share))) / long
    },
    spot(part) {
      let left = Math.max(0, Math.min(1, part)) * long
      for (const [n, one] of longs.entries()) {
        if (left > one && n < longs.length - 1) { left -= one; continue }
        const dots = lines[n]!
        for (let m = 1; m < dots.length; m += 1) { const a = dots[m - 1]!, z = dots[m]!, far = Math.hypot(z.x - a.x, z.y - a.y); if (left <= far || m === dots.length - 1) { const k = far ? Math.min(1, left / far) : 0; return { x: a.x + (z.x - a.x) * k, y: a.y + (z.y - a.y) * k } } left -= far }
      }
      return { x: 0, y: 0 }
    },
  }
}
/** Those who stand so near each other that their faces would lie on one another stand as one group. `parts` go from the front to the back. */
export function together<T extends { part: number }>(some: T[], long: number, near = 50): { part: number; those: T[] }[] {
  const out: { part: number; those: T[] }[] = []
  for (const one of [...some].sort((a, z) => z.part - a.part)) { const last = out.at(-1); if (last && (last.part - one.part) * long < near) last.those.push(one); else out.push({ part: one.part, those: [one] }) }
  return out
}
