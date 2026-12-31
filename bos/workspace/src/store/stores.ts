// origin: a partner's screen, taken over as code and set on the box.
// The stores goods lie in: those the house set, else the places its goods have been seen at. What lies at a place nobody named counts to the main one.
import type { Box } from '../base/box.ts'
import type { Store, StoreSlip, Trip } from '../base/model.ts'

type Look = Pick<Box, 'one' | 'all'>
const seen = new WeakMap<Trip[], Store[]>()
/** Every store, the main one first. There is always one. */
export function storesOf(box: Look): Store[] {
  const house = box.one('house', 'house'), set = house?.stores
  if (set?.length) { const main = set.find((one) => one.main && !one.off) ?? set.find((one) => !one.off) ?? set[0]!; return [{ ...main, main: true }, ...set.filter((one) => one !== main).map(({ main: _main, ...one }) => one)] }
  const trips = box.all('trip'), had = seen.get(trips); if (had?.length) return had
  const ways = new Set(box.all('slip').map((one) => one.way)), came = new Map<string, number>()
  for (const one of trips) for (const [place, n] of [[one.place ?? '', one.do === 'in' && !one.undoes ? 1 : 0], [one.do === 'move' ? one.to ?? '' : one.place ?? '', 0]] as const) if (!ways.has(place)) came.set(place, (came.get(place) ?? 0) + n)
  // Where most of it comes in is the main one.
  const line = [...came].sort((a, z) => z[1] - a[1] || a[0].localeCompare(z[0])), out = (line.length ? line : [['', 0] as [string, number]]).map(([id], n): Store => ({ id, name: id || house?.name || '…', ...(n ? {} : { main: true as const }) }))
  seen.set(trips, out); return out
}
export const openStores = (all: Store[]) => all.filter((one) => !one.off)
export const mainOf = (all: Store[]): Store => all.find((one) => one.main) ?? all[0]!
/** The places where goods lie that are carried from one store to another right now, by their slip. */
export const waysOf = (box: Look): Map<string, StoreSlip> => new Map(box.all('slip').flatMap((one) => (one.way && one.state === 'sent' ? [[one.way, one] as const] : [])))
export const storeAt = (all: Store[], place: string | undefined): Store => all.find((one) => one.id === (place ?? '')) ?? mainOf(all)

/** Set by hand from now on: what was only seen until then is written down with it, so nothing goes missing from the list. */
export function putStore(box: Box, all: Store[], next: Store): boolean {
  const name = next.name.trim(); if (!name || all.some((one) => one.id !== next.id && one.name.trim().toLowerCase() === name.toLowerCase())) return false
  const said: Store = { id: next.id, name, ...(next.line?.trim() ? { line: next.line.trim() } : {}), ...(next.main ? { main: true } : {}), ...(next.off && !next.main ? { off: true } : {}) }
  const rest = all.map((one) => { const { main: _main, ...left } = one; return one.id === said.id ? said : said.main ? left : one })
  box.patch('house', 'house', { stores: all.some((one) => one.id === said.id) ? rest : [...rest, said] }); return true
}
