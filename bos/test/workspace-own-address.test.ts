// @vitest-environment jsdom
// Real addresses for a screen that was written for them: "/m/debts?tab=late" stands in the browser as "/?tab=late#/debts".
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useAddress, wholeOf } from '../workspace/src/own/address.ts'

const at = () => `${location.pathname}${location.search}${location.hash}`
let root: Root
beforeEach(() => { vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true); history.replaceState(null, '', '/'); root = createRoot(document.createElement('div')) })
afterEach(() => { act(() => { root.unmount() }) })
function open(path: string[] = []) {
  const result: { current: ReturnType<typeof useAddress> } = { current: undefined as never }
  act(() => { root.render(createElement(function Page() { result.current = useAddress('debts', path); return null })) })
  return { result }
}

it('keeps what stood after the question mark when it is opened from a link', () => {
  history.replaceState(null, '', '/?tab=late#/debts')
  const { result } = open(); expect([result.current.path, result.current.search, at()]).toEqual(['/m/debts', '?tab=late', '/?tab=late#/debts'])
})
it('goes on to a page of its own, and to one of ours', () => {
  history.replaceState(null, '', '/#/debts')
  const { result } = open()
  act(() => { result.current.go('?tab=today') }); expect([at(), result.current.search]).toEqual(['/?tab=today#/debts', '?tab=today'])
  act(() => { result.current.go('/m/debts/7') }); expect(at()).toBe('/#/debts/7')
  act(() => { result.current.go('/money') }); expect(at()).toBe('/#/money')
})
it('has what the screen writes with `history` itself stand where the frame still finds the page', () => {
  history.replaceState(null, '', '/#/debts'); open()
  act(() => { history.pushState(null, '', '/m/debts?tab=old') }); expect(at()).toBe('/?tab=old#/debts')
})
it('leads to no page outside', () => { open(); expect(wholeOf('/m/debts?x=1')).toBe('/?x=1#/debts'); expect(wholeOf('/people')).toBe('/#/people'); expect(wholeOf('/')).toMatch(/^\/.*#\//) })
