// @vitest-environment jsdom
// The queue stays on the operator's filter while its delayed send can be taken back.
import { act, createElement as h } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, expect, it, vi } from 'vitest'
import { ToastProvider } from '@siso-blocks/bos'
import { bare } from '../workspace/src/bare.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Thread } from '../workspace/src/base/model.ts'
import { useFlow } from '../workspace/src/inbox/use-flow.ts'
import { answer } from '../workspace/src/inbox/threads.ts'

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })
it('cancels a reply before transport, then clears two conversations with one Undo and never crosses into another queue', async () => {
  vi.useFakeTimers()
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
  vi.stubGlobal('IntersectionObserver', class { observe() {} disconnect() {} })
  const all = ['other', 'one', 'two'].map((id): Thread => ({ id, wire: 'web', who: { name: id }, at: 1, made: 1, state: 'open', read: {} }))
  const box = new Box(memorySource(), { ...bare({ name: 'Test' }), thread: all })
  const host = document.body.appendChild(document.createElement('div')), root = createRoot(host)
  let flow!: ReturnType<typeof useFlow>
  function Demo({ id }: { id: string }) {
    flow = useFlow(id, Date.now())
    return h('div', { ref: flow.bar }, flow.status?.text, flow.status?.undo && h('button', { onClick: flow.status.undo }, 'Undo'))
  }
  const draw = (id: string) => act(async () => root.render(h(ToastProvider, null, h(BoxContext, { value: box }, h(Demo, { id })))))
  try {
    const list = all.slice(1), one = list[0]!, two = list[1]!
    await draw('one')
    const send = vi.fn((thread: Thread) => { answer(box, thread, { words: 'Test' }); return true })
    await act(async () => flow.send(one, list)(send, vi.fn(), { mine: true, until: Date.now() + 3600000 }))
    expect(location.hash).toBe('#/inbox/two')
    expect(send).not.toHaveBeenCalled()
    await draw('two')
    await act(async () => host.querySelector('button')!.click())
    await act(async () => vi.advanceTimersByTimeAsync(9000))
    expect(send).not.toHaveBeenCalled()
    expect(location.hash).toBe('#/inbox/one')
    expect(box.all('notice').filter(one => one.followUp)).toHaveLength(0)
    await draw('one')
    await act(async () => flow.move(one, list))
    await draw('two')
    await act(async () => flow.move(two, [two]))
    expect(location.hash).toBe('#/inbox')
    expect(flow.stopped).toBe(true)
    expect(host.querySelectorAll('button')).toHaveLength(1)
    await act(async () => host.querySelector('button')!.click())
    expect(box.one('thread','one')?.state).toBe('done')
    expect(box.one('thread','two')?.state).toBe('open')
    expect(location.hash).toBe('#/inbox/two')
    await act(async () => flow.send(two, [two])(send, vi.fn(), { mine: true, until: Date.now() + 3600000 }))
    await act(async () => vi.advanceTimersByTimeAsync(7000))
    expect(send).toHaveBeenCalledTimes(1)
    expect(box.all('turn')).toHaveLength(1)
    expect(box.all('notice').filter(one => one.followUp)).toHaveLength(1)
    expect(box.one('thread', 'two')?.state).toBe('waiting')
  } finally { await act(async () => root.unmount()); host.remove() }
})

it('keeps the customer name in the phone shell and gives every desktop tool a keyboard tip', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
  vi.stubGlobal('IntersectionObserver', class { observe() {} disconnect() {} })
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} })
  const turn = await import('../workspace/src/base/turn.ts')
  const phone = vi.spyOn(turn, 'usePhone').mockReturnValue(true)
  const { Talk } = await import('../workspace/src/inbox/talk.tsx')
  const thread: Thread = { id: 'one', wire: 'web', who: { name: 'Sam Lin' }, at: 1, made: 1, state: 'open', read: {} }
  const box = new Box(memorySource(), { ...bare({ name: 'Test' }), thread: [thread] })
  const host = document.body.appendChild(document.createElement('div')), root = createRoot(host)
  const draw = () => act(async () => root.render(h(ToastProvider, null, h(BoxContext, { value: box }, h(Talk, { thread, side: 'who', open: true, pending: false, onMove: vi.fn(), onSend: vi.fn(), onJudge: vi.fn() })))))
  try {
    await draw()
    const head = host.querySelector('header')!
    expect(head.textContent).not.toContain('Sam Lin')
    expect(head.textContent).toContain('Our website')
    expect(head.querySelector('[aria-keyshortcuts="E"]')?.textContent).toBe('Done')
    expect(head.querySelector('[aria-keyshortcuts="H"]')?.textContent).toBe('Later')
    expect(head.querySelector('[aria-label="More actions"]')).toBeTruthy()
    phone.mockReturnValue(false)
    await draw()
    expect(head.querySelector('h1')?.textContent).toBe('Sam Lin')
    expect(head.querySelectorAll('.ws-tool:not([data-tip]), .ws-whose:not([data-tip])')).toHaveLength(0)
  } finally { phone.mockRestore(); await act(async () => root.unmount()); host.remove() }
})
it('finishes a talk from the list in one press on its tick, without opening it, and gives it back with one Undo', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
  vi.stubGlobal('IntersectionObserver', class { observe() {} disconnect() {} })
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} })
  const { default: InboxPage } = await import('../workspace/src/inbox/inbox.tsx')
  const thread = ['one', 'two'].map((id): Thread => ({ id, wire: 'web', who: { name: 'Sam ' + id }, at: 1, made: 1, since: 1, state: 'open', read: {} }))
  const box = new Box(memorySource(), { ...bare({ name: 'Test' }), thread }), host = document.body.appendChild(document.createElement('div')), root = createRoot(host)
  location.hash = '#/inbox'
  try {
    await act(async () => root.render(h(ToastProvider, null, h(BoxContext, { value: box }, h(InboxPage, { path: [] })))))
    const tick = [...host.querySelectorAll<HTMLButtonElement>('.ws-inbox-list .bos-swipe-toggle')].find((one) => one.getAttribute('aria-label') === 'Done · Sam two')!
    const before = location.hash
    await act(async () => tick.click())
    expect(box.one('thread', 'two')?.state).toBe('done'); expect(box.one('thread', 'one')?.state).toBe('open'); expect(location.hash).toBe(before)
    const undo = [...host.querySelectorAll('button')].find((one) => one.textContent === 'Undo')!
    await act(async () => undo.click())
    expect(box.one('thread', 'two')?.state).toBe('open')
  } finally { await act(async () => root.unmount()); host.remove() }
})
