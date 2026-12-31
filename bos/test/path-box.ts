// How far a drawing's lines reach, for the tests of what we draw.
import { expect } from 'vitest'

/** The box of a path's points: ends, control points, and the four sides of every arc it really passes. */
export function box(d: string): [number, number, number, number] {
  const xs: number[] = [], ys: number[] = []
  const at = (x: number, y: number) => { xs.push(x); ys.push(y) }
  let x = 0, y = 0, sx = 0, sy = 0
  for (const [, letter, rest] of d.matchAll(/([a-zA-Z])([^a-zA-Z]*)/g)) {
    const up = letter?.toUpperCase(), rel = letter !== up
    const n = (rest?.match(/-?\d*\.?\d+/g) ?? []).map(Number)
    const step = ({ M: 2, L: 2, H: 1, V: 1, A: 7, C: 6, S: 4, Q: 4, Z: 0 } as Record<string, number>)[up!]
    if (step === undefined) throw new Error(`a step this test cannot read: ${letter} in ${d}`)
    if (step === 0) { x = sx; y = sy; continue }
    expect(n.length % step, `${letter} in ${d}`).toBe(0)
    for (let i = 0; i < n.length; i += step) {
      const a = n.slice(i, i + step), ox = rel ? x : 0, oy = rel ? y : 0
      if (up === 'H') x = ox + (a[0] ?? 0)
      else if (up === 'V') y = oy + (a[0] ?? 0)
      else if (up === 'A') {
        const [rx, ry, , large, sweep] = a as [number, number, number, number, number], ex = ox + (a[5] ?? 0), ey = oy + (a[6] ?? 0)
        const px = (x - ex) / 2 / rx, py = (y - ey) / 2 / ry, far = px * px + py * py, grow = Math.max(1, Math.sqrt(far))
        const k = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, 1 / far - 1)) * (far === 0 ? 0 : 1)
        const cx = (x + ex) / 2 + k * py * rx, cy = (y + ey) / 2 - k * px * ry
        const from = Math.atan2((y - cy) / ry, (x - cx) / rx), to = Math.atan2((ey - cy) / ry, (ex - cx) / rx), full = 2 * Math.PI
        const span = sweep ? ((to - from) % full + full) % full : ((from - to) % full + full) % full
        for (let q = 0; q < 4; q++) {
          const s = sweep ? ((q * Math.PI / 2 - from) % full + full) % full : ((from - q * Math.PI / 2) % full + full) % full
          if (s <= span + 1e-9) at(cx + rx * grow * Math.cos(q * Math.PI / 2), cy + ry * grow * Math.sin(q * Math.PI / 2))
        }
        x = ex; y = ey
      } else {
        for (let j = 0; j < a.length; j += 2) at(ox + (a[j] ?? 0), oy + (a[j + 1] ?? 0))
        x = ox + (a.at(-2) ?? 0); y = oy + (a.at(-1) ?? 0)
      }
      at(x, y)
      if (up === 'M' && i === 0) { sx = x; sy = y }
    }
  }
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
}
