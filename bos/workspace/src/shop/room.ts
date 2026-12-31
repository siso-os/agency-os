// origin: siso build. A furnished room whose things can be bought: which things stand where, read from an address and written into one, so a
// room somebody put together is a link. What is not sold any more, or not there, never stands in it. Nothing is drawn here.
import { canBuy, type Goods, type Product, type Variant } from './goods.ts'
import type { Scene, Spot, Stand } from './settings.ts'

export interface Piece { stand: Stand; product: Product; variant: Variant }
export interface Stood { spot: Spot; could: Piece[]; on?: Piece }
export interface Room { scene: Scene; spots: Stood[]; /** The spot one is choosing for. */ at: Stood; /** So many spots have something on them. */ n: number; total: number; /** The ready-made set that stands there. */ set: string | null; /** The ready-made sets as they can be had today. */ sets: NonNullable<Scene['sets']> }
/** What an address asks for: `sofa~<row>.lamp~<row>`, and the spot one is looking at. An empty `stand` is an empty room. */
export interface Wanted { stand?: string | null; at?: string | null }

const ID = /^[\w-]{1,64}$/, NONE = 'none'
export function readStand(said: string): Record<string, string> {
  const out: Record<string, string> = {}
  for (const part of said.split('.').slice(0, 40)) { const [spot = '', row = ''] = part.split('~'); if (ID.test(spot) && ID.test(row)) out[spot] = row }
  return out
}
export const writeStand = (on: Record<string, string>): string => Object.entries(on).map(([spot, row]) => `${spot}~${row}`).join('.') || NONE
export const standing = (room: Pick<Room, 'spots'>): Record<string, string> => Object.fromEntries(room.spots.flatMap(({ spot, on }) => (on ? [[spot.id, on.variant.id]] : [])))

/** The room as it stands, or nothing when there is nothing in it to sell. */
export function roomOf(goods: Goods, scene: Scene, { stand, at }: Wanted = {}): Room | null {
  const find = (one: Stand): Piece[] => { const product = goods.of.get(one.row), variant = product?.variants.find((each) => each.id === one.row); return product && variant && canBuy(variant) && (one.wide === undefined || product.photos.length) ? [{ stand: one, product, variant }] : [] }
  const open = scene.spots.map((spot) => ({ spot, could: spot.things.flatMap(find) })).filter((one) => one.could.length)
  // A set was put together once, and one of its things may be sold out by now: the next one of its kind stands there, so nobody comes into a room half furnished.
  const had = (spot: string, row: string) => { const could = open.find((one) => one.spot.id === spot)?.could; return !could || could.some((one) => one.variant.id === row) ? row : could[0]!.variant.id }
  const sets = (scene.sets ?? []).map((one) => ({ ...one, with: Object.fromEntries(Object.entries(one.with).map(([spot, row]) => [spot, had(spot, row)])) })), first = sets[0]?.with ?? Object.fromEntries(open.map((one) => [one.spot.id, one.could[0]!.variant.id]))
  if (!open.length) return null
  const want = stand ? readStand(stand) : first, put = (with_: Record<string, string>) => open.map((one): Stood => { const on = one.could.find((each) => each.variant.id === with_[one.spot.id]); return { ...one, ...(on ? { on } : {}) } })
  const spots = put(want), on = spots.flatMap((one) => one.on ?? []), now = writeStand(standing({ spots }))
  return { scene, spots, at: spots.find((one) => one.spot.id === at) ?? spots.find((one) => !one.on) ?? spots.at(-1)!, n: on.length, total: on.reduce((sum, one) => sum + one.variant.price!, 0), set: sets.find((one) => writeStand(standing({ spots: put(one.with) })) === now)?.id ?? null, sets }
}
/** The room with something else on one spot, or nothing on it. */
export const withOn = (room: Room, spot: string, row: string | null): Record<string, string> => { const { [spot]: _was, ...rest } = standing(room); return row ? { ...rest, [spot]: row } : rest }
/** The next spot with nothing on it, going round. */
export function nextEmpty(room: Room): Stood | undefined { const i = room.spots.indexOf(room.at); return [...room.spots.slice(i + 1), ...room.spots.slice(0, i)].find((one) => !one.on) }
