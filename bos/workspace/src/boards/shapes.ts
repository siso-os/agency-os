// origin: siso build. A board as plain facts, without the engine that draws on it: what stands on it and in which order, the words
// written on it, how far it reaches, and the line each thing is drawn with. The small picture, search and the tests read these.
import { inOrder, type Drawn, type Point, type Thing } from './things.ts'

export { inOrder, wordsOn, type Drawn, type Point, type Thing } from './things.ts'

const turned = ([x, y]: Point, [cx, cy]: Point, angle: number): Point => { const cos = Math.cos(angle), sin = Math.sin(angle); return [cx + (x - cx) * cos - (y - cy) * sin, cy + (x - cx) * sin + (y - cy) * cos] }
/** Left, top, right, bottom, before it is turned. */
export function edges(one: Thing): [number, number, number, number] {
  if (!one.points?.length) return [one.x, one.y, one.x + one.width, one.y + one.height]
  const xs = one.points.map(([x]) => x), ys = one.points.map(([, y]) => y)
  return [one.x + Math.min(...xs), one.y + Math.min(...ys), one.x + Math.max(...xs), one.y + Math.max(...ys)]
}
export function reach(things: Thing[]): { x: number; y: number; width: number; height: number } | null {
  if (!things.length) return null
  let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity
  for (const one of things) {
    const [a, b, c, d] = edges(one), middle: Point = [(a + c) / 2, (b + d) / 2]
    for (const corner of [[a, b], [c, b], [c, d], [a, d]] as Point[]) { const [x, y] = one.angle ? turned(corner, middle, one.angle) : corner; left = Math.min(left, x); top = Math.min(top, y); right = Math.max(right, x); bottom = Math.max(bottom, y) }
  }
  return { x: left, y: top, width: right - left, height: bottom - top }
}

/** How round a corner is, the way Excalidraw counts it: a quarter of the side, and no more than 32. */
export const corner = (side: number, round: Thing['roundness']): number => (!round ? 0 : round.type === 3 ? Math.min(side / 4, round.value ?? 32) : side / 4)
const n = (value: number) => Math.round(value * 100) / 100, at = ([x, y]: Point) => `${n(x)} ${n(y)}`
const towards = ([ax, ay]: Point, [bx, by]: Point, far: number): Point => { const long = Math.hypot(bx - ax, by - ay) || 1, part = Math.min(far / long, .5); return [ax + (bx - ax) * part, ay + (by - ay) * part] }
/** A line through points with every corner rounded off. */
const eased = (points: Point[], far: number): string => points.map((one, k) => { const before = points[k - 1], after = points[k + 1]; return !before ? `M${at(one)}` : !after || !far ? `L${at(one)}` : `L${at(towards(one, before, far))}Q${at(one)} ${at(towards(one, after, far))}` }).join('')
/** The two handles of the curve between two points: it passes through every point, as Excalidraw's does. */
const handles = (points: Point[], k: number): [Point, Point] => { const a = points[k - 1] ?? points[k]!, b = points[k]!, c = points[k + 1]!, d = points[k + 2] ?? c; return [[b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6], [c[0] - (d[0] - b[0]) / 6, c[1] - (d[1] - b[1]) / 6]] }
const curved = (points: Point[]): string => points.slice(1).reduce((path, to, k) => { const [p, q] = handles(points, k); return `${path}C${at(p)} ${at(q)} ${at(to)}` }, `M${at(points[0]!)}`)
export const lineOf = (one: Thing): string => { const points = one.points ?? []; return points.length < 2 ? '' : one.elbowed ? eased(points, 16) : one.roundness && points.length > 2 ? curved(points) : eased(points, 0) }
/** Drawn by hand: through the middle of every two points, so no corner is left. */
export const strokeOf = (points: Point[]): string => (points.length < 2 ? '' : `M${at(points[0]!)}${points.slice(1, -1).map((one, k) => { const next = points[k + 2]!; return `Q${at(one)} ${at([(one[0] + next[0]) / 2, (one[1] + next[1]) / 2])}` }).join('')}L${at(points.at(-1)!)}`)
export function diamondOf({ width: w, height: h, roundness }: Thing): string {
  const tips: Point[] = [[w / 2, 0], [w, h / 2], [w / 2, h], [0, h / 2]], far = corner(Math.min(w, h) / 2, roundness) * 1.4
  return `${tips.map((tip, k) => (far ? `${k ? 'L' : 'M'}${at(towards(tip, tips[(k + 3) % 4]!, far))}Q${at(tip)} ${at(towards(tip, tips[(k + 1) % 4]!, far))}` : `${k ? 'L' : 'M'}${at(tip)}`)).join('')}Z`
}
/** Comes back to where it began, so it is a shape and can hold a colour. */
export const shuts = (points: Point[] = []): boolean => points.length > 2 && Math.hypot(points[0]![0] - points.at(-1)![0], points[0]![1] - points.at(-1)![1]) <= 8
/** The head of an arrow at one end. `full` is filled in. */
export function headOf(one: Thing, end: 'start' | 'end'): { path: string; full: boolean } | null {
  const kind = end === 'end' ? one.endArrowhead : one.startArrowhead, points = end === 'end' ? one.points ?? [] : [...(one.points ?? [])].reverse()
  if (!kind || points.length < 2) return null
  const tip = points.at(-1)!, before = points.at(-2)!, from = one.roundness && !one.elbowed && points.length > 2 ? handles(points, points.length - 2)[1] : before, long = Math.hypot(tip[0] - before[0], tip[1] - before[1]), angle = Math.atan2(tip[1] - from[1], tip[0] - from[0])
  const open = kind === 'arrow', size = Math.min(open ? 30 : kind.startsWith('diamond') ? 12 : 15, long / 2), back = (turn: number, far = size): Point => [tip[0] - far * Math.cos(angle + turn), tip[1] - far * Math.sin(angle + turn)], full = !kind.endsWith('outline')
  if (open) return { path: `M${at(back(.35))}L${at(tip)}L${at(back(-.35))}`, full: false }
  if (kind === 'bar') return { path: `M${at([tip[0] - size * Math.sin(angle), tip[1] + size * Math.cos(angle)])}L${at([tip[0] + size * Math.sin(angle), tip[1] - size * Math.cos(angle)])}`, full: false }
  if (kind.startsWith('triangle')) return { path: `M${at(tip)}L${at(back(.44))}L${at(back(-.44))}Z`, full }
  if (kind.startsWith('diamond')) return { path: `M${at(tip)}L${at(back(.5))}L${at(back(0, size * 1.75))}L${at(back(-.5))}Z`, full }
  if (kind.startsWith('crowfoot')) return { path: `M${at(tip)}L${at(back(0))}M${at(back(0))}L${at([tip[0] - size * Math.sin(angle) * .5, tip[1] + size * Math.cos(angle) * .5])}M${at(back(0))}L${at([tip[0] + size * Math.sin(angle) * .5, tip[1] - size * Math.cos(angle) * .5])}`, full: false }
  const [cx, cy] = back(0, size / 2), r = size / 2
  return { path: `M${at([cx - r, cy])}a${n(r)} ${n(r)} 0 1 0 ${n(size)} 0a${n(r)} ${n(r)} 0 1 0 ${n(-size)} 0Z`, full }
}

/** Excalidraw's faces by number, and where the first line stands in its height: ascent and descent as parts of the size. */
export const FACES: Record<number, [family: string, ascent: number, descent: number]> = { 1: ['Virgil', .886, .374], 2: ['Helvetica, Arial, sans-serif', .77, .23], 3: ['Cascadia, monospace', .928, .234], 5: ['Excalifont', .886, .374], 6: ['Nunito', 1.011, .353], 7: ['Lilita One', .923, .22], 8: ['Comic Shanns, monospace', .75, .25], 9: ['Liberation Sans, Arial, sans-serif', .905, .212] }
export const faceOf = (family = 6) => FACES[family] ?? FACES[6]!
export function baseline({ fontSize = 20, lineHeight = 1.25, fontFamily }: Thing): number { const [, up, down] = faceOf(fontFamily); return fontSize * (up + (lineHeight - up - down) / 2) }
