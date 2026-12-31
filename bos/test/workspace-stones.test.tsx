// @vitest-environment jsdom
// A stone over the water of Home: a flick throws it as far as the hand went, and a press alone throws one too.
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { Stones } from '../workspace/src/boats/stones.tsx'

vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)

it('a press skips a stone, and a flick is one throw and not two', async () => {
  const home = document.body.appendChild(document.createElement('div')), root = createRoot(home), box = new Box(memorySource(), bare({ name: 'Test' }))
  await act(async () => root.render(<BoxContext value={box}><Stones owner="Nora" still air={false}>{null}</Stones></BoxContext>))
  const water = home.querySelector('button')!, said = () => home.querySelector('[role=status] .sr-only')?.textContent
  water.setPointerCapture = () => {}
  expect(said()).toBeUndefined()
  await act(async () => water.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 })))
  expect(said()).toBe('4 skips · Personal best 4')
  const hand = (type: string, x: number) => { const event = new MouseEvent(type, { bubbles: true, clientX: x, clientY: 5 }); Object.assign(event, { isPrimary: true, pointerId: 1 }); return event }
  const now = vi.spyOn(performance, 'now').mockReturnValue(0)
  await act(async () => { water.dispatchEvent(hand('pointerdown', 0)); now.mockReturnValue(400); water.dispatchEvent(hand('pointerup', 120)) })
  const flicked = said()
  await act(async () => water.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 })))
  expect(flicked).toMatch(/^\d+ skips?/); expect(flicked).not.toMatch(/^4 /); expect(said()).toBe(flicked)
  now.mockRestore(); await act(async () => root.unmount()); home.remove()
})
