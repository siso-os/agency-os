// origin: siso build. What stands at the head of a category: its own things side by side in a room, each as large as it is beside the others.
// What is sold out never stands there; another takes its place. Nothing is drawn here.
import { canBuy, type Goods, type Group } from './goods.ts'
import type { Piece } from './room.ts'
import type { Lineup, Scene, Stand } from './settings.ts'

/** `side`: how many centimetres they take beside each other, `tall`: the tallest of them. The second number of each is for the first three, which is all a phone has room for. */
export interface Lined { things: Piece[]; side: [number, number]; tall: [number, number]; /** The room of the first page they stand in, where nobody said which. */ scene?: Scene }

const MOST = 6, FEW = 3, AIR = 1.14
/** One kind, side by side: no more of them than leave each one large. So many times as wide as the tallest is tall. */
const LONG = 8.5
/** Rugs lie corner to corner: each next one is moved in by a quarter, and every second one up. The same two numbers are in `shop.css`. */
const IN = 0.26, UP = 0.6
/** Two words of a thing that stands by itself: how wide it is, and its picture alone. */
const alone = (one: Stand): boolean => !!(one.wide && one.shape && one.alone)
/** Nobody said what stands there: what already stands in a room of the first page, place by place, and on its feet. */
function fromRooms(scenes: readonly Scene[], mine: ReadonlySet<string>, goods: Goods, least: number): { scene: Scene; places: Stand[][] } | null {
  for (const scene of scenes) {
    const places = scene.spots.filter((spot) => !spot.hangs && !spot.wall).map((spot) => spot.things.filter((one) => alone(one) && mine.has(goods.of.get(one.row)?.id ?? ''))).filter((one) => one.length)
    if (places.length >= least) return { scene, places }
  }
  return null
}
/** Each thing by itself, in all its colours: where one kind is asked for, two sofas do not take turns on one place. */
function eachOne(places: Stand[][], goods: Goods): Stand[][] {
  const by = new Map<string, Stand[]>()
  for (const one of places.flat()) { const id = goods.of.get(one.row)?.id; if (id) by.set(id, [...(by.get(id) ?? []), one]) }
  return [...by.values()]
}
/** `kind`: this is one kind out of the category `said` is about. */
export function linedUp(goods: Goods, group: Pick<Group, 'products'>, said: Lineup | undefined, scenes: readonly Scene[], kind = false): Lined | null {
  const mine = new Set(group.products), found = said?.places.length ? null : fromRooms(scenes, mine, goods, kind ? 1 : 2), stood = new Set<string>(), first = found?.places ?? said?.places ?? []
  const all = (kind ? eachOne([...first, ...(said?.more ?? [])], goods) : first).flatMap((place): Piece[] => {
    for (const stand of place) {
      const product = goods.of.get(stand.row), variant = product?.variants.find((one) => one.id === stand.row)
      if (!product || !variant || !alone(stand) || !mine.has(product.id) || stood.has(variant.id) || !canBuy(variant)) continue
      stood.add(variant.id); return [{ stand, product, variant }]
    }
    return []
  }).slice(0, MOST)
  const measure = (of: readonly Piece[]): [number, number] => {
    const all = of.reduce((sum, one) => sum + one.stand.wide!, 0), tall = Math.max(...of.map((one) => one.stand.wide! / one.stand.shape!)), lies = said?.lies
    return [Math.round(lies ? all - of.slice(1).reduce((sum, one) => sum + one.stand.wide! * IN, 0) : all * AIR), Math.round((lies ? tall * (1 + UP) : tall) * 10) / 10]
  }
  if (all.length < (kind ? 1 : 2)) return null
  let many = kind ? Math.min(2, all.length) : all.length
  for (; many < all.length; many += 1) { const [side, tall] = measure(all.slice(0, many + 1)); if (side > tall * LONG) break }
  const things = all.slice(0, many)
  const [side, tall] = measure(things), [few, low] = measure(things.slice(0, FEW))
  return { things, side: [side, few], tall: [tall, low], ...(found ? { scene: found.scene } : {}) }
}
/** The same room for the page of one of its things: who walks up to a lamp on the sideboard stays at the sideboard. */
export const roomsOfLineups = (lineups: Record<string, Lineup> = {}): Scene[] => Object.entries(lineups).flatMap(([id, one]) => (one.picture ? [{
  id, title: {}, picture: one.picture, across: 0, ...(one.worktop ? { worktop: true as const } : {}), spots: [...one.places, ...(one.more ?? [])].map((things, n) => ({ id: `p${n}`, name: {}, x: 50, ...(one.lies ? { wall: true, y: 0 } : things[0]?.hung === 'ceiling' ? { hangs: true } : things[0]?.hung ? { wall: true, y: 45 } : {}), things: one.evening ? things : things.map(({ light: _off, ...thing }) => thing) })),
}] : []))
