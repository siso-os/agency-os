// What a firm may want of a booking beyond an hour and a name: more in one visit, a row of visits, a list to wait on, questions, money ahead,
// a reminder, a delay, and calendars that are read from elsewhere and into elsewhere.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Offer, Visit } from '../workspace/src/base/model.ts'
import { depositOf } from '../workspace/src/booking/ahead.ts'
import { answer as open, type Form } from '../workspace/src/outside/answer.ts'
import { answerVisit, isLive } from '../workspace/src/outside/asks.ts'
import { book, callOff, HOLDS, MOST_AGAIN, move, passOn, restOf, runLate, take, waitFor, type Booked } from '../workspace/src/booking/book.ts'
import type { Ctx } from '../workspace/src/outside/draw.ts'
import { addFrom, dropFrom, fedDays, feedFile, openOurs } from '../workspace/src/booking/feeds.ts'
import { chosen, offerOf, timesFor } from '../workspace/src/booking/free.ts'
import { busyIn, calendarOf, folded, MOST_TIMES } from '../workspace/src/booking/ical.ts'
import { draftOf, newOffer } from '../workspace/src/outside/sites.ts'
import { tellDue, toTell, wasTold } from '../workspace/src/booking/tell.ts'
import { openFeeds } from '../workspace/src/server/feeds.ts'
import { NotThere } from '../workspace/src/server/reach.ts'
import { sees } from '../workspace/src/server/sight.ts'

const HOUR = 3_600_000, DAY = 24 * HOUR, NOW = Date.parse('2026-03-24T09:00:00Z'), at = (said: string) => Date.parse(`${said}Z`)
beforeEach(() => { setLocale('en'); vi.useFakeTimers({ now: NOW, toFake: ['Date'] }) })
afterEach(() => { vi.useRealTimers() })
function house(part: Partial<Offer> = {}, zone = 'Europe/London') {
  const held = bare({ name: 'Quay' }, { id: 'ann', name: 'Ann' }), box = new Box(memorySource(), { ...held, person: [...held.person!, { ...held.person![0]!, id: 'bob', name: 'Bob', email: 'bob@quay.test' }] }), was = box.one('house', 'house')!
  box.put('house', { ...was, zone, currency: 'GBP', hours: { days: [1, 2, 3, 4, 5], from: '09:00', until: '17:00', soon: 60 } })
  const one = box.put('offer', newOffer(box, { id: 'cut', name: 'Haircut', on: true, minutes: 60, who: ['ann'], soon: 0, ahead: 90, step: 60, price: 4000, ...part }))
  for (const kind of ['front', 'book', 'mine'] as const) box.put('site', { ...draftOf(box, kind), on: true })
  return { box, offer: one }
}
const them = (name: string, when: number, more = {}) => ({ name, phone: `4477009${String([...name].reduce((n, one) => n * 31 + one.charCodeAt(0), 7) % 100000).padStart(5, '0')}`, at: when, zone: 'Europe/London', ...more })
const got = (one: Booked): Visit => { if ('near' in one) throw new Error('taken'); return one.visit }
const sent = (values: Record<string, string>): Form => ({ values: Object.fromEntries(Object.entries(values).map(([name, value]) => [name, [value]])), files: {} })
const ctx = (box: Box, key: string, more: Partial<Ctx> = {}): Ctx => ({ box, now: Date.now(), key, zone: 'Europe/London', href: (to) => `/o/${to}`, pic: (ref) => ref, file: (id) => `/f/${id}`, known: () => false, slow: () => false, ...more })
const answer = (on: Ctx, path: string[], q: Record<string, string | undefined> = {}, form?: Form) => open(on, path, q, form)
const live = (box: Box) => box.all('visit').filter(isLive)
/** Ann has nothing left on a day but the hours that are named. */
const fill = (box: Box, day: string, but: number[] = []) => { for (let hour = 9; hour < 17; hour++) if (!but.includes(hour)) box.put('day', { id: `f${day}${hour}`, title: 'Busy', start: at(`${day}T${String(hour).padStart(2, '0')}:00`), end: at(`${day}T${String(hour + 1).padStart(2, '0')}:00`), people: ['ann'], tone: 'neutral', by: 'ann' }) }

describe('more than one service in one visit', () => {
  const two = () => { const it = house({ with: ['wash'] }); it.box.put('offer', newOffer(it.box, { id: 'wash', name: 'Wash', on: true, minutes: 30, who: ['ann', 'bob'], soon: 0, ahead: 90, step: 60, price: 1500 })); return it }
  it('takes the time and the price of both, and stands once in the calendar', () => {
    const { box, offer } = two(), visit = got(book(box, offer, { ...them('Mia', at('2026-03-26T09:00')), more: ['wash'] }, NOW))
    expect(visit.end - visit.start).toBe(90 * 60_000); expect(offerOf(box, visit)).toMatchObject({ name: 'Haircut + Wash', price: 5500, minutes: 90, who: ['ann'] })
    expect(box.all('day')).toHaveLength(1); expect(timesFor(box, offer, at('2026-03-26T00:00'), at('2026-03-26T23:00'), { now: NOW })[0]!.at).toBe(at('2026-03-26T11:00'))
  })
  it('does not put together what the firm did not', () => {
    const { box, offer } = two(); box.put('offer', newOffer(box, { id: 'odd', name: 'Odd', on: true, minutes: 30, who: ['ann'] }))
    expect(chosen(box, offer, ['odd'])).toBeFalsy(); expect('near' in book(box, offer, { ...them('Mia', at('2026-03-26T09:00')), more: ['odd'] }, NOW)).toBe(true); expect(live(box)).toEqual([])
    const key = box.one('site', 'book')!.key, page = answer(ctx(box, key), [key, 'cut'], { w: 'odd', at: String(at('2026-03-26T09:00')) }); expect(page.html).not.toContain('Odd')
  })
  it('keeps its length and its hour when it is moved', () => {
    const { box, offer } = two(), visit = got(book(box, offer, { ...them('Mia', at('2026-03-26T09:00')), more: ['wash'] }, NOW)), done = move(box, visit, at('2026-03-26T15:00'), NOW)
    expect('visit' in done && done.visit.end).toBe(at('2026-03-26T16:30')); expect('near' in move(box, box.one('visit', visit.id)!, at('2026-03-26T16:00'), NOW), 'it would end after we shut').toBe(true)
  })
})
describe('a visit that comes back', () => {
  it('books the same hour each time, over the week the clock changes, and says which were taken', () => {
    const { box, offer } = house({ again: 1 }); got(book(box, offer, them('Zed', at('2026-04-09T09:00')), NOW))
    const done = book(box, offer, { ...them('Mia', at('2026-03-26T10:00')), times: 4 }, NOW) as { visit: Visit; missed: number[] }
    expect(done.missed).toEqual([at('2026-04-09T09:00')]); expect([done.visit, ...restOf(box, done.visit)].map((one) => new Date(one.start).toISOString().slice(0, 16))).toEqual(['2026-03-26T10:00', '2026-04-02T09:00', '2026-04-16T09:00'])
    const page = answer(ctx(box, done.visit.key), [done.visit.key]).html; expect(page).toContain('And then'); expect(page).toContain('taken, not booked')
  })
  it('is not more often than the firm wants, however many are asked for', () => {
    const { box, offer } = house({ again: 1 }); const done = book(box, offer, { ...them('Mia', at('2026-03-26T10:00')), times: 9999 }, NOW) as { visit: Visit; missed: number[] }; expect(live(box).length + done.missed.length).toBeLessThanOrEqual(MOST_AGAIN)
    const plain = house(); book(plain.box, plain.offer, { ...them('Mia', at('2026-03-26T10:00')), times: 6 }, NOW); expect(live(plain.box), 'the switch is off').toHaveLength(1)
  })
  it('is called off one at a time, or from here on', () => {
    const { box, offer } = house({ again: 1 }), first = got(book(box, offer, { ...them('Mia', at('2026-03-26T10:00')), times: 4 }, NOW)), [second] = restOf(box, first)
    callOff(box, first, NOW); expect(live(box)).toHaveLength(3); callOff(box, second!, NOW, { rest: true }); expect(live(box)).toEqual([]); expect(box.all('day')).toEqual([])
  })
})
describe('the waiting list', () => {
  const day = '2026-03-26', full = () => { const it = house({ waits: true }); fill(it.box, day, [10]); const visit = got(book(it.box, it.offer, them('Has it', at(`${day}T10:00`)), NOW)); return { ...it, visit } }
  const waits = (box: Box, offer: Offer, name: string, now: number) => waitFor(box, offer, { ...them(name, 0), day }, now)
  it('gives a freed time to whoever waited longest, then to the next, and to nobody else meanwhile', () => {
    const { box, offer, visit } = full(), late = waits(box, offer, 'Late', NOW + 2), early = waits(box, offer, 'Early', NOW + 1), held = (one: Visit) => box.one('visit', one.id)!.held
    expect(passOn(box, NOW + 3)).toEqual([]); callOff(box, visit, NOW + 4)
    expect(held(early)?.at).toBe(at(`${day}T10:00`)); expect(held(late)).toBeUndefined()
    expect('near' in book(box, offer, them('Stranger', at(`${day}T10:00`)), NOW + 5), 'it is kept').toBe(true)
    passOn(box, NOW + 5 + HOLDS + 1); expect(held(late)?.at, 'the first let it go by').toBe(at(`${day}T10:00`))
    expect(take(box, box.one('visit', early.id)!, NOW + 6 + HOLDS), 'too late').toBeNull()
    expect(take(box, box.one('visit', late.id)!, NOW + 6 + HOLDS)?.visit).toMatchObject({ state: 'yes', start: at(`${day}T10:00`), who: 'ann' }); expect(live(box)).toHaveLength(1)
  })
  it('asks only for the person they want', () => {
    const { box, offer } = house({ waits: true, who: ['ann', 'bob'] }); fill(box, day); got(book(box, offer, { ...them('Has Bob', at(`${day}T09:00`)), who: 'bob' }, NOW))
    const wants = waitFor(box, offer, { ...them('Mia', 0), day, who: 'ann' }, NOW); passOn(box, NOW); expect(box.one('visit', wants.id)!.held).toBeUndefined()
  })
  it('is on the page of a day that is full, from there to a ticket, and off again', () => {
    const { box, offer, visit } = full(), key = box.one('site', 'book')!.key
    expect(answer(ctx(box, key), [key, 'cut'], { d: day }).html).toContain('Wait for a time')
    expect(answer(ctx(box, key), [key, 'cut', 'wait'], { d: day }).html).toContain('Put me on the list')
    const wrong = answer(ctx(box, key), [key, 'cut', 'wait'], {}, sent({ day, name: 'Mia', phone: '12' })); expect(wrong.status).toBe(422)
    const on = answer(ctx(box, key), [key, 'cut', 'wait'], {}, sent({ day, name: 'Mia', phone: '07700 900123' })); expect(on.html).toContain('You are on the list')
    const mine = box.all('visit').find((one) => one.state === 'waits')!; callOff(box, visit, NOW)
    const page = answer(ctx(box, mine.key), [mine.key]).html; expect(page).toContain('A time came free'); expect(page).toContain('Take it')
    expect(answer(ctx(box, mine.key), [mine.key, 'take'], {}, sent({})).html).toContain('See you then'); expect(box.one('visit', mine.id)!.state).toBe('yes')
    expect(answer(ctx(box, mine.key), [mine.key, 'take'], {}, sent({})).html, 'pressed twice').toContain('See you then'); expect(live(box)).toHaveLength(1); void offer
  })
  it('is not there while it is off, nor for a day that is not', () => {
    const { box } = house(), key = box.one('site', 'book')!.key; fill(box, day)
    expect(answer(ctx(box, key), [key, 'cut'], { d: day }).html).not.toContain('Wait for a time'); expect(answer(ctx(box, key), [key, 'cut', 'wait'], { d: day }).status).toBe(404)
    const day_ = house({ waits: true }), its = day_.box.one('site', 'book')!.key; for (const bad of ['2026-02-31', '2020-01-01', '2036-01-01', 'x']) expect(answer(ctx(day_.box, its), [its, 'cut', 'wait'], { d: bad }).status, bad).toBe(404)
  })
})
describe('questions, and money ahead', () => {
  const questions = [{ id: 'a', words: 'How long is it?', kind: 'pick' as const, options: ['Short', 'Long'], need: true }, { id: 'b', words: 'First time?', kind: 'yes' as const }]
  const go = (box: Box, more: Record<string, string>) => { const key = box.one('site', 'book')!.key; return answer(ctx(box, key), [key, 'cut'], {}, sent({ at: String(at('2026-03-26T10:00')), name: 'Mia', phone: '07700 900123', ...more })) }
  it('waits for what must be answered, takes only an answer that was offered, and keeps what was said', () => {
    const { box } = house({ questions }); expect(go(box, {}).status).toBe(422); expect(go(box, { 'q-a': '<b>Green</b>' }).status).toBe(422); expect(live(box)).toEqual([])
    expect(go(box, { 'q-a': 'Long', 'q-b': 'Yes' }).status ?? 200).toBe(200); expect(live(box)[0]!.answers).toEqual([{ words: 'How long is it?', said: 'Long' }, { words: 'First time?', said: 'Yes' }])
  })
  it('asks for the money on an order of its own, and lets that go with the visit unless something was paid', () => {
    const { box, offer } = house({ deposit: 1000, pays: 'Quay Bank 0001' }), visit = got(book(box, offer, them('Mia', at('2026-03-26T10:00')), NOW)); expect(depositOf(box, offer, visit)).toEqual({ asked: 1000, paid: 0, left: 1000 })
    const page = answer(ctx(box, visit.key), [visit.key]).html; expect(page).toContain('£10'); expect(page).toContain('Quay Bank 0001')
    move(box, visit, at('2026-03-27T11:00'), NOW); expect(box.one('order', visit.order)).toMatchObject({ day: '2026-03-27', time: '11:00' })
    callOff(box, box.one('visit', visit.id)!, NOW); expect(box.one('order', visit.order)!.state).toBe('cancelled')
    const paid = got(book(box, offer, them('Leo', at('2026-03-26T10:00')), NOW)); box.put('payment', { id: 'p1', dir: 'in', way: 'transfer', for: 'deposit', amount: 1000, currency: 'GBP', order: paid.order, by: 'ann', at: NOW })
    expect(depositOf(box, offer, paid)?.left).toBe(0); callOff(box, paid, NOW); expect(box.one('order', paid.order)!.state).not.toBe('cancelled'); expect(box.all('turn').some((one) => one.words.includes('A deposit was paid'))).toBe(true)
  })
  it('makes no order for what costs nothing', () => { const { box, offer } = house({ deposit: 1000, price: undefined }); expect(got(book(box, offer, them('Mia', at('2026-03-26T10:00')), NOW)).order).toBeUndefined(); expect(box.all('order')).toEqual([]) })
})
describe('what they still have to hear', () => {
  it('is a reminder when its hour has come, once, and again when the visit was moved', () => {
    const { box, offer } = house({ remind: 24 }), visit = got(book(box, offer, them('Mia', at('2026-03-26T10:00')), NOW)), near = at('2026-03-25T10:30')
    expect(toTell(box, near - HOUR)).toEqual([]); const [due] = toTell(box, near, (key) => `https://q.test/o/${key}`); expect(due).toMatchObject({ what: 'remind', way: 'hand' }); expect(due!.words).toContain(`https://q.test/o/${visit.key}`)
    expect(tellDue(box, near), 'nobody is written to by itself where that is not allowed').toBe(0); wasTold(box, due!); expect(toTell(box, near)).toEqual([])
    move(box, box.one('visit', visit.id)!, at('2026-03-26T14:00'), NOW); expect(toTell(box, at('2026-03-25T15:00'))).toHaveLength(1)
  })
  it('is not said to whoever only just booked, was refused, or called it off', () => {
    const { box, offer } = house({ remind: 48, asks: true }), one = got(book(box, offer, them('Mia', at('2026-03-26T08:00') + 2 * HOUR), NOW)); expect(toTell(box, at('2026-03-24T12:00'))).toEqual([])
    answerVisit(box, one, false); expect(toTell(box, at('2026-03-24T12:00'))).toEqual([])
  })
  it('is that we run late, on their page too; and theirs comes to us', () => {
    const { box, offer } = house(), visit = got(book(box, offer, them('Mia', at('2026-03-24T11:00')), NOW)); runLate(box, visit, 20, 'us', NOW); expect(toTell(box, NOW)[0]).toMatchObject({ what: 'late' }); expect(answer(ctx(box, visit.key), [visit.key]).html).toContain('about 20 minutes late')
    answer(ctx(box, visit.key), [visit.key, 'late'], {}, sent({ minutes: '10' })); expect(box.one('visit', visit.id)!.late).toMatchObject({ by: 'them', minutes: 10 }); expect(box.all('turn').some((one) => one.words.includes('10 minutes late'))).toBe(true)
    answer(ctx(box, visit.key), [visit.key, 'late'], {}, sent({ minutes: '9999' })); expect(box.one('visit', visit.id)!.late!.minutes).toBe(10)
  })
})
describe('a link of their own', () => {
  it('leads to what that person does, with them, and says so', () => {
    const { box } = house({ who: ['ann', 'bob'] }); box.put('offer', newOffer(box, { id: 'dye', name: 'Colour', on: true, who: ['ann'] })); const key = box.one('site', 'book')!.key, page = answer(ctx(box, key), [key], { who: 'bob' }).html
    expect(page).toContain('Bob'); expect(page).toContain('Haircut'); expect(page).not.toContain('Colour'); expect(page).toContain('who=bob'); expect(answer(ctx(box, key), [key], { who: 'nobody' }).status ?? 200).toBe(200)
  })
})
const cal = (...events: string[][]) => ['BEGIN:VCALENDAR', 'VERSION:2.0', ...events.flatMap((one, n) => ['BEGIN:VEVENT', `UID:e${n}`, ...one, 'END:VEVENT']), 'END:VCALENDAR'].join('\r\n')
const busy = (text: string, from = '2026-03-23T00:00', until = '2026-04-30T00:00', zone = 'Europe/London') => busyIn(text, at(from), at(until), zone).busy.map((one) => `${new Date(one.from).toISOString().slice(5, 16)} ${(one.until - one.from) / HOUR}`)
describe('a calendar from elsewhere', () => {
  it('is read with its zones, whole days, rows, gaps in them, and times that were moved', () => {
    expect(busy(cal(['DTSTART:20260326T100000Z', 'DTEND:20260326T113000Z']))).toEqual(['03-26T10:00 1.5'])
    expect(busy(cal(['DTSTART;TZID=America/New_York:20260326T100000', 'DURATION:PT2H']))).toEqual(['03-26T14:00 2'])
    expect(busy(cal(['DTSTART;VALUE=DATE:20260329', 'DTEND;VALUE=DATE:20260330'])), 'the day the clock changes has 23 hours').toEqual(['03-29T00:00 23'])
    expect(busy(cal(['DTSTART;TZID=Europe/London:20260326T100000', 'DTEND;TZID=Europe/London:20260326T110000', 'RRULE:FREQ=WEEKLY;COUNT=4', 'EXDATE;TZID=Europe/London:20260402T100000']))).toEqual(['03-26T10:00 1', '04-09T09:00 1', '04-16T09:00 1'])
    const moved = ['BEGIN:VCALENDAR', 'BEGIN:VEVENT', 'UID:x', 'DTSTART:20260326T100000Z', 'DTEND:20260326T110000Z', 'RRULE:FREQ=DAILY;UNTIL=20260328T235959Z', 'END:VEVENT', 'BEGIN:VEVENT', 'UID:x', 'RECURRENCE-ID:20260327T100000Z', 'DTSTART:20260327T150000Z', 'DTEND:20260327T160000Z', 'END:VEVENT', 'END:VCALENDAR'].join('\n')
    expect(busy(moved)).toEqual(['03-26T10:00 1', '03-27T15:00 1', '03-28T10:00 1'])
  })
  it('leaves out what is off and what does not keep them busy', () => { expect(busy(cal(['DTSTART:20260326T100000Z', 'DTEND:20260326T110000Z', 'STATUS:CANCELLED'], ['DTSTART:20260326T120000Z', 'DTEND:20260326T130000Z', 'TRANSP:TRANSPARENT']))).toEqual([]) })
  it('does not fall over a broken file, nor over one made to be endless', () => {
    for (const bad of ['', 'BEGIN:VEVENT', 'BEGIN:VCALENDAR\nBEGIN:VEVENT\nDTSTART:99999999T999999Z\nEND:VEVENT', cal(['DTSTART:20260326T100000Z', 'DTEND:20260326T090000Z']), cal(['DTSTART;TZID=No/Where:20260326T100000', 'DTEND;TZID=No/Where:20260326T110000', 'RRULE:FREQ=;INTERVAL=0'])]) expect(() => busy(bad)).not.toThrow()
    const began = performance.now(), many = busyIn(cal(...Array.from({ length: 3000 }, () => ['DTSTART:19000101T000000Z', 'DURATION:PT1M', 'RRULE:FREQ=DAILY'])), NOW, NOW + 366 * DAY, 'UTC'); expect(many.busy.length).toBeLessThanOrEqual(MOST_TIMES); busyIn(cal(...Array.from({ length: 3000 }, () => ['DTSTART:19000101T000000Z', 'DURATION:PT1M', 'RRULE:FREQ=DAILY;COUNT=90000'])), NOW, NOW + 366 * DAY, 'UTC'); expect(performance.now() - began).toBeLessThan(3000)
  })
  it('keeps them from being booked, and never says with what', () => {
    const { box, offer } = house(), text = cal(['DTSTART:20260326T100000Z', 'DTEND:20260326T120000Z', 'SUMMARY:Secret doctor']); for (const day of fedDays(text, { who: 'ann', from: 'g', words: 'Busy', zone: 'Europe/London' }, NOW)) box.put('day', day)
    expect(timesFor(box, offer, at('2026-03-26T00:00'), at('2026-03-27T00:00'), { now: NOW }).map((one) => new Date(one.at).getUTCHours())).toEqual([9, 12, 13, 14, 15, 16]); expect(JSON.stringify(box.all('day'))).not.toContain('doctor')
  })
  it('is read by the server: a failure forgets nothing, an address that goes takes its days along', async () => {
    const { box } = house(); addFrom(box, 'ann', 'webcal://cal.test/a.ics'); addFrom(box, 'ann', 'not an address'); expect(box.one('feed', 'ann')!.from).toHaveLength(1)
    let text: string | null = cal(['DTSTART:20260326T100000Z', 'DTEND:20260326T120000Z']); const asked: string[] = [], look = openFeeds({ box, inTurn: (run) => run(), reach: async (address) => { asked.push(address); if (text === null) throw new NotThere('slow'); return { bytes: new TextEncoder().encode(text), type: 'text/calendar', at: address } } }), fed = () => box.all('day').filter((one) => one.id.startsWith('fed.'))
    await look(NOW); expect(asked).toEqual(['https://cal.test/a.ics']); expect(fed()).toHaveLength(1); const kept = fed()[0]; await look(NOW + 60_000); expect(asked, 'not every minute').toHaveLength(1)
    await look(NOW + 20 * 60_000); expect(fed()[0], 'the same one is left as it is').toBe(kept); text = null; await look(NOW + 40 * 60_000); expect(fed()).toHaveLength(1); expect(box.one('feed', 'ann')!.went).toMatchObject({ [box.one('feed', 'ann')!.from[0]!.id]: { wrong: 'slow' } })
    text = '<html>Sign in</html>'; await look(NOW + 60 * 60_000); expect(fed(), 'a page is no calendar').toHaveLength(1); dropFrom(box, 'ann', box.one('feed', 'ann')!.from[0]!.id); await look(NOW + 61 * 60_000); expect(fed()).toEqual([])
  })
})
describe('ours, read elsewhere', () => {
  it('has what they are in, only behind its own address, and nothing after it is shut', () => {
    const { box, offer } = house(); got(book(box, offer, them('Mia; "the, one"', at('2026-03-26T10:00')), NOW)); box.put('day', { id: 'b', title: 'Bob alone', start: at('2026-03-26T10:00'), end: at('2026-03-26T11:00'), people: ['bob'], tone: 'info', by: 'bob' })
    openOurs(box, 'ann', true); const key = box.one('feed', 'ann')!.key!, file = answer(ctx(box, key), [key]).ics!; expect(file).toContain('DTSTART:20260326T100000Z'); expect(file).not.toContain('Bob alone'); expect(busy(file)).toEqual(['03-26T10:00 1'])
    expect(answer(ctx(box, key), [key], {}, sent({ x: '1' })).status).toBe(404); openOurs(box, 'ann', false); expect(answer(ctx(box, key), [key]).status).toBe(404); openOurs(box, 'ann', true); expect(box.one('feed', 'ann')!.key).not.toBe(key)
  })
  it('does not send back what came from there, and is seen by nobody else here', () => {
    const { box } = house(); for (const day of fedDays(cal(['DTSTART:20260326T100000Z', 'DTEND:20260326T120000Z']), { who: 'ann', from: 'g', words: 'Busy', zone: 'UTC' }, NOW)) box.put('day', day); openOurs(box, 'ann', true); const feed = box.one('feed', 'ann')!
    expect(feedFile(box, feed, NOW)).not.toContain('VEVENT'); expect(sees(box, 'ann', 'feed', feed)).toBe(true); expect(sees(box, 'bob', 'feed', feed)).toBe(false)
  })
  it('is written so that any calendar can read it', () => {
    const file = calendarOf([{ id: 'a', title: 'Cắt tóc, gội đầu; dưỡng tóc\nvà nhiều thứ khác nữa cho khách hàng thân thiết', start: NOW, end: NOW + HOUR }], NOW, 'Quay'); expect(file.split('\r\n').every((one) => new TextEncoder().encode(one).length <= 75)).toBe(true); expect(file).toContain('\\,'); expect(file).toContain('\\;'); expect(file).toContain('\\n')
    const long = 'ấ'.repeat(100); expect(folded(long).replace(/\r\n /g, '')).toBe(long)
  })
})
