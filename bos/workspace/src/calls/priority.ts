import type { Bites } from '../base/bites.ts'
import type { Box } from '../base/box.ts'
import type { Call, Order } from '../base/model.ts'
import { sumOf } from '../base/order-sum.ts'
import { dayAt, dayKey } from '../fields/values.ts'
import { contactIndex, peopleTables } from '../customers/who.ts'
import { talkingTo, toldOf } from '../customers/stage.ts'

const DAY = 86_400_000
/** In days, but for `attempts`. Somebody nobody ever rang is new for `fresh` days: a list of old customers that was brought in is not a queue. */
export const defaults = { fresh: 30, pending: 2, after: 2, until: 14, interested: 3, retry: 1, attempts: 3, winBack: 90, idle: 30 }
export type CallPolicy = typeof defaults
export function policyOf(box: Pick<Box, 'one'>): CallPolicy {
  const policy = { ...defaults }, settings = box.one('house', 'house')?.callPolicy
  for (const key of Object.keys(policy) as (keyof CallPolicy)[]) {
    const n = settings?.[key]
    if (n && Number.isSafeInteger(n) && n > 0 && n <= 3650) policy[key] = n
  }
  return policy
}
export const failures = (calls: Call[]) => calls.length - 1 - calls.findLastIndex(call => call.how !== 'missed')
type Priority = { why: 'fresh' | 'pending' | 'after' | 'interested' | 'retry' | 'winBack'; at: number; thing?: string; whose?: string }
/** Every `yield` is a place where the server lets somebody's save in (`base/bites.ts`). */
export function* prioritiesInBites(box: Box, calls: Map<string, Call[]>, now: number): Bites<Map<string, Priority>> {
  let n = 0
  const policy = policyOf(box), told = toldOf(box), talks = talkingTo(box, now)
  const accounts = contactIndex(box).accounts
  const contacts = new Map(peopleTables(box).map(table => [table.id, table.fields.filter(f => f.type === 'phone')]))
  const paid = new Map<string, number>(), handed = new Map<string, Order>(), sums: number[] = [], pending = new Map<string, number>(), touched = new Map<string, number>()
  const latest = (map: Map<string, number>, id: string, at: number) => map.set(id, Math.max(at, map.get(id) ?? 0))
  for (const order of box.all('order')) {
    if (++n % 1000 === 0) yield
    if (!order.row) continue
    if (order.state === 'over') {
      const at = order.steps.findLast(step => step.to === 'over')?.at ?? order.at
      if (at >= (paid.get(order.row) ?? 0)) handed.set(order.row, order)
      latest(paid, order.row, at)
      if (now - at < 90 * DAY) sums.push(sumOf(order).all)
    }
    else if (order.state === 'confirmed' || order.state === 'ready') latest(pending, order.row, order.at)
  }
  // A shop that hands over many a day does not ring for each: only for one that is larger than most.
  const large = sums.length > 4 ? sums.sort((a, z) => a - z)[Math.floor((sums.length - 1) / 2)]! : -1
  yield
  const invoiced = new Set<string>()
  for (const bill of box.all('bill')) if (bill.row && bill.way === 'in' && (bill.state === 'paid' || bill.state === 'sent')) {
    invoiced.add(bill.row)
    if (bill.state === 'paid') latest(paid, bill.row, dayAt(bill.sent))
  }
  for (const thread of box.all('thread')) if (thread.row) latest(touched, thread.row, thread.at)
  yield
  const out = new Map<string, Priority>()
  for (const row of box.all('row')) {
    if (++n % 1000 === 0) yield
    const id = row.id, fields = contacts.get(row.table)
    if (row.bin || !fields || (!fields.some(field => String(row.values[field.id] ?? '').replace(/\D/g, '').length >= 7) &&
        !accounts.get(id)?.some(key => key.kind === 'phone'))) continue
    const log = calls.get(id) ?? [], last = log.at(-1), stage = told.get(id)
    if (stage?.startsWith('no/') || failures(log) >= policy.attempts || (last?.again && last.again > dayKey(now))) continue
    const sale = paid.get(id), open = pending.get(id), touch = Math.max(last?.at ?? 0, touched.get(id) ?? 0)
    if (last?.how === 'missed') {
      if (!sale && !open && now - last.at >= policy.retry * DAY) out.set(id, { why: 'retry', at: last.at })
    } else if (sale) {
      const days = Math.floor((now - sale) / DAY), order = handed.get(id)
      if (days >= policy.after && days <= policy.until && (!touch || dayKey(touch) < dayKey(sale))) {
        const thing = order && [...order.lines].sort((x, y) => y.price * y.count - x.price * x.count)[0]?.words
        if (!order || (!order.asked && sumOf(order).all > large)) out.set(id, { why: 'after', at: sale, ...(thing ? { thing } : {}), ...(order?.whose ? { whose: order.whose } : {}) })
      }
      else if (days >= policy.winBack && now - touch >= policy.idle * DAY) out.set(id, { why: 'winBack', at: sale })
    } else if (open) {
      const at = Math.max(touch, open)
      if (now - at >= policy.pending * DAY) out.set(id, { why: 'pending', at })
    } else if (stage?.startsWith('talking/') || talks.has(id)) {
      const at = touch || row.made
      if (now - at >= policy.interested * DAY) out.set(id, { why: 'interested', at })
    } else if (!touch && !invoiced.has(id) && row.made <= now && now - row.made < policy.fresh * DAY) out.set(id, { why: 'fresh', at: row.made })
  }
  return out
}
