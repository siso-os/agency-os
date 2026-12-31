// Receipts and commission allocation are counted from the same records on the server and on the pay page.
import type { Bill, Order, PayPart, Share } from '../base/model.ts'
import type { World } from '../base/line.ts'
import { standingIn, tillOf } from '../order-rules/pay.ts'
import { sumOf } from '../order-rules/order.ts'
import { dayOfPay } from '../debts/way.ts'
import { insteadIn } from '../money/moved.ts'

type Here = Pick<World,'one'|'all'>
export const later = (a: string, b: string) => a > b ? a : b

/** A paid stamp, a set-off and cash still with a carrier are not receipts. An old thing they handed in is one: it is ours, and the sale is settled. A linked invoice and
 * its order use one pot. A refund accompanying returned goods must not erase the original sale. */
export function collected(here: Here, today: string) {
  const till = tillOf(here), dates = new Map<string, string | undefined>(), instead = insteadIn(here)
  return (sale: Order | Bill): string | undefined => {
    const order = 'steps' in sale, key = (order ? 'order ' : 'bill ') + sale.id
    if (dates.has(key)) return dates.get(key)
    const pot = order ? till.order(sale) : till.bill(sale)
    const need = order ? sumOf(sale).all : pot.worth
    let total = 0, paid: string | undefined
    for (const entry of standingIn(pot.entries).filter(p => (instead(p) ?? 'thing') === 'thing' && dayOfPay(p) <= today).sort((a,b) => dayOfPay(a).localeCompare(dayOfPay(b)))) {
      total += entry.dir === 'in' ? entry.amount : -entry.amount
      if (total >= need && need > 0) paid ??= dayOfPay(entry)
      if (total < pot.worth) paid = undefined
    }
    dates.set(key, paid)
    return paid
  }
}

/** An invoice on its own that nobody keeps payments for: the day it was marked paid is the record there is. A rule for client invoices (`invoice`) waits for the bank all the same. */
export function stamped(here: Here, today: string) {
  let till: ReturnType<typeof tillOf> | undefined
  return (bill: Bill): string | undefined => {
    if (bill.state !== 'paid' || !bill.paid || bill.paid > today) return undefined
    const pot = (till ??= tillOf(here)).bill(bill)
    return pot.order || pot.entries.length ? undefined : bill.paid
  }
}

/** Rounded once on the full amount. The recipient of the remainder absorbs any residual cent. */
export function portion(amount: number, numerator: number, denominator: number) {
  const n = BigInt(Math.abs(amount)) * BigInt(numerator), d = BigInt(denominator)
  return Math.sign(amount) * Number((2n * n + d) / (2n * d))
}
const month = (day: string) => Number(day.slice(0,4)) * 12 + Number(day.slice(5,7))
const code = (source: string) => source.trim().toLowerCase()

export function sourceOwner(here: Here, rule: Share, order: Order | undefined, bill: Bill | undefined) {
  if (!rule.owners?.length) return
  const came = order?.came ?? here.one('row',order?.row ?? bill?.row)?.came
  const touch = came?.last ?? came?.first
  const route = here.one('route', touch?.route)
  const source = order?.heard?.trim() || touch?.source || route?.code
  if (!source || (!rule.allSources && !(touch?.ad || route?.for === 'advert' || /^(paid([ _-].*)?|cpc|ppc|cpm)$/i.test(touch?.medium ?? '')))) return
  return rule.owners.find(one => code(one.source) === code(source))?.who
}

export function validRule(here: Here, rule: Share) {
  const rate = (n: number, max: number) => Number.isSafeInteger(n) && n >= 0 && n <= max
  const person = (id: string) => { const one = here.one('person',id); return !!one && !one.agent && one.access !== 'guest' }
  if (!/^\d{4}-\d\d-\d\d$/.test(rule.from) || !rate(rule.bps ?? 0,10000) ||
    (rule.steps && (!Array.isArray(rule.steps) || !rule.steps.every(s => rate(s.bps,10000) && rate(s.over,Number.MAX_SAFE_INTEGER))))) return false
  if (rule.invoice !== undefined && (rule.invoice !== true || rule.who || rule.channel || rule.group || rule.earned)) return false
  if (rule.recipient !== undefined && (!rule.invoice || !person(rule.recipient))) return false
  if (rule.trial !== undefined && !rate(rule.trial,24)) return false
  if (rule.sales !== undefined && !rate(rule.sales,100)) return false
  if (rule.allSources !== undefined && rule.allSources !== true) return false
  if (rule.owners !== undefined) {
    const list = rule.owners
    if (!Array.isArray(list) || !list.every(one => typeof one?.source === 'string' && code(one.source) && person(one.who))) return false
    if (new Set(list.map(one => code(one.source))).size !== list.length) return false
  }
  return true
}

export interface Allocation { seller: string; cents: number; trial?: number; split?: PayPart['split'] }
export function allocate(rule: Share, first: string, paid: string, seller: string, partner: string | undefined, before: number, after: number): Allocation[] {
  const trial = month(paid) - month(first) < (rule.trial ?? 0)
  const line = (seller: string, amount: number, split?: PayPart['split']): Allocation =>
    ({ seller, ...(trial ? { cents: 0, trial: amount } : { cents: amount }), ...(split ? { split } : {}) })
  if (!partner || partner === seller) return [line(seller,after - before)]
  const percent = rule.sales ?? 70, sales = portion(after,percent,100) - portion(before,percent,100)
  return [line(seller,sales,{ role:'sales',percent }), line(partner,after - before - sales,{ role:'marketing',percent:100-percent })]
}

/** Old monthly snapshots stored only the rule id. Treat an unresolvable basis as private too. */
export function privateParts(here: Here, parts: readonly PayPart[]) {
  const visible: PayPart[] = []
  let total: PayPart | undefined
  for (const part of parts) {
    const rule = here.one('share',part.share)
    if ((part.is !== 'share' && part.is !== 'back') ||
        (!part.earned && (rule ? !rule.earned : part.share?.startsWith('week ')))) {
      visible.push(part)
      continue
    }
    total ??= { is:'share',earned:true,many:0,cents:0 }
    total.many! += part.many ?? 1
    total.cents += part.cents
    if (part.trial !== undefined) total.trial = (total.trial ?? 0) + part.trial
  }
  return total ? [...visible,total] : visible
}
