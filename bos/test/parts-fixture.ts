// What the tests of the parts share (parts.test.ts, parts-money.test.ts): the kit, a page to draw on, a hand that clicks and types.
import { act, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, vi } from 'vitest'

/** The kit, loaded once. */
export let ui: typeof import('./parts-all.ts')
export let root: Root | undefined, host: HTMLElement
let wide = true
/** A desk (true, the start of each test) or a phone. */
export const setWide = (on: boolean) => { wide = on }
beforeAll(async () => { Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true }); ui = await import('./parts-all.ts') }, 60_000)
beforeEach(() => {
  wide = true
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('min-width: 1000px') ? wide : q.includes('max-width: 767') ? !wide : false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }))
  // jsdom draws no <dialog>: the two calls a sheet makes.
  window.HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) { this.open = true }
  window.HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) { this.open = false }
  // Nor a pop-up in the browser's top layer: what is one stays hidden there, and what is hidden takes no focus.
  Object.assign(window.HTMLElement.prototype, { showPopover(this: HTMLElement) { this.removeAttribute('popover') }, hidePopover(this: HTMLElement) { this.setAttribute('popover', 'manual') } })
  ui.setLocale('vi')
})
afterEach(async () => { if (root) await clear(); document.body.innerHTML = ''; vi.useRealTimers(); vi.unstubAllGlobals() })

export async function draw(node: ReactNode) {
  host = document.createElement('div'); document.body.append(host); root = createRoot(host)
  await redraw(node)
}
export const redraw = (node: ReactNode) => act(async () => { root?.render(node) })
export const clear = async () => { await act(async () => { root?.unmount() }); root = undefined; host.remove() }
/** What a selector finds, read as a field or a dialog may be. */
export type Nut = HTMLInputElement & HTMLDialogElement
export const $ = (s: string) => document.querySelector(s) as Nut
export const $$ = (s: string) => [...document.querySelectorAll<Nut>(s)]
export const at = () => document.activeElement as Nut
export const click = (el: HTMLElement) => act(async () => { el.click() })
export const press = (el: Element, key: string, more: KeyboardEventInit = {}) => act(async () => { el.dispatchEvent(new window.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...more })) })
export async function type(el: HTMLInputElement, value: string) {
  const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')?.set
  await act(async () => { el.focus(); set?.call(el, value); el.dispatchEvent(new window.Event('input', { bubbles: true })) })
}
export const wait = (ms: number) => act(async () => { await new Promise<void>((r) => { setTimeout(r, ms) }) })

export const POTS = [
  { value: 'SP-CH28', label: 'Chảo chống dính, tặng nồi 24', hint: 'SP-CH28', codes: ['8935000012345'] },
  { value: 'SP-NG24', label: 'Nồi gang tráng men 24 cm', hint: 'SP-NG24', codes: ['8935000099999'] },
  { value: 'SP-NG2', label: 'Nồi gang tráng men 20 cm', hint: 'SP-NG2', codes: [] },
]

