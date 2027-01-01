// origin: siso build. Data reading and decisions for the orders queue, separated from drawing so a client screen in `own/orders/` can reuse them.
import { useMemo, useState } from 'react'
import { useToast } from '@siso-blocks/ui'
import { best } from '@siso-blocks/bos/desk'
import { useNow } from '@siso-blocks/bos'
import { dayIn } from '../calendar/clock.ts'
import { useClosed } from '../roles/sees.ts'
import { useSelection } from '../yours/queue.tsx'
import type { Heap, Pin, Show } from '../yours/choices.ts'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { usePhone } from '../base/turn.ts'
import type { Part } from '../base/list.tsx'
import type { Order } from '../base/model.ts'
import { pendingBalance } from '../trade/credit.ts'
import { go, promised, words } from '../base/words.ts'
import { day } from '../base/money-say.ts'
import { since } from '../calls/say.ts'
import { dayKey } from '../fields/values.ts'
import { isHeld } from '../till/basket.ts'
import { exact, fill, numbered } from '../till/said.ts'
import { cameThrough, useDesk } from './desk-words.ts'
import { bySoon, isLate, needOf, NEEDS, type Need } from '../order-rules/heaps.ts'
import { nextFor } from '../order-rules/next.ts'
import { doNext, missingShort, useNextWords } from './next-say.ts'
import { standing } from '../order-rules/order.ts'
import { owedOf, tillOf, type Pot } from '../order-rules/pay.ts'
import { isAsked } from '../order-rules/quotes.ts'
import { channelOf } from '../order-rules/sales.ts'
import { stopSays } from '../order-rules/say.ts'
import { owedNetOf, owesWords, paysOf, paysWords, standOfOrders } from '../order-rules/index.ts'
import { usePictures } from './things.tsx'
import { standWords } from '../order-rules/words.ts'

const useLimits = words(
  { limit: 'Limit', within: 'Within', over: 'Over limit', held: 'Over limit · held' },
  { limit: 'Hạn mức', within: 'Trong hạn mức', over: 'Vượt hạn mức', held: 'Vượt hạn mức · tạm giữ' },
)

export type { Heap, Pin, Show }
export interface OrdersLine {
  order: Order
  pot: Pot
  need?: Need
}

export const ORDERS_HEAPS: Heap[] = ['web', ...NEEDS]
/** It came from the web, and nobody has got it ready yet. */
const isWeb = ({ order, need }: OrdersLine) => channelOf(order) === 'web' && (need === 'confirm' || need === 'make')
export const heapOfOrder = (one: OrdersLine): Heap | undefined => (isWeb(one) ? 'web' : one.need)
const TODO: (Heap | undefined)[] = ['web', 'confirm', 'make', 'hand', 'spare']
/** What was called off stands under its own name, and is not among all of them. */
const fits = (one: OrdersLine, show: Show) =>
  show === 'all' || show === 'off'
    ? (one.order.state === 'cancelled') === (show === 'off')
    : (show === 'owe' ? one.pot.owes > 0 && one.order.state !== 'draft' : TODO.includes(heapOfOrder(one)))

/** Headless data & decision model for the orders queue. */
export function useOrdersList(pin?: Pin) {
  const phone = usePhone(), box = useBox(), t = useDesk(), n = useNextWords(), { lang, currency, zone } = useHouse(), { toast } = useToast(), now = useNow(60_000), today = dayIn(now, zone), orders = useAll('order'), payments = useAll('payment'), bills = useAll('bill'), ways = useAll('transit'), pictures = usePictures()
  const [query, setQ] = useState(''), [tab, setPicked] = useState<Show>(), [filter, setHeap] = useState<Heap | ''>('')
  const money = !useClosed(['bill', 'payment'], 'orders'), q = pin?.rule.q ?? query, picked = pin?.rule.show === 'search' ? undefined : pin?.rule.show ?? tab, heap = pin?.rule.heap ?? filter
  const all = useMemo(() => {
    const till = tillOf(box)
    return orders.filter((one) => !isHeld(one) && !isAsked(one)).map((order): OrdersLine => {
      const pot = till.order(order), need = needOf(order, pot)
      return { order, pot, ...(need ? { need } : {}) }
    })
  }, [box, orders, payments, bills])
  const many = (show: Show) => all.filter((one) => fits(one, show)).length
  // Held and pending orders do not appear in the queue, but still prevent an all-clear.
  const handed = orders.some(one => one.state === 'over') && orders.every(one => one.state === 'over' || one.state === 'cancelled')
  const show: Show = picked ?? (many('todo') ? 'todo' : money && many('owe') ? 'owe' : handed && !pin ? 'todo' : 'all')
  const names: Record<Heap, string> = { web: t.webWait, confirm: t.confirm, make: t.make, hand: t.hand, owe: t.oweOver, spare: t.toGive }
  const here = all.filter((one) => (heap ? heapOfOrder(one) === heap : fits(one, show))).sort((a, z) => (show === 'all' && !heap ? z.order.at - a.order.at : bySoon(a.order, z.order)))
  const rows = q.trim() ? best(q.trim(), heap || picked ? here : all, ({ order }) => ({ label: order.who || t.walkIn, codes: [order.number], more: order.lines.map((one) => one.words) })) : here
  const ours = all.filter((one) => one.pot.currency === currency)
  const worth = (some: OrdersLine[]) => some.reduce((sum, one) => sum + one.pot.worth, 0)
  const out = ours.filter((one) => ['web', 'confirm', 'make', 'hand'].includes(heapOfOrder(one) ?? ''))
  const [owed, stand] = useMemo(() => { const till = tillOf(box), all = owedNetOf(box, currency, today, till); return [all.total, standOfOrders(box, currency, all, till)] }, [box, orders, payments, bills, ways, currency, today])
  /** What is not paid on orders, in its two parts, each with its own words: an old debt or an invoice without an order is not in it, and the words say so. */
  const unpaid = (['now', 'ahead'] as const).flatMap((is) => (stand[is] ? [{ is, sum: exact(stand[is], currency), says: owesWords(is === 'now' ? 'orders' : is, lang).toLowerCase() }] : []))
  const parts = (['web', 'confirm', 'make', 'hand'] as const).map((id): Part => {
    const some = out.filter((one) => heapOfOrder(one) === id)
    return { id, sum: some.length, shown: numbered(some.length), says: names[id].toLowerCase(), tone: ({ web: 'warn', confirm: 'warn', make: 'action', hand: 'ok' } as const)[id], go: () => { setPicked('todo'); setHeap(id) } }
  })
  const does = ({ order, pot, need }: OrdersLine): [string, () => void] | undefined => {
    const next = need ? nextFor(box, order, pot, today) : undefined
    return !next ? undefined : need === 'confirm' || next.shut
      ? [next.shut ? t.openIt : t.check, () => go('orders', order.id)]
      : [n[next.does], () => { if (next.does === 'pay' && need === 'owe') return go('orders', 'bills', order.id); const stop = doNext(box, order, next); if (stop) toast({ type: 'error', title: stopSays(stop, lang) }) }]
  }
  const wants = (one: OrdersLine) => {
    const next = one.need === 'make' || one.need === 'hand' ? nextFor(box, one.order, one.pot, today) : undefined
    return next ? missingShort(n, next) : ''
  }
  const under = (one: OrdersLine): { says: string; tone?: 'late' | 'warn' } | undefined => {
    const { order, need } = one
    return need === 'confirm' || isWeb(one)
      ? { says: fill(t.waits, { n: since(order.at, now, lang) }), tone: 'warn' }
      : need && need !== 'owe' && need !== 'spare' && order.day
        ? { says: fill(isLate(order, today) ? t.late : phone && order.day === today ? '{day}' : t.forDay, { day: [promised(order.day), order.time].filter(Boolean).join(' ') }), ...(isLate(order, today) ? { tone: 'late' as const } : {}) }
        : { says: day(dayKey(order.at)) }
  }
  const credit = useLimits()
  useAll('row'); useAll('accord')
  const limits = new Map<string, string>()
  for (const { order } of rows) {
    const balance = pendingBalance(box, order)
    if (balance) limits.set(order.id, balance.held ? credit.held : balance.owes > balance.limit ? credit.over : credit.within)
  }
  const selection = useSelection()
  const filters = { q: q.trim(), heap, show: q.trim() && !heap && !picked ? 'search' as const : show }
  const whoUnder = (order: Order) => `${order.number} · ${cameThrough(box, order, channelOf(order), lang)}`
  const stateRank = (one: OrdersLine) => (one.need ? NEEDS.indexOf(one.need) : 9)
  const stateLabel = (order: Order) => (order.state === 'draft' ? t.confirm : standWords(standing(order), lang).label)
  /** What it comes to, what of that is still to pay, and how that stands: "Paid", "$15.00 to pay". */
  const totalText = (pot: Pot) => exact(pot.worth, pot.currency), dueText = (pot: Pot) => exact(pot.owes, pot.currency), pays = (pot: Pot) => ({ is: paysOf(pot), says: paysWords(pot, lang) })
  const outWorthText = exact(worth(out), currency)
  const owedText = exact(owed, currency)
  const otherLabel = (order: Order) => fill(t.other, { n: order.number })
  const viewOptions = (['todo', 'owe', 'all', 'off'] as const)
    .filter((value) => (money || value !== 'owe') && (value !== 'off' || many('off')))
    .map((value) => ({ value, label: `${{ todo: t.todo, owe: t.owe, all: t.all, off: standWords('cancelled', lang).label }[value]} ${numbered(many(value))}` }))
  const heapOptions = ORDERS_HEAPS
    .filter((v) => money || (v !== 'owe' && v !== 'spare'))
    .flatMap((value) => { const n = all.filter((one) => heapOfOrder(one) === value).length; return n || value === heap ? [{ value, label: names[value], count: n }] : [] })
  return {
    phone, box, t, lang, currency, zone, now, today, pictures, money,
    q, setQ, show, setPicked, heap, setHeap, all, rows, many, names, handed,
    pageKey: JSON.stringify([filters, pin?.rule.before]),
    out, outWorth: worth(out), outWorthText, owed, owedText, unpaid, parts, does, wants, under, credit, limits, selection, filters,
    whoUnder, stateRank, stateLabel, totalText, dueText, pays, otherLabel, viewOptions, heapOptions,
  }
}
