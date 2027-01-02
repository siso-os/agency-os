// @vitest-environment node
// origin: siso build. A job in bites: it stops when its turn is over, goes on where it stood, and after a crash does nothing twice.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it, vi } from 'vitest'
import { batchJob, openJobs, type Batch, type Job, type Told } from './jobs.ts'
import { sqliteKeep } from './keep.ts'

const MINUTE = 60_000, T0 = Date.UTC(2026, 11, 1, 8), folders: string[] = [], keeps: ReturnType<typeof sqliteKeep>[] = []
const folder = () => { const one = mkdtempSync(join(tmpdir(), 'jobs-bites-')); folders.push(one); return one }
afterEach(async () => { for (const one of keeps.splice(0)) await Promise.resolve(one.close()).catch(() => {}); for (const one of folders.splice(0)) rmSync(one, { recursive: true, force: true }) })

async function bench(job: Job, data = folder()) {
  const keep = sqliteKeep(data), told: Told[] = []
  keeps.push(keep)
  return { keep, data, told, jobs: await openJobs({ keep, jobs: [job], tell: (one) => { told.push(one) } }) }
}
const stored = (keep: ReturnType<typeof sqliteKeep>) => keep.beside((run) => JSON.parse(String([...run('SELECT value FROM job WHERE id = ?', 'walk')][0]?.value ?? '{}')) as { point?: { cursor: { at: number }; n: number; did: number }; more?: boolean; passes?: number })
/** Walks over `many` things, `bite` at a time, and writes down what it did and under which key. */
function walk(many: number, bite: number, more: Partial<Batch<{ at: number }>> = {}) {
  const done: number[] = [], keys: string[] = []
  const job = batchJob<{ at: number }>({ id: 'walk', every: 60 * MINUTE, most: 2_000, start: { at: 0 }, budget: { items: 4 }, chunk({ cursor: { at }, once }) {
    keys.push(once); const end = Math.min(many, at + bite)
    for (let n = at; n < end; n += 1) done.push(n)
    return { cursor: { at: end }, did: end - at, done: end >= many }
  }, ...more })
  return { job, done, keys }
}

it('stops when its turn is over, keeps where it stands and goes on at the next tick, long before it is due again', async () => {
  const { job, done } = walk(10, 2), { jobs, keep } = await bench(job)
  await jobs.look(T0)
  expect(done).toEqual([0, 1, 2, 3])
  expect(await stored(keep)).toMatchObject({ point: { cursor: { at: 4 }, n: 2, did: 4 }, more: true })
  expect(jobs.list(T0)[0]).toMatchObject({ state: 'well', did: 4, next: T0 })
  await jobs.look(T0 + 1_000); await jobs.look(T0 + 2_000)
  expect(done).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9])
  const end = await stored(keep)
  expect(end.point).toBeUndefined(); expect(end.more).toBeUndefined(); expect(end.passes).toBe(1)
  // The pass is over: now it waits like any other job, and then begins a new one.
  await jobs.look(T0 + 3_000); expect(done).toHaveLength(10)
  await jobs.look(T0 + 61 * MINUTE); expect(done).toHaveLength(14)
})

it('stops by the clock as well, before it is cut off', async () => {
  const { job, done } = walk(1_000, 1, { budget: { ms: 30 }, chunk: async ({ cursor: { at } }) => { await new Promise((go) => setTimeout(go, 10)); done.push(at); return { cursor: { at: at + 1 }, did: 1, done: false } } }), { jobs, keep } = await bench(job)
  await jobs.look(T0)
  expect(done.length).toBeGreaterThan(0); expect(done.length).toBeLessThan(20)
  expect(jobs.list(T0)[0]!.state).toBe('well')
  expect((await stored(keep)).point?.cursor.at).toBe(done.length)
})

it('another server goes on where this one stood', async () => {
  const first = walk(7, 2), one = await bench(first.job)
  await one.jobs.look(T0); await one.jobs.stop()
  const second = walk(7, 2), two = await bench(second.job, one.data)
  await two.jobs.look(T0 + 1_000)
  expect([...first.done, ...second.done]).toEqual([0, 1, 2, 3, 4, 5, 6])
})

it('after a crash in the middle of a bite only that bite runs again, under the same key, and what goes with the cursor is written once', async () => {
  const data = folder(), setup = sqliteKeep(data); keeps.push(setup)
  await setup.beside((run) => { run('CREATE TABLE paid (n INTEGER NOT NULL)') })
  const keys: string[] = []; let crash = true, reached!: () => void
  const there = new Promise<void>((go) => { reached = go })
  const make = () => batchJob<{ at: number }>({ id: 'walk', every: MINUTE, most: 2_000, start: { at: 0 }, async chunk({ cursor: { at }, once }) {
    keys.push(once)
    // The process is gone here: this bite did its work and never kept it.
    if (crash && at === 2) { reached(); await new Promise(() => {}) }
    return { cursor: { at: at + 1 }, did: 1, done: at + 1 >= 4, also: (run) => { run('INSERT INTO paid (n) VALUES (?)', at) } }
  } })
  const dead = await bench(make(), data)
  void dead.jobs.look(T0); await there
  crash = false
  const next = await bench(make(), data)
  await next.jobs.look(T0 + 1_000); expect(keys).toHaveLength(3) // the dead one still holds it
  await next.jobs.look(T0 + 10_000)
  expect(keys).toEqual(['walk:1:0:0', 'walk:1:0:1', 'walk:1:0:2', 'walk:1:0:2', 'walk:1:0:3'])
  expect(await next.keep.beside((run) => [...run('SELECT n FROM paid ORDER BY rowid')].map((one) => Number(one.n)))).toEqual([0, 1, 2, 3])
})

it('whoever lost the job writes neither the cursor nor what goes with it', async () => {
  let held!: () => void, began!: () => void
  const wait = new Promise<void>((go) => { held = go }), started = new Promise<void>((go) => { began = go })
  const { jobs, keep } = await bench(batchJob<number>({ id: 'walk', every: MINUTE, most: 2_000, start: 0, async chunk() { began(); await wait; return { cursor: 1, did: 1, done: true, also: (run) => { run("INSERT INTO about (key, value) VALUES ('stolen', '1')") } } } }))
  const quiet = vi.spyOn(console, 'error').mockImplementation(() => {})
  const look = jobs.look(T0); await started
  await keep.beside((run) => { run("UPDATE job SET holder = 'somebody else' WHERE id = 'walk'") })
  held(); await look; quiet.mockRestore()
  expect(jobs.list(T0)[0]!.state).not.toBe('well')
  expect(await keep.beside((run) => [...run("SELECT value FROM about WHERE key = 'stolen'")])).toEqual([])
})

it('keeps its place when a bite goes wrong, and waits like any other job before it tries again', async () => {
  let wrong = true; const at: number[] = [], quiet = vi.spyOn(console, 'error').mockImplementation(() => {})
  const { jobs } = await bench(batchJob<number>({ id: 'walk', every: 60 * MINUTE, most: 2_000, start: 0, chunk({ cursor }) { at.push(cursor); if (cursor === 2 && wrong) throw new Error('no line'); return { cursor: cursor + 1, did: 1, done: cursor === 3 } } }))
  await jobs.look(T0); expect(at).toEqual([0, 1, 2])
  await jobs.look(T0 + 1_000); expect(at).toHaveLength(3)
  wrong = false; await jobs.look(T0 + 31_000); quiet.mockRestore()
  expect(at).toEqual([0, 1, 2, 2, 3])
})

it('begins again when the cursor is of another version or cannot be read, and under other keys', async () => {
  const old = walk(10, 2), one = await bench(old.job); await one.jobs.look(T0); await one.jobs.stop()
  const newer = walk(10, 2, { version: 2 }), two = await bench(newer.job, one.data); await two.jobs.look(T0 + 1_000); await two.jobs.stop()
  expect(newer.done).toEqual([0, 1, 2, 3])
  const unread = walk(10, 2, { version: 2, read: () => null }), three = await bench(unread.job, one.data); await three.jobs.look(T0 + 2_000)
  expect(unread.done).toEqual([0, 1, 2, 3])
  const keys = [...old.keys, ...newer.keys, ...unread.keys]; expect(new Set(keys).size).toBe(keys.length)
})

it('a bite that goes nowhere is a fault and not an endless turn, and a cursor is no place for the work itself', async () => {
  const quiet = vi.spyOn(console, 'error').mockImplementation(() => {})
  for (const chunk of [() => ({ cursor: 'a', did: 0 }), () => ({ cursor: 'x'.repeat(20_000), did: 1 }), () => ({ cursor: 'b', did: -1 })]) {
    const { jobs } = await bench(batchJob<string>({ id: 'walk', every: MINUTE, most: 2_000, start: 'a', chunk }))
    await jobs.look(T0); expect(jobs.list(T0)[0]!.state).not.toBe('well')
  }
  quiet.mockRestore()
})
