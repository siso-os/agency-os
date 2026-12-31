// @vitest-environment jsdom
// Chat on a phone: every talk on one page, the one that spoke last on top.
import { act, createElement as h } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { ToastProvider } from '@siso-blocks/bos'
import { setLocale } from '@siso-blocks/ui'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { sample } from '../workspace/src/sample.ts'
import AllTalks from '../workspace/src/talk/all.tsx'
import { sayIn, unreadIn } from '../workspace/src/talk/rooms.ts'
import { draftAt, keepDraft } from '../workspace/src/talk/draft.ts'

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
let at: HTMLElement, root: ReturnType<typeof createRoot>, box: Box
beforeEach(() => { setLocale('en'); localStorage.clear(); box = new Box({ read: async () => ({}), write: async () => {} }, sample()); box.me = 'ines'; at = document.body.appendChild(document.createElement('div')); root = createRoot(at); act(() => root.render(h(ToastProvider, null, h(BoxContext, { value: box }, h(AllTalks))))) })
afterEach(() => { act(() => root.unmount()); at.remove() })
const lines = () => [...at.querySelectorAll<HTMLElement>('.ws-all-list > li:has(a time)')], line = (id: string) => at.querySelector<HTMLElement>(`a[href="#/talk/${id}"]`)!.closest('li')!

it('puts the talk somebody just wrote in on top, with what was said and how many are new', () => {
  const room = box.all('room').find((one) => one.name === 'Everyone')!, before = unreadIn(box, room)
  act(() => { box.put('message', { id: 'm-now', room: room.id, by: 'marcus', at: Date.now() + 60_000, words: 'Soup is on', marks: {} }) })
  const [first] = lines(); expect(first?.textContent).toContain('Everyone'); expect(first?.textContent).toContain('Marcus: Soup is on')
  expect(line(room.id).querySelector('i')?.textContent).toBe(`${before + 1} new`)
})
it('says it was you, and that something is half written', () => {
  const room = box.all('room').find((one) => one.name === 'Lunch')!
  act(() => { sayIn(box, room, 'I bring bread') }); expect(line(room.id).textContent).toContain('You: I bring bread')
  act(() => { keepDraft(draftAt(box.me, room.id), { words: 'and also' }) }); expect(line(room.id).textContent).toContain('Not sent yet')
})
