// @vitest-environment node
// What runs by itself: each alone, never twice at once, never for ever, with a line for every run, and the owner hears when one does not run.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { readFileSync, unlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { OwnDoor } from '../workspace/src/server/own.ts'
import { openJobs, type Job, type Told } from '../workspace/src/server/jobs.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { front } from '../workspace/src/server/front.ts'
import { came, folder, open, shutAll, stop, team } from './workspace-ways-kit.ts'

afterEach(shutAll)
const MINUTE = 60_000, HOUR = 60 * MINUTE, T0 = Date.UTC(2026, 11, 1, 8)
function bench(jobs: Job[], data = folder()) { const told: Told[] = [], keep = sqliteKeep(data), all = openJobs({ keep, jobs, tell: (one) => { told.push(one) } }); return { all, told, keep, data, go: async (at: number) => { await (await all).look(at) }, list: async (at: number) => (await all).list(at) } }
const job = (id: string, run: Job['run'], more: Partial<Job> = {}): Job => ({ id, every: 10 * MINUTE, most: 200, run, ...more })

describe('each job', () => {
  it('writes what one tick of many jobs has to write in a few saves, not in two for every job', async () => {
    const ids = Array.from({ length: 40 }, (_, n) => `job-${n}`), { all, keep } = bench(ids.map((id) => job(id, () => 1))), clock = await all, beside = keep.beside.bind(keep); let saves = 0
    keep.beside = ((work) => { saves += 1; return beside(work) }) as typeof keep.beside
    const tick = clock.look(T0)
    // The claims go to disk before later work can be added to the same batch.
    const claims = saves
    await tick
    expect(claims).toBe(1)
    expect(saves).toBeLessThanOrEqual(4)
    keep.beside = beside
    for (const id of ids) expect((await clock.lines(id)).length, id).toBe(1)
    expect((await keep.beside((run) => [...run('SELECT id FROM job WHERE lease = 0')])).length).toBe(40)
  })
  it('38 jobs are due and one of them throws: a few saves, and the other 37 have their result', async () => {
    const ids = Array.from({ length: 38 }, (_, n) => `job-${n}`), own: string[] = [], { all, keep } = bench(ids.map((id, n) => job(id, async () => { await keep.beside((run) => { run('INSERT INTO ran (job, at, since, took, ok, did, many, why) VALUES (?, 1, 1, 0, 1, 0, 1, ?)', `own-${id}`, 'its own work'); if (n === 7) throw new Error('made up') }); own.push(id); return 1 }))), clock = await all, beside = keep.beside.bind(keep), said = vi.spyOn(console, 'error').mockImplementation(() => {}); let saves = 0
    keep.beside = ((work) => { saves += 1; return beside(work) }) as typeof keep.beside
    await clock.look(T0); keep.beside = beside; said.mockRestore()
    // 38 of them are the jobs' own work: each stays by itself, so the one that failed took nothing of another's with it.
    expect(saves - 38).toBeLessThanOrEqual(4)
    expect(own.length).toBe(37)
    expect((await keep.beside((run) => [...run("SELECT job FROM ran WHERE job LIKE 'own-%'")])).length).toBe(37)
    const lines = await Promise.all(ids.map((id) => clock.lines(id)))
    expect(lines.filter(([one]) => one?.ok).length).toBe(37); expect(lines[7]![0]!.ok).toBe(false)
  })
  it('a server dies after it took the jobs: another one waits for the leases to run out, then runs each once', async () => {
    const ids = ['a', 'b', 'c'], never = () => new Promise<number>(() => {}), dead = bench(ids.map((id) => job(id, never, { most: MINUTE })))
    void (await dead.all).look(T0)
    await vi.waitFor(async () => { expect((await dead.keep.beside((run) => [...run('SELECT id FROM job WHERE lease > 0')])).length).toBe(3) })
    const runs: string[] = [], next = bench(ids.map((id) => job(id, () => { runs.push(id); return 1 }, { most: MINUTE })), dead.data), clock = await next.all
    await clock.look(T0 + MINUTE); expect(runs).toEqual([])
    await clock.look(T0 + 2 * MINUTE); expect(runs.sort()).toEqual(ids)
    await clock.look(T0 + 2 * MINUTE + 1); expect(runs.length).toBe(3)
  })
  it('keeps the lines of the others when the save of one goes wrong', async () => {
    const { all, keep } = bench([job('good', () => 1), job('bad', () => 1), job('fine', () => 1)]), clock = await all
    await keep.beside((run) => { run("CREATE TRIGGER no_bad BEFORE INSERT ON ran WHEN NEW.job = 'bad' BEGIN SELECT RAISE(ABORT, 'made up'); END") })
    const said = vi.spyOn(console, 'error').mockImplementation(() => {})
    await clock.look(T0)
    expect(said).toHaveBeenCalledTimes(1); said.mockRestore()
    expect([(await clock.lines('good')).length, (await clock.lines('bad')).length, (await clock.lines('fine')).length]).toEqual([1, 0, 1])
  })
  it('never creates a database for an explicit read-only probe, even with a writer default', () => {
    vi.stubEnv('PROBE_ONLY', '1')
    vi.stubEnv('WRITERS_OPEN', '1')
    try { expect(() => sqliteKeep(folder())).toThrow(/unable to open database file/) }
    finally { vi.unstubAllEnvs() }
  })
  it('keeps a due job and its lease out of SQLite until the release probe ends', async () => {
    const data = folder(), file = join(data, 'business.db'), pending = join(data, 'pending.json')
    await sqliteKeep(data).close()
    const before = readFileSync(file)
    writeFileSync(pending, '{}')
    vi.stubEnv('WRITERS_PAUSED_FILE', pending)
    let runs = 0
    const { all, keep } = bench([job('due', () => ++runs)], data)
    try {
      const clock = await all
      await clock.look(T0)
      await clock.now('due', T0)
      expect(runs).toBe(0)
      expect(await clock.lines('due')).toEqual([])
      expect(await keep.beside(run => [...run('SELECT id FROM job')])).toEqual([])
      await expect(keep.beside(run => [...run("DELETE FROM job")])).rejects.toThrow(/readonly/i)
      expect(readFileSync(file).equals(before)).toBe(true)
      unlinkSync(pending)
      await clock.look(T0)
      await clock.look(T0)
      expect(runs).toBe(1)
      expect(await clock.lines('due')).toMatchObject([{ at: T0, did: 1 }])
    } finally { vi.unstubAllEnvs(); await keep.close() }
  })

  it('fails alone: the others still run, and what went wrong is written down', async () => {
    const ran: string[] = [], one = bench([job('a', async () => { throw new Error('No route to "Marabel Loaf" 4411') }), job('b', async () => { ran.push('b'); return 3 }), job('c', () => { throw new Error('at once') }), job('d', async () => { ran.push('d') })])
    await one.go(T0); expect(ran).toEqual(['b', 'd']); const [a, b, c, d] = await one.list(T0)
    expect(a).toMatchObject({ id: 'a', state: 'again' }); expect(a!.why).toContain('No route'); expect(a!.why).not.toContain('Marabel'); expect(b).toMatchObject({ state: 'well', did: 3 }); expect(c!.state).toBe('again'); expect(d!.state).toBe('well'); await one.keep.close()
  })
  it('runs when it is due and not before, and says when it is next', async () => {
    let n = 0; const one = bench([job('a', async () => { n += 1 })]); await one.go(T0); await one.go(T0 + 9 * MINUTE); expect(n).toBe(1); expect((await one.list(T0))[0]!.next).toBe(T0 + 10 * MINUTE); await one.go(T0 + 10 * MINUTE); expect(n).toBe(2); await one.keep.close()
  })
  it('is cut off after its time, and does not begin again while the old one still goes', async () => {
    let n = 0, cut = false, end: () => void = () => {}; const one = bench([job('slow', (signal) => { n += 1; signal.addEventListener('abort', () => { cut = true }); return new Promise<void>((done) => { end = done }) }, { most: 20 }), job('b', async () => 1)])
    const began = Date.now(); await one.go(T0); expect(Date.now() - began).toBeLessThan(1_500); expect(cut).toBe(true); expect((await one.list(T0))[0]).toMatchObject({ state: 'again', why: 'time' })
    await one.go(T0 + 11 * MINUTE); expect(n).toBe(1); end(); await new Promise((done) => { setTimeout(done, 5) }); await one.go(T0 + 22 * MINUTE); expect(n).toBe(2); end(); await one.keep.close()
  })
  it('is not run twice by two servers over one store: the second sees the first has it', async () => {
    let n = 0, end: () => void = () => {}; const data = folder(), slow = () => job('a', () => { n += 1; return new Promise<void>((done) => { end = done }) }, { most: 5_000 }), one = bench([slow()], data), two = bench([slow()], data)
    const first = one.go(T0); await new Promise((done) => { setTimeout(done, 30) }); await two.go(T0 + 1_000); expect(n).toBe(1); end(); await first; await two.go(T0 + 2_000); expect(n).toBe(1); await one.keep.close(); await two.keep.close()
  })
  it('one whose server died in the middle is taken up when its time is over', async () => {
    let n = 0; const data = folder(), dead = bench([job('a', () => new Promise(() => {}), { most: 60_000 })], data); void dead.go(T0); await new Promise((done) => { setTimeout(done, 30) }); const next = bench([job('a', async () => { n += 1 }, { most: 60_000 })], data)
    await next.go(T0 + 30_000); expect(n).toBe(0); await next.go(T0 + 11 * MINUTE); expect(n).toBe(1); await dead.keep.close(); await next.keep.close()
  })
})
describe('its lines', () => {
  it('one for every run; runs that found nothing to do are one line with a number', async () => {
    let n = 0; const one = bench([job('a', async () => (++n === 3 ? 2 : 0))]); for (let i = 0; i < 6; i++) await one.go(T0 + i * 10 * MINUTE)
    const lines = await (await one.all).lines('a'); expect(lines.map((line) => [line.did ?? 0, line.many ?? 1])).toEqual([[0, 3], [2, 1], [0, 2]]); expect(lines[0]!.at).toBe(T0 + 50 * MINUTE); await one.keep.close()
  })
  it('go when they are old, and only its own', async () => {
    let n = 0; const one = bench([job('a', async () => ++n), job('b', async () => 1, { every: 1_000 * HOUR })]); for (let i = 0; i < 130; i++) await one.go(T0 + i * 10 * MINUTE); const all = await one.all; expect((await all.lines('a')).length).toBeLessThanOrEqual(100); expect(await all.lines('b')).toHaveLength(1); await one.keep.close()
  })
  it('stay when the server is started again', async () => { const data = folder(), one = bench([job('a', async () => 5)], data); await one.go(T0); await one.keep.close(); const two = bench([job('a', async () => 5)], data); expect((await two.list(T0 + 1))[0]).toMatchObject({ last: T0, did: 5, next: T0 + 10 * MINUTE }); await two.keep.close() })
})
describe('the owner hears', () => {
  it('of one that failed, once, and that it is well again', async () => {
    let bad = true; const one = bench([job('a', async () => { if (bad) throw new Error('shut') }, { every: 2 * HOUR })]); await one.go(T0); expect(one.told).toEqual([]); await one.go(T0 + 30_000); expect(one.told).toMatchObject([{ id: 'a', how: 'failed' }]); for (let i = 1; i < 5; i++) await one.go(T0 + i * 2 * HOUR); expect(one.told).toHaveLength(1)
    bad = false; await one.go(T0 + 12 * HOUR); expect(one.told.at(-1)).toMatchObject({ id: 'a', how: 'well' }); await one.go(T0 + 14 * HOUR); expect(one.told).toHaveLength(2); await one.keep.close()
  })
  it('not of one that looks often and missed once, but of the third time', async () => { const one = bench([job('a', async () => { throw new Error('shut') }, { every: 20_000 })]); await one.go(T0); await one.go(T0 + 20_000); expect(one.told).toHaveLength(0); await one.go(T0 + 40_000); expect(one.told).toHaveLength(1); await one.keep.close() })
  it('of one that is quiet for too long, counted from when it last went well', async () => {
    const one = bench([job('stuck', () => new Promise<void>(() => {}), { every: 24 * HOUR, most: 10 }), job('b', async () => 1)]), all = await one.all; await all.look(T0); one.told.length = 0
    for (let h = 1; h <= 27; h++) await all.look(T0 + h * HOUR); expect(one.told.filter((each) => each.id === 'stuck')).toMatchObject([{ how: 'quiet' }]); expect((await one.list(T0 + 27 * HOUR))[0]!.state).toBe('quiet'); await one.keep.close()
  })
  it('and nobody calls it quiet when the server itself was off', async () => { const data = folder(), one = bench([job('a', async () => 1)], data); await one.go(T0); await one.keep.close(); const two = bench([job('a', async () => 1)], data); await two.go(T0 + 90 * HOUR); expect(two.told).toEqual([]); await two.keep.close() })
})
describe('on the server', () => {
  const block = (run: () => Promise<number>): OwnDoor => ({ open: () => new Response('ok'), jobs: [{ id: 'count', name: ['Count the books', 'Đếm sách'], every: 60, run }] })
  it('answers health on a managed release without changing the existing database', async () => {
    const data = folder(), file = join(data, 'business.db')
    await stop(await open(data))
    const before = readFileSync(file)
    let runs = 0
    vi.stubEnv('MANAGED', '1')
    try {
      const os = await open(data, { own: { library: block(async () => ++runs) } })
      const { said } = await front(new Request('http://local/health'), {}, { others: req => os.fetch(req), shown: async () => new Response(null, { status: 404 }) })
      expect(await said.text()).toBe('ok')
      await stop(os)
      expect(runs).toBe(0)
      expect(readFileSync(file).equals(before)).toBe(true)
      vi.stubEnv('WRITERS_OPEN', '1')
      const live = await open(data, { own: { library: block(async () => ++runs) } })
      await vi.waitFor(() => expect(runs).toBe(1))
      await stop(live)
      expect(runs).toBe(1)
    } finally { vi.unstubAllEnvs() }
  })
  interface Seen { jobs: { id: string; state: string; name?: [string, string]; did?: number }[] }
  it('one of a block of their own runs beside ours, and its fault stops none of them', async () => {
    const os = await open(undefined, { first: () => { const held = team(); held.house![0]!.alarms = { jobs: 'now' }; return held }, own: { library: block(async () => { throw new Error('No books') }) } }), ann = await came(os, 'ann'); await new Promise((done) => { setTimeout(done, 60) })
    const { jobs } = await ann.say<Seen>('GET', '/api/jobs'); expect(jobs.find((one) => one.id === 'own-library-count')).toMatchObject({ state: 'again', name: ['Count the books', 'Đếm sách'] }); expect(os.box.all('notice').some((one) => /Count the books/.test(one.words))).toBe(false); expect(await ann.say('POST', '/api/jobs/own-library-count')).toMatchObject({ state: 'failed' }); expect(jobs.filter((one) => one.state === 'well').length).toBeGreaterThan(5)
    expect(os.box.all('notice').filter((one) => /Count the books/.test(one.words)).map((one) => one.to).sort()).toEqual(['ann', 'olga'])
  })
  it('only an owner looks at them, and can have one run now', async () => {
    let n = 0; const os = await open(undefined, { own: { library: block(async () => ++n) } }), ann = await came(os, 'ann'), bob = await came(os, 'bob'); await new Promise((done) => { setTimeout(done, 60) }); expect(n).toBe(1)
    expect((await bob.say('GET', '/api/jobs')).status).toBe(403); expect((await bob.say('POST', '/api/jobs/own-library-count')).status).toBe(403); expect((await ann.say<{ did: number }>('POST', '/api/jobs/own-library-count')).did).toBe(2); expect((await ann.say('POST', '/api/jobs/nothing')).status).toBe(404); expect((await (await ann.ask('GET', '/api/jobs/own-library-count')).json() as { lines: unknown[] }).lines).toHaveLength(2)
  })
})

it('shows the first failed run even before a second failure would wake the owner', async () => {
  const { evidence } = await import('../workspace/src/server/foundation.ts')
  const run = bench([job('copy', () => { throw Error('time') }, { name: ['Backup', 'Sao lưu'] })])
  try {
    await run.go(T0)
    expect(run.told).toHaveLength(0)
    const row = (await evidence(run.keep)).rows.find(one => one.id === 'hear-users')!
    expect(row.evidence).toEqual([{ en: 'Backup failed', vi: 'Sao lưu thất bại', at: expect.any(Number) }])
  } finally { await run.keep.close() }
})

it('shows only owners the server check and a separately timed restore, even if monitoring stops', async () => {
  const { hostStatus } = await import('../workspace/src/server/host-status.ts')
  const file = join(folder(), 'status.json'), now = Math.floor(Date.now() / 1000)
  let seen = 0
  const os = await open(undefined, { machine: () => { seen++; return hostStatus(file, now * 1000) } })
  const owner = await came(os, 'ann'), other = await came(os, 'bob')
  expect((await other.say('GET', '/api/ground')).status).toBe(403)
  expect(seen).toBe(0)
  const row = async () => (await owner.say<{ foundation: { rows: ReturnType<typeof hostStatus>[] } }>('GET', '/api/ground')).foundation.rows.find(r => r.id === 'machine')!
  expect((await row()).evidence[0]?.en).toContain('No recent')
  writeFileSync(file, JSON.stringify({ at: now, restored: now - 30, issues: ['disk', 'private path'] }))
  const full = await row()
  expect(JSON.stringify(full)).not.toContain('private path')
  expect(full.evidence[0]).toMatchObject({ alert: true, vi: expect.stringContaining('đĩa') })
  expect(full.evidence.at(-1)?.at).toBe((now - 30) * 1000)
  writeFileSync(file, JSON.stringify({ at: now, restored: now - 94_000, issues: [] }))
  expect((await row()).evidence[0]?.en).toContain('backup')
  writeFileSync(file, JSON.stringify({ at: now - 181, restored: now - 200, issues: [] }))
  expect((await row()).evidence[0]?.en).toContain('No recent')
})
