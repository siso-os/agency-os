// origin: siso build. A furnished room whose things can be bought: which things stand where, read from an address and written into one, so a
// room somebody put together is a link. What is not sold any more, or not there, never stands in it. Nothing is drawn here.
import { canBuy, type Goods, type Product, type Variant } from './goods.ts'
import type { Corner, Scene, Spot, Stand } from './settings.ts'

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

/** A thing that can stand somewhere: it is in the shop, it can be had, and there is a picture of it. */
const pieceOf = (goods: Goods) => (one: Stand): Piece[] => { const product = goods.of.get(one.row), variant = product?.variants.find((each) => each.id === one.row); return product && variant && canBuy(variant) && (one.wide === undefined || product.photos.length) ? [{ stand: one, product, variant }] : [] }
/** What stands in a tall corner today, each in centimetres from the middle and above the floor. The next of its kind stands in for what is sold out. */
export function cornerOf(goods: Goods, corner: Corner | undefined): { x: number; y: number; piece: Piece; on?: true }[] {
  const first = (things: Stand[]) => things.flatMap(pieceOf(goods)).find((one) => one.stand.wide && one.stand.alone)
  return (corner?.spots ?? []).flatMap(({ x, y = 0, things, top }) => {
    const piece = first(things), over = piece && top && first(top.things); if (!piece) return []
    return [{ x, y, piece }, ...(over ? [{ x: x + (top.x ?? 0), y: y + piece.stand.wide! / (piece.stand.shape ?? 1) - (top.sink ?? 0), piece: over, on: true as const }] : [])]
  })
}

/** The room as it stands, or nothing when there is nothing in it to sell. */
export function roomOf(goods: Goods, scene: Scene, { stand, at }: Wanted = {}): Room | null {
  const find = pieceOf(goods)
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
/** How much of the evening and of the night lies over the day, 0 to 1: the first three things stand in the morning, and a full room in the evening light. */
export function lightOf(n: number, of: number): { evening: number; night: number } {
  const start = Math.min(3, of - 1), gone = n <= start ? 0 : (n - start) / (of - start), part = (at: number) => Math.round(Math.min(1, Math.max(0, at)) * 100) / 100
  return { evening: part(gone * 2), night: part(gone * 2 - 1) }
}
/** The first room this thing can stand in, with it on its place in the fullest of the ready-made sets it belongs to, or else in the fullest of all. `row`: which of its kinds. */
export function roomWith(goods: Goods, scenes: readonly Scene[], product: Pick<Product, 'variants'>, row?: string): { room: Room; spot: Spot } | null {
  const of = new Set(product.variants.map((one) => one.id))
  for (const scene of scenes) {
    const room = roomOf(goods, scene); if (!room) continue
    for (const { spot, could } of room.spots) {
      const mine = could.filter((one) => one.stand.wide !== undefined && of.has(one.variant.id)), one = mine.find((each) => each.variant.id === row) ?? mine[0]
      if (!one) continue
      const full = (all: Room['sets']) => all.reduce<Room['sets'][number] | undefined>((most, each) => (most && Object.keys(most.with).length >= Object.keys(each.with).length ? most : each), undefined), id = one.variant.id
      const set = full(room.sets.filter((each) => each.with[spot.id] === id)) ?? full(room.sets), on = set ? { ...set.with, [spot.id]: id } : withOn(room, spot.id, id)
      return { room: roomOf(goods, scene, { stand: writeStand(on), at: spot.id })!, spot }
    }
  }
  return null
}
/** What goes with a thing in its room, step by step: the thing by itself, with the two that stand nearest to it, and all there is. A step that adds nothing is left out. */
export function stepsOf(room: Pick<Room, 'spots'>, spot: Spot): Piece[][] {
  const on = room.spots.filter((one) => one.on), mine = on.find((one) => one.spot.id === spot.id); if (!mine) return []
  const up = (one: Spot) => one.y ?? (one.hangs ? 100 : 0), far = ({ spot: one }: Stood) => Math.hypot(one.x - spot.x, up(one) - up(spot)), near = on.filter((one) => one !== mine).sort((a, b) => far(a) - far(b))
  return [[mine], [mine, ...near.slice(0, 2)], [mine, ...near]].filter((step, i, all) => !i || step.length > all[i - 1]!.length).map((step) => step.map((one) => one.on!))
}
/** A thing that opens its own page in the room it belongs in, large and alone: the room, its place there, and for each of its photos the same thing cut out. */
export interface Staged { scene: Scene; spot: Spot; of: Map<number, Stand> }
export function stagedIn(scenes: readonly Scene[], product: Pick<Product, 'variants'>): Staged | null {
  const all = scenes.flatMap((scene) => scene.spots.map((spot) => ({ scene, spot, of: new Map(spot.things.flatMap((one): [number, Stand][] => { const mine = one.alone && one.shape ? product.variants.find((each) => (each.as ?? each.id) === one.row) : undefined; return mine ? [[Math.max(0, mine.photoAt), one]] : [] })) }))), first = all.find((one) => one.of.size)
  // A room has one colour of a thing, the head of its category the others: they stand in the same room too, each in its own picture.
  // By day none of them is lit, whichever room its picture comes from.
  const day = first && ![...first.of.values()].some((one) => one.light), kept = ({ light: _off, ...one }: Stand): Stand => one
  return first ? { ...first, of: new Map([...all.flatMap((one) => [...one.of]), ...first.of].map(([at, one]) => [at, day ? kept(one) : one])) } : null
}
