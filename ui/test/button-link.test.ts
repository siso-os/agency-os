// @vitest-environment jsdom
// A link drawn as the kit's button (ui/src/button). Base UI warns in a test build only, so a live build never says that a link was
// drawn as a real button; there it is just a link that says type="button" and that Space does not press.
import { act, createElement as h } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Button } from '../src/button/button.tsx'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
let shut = () => {}
async function draw(node: ReturnType<typeof h>) {
  const said = vi.spyOn(console, 'error').mockImplementation(() => {}), host = document.body.appendChild(document.createElement('div')), root = createRoot(host)
  shut = () => { act(() => root.unmount()); host.remove(); said.mockRestore() }
  await act(async () => root.render(node))
  return { at: host.querySelector<HTMLElement>('[data-slot="button"]')!, said: said.mock.calls.map((one) => String(one[0])) }
}
afterEach(() => shut())

describe('a link that looks like a button', () => {
  it('is told to Base UI by the kit itself: no warning, no type of a button, and Space opens it', async () => {
    const pressed = vi.fn((event: Event) => event.preventDefault()), { at, said } = await draw(h(Button, { render: h('a', { href: '#/papers/p2' }) }, 'Sign'))
    expect(said).toEqual([])
    expect([at.tagName, at.getAttribute('href'), at.getAttribute('type')]).toEqual(['A', '#/papers/p2', null])
    at.addEventListener('click', pressed)
    act(() => { for (const type of ['keydown', 'keyup']) at.dispatchEvent(new KeyboardEvent(type, { key: ' ', bubbles: true, cancelable: true })) })
    expect(pressed).toHaveBeenCalledTimes(1)
  })
  it('leaves a real button a real button, drawn by the kit or handed in', async () => {
    for (const render of [undefined, h('button', { type: 'button' })]) {
      const { at, said } = await draw(h(Button, { render }, 'Save'))
      expect([said, at.tagName, at.getAttribute('type'), at.getAttribute('role')]).toEqual([[], 'BUTTON', 'button', null])
      shut(); shut = () => {}
    }
  })
})
