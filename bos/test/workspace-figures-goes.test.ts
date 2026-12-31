// @vitest-environment jsdom
// How the order gets to them is a choice that is seen: two buttons, the day right below, and an address as soon as it is delivered. An order that is to be
// delivered is not placed without one. How they heard of us is asked after everything the order needs, on one closed line.
import { act, createElement as h } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { ToastProvider, setLocale } from '@siso-blocks/ui'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { HOUSE } from '../workspace/src/bare.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { Away, type Lang, type Person } from '../workspace/src/base/model.ts'
import { wrongDraft } from '../workspace/src/chatorder/acts.ts'
import ChatOrder from '../workspace/src/chatorder/chatorder.tsx'
import { emptyDraft, keepDraft, keptOf, type Draft } from '../workspace/src/chatorder/draft.ts'
import { ModulesContext } from '../workspace/src/modules.tsx'
import { newLine } from '../workspace/src/order-rules/new.ts'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
const ANN: Person = { id: 'ann', name: 'Ann', role: 'Owner', team: 'Shop', email: 'ann@shop.test', access: 'owner', presence: 'here' }
let root: Root | null = null, host: HTMLElement | null = null
beforeEach(() => localStorage.clear())
afterEach(() => { act(() => { root?.unmount() }); host?.remove(); root = null; host = null })
async function draw(lang: Lang, part: Partial<Draft> = {}) {
  setLocale(lang); location.hash = ''; host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host)
  const box = new Box(memorySource(), { house: [{ ...HOUSE, lang, currency: 'USD', me: 'ann' }], person: [ANN] }); box.me = 'ann'
  keepDraft(box, { now: { ...emptyDraft(), who: 'Kay', lines: [newLine({ words: 'Chair', count: 1, price: 8_900 })], ...part }, aside: [] })
  await act(async () => { root!.render(h(ToastProvider, null, h(BoxContext.Provider, { value: box }, h(ModulesContext.Provider, { value: [] }, h(ChatOrder, {}))))) })
  return { box, el: host }
}
const SAYS = { en: { pick: 'They pick it up', bring: 'We deliver it', address: 'Address', heard: 'How they heard of us', note: 'Note' }, vi: { pick: 'Khách đến lấy', bring: 'Mình giao', address: 'Địa chỉ giao', heard: 'Khách biết đến từ đâu', note: 'Ghi chú' } } as const
const press = (el: HTMLElement, words: string) => act(async () => { [...el.querySelectorAll<HTMLElement>('button')].find((one) => one.textContent === words)!.click() })
const field = (el: HTMLElement, words: string) => [...el.querySelectorAll('label')].find((one) => one.textContent?.startsWith(words))?.querySelector('input')
const type = (input: HTMLInputElement, words: string) => act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, words); input.dispatchEvent(new Event('input', { bubbles: true })) })

describe.each(['en', 'vi'] as const)('how an order gets to them (%s)', (lang) => {
  const says = SAYS[lang]
  it('is two choices, and a delivery asks where before it can be placed', async () => {
    const { box, el } = await draw(lang), on = (words: string) => [...el.querySelectorAll('button')].find((one) => one.textContent === words)?.getAttribute('aria-pressed')
    expect([on(says.pick), on(says.bring)]).toEqual(['true', 'false']); expect(field(el, says.address)).toBeUndefined(); expect(wrongDraft(box, keptOf(box).now)).toBeUndefined()
    await press(el, says.bring); expect([on(says.pick), on(says.bring)]).toEqual(['false', 'true']); expect(wrongDraft(box, keptOf(box).now)).toBe('place')
    await type(field(el, says.address)!, '4 Mill Lane'); expect(keptOf(box).now.place).toBe('4 Mill Lane'); expect(wrongDraft(box, keptOf(box).now)).toBeUndefined()
    // They come for it after all: the order says no address. And changed back, nobody types it twice.
    await press(el, says.pick); expect(keptOf(box).now.place).toBe(''); expect(wrongDraft(box, keptOf(box).now)).toBeUndefined()
    await press(el, says.bring); expect(keptOf(box).now.place).toBe('4 Mill Lane')
  })
  it('has the day right below the two, and asks how they heard of us last, on one closed line', async () => {
    const { el } = await draw(lang), day = el.querySelector('.ws-co-goes [type="date"], .ws-co-goes input')!, folds = [...el.querySelectorAll('details')], heard = folds.find((one) => one.querySelector('summary')?.textContent?.startsWith(says.heard))!, note = folds.find((one) => one.querySelector('summary')?.textContent?.startsWith(says.note))!
    expect(day).not.toBeNull(); expect(heard.open).toBe(false); expect(!!(note.compareDocumentPosition(heard) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(true)
  })
  it('knows it from an address that was read, and from paying when it comes', async () => {
    const { el } = await draw(lang, { place: '4 Mill Lane' }); expect(field(el, says.address)?.value).toBe('4 Mill Lane')
  })
})
it('pays when it comes only when somebody brings it', async () => {
  const { box, el } = await draw('en', { pay: 'brought' }); expect(field(el, 'Address')).toBeTruthy(); await press(el, 'They pick it up')
  expect(keptOf(box).now).toMatchObject({ pay: 'none', way: 'pick', place: '' })
})
it('says that an order stands only once the server has it, and nothing of the kind when it was refused', async () => {
  const { box, el } = await draw('en'), saying = () => el.querySelector('.ws-co-made')?.textContent ?? ''; let answer = (_: Error | undefined) => {}
  box.source.write = () => new Promise<void>((done, fail) => { answer = (no) => (no ? fail(no) : done()) })
  const settle = (no?: Error) => act(async () => { answer(no); await new Promise((done) => setTimeout(done, 20)) })
  await press(el, 'Place the order'); expect(saying()).toContain('Sending'); expect(saying()).not.toContain('stands')
  await settle(); expect(saying()).toContain('stands')
  keepDraft(box, { now: { ...emptyDraft(), who: 'Kay', lines: [newLine({ words: 'Chair', count: 1, price: 8_900 })] }, aside: [] }); await act(async () => {})
  await press(el, 'Place the order'); expect(saying()).toContain('Sending')
  await settle(new Away('away')); expect(saying()).toContain('kept on this device')
  box.retry(); await settle(new Error('No')); expect(saying()).toBe(''); expect(box.all('order')).toHaveLength(1)
})
