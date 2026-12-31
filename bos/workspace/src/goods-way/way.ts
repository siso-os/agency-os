// origin: a partner's path of a product to the web, told again for any shop. From the supplier's line to a finished page: a new product is at the first step it
// has not passed, and has waited there since the day it came to it. Red is what waited longer than the house says. Pure, but for the one that writes the day down.
import type { Box } from '../base/box.ts'
import type { Copy, House, Row } from '../base/model.ts'
import { dayIn, zoneOf } from '../calendar/times.ts'
import { daysFrom } from '../stock/shelf.ts'
import { sells } from '../till/goods.ts'
import type { Thing } from '../goods/list.ts'
import { haltsOf } from '../goods/ready.ts'

export const STEPS = ['price', 'picture', 'details', 'words', 'shop'] as const
export type Step = (typeof STEPS)[number]
/** So many days at a step before it is red, where the house said nothing; and the most it may say. */
export const USUAL_DAYS = 3, MOST_DAYS = 90
/** A sentence is enough, where the house asks for no more. */
export const USUAL_WORDS = 5
/** One that stands in the shop already is new for so long: until then what it still lacks is asked for here. */
export const NEW_FOR = 60
export interface OnWay { thing: Thing; step: Step; /** What it lacks at this step. */ lacks: string[]; since: number; days: number; late: boolean; /** Words for it were written and wait for a yes. */ asks?: true }

const LINK = /\b(?:https?:\/\/|www\.)\S+/giu
/** What is written there, without what is only an address: a link is no page. */
export const wordsIn = (text: string): string => text.replace(LINK, ' ').replace(/\s+/g, ' ').trim()
/** Enough to read: as many words as the house asks for. */
export const isPage = (text: string, least = USUAL_WORDS): boolean => wordsIn(text).split(' ').filter((one) => /[\p{L}\p{N}]/u.test(one)).length >= least
export const daysAt = (house: Pick<House, 'way'> | undefined, step: Step): number => house?.way?.days?.[step] ?? USUAL_DAYS

/** What it lacks at each step, the first one first. A step the table has no column for is no step. */
export function stepOf(one: Pick<Thing, 'table' | 'row' | 'online'>, house: Pick<House, 'currency' | 'way'>): { step: Step; lacks: string[] } | undefined {
  const sell = one.table.sell!, halts = haltsOf(one.table, one.row, house), has = (id: string | undefined) => { const value = id ? one.row.values[id] : undefined; return !(value === undefined || value === null || value === '' || (Array.isArray(value) && !value.length)) }
  const price = halts.filter((each) => each === 'price' || each === 'under'); if (price.length) return { step: 'price', lacks: price }
  if (sell.picture && (halts.includes('picture') || !has(sell.picture))) return { step: 'picture', lacks: ['picture'] }
  const details = [...new Set([...halts.filter((each) => each !== 'words' && each !== 'picture'), ...(sell.group && !has(sell.group) ? ['group'] : [])])]; if (details.length) return { step: 'details', lacks: details }
  if (sell.words && !isPage(String(one.row.values[sell.words] ?? ''), house.way?.words)) return { step: 'words', lacks: ['words'] }
  return sell.online && !one.online ? { step: 'shop', lacks: [] } : undefined
}
/** On its way: not finished, and either never in the shop or new there. What somebody took out of the shop again is not on its way back. */
const isNew = (row: Row, online: boolean, now: number) => (online ? now - row.made < NEW_FOR * 86_400_000 : !row.stood)
/** Since when it is there. Written down by the server the minute it came there; until then it is the last change of it, which is what brought it there. */
export const sinceOf = (row: Pick<Row, 'way' | 'at'>, step: Step, now: number): number => (row.way?.is === step ? row.way.at : row.way && row.way.at >= row.at ? now : row.at)

export function wayOf(all: readonly Thing[], house: House, copies: readonly Copy[], now: number): OnWay[] {
  const waits = new Set(copies.filter((one) => one.state === 'asks').map((one) => one.good)), zone = zoneOf({ one: () => house } as unknown as Box), today = dayIn(now, zone)
  return all.flatMap((thing): OnWay[] => {
    if (!isNew(thing.row, thing.online, now)) return []
    const at = stepOf(thing, house); if (!at) return []
    const since = sinceOf(thing.row, at.step, now), days = Math.max(0, daysFrom(dayIn(since, zone), today))
    return [{ thing, ...at, since, days, late: days > daysAt(house, at.step), ...(at.step === 'words' && waits.has(thing.id) ? { asks: true as const } : {}) }]
  }).sort((a, z) => Number(z.late) - Number(a.late) || z.days - a.days || STEPS.indexOf(z.step) - STEPS.indexOf(a.step) || a.thing.name.localeCompare(z.thing.name))
}
export const countWay = (all: readonly OnWay[]): Record<Step, { n: number; late: number }> => Object.fromEntries(STEPS.map((step) => { const some = all.filter((one) => one.step === step); return [step, { n: some.length, late: some.filter((one) => one.late).length }] })) as Record<Step, { n: number; late: number }>
/** Finished in the last so many days: new, in the shop, and nothing missing. */
export const doneIn = (all: readonly Thing[], house: House, now: number, days = 30): number => all.filter((one) => one.online && now - one.row.made < days * 86_400_000 && !stepOf(one, house)).length

type Move = { id: string; way?: Row['way'] }
/** Of one product: what is to be written down about its step, or nothing when that stands there already. */
export function moveIn(box: Pick<Box, 'all' | 'one'>, now: number): (row: Row) => Move | undefined {
  const house = box.one('house', 'house'), tables = new Map(box.all('table').filter(sells).map((one) => [one.id, one]))
  return (row) => {
    const table = tables.get(row.table); if (!house || !table || row.bin) return
    const online = table.sell!.online ? !!row.values[table.sell!.online] : true, at = isNew(row, online, now) ? stepOf({ table, row, online }, house) : undefined
    if (!at) return row.way ? { id: row.id, way: undefined } : undefined
    return row.way?.is === at.step ? undefined : { id: row.id, way: { is: at.step, at: sinceOf(row, at.step, now) } }
  }
}
/** Writes down when a product came to its step, for the days it waits there. Nothing is written while it stays, nor for what is finished. Gives how many.
 *  `only`: these products, where all were looked at beforehand. Each is looked at again: it may have changed since. */
export function markWay(box: Pick<Box, 'all' | 'one' | 'patch' | 'together'>, now = Date.now(), only?: readonly string[]): number {
  const moves = moveIn(box, now), moved = (only ? only.flatMap((id) => box.one('row', id) ?? []) : box.all('row')).flatMap((row) => moves(row) ?? [])
  if (moved.length) box.together(() => { for (const { id, way } of moved) box.patch('row', id, { way }) })
  return moved.length
}
/** What the house says: days at a step before it is red, and how many words make a page. */
export function setWay(box: Pick<Box, 'one' | 'patch'>, said: { days?: Partial<Record<Step, number>>; words?: number }): void {
  const days = Object.fromEntries(Object.entries(said.days ?? {}).filter(([, n]) => Number.isInteger(n) && n! >= 1 && n! <= MOST_DAYS && n !== USUAL_DAYS)), words = said.words && Number.isInteger(said.words) && said.words > 0 && said.words <= 2000 ? said.words : undefined
  box.patch('house', 'house', { way: Object.keys(days).length || words ? { ...(Object.keys(days).length ? { days } : {}), ...(words ? { words } : {}) } : undefined })
}
