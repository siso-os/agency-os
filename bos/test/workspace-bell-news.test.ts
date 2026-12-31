// @vitest-environment jsdom
// Personal reminders, keyboard and refusal. The rows are real workspace notices.
import { act, createElement as h } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { ToastProvider } from '@siso-blocks/bos'
import { setLocale } from '@siso-blocks/ui'
import { bare } from '../workspace/src/bare.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { newsFirst, noticeUnread, type Notice } from '../workspace/src/base/model.ts'
import { ModulesContext } from '../workspace/src/modules.tsx'
import Panel from '../workspace/src/bell/panel.tsx'
import { changeNews, markShown, reverseNews } from '../workspace/src/bell/read.ts'
import { mayWrite } from '../workspace/src/server/sight.ts'

const now = Date.now()
const note = (id: string, part: Partial<Notice> = {}): Notice => ({ id, to: 'me', by: 'me', words: 'News ' + id, at: now, ...part })
const seed = () => ({ ...bare({ name: 'Test' }), notice: [note('a'), note('b'), note('c', { alarm: 'now' })] })
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
  vi.stubGlobal('requestAnimationFrame', (run: FrameRequestCallback) => { queueMicrotask(() => run(0)); return 1 })
  vi.stubGlobal('cancelAnimationFrame', () => {})
  setLocale('en')
})
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() })

it('puts unread alarms before the Home cut and before ordinary updates in All', () => {
  const notes = Array.from({ length: 31 }, (_, n) => note(String(n), { at: now + n }))
  notes.push(note('read', { alarm: 'now', read: true }), note('morning', { alarm: 'morning', at: now - 1 }), note('urgent', { alarm: 'now', at: now - 2 }))
  expect(notes.sort(newsFirst).slice(0, 5).map(one => one.id)).toEqual(['urgent', 'morning', '30', '29', '28'])
})

it('stores one private reminder on the original notice, due on both devices, and never changes an alarm', async () => {
  const held = seed(), source = memorySource(held), first = new Box(source, held), due = now + 3_600_000
  const one = first.one('notice', 'a')!, alarm = first.one('notice', 'c')!, next = { remindAt: due, read: true }
  const edits = changeNews(first, [{ one, next }, { one: alarm, next }])
  expect(edits).toHaveLength(1)
  const check = (was: Notice, part: Partial<Notice>) => mayWrite(first as never, 'me', { of: 'notice', was, now: { ...was, ...part } })
  expect(check(one, next)).toBe(true)
  expect(check(alarm, next)).not.toBe(true)
  expect(check(one, { ...next, remindAt: NaN })).not.toBe(true)
  expect(check({ ...one, to: 'other' }, next)).not.toBe(true)
  await first.settled()
  const second = new Box(source, await source.read()), there = second.one('notice', 'a')!
  expect(noticeUnread(there, due - 1)).toBe(false)
  expect(noticeUnread(there, due)).toBe(true)
  expect(noticeUnread(first.one('notice', 'a')!, due)).toBe(true)
  expect(markShown(second, [there], due - 1)).toEqual([])
  expect(markShown(second, [there], due)).toHaveLength(1)
  first.hear(second.changes)
  expect(changeNews(first, reverseNews(edits))).toEqual([])
  expect(first.one('notice', 'a')?.remindAt).toBeUndefined()
  expect(first.one('notice', 'a')?.read).toBe(true)
  expect(first.one('notice', 'c')?.read).toBeFalsy()
})

it('rejects stale rows, pending invitations, other recipients, offline and historical views', () => {
  const box = new Box(memorySource(), seed()), old = box.one('notice', 'a')!
  box.patch('notice', 'a', { alarm: 'morning' })
  const invitation = box.put('notice', note('d', { on: { of: 'day', id: 'unknown' } }))
  const day = box.put('day', { id: 'visit', title: 'Review', start: now, end: now + 60000, people: ['me'], tone: 'info', by: 'host', says: {} })
  const pending = box.put('notice', note('invite', { on: { of: 'day', id: day.id } }))
  const other = box.put('notice', note('e', { to: 'other' }))
  expect(markShown(box, [old, invitation, pending, other, box.one('notice', 'a')!])).toEqual([])
  const b = box.one('notice', 'b')!
  box.still = () => {}
  expect(markShown(box, [b])).toEqual([])
  box.still = null
  Object.assign(box.source, { line: { since: () => now } })
  expect(markShown(box, [b])).toEqual([])
})

it('keeps the bell open, ignores IME and alarms, rolls a refusal back and retries on request', async () => {
  const box = new Box(memorySource(), seed()), close = vi.fn()
  const host = document.body.appendChild(document.createElement('div')), root = createRoot(host)
  const row = (id: string) => host.querySelector<HTMLElement>('[data-news-open="' + id + '"]')!
  const press = (id: string, key: string, isComposing = false) => act(async () => { row(id).dispatchEvent(new KeyboardEvent('keydown', { key, isComposing, bubbles: true })) })
  try {
    await act(async () => root.render(h(ToastProvider, null, h(BoxContext, { value: box }, h(ModulesContext, { value: [] }, h(Panel, { needs: { yours: [], agents: [], unread: [], is: 'here', said: '' }, onClose: close }))))))
    await press('c', 'u'); await press('a', 'u', true)
    expect(box.changes).toHaveLength(0)
    await press('a', 'j'); expect(document.activeElement).toBe(row('b'))
    await press('b', 'k'); expect(document.activeElement).toBe(row('a'))
    await press('a', ' '); expect(host.querySelector('input:checked')).toBeTruthy()
    await press('a', 'Escape'); expect(host.querySelector('input:checked')).toBeNull()
    vi.spyOn(box.source, 'write').mockRejectedValueOnce(new Error('refused'))
    await press('a', 'u')
    expect(box.one('notice', 'a')?.read).toBeFalsy()
    const action = () => host.querySelector<HTMLButtonElement>('.ws-news-status button')!
    expect(action().textContent).toBe('Retry')
    await act(async () => action().click())
    expect(box.one('notice', 'a')?.read).toBe(true)
    expect(action().textContent).toBe('Undo')
    await act(async () => action().click())
    expect(box.one('notice', 'a')?.read).toBeFalsy()
    // The mouse has it in one press too, with the same way back.
    const tick = host.querySelector<HTMLButtonElement>('[data-news="b"] .bos-swipe-toggle')!
    expect(tick.getAttribute('aria-label')).toBe(tick.title + ' · News b')
    await act(async () => tick.click())
    expect(box.one('notice', 'b')?.read).toBe(true); expect(action().textContent).toBe('Undo')
    expect(close).not.toHaveBeenCalled()
  } finally { await act(async () => root.unmount()); host.remove() }
})

it('keeps long Vietnamese notices readable without offering writes when offline, incomplete or read-only', async () => {
  setLocale('vi')
  const title = 'Nguyễn Thị Minh Phương '.repeat(12).trim()
  const held = { ...bare({ name: 'Test', lang: 'vi' }), notice: seed().notice }
  held.notice[0]!.words = title
  const box = new Box(memorySource(), held)
  const host = document.body.appendChild(document.createElement('div')), root = createRoot(host)
  const draw = (is: 'here' | 'lost') => act(async () => root.render(h(ToastProvider, null, h(BoxContext, { value: box }, h(ModulesContext, { value: [] }, h(Panel, { needs: { yours: [], agents: [], unread: [], is, said: '' }, onClose: () => {} }))))))
  const noWrites = async () => {
    const row = host.querySelector<HTMLElement>('[data-news-open="a"]')!
    expect(row.textContent).toContain(title)
    expect(host.querySelector('[data-remind], .bos-swipe, .ws-news-mark, [data-news] input')).toBeNull()
    await act(async () => { row.dispatchEvent(new KeyboardEvent('keydown', { key: 'u', bubbles: true })); row.click() })
    expect(box.changes).toHaveLength(0)
  }
  try {
    Object.assign(box.source, { line: { since: () => now } })
    await draw('here')
    expect(host.textContent).toContain('Ngoại tuyến')
    await noWrites()
    Object.assign(box.source, { line: undefined })
    await draw('lost')
    await noWrites()
    box.still = () => {}
    await draw('here')
    await noWrites()
  } finally { await act(async () => root.unmount()); host.remove(); setLocale('en') }
})
