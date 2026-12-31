// @vitest-environment jsdom
// A strip opens on the choice you are in, with a piece of its neighbour on each side (base/use-strip.ts in the workspace, tabs/use-strip.ts in the kit).
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it } from 'vitest'
import { useStrip as inPages } from '../workspace/src/base/use-strip.ts'
import { useStrip as inTabs } from '../../ui/src/tabs/use-strip.ts'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
const kept: Record<string, PropertyDescriptor | undefined> = {}
/** jsdom lays nothing out: a strip `wide` px wide, of `n` choices of `each` px. */
function laid(wide: number, each: number, n: number) {
  const sizes: Record<string, (this: HTMLElement) => number> = {
    clientWidth() { return this.tagName === 'NAV' ? wide : each }, scrollWidth() { return this.tagName === 'NAV' ? each * n : each },
    offsetWidth() { return this.tagName === 'NAV' ? wide : each }, offsetLeft() { return this.tagName === 'NAV' ? 0 : [...this.parentElement!.children].indexOf(this) * each },
  }
  for (const [name, get] of Object.entries(sizes)) { const own = name.startsWith('offset') ? HTMLElement.prototype : Element.prototype; kept[name] ??= Object.getOwnPropertyDescriptor(own, name); Object.defineProperty(own, name, { configurable: true, get }) }
}
afterEach(() => { for (const [name, was] of Object.entries(kept)) if (was) Object.defineProperty(name.startsWith('offset') ? HTMLElement.prototype : Element.prototype, name, was); document.body.replaceChildren() })

function opened(useStrip: typeof inPages, n: number, at: number, piece?: number) {
  const Strip = () => createElement('nav', { ref: useStrip<HTMLElement>(String(at)), style: piece ? { '--strip-piece': piece } as object : undefined }, Array.from({ length: n }, (_, k) => createElement('a', { key: k, 'aria-current': k === at ? 'page' : undefined }, k)))
  const host = document.body.appendChild(document.createElement('div')), root = createRoot(host)
  act(() => root.render(createElement(Strip)))
  const left = host.querySelector('nav')!.scrollLeft
  act(() => root.unmount())
  return left
}

describe.each([['the pages', inPages], ['the tabs', inTabs]] as const)('a strip of %s', (_, useStrip) => {
  it.each([[360, 312, 2.5], [390, 342, 3.5]])('at %i opens with a piece on each side of the whole ones', (_width, wide, holds) => {
    const each = wide / holds, n = 14
    laid(wide, each, n)
    for (let at = 0; at < n; at++) {
      const left = opened(useStrip, n, at, .75) / each, right = left + holds
      expect(left, `choice ${at} is whole on the left`).toBeLessThanOrEqual(at + .001); expect(right, `choice ${at} is whole on the right`).toBeGreaterThanOrEqual(at + 1 - .001)
      if (left > .001) expect(left % 1 === 0, `choice ${at}: nothing cut on the left`).toBe(false)
      if (right < n - .001) expect(Math.abs(right - Math.round(right)), `choice ${at}: nothing cut on the right`).toBeGreaterThan(.2)
    }
  })
  it('a strip that says nothing of pieces keeps 24 px free, as before', () => {
    laid(300, 100, 6)
    expect(opened(useStrip, 6, 3)).toBe(124)
  })
})
