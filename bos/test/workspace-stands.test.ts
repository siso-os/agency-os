// @vitest-environment jsdom
// From one page to the next: the page before stands until the new one can be drawn, a slow one shows its outline under its own name, the
// last press wins, a broken page keeps its fault to itself, and the way back finds the page where it was scrolled to.
import { act, createElement as h, Suspense, type ComponentType, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { arrival, arrived, whenHere } from '../workspace/src/base/arrival.ts'
import { Catch } from '../workspace/src/base/catch.tsx'
import { late, useWarm } from '../workspace/src/base/late.ts'
import { useStands, useTurns } from '../workspace/src/base/turn.ts'
import { useHashQuery } from '../workspace/src/base/url-state.ts'
import { PageAt, go, usePath } from '../workspace/src/base/words.ts'

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
let end = () => {}
const box = () => document.querySelector('#here')!
const press = (...at: string[]) => act(async () => { go(...at); window.dispatchEvent(new HashChangeEvent('hashchange')) })
const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
/** A small workspace: the lit tab, then the page inside `.ws-main` as os.tsx lays it. */
function open(pages: Record<string, ComponentType>, draws: string[] = []) {
  const Shell = () => {
    const { pressed, stands, outlined } = useStands(), at = stands[0] ?? 'home', Page = pages[at]!
    useTurns((path) => path.length - 1); draws.push(at)
    return h('div', {}, h('nav', {}, pressed[0] ?? 'home'), h('div', { className: 'ws-main' }, h(Catch, { at: stands.join('/'), notice: () => 'broke', children: h(Suspense, { fallback: 'blank' }, outlined ? `outline of ${at}` : h(PageAt, { value: stands }, h('div', { key: at, className: 'ws-sheet' }, h(Page)))) })))
  }
  const host = document.body.appendChild(Object.assign(document.createElement('div'), { id: 'here' })), root = createRoot(host)
  end = () => { act(() => root.unmount()); host.remove() }
  act(() => root.render(h(Shell)))
}
const page = () => box().querySelector('.ws-main')!.textContent, tab = () => box().querySelector('nav')!.textContent
/** A page whose code comes when it is told to. */
const coming = (says: ReactNode) => { let come!: () => void; const Page = late(() => new Promise<{ default: ComponentType }>((there) => { come = () => there({ default: () => says }) }), 'large'); return { Page: Page as ComponentType, ready: Page.ready, come: () => act(async () => { come(); await vi.advanceTimersByTimeAsync(0) }) } }

beforeEach(() => { vi.useFakeTimers(); history.replaceState(null, '', '#/home') })
afterEach(() => { end(); end = () => {}; vi.useRealTimers() })

it('keeps the page before until the new one can be drawn, and lights the tab at once', async () => {
  const money = coming('the money'); open({ home: () => 'the home', money: money.Page })
  await press('money'); expect(tab()).toBe('money'); expect(page()).toBe('the home'); expect(arrival()).toBe('waits')
  await pass(150); expect(page()).toBe('the home')
  await money.come(); expect(page()).toBe('the money'); expect(arrival()).toBe('here')
})
it('shows the outline of the pressed place after 200 ms, and the page the moment it is there', async () => {
  const money = coming('the money'); open({ home: () => 'the home', money: money.Page })
  await press('money'); await pass(199); expect(page()).toBe('the home'); await pass(1); expect(page()).toBe('outline of money'); expect(arrival()).toBe('outline')
  await pass(10); await money.come(); expect(page()).toBe('the money')
})
it('lets the second press win, and never goes back to the first page in between', async () => {
  const money = coming('the money'), talk = coming('the talk'); open({ home: () => 'the home', money: money.Page, talk: talk.Page })
  await press('money'); await pass(250); expect(page()).toBe('outline of money')
  await press('talk'); expect(tab()).toBe('talk'); expect(page()).toBe('outline of talk')
  await money.come(); expect(page()).toBe('outline of talk'); await talk.come(); expect(page()).toBe('the talk')
})
it('comes back to the page that still stands without drawing anything else', async () => {
  const money = coming('the money'); open({ home: () => 'the home', money: money.Page })
  await press('money'); await pass(50); await press('home'); expect(tab()).toBe('home'); expect(page()).toBe('the home'); expect(arrival()).toBe('here')
  await pass(400); expect(page()).toBe('the home')
})
it('keeps a fault to the page that has it', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  open({ home: () => 'the home', bad: () => { throw new Error('no') } })
  await press('bad'); expect(page()).toBe('broke'); await press('home'); expect(page()).toBe('the home')
})
it('leaves a page its own address and query while it still stands', async () => {
  const money = coming('the money'), Home = () => { const path = usePath(), query = useHashQuery(); return `${path.join('/')} ${query.get('tab')}` }
  history.replaceState(null, '', '#/home?tab=two'); open({ home: Home, money: money.Page })
  expect(page()).toBe('home two'); await press('money'); expect(page()).toBe('home two')
})
it('tells whoever waits for the page, and a script no later than a second', async () => {
  const money = coming('the money'), here = vi.fn(), there = vi.fn(); open({ home: () => 'the home', money: money.Page })
  whenHere(here); expect(here).toHaveBeenCalledOnce()
  await press('money'); whenHere(there); void arrived().then(here); await pass(100); expect(here).toHaveBeenCalledOnce()
  await pass(150); expect(here).toHaveBeenCalledTimes(2); expect(there).not.toHaveBeenCalled(); await money.come(); expect(there).toHaveBeenCalledOnce()
})
it('fetches the page behind a link when somebody reaches for it, and not when a pointer only passes', async () => {
  const seen = vi.fn(), Warm = () => { useWarm(seen); return h('nav', {}, h('a', { href: '#/money/bills?due=1' }, h('b', {}, 'Money')), h('a', { href: '#/talk' }, 'Talk'), h('a', { href: 'https://example.com' }, 'Out')) }
  const host = document.body.appendChild(document.createElement('div')), root = createRoot(host); end = () => { act(() => root.unmount()); host.remove() }; act(() => root.render(h(Warm)))
  const [money, talk, out] = host.querySelectorAll('a'), on = (one: Element, type: string) => one.dispatchEvent(new Event(type, { bubbles: true }))
  on(money!, 'pointerover'); await pass(40); on(talk!, 'pointerover'); await pass(40); expect(seen).not.toHaveBeenCalled(); await pass(30); expect(seen.mock.calls).toEqual([['talk', false]])
  on(money!.firstElementChild!, 'pointerdown'); expect(seen).toHaveBeenLastCalledWith('money', true)
  on(money!, 'focusin'); await pass(0); expect(seen).toHaveBeenLastCalledWith('money', false); on(out!, 'pointerdown'); await pass(100); expect(seen).toHaveBeenCalledTimes(3)
})
