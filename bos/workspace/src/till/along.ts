// origin: a partner's rules, taken over as code and set on our own tables. What goes with the thing being sold: first what somebody here said goes with
// it, then what people took along most often. Counted from our own orders, nothing else; what came back was not taken.
import type { House, Order, Row } from '../base/model.ts'
import { backOf } from '../order-rules/order.ts'
import type { Good } from './goods.ts'

/** So many days back, and so many sales until it is said: once is chance. Without `days` all of them count. */
export interface AlongRule { days?: number; least: number }
const DAY = 86_400_000
export const YEAR = 365, LEAST = 2
/** As the owner set it. A whole year, so each season shows, unless they say otherwise. */
export const ruleOf = (house: Pick<House, 'till'> | undefined): Required<AlongRule> => { const said = house?.till?.along, whole = (n: number | undefined, or: number, top: number) => (Number.isInteger(n) && n! >= 1 && n! <= top ? n! : or); return { days: whole(said?.days, YEAR, 3650), least: whole(said?.least, LEAST, 1000) } }
/** What was taken together with any of these, and in how many sales, the most often first. */
export function boughtWith(orders: readonly Order[], taken: ReadonlySet<string>, { days, least }: AlongRule = { least: LEAST }, now = Date.now()): { id: string; n: number }[] {
  if (!taken.size) return []
  const seen = new Map<string, number>()
  for (const order of orders) {
    if (order.state === 'draft' || order.state === 'cancelled' || (days !== undefined && order.at <= now - days * DAY)) continue
    const kept = new Set(order.lines.flatMap((one) => (one.stock && one.count - backOf(order, one.id) > 0 ? [one.stock] : []))); if (![...taken].some((one) => kept.has(one))) continue
    for (const id of kept) if (!taken.has(id)) seen.set(id, (seen.get(id) ?? 0) + 1)
  }
  return [...seen].filter(([, n]) => n >= least).map(([id, n]) => ({ id, n })).sort((a, z) => z.n - a.n || a.id.localeCompare(z.id))
}
/** What somebody here said goes with these, in the order they said it. */
export const saidWith = (rows: Iterable<Pick<Row, 'goes'> | undefined>, taken: ReadonlySet<string>): string[] => [...new Set([...rows].flatMap((one) => one?.goes ?? []))].filter((id) => !taken.has(id))
/** What is offered: it has a price, and there is one to sell. */
export function along(orders: readonly Order[], taken: ReadonlySet<string>, goods: ReadonlyMap<string, Good>, { most = 3, rule, said = [], now }: { most?: number; rule?: AlongRule; said?: readonly string[]; now?: number } = {}): Good[] {
  return [...new Set([...(taken.size ? said : []), ...boughtWith(orders, taken, rule, now).map((one) => one.id)])].flatMap((id) => { const good = goods.get(id); return good && !taken.has(id) && good.price !== undefined && good.left !== 0 && !good.weighed ? [good] : [] }).slice(0, most)
}
