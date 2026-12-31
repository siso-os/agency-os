// origin: siso build. The count, week and hold action must agree across month and year boundaries.
import { expect, it } from 'vitest'
import { availability, canUndoHold, UNDO_MS, weekOf } from './availability.ts'
import type { Booking, Talent } from './kinds.ts'
import { readWishes, find } from './find.ts'
import { portfolio } from './portfolio.ts'

const today = '2026-12-30', now = Date.parse(today)
const one: Talent = { id: 'a', stage: 'A', craft: [], languages: [], skills: [], zone: 'UTC', papers: [], splits: [], state: 'working', by: 'me', at: now }
const span = { from: today, until: '2027-01-01' }
const held: Booking = { ...span, id: 'b', talent: one.id, client: 'Studio', title: '', state: 'hold', by: 'me', at: now, fee: 0, costs: 0, currency: 'GBP' }
const check = (bookings: Booking[], who = one) => availability(who, span, bookings, now, today)

it('ignores other people, cancelled and expired holds and respects the inclusive last day', () => {
  expect(check([{ ...held, talent: 'z' }, { ...held, state: 'off' }, { ...held, lapses: now }]).free).toBe(true)
  expect(check([{ ...held, from: span.until, state: 'sure' }]).free).toBe(false)
  expect(check([held], { ...one, off: ['2027-01-02'] }).next).toBe('2027-01-03')
  expect(check([], { ...one, off: [today] }).free).toBe(false)
  for (const state of ['asked', 'starting', 'resting', 'left'] as const) expect(check([], { ...one, state }).free).toBe(false)
})
it('marks the selected days independently of the jobs that are still active', () => {
  const week = weekOf(one, check([held]).jobs, today, span)
  expect(week).toHaveLength(7)
  expect(week.filter(day => day.selected).map(day => day.day)).toEqual([today, '2026-12-31', span.until])
  expect(week.filter(day => day.job)).toHaveLength(3)
  const future = { from: '2027-02-04', until: '2027-02-04' }
  expect(weekOf(one, [], today, future)[0]).toMatchObject({ day: future.from, selected: true })
})
it('withdraws only my own unchanged hold within eight seconds', () => {
  const may = (job: Booking, elapsed: number) => canUndoHold(job, held, 'me', now + UNDO_MS, now + elapsed)
  expect(may(held, 7999)).toBe(true)
  expect(may(held, 8000)).toBe(false)
  for (const patch of [{ by: 'other' }, { state: 'sure' as const }, { until: today }, { talent: 'z' }]) expect(may({ ...held, ...patch }, 1)).toBe(false)
})
it('agrees with free searches in both languages for live and expired holds', () => {
  for (const request of ['free', 'rảnh']) {
    const wishes = readWishes(request, today)
    expect(find([one], wishes, [held], now).all).toHaveLength(0)
    expect(find([one], wishes, [{ ...held, lapses: now }], now).all).toHaveLength(1)
  }
})
it('shows the additional work once, without substituting another picture for the portrait', () => {
  const book = portfolio({ photo: 'face', photos: ['work', 'face', 'work'] })
  expect(book.other).toEqual(['work'])
  expect(book.first('work')).toEqual(['work', 'face'])
  expect(book.without('work')).toEqual(['face'])
  expect(portfolio({ photos: ['work'] }).other).toEqual(['work'])
})
