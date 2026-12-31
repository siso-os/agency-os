// @vitest-environment jsdom
// What a line in a room becomes: a task, a meeting, a question, a job; what a message carries and what became of it since; and the
// same from the hands of an agent.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Bill, Held, Message, Person, Room } from '../workspace/src/base/model.ts'
import { act } from '../workspace/src/hands/deeds.ts'
import { bare } from '../workspace/src/bare.ts'
import { sample } from '../workspace/src/sample.ts'
import { mayWrite } from '../workspace/src/server/sight.ts'
import { madeOf } from '../workspace/src/talk/becomes.tsx'
import { makeOf, readJob, readMeet, readVote, takeVote, type Make } from '../workspace/src/talk/make.ts'
import { sayIn } from '../workspace/src/talk/rooms.ts'
import { called, carriedIn, stands } from '../workspace/src/talk/stands.ts'
import { doneOf, setValue } from '../workspace/src/fields/values.ts'

const PERSON = (id: string, name: string, part: Partial<Person> = {}): Person => ({ id, name, role: '', team: '', email: '', access: 'member', ...part }), HOUR = 3_600_000
const open = (more: Held = {}) => { const held = bare({ name: 'Team', zone: 'UTC' }, { id: 'ann', name: 'Ann Lee' }); return new Box(memorySource(), { ...held, person: [...held.person!, PERSON('bob', 'Bob Ray'), PERSON('cy', 'Cy Fox'), PERSON('scout', 'Scout', { agent: true, may: { talk: 'alone', rows: 'alone' } } as Partial<Person>), PERSON('penny', 'Penny', { agent: true } as Partial<Person>)], room: [{ id: 'all', name: 'All', kind: 'room', people: ['ann', 'bob', 'scout'], order: 1, read: {} }, { id: 'two', name: '', kind: 'direct', people: ['ann', 'penny'], order: 2, read: {} }] as Room[], ...more }) }
const room = (box: Box, id = 'all') => box.one('room', id)!
const sent = (box: Box, make: Make, line: string, said = line) => { const made = makeOf(box, room(box), make, line, said)!; return sayIn(box, room(box), made.words, undefined, undefined, made) }
beforeEach(() => { setLocale('en'); vi.useFakeTimers({ now: Date.parse('2026-12-23T10:20:00Z') }) })

describe('a line becomes something', () => {
  it('a task, with whose it is and until when, and the message carries it', () => {
    const box = open(), message = sent(box, 'task', 'Call the printer tomorrow @Bob'), row = box.one('row', message.carries!.id)!
    expect(message.carries!.of).toBe('row'); expect(Object.values(row.values)).toContain('Call the printer'); expect(JSON.stringify(row.values)).toMatch(/bob.*2026-12-24|2026-12-24.*bob/); expect(box.all('notice').some((one) => one.to === 'bob')).toBe(true)
  })
  it('a meeting of everybody in the room, or of who is named; never in the past, never an agent', () => {
    const box = open(), at = (iso: string) => Date.parse(`${iso}:00Z`)
    expect(readMeet(box, room(box), 'Doors friday 14:00-14:30')).toEqual({ title: 'Doors', start: at('2026-12-25T14:00'), end: at('2026-12-25T14:30'), people: ['ann', 'bob'] })
    expect(readMeet(box, room(box), 'Doors tomorrow 9am @Cy').people).toEqual(['ann', 'cy'])
    expect(readMeet(box, room(box), 'Doors 9:00').start).toBe(at('2026-12-24T09:00')); expect(readMeet(box, room(box), 'Doors 15:00').start).toBe(at('2026-12-23T15:00')); expect(readMeet(box, room(box), 'Doors').start).toBe(at('2026-12-23T11:00'))
    expect(readMeet(box, room(box), 'Doors 15:00').end - at('2026-12-23T15:00')).toBe(HOUR)
    expect(makeOf(box, room(box), 'meet', 'friday 14:00', 'friday 14:00')).toBeUndefined()
  })
  it('a question, however the choices are written; without any it is yes or no', () => {
    const read = (line: string, lang: 'en' | 'vi' = 'en') => readVote(line, lang)
    expect(read('Where do we eat? Pho, pizza or salad.')).toEqual({ question: 'Where do we eat?', options: ['Pho', 'Pizza', 'Salad'] }); expect(read('Trưa nay ăn gì? Phở, bún chả hay cơm', 'vi').options).toEqual(['Phở', 'Bún chả', 'Cơm'])
    expect(read('Which sign?\n- brass\n- painted, by hand').options).toEqual(['Brass', 'Painted', 'By hand']); expect(read('Shall we?').options).toEqual(['Yes', 'No']); expect(read('Đi không?', 'vi').options).toEqual(['Có', 'Không']); expect(read('One? same, Same, same').options.length).toBe(2)
  })
  it('a job for the agent that is named, else the one here', () => {
    const box = open(); expect(readJob(box, room(box), '@[person:penny] find the bill')).toMatchObject({ agent: { id: 'penny' }, words: 'find the bill' }); expect(readJob(box, room(box), 'find it').agent!.id).toBe('scout'); expect(readJob(box, room(box, 'two'), 'find it').agent!.id).toBe('penny')
    const message = sent(box, 'job', 'Find three rooms'); expect(box.one('job', message.carries!.id)).toMatchObject({ agent: 'scout', state: 'waiting', on: { of: 'room', id: 'all' } })
  })
  it('knows "/task " at the start and nothing else', () => { expect(madeOf('/task Call Mai')).toEqual({ make: 'task', rest: 'Call Mai' }); expect(madeOf('/tas Call')).toBeNull(); expect(madeOf('and /task Call')).toBeNull(); expect(madeOf('/etc is full')).toBeNull() })
  it('makes nothing of an empty line', () => { const box = open(), before = box.all('row').length; for (const make of ['task', 'meet', 'vote', 'job', 'page'] as const) expect(makeOf(box, room(box), make, '', '')).toBeUndefined(); expect(box.all('row').length).toBe(before) })
})
describe('a question to everybody', () => {
  it('one choice each: taking another gives up the first, taking it again takes it back; closed is closed', () => {
    const box = open(), message = sent(box, 'vote', 'Where? A, B'), now = () => box.one('message', message.id)!.marks
    takeVote(box, message, 0); expect(now()['vote.0']).toEqual(['ann']); takeVote(box, message, 1); expect([now()['vote.0'], now()['vote.1']]).toEqual([[], ['ann']]); takeVote(box, message, 1); expect(now()['vote.1']).toEqual([])
    box.patch('message', message.id, { vote: { ...message.vote!, shut: 1 } }); takeVote(box, message, 0); expect(now()['vote.0']).toEqual([])
  })
  it('on a server nobody votes for somebody else, and only who asked may close it', () => {
    const box = open(), message = sent(box, 'vote', 'Where? A, B'), may = (now: Message) => mayWrite(box, 'bob', { of: 'message', was: message, now } as unknown as Parameters<typeof mayWrite>[2])
    expect(may({ ...message, marks: { 'vote.0': ['bob'] } })).toBe(true); expect(may({ ...message, marks: { 'vote.0': ['ann'] } })).not.toBe(true); expect(may({ ...message, vote: { ...message.vote!, shut: 1 } })).not.toBe(true)
  })
})
describe('what became of it since', () => {
  it('finds an address in the words, and leaves alone what is none', () => {
    expect(carriedIn('see #/tables/tasks/row/t1.')).toEqual({ of: 'row', id: 't1' }); expect(carriedIn('#/money/b7, please')).toEqual({ of: 'bill', id: 'b7' }); expect(carriedIn('#/checks/open/2026-12-23')).toEqual({ of: 'round', id: 'open.2026-12-23' }); expect(carriedIn('#/calendar/e1~2026-12-23')).toEqual({ of: 'day', id: 'e1~2026-12-23' })
    for (const none of ['#/calendar/week', '#/tables/tasks', '#/people/ann', 'nothing']) expect(carriedIn(none), none).toBeUndefined(); expect(sayIn(open(), room(open()), 'look #/money/not-there').carries).toBeUndefined()
  })
  it('keeps how it stood when it was said, and says what it is now', () => {
    const box = open(), message = sent(box, 'task', 'Call Mai'), row = box.one('row', message.carries!.id)!, done = doneOf(box.one('table', row.table)!)!
    expect(message.as).toBe(stands(box, message.carries!)!.key); vi.advanceTimersByTime(2 * HOUR); setValue(box, row, done.field.id, done.done.id)
    const now = stands(box, message.carries!)!; expect(now.key).toBe(done.done.id); expect(now.at - message.at).toBe(2 * HOUR); expect(called(box, message.carries!, now.key, 'en')!.tone).toBe('ok')
  })
  it('a bill to pay goes from waiting to agreed to paid', () => {
    const bill = { id: 'b', way: 'out', state: 'sent', at: 5, by: 'bob', lines: [], tax: '0', currency: 'USD' } as unknown as Bill, box = open({ bill: [bill] }), on = { of: 'bill', id: 'b' } as const
    expect(stands(box, on)!.key).toBe('open'); box.patch('bill', 'b', { yes: { by: 'ann', at: 9 } }); expect(stands(box, on)).toEqual({ key: 'agreed', at: 9 }); box.patch('bill', 'b', { state: 'paid' }); expect(called(box, on, stands(box, on)!.key, 'vi')!.label).toBe('Đã trả')
  })
  it('every card of the sample has something to show', () => { const box = new Box(memorySource(), sample()); for (const one of box.all('message')) if (one.carries) expect(box.one(one.carries.of, one.carries.id), JSON.stringify(one.carries)).toBeTruthy() })
})
describe('an agent does the same', () => {
  const said = (box: Box, given: Record<string, unknown>) => { const from = new Set(box.all('message').map((one) => one.id)); const back = act(box, 'scout', 'say', given); return { back: typeof back === 'string' ? back : JSON.stringify(back), fresh: box.all('message').filter((one) => !from.has(one.id)) } }
  it('shows a thing under its words, asks a question, and takes a side', () => {
    const box = open(), task = sent(box, 'task', 'Call Mai').carries!.id
    const show = said(box, { to: ['#All'], words: 'This one is late.', show: `row/${task}` }); expect(show.fresh[0]).toMatchObject({ by: 'scout', carries: { of: 'row', id: task } })
    const ask = said(box, { to: ['#All'], words: 'Which day?', choices: ['Monday', 'Tuesday'] }); expect(ask.fresh[0]!.vote!.options).toEqual(['Monday', 'Tuesday'])
    said(box, { answer_to: `message/${ask.fresh[0]!.id}`, take: 'tuesday' }); expect(box.one('message', ask.fresh[0]!.id)!.marks['vote.1']).toEqual(['scout'])
  })
  it('is told plainly what was wrong', () => {
    const box = open(), wrong = (given: Record<string, unknown>) => { try { return (said(box, given)).back } catch (error) { return String(error) } }
    expect(wrong({ to: ['#All'], words: 'x', show: 'row/none' })).toMatch(/no row\/none/); expect(wrong({ to: ['#All'], words: 'x', show: 'person/ann' })).toMatch(/cannot be shown/); expect(wrong({ to: ['#All'], words: 'x', choices: ['one'] })).toMatch(/two to twelve/); expect(wrong({ words: 'x' })).toMatch(/Say where/); expect(wrong({ take: 'A', answer_to: 'message/none' })).toMatch(/with the question/)
  })
})
