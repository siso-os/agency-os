// ADR-0032. Count time spent waiting to enter the event loop as well as time inside the SQLite save.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setImmediate as nextTurn } from 'node:timers/promises'
import { expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { lets } from '../workspace/src/base/bites.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { KINDS, type Held, type Order } from '../workspace/src/base/model.ts'
import { calendarResponse, combinedFile, combinedFileBites } from '../workspace/src/booking/feeds.ts'
import { calendarOf, icalBites } from '../workspace/src/booking/ical.ts'
import { defaultRules } from '../workspace/src/calendar/sources.ts'
import { fileFor } from '../workspace/src/print/make.ts'
import { paperOf, paperOfBites } from '../workspace/src/print/papers.ts'
import { openSeatBites } from '../workspace/src/server/at-work.ts'
import { isBigKind } from '../workspace/src/server/big-tables.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'
import { asSeen, sees } from '../workspace/src/server/sight.ts'
import { bitesFor, patiently, theirDoor } from '../workspace/src/server/their-box.ts'
import { veilHeld } from '../workspace/src/server/veil.ts'

const now = Date.UTC(2026, 10, 10), rules = { ...defaultRules, phone: true }
const wish = { of: 'table', id: 'tasks', now } as const
const order = (id: string): Order => ({ id, number: id, by: 'me', at: now, who: 'Buyer', currency: 'USD', state: 'draft', lines: [], steps: [] })
function shop(): Held {
  const held = bare({ zone: 'UTC' })
  held.agenda = [rules]
  held.person!.push({ ...held.person![0]!, id: 'bot', access: 'member', agent: true, boss: 'me' })
  held.order = Array.from({ length: 10_000 }, (_, n) => ({
    ...order('sale-' + n.toString().padStart(5, '0')), state: 'confirmed', day: n % 10 ? '2022-01-01' : '2026-11-11',
  }))
  held.row = Array.from({ length: 1200 }, (_, n) => ({
    id: 'r' + n.toString().padStart(5, '0'), table: 'tasks', by: 'me', order: 1200 - n, at: now, made: now,
    values: { name: 'Dispatch, số ' + n, due: '2026-11-12' },
  }))
  held.message = Array.from({ length: 10_000 }, (_, n) => ({
    id: 'm' + n, room: 'everyone', by: 'me', at: now + n, words: 'Dispatch ' + n, marks: {},
  }))
  return held
}

// The original server projection, including empty kinds, role filtering, redaction and page history.
function projected(box: Box, who: string, past: boolean): Held {
  return veilHeld(Object.fromEntries(KINDS.filter(of => !isBigKind(of) && (past || of !== 'past')).map(of =>
    [of, box.all(of).filter(one => sees(box, who, of, one)).map(one => asSeen(box, who, of, one))])))
}

async function during<T>(os: Served, name: string, build: () => Promise<T>) {
  const samples: number[] = [], saved: Order[] = []
  let active = true, interleaved = 0
  async function writer(worker: number) {
    for (let n = 0; n < 5; n++) {
      const one = order(`save-${name}-${worker}-${n}`), start = performance.now()
      await nextTurn()
      const refused = await os.write('me', [{ id: 'edit-' + one.id, item: one.id, of: 'order', was: null, now: one, at: now, by: 'me' }])
      samples.push(performance.now() - start)
      expect(refused).toBeNull()
      if (active) interleaved++
      saved.push(one)
    }
  }
  const writers = Array.from({ length: 4 }, (_, n) => writer(n))
  const [answer] = await Promise.all([build().finally(() => { active = false }), Promise.all(writers)])
  samples.sort((a, b) => a - b)
  const percentile = (p: number) => samples[Math.ceil(p * samples.length) - 1]!
  const stats = { p50: percentile(.5), p95: percentile(.95), max: percentile(1), interleaved }
  console.info(name, stats)
  expect(samples).toHaveLength(20)
  expect.soft(stats.interleaved).toBeGreaterThan(0)
  expect.soft(stats.p50).toBeGreaterThan(0)
  expect.soft(stats.p50).toBeLessThanOrEqual(stats.p95)
  expect.soft(stats.p95).toBeLessThan(300)
  expect.soft(stats.max).toBe(Math.max(...samples))
  expect.soft(stats.max).toBeGreaterThanOrEqual(stats.p95)
  return { answer, saved }
}

it('keeps concurrent SQLite order saves below 300 ms during print, ICS and first seat projection', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'save-bites-')), keep = sqliteKeep(dir), big = keep.big!, held = shop()
  const os = await serve({ keep, first: () => held, who: () => 'me' })
  try {
    await big.ready()
    await os.overviewReady
    const small = projected(os.box, 'me', false), scoped = new Box(memorySource(), small)
    scoped.attachBacking(theirDoor({ box: os.box, big, who: 'me', shut: true, settled: () => true }))
    lets(scoped, bitesFor(os.box, 'me', () => true))
    const whole = big.allOf.bind(big), scans: string[] = []
    big.allOf = (kind => { scans.push(kind); return whole(kind) }) as typeof big.allOf
    const printed = await during(os, 'print', () => patiently(() => paperOf(scoped, wish)))
    const feed = await during(os, 'ics', () => patiently(() => calendarResponse(os.box, () => scoped, { who: 'me' }, now)))
    const seat = await during(os, 'seat', () => openSeatBites(os.box, big, 'bot', true, () => true))
    big.allOf = whole
    expect(scans).toEqual([])
    for (const one of [...printed.saved, ...feed.saved, ...seat.saved]) expect(big.one('order', one.id)).toMatchObject(one)
    expect(big.count('order')).toBe(10_060)

    const reference = new Box(memorySource(), { ...small, order: held.order, row: held.row })
    const sheet = paperOf(reference, wish)
    expect(sheet?.kind).toBe('table')
    expect(printed.answer).toStrictEqual(sheet)
    expect(await paperOfBites(reference, wish)).toStrictEqual(sheet)
    const calendar = combinedFile(reference, rules, now)
    expect(calendar.split('BEGIN:VEVENT')).toHaveLength(2201)
    expect(await feed.answer.text()).toBe(calendar)
    expect(await combinedFileBites(reference, rules, now)).toBe(calendar)
    expect(seat.answer?.held).toStrictEqual(projected(os.box, 'bot', true))
  } finally {
    await os.close()
    rmSync(dir, { recursive: true, force: true })
  }
})

it('keeps PDF and folded UTF-8 calendar bytes identical at the same clock reading', async () => {
  const box = new Box(memorySource(), bare({ zone: 'UTC' })), doc = { of: 'doc', id: 'welcome', now } as const
  const load = async () => undefined
  const before = await fileFor(paperOf(box, doc)!, 'Shop', now, load)
  expect(await fileFor((await paperOfBites(box, doc))!, 'Shop', now, load)).toEqual(before)
  const events = [{ id: 'test', title: 'Tiếng Việt 🌻,;'.repeat(12), start: now, end: now + 60000 }]
  expect(await icalBites(events, now)).toBe(calendarOf(events, now))
})
