// @vitest-environment node
// The system can be trusted when it says that all is well: what fails once is looked at again, a clock that goes back hides nothing, an address
// outside says whether the watcher is awake, what was seen is quiet for everybody, and an agent that goes quiet loses its job.
import { mkdirSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { answer, giveJob } from '../workspace/src/agents/jobs.ts'
import { freeQuiet, heldUntil, HOLDS, isHeld, lostNow, mayGoOn, MOST_LOST } from '../workspace/src/agents/hold.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Job } from '../workspace/src/base/model.ts'
import { act } from '../workspace/src/hands/deeds.ts'
import { readTrouble } from '../workspace/src/outside/trouble.ts'
import { sample } from '../workspace/src/sample.ts'
import { copiesIn, type CopyShelf } from '../workspace/src/server/copies.ts'
import { openJobs, type Job as Runs, type Told } from '../workspace/src/server/jobs.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { openWatch, type Telling } from '../workspace/src/server/watch.ts'
import { causes, isStopping } from '../workspace/src/snags/cause.ts'
import { clean, GONE } from '../workspace/src/watch/clean.ts'
import { doubtOf, judge, type Copy } from '../workspace/src/watch/copies.ts'
import { againAt, DAY, HOUR, lateFrom, MINUTE, notAhead, SECOND_LOOK, standsStill } from '../workspace/src/watch/late.ts'
import { came, edit, folder, open, shutAll } from './workspace-ways-kit.ts'

afterEach(async () => { vi.useRealTimers(); await shutAll() })
/** Ten in the morning. */
const T0 = Date.UTC(2026, 11, 1, 10), SECOND = 1_000
async function bench({ shelf, data = folder() }: { shelf?: CopyShelf; data?: string } = {}) {
  const os = await open(); os.box.patch('house', 'house', { zone: 'UTC' }); const keep = sqliteKeep(data), told: Telling[] = []
  const watch = await openWatch({ keep, box: os.box, vault: { get: async () => null }, shelf, address: 'https://shop.example', tell: async (one) => { told.push(one) }, began: T0 - DAY })
  return { box: os.box, keep, watch, said: () => told.splice(0).map((one) => `${one.how} ${one.names.map(([en]) => en).join('+')}`) }
}

describe('a second look', () => {
  async function jobs(run: () => number, every = 5 * MINUTE) {
    const keep = sqliteKeep(folder()), told: Told[] = [], asks: boolean[] = [], all = await openJobs({ keep, jobs: [{ id: 'a', every, most: 1_000, run: (_signal, asked) => { asks.push(asked); return run() } } satisfies Runs], tell: (one) => { told.push(one) } })
    return { keep, told, asks, all, state: (now: number) => all.list(now)[0]!.state }
  }
  it('comes half a minute later, and one blip is told to nobody', async () => {
    let n = 0; const one = await jobs(() => { if (++n === 1) throw new Error('shut'); return 1 }); vi.spyOn(console, 'error').mockImplementation(() => {})
    await one.all.look(T0); expect(one.state(T0)).toBe('again'); await one.all.look(T0 + 29 * SECOND); expect(n).toBe(1); await one.all.look(T0 + SECOND_LOOK); expect(n).toBe(2); expect(one.state(T0 + SECOND_LOOK)).toBe('well'); expect(one.told).toEqual([])
    // It is asked for as if somebody had: a check that comes round once a week looks now, and not in a week.
    expect(one.asks).toEqual([false, true]); await one.all.look(T0 + SECOND_LOOK + MINUTE); expect(n).toBe(2); await one.keep.close()
  })
  it('that finds the same counts, once', async () => {
    const one = await jobs(() => { throw new Error('shut') }); vi.spyOn(console, 'error').mockImplementation(() => {}); for (let s = 0; s <= 30 * 60; s += 10) await one.all.look(T0 + s * SECOND)
    expect(one.told.map((each) => each.how)).toEqual(['failed']); expect(one.state(T0 + HOUR)).toBe('failed'); await one.keep.close()
  })
  it('is not put off by a clock that goes back', async () => {
    let bad = true, n = 0; const one = await jobs(() => { n += 1; if (bad) throw new Error('shut'); return 1 }); vi.spyOn(console, 'error').mockImplementation(() => {}); await one.all.look(T0); bad = false; await one.all.look(T0 - 3 * HOUR); expect(n).toBe(2); expect(one.state(T0 - 3 * HOUR)).toBe('well'); await one.keep.close()
  })
  it('of a copy: small once is a blip, small twice is not, and its age is none', () => {
    expect(doubtOf('small', {}, T0)).toBe(T0); expect(doubtOf('small', { wrong: 'small', doubt: T0 }, T0 + 10 * SECOND)).toBe(T0); expect(doubtOf('small', { wrong: 'small', doubt: T0 }, T0 + SECOND_LOOK)).toBeUndefined(); expect(doubtOf('small', { wrong: 'small' }, T0 + HOUR)).toBeUndefined()
    expect(doubtOf('old', {}, T0)).toBeUndefined(); expect(doubtOf(undefined, { wrong: 'small', doubt: T0 }, T0)).toBeUndefined(); expect(doubtOf('small', { wrong: 'small', doubt: T0 }, T0 - HOUR)).toBe(T0 - HOUR); expect(doubtOf('small', { wrong: 'small', doubt: T0 }, T0 + HOUR, true)).toBe(T0 + HOUR)
  })
})

describe('the clock', () => {
  it('that goes back hides nothing that is late, and nothing that stands still', async () => {
    expect(standsStill(T0 + HOUR, T0)).toBe(true); expect(notAhead(T0 + DAY, T0)).toBe(T0); expect(lateFrom({ last: T0, every: HOUR })).toBeGreaterThan(T0 + HOUR)
    const one = await bench(); await one.watch.add('Till', HOUR, 'ann', T0); const key = (await one.watch.shown(T0)).things[0]!.address.split('/').at(-1)!, back = T0 - 3 * DAY
    await one.watch.heard(key, T0); await one.watch.round(back); expect((await one.watch.shown(back)).looked).toBe(back); await one.watch.round(back + 69 * MINUTE); expect(one.said()).toEqual([]); await one.watch.round(back + 71 * MINUTE); expect(one.said()).toEqual(['wrong Till']); await one.keep.close()
  })
})

describe('whether the watcher is awake', () => {
  it('is said to anybody who asks, and nothing else is', async () => {
    const os = await open(), ask = async (method = 'GET') => os.fetch(new Request('http://team.test/api/alive', { method }), '10.9.9.9'), got = await ask()
    expect(got.status).toBe(200); expect(await got.text()).toBe('{"ok":true}'); expect(got.headers.get('cache-control')).toBe('no-store'); expect(got.headers.get('set-cookie')).toBeNull(); expect((await ask('POST')).status).toBe(405); expect((await ask('HEAD')).status).toBe(200)
  })
  it('is a no when nobody looked for some minutes, or when what is kept cannot be read', async () => {
    const one = await bench(); await one.watch.round(T0); expect(await one.watch.alive(T0 + 2 * MINUTE)).toBe(true); expect(await one.watch.alive(T0 + 4 * MINUTE)).toBe(false); expect(await one.watch.alive(T0 - 4 * MINUTE)).toBe(false); await one.watch.round(T0 + 4 * MINUTE); expect(await one.watch.alive(T0 + 4 * MINUTE)).toBe(true); await one.keep.close(); expect(await one.watch.alive(T0 + 4 * MINUTE)).toBe(false)
  })
})

describe('a copy', () => {
  const copy = (days: number, part: Partial<Copy> = {}): Copy => ({ name: `os-${days}.db`, at: T0 - days * DAY, size: 1_000_000, people: 6, rows: 40, ...part }), before = [copy(1), copy(2), copy(3)]
  it('with people and nothing they wrote is none, when there was something by then', () => {
    expect(judge([copy(0, { rows: 0 }), ...before], T0, () => 40).wrong).toBe('bare'); expect(judge([copy(0, { rows: 0 })], T0, () => 0).wrong).toBeUndefined(); expect(judge([copy(0), ...before], T0, () => 40)).toMatchObject({ rows: 40 })
  })
  it('that is wrong is told after the second look, and that is thirty seconds later', async () => {
    let all = [copy(0, { size: 400_000 }), ...before]; const one = await bench({ shelf: { place: '/copies', look: async () => all } })
    await one.watch.copies(T0); expect(one.said()).toEqual([]); expect((await one.watch.shown(T0)).copies).toMatchObject({ wrong: 'small', doubt: T0 }); await one.watch.round(T0 + 20 * SECOND); expect(one.said()).toEqual([]); await one.watch.round(T0 + 40 * SECOND); expect(one.said()).toEqual(['wrong The backup'])
    all = [copy(0), ...before]; await one.watch.copies(T0 + HOUR); await one.watch.round(T0 + HOUR + 6 * MINUTE); expect(one.said()).toEqual(['back The backup']); await one.keep.close()
  })
  it('that is gone with all the others is missed; a place that never had one is not', async () => {
    let all = [copy(0), ...before]; const one = await bench({ shelf: { place: '/copies', look: async () => all } }); await one.watch.copies(T0); all = []; await one.watch.copies(T0 + HOUR); await one.watch.round(T0 + HOUR + MINUTE); expect(one.said()).toEqual(['wrong The backup']); expect((await one.watch.shown(T0)).copies).toMatchObject({ wrong: 'gone', at: T0 }); await one.keep.close()
    const none = await bench({ shelf: { place: '/copies', look: async () => [] } }); await none.watch.copies(T0); await none.watch.round(T0 + MINUTE); expect(none.said()).toEqual([]); await none.keep.close()
  })
  it('is read by the server: how many rows are in it, and one that does not open is tried twice', async () => {
    const place = folder(), os = await open(), old = new Date(Date.now() - HOUR); mkdirSync(place, { recursive: true }); await os.keep.backup(join(place, 'a.db')); utimesSync(join(place, 'a.db'), old, old); const shelf = copiesIn(place); expect((await shelf.look(true))[0]!.rows).toBe(os.box.all('row').length)
    writeFileSync(join(place, 'a.db'), 'x'); utimesSync(join(place, 'a.db'), old, old); expect((await shelf.look(true))[0]!.broken).toBe(true); expect((await shelf.look(false))[0]!.broken).toBeUndefined(); await shelf.look(true); expect((await shelf.look(false))[0]!.broken).toBe(true); rmSync(place, { recursive: true, force: true })
  })
})

describe('what was seen', () => {
  it('rings every hour until then, is quiet for a day after, and never forgotten', () => {
    expect(againAt(T0, 1, { loud: true })).toBe(T0 + HOUR); expect(againAt(T0, 9, { loud: true })).toBe(T0 + HOUR); expect(againAt(T0, 9)).toBe(T0 + DAY); expect(againAt(T0, 2, { loud: true, seen: T0 + 5 * MINUTE })).toBe(T0 + DAY + 5 * MINUTE)
  })
  it('by one is seen for everybody, and what is over is told all the same', async () => {
    const one = await bench(), job = (how: 'failed' | 'well', at: number) => one.watch.job({ id: 'send', name: ['Sending', 'Gửi'], how }, at); await job('failed', T0); expect(one.said()).toEqual(['wrong Sending'])
    for (let min = 5; min <= 180; min += 5) await one.watch.round(T0 + min * MINUTE); expect(one.said()).toEqual(['still Sending', 'still Sending', 'still Sending'])
    expect([...await one.watch.seen(['job.send', 'job.nothing'], 'ann', T0 + 3 * HOUR + MINUTE)]).toEqual([]); expect((await one.watch.shown(T0 + 4 * HOUR)).wrong[0]).toMatchObject({ seen: { by: 'ann' }, next: T0 + 27 * HOUR + MINUTE }); for (let h = 4; h <= 26; h++) await one.watch.round(T0 + h * HOUR); expect(one.said()).toEqual([])
    await one.watch.seen(['job.send'], 'olga', T0 + 5 * HOUR); expect((await one.watch.shown(T0)).wrong[0]!.seen!.by).toBe('ann'); await one.watch.round(T0 + 28 * HOUR); expect(one.said()).toEqual(['still Sending']); await job('well', T0 + 29 * HOUR); await one.watch.round(T0 + 29 * HOUR + 6 * MINUTE); expect(one.said()).toEqual(['back Sending']); await one.keep.close()
  })
  it('is an owner’s to say', async () => {
    const os = await open(), ann = await came(os, 'ann'), bob = await came(os, 'bob'); expect((await bob.ask('POST', '/api/watch/seen', { ids: ['x'] })).status).toBe(403); expect((await ann.ask('POST', '/api/watch/seen', { ids: 'x' })).status).toBe(200)
  })
})

describe('what broke in front of a customer', () => {
  const send = (os: Awaited<ReturnType<typeof open>>, body: unknown, from = '10.0.0.1', origin = 'http://team.test') => os.fetch(new Request('http://team.test/in/trouble', { method: 'POST', headers: { origin, host: 'team.test', 'content-type': 'application/json' }, body: typeof body === 'string' ? body : JSON.stringify(body) }), from)
  const broke = { name: 'TypeError', stack: '    at pay (https://team.test/s/a/x1y2.js:1:4032)' }
  it('is one problem with one cause, and counts whom it met', async () => {
    const os = await open(); for (const from of ['10.0.0.1', '10.0.0.2', '10.0.0.3']) expect((await send(os, { page: 's', all: [broke] }, from)).status).toBe(204)
    const all = os.box.all('snag').filter((one) => one.how === 'outside'); expect(all).toHaveLength(1); expect(all[0]).toMatchObject({ people: 3, page: '/s', by: '', error: 'TypeError · x1y2.js:1:4032' }); expect(causes(all)[0]).toMatchObject({ people: 3 }); expect(JSON.stringify(all)).not.toContain('10.0.0')
  })
  it('that did not get through twice is a line for the owners, and rings', async () => {
    const os = await open(); await send(os, { page: 'o', all: [{ name: 'Upload 413', times: 2 }, { name: 'Form 0', times: 2 }] }); const all = causes(os.box.all('snag').filter((one) => one.how === 'outside')); expect(all.map((one) => [one.kind, one.times]).sort()).toEqual([['sent', 2], ['upload', 2]]); expect(all.every(isStopping)).toBe(true); expect(isStopping({ people: 1, times: 1 })).toBe(false)
  })
  it('is taken from our own pages only, and never more than what it should be', async () => {
    const os = await open(), count = () => os.box.all('snag').length, had = count(); expect((await send(os, { page: 's', all: [broke] }, '10.0.0.1', 'https://bad.example')).status).toBe(403); for (const body of ['{', 'null', '[]', { page: 'api', all: [broke] }, { page: 's', all: 'x' }, { page: 's', all: [null, 4, { name: 7 }] }]) expect((await send(os, body)).status).toBe(204); expect(count()).toBe(had)
    expect(readTrouble({ page: 's', all: Array.from({ length: 90 }, () => broke) })!.all).toHaveLength(25); expect(readTrouble({ page: 'o', all: [{ name: 'Form 0', times: 1e9, note: 'my address' }] })).toEqual({ page: '/o', all: [{ name: 'Form 0', times: 9 }] })
    await send(os, { page: 's', all: [{ name: 'I am Linh, call 0912 345 678', stack: 'Linh' }] }); expect(JSON.stringify(os.box.all('snag'))).not.toContain('Linh'); let status = 0; for (let n = 0; n < 30; n++) status = (await send(os, { page: 's', all: [] }, '10.7.7.7')).status; expect(status).toBe(429)
  })
  it.each([['mail', 'no box for linh.tran+shop@mail.example here', 'linh.tran'], ['a phone', 'could not text +84 912 345 678 now', '912 345'], ['a phone with a nought', 'gọi 0912345678 không được', '0912345678'], ['a phone with an area', 'rang (020) 7946 0958 twice', '7946'], ['a street', 'cannot deliver to 12 Mill Lane today', 'Mill Lane'], ['a street in Vietnamese', 'không giao được tới 45/7 đường Lê Lợi hôm nay', 'Lê Lợi']])('nobody is found in it by %s', (_, line, secret) => { const said = clean(line); expect(said).not.toContain(secret); expect(said).toContain(GONE); expect(said.length).toBeGreaterThan(8) })
  it('but what went wrong stays', () => { for (const line of ['at 2026-12-01 09:30:00 after 0.123456789 s', 'x1y2.js:1:4032', 'Order 1000234 of 10 000 000', '3 of 12 rows on page 4', 'id 0d1f-22', 'took 1766600000000 ms']) expect(clean(line)).toBe(line) })
})

describe('a job of an agent', () => {
  const job = (part: Partial<Job> = {}): Pick<Job, 'state' | 'held' | 'lost'> => ({ state: 'running', held: { until: T0 + HOLDS, turn: 'aa' }, ...part })
  it('is theirs until they are quiet for too long, whatever the clock does', () => {
    expect(isHeld(job(), T0 + HOLDS - 1)).toBe(true); expect(isHeld(job(), T0 + HOLDS)).toBe(false); expect(heldUntil(job(), T0 - 5 * HOUR)).toBe(T0 - 5 * HOUR + HOLDS); expect(lostNow(job(), T0)).toBeNull(); expect(lostNow(job(), T0 + HOLDS)).toEqual({ lost: 1, free: true }); expect(lostNow(job({ lost: MOST_LOST - 1 }), T0 + HOLDS)).toEqual({ lost: MOST_LOST, free: false }); expect(lostNow({ state: 'running' }, T0 + DAY)).toBeNull()
    expect([mayGoOn(job(), 'aa', T0), mayGoOn(job(), 'bb', T0), mayGoOn(job(), undefined, T0), mayGoOn({ state: 'waiting', lost: 1 }, 'aa', T0), mayGoOn({ state: 'waiting' }, undefined, T0)]).toEqual([null, 'taken', 'taken', 'lost', null])
  })
  it('is taken by one, freed when they go quiet, and after three times a person decides', () => {
    vi.useFakeTimers({ now: T0 }); const box = new Box(memorySource(), { ...sample(), deed: [], job: [] }), { id } = giveJob(box, 'scout', 'Read the list'), say = (given: object) => act(box, 'scout', 'report', { job: `job/${id}`, ...given }), now = () => box.one('job', id)!
    for (let n = 1; n <= MOST_LOST; n++) {
      const told = say({ take: true, steps: ['Read', 'Write'] }), turn = /with turn (\w+)/.exec(told.text)![1]!; expect(told.wrong, told.text).toBeFalsy(); expect(say({ take: true }).wrong).toBe(true); expect(say({ words: 'me too' }).wrong).toBe(true)
      vi.advanceTimersByTime(20 * MINUTE); expect(say({ turn, at: 2, words: 'Half of it' }).wrong).toBeFalsy(); vi.advanceTimersByTime(20 * MINUTE); expect(freeQuiet(box)).toBe(0); vi.advanceTimersByTime(11 * MINUTE); expect(freeQuiet(box)).toBe(1); expect(freeQuiet(box)).toBe(0); expect(say({ turn, finished: true }).wrong).toBe(true); expect(now()).toMatchObject({ lost: n, state: n < MOST_LOST ? 'waiting' : 'asks' })
    }
    expect(box.all('notice').some((one) => one.on?.id === id && one.to === box.me)).toBe(true); expect(say({ take: true }).wrong).toBe(true)
    answer(box, now(), true, 'Yes'); expect(now()).toMatchObject({ state: 'waiting' }); expect(now().lost).toBeUndefined(); const turn = /with turn (\w+)/.exec(say({ take: true }).text)![1]!; expect(say({ turn, finished: true, words: 'Done' }).wrong).toBeFalsy(); expect(now()).toMatchObject({ state: 'done' }); expect(now().held).toBeUndefined()
  })
  it('that nobody finished ends with a no', () => { const box = new Box(memorySource(), { ...sample(), deed: [], job: [] }), one = giveJob(box, 'scout', 'Read'); box.patch('job', one.id, { state: 'asks', ask: { words: 'Again?', lost: true } }); answer(box, box.one('job', one.id)!, false, 'No'); expect(box.one('job', one.id)!.state).toBe('stopped') })
})

describe('the same press twice', () => {
  it('is done once, and its key opens nothing for another thing or another person', async () => {
    const os = await open(), ann = await came(os, 'ann'), bob = await came(os, 'bob'), { by: _, ...one } = edit('person', os.box.one('person', 'ann')!, { ...os.box.one('person', 'ann')!, about: 'Bakes' }), send = async (who: typeof ann, change: object) => (await who.ask('POST', '/api/changes', { changes: [{ by: '', ...change }] })).status, told = os.box.one('person', 'bob')!
    expect(await send(ann, one)).toBe(200); os.box.patch('person', 'ann', { about: 'Bakes and sells' }); await os.box.settled(); expect(await send(ann, one)).toBe(200); expect(os.box.one('person', 'ann')!.about).toBe('Bakes and sells')
    expect(await send(ann, { ...edit('person', told, { ...told, about: 'x' }), id: one.id })).toBe(409); expect(await send(bob, { ...edit('person', told, { ...told, about: 'y' }), id: one.id })).toBe(409); expect(os.box.one('person', 'bob')!.about).toBeUndefined()
  })
  it('what waited on a page is weighed anew when it goes: rights that went meanwhile are gone', async () => {
    const os = await open(), bob = await came(os, 'bob'), was = os.box.one('person', 'bob')!, waits = edit('person', was, { ...was, about: 'written on the train' }); os.box.patch('person', 'bob', { left: Date.now() } as never); await os.box.settled(); expect((await bob.ask('POST', '/api/changes', { changes: [waits] })).status).toBeGreaterThanOrEqual(400); expect(os.box.one('person', 'bob')!.about).toBeUndefined()
  })
})
