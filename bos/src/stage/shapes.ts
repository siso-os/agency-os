// origin: siso build. The few solids our own things are made of: something turned on a lathe, a block with round edges, a bent rod, a flat shape with a thickness.
// A thing is a list of these in the roles of a drawn scene, so it is always in the look's own colours and weighs no file.
import type { Model, Piece } from './glb.ts'

export type Role = 'main' | 'deep' | 'soft' | 'gold' | 'paper'
export type Solid = Omit<Piece, 'color'> & { role: Role; /** How much of the light comes back as one bright place: metal and lacquer. */ gloss?: number }
export type Spot = [number, number, number]
type Face = [Spot, Spot, Spot]

const less = (a: Spot, b: Spot): Spot => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a: Spot, b: Spot): Spot => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], long = (a: Spot) => Math.hypot(...a) || 1, unit = (a: Spot): Spot => { const n = long(a); return [a[0] / n, a[1] / n, a[2] / n] }, dot = (a: Spot, b: Spot) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

/** Faces to a solid. Two faces that meet at less than `soft` degrees run into each other; the rest keep an edge. */
export function solid(role: Role, faces: Face[], { gloss = 0, soft = 38 }: { gloss?: number; soft?: number } = {}): Solid {
  const kept = faces.filter(([a, b, c]) => long(cross(less(b, a), less(c, a))) > 1e-9 && Math.hypot(...cross(less(b, a), less(c, a))) > 1e-9), ways = kept.map(([a, b, c]) => cross(less(b, a), less(c, a))), units = ways.map(unit), least = Math.cos((soft * Math.PI) / 180), at = new Float32Array(kept.length * 9), looks = new Float32Array(kept.length * 9), round = new Map<string, number[]>(), key = (one: Spot) => one.map((n) => Math.round(n * 2000)).join()
  kept.forEach((face, n) => { for (const corner of face) { const name = key(corner), had = round.get(name); if (had) had.push(n); else round.set(name, [n]) } })
  kept.forEach((face, n) => face.forEach((corner, k) => {
    const sum: Spot = [0, 0, 0]
    for (const other of round.get(key(corner))!) if (dot(units[n]!, units[other]!) >= least) for (let i = 0; i < 3; i++) sum[i]! += ways[other]![i]!
    at.set(corner, n * 9 + k * 3); looks.set(unit(sum), n * 9 + k * 3)
  }))
  return { role, gloss, at, looks }
}
const sheet = (rows: Spot[][], shut = false): Face[] => rows.slice(1).flatMap((row, r) => row.slice(shut ? 0 : 1).flatMap((_, n): Face[] => { const i = n, j = (n + 1) % row.length, a = rows[r]![i]!, b = rows[r]![j]!, c = row[i]!, d = row[j]!; return [[a, b, c], [b, d, c]] }))

/** Turned on a lathe: `side` is [how far from the middle, how high], from the bottom up. */
export const turned = (role: Role, side: [number, number][], gloss?: number, steps = 48): Solid => solid(role, sheet(side.map(([r, y]) => Array.from({ length: steps }, (_, n): Spot => { const a = (-n / steps) * Math.PI * 2; return [Math.cos(a) * r, y, Math.sin(a) * r] })), true), { gloss })

/** A block with round edges, its middle at `at`. */
export function block(role: Role, [w, h, d]: Spot, edge: number, [x, y, z]: Spot = [0, 0, 0], gloss?: number): Solid {
  const steps = 3, half: Spot = [w / 2 - edge, h / 2 - edge, d / 2 - edge], line = [...Array.from({ length: steps + 1 }, (_, n) => [-1, Math.tan(((n / steps - 1) * Math.PI) / 4)] as const), ...Array.from({ length: steps + 1 }, (_, n) => [1, Math.tan(((n / steps) * Math.PI) / 4)] as const)], faces: Face[] = []
  for (const [u, v, o, way] of [[0, 1, 2, 1], [1, 0, 2, -1], [1, 2, 0, 1], [2, 1, 0, -1], [2, 0, 1, 1], [0, 2, 1, -1]] as const) faces.push(...sheet(line.map(([sv, tv]) => line.map(([su, tu]): Spot => {
    const out: Spot = [0, 0, 0]; out[u] = tu; out[v] = tv; out[o] = way; const to = unit(out), at: Spot = [x, y, z]; at[u] += su * half[u]; at[v] += sv * half[v]; at[o] += way * half[o]; return [at[0] + to[0] * edge, at[1] + to[1] * edge, at[2] + to[2] * edge]
  }))))
  return solid(role, faces, { gloss })
}

/** A rod along `path`, `wide` across and `deep` through (left out: round). `ring`: its end meets its start. */
export function rod(role: Role, path: Spot[], wide: number, { deep = wide, ring, up = [0, 0, 1], gloss, steps = 14 }: { deep?: number; ring?: boolean; up?: Spot; gloss?: number; steps?: number } = {}): Solid {
  const many = path.length, rows = path.map((at, n) => {
    const before = path[ring ? (n - 1 + many) % many : Math.max(0, n - 1)]!, after = path[ring ? (n + 1) % many : Math.min(many - 1, n + 1)]!, along = unit(less(after, before)), side = unit(cross(along, up)), top = cross(side, along)
    return Array.from({ length: steps }, (_, k): Spot => { const a = (k / steps) * Math.PI * 2, s = Math.cos(a) * wide, t = Math.sin(a) * deep; return [at[0] + side[0] * s + top[0] * t, at[1] + side[1] * s + top[1] * t, at[2] + side[2] * s + top[2] * t] })
  }), ends = ring ? [] : [rows[0]!, [...rows.at(-1)!].reverse()].flatMap((row, e) => row.map((_, n): Face => [e ? path.at(-1)! : path[0]!, row[(n + 1) % steps]!, row[n]!]))
  return solid(role, [...sheet(ring ? [...rows, rows[0]!] : rows, true), ...ends], { gloss })
}

/** A flat outline with a thickness, facing you. Every part of its edge can be seen from its middle. */
export function plate(role: Role, edge: [number, number][], deep: number, [x, y, z]: Spot = [0, 0, 0], gloss?: number): Solid {
  const front = edge.map(([a, b]): Spot => [a + x, b + y, z + deep / 2]), back = edge.map(([a, b]): Spot => [a + x, b + y, z - deep / 2]), faces: Face[] = []
  edge.forEach((_, n) => { const m = (n + 1) % edge.length; faces.push([[x, y, z + deep / 2], front[n]!, front[m]!], [[x, y, z - deep / 2], back[m]!, back[n]!], [front[n]!, back[n]!, front[m]!], [back[n]!, back[m]!, front[m]!]) })
  return solid(role, faces, { gloss })
}

/** Points on a round line: about [x, y], from one angle to another, in degrees. */
export const arc = ([x, y, z]: Spot, wide: number, tall: number, from: number, to: number, steps = 24): Spot[] => Array.from({ length: steps + 1 }, (_, n) => { const a = ((from + ((to - from) * n) / steps) * Math.PI) / 180; return [x + Math.cos(a) * wide, y + Math.sin(a) * tall, z] })
export const star = (points: number, big: number, small: number): [number, number][] => Array.from({ length: points * 2 }, (_, n) => { const a = Math.PI / 2 + (n * Math.PI) / points, r = n % 2 ? small : big; return [Math.cos(a) * r, Math.sin(a) * r] })

/** Solids to a thing that can stand on the stage. */
export function standing(solids: Solid[], colors: Record<Role, Piece['color']>): Model {
  const least = [Infinity, Infinity, Infinity], most = [-Infinity, -Infinity, -Infinity]
  for (const { at } of solids) for (let n = 0; n < at.length; n++) { least[n % 3] = Math.min(least[n % 3]!, at[n]!); most[n % 3] = Math.max(most[n % 3]!, at[n]!) }
  const middle = least.map((low, n) => (low + most[n]!) / 2) as Spot
  let reach = 0
  for (const { at } of solids) for (let n = 0; n < at.length; n += 3) reach = Math.max(reach, Math.hypot(at[n]! - middle[0], at[n + 1]! - middle[1], at[n + 2]! - middle[2]))
  return { pieces: solids.map(({ role, ...one }) => ({ ...one, color: colors[role] })), middle, reach, low: least[1]! }
}
