// origin: siso build. Which places stand in the side bar and in what order: what everybody opens first, then one place for each part of the business
// with the others of that part under it.
import { getLocale } from '@siso-blocks/ui'
import type { NotchPlace } from '@siso-blocks/bos'
import { GATHERED_SIDE_GROUPS } from '../base/gather.ts'
import type { SideGroup } from '../base/kind.ts'

const FIRST = ['home', 'yes', 'day', 'inbox', 'talk']
const withGathered = (ids: string[], group: SideGroup): string[] => {
  const out = [...ids], left = [...GATHERED_SIDE_GROUPS[group]]
  for (let n = left.length; n-- && left.length;) for (let i = 0; i < left.length;) {
    const { id, after } = left[i]!, there = after ? out.indexOf(after) : -1, at = after === '^' ? 0 : there < 0 ? -1 : there + 1
    if (out.includes(id) || at >= 0) { if (!out.includes(id)) out.splice(at, 0, id); left.splice(i, 1) } else i++
  }
  return [...out, ...left.map((one) => one.id).filter((id) => !out.includes(id))]
}
/** The first that somebody has leads its part. */
export const PARTS = [
  withGathered(['shop', 'calls'], 'sell'),
  withGathered(['words'], 'shelf'),
  withGathered(['cash'], 'purse'),
  withGathered(['posts', 'adverts'], 'push'),
  withGathered(['people'], 'team'),
  ...GATHERED_SIDE_GROUPS.alone.map(({ id }) => [id]),
  withGathered(['tables'], 'keep'),
  withGathered(['agents', 'paper', 'story'], 'self'),
]
/** So few are read at a glance: nothing goes under anything. */
const FEW = 10
export interface SideRow { one: NotchPlace; under: NotchPlace[] }
/** The side bar's places in a row, each with the part it lies in. */
export function sideOrder(places: NotchPlace[], own: ReadonlySet<string>): NotchPlace[] {
  const there = places.filter((one) => !one.aside), of = (id: string) => there.filter((one) => one.id === id), as = (part: Part) => (one: NotchPlace): NotchPlace => ({ ...one, part: partName(part) })
  const builtIn = new Set([...FIRST, ...PARTS.flat()])
  const mine = there.filter((one) => (own.has(one.id) && !builtIn.has(one.id)) || one.id.startsWith('screens/'))
  const known = new Set([...builtIn, ...mine.map((one) => one.id)])
  return [...FIRST.flatMap(of).map(as('day')), ...mine.map(as('own')), ...PARTS.flatMap((ids, n) => ids.flatMap(of).map(as(SIDE_PARTS[n] ?? 'day'))), ...there.filter((one) => !known.has(one.id)).map(as('own')), ...places.filter((one) => one.aside)]
}
/** What everybody opens first and what is their own is never folded under another place. */
const alone = (part: string | undefined) => { const key = partKey(part); return !key || key === 'day' || key === 'own' }
/** Places that belong together, where the first of them stands. `few`: nothing goes under anything. */
export function gather<T>(all: readonly T[], part: (one: T) => string | undefined, few: boolean): T[][] {
  const out: T[][] = [], led = new Map<string, T[]>()
  for (const one of all) { const name = part(one), there = few || alone(name) ? undefined : led.get(name!); if (there) { there.push(one); continue } const fresh = [one]; out.push(fresh); if (!few && !alone(name)) led.set(name!, fresh) }
  return out
}
export const isFew = (places: readonly unknown[]) => places.length <= FEW
/** What a side bar draws of places that are in their order: the first of each part leads it, and the others of it lie under that one. */
export function sideGroups(places: NotchPlace[]): SideRow[] {
  const there = places.filter((one) => !one.aside && !one.hidden)
  return gather(there, (one) => one.part, isFew(there)).map(([one, ...under]) => ({ one: one!, under }))
}
export const sideRows = (places: NotchPlace[], own: ReadonlySet<string>): SideRow[] => sideGroups(sideOrder(places, own))
/** The three at a phone's thumb, beside the helper and the menu. */
const THUMB = ['home', 'yes', 'orders', 'till', 'day', 'inbox', 'talk']
export const thumbRows = (places: NotchPlace[]) => [...THUMB.flatMap((id) => places.filter((one) => one.id === id)), ...places.filter((one) => !one.aside && !THUMB.includes(one.id))].slice(0, 3)

/** With the places along the top: the ones a business that sells opens all day come first, and every other stands behind More under its part. */
const SELLS = ['home', 'inbox', 'orders', 'goods', 'customers', 'money', 'marketing', 'people', 'shop']
const KEEP = PARTS[5 + GATHERED_SIDE_GROUPS.alone.length]!
/** The parts of a business by a name that is the same in both languages: this is what a person's own menu keeps. */
export type Part = 'day' | 'sell' | 'shelf' | 'purse' | 'push' | 'team' | 'keep' | 'self' | 'own'
const SIDE_PARTS: (Part | undefined)[] = ['sell', 'shelf', 'purse', 'push', 'team', ...GATHERED_SIDE_GROUPS.alone.map(() => undefined), 'keep', 'self']
const NAMES: [key: Part, en: string, vi: string, ids: string[]][] = [
  ['day', 'Every day', 'Mỗi ngày', [...FIRST, ...GATHERED_SIDE_GROUPS.alone.map(({ id }) => id), 'paper']], ['sell', 'Selling', 'Bán hàng', PARTS[0]!], ['shelf', 'Goods', 'Hàng hoá', PARTS[1]!], ['purse', 'Money', 'Tiền', PARTS[2]!], ['push', 'Marketing', 'Quảng bá', PARTS[3]!],
  ['team', 'Team', 'Đội ngũ', PARTS[4]!], ['keep', 'Papers', 'Giấy tờ', KEEP], ['self', 'Agents', 'Trợ lý', ['agents', 'rules', 'story']], ['own', 'Yours', 'Của bạn', []],
]
/** Empty for a part we no longer have. */
export const partName = (key: Part): string => NAMES.find(([one]) => one === key)?.[getLocale() === 'vi' ? 2 : 1] ?? ''
export const partKey = (name: string | undefined): Part | undefined => NAMES.find(([, en, vi]) => name === en || name === vi)?.[0]
/** `asked`: what this business wants first, in its own order (`House.front`). */
export function topRows(places: NotchPlace[], sells: boolean, asked: readonly string[] = []): NotchPlace[] {
  const partOf = (id: string) => NAMES.findIndex(([, , , ids]) => ids.includes(id)), aside = places.filter((one) => one.aside), there = places.filter((one) => !one.aside)
  const lead = asked.length ? asked : sells ? SELLS : null
  const front = lead ? lead.flatMap((id) => there.filter((one) => one.id === id)) : there.slice(0, 10), own = lead ? there.filter((one) => partOf(one.id) < 0) : []
  const first = lead ? [...new Set([...front.slice(0, 1), ...own.slice(0, 1), ...front.slice(1)])] : front, rest = there.filter((one) => !first.includes(one)), at = (one: NotchPlace) => { const n = partOf(one.id); return n < 0 ? -1 : n * 100 + NAMES[n]![3].indexOf(one.id) }
  const named = (one: NotchPlace): NotchPlace => ({ ...one, part: partName(NAMES[partOf(one.id)]?.[0] ?? 'own') })
  return [...first, ...rest.sort((a, z) => at(a) - at(z))].map(named).concat(aside)
}
/** The four at a phone's thumb. */
export const thumbTop = (sells: boolean, asked: readonly string[] = []) => (asked.length ? asked : sells ? ['home', 'orders', 'inbox', 'goods'] : ['home', 'day', 'talk', 'inbox'])
