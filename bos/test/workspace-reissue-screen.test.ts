// Re-issuing a cancelled order from its page: the button stands on a cancelled order only, asks for a way to pay and a reason, and goes through
// the real server once. Over the real server, whose rules are the judge.
import './in-a-page.ts'
import { createElement } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useAll } from '../workspace/src/base/box.ts'
import type { OrderState } from '../workspace/src/base/model.ts'
import { One } from '../workspace/src/orders/one.tsx'
import { deskOf, draw, shop } from './money-screens-kit.ts'
import { shutAll } from './workspace-ways-kit.ts'

const DOOR = '/api/modules/orders/reissue', OPEN = 'Re-issue invoice', SEND = 'Confirm re-issue'
let shut: (() => void)[] = []
afterEach(async () => { for (const one of shut) one(); shut = []; await shutAll() })
const Page = ({ id }: { id: string }) => createElement(One, { order: useAll('order').find((one) => one.id === id)! })
const screen = async (made: Awaited<ReturnType<typeof shop>>, id: string, slow = 0) => {
  const desk = await deskOf(made.os, made.bob, slow); desk.box.source.follow?.((changes) => desk.box.hear(changes), (held, posted) => desk.box.again(held, posted)) // as os.tsx does
  const page = await draw(desk.box, () => createElement(Page, { id })); shut.push(page.shut, desk.shut)
  return { ...desk, page, sent: () => desk.asked.filter((one) => one.path === DOOR) }
}
const off = { state: 'cancelled' as const, steps: [{ id: 's', to: 'cancelled' as const, by: 'ann', at: 2 }] }

describe('re-issuing from the page of an order', () => {
  it('offers it on a cancelled order and on no other', async () => {
    const made = await shop(), states: OrderState[] = ['draft', 'confirmed', 'ready', 'over', 'cancelled']
    await made.lay(...states.map((state) => made.order(state, 10_000, state === 'draft' ? {} : { state, steps: [{ id: `s-${state}`, to: state, by: 'ann', at: 2 }] })))
    const shown: string[] = []
    for (const state of states) { const at = await screen(made, state); expect(at.page.text()).toContain(`O-${state}`); if (at.page.button(OPEN)) shown.push(state); at.page.shut(); at.shut(); shut = [] }
    expect(shown).toEqual(['cancelled'])
  }, 90_000)

  it('asks for both answers, sends once however often it is pressed, and then shows the new order in place of the button', async () => {
    const made = await shop(); await made.lay(made.order('c', 10_000, off))
    const at = await screen(made, 'c', 150); await at.page.press(OPEN)
    const send = () => at.page.button(SEND) as HTMLButtonElement
    expect(send().disabled).toBe(true); await at.page.fill('Why it is re-issued', 'Wrong address'); expect(send().disabled).toBe(true)
    await at.page.press('Cash on delivery'); expect(send().disabled).toBe(false)
    await at.page.press(SEND, 3); expect((at.page.button('Re-issuing…') as HTMLButtonElement).disabled).toBe(true)
    await at.page.until(() => /Re-issued as \d/.test(at.page.text()), 'the new order')
    expect(at.sent()).toHaveLength(1); expect(at.sent()[0]!.body).toMatchObject({ source: 'c', payMode: 'cod', reason: 'Wrong address' })
    const fresh = made.os.box.all('order').filter((one) => one.reissuedFrom === 'c')
    expect(fresh).toHaveLength(1); expect(fresh[0]).toMatchObject({ state: 'draft', who: 'Mai Tran', reissuePayMode: 'cod' })
    expect(at.page.button(OPEN)).toBeUndefined(); expect(document.querySelector(`a[href$="${fresh[0]!.id}"]`)?.textContent).toBe(fresh[0]!.number)
  }, 90_000)

  it('keeps the form and says why when the server refuses or does not answer', async () => {
    const made = await shop(); await made.lay(made.order('b', 10_000, off))
    made.os.box.put('row', { ...made.os.box.one('row', 'item1')!, bin: 2 }); await made.os.box.settled()
    const at = await screen(made, 'b'); await at.page.press(OPEN); await at.page.press('Cash'); await at.page.fill('Why it is re-issued', 'Again')
    await at.page.press(SEND); await at.page.until(() => at.page.text().includes('no longer sold'), 'the refusal')
    const before = globalThis.fetch; vi.stubGlobal('fetch', async (path: string, how?: RequestInit) => { if (path === DOOR) throw new TypeError('offline'); return before(path, how) })
    await at.page.press(SEND); await at.page.until(() => at.page.text().includes('No connection.'), 'the lost connection')
    expect((at.page.button(SEND) as HTMLButtonElement).disabled).toBe(false); expect((at.page.field('Why it is re-issued') as HTMLTextAreaElement).value).toBe('Again')
    expect(made.os.box.all('order').filter((one) => one.reissuedFrom)).toEqual([])
  }, 90_000)

  it('says it in Vietnamese in a Vietnamese house', async () => {
    const made = await shop(); await made.lay(made.order('v', 10_000, off)); made.os.box.put('house', { ...made.os.box.one('house', 'house')!, lang: 'vi' }); await made.os.box.settled()
    const at = await screen(made, 'v'); await at.page.press('Xuất lại hoá đơn')
    for (const words of ['Khách sẽ trả bằng cách nào?', 'Thu khi giao hàng', 'Ghi nợ', 'Lý do xuất lại', 'Xác nhận xuất lại']) expect(at.page.text()).toContain(words)
  }, 90_000)
})
