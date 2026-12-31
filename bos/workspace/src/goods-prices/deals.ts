// origin: a partner's rules, taken over as code and set on our own tables.
// A price for some days. It stands on the product it is for, beside the column it is for, so whoever sees that price sees it, and whoever may change
// that price may set it. The first moment counts, the last does not, and two never stand in each other's way. What was agreed is never written over: it
// is called off, with who and why. The price before holds again by itself. No page in here, and nothing but types from elsewhere: the server reads it too.
import type { Deal, Row } from '../base/model.ts'

type Has = Pick<Row, 'deals'>
/** When it is over: as agreed, or when it was called off. One called off before it began never was. */
export const endOf = (one: Deal) => (one.off ? Math.min(one.until, one.off.at) : one.until)
export const runs = (one: Deal, at: number) => one.from <= at && at < endOf(one)
export const waits = (one: Deal, at: number) => one.from > at && endOf(one) > one.from
export const isOver = (one: Deal, at: number) => !runs(one, at) && !waits(one, at)
/** What holds now for one column. Two that were said at the same moment on two machines: the one said first. */
export const dealOn = (row: Has, field: string, at = Date.now()): Deal | undefined => row.deals?.filter((one) => one.field === field && runs(one, at)).sort((a, z) => a.at - z.at || (a.id < z.id ? -1 : 1))[0]
/** The ones in the way of these days. One may begin the moment another ends. */
export const inTheWay = (row: Has, field: string, from: number, until: number): Deal | undefined => row.deals?.find((one) => one.field === field && one.from < until && endOf(one) > Math.max(from, one.from))
/** The last moment a price changed by itself: as long as it stays the same, so do the prices. */
export function lastTurn(rows: readonly Has[], at: number): number { let last = 0; for (const { deals } of rows) if (deals) for (const one of deals) for (const edge of [one.from, endOf(one)]) if (edge <= at && edge > last) last = edge; return last }
/** The next one, or never. */
export function nextTurn(rows: readonly Has[], at: number): number { let next = Infinity; for (const { deals } of rows) if (deals) for (const one of deals) for (const edge of [one.from, endOf(one)]) if (edge > at && edge < next) next = edge; return next }
/** The columns whose price for some days two sides do not say the same of. */
export const dealFields = (was: Has | null | undefined, now: Has | null | undefined): string[] => { const all = (side: Has | null | undefined) => new Map((side?.deals ?? []).map((one) => [one.id, one])), a = all(was), z = all(now); return [...new Set([...a.keys(), ...z.keys()])].flatMap((id) => { const x = a.get(id), y = z.get(id); return x && y && JSON.stringify(x) === JSON.stringify(y) ? [] : [x?.field, y?.field].filter((one) => one !== undefined) }) }
