// @vitest-environment jsdom
// The way back on a phone is told of twice, by `popstate` and by `hashchange`. The page that leaves is photographed in between, so only the first may turn it.
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, expect, it, vi } from 'vitest'

const slides: (() => unknown)[] = []
let root: Root | undefined
beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  vi.stubGlobal('matchMedia', (ask: string) => ({ matches: ask.includes('max-width'), addEventListener() {}, removeEventListener() {} }))
  Object.assign(document, { startViewTransition: (draw: () => unknown) => { slides.push(draw); return { finished: Promise.resolve(), ready: Promise.resolve(), skipTransition() {} } } })
})
afterEach(() => { act(() => root?.unmount()); slides.length = 0; vi.unstubAllGlobals() })

it('draws the page before once, when the slide asks for it, and not at the second word', async () => {
  const { useTurns } = await import('../workspace/src/base/turn.ts'), { usePath } = await import('../workspace/src/base/words.ts')
  const App = () => { useTurns((path) => path.length - 1); return createElement('p', null, usePath().join('/')) }
  const box = document.body.appendChild(document.createElement('div')), said = () => box.textContent, tell = (what: string) => act(async () => { window.dispatchEvent(new Event(what)) })
  history.replaceState(null, '', '#/orders'); root = createRoot(box); await act(async () => root!.render(createElement(App)))

  history.pushState(null, '', '#/orders/1033'); await tell('popstate'); expect(slides).toHaveLength(1)
  await act(async () => { await slides.pop()!() }); expect(said()).toBe('orders/1033')

  history.replaceState({ ws: 0 }, '', '#/orders'); await tell('popstate'); expect(slides).toHaveLength(1)
  await tell('hashchange'); expect(said()).toBe('orders/1033'); expect(slides).toHaveLength(1)
  await act(async () => { await slides.pop()!() }); expect(said()).toBe('orders')
})
