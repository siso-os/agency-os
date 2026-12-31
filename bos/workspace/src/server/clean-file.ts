// origin: siso build. Somebody was taken out for good. What was said of them is out of the tables at once, but the file and the log beside it are only clean
// when both were written anew, and that cannot be done while anything else reads the file: a backup, a program of the house. So the erase leaves a note in the
// file, in its own breath, and the note goes when the file is clean. Until then nobody is told that it is done. It is tried again every second and at every start.
// To write the file anew is needed: without it a piece of a name stayed in 10 of 30 made-up files, although everything taken out is written over. But the whole
// server stands still for as long as it takes, wherever it is called: 3.4 s with 30,000 orders. So a large file waits until nobody has saved for a while.
import type { Run } from './sql.ts'

export interface CleanFile {
  /** Written beside the erase itself, all or none. */
  owe(run: Run): void
  /** Is it clean? A small file that nobody else reads is cleaned right here. If not, that happens by itself: nobody waits for it. */
  done(): boolean
  /** Somebody saved something, so this is no quiet moment. */
  saved(): void
  /** Non-blocking passive WAL checkpoint and bounded incremental vacuum for hot-path maintenance. */
  maintain?(): void
  /** Was the server stopped before it was clean? */
  start(): void
  close(): void
}
/** `all`: write the whole file anew. `log`: that is done, and only the log beside it has to go. */
type Owed = 'all' | 'log'
const KEY = 'unclean', AGAIN = 1_000
/** Up to this size it is done at once: about 50 ms. */
const SMALL = 4_000_000
/** Periodic non-blocking maintenance cadence (saves between passive checkpoint + bounded incremental_vacuum). */
const MAINTAIN_EVERY = 256
const INCREMENTAL_PAGES = 64
/** Nobody saved for so long: a quiet moment. And after a day it is done anyway, for a business where that never comes. */
export interface Quiet { quiet?: number; latest?: number }

export function cleanFile({ run, exec, before, releaseReaders, quiet = 10 * 60_000, latest = 24 * 3_600_000 }: Quiet & {
  run: Run
  exec(sql: string): void
  /** What else has to be made anew inside the file. `unsure`: the erase was before this start, so nobody remembers what it touched. */
  before(unsure: boolean): void
  /** Close any idle internal read-only WAL handles so TRUNCATE/VACUUM does not contend with ourselves. */
  releaseReaders?: () => void
}): CleanFile {
  let clock: ReturnType<typeof setTimeout> | undefined, maintClock: ReturnType<typeof setTimeout> | undefined
  let over = false, ours = false, told = false, last = performance.now(), since: number | undefined, saves = 0
  const owed = (): Owed | undefined => { for (const { value } of run('SELECT value FROM about WHERE key = ?', KEY)) return value === 'log' ? 'log' : 'all'; return undefined }
  const note = (to: Run, what: Owed) => { to('INSERT OR REPLACE INTO about (key, value) VALUES (?, ?)', KEY, what) }
  const small = () => { let size = 1; for (const sql of ['PRAGMA page_count', 'PRAGMA page_size']) for (const one of run(sql)) size *= Number(Object.values(one)[0]); return size <= SMALL }
  /** Non-blocking passive checkpoint: moves WAL frames to main DB without ever waiting on readers. */
  const passiveCheckpoint = () => { try { for (const _ of run('PRAGMA wal_checkpoint(PASSIVE)')) { /* consume */ } } catch { /* ignore */ } }
  /** The log is in the file, and empty. False: somebody still reads what was there before. */
  const emptied = () => { for (const one of run('PRAGMA wal_checkpoint(TRUNCATE)')) return !Number(one.busy); return false }
  /** Hot-path safe maintenance: passive WAL checkpoint + bounded incremental_vacuum (never runs blocking full VACUUM). */
  function maintain(): void {
    if (over) return
    try {
      if (owed()) return
      passiveCheckpoint()
      let mode = 0
      for (const one of run('PRAGMA auto_vacuum')) mode = Number(Object.values(one)[0] ?? 0)
      if (mode === 2) {
        let freePages = 0
        for (const one of run('PRAGMA freelist_count')) freePages = Number(Object.values(one)[0] ?? 0)
        if (freePages >= INCREMENTAL_PAGES) {
          for (const _ of run(`PRAGMA incremental_vacuum(${INCREMENTAL_PAGES})`)) { /* consume */ }
        }
      }
    } catch { /* ignore on busy/read-only/closed */ }
  }
  function tried(): boolean {
    let left = owed()
    if (!left) { since = undefined; return true }
    const now = performance.now(); since ??= now
    if (left === 'all' && now - last < quiet && now - since < latest && !small()) return false
    // Release our own idle WAL reader handles before attempting TRUNCATE/VACUUM so we never block ourselves.
    releaseReaders?.()
    // Our own thread for the log (log-tidy.ts) may be reading as well: then it is the next time.
    // Not one moment of waiting in here: everybody else would wait with it.
    exec('PRAGMA busy_timeout = 0')
    try {
      // Flush as much of the WAL non-blockingly as possible before attempting truncation.
      passiveCheckpoint()
      // First the log: with somebody reading, the whole file written anew would only make it longer.
      if (!emptied()) return false
      if (left === 'all') { before(!ours); exec('VACUUM'); note(run, (left = 'log')); if (!emptied()) return false }
      run('DELETE FROM about WHERE key = ?', KEY)
      since = undefined
      return true
    } catch (error) {
      // Somebody reads it: the next time. Anything else (no room on the disk) will not be better in a second, so it waits for the next quiet moment.
      if ((error as { errcode?: number }).errcode !== 5) {
        last = performance.now(); since = undefined
        if (!told) { told = true; console.error(`Somebody was erased, and the file on the disk could not be cleaned yet: ${(error as Error).message}. It is tried again by itself.`) }
      }
      return false
    } finally { exec('PRAGMA busy_timeout = 5000') }
  }
  const later = () => { if (over || clock) return; clock = setTimeout(() => { clock = undefined; if (!over) go() }, AGAIN); clock.unref?.() }
  const scheduleMaintain = () => {
    if (over || maintClock) return
    maintClock = setTimeout(() => { maintClock = undefined; maintain() }, 0)
    maintClock.unref?.()
  }
  function go(): boolean {
    const clean = tried()
    if (!clean) later()
    return clean
  }
  return {
    owe: (to) => { ours ||= !owed(); note(to, 'all') },
    done: go,
    saved() {
      last = performance.now()
      saves += 1
      if (saves % MAINTAIN_EVERY === 0) scheduleMaintain()
    },
    maintain,
    start() { go() },
    close() { over = true; clearTimeout(clock); clearTimeout(maintClock) },
  }
}
