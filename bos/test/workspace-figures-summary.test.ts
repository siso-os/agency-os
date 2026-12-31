// @vitest-environment jsdom
// Two summaries people read before anything else. On Money the oldest overdue bill and the receipts nobody has are two facts on two lines, each with a press
// of its own, and a bill that is late is never called the next one. On Products "in stock" is one count: in the line under the figure and on the button.
import { act, createElement as h, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { formatNumber } from '@siso-blocks/bos/ui'
import { ToastProvider, setLocale } from '@siso-blocks/ui'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Bill, Held, Kinds, Lang, Role } from '../workspace/src/base/model.ts'
import Products from '../workspace/src/goods/goods.tsx'
import { thingsOf } from '../workspace/src/goods/list.ts'
import { setLeft } from '../workspace/src/goods/use.ts'
import { ModulesContext } from '../workspace/src/modules.tsx'
import { Bills } from '../workspace/src/money/list.tsx'
import { draftOf } from '../workspace/src/roles/ready.ts'
import { shop } from '../workspace/src/sample/shop/open.ts'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
const NOW = Date.parse('2026-12-30T06:57:00Z'), TODAY = '2026-12-30', zoneWas = process.env.TZ
const held = {} as Record<Lang, Held>
beforeAll(async () => { process.env.TZ = 'UTC'; for (const lang of ['en', 'vi'] as const) held[lang] = await shop({ now: NOW, house: { lang, currency: 'USD' } }) as Held; return () => { process.env.TZ = zoneWas } })

let root: Root | null = null, host: HTMLElement | null = null
afterEach(() => { act(() => { root?.unmount() }); host?.remove(); root = null; host = null; vi.useRealTimers() })
const boxOf = (lang: Lang) => { setLocale(lang); return new Box(memorySource(), structuredClone(held[lang])) }
async function draw(box: Box, lang: Lang, node: ReactNode): Promise<HTMLElement> {
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] }); setLocale(lang); location.hash = ''; host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host)
  await act(async () => { root!.render(h(ToastProvider, null, h(BoxContext.Provider, { value: box }, h(ModulesContext.Provider, { value: [] }, node)))) })
  return host
}
const numberIn = (words: string | null | undefined) => Number((words ?? '').replace(/\D/g, ''))
const toPay = (box: Box) => box.all('bill').filter((one) => one.way === 'out' && one.state === 'sent' && one.currency === 'USD')

const MONEY = { en: { late: 'Oldest overdue bill', next: 'Next bill', lacks: 'Missing receipts' }, vi: { late: 'Khoản quá hạn lâu nhất', next: 'Khoản đến hạn sớm nhất', lacks: 'Thiếu chứng từ' } } as const
describe.each(['en', 'vi'] as const)('what Money says first (%s)', (lang) => {
  const says = MONEY[lang]
  it('has the oldest overdue bill and the missing receipts apart, and each opens what it is about', async () => {
    const box = boxOf(lang), oldest = toPay(box).sort((a, z) => a.due.localeCompare(z.due))[0]!, el = await draw(box, lang, h(Bills, {}))
    expect(oldest.due < TODAY).toBe(true)
    const [due, receipts] = [...el.querySelectorAll<HTMLElement>('.ws-top p > :is(a, button)')]
    expect(due?.textContent).toContain(`${says.late} · ${oldest.who} · `); expect(due?.getAttribute('href')).toContain(oldest.id); expect(due?.textContent).not.toContain('$')
    expect(receipts?.textContent).toMatch(new RegExp(`^${says.lacks} · \\D*[\\d.,]+\\D*$`))
    await act(async () => { receipts!.click() }); expect(el.querySelector('[data-active], .kit-dt-row')).not.toBeNull(); expect(el.textContent).toContain(lang === 'en' ? 'Receipt missing' : 'Thiếu chứng từ')
  })
  it('calls a bill the next one only while its day is still to come', async () => {
    const box = boxOf(lang); for (const one of toPay(box)) if (one.due < TODAY) box.put('bill', { ...one, due: '2027-01-02' } as Bill)
    const el = await draw(box, lang, h(Bills, {})), first = el.querySelector('.ws-top p > a')?.textContent
    expect(first).toContain(`${says.next} · `); expect(el.querySelector('.ws-top')?.textContent).not.toContain(says.late)
  })
  it.each(['books', 'own bills'] as const)('says no sum at all to somebody who sees a part of it, only who has it: %s', async (kind) => {
    const box = boxOf(lang), who = box.all('person').find((one) => one.access === 'member' && !one.agent)!, books = draftOf(box, 'books', lang === 'vi')
    const role: Role = { ...books, ...(kind === 'books' ? {} : { parts: { ...books.parts, orders: { sees: 'all' }, bills: { sees: 'own' } } }), id: 'part', order: 1, by: box.me, at: 1 }
    box.put('role', role); box.patch('person', who.id, { roles: ['part'] }); const head = (await draw(box, lang, h(Bills, {}))).querySelector('.ws-top')!; expect(head.textContent, 'the owner reads them').toMatch(/\d/); act(() => { root!.unmount() }); host!.remove()
    box.me = who.id; const top = (await draw(box, lang, h(Bills, {}))).querySelector('.ws-top')!
    expect(top.querySelector('strong')!.textContent).toBe('—'); expect(top.textContent).not.toMatch(/\d/); expect(top.querySelectorAll('p, li, figure')).toHaveLength(0); expect(top.textContent!.length).toBeGreaterThan(8)
  })
})

describe.each(['en', 'vi'] as const)('what Products says first (%s)', (lang) => {
  it('has one count for what is in stock, and says why the others cannot be sold', async () => {
    const box = boxOf(lang), all = thingsOf(box, TODAY), here = all.filter((one) => (one.level ?? 0) > 0).length, el = await draw(box, lang, h(Products, { path: [] }))
    const words = lang === 'en' ? /^[\d.,]+ in stock$/i : /^[\d.,]+ trong kho$/i
    const said = [...el.querySelectorAll('.ws-top li')].map((one) => one.textContent ?? '').filter((one) => words.test(one)); expect(said).toHaveLength(1)
    const button = [...el.querySelectorAll('.gd-views :is(button, [role="radio"], label)')].map((one) => one.textContent ?? '').find((one) => one.startsWith(lang === 'en' ? 'In stock' : 'Trong kho'))
    expect([numberIn(said[0]), numberIn(button)]).toEqual([here, here]); expect(all.some((one) => one.state === 'low')).toBe(true)
    // 426 can be sold, 6 are gone and 1 has no price: every product is in one of the three.
    const top = el.querySelector('.ws-top')!, sold = numberIn(top.querySelector('strong')?.textContent), out = all.filter((one) => one.state === 'out').length, unpriced = all.filter((one) => one.state !== 'out' && one.price === undefined).length
    expect(sold + out + unpriced).toBe(all.length); expect(unpriced > 0).toBe(true); expect(top.querySelector('p')?.textContent).toContain(formatNumber(unpriced)); expect(top.querySelector('p')?.textContent).toContain(formatNumber(out))
  })
  it('says the filters find nothing, not that "All" does', async () => {
    const box = boxOf(lang), el = await draw(box, lang, h(Products, { path: [] })); await act(async () => { setLeft({ view: 'all', words: '', picks: { brand: ['nobody makes this'] } }) })
    expect(el.textContent).toContain(lang === 'en' ? 'Nothing matches these filters' : 'Không có sản phẩm nào khớp bộ lọc'); expect(el.textContent).not.toMatch(/“(All|Tất cả)”/)
    await act(async () => { setLeft({ view: 'all', picks: {} }) }); expect(el.textContent).not.toContain(lang === 'en' ? 'Nothing matches' : 'khớp bộ lọc')
  })
})

describe.each(['en', 'vi'] as const)('an invoice whose money is here (%s)', (lang) => {
  it('reads as paid in Money while the other one of its order still waits', async () => {
    const box = boxOf(lang), by = { by: box.me, at: NOW - 40 * 86_400_000 }, bill = (id: string, due: string) => box.put('bill', { ...by, id, way: 'in', number: id, who: 'Two Parts', order: 'two', lines: [{ id: `${id}-l`, words: 'Table', count: 1, price: 50_000 }], tax: '0', currency: 'USD', sent: '2026-11-20', due, state: 'sent' } as Bill)
    box.put('order', { ...by, id: 'two', number: 'TWO', who: 'Two Parts', lines: [{ id: 'l', words: 'Table', count: 1, price: 100_000, tax: '0' }], currency: 'USD', state: 'over' } as Kinds['order']); bill('TWO-1', '2026-12-01'); bill('TWO-2', '2026-12-05')
    box.put('payment', { ...by, id: 'two-p', dir: 'in', way: 'transfer', for: 'part', amount: 50_000, currency: 'USD', order: 'two', bill: 'TWO-1', on: '2026-12-01' } as Kinds['payment'])
    const el = await draw(box, lang, h(Bills, {})), find = el.querySelector<HTMLInputElement>('.ws-work-line input')!
    await act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(find, 'Two Parts'); find.dispatchEvent(new Event('input', { bubbles: true })) })
    const row = (number: string) => [...el.querySelectorAll('.kit-dt-row')].find((one) => one.textContent?.includes(number))!
    expect(row('TWO-1').textContent).toContain(lang === 'en' ? 'Paid' : 'Đã trả'); expect(row('TWO-1').querySelector('.text-crit')).toBeNull(); expect(row('TWO-2').querySelector('.text-crit')).not.toBeNull()
    expect(numberIn(row('TWO-1').querySelector('.ws-money-sum')?.textContent)).toBe(50_000); expect(numberIn(row('TWO-2').querySelector('.ws-money-sum')?.textContent)).toBe(50_000)
  })
})
