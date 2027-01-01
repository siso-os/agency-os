// @vitest-environment jsdom
// From the help drawer of any page: the walk through every page, and the light on the page's own buttons. Pressed, not read from the source.
import { act, createElement as el } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { endRound, useRound } from '../workspace/src/every-page/ask.ts'
import { howOver, useHow } from '../workspace/src/every-page/how.ts'
import HelpDrawer from '../workspace/src/learn/help-drawer.tsx'
import { closeLearn, openLearn, useLearnState } from '../workspace/src/learn/state.ts'

let root: Root, seen: { round: ReturnType<typeof useRound>; how: ReturnType<typeof useHow>; open: boolean }
function Seen() { seen = { round: useRound(), how: useHow(), open: useLearnState().open }; return null }
const open = async (pageId: string) => {
  const box = new Box(memorySource(), bare({ name: 'Team', places: ['home', 'orders'] }, { toured: 1 }))
  await act(async () => root.render(el(BoxContext.Provider, { value: box }, el(Seen), el(HelpDrawer, { pageId }))))
  await act(async () => openLearn('page'))
}
const button = (says: string) => [...document.querySelectorAll('button')].find((one) => one.textContent === says)
const press = (says: string) => act(async () => button(says)!.click())

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
  // jsdom has the dialog, not its opening.
  Object.assign(HTMLDialogElement.prototype, { showModal(this: HTMLDialogElement) { this.open = true }, close(this: HTMLDialogElement) { this.open = false } })
  const at = document.createElement('div'); document.body.append(at); root = createRoot(at)
})
afterEach(async () => { await act(async () => { endRound(); howOver(); closeLearn(); root.unmount() }); document.body.replaceChildren(); vi.unstubAllGlobals() })

it('begins the walk through every page, and gets out of its way', async () => {
  await open('orders')
  expect(seen).toMatchObject({ round: null, open: true })
  await press('Walk through every page')
  expect(seen).toMatchObject({ round: { greet: true }, open: false })
})

it('shows how this page is used on the page itself', async () => {
  await open('orders')
  await press('Show me on the page')
  expect(seen).toMatchObject({ how: 'orders', open: false })
})

it('offers no light on a page that has no steps of its own', async () => {
  await open('a-page-nobody-wrote')
  expect(button('Show me on the page')).toBeUndefined()
  expect(button('Walk through every page')).toBeDefined()
})
