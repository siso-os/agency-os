// @vitest-environment jsdom
// When something comes round again, how long is left, and every form a person can fill has a key that sends it.
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { nextRepeats, weekdayOf } from '../src/loved/repeat-engine.ts'
import { timeLeft } from '../src/loved/countdown.tsx'

describe('nextRepeats', () => {
  it('takes the days of the week in order, from the first day on', () => {
    expect(nextRepeats({ every: 'week', days: [5, 1, 3] }, '2026-12-23')).toEqual(['2026-12-23', '2026-12-25', '2026-12-28', '2026-12-30'])
  })
  it('counts every second week from the week it began, not from today', () => {
    expect(nextRepeats({ every: 'week', days: [1], step: 2 }, '2026-12-07', '2026-12-23', 3)).toEqual(['2027-01-04', '2027-01-18', '2027-02-01'])
  })
  it('gives a short month its last day, and the next month its own again', () => {
    expect(nextRepeats({ every: 'month', date: 31 }, '2027-01-31', '2027-01-31', 4)).toEqual(['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30'])
    expect(nextRepeats({ every: 'month', date: 29 }, '2028-01-29', '2028-02-01', 1)).toEqual(['2028-02-29'])
  })
  it('never starts before the first day, nor passes the last', () => {
    expect(nextRepeats({ every: 'month', date: 5 }, '2026-12-23', '2026-01-01', 2)).toEqual(['2027-01-05', '2027-02-05'])
    expect(nextRepeats({ every: 'day', step: 3, until: '2026-12-30' }, '2026-12-23', '2026-12-24', 9)).toEqual(['2026-12-26', '2026-12-29'])
    expect(nextRepeats({ every: 'week', until: '2026-12-01' }, '2026-12-23')).toEqual([])
  })
  it('falls once when it never repeats, and gives nothing for a day that is not one', () => {
    expect(nextRepeats({ every: 'never' }, '2026-12-23')).toEqual(['2026-12-23'])
    expect(nextRepeats({ every: 'never' }, '2026-12-23', '2026-12-24')).toEqual([])
    expect(nextRepeats({ every: 'day' }, 'soon')).toEqual([])
  })
  it('jumps straight to a day far away', () => {
    expect(nextRepeats({ every: 'day' }, '1990-01-01', '2026-12-23', 1)).toEqual(['2026-12-23'])
    expect(weekdayOf('2026-12-27')).toBe(7)
  })
})

describe('timeLeft', () => {
  const now = new Date('2026-12-23T08:00:00Z')
  it('shares what is left between the units', () => {
    expect(timeLeft('2026-12-25T10:03:04Z', now).map((p) => p.value)).toEqual([2, 2, 3, 4])
    expect(timeLeft('2026-12-25T10:00:00Z', now, ['hours', 'minutes']).map((p) => p.value)).toEqual([50, 0])
  })
  it('is nought once it is over, and for a moment that is not one', () => {
    expect(timeLeft('2020-01-01T00:00:00Z', now).map((p) => p.value)).toEqual([0, 0, 0, 0])
    expect(timeLeft('later', now).map((p) => p.value)).toEqual([0, 0, 0, 0])
  })
})

// The base button is type="button" unless told otherwise: a form without a submit key looks right and sends nothing.
describe('every form can be sent', () => {
  const root = join(process.cwd(), 'bos/src')
  const read = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? read(join(dir, e.name)) : e.name.endsWith('.tsx') ? [join(dir, e.name)] : []))
  for (const file of read(root)) {
    const forms = readFileSync(file, 'utf8').split('<form').slice(1).map((rest) => rest.split('</form>')[0]!)
    if (forms.length) it(file.slice(root.length + 1), () => { for (const form of forms) expect(form).toContain('type="submit"') })
  }
})
