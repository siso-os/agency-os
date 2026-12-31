// What a product with variants says under each heading, as one row of the list: what they share, from which price to which, and how many of them need
// a look. No page in here.
import { mayStand, type Need, type State, type Thing } from './list.ts'

/** What every one of them says. `null`: they say different things. Nothing: none of them says anything. */
export function shared(said: (string | undefined)[]): string | null | undefined {
  const own = new Set(said.map((one) => one?.trim() ?? ''))
  return own.size > 1 ? null : [...own][0] || undefined
}
/** From the lowest to the highest, of those that have one. */
export function span(cents: (number | undefined)[]): { low: number; high: number } | undefined {
  const known = cents.filter((one) => one !== undefined)
  return known.length ? { low: Math.min(...known), high: Math.max(...known) } : undefined
}
/** The one thing to know about how many are left. `state`: all of them stand alike. Else how many of them are out, or low, or were never counted. */
export type Stands = { all: State } | { some: Exclude<State, 'fine'>; n: number }
export function standsOf(all: Pick<Thing, 'state'>[]): Stands {
  if (all.every((one) => one.state === all[0]!.state)) return { all: all[0]!.state }
  const some = (['out', 'low', 'blank'] as const).find((state) => all.some((one) => one.state === state))!
  return { some, n: all.filter((one) => one.state === some).length }
}
/** What is missing in any of them, and the first one that lacks it. */
export function needsOf(all: Pick<Thing, 'id' | 'missing'>[]): { need: Need; id: string }[] {
  return [...new Set(all.flatMap((one) => one.missing))].map((need) => ({ need, id: all.find((one) => one.missing.includes(need))!.id }))
}
export const onlineOf = (all: Pick<Thing, 'online' | 'halts'>[]): number => all.filter((one) => one.online && mayStand(one)).length
export const paceOf = (all: Pick<Thing, 'item'>[]): number => all.reduce((sum, one) => sum + (one.item?.pace ?? 0), 0)
export const tickedOf = (all: Pick<Thing, 'id'>[], ticked: ReadonlySet<string>): number => all.filter((one) => ticked.has(one.id)).length
/** More of every one of them is on its way: the word that says so. */
export const comingOf = (all: Pick<Thing, 'word'>[]) => (all.every((one) => one.word?.is === 'coming') ? all[0]!.word : undefined)
/** What they cost in another place. `own`: somebody set it for at least one of them. */
export function channelOf(all: Pick<Thing, 'prices'>[], channel: string): { cents: (number | undefined)[]; own: boolean } {
  const there = all.map((one) => one.prices.find((each) => each.id === channel))
  return { cents: there.map((one) => one?.cents), own: there.some((one) => one?.own) }
}
export const hasField = (one: Pick<Thing, 'table'>, id: string): boolean => one.table.fields.some((each) => each.id === id)
