// origin: a partner's rules, checked against their own work, taken over and set on the box. The money carriers took at the door and still hold: since when, who was
// asked after it and when, and the last day to complain. It is the money on its way (`debts/way.ts`), looked at by the parcel. Pure.
import type { Carrier, House, Parcel, Transit } from '../base/model.ts'
import type { World } from '../base/line.ts'
import { daysFrom, onTheWay, type Way } from '../debts/way.ts'
import { dayAt, dayKey } from '../fields/values.ts'
import { carrierOf, stepOf } from './parcel.ts'

/** After the last day, on it, or before it. */
export type Level = 'past' | 'last' | 'fine'
export const levelOf = (days: number, most: number): Level => (days > most ? 'past' : days === most ? 'last' : 'fine')
/** A day somebody chose to ask again puts it aside until then, also when it is past its last day. Without one it is due from its last day on. */
export const isDue = (level: Level, again: string | undefined, today: string): boolean => (again ? again <= today : level !== 'fine')
export const DAYS = 7, MOST = 60
/** What was typed as days, or the usual when it is none. */
export const daysIn = (value: unknown): number => { const n = Number(value); return Number.isInteger(n) && n >= 1 && n <= MOST ? n : DAYS }
export const claimBy = (since: string, days: number): string => dayKey(dayAt(since) + days * 86_400_000 + 43_200_000)

export interface Held { parcel: Parcel; way: Way; transit: Transit; left: number; carrier: Carrier; /** The day it was handed to the customer. */ since: string; days: number; /** The last day to complain. */ by: string; level: Level; due: boolean }
/** Past its last day first, then the longest waiting. */
export function heldBy(world: Pick<World, 'all' | 'one'>, today: string): Held[] {
  const house = world.one('house', 'house') as House | undefined, ways = new Map(onTheWay(world, today).filter((one) => one.transit.how === 'carrier' && one.transit.order).map((one) => [one.transit.order!, one]))
  return world.all('parcel').flatMap((parcel): Held[] => {
    const way = ways.get(parcel.order), since = parcel.state === 'over' ? stepOf(parcel, 'over')?.on : undefined
    if (!way || !since || !parcel.cod) return []
    const carrier = carrierOf(house, parcel.carrier), days = Math.max(0, daysFrom(since, today)), level = levelOf(days, carrier.days)
    return [{ parcel, way, transit: way.transit, left: way.left, carrier, since, days, by: claimBy(since, carrier.days), level, due: isDue(level, way.transit.chased?.at(-1)?.again, today) }]
  }).sort((a, z) => Number(z.level === 'past') - Number(a.level === 'past') || z.days - a.days || a.parcel.number.localeCompare(z.parcel.number))
}
export interface Holder { carrier: Carrier; many: number; left: number; oldest: string; past: number; due: number }
/** One line for each carrier, whoever holds most first. Only of one currency: two are never added up. */
export function holders(held: readonly Held[], currency: string): Holder[] {
  const all = new Map<string, Holder>()
  for (const one of held) { if (one.parcel.currency !== currency) continue; const had = all.get(one.carrier.id) ?? { carrier: one.carrier, many: 0, left: 0, oldest: one.since, past: 0, due: 0 }; all.set(one.carrier.id, { ...had, many: had.many + 1, left: had.left + one.left, oldest: one.since < had.oldest ? one.since : had.oldest, past: had.past + Number(one.level === 'past'), due: had.due + Number(one.due) }) }
  return [...all.values()].sort((a, z) => z.left - a.left)
}
