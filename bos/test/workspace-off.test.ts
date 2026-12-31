// origin: siso build. Days off done right: statutory country public holidays, monthly accrual, carryover cap & expiry, private sick notes, and rota + pay awareness.
import { describe, expect, it } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import type { House, Kept, Leave, Person, Start } from '../workspace/src/base/model.ts'
import { allowed, carriedOf, lasts, paidOffDays, standing } from '../workspace/src/time/allow.ts'
import { holidayOn, holidaySet, holidaysIn } from '../workspace/src/time/holidays.ts'
import { answerLeave } from '../workspace/src/time/hours.ts'
import { timeAsks } from '../workspace/src/time/asks.ts'
import { asSeen, judge, sees } from '../workspace/src/server/sight.ts'
import { moment, rulesOf } from '../workspace/src/rota/plan.ts'
import { countMonth } from '../workspace/src/pay/run.ts'

const HOUSE: House = { id: 'house', name: 'Oak Studio', look: 'slate', mode: 'light', currency: 'USD', zone: 'UTC', lang: 'en', ground: 'plain', places: ['time', 'rota', 'pay'], me: 'ann' }
const ANN: Person = { id: 'ann', name: 'Ann', role: 'Owner', team: 'Ops', email: 'ann@oak.test', access: 'owner' }
const BOB: Person = { id: 'bob', name: 'Bob', role: 'Lead', team: 'Ops', email: 'bob@oak.test', access: 'member', boss: 'ann', since: '2024-01-01', hours: 40 }
const CY: Person = { id: 'cy', name: 'Cy', role: 'Maker', team: 'Ops', email: 'cy@oak.test', access: 'member', boss: 'bob', since: '2024-01-01', hours: 40 }
const DAN: Person = { id: 'dan', name: 'Dan', role: 'Maker', team: 'Ops', email: 'dan@oak.test', access: 'member', boss: 'ann', since: '2024-01-01', hours: 40 }
const openBox = async (start: Start) => Box.open({ read: async () => start, write: async () => {} }, () => start)

describe('days off done right (people-17)', () => {
  it.each([true, false])('keeps the time of the answer separately and undoes it with its author (yes=%s)', async (yes) => {
    const was: Leave = { id: 'days', who: 'cy', from: '2026-12-04', until: '2026-12-05', kind: 'other', state: 'asked', at: 1 }
    const box = await openBox({ house: [HOUSE], person: [ANN, BOB, CY], leave: [was] })
    box.me = BOB.id
    const before = Date.now()
    answerLeave(box, was, yes, 'Answered')
    const now = box.one('leave', was.id)!
    expect(now.answeredAt).toBeGreaterThanOrEqual(before)
    expect(now).toMatchObject({ at: 1, by: BOB.id, state: yes ? 'yes' : 'no' })
    expect(judge(box, BOB.id, { of: 'leave', was, now })).toBe(true)
    expect(judge(box, CY.id, { of: 'leave', was, now: { ...was, answeredAt: before } })).not.toBe(true)
    expect(judge(box, BOB.id, { of: 'leave', was: now, now: was })).toBe(true)
    expect(box.undo()).toBe('done')
    expect(box.one('leave', was.id)).toEqual(was)
  })

  it('computes statutory country public holidays locally and excludes them from leave length', () => {
    const vn2026 = holidaysIn('VN', 2026)
    expect(vn2026.some((h) => h.day === '2026-04-30' && h.en.includes('Reunification'))).toBe(true)
    expect(vn2026.some((h) => h.day === '2026-05-01')).toBe(true)
    expect(vn2026.some((h) => h.day === '2026-02-17')).toBe(true) // Tet 2026
    expect(holidayOn('GB', '2026-04-03')?.en).toBe('Good Friday')
    expect(holidayOn('US', '2026-07-03')?.en).toBe('Independence Day') // Saturday holiday observed on Friday

    // Mon 2026-04-27 to Fri 2026-05-01 is 5 workdays, minus Apr 30 & May 1 in VN = 3 leave days!
    const leave: Pick<Leave, 'from' | 'until' | 'half'> = { from: '2026-04-27', until: '2026-05-01' }
    expect(lasts(leave)).toBe(5)
    expect(lasts(leave, undefined, undefined, holidaySet('VN', [2026]))).toBe(3)
  })

  it('excludes public holidays from leave approval card days in timeAsks', async () => {
    const house: House = { ...HOUSE, off: { days: 20, country: 'VN' } }
    const leave: Leave = { id: 'l-vn', who: 'cy', from: '2026-04-27', until: '2026-05-01', kind: 'holiday', state: 'asked', at: 1 }
    const box = await openBox({ house: [house], person: [ANN, BOB, CY], leave: [leave] })
    box.me = 'bob'
    const ask = timeAsks(box, 'en').find((one) => one.id === 'l-vn')
    expect(ask?.facts?.[0]).toEqual(['Days', '3'])
  })

  it('earns days month by month over the year when earn is month', () => {
    const rule = { days: 12, earn: 'month' as const }
    expect(allowed(rule, BOB, '2026-01-15').days).toBe(1)
    expect(allowed(rule, BOB, '2026-06-15').days).toBe(6)
    expect(allowed(rule, BOB, '2026-12-15').days).toBe(12)
    expect(allowed(rule, BOB, '2026-06-15').yearDays).toBe(12)
  })

  it('carries unused days over with a cap and expires unused carried days after the end date', async () => {
    const house: House = { ...HOUSE, off: { days: 20, carry: { most: 5, until: '03-31' } } }
    // Cy took 10 days in 2025 -> 10 unused -> capped at 5 carried into 2026.
    const taken2025: Leave = { id: 'l25', who: 'cy', from: '2025-07-07', until: '2025-07-18', kind: 'holiday', state: 'yes', at: 1 } // 10 workdays
    // Cy takes 2 days in Feb 2026 (before 03-31 expiry).
    const takenFeb: Leave = { id: 'l26a', who: 'cy', from: '2026-02-02', until: '2026-02-03', kind: 'holiday', state: 'yes', at: 2 } // 2 workdays
    const box = await openBox({ house: [house], person: [ANN, BOB, CY], leave: [taken2025, takenFeb] })

    // On 2026-03-15 (before 03-31): full 5 carried days count -> 20 + 5 - 2 = 23 left
    expect(carriedOf(box, 'cy', '2026-03-15')).toMatchObject({ carried: 5, carriedExpired: 0, carryUntil: '2026-03-31' })
    expect(standing(box, 'cy', '2026-03-15').left).toBe(23)

    // On 2026-04-05 (after 03-31): 3 unused carried days expired; only the 2 used before 03-31 stay credited -> 20 + 2 - 2 = 20 left
    expect(carriedOf(box, 'cy', '2026-04-05')).toMatchObject({ carried: 2, carriedExpired: 3, carryUntil: '2026-03-31' })
    expect(standing(box, 'cy', '2026-04-05').left).toBe(20)
  })

  it('keeps sick note files visible only to the person, their manager and owners — never colleagues', async () => {
    const sick: Leave = { id: 'sick1', who: 'cy', from: '2026-06-01', until: '2026-06-02', kind: 'sick', note: 'Flu', noteFile: 'f-sick', state: 'yes', at: 1 }
    const file: Kept = { id: 'f-sick', name: 'doctor-note.pdf', type: 'application/pdf', size: 1200, folder: null, of: 'leave/sick1', by: 'cy', at: 1 }
    const box = await openBox({ house: [HOUSE], person: [ANN, BOB, CY, DAN], leave: [sick], file: [file] })

    // File sight wall
    expect(sees(box, 'cy', 'file', file)).toBe(true) // the employee
    expect(sees(box, 'bob', 'file', file)).toBe(true) // their manager
    expect(sees(box, 'ann', 'file', file)).toBe(true) // owner
    expect(sees(box, 'dan', 'file', file)).toBe(false) // colleague on another branch!

    // Leave redaction wall strips noteFile for colleagues too
    expect(asSeen(box, 'bob', 'leave', sick).noteFile).toBe('f-sick')
    expect(asSeen(box, 'dan', 'leave', sick).noteFile).toBeUndefined()
  })

  it('keeps the parent of a private file fixed but allows a rename', async () => {
    const box = await openBox({ house: [HOUSE], person: [CY, DAN] })
    const file: Kept = { id: 'note', name: 'note.pdf', type: 'application/pdf', size: 12, folder: null, by: CY.id, at: 1 }
    for (const of of ['leave/day', 'bill/invoice']) {
      const was = { ...file, of }
      expect(judge(box, CY.id, { of: 'file', was, now: { ...was, name: 'paper.pdf' } })).toBe(true)
      expect(judge(box, CY.id, { of: 'file', was, now: file })).toBe('fixed')
      expect(judge(box, CY.id, { of: 'file', was, now: { ...file, of: 'row/item' } })).toBe('fixed')
    }
  })
  it('refuses unknown file parents and hides old malformed attachments', async () => {
    const box = await openBox({ house: [HOUSE], person: [CY, DAN] })
    const file: Kept = { id: 'note', name: 'note.pdf', type: 'application/pdf', size: 12, folder: null, by: CY.id, at: 1, of: 'unknown/item' }
    expect(judge(box, CY.id, { of: 'file', was: null, now: file })).toBe('fixed')
    expect(sees(box, DAN.id, 'file', file)).toBe(false)
  })
  it('informs both the rota and the pay about public holidays and paid leave', async () => {
    const house: House = { ...HOUSE, off: { days: 20, country: 'VN' } }
    const sick: Leave = { id: 's1', who: 'cy', from: '2026-04-28', until: '2026-04-28', kind: 'sick', state: 'yes', at: 1 } // Tue Apr 28
    const box = await openBox({
      house: [house],
      person: [ANN, CY],
      leave: [sick],
      terms: [{ id: 't1', who: 'cy', from: '2026-01-01', is: 'hour', cents: 2000, by: 'ann', at: 1 }],
      // Cy worked Mon 2026-04-27 (8 hours)
      shift: [{ id: 'sh1', who: 'cy', start: Date.parse('2026-04-27T09:00:00Z'), end: Date.parse('2026-04-27T17:00:00Z') }],
    })

    // Rota warns when scheduling on a public holiday (2026-04-30 Reunification Day)
    const rota = rulesOf(box, [], '2026-04-27')
    expect(rota.holiday('2026-04-30')?.en).toBe('Reunification Day')
    const wrongs = rota.wrong({ who: 'cy', start: moment('2026-04-30', 9 * 60, 'UTC'), end: moment('2026-04-30', 17 * 60, 'UTC') })
    expect(wrongs.some((w) => w.what === 'holiday' && w.name === 'Reunification Day')).toBe(true)

    // Pay counts agreed sick day (Apr 28) + public holiday (Apr 30; Apr 26 is Sunday so not a workday) for Cy in April 2026
    const paid = paidOffDays(box, 'cy', '2026-04-01', '2026-04-30', new Set(['2026-04-27']))
    expect(paid).toEqual({ holiday: 0, sick: 1, publicDays: 1, paidDays: 2 })
    const month = countMonth(box, '2026-04', [], Date.parse('2026-05-02T00:00:00Z'))
    const cyLine = month.lines.find((l) => l.who === 'cy')!
    // 8h worked ($160 = 16000c) + 2 paid days off * 8h ($320 = 32000c) = 48000c
    expect(cyLine.parts.some((p) => p.is === 'off' && p.cents === 32000)).toBe(true)
    expect(cyLine.sum).toBe(48000)
  })
})
