// origin: siso build. Promo and discount codes: fixed sum or share, from/to dates, total and per-customer caps,
// minimum sum, specific goods, and a hard below-cost guard that waits for a person's yes. Pure.
import type { Box } from '../base/box.ts'
import { fold } from '../base/fold.ts'
import { isOwner, type World } from '../base/line.ts'
import type { Change, Kind, Lang, Off, Order, OrderLine, PromoCode } from '../base/model.ts'
import { dayKey } from '../fields/values.ts'
import { lineSum } from '../money/sums.ts'
import { unitCostOf } from '../making/cost.ts'
import { sumOf } from '../order-rules/api.ts'
import { homeOf } from '../stock/stock.ts'

export type PromoWhy = 'unknown' | 'who' | 'off' | 'early' | 'expired' | 'limitAll' | 'limitEach' | 'goods' | 'minSum' | 'belowCost'
export type PromoResult =
  | { ok: true; promo: PromoCode; code: string; cents: number; off: Off; belowCost: boolean }
  | { ok: false; why: PromoWhy; promo?: PromoCode; need?: number; cents?: number; cost?: number; after?: number }

export const normCode = (raw: string): string => raw.trim().toUpperCase()
/** Whoever it is for: their row, email and phone, whichever are known. A name alone is nobody in particular. */
export type For = readonly (string | undefined)[]
/** One phone number has many ways to be written; its last nine digits have one. */
const keyOf = (raw: string | undefined): string => { const said = raw?.trim() ?? '', digits = said.replace(/\D/g, ''); return !said ? '' : said.includes('@') ? said.toLowerCase() : digits.length >= 8 && !/\p{L}/u.test(said) ? `tel ${digits.slice(-9)}` : fold(said) }
const keysOf = (who: For | undefined): string[] => (who ?? []).map(keyOf).filter(Boolean)
/** Who an order is for, as far as anybody could say. */
export const buyerOf = (order: Pick<Order, 'row' | 'placed'>): For => [order.row, order.placed?.email, order.placed?.phone]

/** Whoever knows it says which orders may carry a code, so that nobody goes through all of them. */
interface Coded { coded?: (code: string) => Iterable<Order> }
/** How many times a promo code was used on non-cancelled orders in total and by this customer. */
export function promoUses(world: Pick<World, 'all'> & Coded, rawCode: string, customer?: For, excludeOrderId?: string): { all: number; each: number } {
  const code = normCode(rawCode), mine = new Set(keysOf(customer))
  let all = 0, each = 0
  for (const order of world.coded?.(code) ?? world.all('order')) {
    if (order.state === 'cancelled' || order.id === excludeOrderId) continue
    if (!order.promo || normCode(order.promo.code) !== code) continue
    all += 1
    if (mine.size && keysOf(buyerOf(order)).some((one) => mine.has(one))) each += 1
  }
  return { all, each }
}

/** What the things in these lines cost us, in whole cents; a set costs what its parts do. What nobody knows the cost of counts for nothing. */
export function costOfLines(world: Pick<World, 'one' | 'all'>, lines: readonly OrderLine[]): number {
  let total = 0
  for (const line of lines) {
    if (!line.stock) continue
    const row = world.one('row', homeOf(world, line.stock))
    if (row) total += Math.round(unitCostOf(world, row).total * line.count)
  }
  return total
}

/** Evaluates a promo code against a cart/order. Cannot push net revenue below cost without an explicit person's yes (`belowCostYes`). */
export function applyPromo(
  world: Pick<World, 'all' | 'one'> & Coded,
  rawCode: string,
  cart: { lines: readonly OrderLine[]; customer?: For; /** They have not said yet who they are: it is asked again before anything is written down. */ early?: boolean; today?: string; taxIn?: boolean; excludeOrderId?: string; belowCostYes?: { by: string; at: number } },
): PromoResult {
  const code = normCode(rawCode)
  const house = world.one('house', 'house')
  const promo = house?.promos?.find((one) => normCode(one.code) === code)
  if (!code || !promo) return { ok: false, why: 'unknown' }
  if (promo.offNow) return { ok: false, why: 'off', promo }
  const today = cart.today ?? dayKey(Date.now())
  if (promo.from && today < promo.from) return { ok: false, why: 'early', promo }
  if (promo.until && today > promo.until) return { ok: false, why: 'expired', promo }
  const used = promoUses(world, code, cart.customer, cart.excludeOrderId)
  if (promo.maxAll !== undefined && promo.maxAll > 0 && used.all >= promo.maxAll) return { ok: false, why: 'limitAll', promo }
  if (promo.maxEach !== undefined && promo.maxEach > 0) {
    if (used.each >= promo.maxEach) return { ok: false, why: 'limitEach', promo }
    // So many for each customer can only be counted for somebody.
    if (!cart.early && !keysOf(cart.customer).length) return { ok: false, why: 'who', promo }
  }

  const eligible = promo.goods?.length ? cart.lines.filter((line) => !!line.stock && promo.goods!.includes(line.stock)) : [...cart.lines]
  if (!eligible.length) return { ok: false, why: 'goods', promo }

  const whole = sumOf({ lines: eligible, taxIn: cart.taxIn }), eligibleSum = whole.all
  const rawTotal = eligible.reduce((n, one) => n + lineSum(one), 0)
  const base = eligibleSum || rawTotal
  if (promo.minSum !== undefined && promo.minSum > 0 && base < promo.minSum) return { ok: false, why: 'minSum', promo, need: promo.minSum }

  let cents = 'cents' in promo.off ? Math.max(0, Math.round(promo.off.cents)) : Math.round((base * Number(promo.off.percent || 0)) / 100)
  if (promo.most !== undefined && promo.most > 0) cents = Math.min(cents, promo.most)
  cents = Math.min(cents, base)

  const cost = costOfLines(world, eligible)
  const after = base - cents
  // The tax in a price is not ours, and what a thing cost us is said without it.
  const belowCost = cost > 0 && (eligibleSum ? Math.round((after * whole.net) / eligibleSum) : after) < cost
  if (belowCost && !cart.belowCostYes) {
    return { ok: false, why: 'belowCost', promo, cents, cost, after }
  }
  return { ok: true, promo, code: normCode(promo.code), cents, off: { cents }, belowCost }
}

/** The lines have changed: what the same code takes off now, or nothing when it does not hold any more. */
export function recut(world: Pick<World, 'all' | 'one'>, had: { code: string; cents: number; belowCostYes?: { by: string; at: number } }, cart: Parameters<typeof applyPromo>[2]): { off?: Off; promo?: typeof had } {
  const now = applyPromo(world, had.code, { ...cart, ...(had.belowCostYes ? { belowCostYes: had.belowCostYes } : {}) })
  return now.ok ? { off: now.off, promo: { ...had, cents: now.cents } } : { off: undefined, promo: undefined }
}

/** Human-readable error message for a rejected promo code, in English or Vietnamese. */
export function promoWhyText(why: PromoWhy, lang: Lang): string {
  const map: Record<PromoWhy, [string, string]> = {
    unknown: ['Code not found.', 'Không tìm thấy mã này.'],
    who: ['Choose the customer first: this code counts for each of them.', 'Hãy chọn khách trước: mã này tính theo từng khách.'],
    off: ['This code is switched off.', 'Mã này đang tắt.'],
    early: ['This code has not started yet.', 'Mã này chưa tới ngày áp dụng.'],
    expired: ['This code has expired.', 'Mã này đã hết hạn.'],
    limitAll: ['This code has been used up.', 'Mã này đã hết lượt dùng.'],
    limitEach: ['This customer has already used this code.', 'Khách này đã dùng hết lượt mã này.'],
    goods: ['This code does not apply to these goods.', 'Mã này không áp dụng cho các mặt hàng này.'],
    minSum: ['Order total is below the minimum for this code.', 'Đơn chưa đạt mức tối thiểu để dùng mã này.'],
    belowCost: ['This discount goes below cost and needs a yes.', 'Mức giảm này thấp hơn giá vốn và cần được duyệt.'],
  }
  return map[why][lang === 'vi' ? 1 : 0]
}

/** A code is judged when it comes onto an order that counts: a new one, one brought back from cancelled, a code where there was none, another code, or more off. */
export const isFresh = (prev: Order | null, next: Order | null): next is Order & { promo: NonNullable<Order['promo']> } =>
  !!next && !!next.promo && next.state !== 'cancelled' && (!prev || prev.state === 'cancelled' || !prev.promo || normCode(prev.promo.code) !== normCode(next.promo.code) || next.promo.cents > prev.promo.cents)

/** Server-side write guard: validates newly applied promo codes sequentially across a change batch (prevents concurrent overuse). */
export function wrongPromo(held: Pick<World, 'all' | 'one'> & Partial<Pick<Box, 'linked' | 'values'>>, changes: readonly Pick<Change, 'of' | 'item' | 'was' | 'now' | 'by'>[]): string | undefined {
  if (!changes.some((one) => one.of === 'order' && isFresh(one.was as Order | null, one.now as Order | null))) return undefined
  const house = held.one('house', 'house'), lang: Lang = house?.lang ?? 'en'
  // What was edited so far in this batch, over what is kept.
  const laid = new Map<string, Order | null>(), over = (some: readonly Order[]) => { const out = new Map(some.map((one) => [one.id, one])); for (const [id, one] of laid) { if (one) out.set(id, one); else out.delete(id) } return [...out.values()] }
  const codes = held.values?.('order', 'promo.code'), kept = codes && held.linked?.('order', 'promo.code', '') ? codes : undefined
  const world: Pick<World, 'all' | 'one'> & Coded = {
    all: ((of: Kind) => (of === 'order' ? over(held.all('order')) : held.all(of))) as World['all'],
    one: ((of: Kind, id: string | null | undefined) => (of === 'order' && id && laid.has(id) ? laid.get(id) ?? undefined : held.one(of, id))) as World['one'],
    // The disk has every way a code was typed; which of them are this one is said here, by the same rule as everywhere.
    ...(kept ? { coded: (code: string) => over(kept.filter((one) => normCode(one) === code).flatMap((one) => held.linked!('order', 'promo.code', one)!)) } : {}),
  }
  for (const { of, item, was, now } of changes) {
    if (of !== 'order') continue
    const prev = was as Order | null, next = now as Order | null
    if (isFresh(prev, next)) {
      const approver = next.promo.belowCostYes ? held.one('person', next.promo.belowCostYes.by) : undefined
      const belowCostYes = approver && isOwner(approver) ? next.promo.belowCostYes : undefined
      const res = applyPromo(world, next.promo.code, {
        lines: next.lines,
        customer: buyerOf(next),
        today: dayKey(next.at || Date.now()),
        taxIn: next.taxIn,
        excludeOrderId: next.id,
        ...(belowCostYes ? { belowCostYes } : {}),
      })
      if (!res.ok) return promoWhyText(res.why, lang)
      if (next.promo.cents > res.cents) return lang === 'vi' ? 'Mức giảm vượt quá quy định của mã này.' : 'That discount is more than this code allows.'
    }
    laid.set(item, next)
  }
  return undefined
}
