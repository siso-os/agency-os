// @vitest-environment jsdom
// The page's half (base/held.ts): what it tells the app round it, and which of its words it follows.
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { hold, isHeld, letGo, routeOf, tell } from '../workspace/src/base/held.ts'

const DESK = 'https://app.example.test', by = { by: [DESK], protocol: 'desk.app.v1', app: 'agency' }
const above = { postMessage: vi.fn() }
const says = (data: object, origin = DESK, source: unknown = above) => window.dispatchEvent(new MessageEvent('message', { data: { protocol: 'desk.app.v1', ...data }, origin, source: source as Window }))
beforeEach(() => { vi.stubGlobal('parent', above); Object.defineProperty(window, 'parent', { value: above, configurable: true }); above.postMessage.mockClear(); location.hash = '#/people' })
afterEach(() => { letGo(); delete document.documentElement.dataset.held; delete document.documentElement.dataset.mode; Object.defineProperty(window, 'parent', { value: window, configurable: true }); vi.unstubAllGlobals() })

it('is an ordinary page when nobody holds it', () => { Object.defineProperty(window, 'parent', { value: window, configurable: true }); hold(by); expect(isHeld()).toBe(false); hold(undefined); expect(isHeld()).toBe(false) })

it('says it is ready to that app alone, and again when greeted', () => {
  hold(by)
  expect(above.postMessage.mock.calls).toEqual([[{ protocol: 'desk.app.v1', type: 'ready', app: 'agency' }, DESK]])
  tell({ type: 'route', route: routeOf('#/people/ann?tab=pay') })
  above.postMessage.mockClear(); says({ type: 'hello' })
  expect(above.postMessage.mock.calls.map(([one]) => (one as { type: string }).type)).toContain('ready')
  expect(above.postMessage.mock.calls).toContainEqual([{ protocol: 'desk.app.v1', type: 'route', route: { path: '/people/ann', search: '?tab=pay' } }, DESK])
})

it('goes where it is told, without a second step for the way back', () => {
  hold(by); const steps = history.length
  says({ type: 'navigate', route: { path: '/rota', search: '?embed=desk&week=2' } })
  expect(location.hash).toBe('#/rota?week=2'); expect(history.length).toBe(steps)
  says({ type: 'navigate', route: { path: '/', search: '' } }); expect(location.hash).toBe('#/home')
})

it('follows its day and night, whatever this person chose for our own frame', async () => {
  hold(by); says({ type: 'theme', mode: 'dark' }); expect(document.documentElement.dataset.mode).toBe('dark')
  document.documentElement.dataset.mode = 'light'
  await vi.waitFor(() => expect(document.documentElement.dataset.mode).toBe('dark'))
})

it('hears nobody else', () => {
  hold(by)
  says({ type: 'navigate', route: { path: '/rota', search: '' } }, 'https://evil.example')
  says({ type: 'navigate', route: { path: '/rota', search: '' } }, DESK, window)
  says({ protocol: 'other', type: 'navigate', route: { path: '/rota', search: '' } })
  for (const path of ['//evil.example', '/../x', 'javascript:1', '/a b']) says({ type: 'navigate', route: { path, search: '' } })
  expect(location.hash).toBe('#/people')
})
