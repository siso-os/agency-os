// A failed reply must return to the sender even after the conversation moved on.
import { expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Thread } from '../workspace/src/base/model.ts'
import { inboxAsks } from '../workspace/src/inbox/asks.ts'
import { answer } from '../workspace/src/inbox/threads.ts'
import { moveThread, neighbour } from '../workspace/src/inbox/flow.ts'
import { resolveFailure } from '../workspace/src/inbox/failed.ts'
import { mayWrite } from '../workspace/src/server/sight.ts'
import { calendarAsks } from '../workspace/src/calendar/asks.ts'
import { invitation } from '../workspace/src/calendar/change.ts'

const thread = (id: string, since = Date.now()): Thread => ({ id, who: { name: 'River' }, wire: 'web', state: 'open', made: since, since, at: since, read: {} })
function setup() {
  const box = new Box(memorySource(), { ...bare({ name: 'Test' }), thread: [thread('a'), thread('b'), thread('c')] })
  const [reply] = answer(box, box.one('thread', 'b')!, { words: 'See you tomorrow' })
  box.quietly(() => box.patch('turn', reply!.id, { state: 'failed', error: 'unsure' }))
  return { box, id: reply!.id }
}
it('brings a failed reply back to Needs you at that exact message without sending again', () => {
  const { box, id } = setup()
  expect(box.one('thread', 'b')?.state).toBe('waiting')
  const item = inboxAsks(box, 'en').find(one => one.href === '#/inbox/b/at/' + id)
  expect(item?.title).toContain('River')
  expect(item?.line).toContain('may have gone out')
  expect(inboxAsks(box, 'vi').find(one => one.id === item?.id)?.line).toContain('Có thể')
  expect(item?.yes).toBeUndefined()
  expect(box.one('turn', id)?.state).toBe('failed')
})

it('follows the filtered order in either direction and stops at the edge', () => {
  const a = thread('a'), c = thread('c'), d = thread('d'), shown = [c, d, a]
  expect(neighbour(shown, 'd', 1)).toBe(a)
  expect(neighbour(shown, 'd', -1)).toBe(c)
  expect(neighbour(shown, 'b', 1)).toBeUndefined()
  expect(neighbour(shown, 'a', 1)).toBeUndefined()
  expect(neighbour(shown, 'c', -1)).toBeUndefined()
})
it('undoes only the affected conversation and honours a new customer reply', () => {
  const { box } = setup(), a = box.one('thread', 'a')!, c = box.one('thread', 'c')!
  const undo = moveThread(box, a)!
  expect(box.one('thread', 'a')?.state).toBe('done')
  const later = moveThread(box, c, Date.now() + 3600000)!
  box.patch('thread', 'a', { read: { me: 123 } })
  expect(undo()).toBe(true)
  expect(box.one('thread', 'a')).toMatchObject({ state: 'open', since: a.since, read: { me: 123 } })
  expect(box.one('thread', 'c')?.state).toBe('later')
  box.patch('thread', 'c', { heard: Date.now() + 2, state: 'open', until: undefined })
  expect(later()).toBe(false)
  expect(box.one('thread', 'c')?.state).toBe('open')
})
it('requires confirmation for a possible duplicate, never retries a replaced attempt and leaves history intact', () => {
  const { box, id } = setup(), one = box.one('turn', id)!
  expect(resolveFailure(box, one, 'retry')).toBe(false)
  expect(resolveFailure(box, one, 'retry', true)).toBe(true)
  expect(resolveFailure(box, one, 'retry', true)).toBe(false)
  expect(box.one('turn', id)).toMatchObject({ state: 'sending', tries: 1 })
  expect(inboxAsks(box, 'en')).toHaveLength(0)
  box.patch('turn', id, { state: 'failed', error: 'off' })
  const failed = box.one('turn', id)!
  expect(resolveFailure(box, failed, 'leave')).toBe(true)
  const left = box.one('turn', id)!
  expect(left).toMatchObject({ state: 'failed', leftBy: 'me', words: one.words })
  const check = (now: typeof left) => mayWrite(box as never, 'me', { of: 'turn', was: failed, now })
  expect(check(left)).toBe(true)
  expect(check({ ...left, leftBy: 'other' })).not.toBe(true)
  expect(check({ ...left, words: 'changed' })).not.toBe(true)
  expect(resolveFailure(box, left, 'retry')).toBe(false)
  expect(inboxAsks(box, 'en')).toHaveLength(0)
})
it('uses invitation wording for the bell and the same event in Needs you', () => {
  const { box } = setup(), start = Date.now() + 3600000
  box.put('person', { ...box.one('person', 'me')!, id: 'host', name: 'Priya Nair' })
  box.put('day', { id: 'visit', title: 'Plan for spring', start, end: start + 60000, people: ['host', 'me'], tone: 'info', by: 'host', says: {} })
  for (const lang of ['en', 'vi'] as const) {
    const title = calendarAsks(box, lang)[0]!.title
    expect(title).toBe('Priya Nair ' + invitation('Plan for spring', lang))
    expect(title).toContain(lang === 'en' ? 'invited you to “Plan for spring”' : 'đã mời bạn tham gia “Plan for spring”')
  }
})
