// @vitest-environment jsdom
import { act, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { setLocale, ToastProvider } from '@siso-blocks/ui'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { sample } from '../workspace/src/sample.ts'
import Again from '../workspace/src/live/again.tsx'
import { List } from '../workspace/src/marketing/list.tsx'
import { Log } from '../workspace/src/marketing/log.tsx'
import { Look } from '../workspace/src/marketing/look.tsx'
import Posts from '../workspace/src/marketing/posts.tsx'
import { Team } from '../workspace/src/marketing/team.tsx'
import { demoAims, weekOf } from '../workspace/src/marketing/team.ts'
import { LEAST, WEIGHTS, pushes } from '../workspace/src/marketing/push.ts'
import { goodsOf } from '../workspace/src/till/goods.ts'
import { dayKey } from '../workspace/src/fields/values.ts'
import { Week } from '../workspace/src/marketing/week.tsx'

let box: Box, host: HTMLDivElement, root: ReturnType<typeof createRoot>
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  setLocale('en')
  box = new Box(memorySource(), sample())
  host = document.body.appendChild(document.createElement('div'))
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  localStorage.clear()
  vi.unstubAllGlobals()
})
async function show(view: ReactNode) {
  await act(async () => root.render(<ToastProvider><BoxContext value={box}>{view}</BoxContext></ToastProvider>))
}
it('offers composition only on the remaining days of the week', async () => {
  const choose = vi.fn()
  await show(<Week today="2026-12-24" onOpen={vi.fn()} onDay={choose} pictureOf={() => undefined} />)
  const buttons = host.querySelectorAll<HTMLButtonElement>('.ws-mk-plus')
  expect(buttons).toHaveLength(4)
  buttons[0]!.click()
  expect(choose).toHaveBeenCalledWith('2026-12-24')
})
it('lists posts and opens the saved post with a preview and no editing hints', async () => {
  await show(<List show="" onShow={vi.fn()} onOpen={vi.fn()} pictureOf={() => undefined} />)
  expect(host.querySelector('.ws-mk-list input')).toBeTruthy()
  await show(<Posts path={['at', 'post-buns']} />)
  expect(host.querySelector('.ws-mk-one h2')?.textContent).toBeTruthy()
  expect(host.querySelector('.ws-mk-look figure')).toBeTruthy()
  expect(host.querySelector('.ws-mk-ends')).toBeNull()
})
it('shows line warnings and hides them on a saved post', async () => {
  const props = { outlets: [], words: 'before\n  \nafter', price: '1' }
  await show(<Look {...props} />)
  expect(host.querySelector('.ws-mk-ends [role=status]')).toBeTruthy()
  await show(<Look {...props} saved />)
  expect(host.querySelector('.ws-mk-ends')).toBeNull()
})
it('restores an unsaved post for its author', async () => {
  localStorage.setItem('ws-post-kept:' + box.me, JSON.stringify({ words: 'Local note' }))
  await show(<Posts path={['new']} />)
  expect(host.querySelector<HTMLTextAreaElement>('textarea[name=words]')?.value).toBe('Local note')
})
it('prevents empty activity and preserves both field limits', async () => {
  await show(<Log goods={[]} onDone={vi.fn()} />)
  expect(host.querySelector<HTMLInputElement>('input[name=what]')?.maxLength).toBe(300)
  // In a form a long note is kept whole, and the form does not send until it fits.
  const note = host.querySelector<HTMLTextAreaElement>('textarea[name=note]')!
  const write = (words: string) => act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(note, words)
    note.dispatchEvent(new Event('input', { bubbles: true }))
  })
  await write('a'.repeat(2001))
  expect([note.value.length, note.validity.valid]).toEqual([2001, false])
  await write('a'.repeat(2000))
  expect(note.validity.valid).toBe(true)
  expect(host.querySelector<HTMLButtonElement>('button[type=submit]')?.disabled).toBe(true)
})
it('names progress and caps the accessible value at the target', async () => {
  await show(<Team may today="2026-12-24" goods={[]} />)
  const bars = host.querySelectorAll('[role=progressbar]')
  expect(bars.length).toBeGreaterThan(0)
  for (const bar of bars) {
    expect(bar.getAttribute('aria-label')).toBeTruthy()
    expect(Number(bar.getAttribute('aria-valuenow'))).toBeLessThanOrEqual(100)
  }
})
it('prevents cancelling the sign-in overlay', async () => {
  // jsdom supports cancel events but lacks the modal entry point.
  const proto = HTMLDialogElement.prototype, original = Object.getOwnPropertyDescriptor(proto, 'showModal')
  Object.defineProperty(proto, 'showModal', { configurable: true, value(this: HTMLDialogElement) { this.open = true } })
  try {
    await show(<Again />)
    const cancel = new Event('cancel', { cancelable: true })
    host.querySelector('dialog')!.dispatchEvent(cancel)
    expect(cancel.defaultPrevented).toBe(true)
  } finally {
    if (original) Object.defineProperty(proto, 'showModal', original)
    else Reflect.deleteProperty(proto, 'showModal')
  }
})
it('keeps house targets ahead of demo goals and preserves live targets', () => {
  const today = '2026-12-24'
  const target = (aims: Record<string, number>, defaults?: typeof demoAims) =>
    weekOf([], aims, [], today, defaults).did.find(item => item.key === 'did:post')?.aim
  expect(target({})).toBe(10)
  expect(target({}, demoAims)).toBe(6)
  expect(target({ 'did:post': 7 }, demoAims)).toBe(7)
})
it('uses demo promotion defaults only while the house has no policy', () => {
  const goods = goodsOf(box), today = dayKey(Date.now())
  const suggestions = () => pushes(box, goods, today).list.map(({ id, score }) => [id, score])
  const live = suggestions()
  expect(live.length).toBeGreaterThan(0)
  box.demo = true
  expect(suggestions()).not.toEqual(live)
  box.patch('house', 'house', { promotion: { ...WEIGHTS, minimum: LEAST } })
  expect(suggestions()).toEqual(live)
})
