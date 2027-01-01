// @vitest-environment jsdom
// Somebody rings and says a name. The field for it is the first thing on Customers, under it stands only who was found, and a name opens their page wherever it
// is pressed: in the queue of who waits too, where only "Answer" opens the talk. Read off the drawn page of the sample shop.
import { act, createElement as h } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { ToastProvider, setLocale } from '@siso-blocks/ui'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Held, Lang } from '../workspace/src/base/model.ts'
import Customers from '../workspace/src/customers/customers.tsx'
import { needToday } from '../workspace/src/customers/today.tsx'
import { ModulesContext } from '../workspace/src/modules.tsx'
import { owedOf } from '../workspace/src/order-rules/pay.ts'
import { shop } from '../workspace/src/sample/shop/open.ts'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
const NOW = Date.parse('2026-12-30T06:57:00Z'), zoneWas = process.env.TZ, held = {} as Record<Lang, Held>
beforeAll(async () => { process.env.TZ = 'UTC'; for (const lang of ['en', 'vi'] as const) held[lang] = await shop({ now: NOW, house: { lang, currency: 'USD' } }) as Held; return () => { process.env.TZ = zoneWas } })
let root: Root | null = null, host: HTMLElement | null = null
afterEach(() => { act(() => { root?.unmount() }); host?.remove(); root = null; host = null; vi.useRealTimers(); localStorage.clear() })
async function draw(lang: Lang) {
  setLocale(lang); vi.useFakeTimers({ now: NOW, toFake: ['Date'] }); location.hash = '#/customers'; host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host)
  const box = new Box(memorySource(), structuredClone(held[lang]))
  await act(async () => { root!.render(h(ToastProvider, null, h(BoxContext.Provider, { value: box }, h(ModulesContext.Provider, { value: [] }, h(Customers, { path: [] }))))) })
  return { box, el: host }
}
const field = (el: HTMLElement) => el.querySelector<HTMLInputElement>('.ws-cust-part input')!
const type = (el: HTMLElement, words: string) => act(async () => { const input = field(el); input.focus(); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, words); input.dispatchEvent(new Event('input', { bubbles: true })); await new Promise((ok) => setTimeout(ok, 400)) })
const found = (el: HTMLElement) => [...el.querySelectorAll('article.kit-thing')]
const before = (one: Element, other: Element) => !!(one.compareDocumentPosition(other) & Node.DOCUMENT_POSITION_FOLLOWING)
const away = (el: Element) => !!el.closest('[hidden]')

describe.each(['en', 'vi'] as const)('finding who rings (%s)', (lang) => {
  it('starts under the tabs: the field stands before the figures and before the queue', async () => {
    const { el } = await draw(lang), queue = el.querySelector('#ws-cust-needs')!, figures = el.querySelector('.ws-cust-stats')!
    expect(before(field(el), figures)).toBe(true); expect(before(field(el), queue)).toBe(true); expect([away(queue), away(figures)]).toEqual([false, false])
  })
  it('shows only who was found while it is typed in, and everything again after', async () => {
    const { el } = await draw(lang); await type(el, 'Osprey Studio')
    const queue = el.querySelector('#ws-cust-needs')!; expect([away(queue), away(el.querySelector('.ws-cust-stats')!)]).toEqual([true, true])
    const rows = found(el); expect(rows.length).toBeGreaterThan(0); expect(rows[0]!.textContent).toContain('Osprey Studio'); expect(document.activeElement).toBe(field(el))
    // "All 180" is not a number between somebody and the one they look for. The views come back with the rest, and stay when one of them is on.
    const views = el.querySelector('.kit-segmented')!; expect(away(views)).toBe(true)
    // As a table each row has the number beside the group, with a dot between the two.
    await act(async () => { [...el.querySelectorAll<HTMLElement>('.kit-segmented button')].find((one) => one.textContent === (lang === 'en' ? 'Table' : 'Bảng'))!.click() })
    const line = el.querySelector('.kit-dt-row')!; expect(line.textContent).toContain('Osprey Studio'); expect([...line.querySelectorAll('.ws-dots > span')].map((one) => one.querySelector('i')?.textContent)).toEqual([undefined, ' · '])
    await type(el, ''); expect([away(el.querySelector('#ws-cust-needs')!), away(views)]).toEqual([false, false])
  })
  it('says the number on the row when it was looked for by number', async () => {
    const { el } = await draw(lang), seen = (words: string) => act(async () => { [...el.querySelectorAll<HTMLElement>('.kit-segmented button')].find((one) => one.textContent === words)!.click() })
    await type(el, 'Osprey Studio'); expect(found(el)[0]!.querySelector('.kit-thing-line')?.textContent).not.toMatch(/\d{3}/)
    await seen(lang === 'en' ? 'Table' : 'Bảng'); const phone = el.querySelector('.kit-dt-row .ws-dots > span')!.textContent!
    await seen(lang === 'en' ? 'Rows' : 'Dòng'); await type(el, phone.replace(/\D/g, '')); const row = found(el)[0]!
    expect(row.textContent).toContain('Osprey Studio'); expect(row.querySelector('.kit-thing-line')?.textContent).toBe(phone); expect(row.querySelector('.kit-thing-brief')?.textContent?.startsWith(phone)).toBe(true)
  })
  it('says who owes hides somebody, and looks among all of them with one press', async () => {
    // Anybody who owes nothing now, whatever the sample sold them.
    const { box, el } = await draw(lang), owed = owedOf(box, 'USD', '2026-12-30').byRow, who = String(box.all('row').find((one) => one.table === 'customers' && String(one.values.name).endsWith(' Studio') && !owed.get(one.id)?.owes)!.values.name), only = [...el.querySelectorAll<HTMLElement>('.kit-segmented button')].find((one) => one.textContent?.startsWith(lang === 'en' ? 'Owe now' : 'Đang nợ'))!
    await act(async () => { only.click() }); await type(el, who); expect(found(el)).toHaveLength(0); expect(away(only)).toBe(false)
    const all = [...el.querySelectorAll<HTMLElement>('button')].find((one) => one.textContent === (lang === 'en' ? 'Look among all customers' : 'Tìm trong tất cả khách hàng'))!
    await act(async () => { all.click() }); expect(found(el)[0]?.textContent).toContain(who)
  })
  it('opens the account by a name that waits for an answer, and the talk by "Answer"', async () => {
    const { box, el } = await draw(lang), first = needToday(box, NOW, true, lang).findIndex((one) => one.why === 'waits' && !!one.thread?.row), one = needToday(box, NOW, true, lang)[first]!
    const row = [...el.querySelectorAll<HTMLElement>('.ws-cust-rows > li')][first]!, [name, answer] = [...row.querySelectorAll<HTMLElement>('button')]
    expect(name!.textContent).toContain(one.name); await act(async () => { name!.click() }); expect(location.hash).toBe(`#/customers/${one.thread!.row}`)
    await act(async () => { answer!.click() }); expect(location.hash).toBe(`#/inbox/${one.thread!.id}`)
  })
  it('tells who wrote by their own words, and whom to ring apart from them', async () => {
    const { box, el } = await draw(lang), all = needToday(box, NOW, true, lang), wrote = all.filter((one) => one.why === 'waits'), jobs = [...el.querySelectorAll<HTMLElement>('.ws-cust-need-jobs > div')]
    expect(jobs).toHaveLength(2); expect(jobs.map((job) => job.querySelector('small')!.textContent)).toEqual([String(wrote.length), String(all.length - wrote.length)])
    for (const [n, row] of [...jobs[0]!.querySelectorAll<HTMLElement>('.ws-cust-rows > li')].entries()) {
      const last = box.all('turn').filter((turn) => turn.thread === wrote[n]!.thread!.id && turn.way === 'in').sort((a, z) => a.at - z.at).at(-1)!
      if (last.words) expect(row.querySelector('q')!.textContent).toBe(last.words); expect(row.querySelector('.ws-wire')!.getAttribute('data-wire')).toBe(wrote[n]!.thread!.wire)
    }
    expect(jobs[1]!.querySelector('.ws-wire')).toBeNull()
  })
})
