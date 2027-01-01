// @vitest-environment jsdom
// A figure says what it is, and every place that shows it says the same: what an order comes to beside whether it is paid, and what a customer owes now
// beside what they ordered and have not paid yet. Read off the drawn pages of the sample shop, with one order from the web that is paid (PAID) and one of a trade customer that is not paid and not out (OPEN).
import { act, createElement as h, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { ToastProvider, setLocale } from '@siso-blocks/ui'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Bill, Held, Lang, Order } from '../workspace/src/base/model.ts'
import { ModulesContext } from '../workspace/src/modules.tsx'
import { List as OrdersList } from '../workspace/src/orders/list.tsx'
import Customers from '../workspace/src/customers/customers.tsx'
import { PickBuyer } from '../workspace/src/customers/pick.tsx'
import { Owes } from '../workspace/src/customers/owes.tsx'
import { awayOf, onTheWay } from '../workspace/src/debts/way.ts'
import { owedOf, tillOf } from '../workspace/src/order-rules/pay.ts'
import { owedNetOf, standOfOrders, standsOf } from '../workspace/src/order-rules/stands.ts'
import { seesOf } from '../workspace/src/roles/sees.ts'
import { shop } from '../workspace/src/sample/shop/open.ts'
import { exact } from '../workspace/src/till/said.ts'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
// The sample shop is made from the clock, the zone and its goods. The complaint was about two orders of it, W1530 and T1520 that day: they are looked for
// by what they are, so another product in the shop does not lose them.
const NOW = Date.parse('2026-12-30T06:57:00Z'), TODAY = '2026-12-30', zoneWas = process.env.TZ
const held = {} as Record<Lang, Held>
beforeAll(async () => { process.env.TZ = 'UTC'; for (const lang of ['en', 'vi'] as const) held[lang] = await shop({ now: NOW, house: { lang, currency: 'USD' } }) as Held; return () => { process.env.TZ = zoneWas } })

let root: Root | null = null, host: HTMLElement | null = null
afterEach(() => { act(() => { root?.unmount() }); host?.remove(); root = null; host = null; vi.useRealTimers() })
const boxOf = (lang: Lang) => { setLocale(lang); return new Box(memorySource(), structuredClone(held[lang])) }
async function draw(box: Box, lang: Lang, node: ReactNode): Promise<HTMLElement> {
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] }); setLocale(lang); location.hash = ''
  act(() => { root?.unmount() }); host?.remove()
  host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host)
  await act(async () => { root!.render(h(ToastProvider, null, h(BoxContext.Provider, { value: box }, h(ModulesContext.Provider, { value: [] }, node)))) })
  return host
}
async function type(el: HTMLElement, value: string, field = 'input') {
  const input = el.querySelector<HTMLInputElement>(field)!
  await act(async () => { input.focus(); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value); input.dispatchEvent(new Event('input', { bubbles: true })); await new Promise((ok) => setTimeout(ok, 400)) })
}
type Kind = 'PAID' | 'OPEN'
const orderThat = (box: Box, kind: Kind): Order => {
  const till = tillOf(box), owed = owedOf(box, 'USD', TODAY), all = box.all('order').filter((one) => one.currency === 'USD' && one.row).sort((a, z) => z.at - a.at), of = (row: string) => all.filter((one) => one.row === row && one.state !== 'draft' && one.state !== 'cancelled' && till.order(one).owes > 0)
  const one = all.find((each) => { const pot = till.order(each); return kind === 'PAID' ? each.number.startsWith('W') && each.state === 'over' && pot.worth > 0 && pot.owes === 0
    // Not out, nothing asked for it, and the only thing its customer has to pay.
    : each.number.startsWith('T') && (each.state === 'confirmed' || each.state === 'ready') && pot.owes > 0 && pot.owes === pot.worth && !pot.bills?.length && !owed.byRow.get(each.row!)?.owes && of(each.row!).length === 1 })
  if (!one) throw new Error(`no order is ${kind} in the sample shop`); return one
}
const rowWith = (el: HTMLElement, words: string) => [...el.querySelectorAll<HTMLElement>('article.kit-thing, tr, [role="row"], li, [role="option"]')].filter((one) => one.textContent?.includes(words)).at(-1)

const SAYS = {
  en: { total: 'Total', wrong: 'To pay', paid: 'Paid', toPay: 'to pay', now: 'owed now', ahead: 'ordered, not paid yet' },
  vi: { total: 'Tổng', wrong: 'Phải trả', paid: 'Đã thu đủ', toPay: 'còn phải thu', now: 'đang nợ', ahead: 'đã đặt, chưa trả' },
} as const

describe.each(['en', 'vi'] as const)('the order list (%s)', (lang) => {
  const says = SAYS[lang]
  it('one that is paid is said to be, under what it comes to', async () => {
    const box = boxOf(lang), order = orderThat(box, 'PAID'), pot = tillOf(box).order(order)
    expect([pot.worth > 0, pot.owes]).toEqual([true, 0])
    const el = await draw(box, lang, h(OrdersList, {})); await type(el, order.number)
    const heads = [...el.querySelectorAll('.ws-sale-sum .sr-only, th, [role="columnheader"]')].map((one) => one.textContent?.trim())
    expect(heads).toContain(says.total); expect(heads).not.toContain(says.wrong)
    const row = rowWith(el, order.number)!
    expect(row.textContent).toContain(exact(pot.worth, 'USD')); expect(row.querySelector('[data-pays]')?.textContent).toBe(says.paid)
  })
  it('one that is not paid says how much is to pay', async () => {
    const box = boxOf(lang), order = orderThat(box, 'OPEN'), pot = tillOf(box).order(order), el = await draw(box, lang, h(OrdersList, {})); await type(el, order.number)
    expect(pot.owes).toBeGreaterThan(0)
    const said = rowWith(el, order.number)!.querySelector('[data-pays]')?.textContent ?? ''
    expect(rowWith(el, order.number)!.textContent).toContain(exact(pot.worth, 'USD'))
    expect(said).toBe(pot.owes === pot.worth ? says.toPay : exact(pot.owes, 'USD') + ' ' + says.toPay)
  })
})

/** The facts one place shows, by their name: every sum beside its own words. */
const factsIn = (el: Element | null | undefined) => Object.fromEntries([...(el?.querySelectorAll('[data-owes]') ?? [])].map((one) => [one.getAttribute('data-owes')!, one.textContent ?? '']))

async function customerFacts(list: HTMLElement, who: string) {
  const row = rowWith(list, who)!
  const name = row.querySelector<HTMLAnchorElement>('.kit-thing-name')!
  await act(async () => name.click())
  const beside = document.querySelector('.ws-look-person')
  expect(beside?.textContent).toBeTruthy()
  return factsIn(beside)
}

describe.each(['en', 'vi'] as const)('what the customer of an open order owes (%s)', (lang) => {
  const says = SAYS[lang]
  it('is the same two facts in the list, on their page and in the picker', async () => {
    const box = boxOf(lang), order = orderThat(box, 'OPEN'), sum = exact(tillOf(box).order(order).owes, 'USD')
    expect(owedOf(box, 'USD', TODAY).byRow.get(order.row!)?.owes ?? 0).toBe(0)
    const seen: Record<string, Record<string, string>> = {}
    const list = await draw(box, lang, h(Customers, { path: [] })); await type(list, order.who, '.ws-cust-part input')
    seen.list = await customerFacts(list, order.who)
    seen.page = factsIn(await draw(box, lang, h(Customers, { path: [order.row!] })))
    const pick = await draw(box, lang, h(PickBuyer, { onTake: () => {} })); await type(pick, order.who)
    seen.picker = factsIn(rowWith(document.body, order.who))
    for (const [where, facts] of Object.entries(seen)) { expect(facts.ahead?.toLowerCase(), where).toContain(says.ahead); expect(facts.ahead, where).toContain(sum) }
    // Where there is room it is also said that nothing is owed now; nowhere is the order called a debt.
    expect(seen.page.now).toContain(exact(0, 'USD')); expect([seen.list.now, seen.picker.now]).toEqual([undefined, undefined])
  })
  it('once its invoice is out it is owed now, once, and no longer ahead', async () => {
    const box = boxOf(lang), order = orderThat(box, 'OPEN'), owes = tillOf(box).order(order).owes
    const said = async () => { const list = await draw(box, lang, h(Customers, { path: [] })); await type(list, order.who, '.ws-cust-part input'); return await customerFacts(list, order.who) }
    box.put('bill', { id: 'b-open', way: 'in', number: 'INV-OPEN', order: order.id, who: order.who, row: order.row, lines: order.lines.map(({ id, words, count, price }) => ({ id, words, count, price })), tax: '0', currency: 'USD', sent: TODAY, due: '2027-01-13', state: 'sent', by: 'nora', at: NOW } as Bill)
    const facts = await said()
    expect(facts.now).toContain(exact(owes, 'USD')); expect(facts.ahead).toBeUndefined()
    expect(owedOf(box, 'USD', TODAY).byRow.get(order.row!)?.owes).toBe(owes)
  })
})

describe('the rule itself, over the whole sample shop', () => {
  it('counts every order that is not paid once: owed now or ahead, never both, never neither', () => {
    const box = boxOf('en'), stands = standsOf(box, TODAY), till = tillOf(box), away = awayOf(box, onTheWay(box, TODAY, till))
    for (const [row, one] of owedOf(box, 'USD', TODAY, { till, away }).byRow) { const mine = stands.get(row)!.get('USD')!; expect(mine.now - mine.old).toBe(one.owes) }
    const ahead = new Map<string, number>()
    for (const one of box.all('order')) if (one.row && (one.state === 'confirmed' || one.state === 'ready')) { const pot = till.order(one); if (pot.owes && !pot.bills.some((bill) => bill.state !== 'draft')) ahead.set(one.row, (ahead.get(one.row) ?? 0) + pot.owes) }
    expect(ahead.size).toBeGreaterThan(0)
    expect(new Map([...stands].flatMap(([row, all]) => { const n = all.get('USD')?.ahead; return n ? [[row, n] as const] : [] }))).toEqual(ahead)
  })
  it('never adds one currency to another', () => {
    const box = boxOf('en'), order = orderThat(box, 'OPEN'), was = tillOf(box).order(order).owes
    box.put('order', { ...order, id: 'o-eur', number: 'T9001', currency: 'EUR' })
    const mine = standsOf(box, TODAY).get(order.row!)!
    expect([mine.get('USD')?.ahead, mine.get('EUR')?.ahead]).toEqual([was, was])
  })
  it('says a dash only to somebody who may not see all of it', async () => {
    const box = boxOf('en'), some = box.all('person').find((one) => seesOf(box, one, ['order', 'bill', 'payment']) !== 'all' && one.access !== 'guest' && !one.agent)
    expect(some, 'somebody in the sample shop does not see all the money').toBeDefined()
    box.me = some!.id
    const el = await draw(box, 'en', h(Owes, { stands: new Map([['USD', { now: 100, old: 0, late: 0, ahead: 0 }]]) }))
    expect(factsIn(el)).toEqual({ unknown: '–Not known to you' })
  })
})

describe('the top of Orders', () => {
  // The rule in figures, over the same sample shop: money a carrier holds for us, or a transfer on its way, is not owed any more.
  it('owes what is left once the money on its way is taken off, and the two are the whole again', () => {
    const box = boxOf('en'), till = tillOf(box), ofOrders = (all: ReturnType<typeof owedOf>) => standOfOrders(box, 'USD', all, till).now
    const whole = ofOrders(owedOf(box, 'USD', TODAY, { till })), owed = ofOrders(owedNetOf(box, 'USD', TODAY, till))
    // Counted from the records themselves, not by the rule: each transfer and each parcel's money still to come, for an order that is owed now.
    const due = new Set(owedOf(box, 'USD', TODAY, { till }).pieces.flatMap((one) => (one.pot.order ? [one.pot.order.id] : [])))
    const orderOf = (one: { order?: string; bill?: string }) => one.order ?? (one.bill ? box.one('bill', one.bill)?.order : undefined)
    const coming = onTheWay(box, TODAY, till).filter((one) => due.has(orderOf(one.transit) ?? '')).reduce((n, one) => n + one.left, 0)
    expect({ owed, coming, whole }).toEqual({ owed: 39_906_855, coming: 14_748_310, whole: 54_655_165 })
    expect(owed + coming).toBe(whole)
  })
  it.each(['en', 'vi'] as const)('says what is owed now and what is ordered and not paid, each under its own words (%s)', async (lang) => {
    const box = boxOf(lang), till = tillOf(box), all = owedNetOf(box, 'USD', TODAY, till), whole = standOfOrders(box, 'USD', all, till), facts = factsIn(await draw(box, lang, h(OrdersList, {})))
    expect(whole.now).toBe(all.pieces.reduce((n, one) => (one.pot.order ? n + one.owes : n), 0)); expect(whole.now).toBeGreaterThan(0); expect(whole.ahead).toBeGreaterThan(0)
    expect(facts.now).toContain(exact(whole.now, 'USD')); expect(facts.now?.toLowerCase()).toContain(lang === 'en' ? 'owed now on orders' : 'đang nợ theo đơn hàng')
    expect(facts.ahead).toContain(exact(whole.ahead, 'USD')); expect(facts.ahead?.toLowerCase()).toContain(SAYS[lang].ahead)
  })
})
