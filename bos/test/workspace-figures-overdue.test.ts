// What is overdue is one sum. 750 is past its day and 300 of it is on its way already, a transfer and what a carrier holds: then 450 is overdue, on the page about
// debts, on Home, on Today, in the morning message, on Money, and in the figures the server works out for a small book and for a big one.
// The big book needs Node's own SQLite and Today a page: the page is made here, as in `workspace-personal.test.ts`.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { act, createElement as h } from 'react'
import { createRoot } from 'react-dom/client'
import { ToastProvider, setLocale } from '@siso-blocks/ui'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { HOUSE } from '../workspace/src/bare.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { slim } from '../workspace/src/base/merge.ts'
import { KINDS, type Bill, type Held, type Kind, type Person, type Row, type Table } from '../workspace/src/base/model.ts'
import { SUMS } from '../workspace/src/daily/morning.ts'
import Customers from '../workspace/src/customers/customers.tsx'
import { comingOf, debtors, dueWhen, weekEnds } from '../workspace/src/debts/owed.ts'
import { shopMoneyOf } from '../workspace/src/home/today.ts'
import { ModulesContext, type Module } from '../workspace/src/modules.tsx'
import { LateCard } from '../workspace/src/money/card.tsx'
import { Bills } from '../workspace/src/money/list.tsx'
import { newLine, newOrder } from '../workspace/src/order-rules/new.ts'
import { owedOf } from '../workspace/src/order-rules/pay.ts'
import { createBigOverview } from '../workspace/src/server/big-overview.ts'
import type { BigTables } from '../workspace/src/server/big-tables.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { overview } from '../workspace/src/server/overview.ts'
import type { Written } from '../workspace/src/server/sql.ts'
import { owedLate } from '../workspace/src/today/board.ts'
import Today from '../workspace/src/today/today.tsx'

await vi.hoisted(async () => { const { builtinEnvironments } = await import('vitest/runtime'); await builtinEnvironments.jsdom.setup(globalThis, {}) })
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
const TODAY = '2026-06-16', at = (day: string, hour = 12) => Date.parse(`${day}T${String(hour).padStart(2, '0')}:00:00Z`), NOW = at(TODAY), base = { by: 'ann', at: at('2026-05-01') }
const ANN: Person = { id: 'ann', name: 'Ann', role: 'Owner', team: 'Shop', email: 'ann@shop.test', access: 'owner' }
const CUSTOMERS: Table = { ...base, id: 'customers', name: 'Customers', one: 'Customer', icon: 'Users', order: 1, views: [], fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'phone', name: 'Phone', type: 'phone' }] }
const row = (id: string, name: string): Row => ({ ...base, id, table: 'customers', order: 1, made: 1, values: { name } })
const over = (box: Box, id: string, who: string, cents: number) => box.put('order', newOrder(box, { id, number: id, who, row: who.toLowerCase(), currency: 'EUR', state: 'over', at: at('2026-05-20', 10), steps: [{ id: `${id}-1`, to: 'confirmed', by: 'ann', at: at('2026-05-20', 10) }, { id: `${id}-2`, to: 'over', by: 'ann', at: at('2026-05-20', 11) }], lines: [newLine({ id: `${id}-l`, words: 'Chair', count: 1, price: cents })] }))
const asked = (id: string, order: string, who: string, cents: number, due: string): Bill => ({ id, way: 'in', number: id, order, who, row: who.toLowerCase(), lines: [{ id: `${id}-l`, words: 'Chair', count: 1, price: cents }], tax: '0', currency: 'EUR', sent: '2026-05-20', due, state: 'sent', by: 'ann', at: at('2026-05-20', 11) })

/** Kay owes 700 on an order with an invoice, Lee 50 on one without, both past their day, and Mo 90 that is not due yet. */
function shop(): Box {
  const box = new Box(memorySource(), { house: [{ ...HOUSE, zone: 'UTC', currency: 'EUR', me: 'ann', days: 14, book: { on: '2026-05-01', cash: 0, bank: 0 } }], person: [ANN], table: [CUSTOMERS], row: [row('kay', 'Kay'), row('lee', 'Lee'), row('mo', 'Mo')] })
  box.me = 'ann'
  over(box, 'o1', 'Kay', 70_000); box.put('bill', asked('b1', 'o1', 'Kay', 70_000, '2026-06-03')); over(box, 'o2', 'Lee', 5_000); over(box, 'o3', 'Mo', 9_000); box.put('bill', asked('b3', 'o3', 'Mo', 9_000, '2026-07-20'))
  return box
}
const sets = (box: Box, id: string, how: 'transfer' | 'carrier', cents: number, on: { order?: string; bill?: string; opening?: string }) => box.put('transit', { id, how, cents, currency: 'EUR', ...on, on: '2026-06-15', by: 'ann', at: at('2026-06-15') })

const partsOf = (top: Element) => [...top.querySelectorAll('.num-band-keys button')].map((one) => one.textContent)
const undo: (() => unknown)[] = []
afterEach(async () => { for (const one of undo.splice(0).reverse()) await one() })
/** What the server says of the same things out of a big book, which it keeps and does not count anew. */
async function bigSays(box: Box) {
  const folder = mkdtempSync(join(tmpdir(), 'overdue-')); undo.push(() => rmSync(folder, { recursive: true, force: true }))
  const keep = sqliteKeep(folder), big = keep.big as BigTables; undo.push(() => keep.close?.())
  const puts = KINDS.flatMap((of) => box.all(of).map((one) => ({ of, one: JSON.parse(JSON.stringify(one)) as { id: string } })))
  await keep.write(puts.map(({ of, one }, n) => ({ n: n + 1, id: `c${n}`, of, item: one.id, by: 'ann', at: n + 1, ...slim(null, one as never), whole: one })) as unknown as Written[])
  await big.ready()
  const isBig = (of: Kind) => ['order', 'bill', 'payment', 'row'].includes(of), world = { one: (of: Kind, id: string) => (isBig(of) ? big.one(of as 'order', id) : box.one(of, id)), all: (of: Kind) => (isBig(of) ? big.allOf(of as 'order') : box.all(of)), hasStaged: () => false } as unknown as Box
  const summaries = createBigOverview(big); await summaries.build(world, () => true)
  const said = summaries.read({ box: world, here: world, me: ANN, as: undefined, shut: false, at: puts.length, now: NOW, smallHeld: Object.fromEntries(KINDS.filter((of) => !isBig(of)).map((of) => [of, box.all(of)])) as Held, orderCount: box.all('order').length } as Parameters<typeof summaries.read>[0])
  if (!said || said === 'soon') throw new Error('The big book did not answer'); return said.owed
}
const whole = (box: Box) => Object.fromEntries(KINDS.map((of) => [of, box.all(of)])) as Held
/** The same question, asked in every place. */
async function everywhere(box: Box) {
  const page = debtors(box, TODAY).reduce((n, one) => n + one.over, 0), today = owedLate(box, 'EUR', TODAY), morning = SUMS.late(box, NOW), small = overview(whole(box), NOW)!.owed, big = await bigSays(box), home = shopMoneyOf(box, NOW).find((one) => one.id === 'owed')!, money = comingOf(box, 'EUR', TODAY)
  return { cents: { page, money: money.late, home: home.cents, today: today.cents, morning: morning.cents, small: small.cents, big: big.cents }, papers: { today: today.bills, morning: morning.many, small: small.bills, big: big.bills }, who: { today: today.who, small: small.who, big: big.who }, by: today.by }
}
const all = (cents: number, papers: number, who: number, by: string[]) => ({ cents: { page: cents, money: cents, home: cents, today: cents, morning: cents, small: cents, big: cents }, papers: { today: papers, morning: papers, small: papers, big: papers }, who: { today: who, small: who, big: who }, by })

async function draw(box: Box, node: ReturnType<typeof h>) {
  setLocale('en'); const host = document.body.appendChild(document.createElement('div')), root = createRoot(host); undo.push(async () => { await act(async () => root.unmount()); host.remove() })
  await act(async () => { root.render(h(ToastProvider, null, h(BoxContext.Provider, { value: box }, h(ModulesContext.Provider, { value: [{ id: 'debts' }, { id: 'money' }] as Module[] }, node)))) })
  return host
}

describe('what is overdue is one sum in every place', () => {
  it('is 750 while nothing is on its way, and 450 as soon as 300 of it is', async () => {
    const box = shop(); expect(await everywhere(box)).toEqual(all(75_000, 2, 2, ['Kay', 'Lee']))
    sets(box, 't1', 'transfer', 20_000, { bill: 'b1' }); sets(box, 't2', 'carrier', 10_000, { order: 'o1' })
    expect(await everywhere(box)).toEqual(all(45_000, 2, 2, ['Kay', 'Lee'])); expect(owedOf(box, 'EUR', TODAY).total, 'it is owed all the same').toBe(84_000)
  })
  it('says nothing of somebody all of whose money is on its way, and is right again when it does not come', async () => {
    const box = shop(); sets(box, 't1', 'carrier', 5_000, { order: 'o2' }); expect(await everywhere(box)).toEqual(all(70_000, 1, 1, ['Kay']))
    box.patch('transit', 't1', { off: { by: 'ann', at: NOW, why: 'It came back' } }); expect(await everywhere(box)).toEqual(all(75_000, 2, 2, ['Kay', 'Lee']))
  })
  it('has an old debt in it that was written down as a sum, less what is on its way for it', async () => {
    const box = shop(); for (const [id, who] of [['ob1', 'Kay'], ['ob2', 'Nia']] as const) box.put('openingDebt', { id, number: id, who, ...(who === 'Kay' ? { row: 'kay' } : {}), cents: 10_000, currency: 'EUR', on: '2026-04-01', due: '2026-04-15', words: 'From before', by: 'ann', at: at('2026-05-01') })
    sets(box, 't1', 'transfer', 4_000, { opening: 'ob2' }); expect(await everywhere(box)).toEqual(all(91_000, 4, 3, ['Kay', 'Nia', 'Lee']))
  })
  it('stands so on the card and on Money, where what is sent already has its own part', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: NOW }); undo.push(() => vi.useRealTimers())
    const box = shop(), card = await draw(box, h(LateCard)), money = await draw(box, h(Bills, {})); expect(card.textContent).toContain('750'); expect(money.querySelector('.ws-top')!.textContent).toContain('Late€750.00')
    await act(async () => { sets(box, 't1', 'transfer', 20_000, { bill: 'b1' }); sets(box, 't2', 'carrier', 10_000, { order: 'o1' }) })
    const top = money.querySelector('.ws-top')!; expect(card.textContent).toContain('450'); expect(card.textContent).not.toContain('750')
    expect(top.querySelector('.num-band-amount')!.textContent, 'still to come in all').toBe('€840.00'); expect(top.textContent, '"on its way" is only what was sent').not.toContain('on its way'); expect(partsOf(top)).toEqual(['Late€450.00', 'Due this week€0.00', 'Later€90.00', 'Sent already€300.00'])
  })
  it('says on Money and on Customers what "Who owes" says, with old debts, late, not late and without an agreed day', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: NOW }); undo.push(() => vi.useRealTimers())
    const box = shop(), old = (id: string, who: string, cents: number, due?: string) => box.put('openingDebt', { id, number: id, who, row: who.toLowerCase(), cents, currency: 'EUR', on: '2026-04-01', ...(due ? { due } : {}), words: 'From before', by: 'ann', at: at('2026-05-01') })
    old('ob1', 'Kay', 10_000, '2026-04-15'); old('ob2', 'Lee', 6_000); old('ob3', 'Mo', 2_000, '2026-06-20'); old('ob4', 'Mo', 1_000, '2026-06-23'); sets(box, 't1', 'transfer', 4_000, { opening: 'ob1' })
    const { pieces, ...cut } = comingOf(box, 'EUR', TODAY, weekEnds(TODAY)), who = debtors(box, TODAY), said = dueWhen(who, 'EUR', TODAY)
    expect(cut).toEqual({ total: 103_000, late: 81_000, soon: 2_000, later: 10_000, undated: 6_000, sent: 4_000 }); expect(pieces.reduce((n, one) => n + one.owes, 0)).toBe(cut.total); expect([said.late, said.week, said.later, said.undated, who.reduce((n, one) => n + one.owes, 0) + cut.sent], 'Tuesday next is within seven days, and not this week').toEqual([cut.late, cut.soon, cut.later, cut.undated, cut.total])
    const top = (await draw(box, h(Bills, {}))).querySelector('.ws-top')!, stat = [...(await draw(box, h(Customers, { path: [] }))).querySelectorAll('.ws-cust-stat')].map((one) => one.textContent).join(' ')
    expect(top.querySelector('.num-band-amount')!.textContent).toBe('€1,030.00'); expect(partsOf(top)).toEqual(['Late€810.00', 'Due this week€20.00', 'Later€100.00', 'No day agreed€60.00', 'Sent already€40.00'])
    expect(stat).toContain('€990.00'); expect(stat).toContain('€810.00'); expect(stat).toContain('€40.00')
  })
  it('ends "this week" on the Sunday, on a Sunday too', () => { expect(['2026-06-15', '2026-06-16', '2026-06-20', '2026-06-21', '2026-06-22'].map(weekEnds)).toEqual(['2026-06-21', '2026-06-21', '2026-06-21', '2026-06-21', '2026-06-28']) })
  it('follows on Today while the page stands open: money that is sent, one that does not come, and an old debt written down', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: NOW }); undo.push(() => vi.useRealTimers())
    const box = shop(), page = await draw(box, h(Today)), says = () => page.querySelector('.ws-today-figures')!.textContent; expect(says()).toContain('750')
    await act(async () => { sets(box, 't1', 'transfer', 20_000, { bill: 'b1' }); sets(box, 't2', 'carrier', 10_000, { order: 'o1' }) }); expect(says()).toContain('450'); expect(says()).not.toContain('750')
    await act(async () => { box.patch('transit', 't2', { off: { by: 'ann', at: NOW, why: 'It came back' } }) }); expect(says()).toContain('550')
    await act(async () => { box.put('openingDebt', { id: 'ob1', number: 'ob1', who: 'Nia', cents: 10_000, currency: 'EUR', on: '2026-04-01', due: '2026-04-15', words: 'From before', by: 'ann', at: at('2026-05-01') }) }); expect(says()).toContain('650')
  })
})
