// @vitest-environment jsdom
// Exercise the real Help actions, route listener and tour together, with just two enabled pages.
import { act, createElement as el } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { usePath } from '../workspace/src/base/words.ts'
import { EveryModule, ModulesContext, type Module } from '../workspace/src/modules.tsx'
import { useRead } from '../workspace/src/inbox/use-inbox.ts'
import { useReadUpTo } from '../workspace/src/talk/use-room.ts'
import { useTourActions } from '../workspace/src/tour/ask.ts'
import { places, ring } from '../workspace/src/tour/places.ts'
import TourHere from '../workspace/src/tour/here.tsx'

const origin = '#/orders/42?tab=items'
const key = 'ws-tour:Team:me'
let root: Root, box: Box
function Frame() {
  const [at = 'home'] = usePath(), actions = useTourActions()
  return el('div', null, actions.map(({ label, run }) => el('button', { key: label, onClick: run, className: 'help' }, label)),
    el('main', { className: 'ws-main' }, el('button', { key: at }, at)),
    el(TourHere, { at, outlined: false }))
}
const render = async (ids: string[]) => {
  const modules = ids.map(id => ({ id, label: id })) as Module[]
  await act(async () => root.render(el(BoxContext.Provider, { value: box }, el(EveryModule.Provider, { value: modules },
    el(ModulesContext.Provider, { value: modules }, el(Frame))))))
}
const start = async () => {
  await act(async () => document.querySelector<HTMLButtonElement>('.help')!.click())
  await act(async () => { await vi.advanceTimersByTimeAsync(20) })
}
const press = async (key: string) => act(async () => {
  document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
})
beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  vi.useFakeTimers()
  history.replaceState({}, '', origin)
  box = new Box(memorySource(), bare({ name: 'Team', places: ['home', 'orders'] }, { toured: 1 }))
  root = createRoot(document.body.appendChild(document.createElement('div')))
  await render(['home', 'orders'])
})
afterEach(async () => {
  await act(async () => root.unmount())
  document.body.replaceChildren()
  localStorage.clear()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})
it('draws the guide once, also when a Home from before still draws one of its own without saying a page', async () => {
  const own = createRoot(document.body.appendChild(document.createElement('section')))
  await act(async () => own.render(el(BoxContext.Provider, { value: box }, el(EveryModule.Provider, { value: [] }, el(ModulesContext.Provider, { value: [] }, el(TourHere))))))
  await start()
  expect(document.querySelectorAll('.ws-tour')).toHaveLength(1)
  expect(document.querySelector('section')!.childElementCount).toBe(0)
  await act(async () => own.unmount())
})
it('focuses Next, resumes the actual page after Escape and returns to the full address on Done', async () => {
  const length = history.length
  await start()
  expect(document.activeElement?.textContent).toBe('Next')
  expect(location.hash).toBe('#/home')
  await press('ArrowRight')
  expect(location.hash).toBe('#/orders')
  expect(document.activeElement?.textContent).toBe('Done')
  await press('ArrowLeft')
  expect(location.hash).toBe('#/home')
  await press('ArrowRight')
  await press('Escape')
  expect(location.hash).toBe(origin)
  expect(localStorage.getItem(key)).toBe('orders')
  await start()
  expect(location.hash).toBe('#/orders')
  await act(async () => document.querySelector<HTMLButtonElement>('.ws-tour footer button:last-child')!.click())
  expect(location.hash).toBe(origin)
  expect(history.length).toBe(length)
  expect(localStorage.getItem(key)).toBeNull()
})
it('stops when access changes and no longer offers the closed page on resume', async () => {
  await start()
  await press('ArrowRight')
  await render(['home'])
  expect(document.querySelector('.ws-tour')).toBeNull()
  await start()
  expect(location.hash).toBe('#/home')
  expect(document.activeElement?.textContent).toBe('Done')
})
it('leaves a user-selected page open while keeping a way to resume', async () => {
  await start()
  await act(async () => {
    history.replaceState({}, '', '#/docs')
    window.dispatchEvent(new HashChangeEvent('hashchange'))
  })
  expect(document.querySelector('.ws-tour')).toBeNull()
  expect(location.hash).toBe('#/docs')
  expect(localStorage.getItem(key)).toBe('home')
})
it.each(['inbox', 'talk'])('does not acknowledge unread messages during a %s stop', async place => {
  const data = bare({ name: 'Team' })
  const sample = new Box(memorySource(), { ...data, thread: [{ id: 'chat', wire: 'web', who: { name: 'Customer' }, state: 'open', read: {}, at: 5, made: 1, heard: 5 }] })
  function Inbox() {
    useRead(sample.one('thread', 'chat'), false)
    return el('div', { className: 'ws-inbox-talk', ref: (node: HTMLDivElement | null) => { if (node) node.checkVisibility = () => true } })
  }
  function Talk() {
    useReadUpTo(sample, 'everyone', 5, true)
    return null
  }
  const read = () => place === 'inbox' ? sample.one('thread', 'chat')!.read.me : sample.one('room', 'everyone')!.read.me
  const show = async (tour: boolean) => {
    await act(async () => root.render(el(BoxContext.Provider, { value: sample },
      tour ? el('aside', { className: 'ws-tour', 'data-place': place }) : null,
      el(place === 'inbox' ? Inbox : Talk, { key: String(tour) }))))
    await act(async () => { await vi.advanceTimersByTimeAsync(750) })
  }
  await show(true)
  expect(read()).toBeUndefined()
  await show(false)
  expect(read()).toBeGreaterThan(0)
})
it('rings the whole row with eight pixels of room and follows its scrolling list', () => {
  const main = document.createElement('main'), card = document.createElement('aside')
  const row = document.createElement('button'), empty = vi.fn()
  const page = document.createElement('div')
  page.append(main, card)
  page.getBoundingClientRect = () => new DOMRect(0, 40, 390, 740)
  main.append(row)
  Object.defineProperty(main, 'clientWidth', { value: 390 })
  main.getBoundingClientRect = () => new DOMRect(0, 40, 390, 740)
  card.getBoundingClientRect = () => new DOMRect(0, 600, 390, 180)
  row.getBoundingClientRect = () => new DOMRect(16, 200 - main.scrollTop, 358, 56)
  row.checkVisibility = () => true
  const clear = ring(main, card, 'button', empty)
  const line = page.querySelector<HTMLElement>('.ws-tour-ring')!
  expect([line.style.left, line.style.top, line.style.width, line.style.height]).toEqual(['6px', '150px', '378px', '76px'])
  expect(empty).toHaveBeenCalledWith(false)
  main.scrollTop = 32
  main.dispatchEvent(new Event('scroll'))
  expect(line.style.top).toBe('118px')
  clear()
  expect(page.querySelector('.ws-tour-ring')).toBeNull()
  expect(row.hasAttribute('data-tour-focus')).toBe(false)
})

const searchAndFigures = '<button class="ws-hero-find">Search</button><div class="ws-today-figures"><a>Sales</a></div>'
it.each<[keyof typeof places, string, string?]>([
  ['home', searchAndFigures + '<section class="ws-priority" data-item><p>Pay 4 suppliers</p><a>Review</a></section>',
    searchAndFigures + '<section class="ws-first"><div class="ws-first-one" data-item><h2>Pay 4 suppliers</h2><button>Review</button></div></section>'],
  ['yes', '<ul class="ws-yq-list"><li><a data-item>Request</a></li></ul>'],
  ['inbox', '<div class="ws-inbox-list"><section><ul><li><a href="#/inbox/1" data-item>Thread</a></li></ul></section></div>'],
  ['orders', '<table class="ws-sale"><tbody><tr class="kit-dt-row" data-item><td>Order</td></tr></tbody></table>'],
  ['customers', '<table class="ws-cust"><tbody><tr class="kit-dt-row" data-item><td>Customer</td></tr></tbody></table>'],
  ['goods', '<ul class="gd-rows"><li><button data-item>Product</button></li></ul>',
    '<table class="gd-table"><tbody><tr data-item><td>Product</td></tr></tbody></table>'],
  ['calendar', '<ul class="ws-agenda-days"><li data-past>Past</li><li data-item>Delivery</li></ul>',
    '<div class="ws-hours-long"><a data-item>Delivery</a></div>'],
  ['money', '<div class="ws-money-view"><section class="ws-top" data-item>Balance</section></div>'],
  ['people', '<div class="ws-people"><a>Add</a><a data-item>Person</a></div>'],
  ['numbers', '<div class="ws-num-board"><article data-card data-item>Report</article></div>'],
])('rings the same kind of work on phone and desktop at %s', (id, phone, desktop = phone) => {
  for (const [width, markup] of [[390, phone], [1440, desktop]] as const) {
    const main = document.createElement('main'), card = document.createElement('aside')
    document.createElement('div').append(main, card)
    main.innerHTML = '<article>Other work</article>' + markup
    Object.defineProperty(main, 'clientWidth', { value: width })
    for (const node of main.querySelectorAll<HTMLElement>('*')) {
      node.getBoundingClientRect = () => new DOMRect(16, 200, width - 32, 64)
      node.checkVisibility = () => true
    }
    const clear = ring(main, card, places[id][1], vi.fn())
    expect(main.querySelector('[data-tour-focus]')).toBe(main.querySelector('[data-item]'))
    clear()
  }
})
