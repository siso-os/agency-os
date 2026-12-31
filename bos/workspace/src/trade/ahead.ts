// origin: a partner's rules, taken over as code and set on the box. A part that is paid before anything is packed: so many percent, by what the customer is
// and by where they are, never by where the shop is. Money that is here counts; a promise to pay at the door does not. The closest rule holds. Whoever may
// let one through says why, and it stands on the order for good. Without a rule nothing is asked. Pure: the page and the server ask the same here.
import { fold } from '../base/fold.ts'
import type { Ahead, Change, Lang, Order, Parcel, Passed, Person } from '../base/model.ts'
import { faceOf } from '../customers/who.ts'
import { after } from '../debts/limit.ts'
import { worthOf } from '../order-rules/order.ts'
import { potFor } from '../order-rules/pay.ts'
import { isOwner, works } from '../base/line.ts'
import { limitsOf } from '../roles/rights.ts'
import { kindOf } from './kind.ts'
import { buyerOf, type Here } from './price.ts'

export const rulesIn = (here: Here): Ahead[] => here.one('house', 'house')?.ahead ?? []
const REGION = /\b(region|province|county|state|city|town|tinh|thanh pho|khu vuc|vung)\b/
/** Where the customer is, as it stands on their page; else the addresses we bring things to. Nothing: nobody wrote it down. */
export function regionsOf(here: Here, row: string | undefined): string[] {
  const one = here.one('row', row), table = one && here.one('table', one.table), said = (id: string | undefined) => { const field = table?.fields.find((each) => each.id === id), value = id ? one?.values[id] : undefined; return typeof value !== 'string' ? '' : field?.type === 'choice' ? field.options?.find((each) => each.id === value)?.label ?? '' : value }
  const own = table ? [...table.fields.filter((each) => REGION.test(fold(each.name))).map((each) => said(each.id)), said(faceOf(table).address?.id), buyerOf(here, row)?.firm?.place ?? ''].filter((each) => each.trim()) : []
  return own.length ? own : (buyerOf(here, row)?.places ?? []).slice(0, 1).map((each) => each.place)
}
const words = (text: string) => fold(text).split(/[^\p{L}\p{N}]+/u).filter(Boolean)
/** The words of a region stand in an address side by side: "North" is not in "Northgate". */
export function isIn(region: string, places: readonly string[]): boolean { const look = words(region); return !!look.length && places.some((place) => { const has = words(place); return has.some((_, n) => look.every((one, k) => has[n + k] === one)) }) }
/** The rule for this customer: one for their region and their kind goes before one for the region, that before one for the kind, that before the one for everybody. Of two as close, the one that asks more. */
export function ruleFor(here: Here, row: string | undefined): Ahead | undefined {
  const rules = rulesIn(here); if (!rules.length) return
  const { is } = kindOf(here, row), places = regionsOf(here, row), near = (one: Ahead) => (one.region?.trim() ? 2 : 0) + (one.is ? 1 : 0)
  return rules.filter((one) => (!one.is || one.is === is) && (!one.region?.trim() || isIn(one.region, places))).sort((a, z) => near(z) - near(a) || Number(z.percent) - Number(a.percent))[0]
}
/** So much of a sum, in whole cents, and never a cent too few. */
export function partOfSum(cents: number, percent: string): number { const [whole = '0', rest = ''] = percent.split('.'), hundredths = BigInt(whole) * 100n + BigInt(rest.padEnd(2, '0').slice(0, 2)); return Number((BigInt(Math.max(0, cents)) * hundredths + 9_999n) / 10_000n) }
export interface Asked { rule: Ahead; /** What has to be there, what is, and what is missing. */ need: number; paid: number; left: number }
/** A marketplace pays for whoever bought there: somebody without a page of ours. */
const isTheirs = (order: Order) => !!order.market && !order.row
/** The higher of two parts; the first where they are one. */
const more = (a: string | undefined, z: string | undefined) => (z !== undefined && Number(z) > Number(a ?? 0) ? z : a)
/** The part that was asked for when it was confirmed stands on it: what somebody makes of the customer afterwards does not lower it. Only the server writes it, and
 *  only another customer on a draft takes it away. */
export function heldAhead(here: Here, was: Order | null, now: Order): Order {
  const had = was?.state === 'draft' && was.row !== now.row ? undefined : was?.ahead, asks = now.state !== 'draft' && now.state !== 'cancelled' && (!was || was.state === 'draft' || !was.row) && !isTheirs(now) ? ruleFor(here, now.row)?.percent : undefined, ahead = more(asks, had)
  if (now.ahead === ahead) return now
  const { ahead: _ahead, ...left } = now; return ahead === undefined ? left : { ...left, ahead }
}
/** What is asked ahead for this order: the larger of what stands on it and what the rules say today. Nothing: no rule, a marketplace pays, or it comes to nothing. */
export function aheadOf(here: Here, order: Order): Asked | undefined {
  const today = isTheirs(order) ? undefined : ruleFor(here, order.row), rule = more(today?.percent, order.ahead) === today?.percent ? today : { id: '', percent: order.ahead! }, need = rule ? partOfSum(worthOf(order), rule.percent) : 0; if (!rule || !need) return
  const paid = Math.max(0, potFor(here, { order: order.id })?.paid ?? 0); return { rule, need, paid, left: Math.max(0, need - paid) }
}
/** A yes was to so much: when the order asks for more by now, it has to be said again. */
export const isPassed = (order: Pick<Order, 'passed'>, need: number) => !!order.passed && order.passed.need >= need
export const mayPass = (here: Here, me: Person | undefined): boolean => !!me && works(me) && !me.agent && (isOwner(me) || limitsOf(here, me).some(({ roles }) => roles.some((role) => role.passes)))
export type NoPass = 'short' | 'may' | 'why' | 'fixed' | 'lower'
/** How far the goods are: here, packed, gone. */
const far = (order: Order | null | undefined) => (order?.state === 'ready' ? 1 : order?.state === 'over' ? 2 : 0)
const gone = (one: Parcel | null | undefined) => (!one ? 0 : one.state !== 'made' && one.state !== 'off' ? 2 : one.packed ? 1 : 0)
/** Somebody makes a customer into one of whom less is asked. What nobody had said yet may be said. */
function lowers(here: Here, next: Here, row: string): boolean {
  if (!rulesIn(here).length || Number(ruleFor(next, row)?.percent ?? 0) >= Number(ruleFor(here, row)?.percent ?? 0)) return false
  const a = kindOf(here, row), was = regionsOf(here, row); return (a.says !== 'nobody' && a.is !== kindOf(next, row).is) || (!!was.length && JSON.stringify(was) !== JSON.stringify(regionsOf(next, row)))
}
/** Why these edits may not be written: goods would be packed or leave before the part ahead is here, or somebody lets them through who may not. It is asked at every step on, for
 *  money goes back as well. All of a step counts together, so a sale at the till with its money is one. */
export function wrongAhead(here: Here, changes: Pick<Change, 'of' | 'item' | 'was' | 'now' | 'by'>[]): { no: NoPass; order?: Order; asked?: Asked } | undefined {
  const next = after(here, changes)
  for (const { of, item, was, now, by } of changes) {
    if (of === 'order') {
      const a = was as Order | null, z = now as Order | null, said = z?.passed
      if (JSON.stringify(a?.passed) !== JSON.stringify(said)) { if (!z || (a?.passed && !said)) return { no: 'fixed' }; if (said!.by !== by || !mayPass(here, here.one('person', by))) return { no: 'may' }; if (!said!.why.trim()) return { no: 'why' } }
      if (far(z) <= far(a)) continue
      const asked = aheadOf(next, next.one('order', z!.id) ?? z!); if (asked?.left && !isPassed(z!, asked.need)) return { no: 'short', order: z!, asked }
    }
    if (of === 'parcel' && gone(now as Parcel | null) > gone(was as Parcel | null)) { const order = next.one('order', (now as Parcel).order), asked = order && aheadOf(next, order); if (order && asked?.left && !isPassed(order, asked.need) && order.state !== 'over') return { no: 'short', order, asked } }
    if ((of === 'buyer' || of === 'row') && was && now && !mayPass(here, here.one('person', by)) && lowers(here, next, item)) return { no: 'lower' }
  }
}
export const passed = (by: string, why: string, need: number, at = Date.now()): Passed => ({ by, at, why: why.trim(), need })
const SAYS: Record<Exclude<NoPass, 'short'>, [en: string, vi: string]> = {
  lower: ['Less would have to be paid ahead by this. Whoever may let orders through can say so.', 'Sửa như vậy thì khách phải trả trước ít hơn. Hãy nhờ người có quyền cho qua.'],
  may: ['Letting it through without the part ahead is not yours to say.', 'Bạn không có quyền cho qua khi khách chưa trả trước.'], why: ['Say why it goes through.', 'Hãy ghi lý do cho qua.'], fixed: ['Who let it through stays on the order.', 'Người đã cho qua được giữ lại trên đơn.'],
}
export const aheadSays = (no: Exclude<NoPass, 'short'>, lang: Lang) => SAYS[no][lang === 'vi' ? 1 : 0]
