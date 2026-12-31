// origin: siso build
// 2:1 isometric projection, primitives, depth sort.

export const TW = 20
export const TH = 10
export const TZ = 16

export type Pt = readonly [number, number]
export type Pt3 = readonly [number, number, number]
export type Bounds = readonly [number, number, number, number, number, number]

export type Tone =
  | 'a-top' | 'a-l' | 'a-r' | 'a-soft' | 'a-deep'
  | 'p-top' | 'p-l' | 'p-r'
  | 'w-top' | 'w-l' | 'w-r'
  | 's-top' | 's-l' | 's-r'
  | 'g-top' | 'g-l' | 'g-r' | 'g-soft' | 'g-mid' | 'g-deep'
  | 'i-top' | 'i-l' | 'i-r'
  | 'ok-top' | 'ok-l' | 'ok-r'
  | 'glass' | 'scr' | 'scr-hi' | 'lamp' | 'warn' | 'crit'
  | 'sh' | 'sh-soft'

export interface PolyShape { k: 'p'; d: string; t: Tone; o?: number; c?: string; nl?: boolean }
export interface LineShape { k: 'l'; d: string; t: Tone; w?: number; o?: number; c?: string }
export interface EllShape { k: 'e'; cx: number; cy: number; rx: number; ry: number; t: Tone; o?: number; c?: string; nl?: boolean }
export type IsoShape = PolyShape | LineShape | EllShape

export const r1 = (n: number): number => Math.round(n * 10) / 10
export const iso = (x: number, y: number, z = 0): Pt => [r1((x - y) * TW), r1((x + y) * TH - z * TZ)]

export const path3 = (pts: readonly Pt3[], close = true): string => {
  let d = ''
  for (let i = 0; i < pts.length; i++) {
    const [sx, sy] = iso(pts[i]![0], pts[i]![1], pts[i]![2])
    d += `${i ? 'L' : 'M'}${sx} ${sy}`
  }
  return close ? `${d}Z` : d
}

export const poly3 = (pts: readonly Pt3[], t: Tone, o?: number, c?: string, nl?: boolean): PolyShape => ({ k: 'p', d: path3(pts), t, o, c, nl })
export const line3 = (pts: readonly Pt3[], t: Tone, w = 1, o?: number, c?: string): LineShape => ({ k: 'l', d: path3(pts, false), t, w, o, c })
export const lines3 = (segs: readonly (readonly Pt3[])[], t: Tone, w = 1, o?: number, c?: string): LineShape => ({ k: 'l', d: segs.map((s) => path3(s, false)).join(''), t, w, o, c })

/** Flat horizontal quad at height z. */
export const flat = (x: number, y: number, z: number, w: number, d: number, t: Tone, o?: number, c?: string, nl?: boolean): PolyShape =>
  poly3([[x, y, z], [x + w, y, z], [x + w, y + d, z], [x, y + d, z]], t, o, c, nl)

/** Vertical panel facing +y (toward top-left light). */
export const faceY = (x: number, y: number, z: number, w: number, h: number, t: Tone, o?: number, c?: string, nl?: boolean): PolyShape =>
  poly3([[x, y, z], [x + w, y, z], [x + w, y, z + h], [x, y, z + h]], t, o, c, nl)

/** Vertical panel facing +x (shaded side). */
export const faceX = (x: number, y: number, z: number, d: number, h: number, t: Tone, o?: number, c?: string, nl?: boolean): PolyShape =>
  poly3([[x, y, z], [x, y + d, z], [x, y + d, z + h], [x, y, z + h]], t, o, c, nl)

export const ell3 = (x: number, y: number, z: number, rx: number, ry: number, t: Tone, o?: number, c?: string, nl?: boolean): EllShape => {
  const [cx, cy] = iso(x, y, z)
  return { k: 'e', cx, cy, rx: r1(rx), ry: r1(ry), t, o, c, nl }
}

export const ellPath = (cx: number, cy: number, rx: number, ry: number): string =>
  `M${r1(cx - rx)} ${cy}a${rx} ${ry} 0 1 0 ${r1(rx * 2)} 0a${rx} ${ry} 0 1 0 ${r1(-rx * 2)} 0Z`

/** True 3D isometric wheel/ring standing upright on X-Z or Y-Z plane. */
export function isoRing(cx: number, cy: number, cz: number, rad: number, t: Tone, axis: 'x' | 'y' = 'x', opts?: { fill?: boolean; w?: number; o?: number; c?: string; nl?: boolean }): PolyShape | LineShape {
  const pts: Pt3[] = []
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2
    const u = Math.cos(a) * rad, v = Math.sin(a) * rad * 1.15
    pts.push(axis === 'x' ? [cx + u, cy, cz + v] : [cx, cy + u, cz + v])
  }
  return opts?.fill === false ? { k: 'l', d: path3(pts), t, w: opts.w ?? 2, o: opts.o, c: opts.c } : poly3(pts, t, opts?.o, opts?.c, opts?.nl)
}

export const shadowAt = (x: number, y: number, w: number, d: number, z = 0, o?: number): EllShape =>
  ell3(x + w / 2 + 0.08, y + d / 2 + 0.04, z, (w + d) * 10.2, (w + d) * 5.1, 'sh', o, undefined, true)

/** Axis-aligned isometric box: top (+z brightest), left (+y mid), right (+x darkest). */
export function box(x: number, y: number, z: number, w: number, d: number, h: number, top: Tone, left: Tone, right: Tone, opts?: { noTop?: boolean; noLeft?: boolean; noRight?: boolean; c?: string; nl?: boolean; o?: number }): IsoShape[] {
  const out: IsoShape[] = []
  if (!opts?.noLeft) out.push(faceY(x, y + d, z, w, h, left, opts?.o, opts?.c, opts?.nl))
  if (!opts?.noRight) out.push(faceX(x + w, y, z, d, h, right, opts?.o, opts?.c, opts?.nl))
  if (!opts?.noTop) out.push(flat(x, y, z + h, w, d, top, opts?.o, opts?.c, opts?.nl))
  return out
}

export const hbox = (x: number, y: number, z: number, w: number, d: number, h: number, hue: 'a' | 'p' | 'w' | 's' | 'g' | 'i' | 'ok', opts?: { noTop?: boolean; noLeft?: boolean; noRight?: boolean; c?: string; nl?: boolean; o?: number }): IsoShape[] =>
  box(x, y, z, w, d, h, `${hue}-top`, `${hue}-l`, `${hue}-r`, opts)

export function cyl(cx: number, cy: number, z: number, rad: number, h: number, top: Tone, sideL: Tone, sideR: Tone, c?: string): IsoShape[] {
  const [px, py0] = iso(cx, cy, z)
  const py1 = r1(py0 - h * TZ), rx = r1(rad * TW * 1.42), ry = r1(rad * TH * 1.42)
  return [
    { k: 'p', d: `M${r1(px - rx)} ${py1}L${r1(px - rx)} ${py0}A${rx} ${ry} 0 0 0 ${r1(px + rx)} ${py0}L${r1(px + rx)} ${py1}Z`, t: sideL, c },
    { k: 'p', d: `M${px} ${py1}L${px} ${r1(py0 + ry)}A${rx} ${ry} 0 0 0 ${r1(px + rx)} ${py0}L${r1(px + rx)} ${py1}Z`, t: sideR, c, nl: true },
    { k: 'e', cx: px, cy: py1, rx, ry, t: top, c },
  ]
}

export function gridLines(x0: number, y0: number, w: number, d: number, step: number, t: Tone, o = 0.24): LineShape {
  const segs: Pt3[][] = []
  for (let x = x0 + step; x < x0 + w - 0.01; x += step) segs.push([[x, y0, 0], [x, y0 + d, 0]])
  for (let y = y0 + step; y < y0 + d - 0.01; y += step) segs.push([[x0, y, 0], [x0 + w, y, 0]])
  return lines3(segs, t, 0.7, o)
}

export function mirrorShapes(shapes: readonly IsoShape[], cx: number): IsoShape[] {
  return shapes.map((s) => s.k === 'e' ? { ...s, cx: r1(2 * cx - s.cx) } : { ...s, d: s.d.replace(/(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)/g, (_, sx: string, sy: string) => `${r1(2 * cx - Number(sx))} ${sy}`) })
}

export interface SortableItem { bounds: Bounds }

/** Topological painter's sort for axis-aligned isometric boxes with midpoint tie-break. */
export function sortIso<T extends SortableItem>(items: readonly T[]): T[] {
  const n = items.length
  if (n <= 1) return items.slice()
  const eps = 0.02, edges: number[][] = Array.from({ length: n }, () => []), indeg = new Array<number>(n).fill(0)
  for (let i = 0; i < n; i++) {
    const a = items[i]!.bounds
    for (let j = i + 1; j < n; j++) {
      const b = items[j]!.bounds
      const ox = a[0] < b[3] - eps && a[3] > b[0] + eps, oy = a[1] < b[4] - eps && a[4] > b[1] + eps
      if (ox && oy) { if (a[5] <= b[2] + eps) { edges[i]!.push(j); indeg[j]!++ } else if (b[5] <= a[2] + eps) { edges[j]!.push(i); indeg[i]!++ } }
      else if (oy) { if (a[3] <= b[0] + eps) { edges[i]!.push(j); indeg[j]!++ } else if (b[3] <= a[0] + eps) { edges[j]!.push(i); indeg[i]!++ } }
      else if (ox) { if (a[4] <= b[1] + eps) { edges[i]!.push(j); indeg[j]!++ } else if (b[4] <= a[1] + eps) { edges[j]!.push(i); indeg[i]!++ } }
    }
  }
  const depth = (i: number) => { const b = items[i]!.bounds; return (b[0] + b[3] + b[1] + b[4]) * 0.5 + (b[2] + b[5]) * 0.02 }
  const done = new Array<boolean>(n).fill(false), out: T[] = []
  for (let step = 0; step < n; step++) {
    let best = -1
    for (let i = 0; i < n; i++) if (!done[i] && indeg[i] === 0 && (best === -1 || depth(i) < depth(best))) best = i
    if (best === -1) for (let i = 0; i < n; i++) if (!done[i] && (best === -1 || depth(i) < depth(best))) best = i
    done[best] = true; out.push(items[best]!)
    for (const nxt of edges[best]!) indeg[nxt]!--
  }
  return out
}
