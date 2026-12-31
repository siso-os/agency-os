// origin: siso build. What the page "Shop" changes, worked out without a screen: words in one language, the order of a page, a room and
// what stands in it. Every change is a new `Shopfront`; nothing here writes.
import type { Box } from '../base/box.ts'
import { newId, type Lang, type Site } from '../base/model.ts'
import type { Goods, Product, Variant } from '../shop/goods.ts'
import { HOME, MOST_AREAS, type Area, type HomePart, type Said, type Scene, type Shopfront, type Spot, type Stand, type Way } from '../shop/settings.ts'

/** The same words with this language said anew. Nothing left in any language: nothing is kept, and the shop says its own. */
export function wordsWith(was: Said | undefined, lang: Lang, text: string | undefined): Said | undefined {
  const { [lang]: _was, ...rest } = was ?? {}, next: Said = text?.trim() ? { ...rest, [lang]: text.trim() } : rest
  return Object.keys(next).length ? next : undefined
}
export const saidIn = (words: Said | undefined, lang: Lang) => words?.[lang] ?? ''
/** What stands there in the other language, to show in a field that is still empty. */
export const saidElse = (words: Said | undefined, lang: Lang) => words?.[lang === 'en' ? 'vi' : 'en'] ?? ''

/** Every part of the first page once, in the order it has. */
export function homeOf(set: Shopfront): { id: HomePart; off?: boolean }[] {
  const seen = new Set<HomePart>(), had = (set.home ?? []).filter((one) => HOME.includes(one.id) && !seen.has(one.id) && !!seen.add(one.id))
  return [...had, ...HOME.filter((id) => !seen.has(id)).map((id) => ({ id }))]
}
/** One place up or down. At either end nothing changes. */
export function moved<T extends { id: string }>(all: readonly T[], id: string, by: 1 | -1): T[] {
  const at = all.findIndex((one) => one.id === id), to = at + by, next = [...all]
  if (at < 0 || to < 0 || to >= all.length) return next
  ;[next[at], next[to]] = [next[to]!, next[at]!]
  return next
}
export const patched = <T extends { id: string }>(all: readonly T[] | undefined, id: string, part: Partial<T>): T[] => (all ?? []).map((one) => { if (one.id !== id) return one; const next = { ...one, ...part }; for (const key of Object.keys(part) as (keyof T)[]) if (next[key] === undefined) delete next[key]; return next })
export const without = <T extends { id: string }>(all: readonly T[] | undefined, id: string): T[] => (all ?? []).filter((one) => one.id !== id)

/** The places most rooms have. They stand empty until something is chosen for them, and an empty one is not shown. */
export const newScene = (title: Said): Scene => ({
  id: newId(), title, across: 430,
  spots: [
    { id: 'rug', name: { en: 'Rug', vi: 'Thảm' }, x: 46, y: 1, wall: true, things: [] },
    { id: 'wall', name: { en: 'On the wall', vi: 'Trên tường' }, x: 45, y: 53, wall: true, things: [] },
    { id: 'hanging', name: { en: 'Hanging light', vi: 'Đèn treo' }, x: 71, hangs: true, glows: true, things: [] },
    { id: 'lamp', name: { en: 'Floor lamp', vi: 'Đèn cây' }, x: 12, y: 22, glows: true, things: [] },
    { id: 'big', name: { en: 'Big piece', vi: 'Món lớn' }, x: 45, y: 17, things: [] },
    { id: 'side', name: { en: 'Beside it', vi: 'Bên cạnh' }, x: 84, y: 8, things: [] },
  ],
})
export const newSpot = (name: Said): Spot => ({ id: newId(), name, x: 50, y: 10, things: [] })
export const spotWith = (scene: Scene, id: string, part: Partial<Spot>): Scene => ({ ...scene, spots: patched(scene.spots, id, part) })
/** A place goes, and out of every ready-made set as well. */
export const spotGone = (scene: Scene, id: string): Scene => setsOf({ ...scene, spots: without(scene.spots, id) }, (with_) => { const { [id]: _was, ...rest } = with_; return rest })
export const thingIn = (scene: Scene, spot: string, thing: Stand): Scene => ({ ...scene, spots: scene.spots.map((one) => (one.id === spot ? { ...one, things: [...one.things.filter((each) => each.row !== thing.row), thing] } : one)) })
export const thingWith = (scene: Scene, spot: string, row: string, part: Partial<Stand>): Scene => ({ ...scene, spots: scene.spots.map((one) => (one.id === spot ? { ...one, things: one.things.map((each) => (each.row === row ? { ...each, ...part } : each)) } : one)) })
/** A thing goes from its place. A set it stood in keeps the rest. */
export const thingGone = (scene: Scene, spot: string, row: string): Scene => setsOf({ ...scene, spots: scene.spots.map((one) => (one.id === spot ? { ...one, things: one.things.filter((each) => each.row !== row) } : one)) }, (with_) => { if (with_[spot] !== row) return with_; const { [spot]: _was, ...rest } = with_; return rest })
/** It stands there when somebody comes in. */
export const thingFirst = (scene: Scene, spot: string, row: string): Scene => { const next = { ...scene, spots: scene.spots.map((one) => (one.id === spot ? { ...one, things: [...one.things.filter((each) => each.row === row), ...one.things.filter((each) => each.row !== row)] } : one)) }, [first, ...rest] = next.sets ?? []; return first ? { ...next, sets: [{ ...first, with: { ...first.with, [spot]: row } }, ...rest] } : next }
/** What stands on a place when somebody comes in. */
export const firstOn = (scene: Scene, spot: Spot): string | undefined => (scene.sets?.length ? scene.sets[0]!.with[spot.id] : spot.things[0]?.row)
function setsOf(scene: Scene, make: (with_: Record<string, string>) => Record<string, string>): Scene { return scene.sets ? { ...scene, sets: scene.sets.map((one) => ({ ...one, with: make(one.with) })) } : scene }

export const newWay = (pickup?: boolean): Way => ({ id: newId(), name: {}, ...(pickup ? { pickup } : {}) })
export const newArea = (): Area => ({ id: newId(), name: {} })
export const roomForArea = (set: Shopfront) => (set.areas?.length ?? 0) < MOST_AREAS
/** Everything that can be bought, one line each: a thing with a choice has a line for every choice. */
export const linesOf = (goods: Goods): { id: string; label: string; product: Product; variant: Variant }[] => goods.products.flatMap((product) => product.variants.map((variant) => ({ id: variant.id, label: product.variants.length > 1 && variant.label ? `${product.name}, ${variant.label}` : product.name, product, variant })))

/** The shop with something changed. Two people may change it at once: it is always the newest one that is added to. */
export function setShop(box: Box, site: Site, part: Partial<Shopfront>): void {
  const now = box.one('site', site.id) ?? site, shop: Shopfront = { ...now.shop, ...part }
  for (const key of Object.keys(shop) as (keyof Shopfront)[]) if (shop[key] === undefined) delete shop[key]
  box.put('site', { ...now, shop, by: box.me, at: Date.now() })
}

/** Which part of a photo its thing fills (left, top, width, height, in hundredths): all that is not nearly white. `null` when it is all white. */
export function fills(dots: ArrayLike<number>, wide: number, tall: number): [number, number, number, number] | null {
  let left = wide, top = tall, right = -1, foot = -1
  for (let y = 0; y < tall; y++) for (let x = 0; x < wide; x++) {
    const at = (y * wide + x) * 4
    if (dots[at + 3]! < 20 || (dots[at]! > 244 && dots[at + 1]! > 244 && dots[at + 2]! > 244)) continue
    if (x < left) left = x; if (x > right) right = x; if (y < top) top = y; if (y > foot) foot = y
  }
  if (right < 0) return null
  const part = (n: number, of: number) => Math.round((1000 * n) / of) / 10
  return [part(left, wide), part(top, tall), part(right - left + 1, wide), part(foot - top + 1, tall)]
}
