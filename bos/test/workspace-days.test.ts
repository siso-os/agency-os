// @vitest-environment node
// The time somebody spent in the app is theirs: one minute at a time, for a year, seen by nobody else until they say so, and gone with them.
import { afterEach, describe, expect, it } from 'vitest'
import { addDays } from '@siso-blocks/bos'
import { KEPT, bestStretch, firstKept, weekOf, yearOf, type ActiveDay, type MyDays } from '../workspace/src/days/days.ts'
import { EVERY, STILL, keepBeat } from '../workspace/src/days/beat.ts'
import { dayInWords } from '../workspace/src/days/say.ts'
import { layDays, openDays } from '../workspace/src/server/days.ts'
import { DatabaseSync } from 'node:sqlite'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { YearSquares } from '../src/profile/days.tsx'
import type { Run } from '../workspace/src/server/sql.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { bare } from '../workspace/src/bare.ts'
import { snapshotOnce } from '../workspace/ops/restore/backup-sqlite.mjs'
import { restoreSqlite } from '../workspace/ops/restore/restore-sqlite.mjs'
import { came, edit, open, shutAll, team } from './workspace-ways-kit.ts'

afterEach(shutAll)
const day = (key: string, minutes = 240): ActiveDay => ({ day: key, minutes, first: Date.parse(`${key}T08:00:00Z`), last: Date.parse(`${key}T16:00:00Z`) })
/** Monday to Friday, so many weeks, up to the Friday before `monday`. */
const weeks = (monday: string, n: number, minutes = 240) => Array.from({ length: n * 7 }, (_, k) => addDays(monday, k - n * 7)).filter((_, k) => k % 7 < 5).map((key) => day(key, minutes))
const store = () => { const base = new DatabaseSync(':memory:'), run: Run = (sql, ...given) => base.prepare(sql).all(...given as never[]) as never; layDays(run); return { run, days: openDays({ beside: async (work) => work(run) }) } }

describe('one minute at a time', () => {
  it('counts a minute once, however many windows say it', async () => {
    const { days } = store(), at = Date.parse('2026-12-30T08:00:00Z')
    for (const ms of [0, 200, 30_000, 60_000, 60_500, 120_000]) await days.beat('ann', '2026-12-30', at + ms)
    expect((await days.mine('ann')).days).toEqual([{ day: '2026-12-30', minutes: 3, first: at, last: at + 120_000 }])
  })
  it('a minute across midnight is not counted twice, and a day holds no more than a day', async () => {
    const { run, days } = store(), at = Date.parse('2026-12-30T23:59:40Z')
    await days.beat('ann', '2026-12-30', at); await days.beat('ann', '2026-12-31', at + 25_000)
    expect((await days.mine('ann')).days.map((one) => one.day)).toEqual(['2026-12-30'])
    run('UPDATE active_day SET minutes = 1440'); await days.beat('ann', '2026-12-30', at + 60_000)
    expect((await days.mine('ann')).days[0]!.minutes).toBe(1440)
  })
  it('keeps a year and drops what is older', async () => {
    const { run, days } = store(), today = '2026-12-30', old = addDays(firstKept(today), -1)
    for (const key of [old, firstKept(today)]) await days.beat('bob', key, Date.parse(`${key}T08:00:00Z`))
    await days.beat('ann', today, Date.parse(`${today}T08:00:00Z`))
    expect([...run('SELECT day FROM active_day WHERE person = ?', 'bob')].map((one) => one.day)).toEqual([firstKept(today)]); expect(KEPT).toBe(371)
  })
  it('the page says it only in front of somebody who is at it, and says nothing but that', () => {
    let now = 1_000_000, said = 0, seen = 'visible'; const hear = new Map<string, () => void>(), clock = globalThis.setInterval; let tick = () => {}
    globalThis.setInterval = ((run: () => void) => { tick = run; return 0 }) as never
    try {
      const page = { get visibilityState() { return seen }, addEventListener: (name: string, run: () => void) => hear.set(name, run), removeEventListener() {} } as never
      keepBeat({ beat: (...given: unknown[]) => { expect(given).toEqual([]); said++ } }, page, () => now); expect(said).toBe(1)
      now += EVERY; hear.get('keydown')!(); tick(); expect(said).toBe(2)
      now += EVERY; tick(); expect(said).toBe(3)
      now += STILL; tick(); expect(said, 'nobody touched it').toBe(3)
      seen = 'hidden'; hear.get('pointermove')!(); tick(); expect(said, 'not in front of them').toBe(3)
    } finally { globalThis.setInterval = clock }
  })
})
describe('on the server', () => {
  const beat = { active: true }
  it('is nobody else’s, the owner’s neither, until the person says so, and then can be taken back', async () => {
    const os = await open(), ann = await came(os, 'ann'), bob = await came(os, 'bob'), cy = await came(os, 'cy')
    expect((await bob.say('POST', '/api/here', beat)).status).toBe(204)
    const mine = await bob.say<MyDays>('GET', '/api/me/days'); expect(mine.days).toHaveLength(1); expect(mine.shared).toBeNull()
    const none = await ann.say('GET', '/api/days/nobody'), shut = await ann.say('GET', '/api/days/bob')
    expect(none.status).toBe(404); expect(shut.status).toBe(404); expect(shut, 'it does not say that there is something').toEqual(none)
    expect((await bob.say<MyDays>('POST', '/api/me/days', { share: true })).shared).toBeGreaterThan(0)
    for (const one of [ann, cy]) expect((await one.say<{ days: ActiveDay[] }>('GET', '/api/days/bob')).days).toHaveLength(1)
    await bob.say('POST', '/api/me/days', { share: false }); expect((await ann.say('GET', '/api/days/bob')).status).toBe(404)
  })
  it('an owner who looks as them sees none of it, and cannot open it for them', async () => {
    const os = await open(), ann = await came(os, 'ann'), bob = await came(os, 'bob'); await bob.say('POST', '/api/here', beat)
    expect((await ann.say('POST', '/api/looks', { person: 'bob' })).status).toBe(200)
    expect((await ann.say('GET', '/api/me/days')).status).toBe(404); expect((await ann.say('POST', '/api/me/days', { share: true })).status).toBe(403); expect((await ann.say('GET', '/api/days/bob')).status).toBe(404)
    expect((await bob.say<MyDays>('GET', '/api/me/days')).shared).toBeNull()
  })
  it('there is no list of people by hours: every way to ask names one person', async () => {
    const os = await open(), ann = await came(os, 'ann'); for (const path of ['/api/days', '/api/days/', '/api/me/days/all']) expect((await ann.say('GET', path)).status, path).toBe(404)
  })
  it('goes when they go', async () => {
    const os = await open(), ann = await came(os, 'ann'), bob = await came(os, 'bob'); await bob.say('POST', '/api/here', beat); await bob.say('POST', '/api/me/days', { share: true })
    const was = team().person!.find((one) => one.id === 'bob')!; expect((await ann.put(edit('person', was, { ...was, left: Date.now() }))).status).toBe(200)
    const rows = await os.keep.beside((run) => [...run('SELECT * FROM active_day WHERE person = ?', 'bob'), ...run('SELECT * FROM active_share')])
    expect(rows).toEqual([])
  })
})
describe('what is said of it', () => {
  const monday = '2026-12-28', today = '2026-12-30'
  it('a week beside the usual one, once there are weeks enough to know one', () => {
    expect(weekOf(weeks(monday, 2), today).every((one) => one.usual === null)).toBe(true)
    const week = weekOf([...weeks(monday, 4), day(monday, 100)], today)
    expect(week.map((one) => one.minutes)).toEqual([100, 0, 0, null, null, null, null]); expect(week.map((one) => one.usual)).toEqual([240, 240, 240, 240, 240, 0, 0])
  })
  it('a week away changes nothing of the usual one and breaks no stretch', () => {
    const all = weeks(monday, 8), rested = all.filter((one) => one.day < '2026-11-30' || one.day > '2026-12-13')
    expect(weekOf(rested, today)[1]!.usual).toBe(240); expect(bestStretch(all)!.weeks).toBe(8); expect(bestStretch(rested)!.weeks).toBe(6); expect(bestStretch(rested)!.from).toBe(bestStretch(all)!.from)
  })
  it('a long day is no darker than a usual one', () => {
    const year = yearOf([...weeks(monday, 6), day(today, 900)], today); expect(year.at(-1)).toEqual({ day: today, minutes: 900, share: 1 }); expect(year.find((one) => one.day === '2026-12-25')!.share).toBe(1); expect(year[0]!.day <= firstKept(today)).toBe(true); expect(year.length % 7).toBe(3)
  })
  it('shows a phone whole weeks, and only the months that begin in them', () => {
    const year = Array.from({ length: 53 * 7 }, (_, n) => ({ day: String(n), share: 0, says: '' })), months = [['Jun', 25], ['Jul', 26], ['Dec', 52]].map(([name, week]) => ({ name: String(name), at: Number(week) * 7 + 3 }))
    const drawn = renderToStaticMarkup(h(YearSquares, { year, months, label: 'The last year', rest: '' })), [, phone] = /inline-size: calc\(\(100% \+ 3px\) \* var\(--weeks\) \/ min\((\d+),/.exec(readFileSync(new URL('../src/profile/days.css', import.meta.url), 'utf8'))!
    expect([...drawn.matchAll(/<span data-half=""[^>]*>(\w+)</g)].map((one) => one[1])).toEqual(['Jul', 'Dec']); expect(53 - Number(phone)).toBe(26)
  })
  it('cuts the older weeks off and never scrolls to them, so the keyboard cannot move the squares', () => {
    const phone = /@container bos-person \(max-width: 620px\) \{[\s\S]*?\.bos-days-wide \{([^}]*)\}/.exec(readFileSync(new URL('../src/profile/days.css', import.meta.url), 'utf8'))![1]!
    expect([...phone.matchAll(/overflow: ([^;]+);/g)].map((one) => one[1])).toEqual(['hidden', 'clip visible'])
  })
  it('says a day to come without a time, and what is usual on it once that is known', () => {
    const t = { day: '{day}: {time}', dayUsual: '{day}: {time}, usually {usual}', coming: '{day}, usually {usual}' }
    expect(dayInWords(t, 'Thursday', null, '5 h')).toBe('Thursday, usually 5 h'); expect(dayInWords(t, 'Thursday', null, null)).toBe('Thursday')
    expect(dayInWords(t, 'Monday', '4 h', '5 h')).toBe('Monday: 4 h, usually 5 h'); expect(dayInWords(t, 'Monday', '4 h', null)).toBe('Monday: 4 h')
  })
  it('says nothing of a stretch that is none yet', () => expect(bestStretch(weeks(monday, 2))).toBeNull())
})

it('a copy of the business holds the days, and brings them back', async () => {
  const root = mkdtempSync(join(tmpdir(), 'bos-days-')), dataDir = join(root, 'data'), archiveDir = join(root, 'archive'), at = Date.parse('2026-12-30T08:00:00Z')
  try {
    const keep = sqliteKeep(dataDir), [house] = bare({ name: 'Made up', currency: 'VND' }, { id: 'ann', name: 'Ann' }).house!
    await keep.write([{ n: 1, id: 'c1', of: 'house', item: 'house', by: 'ann', at, was: null, now: house, whole: house }] as never)
    const days = openDays(keep); await days.beat('ann', '2026-12-30', at); await days.beat('ann', '2026-12-30', at + 60_000); await days.share('ann', true, at); const had = await days.mine('ann'); await keep.close()
    snapshotOnce({ dataDir, archiveDir, fullCheck: true }); rmSync(dataDir, { recursive: true }); restoreSqlite({ archiveDir, dataDir })
    const again = sqliteKeep(dataDir); expect(had.days[0]!.minutes).toBe(2); expect(await openDays(again).mine('ann')).toEqual(had); await again.close()
  } finally { rmSync(root, { recursive: true, force: true }) }
})
