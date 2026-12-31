// origin: siso build. SQLite writes a save into a log beside the file and now and then carries that log over into the file itself. By itself it does that
// inside somebody's save, and waits for the disk with everybody waiting along: over a second, now and then. Here a thread of its own does it, with a
// connection of its own, and saves go on meanwhile. What was saved is as safe as before: a save still waits until its own part of the log is on the disk.
import { statSync } from 'node:fs'
import { Worker } from 'node:worker_threads'

/** By itself only when the log has so many pages (256 MB): the thread did not get to it, as when a very large import runs in one go. */
export const LAST_RESORT = 64_000
/** Smaller than this it is left alone: the same as SQLite's own measure. */
const LARGE = 4_000_000
/** So long after a save, and so long between two times. */
const SOON = 1_000
const IDLE = 0, BUSY = 1
const CODE = `const { parentPort, workerData } = require('node:worker_threads'), { DatabaseSync } = require('node:sqlite'), flag = new Int32Array(workerData.flag)
parentPort.on('message', () => { let base, wrong = false
  try { base = new DatabaseSync(workerData.file); base.exec('PRAGMA synchronous = FULL'); base.prepare('PRAGMA wal_checkpoint(PASSIVE)').all() } catch { wrong = true } finally { try { base?.close() } catch { wrong = true } Atomics.store(flag, 0, 0); Atomics.notify(flag, 0) }
  parentPort.postMessage(wrong) })`

export interface LogTidy {
  /** Something was saved. */
  saved(): void
  /** Waits until the thread has let go of the file. For who closes it, or needs it alone. */
  still(): void
  close(): void
}
/** `self`: SQLite is to do it itself again, because the thread cannot. */
export function logTidy(file: string, self: () => void, /** Another thread, for the tests. */ code = CODE): LogTidy {
  const flag = new Int32Array(new SharedArrayBuffer(4))
  let clock: ReturnType<typeof setTimeout> | undefined, thread: Worker | undefined, over = false, wrongs = 0
  const still = () => { if (Atomics.load(flag, 0) === BUSY) Atomics.wait(flag, 0, BUSY, 30_000) }
  const giveUp = (why: string) => { if (over) return; close(); console.error(`The thread that tidies the log of the business gave up (${why}). SQLite does it itself again: now and then a save takes longer. A restart brings the thread back.`); self() }
  const start = () => {
    const one = new Worker(code, { eval: true, workerData: { file, flag: flag.buffer }, env: {} })
    // It never keeps the process going.
    one.unref(); one.on('error', (error: Error) => { Atomics.store(flag, 0, IDLE); Atomics.notify(flag, 0); giveUp(error.message) }); one.on('exit', () => { Atomics.store(flag, 0, IDLE); if (thread === one) giveUp('it stopped') })
    one.on('message', (wrong: boolean) => { wrongs = wrong ? wrongs + 1 : 0; if (wrongs > 4) giveUp('five times in a row it could not') })
    return one
  }
  const go = () => {
    clock = undefined
    if (over) return
    if (Atomics.load(flag, 0) === BUSY) return saved()
    try { if (statSync(`${file}-wal`).size < LARGE) return } catch { return }
    try { thread ??= start(); Atomics.store(flag, 0, BUSY); thread.postMessage(0) } catch (error) { Atomics.store(flag, 0, IDLE); giveUp((error as Error).message) }
  }
  const saved = () => { if (over || clock) return; clock = setTimeout(go, SOON); clock.unref?.() }
  const close = () => { if (over) return; over = true; clearTimeout(clock); still(); const one = thread; thread = undefined; void one?.terminate() }
  return { saved, still, close }
}
