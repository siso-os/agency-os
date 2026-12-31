// Whoever is not a customer is put away once, stays quiet and can always be let back.
import { expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Thread, Turn } from '../workspace/src/base/model.ts'
import { unreadFor } from '../workspace/src/inbox/heap.ts'
import { arrive } from '../workspace/src/inbox/mail.ts'
import { firstTime, letBack, mayPutAway, sendAway } from '../workspace/src/inbox/unwanted.ts'
import { mayWrite } from '../workspace/src/server/sight.ts'

const open = () => new Box(memorySource(), bare({ name: 'Test' }))
let n = 0
const mail = (subject: string, words = 'We build websites', handle = 'sales@coldmail.example') => ({ came: [{ id: `m${++n}`, at: Date.now() - 1000 + n, words, subject, who: { handle, name: 'Cold Mail' } }] })
const talks = (box: Box) => box.all('thread')

it('puts away every talk of the same sender, and only theirs', async () => {
  const box = open()
  await arrive(box, 'email', mail('Offer one') as never, 'en'); await arrive(box, 'email', mail('Offer two') as never, 'en'); await arrive(box, 'email', mail('A real question', 'Do you open on Sunday?', 'mia@home.example') as never, 'en')
  expect(talks(box)).toHaveLength(3)
  const undo = sendAway(box, talks(box).find((one) => one.subject === 'Offer one')!)!
  expect(talks(box).filter((one) => one.unwanted).map((one) => one.subject).sort()).toEqual(['Offer one', 'Offer two'])
  expect(unreadFor(talks(box), box.me)).toBe(1)
  expect(undo()).toBe(true)
  expect(talks(box).every((one) => !one.unwanted && one.state === 'open' && one.since)).toBe(true)
})

it('keeps what they write next, also under another subject, and wakes nobody', async () => {
  const box = open()
  await arrive(box, 'email', mail('Offer') as never, 'en')
  const undo = sendAway(box, talks(box)[0]!)!
  await arrive(box, 'email', mail('Offer', 'Did you see my mail?') as never, 'en'); await arrive(box, 'email', mail('Last chance') as never, 'en')
  expect(talks(box).map((one) => [one.subject, one.state, !!one.unwanted])).toEqual([['Offer', 'done', true], ['Last chance', 'done', true]])
  expect(box.all('turn')).toHaveLength(3)
  expect(unreadFor(talks(box), box.me)).toBe(0)
  expect(letBack(box, talks(box)[0]!)).toBe(true)
  expect(talks(box).map((one) => [one.state, !!one.unwanted, !!one.since])).toEqual([['open', false, true], ['open', false, true]])
  expect(undo()).toBe(false)
})

it('never puts away a customer we have a page of, and lets nobody sign for somebody else', () => {
  const box = open(), now = Date.now(), one: Thread = { id: 'a', wire: 'web', who: { name: 'Mia' }, state: 'open', read: {}, at: now, made: now, since: now }
  box.put('thread', one); box.put('thread', { ...one, id: 'b', row: 'r1' })
  expect(mayPutAway(box.one('thread', 'b')!)).toBe(false)
  expect(sendAway(box, box.one('thread', 'b')!)).toBeUndefined()
  const may = (next: Partial<Thread>) => mayWrite(box as never, box.me, { of: 'thread', was: one, now: { ...one, ...next } } as never)
  expect(may({ state: 'done', unwanted: { by: box.me, at: now } })).toBe(true)
  expect(may({ state: 'done', unwanted: { by: 'peer', at: now } })).not.toBe(true)
  expect(may({ state: 'open', unwanted: { by: box.me, at: now } })).not.toBe(true)
})

it('says "first time" until a person of ours has answered', () => {
  const thread = { id: 'a' } as Thread, turn = (more: Partial<Turn>) => ({ id: 'x', thread: 'a', at: 1, words: 'Hi', by: '', ...more }) as Turn
  expect(firstTime(thread, [])).toBe(false)
  expect(firstTime(thread, [turn({ way: 'in' })])).toBe(true)
  expect(firstTime(thread, [turn({ way: 'in' }), turn({ way: 'out', via: 'by-itself' })])).toBe(true)
  expect(firstTime(thread, [turn({ way: 'in' }), turn({ way: 'out', by: 'me' })])).toBe(false)
  expect(firstTime({ ...thread, row: 'r' }, [turn({ way: 'in' })])).toBe(false)
})

it('hears a "stop" from somebody who was put away', async () => {
  const box = open()
  await arrive(box, 'email', mail('Offer') as never, 'en'); sendAway(box, talks(box)[0]!)
  await arrive(box, 'email', mail('Offer', 'Stop') as never, 'en')
  expect(talks(box)[0]).toMatchObject({ state: 'done', stop: expect.any(Number) })
})
