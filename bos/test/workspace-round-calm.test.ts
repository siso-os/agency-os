// @vitest-environment jsdom
// Nothing lies over the button that goes on while somebody walks through every page: a goal that was reached waits until the round is over.
import { act, createElement as h } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, expect, it } from 'vitest'
import { ToastProvider } from '@siso-blocks/ui'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { beginRound, endRound } from '../workspace/src/every-page/ask.ts'
import { Moment } from '../workspace/src/numbers/goals.tsx'
import { shop } from '../workspace/src/sample/shop/open.ts'

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
afterEach(() => { act(() => endRound()); document.body.innerHTML = ''; localStorage.clear() })

it('holds a goal that was reached until the round is over, and then shows it once', async () => {
  const held = await shop(), box = new Box(memorySource(), held as never), goal = box.all('goal')[0]!
  box.put('goal', { ...goal, name: 'Four good weeks', won: { at: Date.now() - 1000, value: 5, who: [] } } as never)
  const root = createRoot(document.body.appendChild(document.createElement('div'))), cheer = () => document.querySelector('.ws-num-moment[role="dialog"]')
  act(() => beginRound())
  await act(async () => { root.render(h(BoxContext.Provider, { value: box }, h(ToastProvider, null, h(Moment)))) })
  expect(cheer()).toBeNull()
  act(() => endRound()); expect(cheer()?.textContent).toContain('Four good weeks')
  await act(async () => { [...cheer()!.querySelectorAll('button')].at(-1)!.click() }); expect(cheer()).toBeNull()
  act(() => root.unmount())
})
