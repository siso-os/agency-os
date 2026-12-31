// @vitest-environment jsdom
// The top edge: the same places on every page, one light shape under where you are, and what only the page has stands on the page.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { act, createElement as h, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { NotchFrame } from '../src/loved/notch-frame.tsx'
import { AccountMenu } from '../src/loved/account-menu.tsx'
import { DaySky } from '../src/lively/day-switch.tsx'
import { fitPlaces } from '../src/loved/use-room.ts'
import { bare } from '../workspace/src/bare.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { Do, DoFiles } from '../workspace/src/base/do.tsx'
import { HouseFirst } from '../workspace/src/departments/house-name.tsx'

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
const watching = new Set<() => void>(), letters = new EventTarget()
vi.stubGlobal('ResizeObserver', class { tell: () => void; constructor(tell: () => void) { this.tell = tell } observe() { watching.add(this.tell) } unobserve() {} disconnect() { watching.delete(this.tell) } })
Object.defineProperty(document, 'fonts', { configurable: true, value: letters })
let frame = 1440, place = 100, end = 120, box: HTMLElement, root: ReturnType<typeof createRoot>
// Every place is 100 wide, the brand and the right end 120, until a test says otherwise.
Object.defineProperty(HTMLElement.prototype, 'offsetWidth', { configurable: true, get(this: HTMLElement) { return this.matches('li, li > span') ? place : this.matches('.bos-notch-bit[data-at=end]') ? end : this.matches('.bos-notch-bit[data-at=start]') ? 120 : 0 } })
Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => frame })
HTMLElement.prototype.getClientRects = function () { return [{}] as unknown as DOMRectList }
beforeEach(() => { setLocale('en'); frame = 1440; place = 100; end = 120; box = document.body.appendChild(document.createElement('div')); root = createRoot(box) })
afterEach(() => { act(() => root.unmount()); box.remove() })
const draw = (node: ReactNode) => act(() => root.render(node))
const PLACES = ['Home', 'Inbox', 'Docs', 'Tables', 'Money', 'People'].map((label) => ({ id: label.toLowerCase(), label })), SET = { id: 'set', label: 'Settings', aside: true }
const bar = (current: string, more: object = {}) => draw(h(NotchFrame, { brand: { name: 'Quay' }, places: [...PLACES, SET], current, end: 'me', children: 'page', ...more }))
const here = () => [...box.querySelectorAll('[data-here]')].map((one) => one.textContent), row = () => [...box.querySelectorAll('.bos-notch-bit > ul > li:not([data-rest], [data-aside])')].map((one) => one.textContent)

it('fits as many places as there is room for, and keeps room for the widest name More can take', () => {
  const wide = [80, 80, 80, 80, 80, 80]
  expect(fitPlaces(wide, [], 600)).toBe(Number.POSITIVE_INFINITY)
  expect(fitPlaces(wide, [100], 420)).toBe(3)
  expect(fitPlaces([80, 80, 80, 200, 80], [], 460)).toBe(2)
  expect(fitPlaces([80, 80, 80, 200, 80], [], 160)).toBe(0)
})
it('shows the same places in the same order wherever you are, and marks the one you are in', () => {
  const seen = PLACES.map((one) => { bar(one.id); expect(here()).toEqual([one.label]); expect(box.querySelector('[aria-current=page]')?.textContent).toBe(one.label); return row() })
  for (const one of seen) expect(one).toEqual(PLACES.map((place) => place.label))
})
it('shows the same places at the same width, whoever came and went before', () => {
  frame = 1000; bar('home'); const alone = row(); expect(alone).toEqual(PLACES.map((one) => one.label))
  end = 200; act(() => { for (const tell of watching) tell() }); expect(row().length).toBeLessThan(alone.length)
  end = 120; act(() => { for (const tell of watching) tell() }); expect(row()).toEqual(alone)
})
it('measures the row again when the letters arrive, however late', () => {
  frame = 1000; place = 80; bar('home'); expect(row()).toHaveLength(PLACES.length)
  place = 130; act(() => { letters.dispatchEvent(new Event('loadingdone')) }); const late = row(); expect(late.length).toBeLessThan(PLACES.length)
  act(() => root.unmount()); root = createRoot(box); bar('home'); expect(row()).toEqual(late)
})
it('names the place behind More on its button, with the row as it was', () => {
  frame = 720; bar('home'); expect(row()).toEqual(['Home', 'Inbox', 'Docs']); expect(box.querySelector('.bos-notch-rest')?.className).toContain('bos-notch-out')
  bar('people'); expect(row()).toEqual(['Home', 'Inbox', 'Docs']); expect(here()).toEqual(['People, More'])
  act(() => box.querySelector<HTMLButtonElement>('.bos-notch-rest > button')!.click()); expect([...box.querySelectorAll('.bos-notch-rest li')].map((one) => one.textContent)).toEqual(['Tables', 'Money', 'People'])
})
it('scrolls the sheet behind More and never its columns, which would go on to the side where nobody finds them', () => {
  frame = 720; bar('home'); act(() => box.querySelector<HTMLButtonElement>('.bos-notch-rest > button')!.click())
  expect(box.querySelector('.bos-notch-rest > .bos-notch-all.bos-notch-out > ul')?.id).toBe(box.querySelector('.bos-notch-rest > button')!.getAttribute('aria-controls'))
  const css = readFileSync(join(import.meta.dirname, '../src/loved/loved.css'), 'utf8'), columns = css.match(/[^{}]*notch[^{}]*\{[^{}]*column-count[^{}]*\}/g) ?? []
  expect(columns).toHaveLength(1); expect(columns[0]).not.toMatch(/block-size|overflow/); expect(css).toMatch(/\.bos-notch-all \{[^}]*overflow-y: auto/)
})
it('stands a place that is never in the row at its end while you are in it, and nowhere else', () => {
  bar('set'); expect(here()).toEqual(['Settings']); expect(row()).toEqual([...PLACES.map((one) => one.label), 'Settings'])
  bar('home'); expect(row()).toEqual(PLACES.map((one) => one.label))
})
it('raises nothing where you are in no place at all', () => { bar('nowhere'); expect(here()).toEqual([]); expect(box.querySelector<HTMLElement>('.bos-notch-row')?.dataset.rise).toBe('none') })
it('folds to one button where three do not fit', () => {
  frame = 560; bar('docs'); expect(box.querySelector('.bos-notch-now')?.textContent).toBe('Docs'); expect(box.querySelector('.bos-notch-now')?.hasAttribute('data-here')).toBe(true)
})
it('says what is left of the frame in the dark, and what stands on the page in the page', () => {
  bar('docs'); expect([...box.querySelectorAll('.bos-notch-bit > ul > li:not([data-aside])')].filter((one) => !one.classList.contains('bos-notch-out')).map((one) => one.textContent)).toEqual(['Docs'])
  expect(box.querySelector('[data-at=start]')?.classList.contains('bos-notch-out')).toBe(true); expect(box.querySelector('[data-at=end]')?.classList.contains('bos-notch-out')).toBe(true)
})
it('keeps the word of a button that shows only its icon', () => {
  draw(h('div', null, h(Do, { icon: null, label: 'New page', 'data-square': '' }), h(DoFiles, { icon: null, label: 'Add files', onFiles: () => {} })))
  const button = box.querySelector('button')!; expect(button.textContent).toBe('New page'); expect(button.title).toBe('New page'); expect(button.dataset.square).toBe(''); expect(box.querySelector('label')?.textContent).toBe('Add files')
})
it('makes a row of the account menu a switch', () => {
  const pick = vi.fn(); draw(h(AccountMenu, { person: { name: 'Hana' }, face: 'open', groups: [[{ id: 'night', label: 'Dark screen', drawing: h(DaySky, { dark: true }), checked: true, onPick: pick, stay: true }]] }))
  const row = box.querySelector<HTMLElement>('[data-row=night]')!; expect(row.getAttribute('role')).toBe('switch'); expect(row.getAttribute('aria-checked')).toBe('true'); expect(row.querySelector('button')).toBeNull(); act(() => row.click()); expect(pick).toHaveBeenCalledOnce()
})
it('slides to another place, and never because a name or a letter arrived', () => {
  const edge = () => box.querySelector<HTMLElement>('.bos-notch-row')!, slides = () => edge().hasAttribute('data-slide'), now = vi.spyOn(performance, 'now').mockReturnValue(10_000)
  bar('docs'); expect(edge().dataset.rise).toBe('on'); expect(slides()).toBe(false)
  bar('docs', { brand: { name: 'A firm whose name came late' } }); expect(slides()).toBe(false)
  place = 130; act(() => letters.dispatchEvent(new Event('loadingdone'))); act(() => { for (const tell of watching) tell() }); expect(slides()).toBe(false)
  bar('money'); expect(slides()).toBe(true)
  now.mockReturnValue(10_300); act(() => { for (const tell of watching) tell() }); expect(slides()).toBe(true)
  now.mockReturnValue(10_600); act(() => { for (const tell of watching) tell() }); expect(slides()).toBe(false)
  now.mockRestore()
})
it('gives the firm’s name and the bell’s number their room before they are there, so the menu never jumps aside', () => {
  const read = (at: string) => readFileSync(join(import.meta.dirname, at), 'utf8')
  const first = (alone?: boolean) => draw(h(BoxContext.Provider, { value: new Box(memorySource(), bare({ name: 'Paper Moon' })) }, h(HouseFirst, { mark: null, name: 'Paper Moon', alone })))
  first(); expect(box.querySelector('.dp-switch-btn .dp-switch-label')?.textContent).toBe('Paper Moon'); expect(box.querySelector('.dp-switch-chev')).not.toBeNull()
  first(true); expect(box.querySelector('.dp-switch-chev')).toBeNull()
  expect(read('../workspace/src/os.tsx')).toMatch(/<Suspense fallback=\{<HouseFirst /); expect(read('../workspace/src/workspace.css')).toContain('.ws-bell:is([data-coming], :has(> i:not([data-dot]))) { inline-size: 46px')
})
