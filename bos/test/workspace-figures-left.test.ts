// @vitest-environment jsdom
// Beside a talk, on the card of a call, in the morning paper and over an evening live stands what is left to pay: never the whole of an invoice that is
// paid in part, never an order twice, and never euros as dollars. One customer, worked out by hand: of 200.00 they paid 150.00, two late invoices of one
// order come to 80.00, 30.00 is in euros, and 40.00 is from before. That is 170.00 and 30.00 euros.
import { act, createElement as h, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { ToastProvider, setLocale } from '@siso-blocks/ui'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { HOUSE } from '../workspace/src/bare.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Bill, Evening, Lang, Person, Row, Table, Thread, Turn } from '../workspace/src/base/model.ts'
import Calls from '../workspace/src/calls/calls.tsx'
import Live from '../workspace/src/evening/live.tsx'
import { WhoRest } from '../workspace/src/inbox/who.tsx'
import { ModulesContext } from '../workspace/src/modules.tsx'
import { owingOf, standsOf, sumsBy } from '../workspace/src/order-rules/index.ts'
import { newLine, newOrder } from '../workspace/src/order-rules/new.ts'
import { editionOf } from '../workspace/src/paper/edition.ts'
import { exact } from '../workspace/src/till/said.ts'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
const TODAY = '2026-06-16', at = (day: string, hour = 12) => Date.parse(`${day}T${String(hour).padStart(2, '0')}:00:00Z`), NOW = at(TODAY), base = { by: 'ann', at: at('2026-05-01') }
const ANN: Person = { id: 'ann', name: 'Ann', role: 'Owner', team: 'Shop', email: 'ann@shop.test', access: 'owner', presence: 'here' }
const TABLE: Table = { ...base, id: 'customers', name: 'Customers', one: 'Customer', icon: 'Users', order: 1, views: [], fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'phone', name: 'Phone', type: 'phone' }] }
const KAY: Row = { ...base, id: 'kay', table: 'customers', order: 1, made: 1, values: { name: 'Kay', phone: '+44 20 7946 0110' } }
const TALK: Thread = { id: 't', wire: 'whatsapp', who: { name: 'Kay', phone: '442079460110' }, row: 'kay', state: 'open', read: {}, at: NOW - 7_200_000, made: 1, heard: NOW - 7_200_000, since: NOW - 7_200_000 }
function boxOf(lang: Lang = 'en') {
  const box = new Box(memorySource(), { house: [{ ...HOUSE, lang, currency: 'USD', me: 'ann', book: { on: '2026-05-01', cash: 0, bank: 0 } }], person: [ANN], table: [TABLE], row: [KAY], thread: [TALK], turn: [{ id: 'w1', thread: 't', way: 'in', by: '', at: NOW - 7_200_000, words: 'Hello?', state: 'read' } as Turn] }); box.me = 'ann'
  const order = (id: string, count: number, price: number, more: object = {}) => box.put('order', newOrder(box, { id, number: id.toUpperCase(), who: 'Kay', row: 'kay', currency: 'USD', state: 'over', at: at('2026-05-10', 10), steps: [{ id: `${id}-1`, to: 'confirmed', by: 'ann', at: at('2026-05-10', 10) }, { id: `${id}-2`, to: 'over', by: 'ann', at: at('2026-05-10', 11) }], lines: [newLine({ id: `${id}-l`, words: 'Chair', count, price })], ...more }))
  const bill = (number: string, cents: number, due: string, more: Partial<Bill> = {}) => box.put('bill', { id: number, way: 'in', number, who: 'Kay', row: 'kay', lines: [{ id: `${number}-l`, words: 'Chair', count: 1, price: cents }], tax: '0', currency: 'USD', sent: '2026-05-10', due, state: 'sent', by: 'ann', at: at('2026-05-10', 12), ...more })
  bill('INV-1', 20_000, '2026-06-30'); box.put('payment', { id: 'p1', dir: 'in', way: 'transfer', for: 'part', amount: 15_000, currency: 'USD', bill: 'INV-1', on: '2026-05-20', by: 'ann', at: at('2026-05-20', 14) })
  order('o1', 1, 8_000); bill('INV-2', 4_000, '2026-06-01', { order: 'o1' }); bill('INV-3', 4_000, '2026-06-10', { order: 'o1' })
  bill('INV-4', 3_000, '2026-06-30', { currency: 'EUR' })
  box.put('openingDebt', { ...base, id: 'old-1', number: 'OB-1', who: 'Kay', row: 'kay', cents: 4_000, currency: 'USD', on: '2026-04-01', due: '2026-04-15', words: 'Carried forward' })
  return { box, order }
}
let root: Root | null = null, host: HTMLElement | null = null
beforeEach(() => { vi.useFakeTimers({ now: NOW, toFake: ['Date'] }) })
afterEach(() => { act(() => { root?.unmount() }); host?.remove(); root = null; host = null; vi.useRealTimers() })
async function draw(box: Box, lang: Lang, node: ReactNode): Promise<HTMLElement> {
  setLocale(lang); location.hash = ''; host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host)
  await act(async () => { root!.render(h(ToastProvider, null, h(BoxContext.Provider, { value: box }, h(ModulesContext.Provider, { value: [] }, node)))) })
  return host
}

describe('what is left to pay', () => {
  it('comes to the same, paper by paper and in one sum', () => {
    const { box } = boxOf(), papers = owingOf(box, 'kay', TODAY), stand = standsOf(box, TODAY).get('kay')!
    expect(sumsBy(papers)).toEqual(new Map([['USD', 17_000], ['EUR', 3_000]])); expect([stand.get('USD')!.now, stand.get('EUR')!.now]).toEqual([17_000, 3_000])
    expect(papers.map((one) => [one.number, one.left, one.late])).toEqual([['OB-1', 4_000, true], ['INV-2', 8_000, true], ['INV-1', 5_000, false], ['INV-4', 3_000, false]])
    expect(owingOf(box, undefined, TODAY)).toEqual([])
  })
  it.each(['en', 'vi'] as const)('stands beside the talk (%s)', async (lang) => {
    const { box } = boxOf(lang), el = await draw(box, lang, h(WhoRest, { thread: TALK })), rows = [...el.querySelectorAll('.ws-owes li')].map((one) => one.textContent ?? '')
    expect(rows).toHaveLength(4); expect(rows[0]).toContain(lang === 'en' ? 'From before' : 'Nợ cũ')
    expect(rows.join(' ')).toMatch(/(^|\D)50(\D|$)/); expect(rows.join(' ')).not.toMatch(/(^|\D)200(\D|$)/)
  })
  it.each(['en', 'vi'] as const)('stands on the card of a call, each money for itself (%s)', async (lang) => {
    const { box } = boxOf(lang), el = await draw(box, lang, h(Calls, { path: ['kay'] }))
    expect(el.textContent).toContain(`${exact(17_000, 'USD')} + ${exact(3_000, 'EUR')}`)
  })
  it('stands in the paper, as "Who owes" has it', () => {
    const { money } = editionOf(boxOf().box, NOW); expect([money?.owed, money?.late]).toEqual([17_000, 12_000])
  })
  it('of an evening live, what was sent back is not claimed any more', async () => {
    const { box, order } = boxOf(), one: Evening = { id: 'e1', name: 'Friday', state: 'over', shows: [], said: [], minutes: 30, most: 5, by: 'ann', at: at('2026-05-10') }
    box.put('evening', one); order('o9', 4, 5_000, { evening: { id: 'e1' }, back: [{ id: 'b1', by: 'ann', at: at('2026-05-12'), why: 'Damaged', lines: [{ line: 'o9-l', count: 1 }] }] })
    const el = await draw(box, 'en', h(Live, {}))
    expect(el.textContent).toContain('150'); expect(el.textContent).not.toContain('$200')
  })
})
