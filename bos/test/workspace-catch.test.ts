// @vitest-environment jsdom
// A page that breaks is said to be broken, and nothing around it goes down with it.
import { act, createElement as h, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { Catch } from '../workspace/src/base/catch.tsx'

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
let at: HTMLElement, root: ReturnType<typeof createRoot>, broken = true
beforeEach(() => { broken = true; vi.spyOn(console, 'error').mockImplementation(() => {}); at = document.body.appendChild(document.createElement('div')); root = createRoot(at) })
afterEach(() => { act(() => root.unmount()); at.remove(); vi.restoreAllMocks() })
function Page({ of }: { of: string }) { if (of === 'bad' && broken) throw new Error('no such thing'); return h('p', null, `page ${of}`) }
function App() {
  const [of, go] = useState('good')
  return h('div', null, h('nav', null, h('button', { id: 'bad', onClick: () => go('bad') }, 'bad'), h('button', { id: 'good', onClick: () => go('good') }, 'good')), h(Catch, { at: of, notice: (again: () => void) => h('button', { id: 'again', onClick: again }, 'again'), children: h(Page, { of }) }))
}
const press = (id: string) => act(() => { at.querySelector<HTMLElement>(`#${id}`)!.click() }), says = () => at.textContent

it('says that the page broke, keeps the rest, and forgets it somewhere else', () => {
  act(() => root.render(h(App))); expect(says()).toBe('badgoodpage good')
  press('bad'); expect(says()).toBe('badgoodagain'); press('good'); expect(says()).toBe('badgoodpage good')
  press('bad'); expect(says()).toBe('badgoodagain'); press('again'); expect(says()).toBe('badgoodagain'); broken = false; press('again'); expect(says()).toBe('badgoodpage bad')
})
