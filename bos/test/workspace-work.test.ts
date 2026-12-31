import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Bill, Job, Shift } from '../workspace/src/base/model.ts'
import { answer, giveJob, stop, tell, titleOf } from '../workspace/src/agents/jobs.ts'
import { costIn } from '../workspace/src/agents/purse.ts'
import { billSum, cents, daysLate, isLate, minor, months, newBill, nextNumber, rate } from '../workspace/src/money/sums.ts'
import { bare } from '../workspace/src/bare.ts'
import { sample } from '../workspace/src/sample.ts'
import { daysOn, hm, inTheWay, minutesIn, mondayOf, running, weekOf } from '../workspace/src/time/hours.ts'

beforeEach(() => setLocale('en'))
const at = (day: string, time = '00:00') => new Date(`${day}T${time}:00`).getTime()
const shift = (start: number, end?: number, part: Partial<Shift> = {}): Shift => ({ id: `${start}`, who: 'ann', start, end, ...part })
const open = (held = bare()) => Box.open(memorySource(held), () => held)

describe('hours', () => {
  it('puts a night shift on both of its days and takes the rest off once', () => {
    const night = shift(at('2026-12-22', '22:00'), at('2026-12-23', '06:00'), { rest: 30 }), monday = mondayOf(at('2026-12-23'))
    expect(weekOf([night], monday, at('2026-12-24')).map(hm)).toEqual(['0:00', '1:30', '6:00', '0:00', '0:00', '0:00', '0:00'])
  })
  it('counts a running clock up to now, and nothing before it began', () => {
    const on = shift(at('2026-12-23', '09:00'))
    expect(minutesIn(on, at('2026-12-23'), at('2026-12-24'), at('2026-12-23', '11:20'))).toBe(140)
    expect(minutesIn(on, at('2026-12-22'), at('2026-12-23'), at('2026-12-23', '11:20'))).toBe(0)
    expect(running([on], 'ann')).toBe(on); expect(running([on], 'bob')).toBeUndefined()
  })
  it('never makes a day shorter than nothing', () => { expect(minutesIn(shift(at('2026-12-23', '09:00'), at('2026-12-23', '09:20'), { rest: 45 }), at('2026-12-23'), at('2026-12-24'), 0)).toBe(0) })
  it('starts a week on Monday, on a Sunday too, and keeps the hour over a change of the clocks', () => {
    expect(new Date(mondayOf(at('2026-12-27', '23:59'))).getDate()).toBe(21); expect(new Date(mondayOf(at('2026-12-21'))).getDate()).toBe(21)
    for (const day of ['2026-03-28', '2026-10-24']) expect(new Date(daysOn(at(day, '09:00'), 2)).getHours()).toBe(9)
  })
  it('finds the hours that are already taken, and lets one begin where another ends', () => {
    const had = shift(at('2026-12-23', '09:00'), at('2026-12-23', '12:00')), now = at('2026-12-23', '18:00')
    expect(inTheWay([had], shift(at('2026-12-23', '11:59'), at('2026-12-23', '13:00')), now)).toBe(had)
    expect(inTheWay([had], shift(at('2026-12-23', '12:00'), at('2026-12-23', '13:00')), now)).toBeUndefined()
    expect(inTheWay([had], shift(at('2026-12-23', '10:00'), at('2026-12-23', '11:00'), { who: 'bob' }), now)).toBeUndefined()
    expect(inTheWay([had], { ...had, end: at('2026-12-23', '12:30') }, now)).toBeUndefined()
  })
})

describe('money', () => {
  const bill = (part: Partial<Bill> = {}): Bill => ({ id: 'b', way: 'in', number: 'INV-0009', who: 'North', lines: [{ id: 'a', words: 'Work', count: 1, price: 720000 }, { id: 'b', words: 'Days', count: 2, price: 48000 }], tax: '20', currency: 'USD', sent: '2026-12-01', due: '2026-12-15', state: 'sent', by: 'me', at: 0, ...part })
  it('adds tax as a percentage, in whole cents', () => {
    expect(billSum(bill())).toEqual({ net: 816000, tax: 163200, all: 979200 })
    expect(billSum(bill({ tax: '7.75', lines: [{ id: 'a', words: '', count: 3, price: 3333 }] }))).toEqual({ net: 9999, tax: 775, all: 10774 })
    expect(billSum(bill({ tax: '0' })).tax).toBe(0); expect(billSum(bill({ tax: 'twenty' })).tax).toBe(0); expect(billSum(bill({ tax: '100' })).tax).toBe(816000)
    expect(billSum(bill({ lines: [{ id: 'a', words: '', count: .5, price: 180001 }] })).net).toBe(90001)
  })
  it('reads what people type, in currencies with cents and without', () => {
    expect(cents('1,250.50', 'USD')).toBe(125050); expect(cents('$ 12', 'USD')).toBe(1200); expect(cents('', 'USD')).toBe(0); expect(cents('soon', 'USD')).toBe(0); expect(cents('250000', 'VND')).toBe(250000)
    expect(rate('2,5')).toBe('2.5'); expect(rate('lots')).toBe('0'); expect(rate('')).toBe('0')
    expect(minor(125050, 'USD', true)).toBe('$1,250.50'); expect(minor(125000, 'USD', true)).toBe('$1,250')
  })
  it('is late the day after, only while it is open', () => {
    expect(isLate(bill(), '2026-12-15')).toBe(false); expect(isLate(bill(), '2026-12-16')).toBe(true); expect(daysLate(bill(), '2026-12-24')).toBe(9)
    for (const state of ['draft', 'paid', 'void'] as const) expect(isLate(bill({ state }), '2027-01-01')).toBe(false)
  })
  it('numbers the next one after the highest, in the same shape', () => {
    expect(nextNumber([])).toBe('INV-0001'); expect(nextNumber([bill({ number: 'INV-0099' }), bill({ number: 'INV-0100' }), bill({ number: 'INV-0012' }), bill({ number: 'X-900', way: 'out' })])).toBe('INV-0101'); expect(nextNumber([bill({ number: '2026/007' })])).toBe('2026/008')
    expect(newBill([bill({ tax: '19' })], 'in', 'EUR', 'me').tax).toBe('19')
  })
  it('puts money in the month it was paid, and leaves other currencies out of the sum', () => {
    const paid = [bill({ state: 'paid', paid: '2026-11-30' }), bill({ state: 'paid', paid: '2026-12-01', way: 'out' }), bill({ state: 'paid', paid: '2026-12-02', currency: 'EUR' }), bill()]
    expect(months(paid, 'USD', 2, at('2026-12-23'))).toEqual([{ month: '2026-11', in: 9792, out: 0 }, { month: '2026-12', in: 0, out: 9792 }])
  })
})

describe('agents', () => {
  beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'], now: at('2026-12-23', '10:00') }) })
  afterEach(() => { vi.useRealTimers() })
  const ask = (box: Box, job: Job) => box.patch('job', job.id, { state: 'asks', ask: { words: 'Send it?' } })
  it('gives a job, hears a yes once, and starts again when somebody writes', async () => {
    const box = await open(), job = giveJob(box, 'scout', '  Read the week.\nAll of it. '), now = () => box.one('job', job.id)!
    expect([now().title, now().state, now().lines.length]).toEqual(['Read the week.', 'waiting', 1])
    ask(box, job); answer(box, now(), true, 'Yes.'); answer(box, now(), false, 'No.')
    expect(now().state).toBe('waiting'); expect(now().ask).toBeUndefined(); expect(now().lines.at(-1)!.did).toEqual([{ words: 'Send it?', ok: true }]); expect(now().lines).toHaveLength(2)
    box.patch('job', job.id, { state: 'running', steps: [{ id: 'a', words: 'Read', state: 'now' }] }); tell(box, now(), 'Shorter'); expect(now().state).toBe('running')
    stop(box, now()); expect([now().state, now().steps[0]!.state]).toEqual(['stopped', 'todo']); tell(box, now(), 'Go on after all'); expect(now().state).toBe('waiting')
  })
  it('cuts a long title at a word and counts a month of spending', async () => {
    expect(titleOf('word '.repeat(40))).toMatch(/^(word )+word…$/); expect(titleOf('word '.repeat(40)).length).toBeLessThan(75)
    const box = await open(), job = giveJob(box, 'scout', 'One'); box.patch('job', job.id, { cost: 250 })
    box.patch('job', job.id, { at: at('2026-12-10', '12:00') }); expect(costIn(box, box.one('job', job.id)!, '2026-12')).toBe(250); expect(costIn(box, box.one('job', job.id)!, '2027-01')).toBe(0)
  })
})

it.each(['2026-12-23T03:00', '2026-12-21T09:05', '2026-12-26T14:00', '2026-12-31T23:58', '2027-01-04T12:45'])('makes sense whenever the made-up company is opened: %s', (when) => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(when) }); const now = Date.now()
  try {
    const { shift: shifts = [], week = [], bill = [], leave = [] } = sample()
    for (const one of shifts) { expect(one.start).toBeLessThanOrEqual(now); if (one.end !== undefined) { expect(one.end).toBeGreaterThan(one.start); expect(one.end).toBeLessThanOrEqual(now) } expect(inTheWay(shifts, one, now)).toBeUndefined() }
    expect(week.every((one) => one.minutes > 600)).toBe(true); expect(new Set(bill.filter((one) => one.way === 'in').map((one) => one.number)).size).toBe(bill.filter((one) => one.way === 'in').length); expect(leave.every((one) => one.from <= one.until)).toBe(true)
  } finally { vi.useRealTimers() }
})
