// From one hour to another, as the country of the business writes it.
import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it } from 'vitest'
import { configureRegion, getRegion } from '@siso-blocks/ui'
import { clockSpan } from '../workspace/src/base/words.ts'

const was = getRegion(), at = (hour: string, day = 15) => new Date(`2026-12-${day}T${hour}:00`).getTime()
const tidy = (said: string) => said.replace(/\s/g, ' ')
afterEach(() => configureRegion(was))

describe('from one hour to another', () => {
  it('says AM or PM once where the country writes them, and both where they differ', () => {
    configureRegion({ timeZone: 'America/New_York', locale: 'en' })
    expect(tidy(clockSpan(at('14:00'), at('14:30'), 'en'))).toBe('2:00 – 2:30 PM')
    expect(clockSpan(at('14:00'), at('14:30'), 'en')).toMatch(/2:30\u00a0PM$/)
    expect(tidy(clockSpan(at('11:30'), at('12:00'), 'en'))).toBe('11:30 AM – 12:00 PM')
  })
  it('does not leave out the first one when the end is most of a day on', () => {
    configureRegion({ timeZone: 'America/New_York', locale: 'en' })
    expect(tidy(clockSpan(at('10:00'), at('09:00', 16), 'en'))).toBe('10:00 AM – 9:00 AM')
  })
  it('stays on 24 hours everywhere else, and in Vietnamese', () => {
    configureRegion({ timeZone: 'Europe/London', locale: 'en' })
    expect(tidy(clockSpan(at('14:00'), at('14:30'), 'en'))).toBe('14:00 – 14:30')
    configureRegion({ timeZone: 'America/New_York', locale: 'en' })
    expect(tidy(clockSpan(at('14:00'), at('14:30'), 'vi'))).toBe('14:00 – 14:30')
  })
})

describe('a column of hours', () => {
  const sheet = (path: string) => readFileSync(new URL(`../workspace/src/${path}`, import.meta.url), 'utf8')
  const MARKED = ':root[data-am-pm]'
  it('is as wide as "11:48 AM" where the country writes that, and the page says so when the business is put on', () => {
    expect(sheet('wear.ts')).toContain("toggleAttribute('data-am-pm', /[AP]M$/.test(clock(0)))")
    // Measured: "10:00 PM" in the display weight takes 4.6 times the size of its letters.
    const wide = [...sheet('workspace.css').split(MARKED)[1]!.split('}')[0]!.matchAll(/--ws-hour-(sm|md): calc\(var\(--sys-text-\1\) \* ([\d.]+)\)/g)]
    expect(wide.map((one) => one[1])).toEqual(['sm', 'md'])
    for (const one of wide) expect(Number(one[2])).toBeGreaterThanOrEqual(4.6)
  })
  it.each([['calendar/calendar.css', '.ws-agenda section li {'], ['workspace.css', '.ws-day-list li {'], ['shell/horizon.css', '.ws-day-list li {'], ['till/till.css', '.ws-till-sales a { grid-template-columns: var(']])('%s gives its hours that width', (path, row) => {
    const at = sheet(path).indexOf(row); expect(at).toBeGreaterThan(-1)
    expect(sheet(path).slice(at).split('}')[0]).toMatch(/grid-template-columns: var\(--ws-hour-(sm|md), \d+px\)/)
  })
})
