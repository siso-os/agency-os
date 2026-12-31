// origin: siso build. What the shop on the web did today, read from its orders. How many people came by is counted nowhere, so it is not said.
import type { Order } from '../base/model.ts'
import { dayIn } from '../calendar/times.ts'
import { sumOf } from '../order-rules/order.ts'
import { channelOf } from '../order-rules/sales.ts'

export interface DayOf { /** The newest first. */ orders: Order[]; /** On a day without any: the last ones before it. */ last: Order[]; sum: number; /** What one order is worth, on average. */ each: number; /** The same hours of the day before. */ was: number; /** Those nobody has said yes to yet, or that are not ready. */ wait: number }
/** Another currency is not added up with ours. */
export function dayOf(all: readonly Order[], currency: string, zone: string, now: number): DayOf {
  const today = dayIn(now, zone), web = all.filter((one) => channelOf(one) === 'web' && one.state !== 'cancelled' && one.at <= now), orders = web.filter((one) => dayIn(one.at, zone) === today).sort((a, z) => z.at - a.at)
  const worth = (some: readonly Order[]) => some.reduce((n, one) => n + (one.currency === currency ? sumOf(one).all : 0), 0), counted = orders.filter((one) => one.currency === currency), sum = worth(counted), back = now - 86_400_000
  return { orders, last: orders.length ? [] : [...web].sort((a, z) => z.at - a.at).slice(0, 6), sum, each: counted.length ? Math.round(sum / counted.length) : 0, was: worth(web.filter((one) => one.at <= back && dayIn(one.at, zone) === dayIn(back, zone))), wait: orders.filter((one) => one.state === 'confirmed' && !one.steps.some((each) => each.to === 'ready')).length }
}
