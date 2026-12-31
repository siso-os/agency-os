// @vitest-environment jsdom
// Pages that come when they are wanted, and quietly before that.
import { act, Component, createElement as h, Suspense, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, expect, it, vi } from 'vitest'
import { Missing, late, useAhead, useAheadAll } from '../workspace/src/base/late.ts'

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
let end = () => {}
const draw = (node: Parameters<ReturnType<typeof createRoot>['render']>[0]) => { const box = document.createElement('div'), root = createRoot(box); end = () => act(() => root.unmount()); act(() => root.render(node)); return box }
afterEach(() => { end(); vi.useRealTimers(); vi.unstubAllGlobals(); sessionStorage.clear() })

it('draws what was fetched ahead at once, without the waiting page', async () => {
  vi.useFakeTimers(); vi.stubGlobal('requestIdleCallback', (run: () => void) => { run() })
  const small = vi.fn(async () => ({ default: () => 'the page' })), large = vi.fn(async () => ({ default: () => 'the board' })), Small = late(small), Large = late(large, 'large'), page = (one: typeof Small) => h(Suspense, { fallback: 'waiting' }, h(one))
  const Ahead = () => { useAhead([Small, Large]); return null }
  draw(h(Ahead)); expect(small).not.toHaveBeenCalled(); await act(() => vi.advanceTimersByTimeAsync(2_000)); expect(small).toHaveBeenCalledOnce(); expect(large).not.toHaveBeenCalled(); end()
  expect(draw(page(Small)).textContent).toBe('the page'); expect(small).toHaveBeenCalledOnce(); end()
  expect(draw(page(Large)).textContent).toBe('waiting'); expect(large).toHaveBeenCalledOnce()
})
it('fetches ahead the three pages of the menu, what their code brings, and no other', async () => {
  vi.useFakeTimers(); vi.stubGlobal('requestIdleCallback', (run: () => void) => { run() })
  const asked: string[] = [], named = (name: string, more = () => {}) => late(async () => { asked.push(name); more(); return { default: () => name } })
  const home = named('home'), money = named('money', () => { named('money: a piece') }), inbox = named('inbox')
  named('docs'); named('people')
  const Ahead = () => { useAhead([home, money, inbox]); return null }
  draw(h(Ahead)); await act(() => vi.advanceTimersByTimeAsync(2_000))
  expect(asked).toEqual(['home', 'money', 'inbox', 'money: a piece'])
})
it('says that a piece is missing when the house does not answer, and never loads the page anew then', async () => {
  vi.stubGlobal('fetch', async () => { throw new Error('no line') }); vi.spyOn(console, 'error').mockImplementation(() => {})
  let said: unknown
  class Hold extends Component<{ children: ReactNode }, { broke: boolean }> { override state = { broke: false }; static getDerivedStateFromError() { return { broke: true } } override componentDidCatch(error: unknown) { said = error } override render() { return this.state.broke ? 'broke' : this.props.children } }
  vi.useFakeTimers(); const load = vi.fn(async () => { throw new Error('404') }), Gone = late(load as never), box = document.createElement('div'), root = createRoot(box); end = () => act(() => root.unmount())
  await act(async () => { root.render(h(Hold, null, h(Suspense, { fallback: 'waiting' }, h(Gone)))) }); expect(box.textContent).toBe('waiting')
  await act(() => vi.advanceTimersByTimeAsync(5_000)); expect(load).toHaveBeenCalledTimes(4); expect(box.textContent).toBe('broke'); expect(said).toBeInstanceOf(Missing); expect(sessionStorage.getItem('ws-anew')).toBeNull()
})

it('asks again for a piece that did not come, and shows the page when it is there a breath later', async () => {
  vi.useFakeTimers(); let tries = 0
  const Shy = late(async () => { if (++tries < 3) throw new Error('Failed to fetch dynamically imported module'); return { default: () => 'the page' } }), box = draw(h(Suspense, { fallback: 'waiting' }, h(Shy)))
  await act(() => vi.advanceTimersByTimeAsync(400)); expect(box.textContent).toBe('waiting')
  await act(() => vi.advanceTimersByTimeAsync(1_300)); expect(box.textContent).toBe('the page'); expect(tries).toBe(3); expect(sessionStorage.getItem('ws-anew')).toBeNull()
})
it('does not keep somebody waiting who has no connection at all', async () => {
  vi.stubGlobal('fetch', async () => { throw new Error('no line') }); vi.stubGlobal('navigator', { onLine: false }); vi.spyOn(console, 'error').mockImplementation(() => {}); vi.useFakeTimers()
  const load = vi.fn(async () => { throw new Error('no line') }), Gone = late(load as never)
  class Hold extends Component<{ children: ReactNode }, { broke: boolean }> { override state = { broke: false }; static getDerivedStateFromError() { return { broke: true } } override render() { return this.state.broke ? 'broke' : this.props.children } }
  const box = draw(h(Hold, null, h(Suspense, { fallback: 'waiting' }, h(Gone)))); await act(() => vi.advanceTimersByTimeAsync(50)); expect(load).toHaveBeenCalledOnce(); expect(box.textContent).toBe('broke')
})

it('leaves menu pages on demand on a touch screen', async () => {
  vi.useFakeTimers()
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(pointer: coarse)' }))
  const load = vi.fn(async () => ({ default: () => 'orders' })), Orders = late(load)
  function Ahead() { useAhead([Orders]); return null }
  draw(h(Ahead))
  await act(() => vi.advanceTimersByTimeAsync(5_000))
  expect(load).not.toHaveBeenCalled()
  await Orders.ready()
  expect(load).toHaveBeenCalledOnce()
})
it('loads the page anew at once after a new version, instead of asking four times for a piece that is gone', async () => {
  const mine = document.createElement('script'); mine.type = 'module'; mine.setAttribute('src', '/assets/begin-OLD.js'); mine.async = true
  const own = vi.spyOn(document, 'querySelector').mockImplementation((all: string) => (all.startsWith('script[type="module"]') ? mine : null)), asked = vi.fn(async (_: string, how?: { method?: string }) => (how?.method === 'HEAD' ? { ok: true } : { ok: true, text: async () => '<script type="module" src="/assets/begin-NEW.js"></script>' }))
  vi.stubGlobal('fetch', asked); vi.spyOn(console, 'error').mockImplementation(() => {}); const reload = vi.fn(); vi.stubGlobal('location', { pathname: '/workspace', search: '', reload })
  vi.useFakeTimers(); const load = vi.fn(async () => { throw new Error('404') }), Gone = late(load as never), box = draw(h(Suspense, { fallback: 'waiting' }, h(Gone)))
  await act(() => vi.advanceTimersByTimeAsync(100)); own.mockRestore()
  expect(load).toHaveBeenCalledOnce(); expect(reload).toHaveBeenCalledOnce(); expect(box.textContent).toBe('waiting'); expect(sessionStorage.getItem('ws-anew')).not.toBeNull()
})
it('fetches every page of a round ahead, on a touch screen as well, one after the other', async () => {
  vi.useFakeTimers(); vi.stubGlobal('requestIdleCallback', (run: () => void) => { run() }); vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(pointer: coarse)' }))
  const loads = [1, 2, 3].map((n) => vi.fn(async () => ({ default: () => `page ${n}` }))), pages = loads.map((one) => late(one))
  const Ahead = () => { useAheadAll(pages); return null }
  draw(h(Ahead)); await act(() => vi.advanceTimersByTimeAsync(400)); expect(loads[0]).not.toHaveBeenCalled()
  await act(() => vi.advanceTimersByTimeAsync(1_000)); for (const one of loads) expect(one).toHaveBeenCalledOnce()
})
