// @vitest-environment jsdom
// The Screens page of a business that has none. It opens the maker, and nobody has asked for the keyboard yet: on a phone a field in
// focus takes the bar at the thumb away, and the page had no way out (found on the published demo, 30 December).
import { act, createElement as h } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, expect, it } from 'vitest'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { sample } from '../workspace/src/sample.ts'
import Screens from '../workspace/src/screens/screens.tsx'

let leave = () => {}
afterEach(() => leave())
async function show(path: string[]) {
  const box = new Box({ read: async () => ({}), write: async () => {} }, { ...sample(), screen: [] }); box.me = 'ines'
  const at = document.body.appendChild(document.createElement('div')), root = createRoot(at)
  leave = () => { act(() => root.unmount()); at.remove() }
  await act(async () => { root.render(h(BoxContext, { value: box }, h(Screens, { path }))) })
  return at.querySelector('textarea')
}

it('leaves the keyboard alone until somebody asks for a new screen', async () => {
  const field = await show([]); expect(field).not.toBeNull(); expect(document.activeElement).not.toBe(field)
})
it('has the words at once after a press on New', async () => {
  const field = await show(['new']); expect(field).not.toBeNull(); expect(document.activeElement).toBe(field)
})
