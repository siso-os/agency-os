// @vitest-environment jsdom
// The search reads a little of everything there is. Should one of it break the search, the page behind it goes on, and it says so in its own place.
import { act, createElement as h } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { ToastProvider } from '@siso-blocks/ui'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { Workspace } from '../workspace/src/os.tsx'
import { sample } from '../workspace/src/sample.ts'

const on = vi.hoisted(() => ({ broken: true }))
vi.mock('../workspace/src/find.tsx', () => ({ default: () => { if (on.broken) throw new Error('one odd row'); return h('p', null, 'the search') } }))
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
let root: Root, host: HTMLElement
beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.stubGlobal('matchMedia', (media: string) => ({ matches: media.includes('min-width'), media, addEventListener() {}, removeEventListener() {} }))
  for (const name of ['IntersectionObserver', 'ResizeObserver']) vi.stubGlobal(name, class { observe() {} unobserve() {} disconnect() {} takeRecords() { return [] } })
  vi.stubGlobal('FontFace', class { async load() { return this } })
  Object.defineProperty(document, 'fonts', { value: Object.assign(new EventTarget(), { add() {}, ready: Promise.resolve() }), configurable: true })
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) { this.open = true }; HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) { this.open = false }
  Element.prototype.scrollIntoView = () => {}; Element.prototype.animate ??= (() => ({ finished: Promise.resolve(), cancel() {}, addEventListener() {} })) as never
  host = document.body.appendChild(document.createElement('div')); root = createRoot(host)
})
afterEach(async () => { await act(async () => root.unmount()); document.body.innerHTML = ''; vi.unstubAllGlobals(); vi.restoreAllMocks() })
it('a search that breaks takes nothing else down, says so in its own place, and can be tried again', async () => {
  const box = new Box(memorySource(), sample())
  await act(async () => root.render(h(ToastProvider, null, h(Workspace, { box } as never))))
  await vi.waitFor(() => act(async () => { expect(document.querySelector('.ws-main')).toBeTruthy() }), { timeout: 20_000 })
  await act(async () => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true })) })
  await vi.waitFor(() => act(async () => { expect(document.querySelector('.ws-finder-broke')?.textContent).toContain('The search broke.') }), { timeout: 20_000 })
  expect(document.querySelector('.ws-main')).toBeTruthy()
  on.broken = false; await act(async () => document.querySelector<HTMLButtonElement>('.ws-finder-broke button')!.click())
  await vi.waitFor(() => act(async () => { expect(document.querySelector('.ws-finder')?.textContent).toContain('the search') }), { timeout: 20_000 })
}, 60_000)
