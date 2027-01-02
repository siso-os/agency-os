// @vitest-environment jsdom
// What a person sees of a purchase that was written by itself: one line on the sale, and the owner's switch beside the supplier lists.
import { act, createElement as h, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeAll, expect, it, vi } from 'vitest'
import { ToastProvider } from '@siso-blocks/ui'
import { modulesFor } from '../workspace/src/all.tsx'
import { memorySource } from '../workspace/src/base/browser.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { EveryModule, ModulesContext } from '../workspace/src/modules.tsx'
import { buyingAsks } from '../workspace/src/buying/asks.ts'
import { plansOf } from '../workspace/src/stock/plan.ts'
import { shop } from '../workspace/src/sample/shop/open.ts'

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
class Watch { observe() {} unobserve() {} disconnect() {} takeRecords() { return [] } }
beforeAll(() => {
  vi.stubGlobal('ResizeObserver', Watch); vi.stubGlobal('IntersectionObserver', Watch)
  vi.stubGlobal('matchMedia', (media: string) => ({ matches: false, media, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }))
  Object.assign(Element.prototype, { scrollIntoView() {}, scrollTo() {}, getAnimations: () => [], animate: () => ({ finished: Promise.resolve(), cancel() {}, play() {}, pause() {}, finish() {}, addEventListener() {} }) })
  HTMLCanvasElement.prototype.getContext = (() => null) as never
})
let end = async () => {}
afterEach(async () => { await end(); end = async () => {} })
async function open(box: Box, id: string, ...path: string[]) {
  const all = modulesFor('vi'), one = all.find((each) => each.id === id)!, at = document.body.appendChild(document.createElement('div')), root = createRoot(at)
  location.hash = `#/${[id, ...path].map(encodeURIComponent).join('/')}`
  end = async () => { await act(async () => root.unmount()); at.remove() }
  await act(async () => { root.render(h(BoxContext, { value: box }, h(EveryModule, { value: all }, h(ModulesContext, { value: all }, h(ToastProvider, null, h(Suspense, { fallback: h('i', { id: 'waits' }) }, h(one.page, { path })))))) as never) })
  await vi.waitFor(() => expect(at.querySelector('#waits')).toBeNull(), { timeout: 20_000 }); await act(async () => {})
  return at
}
const book = async () => new Box(memorySource(), (await shop({ house: { lang: 'vi', currency: 'VND' } })) as never)

it('the sale says that its goods are ordered, then that they are here, and nothing where nothing was bought', async () => {
  const box = await book(), { id } = box.all('order').find((one) => one.state === 'over' && !one.supplied)!, line = (at: Element) => at.querySelector('[data-supplied]')?.textContent
  expect(line(await open(box, 'orders', id))).toBe(undefined); await end()
  box.patch('order', id, { supplied: 'ordered' }); expect(line(await open(box, 'orders', id))).toBe('Đã đặt nhà cung cấp'); await end()
  box.patch('order', id, { supplied: 'here' }); expect(line(await open(box, 'orders', id))).toBe('Hàng đã về')
})
it('an owner turns it on from now, and off again, and the other selling rules stay', async () => {
  const box = await book(); box.patch('house', 'house', { sellingPolicy: { sellAhead: true } }); const began = Date.now(), at = await open(box, 'supply', 'sources')
  const press = () => [...at.querySelectorAll('label.fm-rule')].find((one) => one.textContent!.includes('Tự soạn phiếu mua khi bán quá tồn kho'))!.querySelector<HTMLElement>('[role=switch], input, button')!, set = () => box.one('house', 'house')!.sellingPolicy!
  await act(async () => press().click()); expect(set().sellAhead).toBe(true); expect(set().buyShort).toBeGreaterThanOrEqual(began)
  await act(async () => press().click()); expect(set()).toEqual({ sellAhead: true, buyShort: 0 })
})
it('the list of what to order says in plain words why a thing that was sold short has no purchase', async () => {
  const box = await book(), now = Date.now(), table = box.all('table').find((one) => one.stock && one.sell)!, [a, b] = plansOf(box, new Date(now).toISOString().slice(0, 10)).filter((one) => one.table.id === table.id && one.row.lots)
  for (const one of [a!, b!]) box.put('trip', { id: `short-${one.row.id}`, row: one.row.id, batch: '', do: 'out', n: Math.max(0, one.level) + one.coming + 3, on: new Date(now).toISOString().slice(0, 10), at: now, by: box.me, order: 'o' } as never)
  const words = async () => { const at = await open(box, 'buying', 'order'), says = [...at.querySelectorAll('[data-no-draft]')].map((one) => one.textContent); await end(); return new Set(says) }
  expect(await words()).toEqual(new Set())
  box.patch('house', 'house', { sellingPolicy: { ...box.one('house', 'house')!.sellingPolicy, buyShort: 1 } })
  for (const one of box.all('supply')) box.patch('supply', one.id, { off: true })
  expect(await words()).toEqual(new Set([' · Chưa soạn phiếu mua']))
  // Somebody has a list, and it does not know these things.
  box.put('supply', { id: 'l1', name: 'Bảng', seller: 's', way: 'link', url: 'https://sheet.test', currency: 'VND', map: {}, read: now - 3 * 86_400_000, reads: [], changes: [], by: box.me, at: now, lines: [{ code: 'x', name: 'Dòng', left: 2, price: 1 }] } as never)
  expect(await words()).toEqual(new Set([' · Chưa nhà cung cấp nào còn hàng, chưa soạn phiếu mua']))
  for (const one of [a!, b!]) box.put('pair', { id: `s-${one.row.id}`, seller: 's', code: 'x', by: box.me, at: now, steps: [{ id: 's', to: 'held', row: one.row.id, how: 'hand', by: box.me, at: 1 }] } as never)
  expect(await words()).toContain(' · Bảng giá hôm nay chưa đọc, chưa soạn phiếu mua')
})
it('whoever says yes reads which sale it is for, also when that sale is not on their device', async () => {
  const box = await book(), now = Date.now()
  box.put('buy', { id: 'short', number: 'P9', from: 'x', who: 'Xưởng Một', state: 'draft', currency: 'VND', steps: [], by: box.me, at: now, day: new Date(now).toISOString().slice(0, 10), order: 'not-here', lines: [{ id: 'l', words: 'Đèn mẫu', count: 1, price: 100 }], sells: { by: 'only', of: 1, itself: true, sale: '1-0042' } } as never)
  expect([...(await open(box, 'buying', 'order')).querySelectorAll('.bn-night li')].find((one) => one.textContent!.includes('Xưởng Một'))!.querySelector('.bn-why')!.textContent).toBe('Cho đơn 1-0042 · chỉ họ còn hàng')
  expect(buyingAsks(box, 'vi').find((one) => one.id === 'night short')!.title).toBe('Đặt hàng Xưởng Một cho đơn 1-0042?')
})
