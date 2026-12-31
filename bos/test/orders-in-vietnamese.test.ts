// @vitest-environment jsdom
// The pages of orders and returns as a Vietnamese shop sees them, with the English beside it: what stands in the boxes, and what a refusal says.
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { setLocale, ToastProvider } from '@siso-blocks/bos/ui'
import { ReturnsList } from '../workspace/src/after/returns-list.tsx'
import type { ReturnRequest } from '../workspace/src/after/returns.ts'
import type { After } from '../workspace/src/after/use.ts'
import { bare } from '../workspace/src/bare.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import type { Order } from '../workspace/src/base/model.ts'
import { BuyerDetails } from '../workspace/src/orders/buyer-details-view.tsx'
import { One } from '../workspace/src/orders/one.tsx'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
const ORDER = { id: 'o1', number: 'W1', who: 'Buyer', lines: [{ id: 'a', words: 'Mug', count: 1, price: 7900, tax: '0' }], currency: 'VND', state: 'draft', by: 'me', at: 1, steps: [] } as unknown as Order
let host: HTMLDivElement, root: Root, box: Box
beforeEach(() => { host = document.createElement('div'); document.body.append(host); root = createRoot(host) })
afterEach(async () => { await act(async () => root.unmount()); host.remove(); setLocale('en') })
async function show(lang: 'en' | 'vi', page: ReturnType<typeof createElement>, source: object = {}) {
  setLocale(lang)
  const held = bare({ name: 'Shop', currency: 'VND', lang })
  box = new Box({ read: async () => ({}), write: async () => {}, ...source }, { ...held, house: [{ ...held.house![0]!, promos: [{ id: 'p', code: 'TET', name: 'Tet' }] }] } as never)
  box.me = box.one('house', 'house')!.me; box.put('order', ORDER)
  await act(async () => { root.render(createElement(BoxContext, { value: box }, createElement(ToastProvider, null, page))) })
}
const press = (name: string) => act(async () => {
  ;[...host.querySelectorAll('button')].find((one) => one.textContent === name)!.click()
  await new Promise((done) => setTimeout(done, 0))
})

it.each([['vi', 'Mã giảm giá', 'Nhập mã'], ['en', 'Discount code', 'CODE']] as const)('asks for a discount code in %s', async (lang, label, hint) => {
  await show(lang, createElement(One, { order: ORDER }))
  expect(host.querySelector(`input[aria-label="${label}"]`)?.getAttribute('placeholder')).toBe(hint)
})

it.each([
  ['vi', 'The order is locked by another person.', 'Đơn này lúc này không sửa được.'],
  ['vi', 'Đơn đang được người khác sửa.', 'Đơn đang được người khác sửa.'],
  ['vi', 'some_code', 'Đơn này lúc này không sửa được.'],
  ['en', 'The order is locked by another person.', 'The order is locked by another person.'],
  ['en', 'some_code', 'This order cannot be changed now.'],
] as const)('in %s, a refusal "%s" of new buyer details reads "%s"', async (lang, why, says) => {
  let jsonDone: Promise<unknown> | undefined
  await show(lang, createElement(BuyerDetails, { order: { ...ORDER, who: 'Buyer' }, onDone: vi.fn() }), {
    orderBuyer: async () => {
      const res = Response.json({ why }, { status: 409 })
      const read = res.json.bind(res)
      res.json = () => (jsonDone = read())
      return res
    },
  })
  await act(async () => {
    host.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    await vi.waitFor(() => expect(jsonDone).toBeDefined())
    await jsonDone
  })
  // The page reads the answer a moment after it has come: on a busy machine that is more than one turn later.
  await vi.waitFor(async () => { await act(async () => {}); expect(document.body.textContent).toContain(says) })
  if (says !== why) expect(document.body.textContent).not.toContain(why)
})

it.each([
  ['vi', 'Duyệt', 'out_of_stock', 'Không đủ hàng để đổi.'],
  ['vi', 'Duyệt', 'self_approval', 'Cần người khác duyệt'],
  ['vi', 'Duyệt', 'never_heard_of', 'Không thể xử lý yêu cầu trả hàng. Hãy thử lại.'],
  ['en', 'Approve', 'out_of_stock', 'There is not enough stock for the exchange.'],
  ['en', 'Approve', 'self_approval', 'Somebody else has to say yes'],
] as const)('in %s, "%s" on a return refused with %s says why', async (lang, button, code, says) => {
  const asked = { id: 'r1', number: 'R1', order: 'o1', who: 'Buyer', kind: 'return', state: 'asked', reason: 'defect', words: '', lines: [{ line: 'a', words: 'Mug', count: 1 }], steps: [], shippingPayer: 'shop', shippingFee: 0, by: 'me', at: 1 } as unknown as ReturnRequest
  await show(lang, createElement(ReturnsList, { all: { returns: [asked] } as unknown as After }), { after: { approveReturn: async () => { throw new Error(code) } } })
  await press(button)
  expect(host.textContent).toContain(says)
  expect(host.textContent).not.toContain(code)
})
