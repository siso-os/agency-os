// A reminder belongs to its recipient. A team pause is shared. Neither can outlive an incoming reply.
import { expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { noticeUnread, type Thread } from '../workspace/src/base/model.ts'
import { moments } from '../workspace/src/calendar/moments.ts'
import { moveThread } from '../workspace/src/inbox/flow.ts'
import { heapOf } from '../workspace/src/inbox/heap.ts'
import { clockPlace, inTwoDays, localInput, mineFor, picked } from '../workspace/src/inbox/later.ts'
import { writeAs } from '../workspace/src/wires/pretend.ts'
import { mayWrite, sees } from '../workspace/src/server/sight.ts'

function setup() {
  const now = Date.now(), thread: Thread = { id: 'visit', wire: 'web', who: { name: 'Mia' }, made: now, at: now, since: now, state: 'open', read: {} }
  const box = new Box(memorySource(), { ...bare({ name: 'Test' }), thread: [thread] })
  box.put('person', { ...box.one('person', box.me)!, id: 'peer', name: 'Ari' })
  return { box, thread, until: now + 3600000 }
}

it('keeps the team queue intact, allows a private bell reminder only for its author, and reverses a reschedule', () => {
  const { box, thread, until } = setup(), me = box.me
  const undo = moveThread(box, thread, until, true)!
  const one = mineFor(box, thread.id)!
  expect(box.one('thread', thread.id)).toEqual(thread)
  expect(noticeUnread(one, until - 1)).toBe(false)
  expect(noticeUnread(one, until)).toBe(true)
  expect(sees(box as never, 'peer', 'notice', one)).toBe(false)
  const check = (now: typeof one) => mayWrite(box as never, me, { of: 'notice', now, was: null })
  expect(check(one)).toBe(true)
  expect(check({ ...one, to: 'peer' })).not.toBe(true)
  expect(check({ ...one, alarm: 'now' })).not.toBe(true)
  expect(check({ ...one, on: { of: 'thread', id: 'absent' } })).not.toBe(true)
  expect(check({ ...one, read: false })).not.toBe(true)
  expect(check({ ...one, remindAt: Infinity })).not.toBe(true)
  box.me = 'peer'
  expect(mineFor(box, thread.id)).toBeUndefined()
  expect(undo()).toBe(false)
  box.me = me
  const again = moveThread(box, thread, until + 20000, true)!
  expect(box.all('notice').filter(n => n.followUp)).toHaveLength(1)
  expect(undo()).toBe(false)
  expect(again()).toBe(true)
  expect(mineFor(box, thread.id)?.remindAt).toBe(until)
  expect(undo()).toBe(true)
  expect(mineFor(box, thread.id)).toBeUndefined()
})

it('returns a team conversation on time, or immediately on a reply, and cancels just its private follow-ups', () => {
  const { box, thread, until } = setup()
  const other = box.put('notice', { id: 'unrelated', to: box.me, by: box.me, at: Date.now(), read: true, remindAt: until, words: 'Call the office', on: { of: 'thread', id: thread.id } })
  const cancel = moveThread(box, thread, until, true)!
  box.me = 'peer'
  moveThread(box, thread, until, true)
  const undo = moveThread(box, thread, until)!
  const later = box.one('thread', thread.id)!
  expect(later.putAsideBy).toBe('peer')
  expect(heapOf(later, until - 1)).toBe('later')
  expect(heapOf(later, until)).toBe('open')
  const reply = writeAs(box, later, { words: 'Thanks!' })
  expect(box.one('thread', thread.id)).toMatchObject({ state: 'open', returnedByReply: reply.at })
  expect(box.one('thread', thread.id)?.until).toBeUndefined()
  expect(undo()).toBe(false)
  box.me = 'me'
  expect(cancel()).toBe(false)
  expect(box.all('notice').filter(one => one.followUp)).toHaveLength(0)
  expect(box.all('notice').filter(one => one.words.includes('replied')).map(one => one.to).sort()).toEqual(['me', 'peer'])
  expect(box.one('notice', other.id)).toEqual(other)
})

it('uses the business day at midnight and across daylight saving, rejecting impossible and past choices', () => {
  const paris = 'Europe/Paris', now = Date.parse('2026-03-28T10:00Z')
  const choices = new Map(moments(now, paris, 16))
  expect(choices.get('hour')).toBe(now + 3600000)
  expect(choices.get('evening')).toBe(Date.parse('2026-03-28T15:00Z'))
  expect(choices.get('tomorrow')).toBe(Date.parse('2026-03-29T07:00Z'))
  expect(choices.get('monday')).toBe(Date.parse('2026-03-30T07:00Z'))
  expect(localInput(inTwoDays(now, paris), paris)).toBe('2026-03-30T11:00')
  expect(picked('2026-03-29T02:30', paris, now)).toBeUndefined()
  expect(picked('2026-03-28T09:00', paris, now)).toBeUndefined()
  expect(picked('2026-03-30T09:00', paris, now)).toBe(choices.get('monday'))
  const zone = 'Asia/Ho_Chi_Minh', late = Date.parse('2026-03-28T18:00Z')
  const local = new Map(moments(late, zone, 16))
  expect(localInput(local.get('tomorrow')!, zone)).toBe('2026-03-30T09:00')
  expect(local.has('monday')).toBe(false)
})

it('only names the business city when its clock differs from this device', () => {
  const now = Date.parse('2026-12-31T02:00Z'), zone = 'Asia/Ho_Chi_Minh'
  expect(clockPlace(zone, now, false, 'Asia/Bangkok')).toBe('')
  expect(clockPlace(zone, now, false, 'UTC')).toBe('Times in Ho Chi Minh City')
  expect(clockPlace('Asia/Saigon', now, true, 'UTC')).toBe('Giờ tại Thành phố Hồ Chí Minh')
  expect(clockPlace('America/New_York', now, false, 'UTC')).toBe('Times in New York')
})
