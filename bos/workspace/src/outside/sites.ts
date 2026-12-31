// origin: siso build. What the business has open: made from what the house knows already, so it is good the moment it is switched on.
import { isOwnDrawing } from '../base/cover.ts'
import type { Box } from '../base/box.ts'
import type { Offer, Site, Table, Thread, Visit } from '../base/model.ts'
import { newId } from '../base/model.ts'
import { dayAfter, dayIn, fromWall, wallOf, zoneOf } from '../calendar/times.ts'
import { newKey, siteOf } from '../doors/keys.ts'

type Here = Pick<Box, 'one' | 'all'>
/** A choice that ends in something done: how far a row is. */
const stepsIn = (table: Table) => table.fields.find((one) => one.type === 'choice' && one.options?.some((option) => option.tone === 'ok') && one.options.length > 2)
/** Tables whose rows point at customers, those with steps first. */
export const followable = (box: Here): Table[] => { const people = new Set(box.all('table').filter((one) => one.fields.some((field) => field.type === 'phone' || field.type === 'email') || box.all('thread').some((thread) => box.one('row', thread.row)?.table === one.id)).map((one) => one.id)); return box.all('table').filter((one) => people.has(one.id) || one.fields.some((field) => field.type === 'link' && people.has(field.to ?? ''))).sort((a, z) => Number(!!stepsIn(z)) - Number(!!stepsIn(a)) || Number(people.has(a.id)) - Number(people.has(z.id)) || a.order - z.order) }
/** One that is not there yet, as it would be. The key is made once, when it is kept. */
export function draftOf(box: Box, kind: Site['kind'], part: Partial<Site> = {}): Site {
  const house = box.one('house', 'house')!, base: Site = { id: kind === 'form' ? newId() : kind, kind, key: newKey(), on: false, by: box.me, at: Date.now() }
  if (kind === 'front') return { ...base, plan: 'poster', ...(house.line ? { line: house.line } : {}), ...(isOwnDrawing(house.ground) ? {} : { cover: house.ground }), faces: box.all('person').filter((one) => !one.agent && !one.left && one.photo && one.access !== 'guest').slice(0, 6).map((one) => one.id), ...part }
  if (kind === 'mine') { const table = followable(box)[0], steps = table && stepsIn(table); return { ...base, bills: true, ...(table ? { table: table.id, fields: table.fields.filter((one) => one.due).map((one) => one.id) } : {}), ...(steps ? { steps: steps.id } : {}), ...part } }
  return { ...base, ...part }
}
export const siteFor = (box: Box, kind: Site['kind'], held: Map<string, Site>): Site => siteOf(box, kind) ?? held.get(kind) ?? held.set(kind, draftOf(box, kind)).get(kind)!
/** Every form view of every table, open or not. */
export const formsOf = (box: Here) => box.all('table').flatMap((table) => table.views.filter((one) => one.kind === 'form' && !one.own).map((view) => ({ table, view, site: box.all('site').find((one) => one.kind === 'form' && one.table === table.id && one.view === view.id) })))
export const change = (box: Box, site: Site, part: Partial<Site>) => { box.put('site', { ...(box.one('site', site.id) ?? site), ...part, by: box.me, at: Date.now() }) }
/** A new address: whoever has the old one finds nothing any more. */
export const anew = (box: Box, site: Site) => change(box, site, { key: newKey() })
export const newOffer = (box: Box, part: Partial<Offer> = {}): Offer => ({ id: newId(), name: '', order: Math.max(0, ...box.all('offer').map((one) => one.order)) + 1, on: false, by: box.me, at: Date.now(), minutes: 60, who: [], books: [], seats: 1, gap: 0, soon: 2, ahead: 60, until: 24, ...part })
export const setOffer = (box: Box, offer: Offer, part: Partial<Offer>) => { box.put('offer', { ...(box.one('offer', offer.id) ?? offer), ...part, by: box.me, at: Date.now() }) }
export const openPage = (box: Box, thread: Thread, on: boolean) => box.patch('thread', thread.id, { page: { key: thread.page?.key ?? newKey(), on, by: box.me, at: Date.now() } })

export interface Came { id: string; at: number; what: 'visit' | 'row' | 'thread'; of: string }
export const cameOf = (site: Site | undefined): Came[] => Object.entries(site?.came ?? {}).map(([id, at]) => { const [what, of] = id.split('/') as [Came['what'], string]; return { id, at, what, of } }).sort((a, z) => z.at - a.at)
/** Seven days up to today, how many came in on each. */
export function week(box: Here, sites: Site[], now = Date.now()): number[] { const zone = zoneOf(box), today = dayIn(now, zone), all = sites.flatMap(cameOf); return Array.from({ length: 7 }, (_, n) => { const day = dayAfter(today, n - 6), from = fromWall(wallOf(day), zone), until = fromWall(wallOf(dayAfter(day)), zone); return all.filter((one) => one.at >= from && one.at < until).length }) }
