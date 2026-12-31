// Sits the exam in `till.json`: each sale is rung up by the engine and compared with what it has to come to.
import { bare } from '../../workspace/src/bare.ts'
import { Box } from '../../workspace/src/base/box.ts'
import { memorySource } from '../../workspace/src/base/browser.ts'
import type { Drawer, Held, Off, Order, PayWay } from '../../workspace/src/base/model.ts'
import { balance, trial } from '../../workspace/src/order-rules/book.ts'
import { newLine } from '../../workspace/src/order-rules/new.ts'
import { sumOf } from '../../workspace/src/order-rules/order.ts'
import { potFor } from '../../workspace/src/order-rules/pay.ts'
import { refused } from '../../workspace/src/people/refused.ts'
import { backing, giveBack, openDrawer, sell } from '../../workspace/src/till/acts.ts'
import type { Basket } from '../../workspace/src/till/basket.ts'
import { dayOf } from '../../workspace/src/till/drawer.ts'
import { changeOf, leftToPay, takeCash, takeOther, type Part } from '../../workspace/src/till/pay.ts'
import said from './till.json' with { type: 'json' }

type Ways = Partial<Record<PayWay, number>>
export interface SaleCase { n: number; what: string; till: number; lines: { price: number; count: number | string; tax: string; off?: Off }[]; off?: Off; onTop?: true; round?: number; currency?: string; who?: string
  pay: { way: PayWay; amount?: number; given?: number }[]; back?: { line: number; count: number }[][]
  expect: { total: number; tax: number; change: number; owes: number; round?: number; took: Ways; back?: { worth: number; ways: Ways }[] } }
export const exam = said as unknown as { sales: SaleCase[]; days: { till: number; sales: number; sold: number; tax: number; took: Ways; back: Ways; cash: number }[] }

/** A book that asks what every source asks before it writes. */
export function strict(held: Held): Box { const book = new Box(memorySource(), held); return new Box({ ...memorySource(), write: async (changes) => { const why = refused(book, changes); if (why) throw new Error(why); book.hear(changes) } }, held) }
export const house = (currency = 'GBP') => strict(bare({ name: 'Shop', currency }))
/** Several at once, and the book has them only when all of them are in it. */
const kept = async (box: Box) => { const { state } = await box.settled(); if (state !== 'saved') throw new Error(`Not in the book: ${JSON.stringify(box.saving)}`) }
export async function open(box: Box, till: string): Promise<Drawer> { const one = openDrawer(box, till, 10_000); if (typeof one === 'string') throw new Error(one); await kept(box); return one }
/** Rings one up, gives back what comes back, and says what is not as it has to be. */
export async function sit(one: SaleCase, box = house(one.currency), drawer?: Drawer): Promise<string[]> {
  const wrong: string[] = [], is = (what: string, got: unknown, want: unknown) => { if (JSON.stringify(got) !== JSON.stringify(want)) wrong.push(`${what}: ${JSON.stringify(got)} instead of ${JSON.stringify(want)}`) }
  box.patch('house', 'house', { till: { ...(one.round ? { round: one.round } : {}), names: ['Till 1', 'Till 2'] } })
  const at = box.one('drawer', (drawer ?? await open(box, `Till ${one.till}`)).id)!, lines = one.lines.map((line, n) => newLine({ words: `Thing ${n + 1}`, price: line.price, count: Number(line.count), ...(line.off ? { off: line.off } : {}) }, line.tax))
  const basket: Basket = { id: `sale-${one.n}`, lines, ...(one.off ? { off: one.off } : {}), ...(one.onTop ? {} : { taxIn: true }), ...(one.who ? { who: one.who } : {}) }, sum = sumOf(basket), parts: Part[] = []
  is('total', sum.all, one.expect.total); is('tax', sum.tax, one.expect.tax)
  let change = 0
  for (const each of one.pay) {
    const rest = leftToPay(sum.all, parts)
    if (each.way === 'cash') { const taken = takeCash(rest, each.given!, one.round); if (!taken) return [...wrong, 'the cash was not taken']; change += taken.change; parts.push(taken.part) }
    else { const part = takeOther(rest, each.way, each.amount); if (!part) return [...wrong, `the ${each.way} was not taken`]; parts.push(part) }
  }
  const sold = sell(box, basket, parts, at)
  if (typeof sold === 'string') return [...wrong, `not sold: ${sold}`]
  await kept(box)
  is('pressed again', sell(box, basket, parts, at), 'twice')
  const ways = (from: ReturnType<typeof entries>, dir: 'in' | 'back') => { const out: Ways = {}; for (const each of from) if (each.dir === dir) out[each.way] = (out[each.way] ?? 0) + each.amount + (each.round ?? 0); return Object.fromEntries(Object.entries(out).filter(([, n]) => n).sort(([a], [z]) => a.localeCompare(z))) }, entries = () => potFor(box, { order: sold.id })!.entries, sorted = (some: Ways) => Object.fromEntries(Object.entries(some).sort(([a], [z]) => a.localeCompare(z)))
  is('change', change, one.expect.change); is('change on the receipt', entries().reduce((n, each) => n + changeOf(each), 0), one.expect.change)
  is('taken', ways(entries(), 'in'), sorted(one.expect.took)); is('rounding', entries().reduce((n, each) => n + (each.round ?? 0), 0), one.expect.round ?? 0)
  for (const [n, some] of (one.back ?? []).entries()) {
    const had = new Set(entries().map((each) => each.id)), back = some.map(({ line, count }) => ({ line: lines[line]!.id, count })), want = one.expect.back![n]!
    is(`worth of return ${n + 1}`, backing(box, sold.id, back).worth, want.worth); is(`return ${n + 1}`, giveBack(box, sold.id, back, at), undefined)
    await kept(box)
    is(`given back ${n + 1}`, ways(entries().filter((each) => !had.has(each.id)), 'back'), sorted(want.ways))
  }
  const pot = potFor(box, { order: sold.id })!
  is('owes', pot.owes, one.expect.owes); is('nothing too much', pot.spare, 0); is('both sides of the book', trial(pot.book), 0); is('rounding in the book', balance(pot.book, 'rounding') + 0, -entries().reduce((n, each) => n + (each.dir === 'in' ? 1 : -1) * (each.round ?? 0), 0) + 0)
  const now: Order = box.one('order', sold.id)!; is('state', now.state, 'over')
  if (!drawer) is('in the drawer', dayOf(box, box.one('drawer', at.id)!).expected, 10_000 + (one.expect.took.cash ?? 0) - (one.expect.back ?? []).reduce((n, each) => n + (each.ways.cash ?? 0), 0))
  return wrong
}
