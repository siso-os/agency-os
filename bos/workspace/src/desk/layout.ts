// origin: siso build. Coordinates refer to the centre of a thing's footprint, in paper units.
import { styleOf } from '../live/lamp.ts'
export { styleOf, lampFinish, mugAnimal } from '../live/lamp.ts'
import type { Person } from '../base/model.ts'

export const canVisit = (viewer: Person, owner: Person) => [viewer, owner].every(p => !p.left && !p.agent && p.access !== 'guest')
export const pieces = {
  lamp: [134, 196, 79, 360], mug: [91, 81, 203, 436], pot: [70, 71, 324, 361],
  frame: [70, 89, 172, 345], books: [125, 85, 80, 454], dormouse: [124, 73, 316, 466],
  radio: [86, 71, 273, 399], takeaway: [54, 82, 267, 441], note: [76, 64, 125, 392],
  'alarm-clock': [72, 72, 251, 407], 'gift': [70, 70, 266, 429], 'first-key': [70, 70, 156, 399],
  'home': [80, 80, 322, 405], 'flame': [64, 64, 148, 374], 'megaphone': [80, 80, 259, 458],
} as const
export type Piece = keyof typeof pieces
export type Point = { x: number; y: number }
export type Layout = Partial<Record<Piece, Point>>
export const keys = Object.keys(pieces) as Piece[]
export const clamp = (n: number, low: number, high: number) => Math.max(low, Math.min(high, n))
export function place(id: Piece, { x, y }: Point): Point {
  const edge = pieces[id][0] / 2 + 3
  return { x: clamp(x, edge, 390 - edge), y: clamp(y, 334, 482) }
}
export function initial(id: Piece) {
  const [, , x, y] = pieces[id]
  return { x, y }
}
export function defaults(owner = ''): Layout {
  switch (styleOf(owner)) {
    case 1: return { lamp: { x: 200, y: 349 }, pot: { x: 54, y: 371 }, mug: { x: 116, y: 449 },
      radio: { x: 324, y: 390 }, 'alarm-clock': { x: 239, y: 455 } }
    case 2: return { lamp: { x: 141, y: 375 }, mug: { x: 63, y: 455 }, pot: { x: 336, y: 341 },
      books: { x: 283, y: 452 }, frame: { x: 222, y: 348 }, 'first-key': { x: 160, y: 470 } }
    case 3: return { lamp: { x: 225, y: 361 }, pot: { x: 66, y: 347 }, mug: { x: 322, y: 422 },
      dormouse: { x: 84, y: 457 }, frame: { x: 149, y: 377 }, radio: { x: 209, y: 465 } }
    case 4: return { lamp: initial('lamp'), pot: { x: 230, y: 365 }, mug: { x: 320, y: 440 },
      radio: { x: 131, y: 465 }, frame: { x: 323, y: 344 } }
    case 5: return { lamp: { x: 224, y: 347 }, mug: { x: 177, y: 435 }, pot: { x: 53, y: 346 },
      books: { x: 311, y: 459 }, 'alarm-clock': { x: 62, y: 452 } }
    case 6: return { lamp: { x: 190, y: 356 }, pot: { x: 58, y: 360 }, mug: { x: 288, y: 438 },
      dormouse: { x: 104, y: 462 }, radio: { x: 328, y: 352 } }
    case 7: return { lamp: { x: 88, y: 364 }, pot: { x: 295, y: 343 }, mug: { x: 91, y: 461 },
      frame: { x: 189, y: 368 }, books: { x: 312, y: 452 }, 'alarm-clock': { x: 200, y: 453 } }
    default: return { lamp: initial('lamp'), mug: initial('mug'), pot: initial('pot'),
      books: initial('books'), frame: initial('frame'), dormouse: initial('dormouse') }
  }
}
/** Private messages must never be inferable from the public arrangement. */
export function validLayout(value: unknown): value is Layout {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const layout = value as Layout
  if (!layout.lamp || !layout.mug || !layout.pot) return false
  return Object.entries(layout).every(([key, point]) => {
    if (!keys.includes(key as Piece) || key === 'takeaway' || key === 'note') return false
    if (!point || typeof point !== 'object' || Object.keys(point).length !== 2 || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return false
    const floor = place(key as Piece, point)
    return point.x === floor.x && point.y === floor.y
  })
}
export function shadow(base: Point, source: Point, lifted: boolean) {
  const dx = base.x - source.x, dy = base.y - source.y
  const reach = lifted ? 1.7 : 1
  return { x: clamp(dx * .42, -90, 90) * reach, y: clamp(dy * .23, -24, 46) * reach }
}

export function aisle(staff: Person[], viewer: Person) {
  return staff.filter(p => canVisit(viewer, p)).sort((a, b) =>
    a.team.localeCompare(b.team) || a.name.localeCompare(b.name) || a.id.localeCompare(b.id))
}
export function nearby(staff: Person[], person: Person) {
  if (staff.length < 3) return staff
  const i = staff.indexOf(person), n = staff.length
  return [staff[(i + n - 1) % n]!, person, staff[(i + 1) % n]!]
}

// Reserve a clear patch of wood for the cup, including on a desk the owner rearranged.
export function coffeeSpot(layout: Layout) {
  let best: Point = initial('takeaway'), space = -Infinity
  for (const y of [433, 380, 467]) for (let x = 36; x < 360; x += 20) {
    const clearance = Math.min(...keys.flatMap(id => {
      const at = layout[id]
      return at ? [Math.max(Math.abs(at.x - x) - pieces[id][0] / 2 - 27, Math.abs(at.y - y) - 60)] : []
    }))
    if (clearance > space) { best = { x, y }; space = clearance }
  }
  return best
}
