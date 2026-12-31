// @vitest-environment jsdom
// Synthetic. The two pages where it is said: held costs with who brought them and why they wait, and a supplier's balance that does not add up. In both languages.
import { act, createElement as h, type ReactElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, describe, expect, it } from 'vitest'
import { ToastProvider, setLocale } from '@siso-blocks/ui'
import { bare } from '../workspace/src/bare.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Buy, Held } from '../workspace/src/base/model.ts'
import { Suppliers } from '../workspace/src/cash/suppliers.tsx'
import type { Supply } from '../workspace/src/supply/kinds.ts'
import { readInto } from '../workspace/src/supply/lists.ts'
import { ReviewList } from '../workspace/src/supply/review-list.tsx'
import { workOf } from '../workspace/src/supply/work.ts'

let root: Root | undefined
afterEach(async () => { await act(async () => root?.unmount()); root = undefined; document.body.replaceChildren() })
const show = async (box: Box, page: ReactElement) => { root = createRoot(document.body.appendChild(document.createElement('div'))); await act(async () => { root!.render(h(BoxContext, { value: box }, h(ToastProvider, null, page))) }) }
const press = async (words: string) => { await act(async () => { [...document.querySelectorAll('button')].find((one) => one.textContent === words)!.click() }) }
const shop = (lang: 'en' | 'vi', more: Partial<Held>) => { setLocale(lang); const held = bare({ name: 'Shop', currency: 'VND' }); return new Box(memorySource(), { ...held, house: [{ ...held.house![0]!, lang }], person: [...held.person!, { ...held.person![0]!, id: 'ann', name: 'Ann' }], ...more }) }
const list: Supply = { id: 'list', seller: 'maker', name: 'Cups', way: 'file', currency: 'VND', lines: [{ code: 'C0', name: 'Cup', price: 100_000 }], read: 1, reads: [], changes: [], by: 'ann', at: 1 }
const jumped = (by: string) => readInto(list, { lines: [{ code: 'C0', name: 'Cup', price: 131_000 }, { code: 'C1', name: 'Bowl', price: 50_000 }], map: {}, odd: [], currency: 'VND', prices: false }, { by, at: Date.UTC(2026, 11, 1), id: 'r' })
const review = (box: Box) => h(ReviewList, { one: box.one('supply', 'list')!, work: workOf(box, Date.now()) })

describe.each([['en', 'Moved by more than 30%', 'First cost', 'Accept new', 'Say why, in a few words.', 'You brought this in', 'Does not add up'], ['vi', 'Lệch hơn 30%', 'Giá nhập đầu tiên', 'Nhận giá mới', 'Hãy ghi lý do ngắn gọn.', 'Bạn là người đưa vào', 'Chưa khớp']] as const)('in %s', (lang, moved, first, take, need, own, odd) => {
  it('whoever did not bring it in reads why it waits, and has to say why before it goes through', async () => {
    const box = shop(lang, { supply: [jumped('ann')] }); await show(box, review(box)); const page = () => document.body.textContent!
    for (const words of [moved, first, 'Ann', '131']) expect(page()).toContain(words)
    await press(take); expect(page()).toContain(need); expect(box.one('supply', 'list')!.lines[0]!.price).toBe(100_000)
    const input = document.querySelector<HTMLInputElement>('input:not([type="checkbox"])')!
    await act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, 'Clay costs more'); input.dispatchEvent(new Event('input', { bubbles: true })) })
    await press(take); expect(box.one('supply', 'list')).toMatchObject({ lines: [{ price: 131_000 }, { code: 'C1' }], heldPriceCount: 1 }); expect(box.one('supply', 'list')!.heldPrices![0]).toMatchObject({ decidedBy: 'me', reason: 'Clay costs more' })
  })
  it('whoever brought it in finds no button', async () => {
    const box = shop(lang, { supply: [jumped('me')] }); await show(box, review(box)); expect(document.body.textContent).toContain(own); expect([...document.querySelectorAll('button')].map((one) => one.textContent)).not.toContain(take)
  })
  it('a purchase whose credit is one unit off is named, and cannot be ticked', async () => {
    const entry = { id: 's', cents: 500, day: '2026-12-01', by: 'ann', at: 1 }, buy = { id: 'a', number: 'P000001', from: 'maker', who: 'Clay Works', state: 'in', day: '2026-12-01', currency: 'VND', lines: [{ id: 'l', stock: 'cup', words: 'Cup', count: 1, price: 1000 }], steps: [], credits: [{ ...entry, credit: 'note', creditNumber: 'CN000001', kind: 'rebate', cents: 499 }], by: 'ann', at: 1 } as Buy
    const box = shop(lang, { buy: [buy], supplierCredit: [{ id: 'note', number: 'CN000001', kind: 'rebate', from: 'maker', who: 'Clay Works', currency: 'VND', day: '2026-12-01', cents: 900, settlements: [{ ...entry, buy: 'a', buyNumber: 'P000001' }], by: 'ann', at: 1 }] })
    await show(box, h(Suppliers, { open: null, onOpen: () => {} })); const page = document.body.textContent!; expect(page).toContain(odd); expect(page).toContain('P000001'); expect(page).toMatch(/501/); expect(page).toMatch(/500/); expect(document.querySelector('[data-tick]')).toBeNull()
  })
})
