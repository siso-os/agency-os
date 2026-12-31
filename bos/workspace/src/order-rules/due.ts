// origin: siso build. What a customer is asked for now: the part before we begin, else the part whose day has come, else all of it. Every button
// that takes money and the payment page behind it ask here, so the sum on the button is the sum that is taken. Pure.
import type { World } from '../base/line.ts'
import type { Bill, Payment } from '../base/model.ts'
import { onTheWay, type Way } from '../debts/way.ts'
import { depositLeft, standOf } from '../trade/parts.ts'
import { aheadOf } from '../trade/terms.ts'
import { isShort } from './acts.ts'
import { onBill, tillOf, type Pot, type Till } from './pay.ts'

export interface DueNow {
  /** So much is asked for now, in cents. Nothing: there is nothing to pay. */ now: number
  /** All that is still to pay. What has set out to us already is not asked for a second time. */ all: number
  /** Why it is that much: what comes before we begin, one of the agreed parts, or all there is. */ is: 'start' | 'part' | 'all'
  /** Which of the agreed parts, from one. Several that are late are asked for together, and this is the first. */ part?: number
}

/** Money for this that has set out and is not here yet: a transfer they told us of, or what a carrier took at the door. */
function onItsWay(here: Pick<World, 'all' | 'one'>, pot: Pot, today: string, till: Till): Way[] {
  const papers = new Set(pot.bills.map((one) => one.id)), ours = (one: { order?: string; bill?: string }) => (!!one.order && one.order === pot.order?.id) || (!!one.bill && papers.has(one.bill))
  if (!here.all('transit').some(ours)) return []
  return onTheWay(here, today, till).filter(({ transit }) => ours(transit) && transit.currency === pot.currency)
}
const sumOn = (ways: Way[]) => ways.reduce((n, one) => n + one.left, 0)

export function dueNow(here: Pick<World, 'all' | 'one'>, pot: Pot, today: string, till: Till = tillOf(here)): DueNow {
  const { order } = pot
  if (!pot.owes || order?.state === 'cancelled') return { now: 0, all: 0, is: 'all' }
  const away = sumOn(onItsWay(here, pot, today, till)), all = Math.max(0, pot.owes - away)
  if (!all || !order) return { now: all, all, is: 'all' }
  // In the web shop everything is paid at once: that is what they agreed to when they ordered.
  const ahead = !order.placed && isShort(here, order) ? aheadOf(here, order)!.left - away : 0, start = Math.max(depositLeft(order, pot.paid + away), ahead)
  if (start > 0 && start < all) return { now: start, all, is: 'start' }
  if (start <= 0 && order.parts?.length) {
    const open = standOf(order.parts, all).map((one, n) => ({ ...one, part: n + 1 })).filter((one) => one.left > 0), late = open.filter((one) => one.on <= today), asked = late.length ? late : open.slice(0, 1), now = asked.reduce((n, one) => n + one.left, 0)
    if (now > 0 && now < all) return { now, all, is: 'part', part: asked[0]!.part }
  }
  return { now: all, all, is: 'all' }
}

/** The same, asked on one invoice: what is left of it, never what another invoice of the order still asks for. Money on its way counts as it will once it is
 *  here: for the invoice it names, else for the earliest due first. The deposit and the agreed parts are the order's: they count where the order has this one
 *  invoice only. With more of them each invoice is a part itself, with its own day. */
export function dueOn(here: Pick<World, 'all' | 'one'>, bill: Bill, today: string, till: Till = tillOf(here)): DueNow {
  const pot = till.bill(bill), due = dueNow(here, pot, today, till), ways = due.all ? onItsWay(here, pot, today, till) : [], away = sumOn(ways)
  const soon = ways.map(({ transit, left }): Payment => ({ id: transit.id, dir: 'in', way: 'transfer', for: 'part', amount: left, currency: pot.currency, ...(transit.bill ? { bill: transit.bill } : {}), on: transit.on, by: transit.by, at: transit.at }))
  const all = due.all ? onBill({ bill: () => ({ ...pot, entries: [...pot.entries, ...soon], paid: pot.paid + away, owes: due.all }) }, bill).left : 0
  return all > due.now && pot.bills.filter((one) => one.state !== 'draft').length < 2 ? { ...due, all } : { now: all, all, is: 'all' }
}

type Both = readonly [en: string, vi: string]
/** What stands on the button for it; and on a second one, where there is more to pay than is asked for now. `cash`: a sum as the page writes it. */
export function cardWords(due: DueNow, cash: (cents: number) => string): { ask: Both; rest?: Both } {
  const now = cash(due.now), all = cash(due.all)
  const ask: Both = due.is === 'start' ? [`Pay the deposit by card (${now})`, `Trả tiền cọc bằng thẻ (${now})`] : due.is === 'part' ? [`Pay part ${due.part} by card (${now})`, `Trả đợt ${due.part} bằng thẻ (${now})`] : [`Pay by card (${now})`, `Trả bằng thẻ (${now})`]
  return due.now < due.all ? { ask, rest: [`Pay all of it by card (${all})`, `Trả hết bằng thẻ (${all})`] } : { ask }
}
