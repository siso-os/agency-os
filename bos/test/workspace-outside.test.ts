// What a customer can see and do from outside: the times that are free, two who want the same hour, what a page never says, and the door.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Held, Offer } from '../workspace/src/base/model.ts'
import { act } from '../workspace/src/hands/deeds.ts'
import { opensUp, REACHES } from '../workspace/src/hands/may.ts'
import { answer, pictures, type Form } from '../workspace/src/outside/answer.ts'
import { ask, book, callOff, fillIn, holdsMany, move } from '../workspace/src/booking/book.ts'
import { numberOf } from '../workspace/src/base/phones.ts'
import type { Ctx } from '../workspace/src/outside/draw.ts'
import { answerVisit, standing } from '../workspace/src/outside/asks.ts'
import { mayChange, nearest, offered, timesFor } from '../workspace/src/booking/free.ts'
import { behind, KEY, newKey } from '../workspace/src/doors/keys.ts'
import { code } from '../workspace/src/doors/qr.ts'
import { clockOf, readsOn } from '../workspace/src/outside/say.ts'
import { anew, change, draftOf, newOffer, openPage } from '../workspace/src/outside/sites.ts'
import { safe } from '../workspace/src/docs/html.ts'
import { bare } from '../workspace/src/bare.ts'
import { sample } from '../workspace/src/sample.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { houseAt } from '../workspace/src/server/outside.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'

const NOW = Date.parse('2026-03-24T09:00:00Z'), HOUR = 3_600_000, DAY = 24 * HOUR
const iso = (at: number) => new Date(at).toISOString().slice(0, 16)
beforeEach(() => { setLocale('en') })
afterEach(() => { vi.useRealTimers() })
/** A house in London, nine to five on weekdays, with Ann and Bob in it. */
function house(zone = 'Europe/London', offer: Partial<Offer> = {}) {
  const held = bare({ name: 'Quay' }, { id: 'ann', name: 'Ann' }), box = new Box(memorySource(), { ...held, person: [...held.person!, { ...held.person![0]!, id: 'bob', name: 'Bob', email: 'bob@quay.test' }] }), was = box.one('house', 'house')!
  box.put('house', { ...was, zone, currency: 'GBP', hours: { days: [1, 2, 3, 4, 5], from: '09:00', until: '17:00', soon: 60 } })
  const one = newOffer(box, { id: 'cut', name: 'Haircut', on: true, minutes: 60, who: ['ann'], soon: 0, ahead: 60, step: 60, ...offer }); box.put('offer', one)
  for (const kind of ['front', 'book', 'mine'] as const) box.put('site', { ...draftOf(box, kind), on: true })
  return { box, offer: one }
}
const them = (name: string, at: number, more = {}) => ({ name, phone: '442079460123', at, zone: 'Europe/London', ...more })
const ctx = (box: Box, key: string, more: Partial<Ctx> = {}): Ctx => ({ box, now: NOW, key, zone: 'Europe/London', href: (to) => `/o/${to}`, pic: (ref) => ref, file: (id) => `/f/${id}`, known: () => false, slow: () => false, ...more })
const sent = (values: Record<string, string | string[]>): Form => ({ values: Object.fromEntries(Object.entries(values).map(([name, value]) => [name, [value].flat()])), files: {} })
const on = (box: Box, day: string) => { const from = Date.parse(`${day}T00:00:00Z`); return timesFor(box, box.one('offer', 'cut')!, from, from + DAY, { now: NOW }).map((one) => iso(one.at).slice(11)) }

describe('which times are free', () => {
  it('are the hours of the house on its own clock, also in the week the clock changes', () => {
    const { box } = house()
    expect(on(box, '2026-03-27')).toEqual(['09:00', '10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '16:00'])
    expect(on(box, '2026-03-28'), 'a Saturday').toEqual([])
    expect(on(box, '2026-03-30'), 'summer time: nine is eight').toEqual(['08:00', '09:00', '10:00', '11:00', '12:00', '13:00', '14:00', '15:00'])
  })
  it('are the same moments from anywhere, told on the clock of whoever looks', () => {
    const { box } = house('Asia/Ho_Chi_Minh'), key = box.one('site', 'book')!.key, at = Date.parse('2026-03-27T02:00:00Z')
    expect(on(box, '2026-03-27')[0]).toBe('02:00')
    expect(answer(ctx(box, key, { zone: 'Asia/Ho_Chi_Minh' }), [key, 'cut'], { at: String(at) }).html).toContain('09:00')
    const york = answer(ctx(box, key, { zone: 'America/New_York' }), [key, 'cut'], { at: String(at) }).html
    expect(york).toContain('22:00'); expect(york, 'the day before, there').toMatch(/26 Mar/)
  })
  it('leave out what stands in the calendar, days off, the time in between, and what is too soon or too far', () => {
    const { box } = house('Europe/London', { gap: 30, soon: 24, ahead: 7 }), day = (id: string, from: string, until: string, more = {}) => box.put('day', { id, title: id, start: Date.parse(from), end: Date.parse(until), people: ['ann'], tone: 'info', by: 'ann', ...more } as never)
    expect(on(box, '2026-03-24')).toEqual([]); expect(on(box, '2026-03-25')[0]).toBe('09:00'); expect(on(box, '2026-04-02')).toEqual([])
    day('dentist', '2026-03-26T11:00:00Z', '2026-03-26T12:00:00Z'); expect(on(box, '2026-03-26')).toEqual(['09:00', '13:00', '14:00', '15:00', '16:00'])
    box.put('leave', { id: 'off', who: 'ann', from: '2026-03-27', until: '2026-03-27', kind: 'holiday', state: 'yes', at: 1 } as never); expect(on(box, '2026-03-27')).toEqual([])
  })
  it('need the person and the room both, and take the second one when the first is busy', () => {
    const { box } = house('Europe/London', { who: ['ann', 'bob'], books: ['r1'] }), at = Date.parse('2026-03-26T10:00:00Z'), table = box.all('table')[0]
    box.put('row', { id: 'r1', table: table?.id ?? 'rooms', order: 1, values: {}, by: 'ann', at: 1, made: 1 })
    const first = book(box, box.one('offer', 'cut')!, them('A', at), NOW); expect('visit' in first).toBe(true)
    expect(on(box, '2026-03-26'), 'the room is taken though somebody is free').not.toContain('10:00')
    box.patch('offer', 'cut', { books: [] }); const second = book(box, box.one('offer', 'cut')!, them('B', at, { phone: '442079460999' }), NOW)
    expect('visit' in first && 'visit' in second && new Set([first.visit.who, second.visit.who]).size).toBe(2)
    box.patch('person', 'bob', { left: 1 } as never); box.patch('person', 'ann', { left: 1 } as never); expect(on(box, '2026-03-27')).toEqual([])
  })
})
describe('booking', () => {
  const at = Date.parse('2026-03-26T10:00:00Z')
  it('gives one hour to one of two, and the other the hours beside it', () => {
    const { box, offer } = house(), first = book(box, offer, them('First', at), NOW), second = book(box, offer, them('Second', at, { phone: '442079460999' }), NOW)
    expect('visit' in first).toBe(true); expect('near' in second && second.near.map((one) => iso(one.at))).toEqual(['2026-03-26T09:00', '2026-03-26T11:00', '2026-03-26T12:00'])
    expect(box.all('visit')).toHaveLength(1); expect(box.all('thread').filter((one) => one.who.name === 'Second')).toHaveLength(0)
    expect(nearest(box, offer, at, { now: NOW }).some((one) => one.at === at)).toBe(false)
  })
  it('stands in the calendar and with the customer, and a known number is the same customer', () => {
    const { box, offer } = house(), one = book(box, offer, them('Lan', at, { note: 'Short at the back' }), NOW), two = book(box, offer, them('Lan T.', at + HOUR), NOW)
    if (!('visit' in one) || !('visit' in two)) throw new Error('not booked')
    expect(box.one('day', one.visit.day)).toMatchObject({ start: at, end: at + HOUR, people: ['ann'], title: 'Haircut, Lan', about: 'Short at the back' })
    expect(one.visit.thread).toBe(two.visit.thread); expect(box.one('thread', one.visit.thread)!.who.name, 'nobody renames a customer from outside').toBe('Lan')
    expect(box.all('turn').filter((turn) => turn.thread === one.visit.thread)).toHaveLength(2); expect(box.all('notice').some((notice) => notice.to === 'ann')).toBe(true)
  })
  it('fills a class seat by seat, in one event', () => {
    const { box, offer } = house('Europe/London', { seats: 2 }), all = ['A', 'B', 'C'].map((name, n) => book(box, offer, them(name, at, { phone: `44207946000${n}` }), NOW))
    expect(all.map((one) => 'visit' in one)).toEqual([true, true, false]); expect(new Set(box.all('visit').map((one) => one.day)).size).toBe(1)
    const [a, b] = box.all('visit'); callOff(box, a!, NOW); expect(box.one('day', b!.day)).toBeTruthy(); expect(on(box, '2026-03-26')).toContain('10:00')
    callOff(box, b!, NOW); expect(box.one('day', b!.day)).toBeUndefined()
  })
  it('moves and is called off until its hour, and not after', () => {
    const { box, offer } = house('Europe/London', { until: 24 }), made = book(box, offer, them('Lan', at), NOW); if (!('visit' in made)) throw new Error('not booked')
    const { visit } = made; expect(mayChange(offer, visit, at - 24 * HOUR)).toBe(true); expect(mayChange(offer, visit, at - 24 * HOUR + 1)).toBe(false)
    const late = answer(ctx(box, visit.key, { now: at - HOUR }), [visit.key, 'off'], {}, sent({})); expect(late.status).toBe(409); expect(box.one('visit', visit.id)!.state).toBe('yes')
    expect('visit' in move(box, visit, at + HOUR, NOW)).toBe(true); expect(box.one('day', visit.day)!.start).toBe(at + HOUR); expect(on(box, '2026-03-26')).toContain('10:00')
    expect(answer(ctx(box, visit.key), [visit.key, 'off'], {}, sent({})).status).toBe(200); expect(box.one('day', visit.day)).toBeUndefined()
  })
  it('follows the calendar: moved there it is moved, taken out there it is off', () => {
    const { box, offer } = house(), made = book(box, offer, them('Lan', at), NOW); if (!('visit' in made)) throw new Error('not booked')
    box.patch('day', made.visit.day, { start: at + 2 * HOUR, end: at + 3 * HOUR }); expect(standing(box, made.visit).start).toBe(at + 2 * HOUR)
    box.drop('day', made.visit.day); expect(standing(box, made.visit)).toMatchObject({ state: 'off', gone: 'us' })
  })
  it('waits for our yes when it asks first, and holds the hour meanwhile', () => {
    const { box, offer } = house('Europe/London', { asks: true }), made = book(box, offer, them('Lan', at), NOW); if (!('visit' in made)) throw new Error('not booked')
    expect(made.visit.state).toBe('asked'); expect(on(box, '2026-03-26')).not.toContain('10:00')
    answerVisit(box, made.visit, false); expect(on(box, '2026-03-26')).toContain('10:00'); expect(box.one('day', made.visit.day)).toBeUndefined()
  })
  it('gives nobody an hour that lies across one of the same person, whatever it is booked for', () => {
    const at = Date.parse('2026-03-26T12:00:00Z'), { box, offer } = house('Europe/London', { step: 15 }), long = newOffer(box, { id: 'dye', name: 'Colour', on: true, minutes: 120, who: ['ann'], soon: 0, ahead: 60, step: 15 }); box.put('offer', long)
    expect('visit' in book(box, offer, them('First', at), NOW)).toBe(true)
    for (const [start, free] of [[-120, true], [-105, false], [0, false], [45, false], [60, true]] as const) expect(timesFor(box, long, at + start * 60_000, at + start * 60_000 + 1, { now: NOW }).length > 0, `${start} minutes on`).toBe(free)
    expect('near' in book(box, long, them('Second', at - HOUR, { phone: '442079460999' }), NOW)).toBe(true); box.put('day', { id: 'in', title: 'Inside', start: at + 2 * HOUR, end: at + 3 * HOUR, people: ['ann'], tone: 'info', by: 'ann' } as never)
    expect('near' in book(box, offer, them('Third', at + 2 * HOUR, { phone: '442079460998' }), NOW), 'one of us took it in the calendar').toBe(true); expect('near' in move(box, box.all('visit')[0]!, at + 2 * HOUR, NOW)).toBe(true)
  })
  it('is only so much for one customer at one time', () => {
    const { box, offer } = house(), who = { phone: '442079460123' }, key = box.one('site', 'book')!.key
    for (let n = 0; n < 8; n++) { expect(holdsMany(box, who, NOW)).toBe(false); expect('visit' in book(box, offer, them('Lan', at + (n % 2) * HOUR + Math.floor(n / 2) * 7 * DAY + HOUR), NOW), `${n}`).toBe(true) }
    expect(holdsMany(box, who, NOW)).toBe(true); const n = box.all('visit').length, more = (phone: string) => answer(ctx(box, key), [key, 'cut'], {}, sent({ at: String(at + 28 * DAY + 5 * HOUR), name: 'Lan', phone })).status
    // Filled up by a stranger, the number still books for whoever it belongs to: a person looks at it first.
    expect(answer(ctx(box, key, { mine: () => false }), [key, 'cut'], {}, sent({ at: String(at + 35 * DAY + 5 * HOUR), name: 'Lan', phone: '020 7946 0123' })).status).toBe(200); expect(box.all('visit').at(-1)!.state).toBe('asked'); box.drop('visit', box.all('visit').at(-1)!.id)
    expect(more('020 7946 0123')).toBe(429); expect(box.all('visit')).toHaveLength(n); expect(more('020 7946 0555')).toBe(200); expect(answer(ctx(box, key, { slow: (what) => what === 'book' }), [key, 'cut'], {}, sent({ at: String(at + 29 * DAY), name: 'Mai', phone: '020 7946 0777' })).status).toBe(429)
  })
  it('never lands where somebody else could read it, and makes nobody a customer they are not', () => {
    const { box, offer } = house(); box.put('table', { id: 'people', name: 'People', one: 'person', icon: 'Table2', order: 1, by: 'ann', at: 0, fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'tel', name: 'Phone', type: 'phone' }, { id: 'mail', name: 'Mail', type: 'email' }], views: [] } as never)
    box.put('row', { id: 'lan', table: 'people', order: 1, values: { name: 'Lan', tel: '442079460123', mail: 'lan@home.test' }, by: 'ann', at: 1, made: 1 })
    // Somebody typed Lan's number into the chat window of the website, and reads what stands in that talk.
    box.put('thread', { id: 'chat', wire: 'web', who: { user: 'x'.repeat(64), name: 'Lan', phone: '442079460123' }, row: 'lan', state: 'open', read: {}, at: 9e12, made: 1 } as never)
    const one = book(box, offer, them('Lan', at, { note: 'Private' }), NOW); if (!('visit' in one)) throw new Error('not booked')
    expect(one.visit.thread).not.toBe('chat'); expect(box.all('turn').some((turn) => turn.thread === 'chat')).toBe(false); expect(box.one('thread', one.visit.thread)!.row, 'her own number is her').toBe('lan')
    // Her address beside another number is not her: a page opened for that talk would show her bills.
    const two = book(box, offer, { name: 'Lan', phone: '442079460666', email: 'lan@home.test', at: at + HOUR, zone: 'Europe/London' }, NOW); if (!('visit' in two)) throw new Error('not booked')
    expect(two.visit.thread).not.toBe(one.visit.thread); expect(box.one('thread', two.visit.thread)!.row).toBeUndefined()
    ask(box, { name: 'L. Tran', phone: '442079460123', email: 'new@home.test' }, 'Hello', undefined, NOW); const said = box.all('turn').find((turn) => turn.words.startsWith('Hello'))!; expect(said.thread).toBe(one.visit.thread); expect(said.words, 'what we did not know is told to us').toContain('L. Tran, new@home.test'); expect(box.one('thread', said.thread)!.who).toMatchObject({ name: 'Lan', phone: '442079460123' })
    const old = box.put('thread', { id: 'old', wire: 'whatsapp', who: { name: 'Kim', phone: '442079460321' }, state: 'open', read: {}, at: 1, made: 1 } as never); fillIn(box, box.one('site', 'book')!, box.one('table', 'people')!, { name: 'Not Kim', tel: '442079460321' }, {}, NOW); expect(box.one('thread', (old as { id: string }).id)!.row).toBeUndefined()
  })
  it('reads a number typed at home', () => { const { box } = house(); expect(numberOf(box, '020 7946 0123')).toBe('442079460123') })
})
describe('what a page says', () => {
  const everything = (box: Box, files = true) => { const keys = [...box.all('site').map((one) => one.key), ...box.all('visit').map((one) => one.key), ...box.all('thread').flatMap((one) => (one.page ? [one.page.key] : []))], out: { key: string; html: string }[] = []
    for (const key of keys) { const paths = [[key], [key, 'ask'], [key, 'book'], ...offered(box).flatMap((one) => [[key, one.id], [key, 'book', one.id]]), [key, 'move'], [key, 'off'], [key, 'ics']]; for (const path of paths) { const got = answer({ ...ctx(box, key), now: Date.now() }, path, {}); out.push({ key, html: got.html + safe(got.title) + (files ? got.ics ?? '' : '') }) } }
    return out }
  it('never has anybody else in it: no mail, no phone, no other customer, no word from inside', () => {
    const box = new Box(memorySource(), sample()), site = box.one('site', 'front')!, pages = everything(box), people = box.all('person'), threads = box.all('thread'); expect(pages.length).toBeGreaterThan(60)
    const open = [site.email, site.phone].filter(Boolean)
    for (const { key, html } of pages) {
      const whose = box.all('visit').find((one) => one.key === key)?.thread ?? threads.find((one) => one.page?.key === key)?.id
      for (const one of people) if (one.email && !open.includes(one.email)) expect(html).not.toContain(one.email)
      for (const one of threads) { if (one.who.phone && !open.some((each) => each!.replace(/\D/g, '') === one.who.phone)) expect(html.replace(/[\s+]/g, '')).not.toContain(one.who.phone); if (one.id !== whose && one.who.name.includes(' ')) expect(html, `${one.who.name} on ${key}`).not.toContain(one.who.name) }
      for (const one of box.all('visit')) if (one.key !== key && one.thread !== whose) expect(html).not.toContain(one.key)
    }
  })
  it('on a page of their own nothing is told before the gate, and only what was chosen after it', () => {
    const box = new Box(memorySource(), sample()), thread = box.all('thread').find((one) => one.page)!, key = thread.page!.key, shut = answer({ ...ctx(box, key), now: Date.now() }, [key], {})
    expect(shut.html).not.toContain(thread.who.name); expect(shut.html).not.toContain(thread.who.phone!); expect(pictures(ctx(box, key), key).size).toBe(0)
    expect(answer(ctx(box, key), [key, 'write'], {}, sent({ words: 'hello' })).status).toBe(403)
    expect(answer(ctx(box, key), [key, 'in'], {}, sent({ last: '9999' }))).toMatchObject({ status: 403 }); expect(answer(ctx(box, key), [key, 'in'], {}, sent({ last: thread.who.phone!.slice(-4) })).knows).toBe(thread.id)
    expect(answer({ ...ctx(box, key, { known: (id) => id === thread.id }), now: Date.now() }, [key], {}).html).toContain(thread.who.name.split(' ')[0])
    expect(answer(ctx(box, key, { slow: (what) => what === 'gate' }), [key, 'in'], {}, sent({ last: thread.who.phone!.slice(-4) }))).not.toHaveProperty('knows')
  })
  it('shows of its rows only what can be nobody else', () => {
    const { box } = house(); box.put('table', { id: 'jobs', name: 'Jobs', one: 'job', icon: 'Table2', order: 1, by: 'ann', at: 0, fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'of', name: 'Whose', type: 'link', to: 'jobs' }, { id: 'tel', name: 'Phone', type: 'phone' }, { id: 'inside', name: 'Inside', type: 'text' }, { id: 'size', name: 'Size', type: 'text' }], views: [] } as never)
    box.put('row', { id: 'j1', table: 'jobs', order: 1, values: { name: 'Sign', of: ['j2'], tel: '442079460123', inside: 'Pays late', size: 'Large' }, by: 'ann', at: 1, made: 1 }); box.put('row', { id: 'j2', table: 'jobs', order: 2, values: { name: 'Gone', tel: '1' }, by: 'ann', at: 1, made: 1, bin: 1 })
    change(box, box.one('site', 'front')!, { table: 'jobs', fields: ['of', 'tel', 'size'] }); const key = box.one('site', 'front')!.key, { html } = answer(ctx(box, key), [key], {}); expect(html).toContain('Sign'); expect(html).toContain('Large'); for (const not of ['Gone', '79460123', 'Pays late']) expect(html).not.toContain(not)
  })
  it('stands whatever is written in its address', () => {
    const box = new Box(memorySource(), sample()), visit = box.all('visit').find((one) => one.state === 'yes')!, front = box.one('site', 'front')!.key, odd = ['', '0', '-1', 'x', '2026-99', '2026-02-31', '9999-12', '0000-00', '1e999', '99999999999999', '8640000000000001', 'NaN', '__proto__', '%', '../..', 'Asia/Saigon', '\u0000', 'é'.repeat(300)]
    for (const path of [[front], [front, 'book'], [front, 'book', 'talk'], [front, 'ask', 'x'], [visit.key], [visit.key, 'move'], [visit.key, 'off'], [visit.key, 'ics']]) for (const each of odd) for (const name of ['d', 'm', 'at', 'who', 'zone', 'from']) { const got = answer({ ...ctx(box, path[0]!, { zone: readsOn(box, each) }), now: Date.now() }, path, { [name]: each }); expect(got.status, `${path.join('/')}?${name}=${each}`).toBeLessThan(500) }
    for (const each of odd) for (const path of [[front, 'book', 'talk'], [visit.key, 'move']]) expect(answer({ ...ctx(box, path[0]!), now: Date.now() }, path, {}, sent({ name: 'A', phone: '02079460123', at: each, who: each })).status).toBeLessThan(500)
  })
  it('reads a clock by its name, not by how it is written', () => {
    const { box } = house('Asia/Ho_Chi_Minh'); expect(clockOf('eUROPE/lONDON')).toBe('Europe/London'); for (const bad of ['', '+05:30', 'x', 'Moon/Base', 7, null, 'a'.repeat(50)]) expect(clockOf(bad)).toBeUndefined()
    expect(readsOn(box, 'Asia/Saigon', NOW), 'the same clock by its old name').toBe('Asia/Ho_Chi_Minh'); expect(readsOn(box, 'Asia/Bangkok', NOW)).toBe('Asia/Ho_Chi_Minh'); expect(readsOn(box, 'Asia/Tokyo', NOW)).toBe('Asia/Tokyo'); expect(readsOn(house('Europe/London').box, 'Africa/Accra', Date.parse('2026-01-10')), 'the same only in winter').toBe('Africa/Accra')
  })
  it('writes everything typed as text', () => {
    const { box, offer } = house(), bad = '<img src=x onerror=alert(1)>"\'', at = Date.parse('2026-03-26T10:00:00Z'), made = book(box, offer, them(bad, at, { note: bad }), NOW); if (!('visit' in made)) throw new Error('not booked')
    change(box, box.one('site', 'front')!, { title: bad, line: bad, about: bad, place: bad }); box.patch('offer', 'cut', { name: bad, about: bad })
    for (const { html } of everything(box, false)) expect(html).not.toMatch(/<img src=x/)
    const front = box.one('site', 'front')!.key; expect(answer(ctx(box, front), [front, 'ask'], {}, sent({ name: bad, reach: bad, words: '' })).html).not.toMatch(/<img src=x/)
    expect(answer(ctx(box, front), [front, 'book', 'cut'], { zone: bad, who: bad, at: 'x' }).html).not.toMatch(/<img src=x/)
  })
  it('is gone when it is switched off, given a new address, or only guessed at', () => {
    const { box } = house(), site = box.one('site', 'front')!; expect(answer(ctx(box, site.key), [site.key], {}).status).toBe(200)
    anew(box, site); expect(answer(ctx(box, site.key), [site.key], {}).status).toBe(404); const now = box.one('site', 'front')!; change(box, now, { on: false }); expect(behind(box, now.key)).toBeFalsy()
    for (const key of ['', 'front', 'x'.repeat(24), '__proto__']) expect(answer(ctx(box, key), [key], {}).status).toBe(404)
    const thread = box.put('thread', { id: 't', wire: 'web', who: { name: 'Lan', phone: '442079460123' }, state: 'open', read: {}, at: 1 } as never) as never; openPage(box, thread, true); const key = box.one('thread', 't')!.page!.key
    expect(answer(ctx(box, key), [key], {}).status).toBe(200); openPage(box, box.one('thread', 't')!, false); expect(answer(ctx(box, key), [key], {}).status).toBe(404)
  })
  it('has keys nobody guesses', () => { const some = Array.from({ length: 200 }, newKey); expect(new Set(some).size).toBe(200); for (const one of some) { expect(one.length).toBeGreaterThanOrEqual(22); expect(one).toMatch(KEY) } })
  it('tells a machine that all went well and keeps nothing', () => { const { box } = house(), key = box.one('site', 'front')!.key, n = box.all('thread').length; expect(answer(ctx(box, key), [key, 'ask'], {}, sent({ name: 'Bot', reach: 'bot@spam.test', words: 'buy', website: 'x' })).status).toBe(200); expect(box.all('thread')).toHaveLength(n) })
  it('makes the row and the customer from a form, without what was hidden from them', () => {
    const { box } = house(); box.put('table', { id: 'leads', name: 'Leads', one: 'lead', icon: 'Table2', order: 9, by: 'ann', at: 0, fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'mail', name: 'Mail', type: 'email' }, { id: 'kind', name: 'Kind', type: 'choice', options: [{ id: 'a', name: 'A', tone: 'info' }, { id: 'b', name: 'B', tone: 'ok' }] }, { id: 'more', name: 'More', type: 'text' }, { id: 'inside', name: 'Inside', type: 'text' }], views: [{ id: 'form', name: 'Ask us', kind: 'form', hidden: ['inside'] }] } as never)
    box.put('site', { ...draftOf(box, 'form', { id: 'form', table: 'leads', view: 'form', when: { more: { field: 'kind', value: 'b' } } } as never), on: true }); const key = box.one('site', 'form')!.key
    expect(answer(ctx(box, key), [key, 'send'], {}, sent({ 'f-name': 'Mai', 'f-mail': 'no', 'f-kind': 'a' })).status).toBe(422)
    expect(answer(ctx(box, key), [key, 'send'], {}, sent({ 'f-name': 'Mai', 'f-mail': 'mai@home.test', 'f-kind': 'a', 'f-more': 'hidden', 'f-inside': 'forged' })).status).toBe(200)
    const row = box.all('row').find((one) => one.table === 'leads')!; expect(row.values).toMatchObject({ name: 'Mai', mail: 'mai@home.test', kind: 'a' }); expect(row.values.inside).toBeUndefined(); expect(row.values.more).toBeUndefined()
    expect(box.all('thread').find((one) => one.row === row.id)?.who).toMatchObject({ name: 'Mai', handle: 'mai@home.test' })
  })
})
describe('the door', () => {
  const folders: string[] = [], opened: Served[] = []
  afterEach(async () => { for (const one of opened.splice(0)) await one.close().catch(() => {}); for (const one of folders.splice(0)) rmSync(one, { recursive: true, force: true }) })
  const start = async (first: () => Held = () => ({ ...sample(), deed: [] })) => { const data = mkdtempSync(join(tmpdir(), 'os-outside-')); folders.push(data); const os = await serve({ keep: sqliteKeep(data), first }); opened.push(os); return os }
  const AT = 'http://quay.test', call = (os: Served, path: string, body?: Record<string, string> | FormData, more: Record<string, string> = {}) => os.fetch(new Request(AT + path, body ? { method: 'POST', body: body instanceof FormData ? body : new URLSearchParams(body), headers: { origin: AT, ...more } } : { headers: more }), '10.0.0.1')
  const held = sample(), FRONT = `/o/${held.site!.find((one) => one.id === 'front')!.key}`, thread = held.thread!.find((one) => one.page)!, MINE = `/o/${thread.page!.key}`
  it('gives one page with one script it vouches for, small enough for a bad phone', async () => {
    const os = await start(), got = await call(os, `${FRONT}/book/talk`), html = await got.text(); expect(got.status).toBe(200)
    expect(got.headers.get('content-security-policy')).toMatch(/default-src 'none'.*script-src 'sha256-/); expect(html).not.toMatch(/<script src|<link/)
    const packed = await new Response(new Blob([html]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer(); expect(packed.byteLength).toBeLessThan(90_000)
    expect((await call(os, '/o/nothing-behind-this-key-0')).status).toBe(404); expect((await call(os, `${MINE}/i/whatever`)).status).toBe(404); expect((await call(os, `${FRONT}/f/anything`)).status).toBe(404)
  })
  it('reads out one calendar behind its own address, and books what a firm asked for besides, over the wire', async () => {
    const key = newKey(), first = (): Held => { const some = sample(); return { ...some, deed: [], feed: [{ id: 'ines', key, from: [] }], offer: some.offer!.map((one) => (one.id === 'talk' ? { ...one, questions: [{ id: 'q', words: 'Where?', kind: 'text' as const, need: true }] } : one)) } }, os = await start(first), got = await call(os, `/o/${key}`)
    expect(got.headers.get('content-type')).toBe('text/calendar; charset=utf-8'); expect(await got.text()).toMatch(/^BEGIN:VCALENDAR[^]*BEGIN:VEVENT/)
    const times = await (await call(os, `${FRONT}/book/talk`)).text(), at = /at=(\d{13})/.exec(times)![1]!, form = { at, name: 'Mai', phone: '+442079460555' }
    expect((await call(os, `${FRONT}/book/talk`, form)).status).toBe(422); expect((await call(os, `${FRONT}/book/talk`, { ...form, 'q-q': 'Here' })).status).toBe(303); expect((await call(os, `${FRONT}/book/talk`, { ...form, name: 'Leo', phone: '+442079460556', 'q-q': 'There', who: 'nobody' })).status).toBeLessThan(500)
  })
  it('lets a device in once it knows the digits, on that address only', async () => {
    const os = await start(), shut = await (await call(os, MINE)).text(); expect(shut).not.toContain(thread.who.name)
    const wrong = await call(os, `${MINE}/in`, { last: '0000' }); expect(wrong.headers.get('set-cookie')).toBeNull()
    const got = await call(os, `${MINE}/in`, { last: thread.who.phone!.slice(-4) }), cookie = got.headers.get('set-cookie')!; expect(got.status).toBe(303); expect(cookie).toMatch(new RegExp(`Path=${MINE};.*HttpOnly.*SameSite=Lax`))
    expect(await (await call(os, MINE, undefined, { cookie: cookie.split(';')[0]! })).text()).toContain(thread.who.name.split(' ')[0])
    for (let n = 0; n < 8; n++) await call(os, `${MINE}/in`, { last: '1111' }); expect((await call(os, `${MINE}/in`, { last: thread.who.phone!.slice(-4) })).status).toBe(429)
  })
  it('takes a post only from its own page, not too big and not too often', async () => {
    const os = await start(), body = { name: 'Mai', reach: 'mai@home.test', words: 'Hello' }; expect((await call(os, `${FRONT}/ask`, body, { origin: 'http://elsewhere.test' })).status).toBe(403)
    expect((await call(os, `${FRONT}/ask`, { ...body, words: 'x'.repeat(300_000) })).status).toBe(413)
    const all: number[] = []; for (let n = 0; n < 104; n++) all.push((await call(os, `${FRONT}/ask`, body)).status); expect(all[0]).toBeLessThan(400); expect(all.at(-1)).toBe(429)
  })
  it('counts a house, not each of its addresses, and gives one so many hours and no more', async () => {
    expect(houseAt('2001:db8:1:2:aaaa::1')).toBe(houseAt('2001:0db8:1:2::9')); expect(houseAt('2001:db8:1:3::1')).not.toBe(houseAt('2001:db8:1:2::1')); expect(houseAt('::1')).toBe('0:0:0:0'); expect(houseAt('10.0.0.1')).toBe('10.0.0.1'); expect(houseAt('::ffff:10.0.0.1')).toBe('::ffff:10.0.0.1')
    const os = await start(), before = os.box.all('visit').length, times = [...new Set([...(await (await call(os, `${FRONT}/book/talk`)).text()).matchAll(/at=(\d{13})/g)].map((one) => one[1]!))].filter((one, _, them) => (Number(one) - Number(them[0])) % 7_200_000 === 0), all: number[] = []
    for (let n = 0; n < 19; n++) all.push((await call(os, `${FRONT}/book/talk`, { at: times[n % times.length]!, name: `Bot ${n}`, phone: `020794601${n + 10}` })).status); expect(all.slice(0, 2)).toEqual([303, 303]); expect(all.slice(15)).toEqual([429, 429, 429, 429]); expect(os.box.all('visit').length - before).toBeLessThanOrEqual(15)
  })
  it('takes no files where none are asked for, and only so many in all', async () => {
    const os = await start(), form = (bytes: number) => { const one = new FormData(); one.set('words', 'x'); one.append('files', new File([new Uint8Array(bytes)], 'a.pdf', { type: 'application/pdf' })); return one }
    expect((await call(os, `${FRONT}/ask`, form(400_000))).status).toBe(413); expect((await call(os, `${MINE}/write`, form(400_000))).status, 'before the gate').toBe(413)
    const cookie = (await call(os, `${MINE}/in`, { last: thread.who.phone!.slice(-4) })).headers.get('set-cookie')!.split(';')[0]!, all: number[] = []; for (let n = 0; n < 7; n++) all.push((await call(os, `${MINE}/write`, form(9_500_000), { cookie })).status); expect(all).toEqual([303, 303, 303, 303, 303, 303, 429])
  })
  it('says no in words, beside what was written, and promises nothing that was not kept', async () => {
    const os = await start(), got = await call(os, `${FRONT}/ask`, { name: 'Mai', reach: 'mai@home.test', words: 'x'.repeat(300_000) }, { 'x-out': '1' }); expect(got.status).toBe(413); expect(await got.json()).toMatchObject({ why: expect.stringMatching(/too big/) })
    expect((await call(os, '/o/nothing-behind-this-key-0/ask', { name: 'x' })).status).toBe(404); const was = os.box.source.write; os.box.source.write = async () => { throw new Error('the disk is full') }; const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const n = os.box.all('turn').length; expect((await call(os, `${FRONT}/ask`, { name: 'Mai', reach: 'mai@home.test', words: 'Hello' })).status).toBe(500); expect(os.box.all('turn')).toHaveLength(n); os.box.source.write = was; log.mockRestore(); expect((await call(os, `${FRONT}/ask`, { name: 'Mai', reach: 'mai@home.test', words: 'Hello' })).status).toBeLessThan(400)
  })
  it('gives the hour to one of two who press together', async () => {
    const os = await start(), { offer } = held, one = offer!.find((each) => each.id === 'morning')!, html = await (await call(os, `${FRONT}/book/${one.id}`)).text(), at = /at=(\d{13})/.exec(html)?.[1]; expect(at).toBeTruthy()
    const all = await Promise.all(['Mai', 'Ben'].map((name, n) => call(os, `${FRONT}/book/${one.id}`, { at: at!, name, phone: `0207946012${n}` }))); expect(all.map((each) => each.status).sort()).toEqual([303, 409])
  })
  it('keeps a file they send, and gives it back to them only', async () => {
    const os = await start(), cookie = (await call(os, `${MINE}/in`, { last: thread.who.phone!.slice(-4) })).headers.get('set-cookie')!.split(';')[0]!, form = new FormData(); form.set('words', 'Our logo'); form.append('files', new File(['%PDF-1.4 x'], 'logo.pdf', { type: 'application/pdf' })); const bad = new FormData(); bad.set('words', 'Our logo'); bad.append('files', new File(['%PDF-1.4 x'], 'logo.pdf', { type: 'application/pdf' })); bad.append('files', new File(['<script>'], 'evil.html', { type: 'text/html' }))
    // One we do not take: they are told, and nothing half is kept.
    expect((await call(os, `${MINE}/write`, bad, { cookie })).status).toBe(415); expect(await (await call(os, MINE, undefined, { cookie })).text()).not.toContain('logo.pdf'); expect((await call(os, `${MINE}/write`, form, { cookie })).status).toBe(303); const html = await (await call(os, MINE, undefined, { cookie })).text(), file = [...html.matchAll(/\/f\/[\w-]+/g)].at(-1)?.[0]; expect(file).toBeTruthy(); expect(html).not.toContain('evil.html')
    const got = await call(os, MINE + file, undefined, { cookie }); expect(got.status).toBe(200); expect(got.headers.get('content-disposition')).toMatch(/^attachment/); expect((await call(os, MINE + file)).status).toBe(404)
  })
  it('blocks signed-in staff from posting customer-only answers over /o/, while allowing real customers', async () => {
    const askKey = newKey(), pieceKey = newKey(), now = Date.now()
    const first = (): Held => {
      const some = sample()
      const targetOrder = some.order![0]!
      return {
        ...some,
        deed: [],
        order: some.order!.map((one) => (one.id === targetOrder.id ? { ...one, asked: { key: askKey, at: now, by: 'ines' } } : one)),
        commission: [...(some.commission ?? []), { id: 'cm-staff', number: 'B0001', who: 'Kai', title: 'Sign', words: 'Oak', state: 'check', steps: [], tries: [{ id: 't1', file: 'f1', by: 'ines', at: now }], marks: [], key: pieceKey, by: 'ines', at: now }],
      }
    }
    const os = await start(first)
    const link = (await os.link('ines')).split('/').at(-1)
    const door = await os.fetch(new Request(`${AT}/api/door`, { method: 'POST', headers: { origin: AT, 'content-type': 'application/json' }, body: JSON.stringify({ link }) }), '10.0.0.1')
    expect(door.status).toBe(200)
    const staffCookie = door.headers.get('set-cookie')!.split(';')[0]!
    // Signed-in staff POSTing CSAT or bespoke approval must be refused with 403.
    const staffHow = await call(os, `/o/${askKey}/how`, { score: '5', words: 'Great' }, { cookie: staffCookie })
    expect(staffHow.status).toBe(403)
    expect(os.box.one('order', sample().order![0]!.id)?.asked?.got).toBeUndefined()
    const staffSay = await call(os, `/o/${pieceKey}/say`, { say: 'yes', of: 't1' }, { cookie: staffCookie })
    expect(staffSay.status).toBe(403)
    expect(os.box.one('commission', 'cm-staff')?.tries[0]?.said).toBeUndefined()
    // Positive side: an unauthenticated customer can still submit their own CSAT score.
    const custHow = await call(os, `/o/${askKey}/how`, { score: '5', words: 'Loved it' })
    expect(custHow.status).toBe(303)
    expect(os.box.one('order', sample().order![0]!.id)?.asked?.score).toBe(5)
  })
})
describe('an agent', () => {
  const say = (box: Box, input: unknown) => act(box, 'scout', 'outside', input), free = () => { const box = new Box(memorySource(), { ...sample(), deed: [] }); box.patch('person', 'scout', { may: Object.fromEntries(REACHES.map((one) => [one, 'alone'])) }); return box }
  it('reads what is open and what came in', () => { const told = say(free(), {}); expect(told.wrong, told.text).toBeFalsy(); expect(told.text).toMatch(/front page: open/); expect(told.text).toMatch(/offer\/talk First talk: 30 min/) })
  it('always asks a person before anything opens to the world, whatever it may do alone', () => {
    const box = free(); box.patch('site', 'front', { on: false })
    const asks = say(box, { page: 'front page', open: true, why: 'x' }); expect(asks.wrong, asks.text).toBeFalsy(); expect(box.one('site', 'front')!.on).toBe(false); expect(box.all('deed').at(-1)!.state).toBe('asks')
    const made = say(box, { book: 'Night class', minutes: 90, price: 20, seats: 6, open: true, why: 'x' }); expect(made.wrong, made.text).toBeFalsy(); expect(box.all('offer').some((one) => one.name === 'Night class' && one.on)).toBe(false)
    const shut = say(box, { page: 'booking', open: false, why: 'x' }); expect(shut.wrong, shut.text).toBeFalsy(); expect(box.one('site', 'book')!.on).toBe(false)
  })
  it('asks as well before an open page shows somebody else', () => { const was = { id: 't', page: { key: newKey(), on: true, by: 'ann', at: 1 }, row: 'a' }; for (const part of [{ row: 'b' }, { papers: { p: { title: 'x' } } }, { page: { ...was.page, key: newKey() } }]) expect(opensUp({ of: 'thread', was, now: { ...was, ...part } } as never)).toBe(true); expect(opensUp({ of: 'thread', was, now: { ...was, whose: 'ann' } } as never)).toBe(false); expect(opensUp({ of: 'thread', was: { ...was, page: undefined }, now: { ...was, page: undefined, row: 'b' } } as never)).toBe(false) })
  it('is told what it got wrong', () => { const box = free(); for (const bad of [{ page: 'moon' }, { page: 'booking', layout: 'spiral' }, { book: 'X', minutes: 1 }, { visit: 'visit/none', yes: true }, { customer: 'Nobody Atall' }]) expect(say(box, { ...bad, why: 'x' }).wrong, JSON.stringify(bad)).toBeTruthy() })
})
it('draws the code of an address: the three corners, and a quiet line between them', () => { const got = code('https://quay.test/o/abcdefghijklmnopqrstuv'), n = got.length; expect((n - 17) % 4).toBe(0); for (const [x, y] of [[0, 0], [n - 7, 0], [0, n - 7]] as const) { for (let i = 0; i < 7; i++) expect(got[y]![x + i]).toBeTruthy(); expect(got[y + 1]![x + 1]).toBeFalsy(); expect(got[y + 3]![x + 3]).toBeTruthy() } })
