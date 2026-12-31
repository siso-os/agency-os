// @vitest-environment jsdom
// "Other ways to show it" are buttons with a small picture on each. A button in a button is not valid: React says so in the console, and a
// screen reader reads the inner ones. So a picture has buttons only where pressing a part opens something.
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { Draw } from '../workspace/src/numbers/draw.tsx'
import { answerTo } from '../workspace/src/numbers/facts.ts'
import { sample } from '../workspace/src/sample.ts'

vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
it.each(['lying', 'ring', 'nest'] as const)('%s has no button in it on a button, and one for each part that opens', (as) => {
  const box = new Box(memorySource(), { ...bare({ name: 'Test' }), ...sample() }), card = box.all('card').find((one) => (answerTo(box, one.ask)?.dots.filter((dot) => dot.value).length ?? 0) > 1)!
  const buttons = (onOpen?: () => void) => {
    const host = document.createElement('div'), root = createRoot(host)
    act(() => { root.render(createElement(BoxContext, { value: box }, createElement(Draw, { answer: answerTo(box, card.ask)!, as, height: 84, width: 160, label: '', small: true, onOpen }))) })
    const found = host.querySelectorAll('button').length, parts = host.querySelectorAll('li').length
    act(() => { root.unmount() }); return { found, parts }
  }
  expect(buttons().parts).toBeGreaterThan(1); expect(buttons().found).toBe(0)
  const opens = buttons(() => {}); expect(opens.found).toBe(opens.parts)
})
