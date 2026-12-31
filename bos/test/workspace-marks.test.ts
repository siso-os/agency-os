// @vitest-environment jsdom
// The mark of the place a line leads to, as the news wears it: in colour while it is new, in one line once it is read.
import { act, createElement as h } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import { modulesFor } from '../workspace/src/all.tsx'
import { MarkOf, Marked } from '../workspace/src/base/marked.tsx'
import { ModulesContext } from '../workspace/src/modules.tsx'

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
it('goes by the address, waits for the drawings with what stands there now, and leaves a place without one alone', async () => {
  const at = document.body.appendChild(document.createElement('div')), root = createRoot(at), marks = () => [...at.querySelectorAll('.bos-mark')].map((one) => [one.getAttribute('data-mark'), one.hasAttribute('data-quiet')])
  const show = h(ModulesContext, { value: modulesFor('en') }, h(MarkOf, { href: '#/orders/12' }), h(MarkOf, { href: '#/talk/all/at/3', quiet: true }), h(MarkOf, { href: '#/nowhere' }), h(Marked, { id: 'nowhere', icon: h('i') }), h(Marked, { id: 'wins', icon: h('b') }))
  act(() => root.render(show)); expect(at.querySelector('b')).not.toBeNull()
  await act(async () => { await vi.waitFor(() => expect(marks().length).toBeGreaterThan(0), { timeout: 20_000 }) })
  expect(marks()).toEqual([['orders', false], ['talk', true], ['wins', false]]); expect(at.querySelector('b')).toBeNull(); expect(at.querySelectorAll('i')).toHaveLength(1)
  act(() => root.unmount()); at.remove()
})
