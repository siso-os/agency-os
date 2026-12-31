// @vitest-environment jsdom
// What a stop of the guided tour points at and is called, and that an address can begin it: asked of the page, not of its source.
import { act, createElement as el } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { usePath } from '../workspace/src/base/words.ts'
import { EveryModule, ModulesContext, type Module } from '../workspace/src/modules.tsx'
import { showRound } from '../workspace/src/tour/ask.ts'
import TourHere from '../workspace/src/tour/here.tsx'

const modules = [['home', 'Home'], ['orders', 'Sales']].map(([id, label]) => ({ id, label })) as Module[]
/** The frame has two buttons with a key, Search and Ask, and so has the page: only the page's own row is what a stop is about. */
function Frame() {
  const [at = 'home'] = usePath()
  return el('div', null,
    el('button', { className: 'ws-bell', 'aria-keyshortcuts': 'Meta+J Control+J' }, 'Ask'), el('button', { className: 'ws-bell', 'aria-keyshortcuts': 'Meta+K Control+K' }, 'Search'),
    el('main', { className: 'ws-main' }, el('section', { className: at === 'home' ? 'ws-priority' : 'ws-sale' }, el('button', { className: 'kit-dt-row' }, at))),
    el(TourHere, { at, outlined: false }))
}
let root: Root, box: Box
const open = async () => {
  await act(async () => root.render(el(BoxContext.Provider, { value: box }, el(EveryModule.Provider, { value: modules }, el(ModulesContext.Provider, { value: modules }, el(Frame))))))
  await act(async () => { await vi.advanceTimersByTimeAsync(40) })
}
const card = () => document.querySelector<HTMLElement>('.ws-tour')
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  vi.stubGlobal('matchMedia', () => ({ matches: true }))
  // Everything is drawn and in sight here: what a stop chooses is then its choice alone.
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 200, 40)); vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(390)
  Object.assign(Element.prototype, { checkVisibility: () => true, scrollIntoView() {} })
  vi.useFakeTimers()
  history.replaceState({}, '', '/workspace?as=agency')
  // Somebody who has had the round, as the people of the demo have.
  box = new Box(memorySource(), bare({ name: 'Team', places: ['home', 'orders'] }, { toured: 1 }))
  root = createRoot(document.body.appendChild(document.createElement('div')))
})
afterEach(async () => { await act(async () => root.unmount()); document.body.replaceChildren(); localStorage.clear(); vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

it('meets nobody twice by itself, and begins when the address asks for it before the app is there', async () => {
  await open()
  expect(card()).toBeNull()
  await act(async () => root.unmount())
  root = createRoot(document.body.appendChild(document.createElement('div')))
  showRound()
  await open()
  expect(card()?.dataset.place).toBe('home')
})
it('points at the page and not at a button of the frame, is called what the menu calls the page, and goes back to where the address led', async () => {
  showRound()
  await open()
  const pointed = () => [...document.querySelectorAll<HTMLElement>('[data-tour-focus]')].map((one) => one.className)
  expect(pointed()).toEqual(['ws-priority'])
  const next = async () => act(async () => { card()!.querySelector<HTMLButtonElement>('footer button:last-child')!.click(); await vi.advanceTimersByTimeAsync(40) })
  expect(card()!.querySelector('strong')!.textContent).toBe('Home')
  await next()
  expect(card()!.querySelector('strong')!.textContent).toBe('Sales')
  expect(pointed()).toEqual(['kit-dt-row'])
  await next()
  expect(card()).toBeNull()
  expect(location.pathname + location.search + location.hash).toBe('/workspace?as=agency')
  await open()
  expect(card()).toBeNull()
})
