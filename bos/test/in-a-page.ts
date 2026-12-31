// A browser's page inside a run that also holds the real server: the server needs Node, so the whole run cannot be `jsdom`. Imported before React is.
import { createRequire } from 'node:module'

// jsdom comes without its types: what is taken from it is named here.
const { JSDOM } = createRequire(import.meta.url)('jsdom') as { JSDOM: new (html: string, how: { url: string; pretendToBeVisual: boolean }) => { window: Window & typeof globalThis } }
const page = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://team.test/', pretendToBeVisual: true }).window
for (const name of ['document', 'location', 'history', 'localStorage', 'sessionStorage', 'HTMLElement', 'HTMLInputElement', 'HTMLSelectElement', 'HTMLTextAreaElement', 'HTMLButtonElement', 'HTMLFormElement', 'SVGElement', 'Element', 'Node', 'NodeFilter', 'ShadowRoot', 'DocumentFragment', 'MutationObserver', 'KeyboardEvent', 'MouseEvent', 'FocusEvent', 'InputEvent', 'getComputedStyle', 'requestAnimationFrame', 'cancelAnimationFrame'] as const) {
  const is = (page as unknown as Record<string, unknown>)[name]
  Object.defineProperty(globalThis, name, { configurable: true, writable: true, value: typeof is === 'function' && !/^[A-Z]/.test(name) ? (is as (...all: unknown[]) => unknown).bind(page) : is })
}
class Watch { observe() { /* nothing is measured here */ } unobserve() { /* the same */ } disconnect() { /* the same */ } }
const more = { matchMedia: (media: string) => ({ media, matches: false, addEventListener() { /* never changes */ }, removeEventListener() { /* the same */ }, addListener() { /* the same */ }, removeListener() { /* the same */ } }), ResizeObserver: Watch, IntersectionObserver: Watch }
Object.assign(globalThis, more, { window: page }); Object.assign(page, more)
page.Element.prototype.scrollIntoView = () => { /* nothing scrolls */ }
// Nor is a <dialog> drawn: the two calls a sheet makes.
page.HTMLDialogElement.prototype.showModal = function () { this.open = true }
page.HTMLDialogElement.prototype.close = function () { this.open = false }
export { page }
