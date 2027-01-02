// origin: siso build. What runs by itself. Each job is alone: it has a lease, so it never runs twice at once, and a time it is cut off after,
// and what goes wrong in one never stops another. Every run leaves a line, and an owner hears of one that fails or has not gone well for long.
import type { Two } from '../keys/services.ts'
import { jobResult } from './foundation.ts'
import { NAMES } from '../runs/names.ts'
import type { Line, Run } from '../runs/names.ts'
import { same } from '../snags/snags.ts'
import { SECOND_LOOK } from '../watch/late.ts'
import { safely } from './say.ts'
import type { Keep, Run as DiskRun } from './sql.ts'

/** What a long job has kept of its pass so far. It stands in the job's own row, and only whoever holds the job can write it. */
export interface Checkpoint {
  /** Where it stood. Nothing when a pass begins, or when what was kept is of another version. `n`: so many bites are behind it. */
  kept(version: number): { cursor: unknown; n: number } | undefined
  /** The same number for every bite of one pass, also after a crash. */
  pass(): number
  /** `also` is written in the same breath: both are kept or neither. Throws when somebody else has the job by now. */
  save(next: { version: number; cursor: unknown; did: number; done: boolean; anew: boolean; also?: (run: DiskRun) => void }): Promise<void>
}
export interface Job { id: string; name?: Two; /** So often it looks, in milliseconds. */ every: number; /** It is cut off after so long. */ most: number; /** Gives how much it did; nothing or 0 when there was nothing to do. */ run(signal: AbortSignal, /** An owner asked for it, or it is the second look after one that went wrong: due or not. */ asked: boolean, /** For a job in bites (`batchJob`). */ point: Checkpoint): Promise<number | void> | number | void }
export interface Told { id: string; name?: Two; how: 'failed' | 'quiet' | 'well'; why?: string }
interface State { last?: number; well?: number; born: number; took?: number; did?: number; when?: number; why?: string; fails: number; told?: 'failed' | 'quiet'; /** It went wrong once, and is looked at again then. */ again?: number; /** Where a job in bites stands. */ point?: { v: number; cursor: unknown; n: number; did: number }; /** It stopped because its turn was over, and goes on at the next tick. */ more?: true; /** So many passes are over. */ passes?: number }
const MINUTE = 60_000, HOUR = 60 * MINUTE, LINES = 100
/** Not gone well for so long is too long: a day and two hours for what runs every day. */
export const quietAfter = (every: number) => (every <= HOUR ? 6 * HOUR : every <= 24 * HOUR ? 26 * HOUR : every * 1.5)
/** Wrong once is a blip. What looks every few seconds anyway may miss twice; all else is tried again half a minute later, and wrong twice counts. */
const patience = (every: number) => (every <= SECOND_LOOK ? 3 : 2)
const CUT = 'time', soon = setImmediate
/** A cursor says where to go on, and holds none of the work itself. */
const MOST_CURSOR = 16_384

/** One bite. `once` stays the same when the bite runs again after a crash, for whatever must not happen twice. `left`: so many items may still be done in this turn. */
export interface Bite<Cursor> { cursor: Cursor; once: string; left: number; signal: AbortSignal }
/** `cursor`: where the next bite begins. `also` is written in the same breath as the cursor, so what it writes happens exactly once. */
export interface Bitten<Cursor> { cursor: Cursor; did: number; done?: boolean; also?: (run: DiskRun) => void }
export interface Batch<Cursor> {
  id: string; name?: Two; every: number; most: number
  /** Raise it when the shape of the cursor changes: what was kept under another number begins again. */
  version?: number
  start: Cursor
  /** It stops between two bites when either is used up. Left out: half of `most`, so it stops by itself before it is cut off. */
  budget?: { items?: number; ms?: number }
  /** Reads back what was kept. Null: it cannot be used, and the pass begins again. */
  read?: (kept: unknown) => Cursor | null
  chunk(bite: Bite<Cursor>): Promise<Bitten<Cursor>> | Bitten<Cursor>
}
/** A job that takes longer than one turn: it works in bites, keeps where it stands after each, stops when its turn is over and goes on at the next tick.
 *  A bite that was finished never runs again. One that was cut off in the middle does, with the same `once`. */
export function batchJob<Cursor>({ id, name, every, most, version = 1, start, budget = {}, read, chunk }: Batch<Cursor>): Job {
  const items = budget.items ?? Infinity, ms = Math.min(budget.ms ?? most / 2, most / 2)
  return { id, ...(name ? { name } : {}), every, most, async run(signal, _asked, point) {
    const began = Date.now(), kept = point.kept(version), had = kept && (read ? read(kept.cursor) : kept.cursor as Cursor)
    let fresh = had === undefined || had === null, cursor = fresh ? start : had as Cursor, n = fresh ? 0 : kept!.n, did = 0
    // What was kept could not be used: this is another pass, and none of its bites may pass for one of the last.
    const anew = fresh && !!kept, pass = point.pass() + (anew ? 1 : 0)
    for (;;) {
      const bitten = await chunk({ cursor, once: `${id}:${version}:${pass}:${n}`, left: items - did, signal })
      if (!Number.isSafeInteger(bitten.did) || bitten.did < 0) throw new Error(`${id}: a bite says how many it did`)
      if (!bitten.done && !bitten.did && JSON.stringify(bitten.cursor) === JSON.stringify(cursor)) throw new Error(`${id}: a bite neither did anything nor went on`)
      await point.save({ version, cursor: bitten.cursor, did: bitten.did, done: !!bitten.done, anew: anew && fresh, ...(bitten.also ? { also: bitten.also } : {}) })
      fresh = false; did += bitten.did; cursor = bitten.cursor; n += 1
      if (bitten.done || signal.aborted || did >= items || Date.now() - began >= ms) return did
    }
  } }
}

/** Gives up after `most`, and tells the job so. `ends`: the server shuts. */
async function within(job: Job, asked: boolean, point: (signal: AbortSignal) => Checkpoint, ends: AbortSignal, over: (runs: Promise<unknown>) => void): Promise<number> {
  const stop = new AbortController(); let clock: ReturnType<typeof setTimeout> | undefined
  const runs = (async () => (await job.run(stop.signal, asked, point(stop.signal))) ?? 0)()
  over(runs)
  try { return await Promise.race([runs, new Promise<never>((_, no) => { const cut = () => { const why = new Error(CUT); stop.abort(why); no(why) }; clock = setTimeout(cut, job.most); ends.addEventListener('abort', cut, { once: true }) })]) } finally { clearTimeout(clock) }
}
export async function openJobs({ keep, jobs, tell }: { keep: Pick<Keep, 'beside'> & { writersOpen?: () => boolean }; jobs: Job[]; tell: (one: Told) => void | Promise<void> }) {
  const states = new Map<string, State>(), going = new Set<string>(), holder = crypto.randomUUID(), ends = new AbortController(), real = new Set<Promise<unknown>>()
  await keep.beside((run) => { for (const { id, value } of run('SELECT id, value FROM job')) if (value) states.set(String(id), JSON.parse(String(value)) as State) })
  /** Every save waits for the disk. What the jobs of one tick write goes in one save, or nobody else is answered while dozens of them follow each other. */
  type Work = (run: DiskRun) => void
  const waiting: { work: Work; done(): void; fail(error: unknown): void }[] = []
  const flush = async () => {
    const all = waiting.splice(0)
    if (!all.length) return
    try { await keep.beside((run) => { for (const { work } of all) work(run) }) } catch (error) {
      if (all.length === 1) { all[0]!.fail(error); return }
      // One of them went wrong and nothing was written. Each by itself, so it stops none of the others.
      for (const { work, done, fail } of all) await keep.beside(work).then(done, fail)
      return
    }
    for (const { done } of all) done()
  }
  const together = <T>(work: (run: DiskRun) => T): Promise<T> => ends.signal.aborted ? keep.beside(work) : new Promise<T>((yes, no) => {
    let out!: T
    waiting.push({ work: (run) => { out = work(run) }, done: () => { yes(out) }, fail: no })
    if (waiting.length === 1) soon(() => { void flush() })
  })
  const stateOf = (job: Job, now: number) => { const one = states.get(job.id) ?? { born: now, fails: 0 }; states.set(job.id, one); return one }
  /** Nobody else has it, and it is due by what the store says: another server may have run it. */
  const take = (job: Job, now: number, asked: boolean) => together((run) => {
    for (const { lease, value } of run('SELECT lease, value FROM job WHERE id = ?', job.id)) { if (Number(lease) > now) return false; if (value) { const there = JSON.parse(String(value)) as State; states.set(job.id, there); if (!asked && !due(job, there, now)) return false } }
    run('INSERT INTO job (id, lease, holder) VALUES (?, ?, ?) ON CONFLICT (id) DO UPDATE SET lease = excluded.lease, holder = excluded.holder', job.id, now + job.most * 2, holder)
    return true
  })
  const due = (job: Job, state: State, now: number) => state.more === true || (state.again !== undefined && now >= state.again) || (state.again === undefined || state.again > now + SECOND_LOOK) && (state.last === undefined || now - state.last >= job.every || state.last > now + job.every)
  const save = (job: Job, line: Line, ends: boolean) => together((run) => {
    const { id } = job, nothing = line.ok && !line.did
    // Save the result only for the lease we still hold. Release it in the same write.
    if (![...run('UPDATE job SET value = ?, lease = CASE WHEN ? THEN 0 ELSE lease END WHERE id = ? AND holder = ? RETURNING id', JSON.stringify(states.get(id)), ends ? 1 : 0, id, holder)].length) return
    if (!line.ok) jobResult(keep, run, id, 'failed', job.name ?? NAMES[id]?.[0])
    let had: Record<string, unknown> | undefined
    for (const one of run('SELECT n, ok, did, many FROM ran WHERE job = ? ORDER BY n DESC LIMIT 1', id)) had = one
    if (nothing && had && Number(had.ok) === 1 && !Number(had.did)) run('UPDATE ran SET at = ?, took = ?, many = ? WHERE n = ?', line.at, line.took, Number(had.many) + 1, Number(had.n))
    else run('INSERT INTO ran (job, at, since, took, ok, did, many, why) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', id, line.at, line.at, line.took, line.ok ? 1 : 0, line.did ?? 0, 1, line.why ?? '')
    run('DELETE FROM ran WHERE job = ? AND n <= (SELECT n FROM ran WHERE job = ? ORDER BY n DESC LIMIT 1 OFFSET ?)', id, id, LINES)
  })
  /** What a job in bites keeps goes by the lease, like its result: once somebody else has the job, nothing of it is written. */
  const pointOf = (job: Job, now: number, began: number) => (signal: AbortSignal): Checkpoint => {
    const state = () => stateOf(job, now), lost = new Error(`${job.id}: somebody else has it by now`)
    return {
      kept: (version) => { const point = state().point; return point?.v === version ? { cursor: structuredClone(point.cursor), n: point.n } : undefined },
      pass: () => state().passes ?? 0,
      async save({ version, cursor, did, done, anew, also }) {
        if ((JSON.stringify(cursor) ?? '').length > MOST_CURSOR) throw new Error(`${job.id}: a cursor of more than ${MOST_CURSOR} letters`)
        const one = state(), { point: was, more, passes } = one, before = { point: was, more, passes }, mine = was?.v === version && !anew ? was : undefined
        try {
          await together((run) => {
            if (done) { delete one.point; delete one.more; one.passes = (passes ?? 0) + 1 + (anew ? 1 : 0) }
            else { one.point = { v: version, cursor: structuredClone(cursor), n: (mine?.n ?? 0) + 1, did: (mine?.did ?? 0) + did }; if (anew) one.passes = (passes ?? 0) + 1; if (!signal.aborted) one.more = true }
            if (![...run('UPDATE job SET value = ?, lease = CASE WHEN ? THEN ? ELSE lease END WHERE id = ? AND holder = ? RETURNING id', JSON.stringify(one), signal.aborted ? 0 : 1, now + (Date.now() - began) + job.most * 2, job.id, holder)].length) throw lost
            also?.(run)
          })
        } catch (error) { Object.assign(one, before); for (const key of ['point', 'more', 'passes'] as const) if (before[key] === undefined) delete one[key]; throw error }
      },
    }
  }
  const free = (job: Job) => together((lines) => { lines('UPDATE job SET lease = 0 WHERE id = ? AND holder = ?', job.id, holder) })
  async function run(job: Job, now: number, asked = false): Promise<void> {
    const { id } = job
    if (ends.signal.aborted || going.has(id) || (!asked && !due(job, stateOf(job, now), now)) || !(await take(job, now, asked)) || going.has(id)) return
    going.add(id)
    const state = stateOf(job, now), began = Date.now(), line: Line = { at: now, ok: true, took: 0 }, second = state.again !== undefined; let cut = false; delete state.again; delete state.more
    try { const did = await within(job, asked || second, pointOf(job, now, began), ends.signal, (runs) => { const over = () => { going.delete(id); real.delete(runs); if (cut) void free(job).catch(() => {}) }; real.add(runs); void runs.then(over, over) }); if (did) { line.did = did; Object.assign(state, { did, when: now }) } state.well = now; state.fails = 0; delete state.why } catch (error) {
      cut = true; if (ends.signal.aborted) return free(job)
      // It goes on from where it stood, and no sooner than any other job that went wrong.
      delete state.more; line.ok = false; state.fails += 1; state.why = line.why = error instanceof Error && error.message !== CUT ? same(safely(error.message)) || error.name : error instanceof Error ? CUT : same(safely(error))
      if (state.why !== CUT) console.error(`${id}:`, error)
      if (state.fails === 1 && job.every > SECOND_LOOK) state.again = now + SECOND_LOOK
    }
    state.last = now; state.took = line.took = Date.now() - began
    await save(job, line, !going.has(id))
  }
  /** Said once when it goes wrong and once when it is well again. */
  async function judge(job: Job, now: number) {
    const state = stateOf(job, now), quiet = now - Math.min(now, state.well ?? state.born) > quietAfter(job.every), how = quiet && state.told !== 'quiet' && (state.why || going.has(job.id)) ? 'quiet' as const : !state.told && state.fails >= patience(job.every) ? 'failed' as const : state.told && !state.fails && !quiet ? 'well' as const : undefined
    if (!how) return
    if (how === 'well') delete state.told; else state.told = how
    await together((lines) => {
      if (how !== 'failed') jobResult(keep, lines, job.id, how, job.name ?? NAMES[job.id]?.[0])
      lines('INSERT INTO job (id, lease, holder, value) VALUES (?, 0, ?, ?) ON CONFLICT (id) DO UPDATE SET value = excluded.value', job.id, holder, JSON.stringify(state)) })
    await tell({ id: job.id, ...(job.name ? { name: job.name } : {}), how, ...(how !== 'well' && state.why ? { why: state.why } : {}) })
  }
  const shown = (job: Job, now: number): Run => {
    const state = states.get(job.id), { every, name } = job
    return { id: job.id, ...(name ? { name } : {}), every, state: !state || (state.last === undefined && !going.has(job.id)) ? 'never' : state.told === 'quiet' ? 'quiet' : state.fails && state.fails < patience(every) && !state.told ? 'again' : state.fails ? 'failed' : going.has(job.id) ? 'going' : 'well', ...(state?.last === undefined ? {} : { last: state.last, next: Math.max(now, state.more ? now : state.again ?? state.last + every), took: state.took }), ...(state?.did ? { did: state.did, when: state.when } : {}), ...(state?.fails && state.why ? { why: state.why } : {}) }
  }
  const lost = (error: unknown) => { console.error(error) }
  return {
    /** The clock went on: whatever is due begins, each by itself. */
    async look(now = Date.now()) {
      if (keep.writersOpen && !keep.writersOpen()) return
      const runs = jobs.map((job) => run(job, now).then(() => judge(job, now)).catch(lost))
      // All the claims for this tick are in. A manual run must not join the same batch at startup.
      void flush()
      await Promise.all(runs)
    },
    list: (now = Date.now()): Run[] => jobs.map((job) => shown(job, now)),
    /** The server shuts: what still goes is told, and gets a moment to end. */
    async stop() { ends.abort(); await flush(); await Promise.race([Promise.allSettled([...real]), new Promise((done) => { setTimeout(done, 3_000) })]) },
    knows: (id: string) => jobs.some((one) => one.id === id),
    /** An owner wants it now, whether it is due or not. */
    async now(id: string, now = Date.now()): Promise<Run> {
      const job = jobs.find((one) => one.id === id)!
      if (!keep.writersOpen || keep.writersOpen()) { await run(job, now, true); await judge(job, now) }
      return shown(job, now)
    },
    lines: (id: string): Promise<Line[]> => keep.beside((run) => [...run('SELECT at, since, took, ok, did, many, why FROM ran WHERE job = ? ORDER BY n DESC', id)].map((one) => ({ at: Number(one.at), ok: Number(one.ok) === 1, took: Number(one.took), ...(Number(one.did) ? { did: Number(one.did) } : {}), ...(Number(one.many) > 1 ? { many: Number(one.many), from: Number(one.since) } : {}), ...(one.why ? { why: String(one.why) } : {}) }))),
  }
}
export type Jobs = Awaited<ReturnType<typeof openJobs>>
