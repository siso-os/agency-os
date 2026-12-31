/// <reference types="node" />
// origin: siso build. A workspace kept on a computer: one SQLite file, files and all, so one copy of it is a whole backup.
import { chmodSync, closeSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, openSync, readdirSync, realpathSync, renameSync, rmSync } from 'node:fs'
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { DatabaseSync, type StatementSync } from 'node:sqlite'
import { HOLD, localHold, pauseRestore } from '../../ops/restore/hold.mjs'
import { createBigTables } from './big-tables.ts'
import { ERASED } from './chain.ts'
import { gentleCopy } from './gentle-copy.ts'
import { cleanFile, type Quiet } from './clean-file.ts'
import { LAST_RESORT, logTidy, type LogTidy } from './log-tidy.ts'
import { rehearse } from './rehearse.ts'
import { BESIDE, TABLES, sqlKeep, type Keep, type Run } from './sql.ts'
import { STEPS, mustKnow, raise } from './steps.ts'

/** A file on a computer can be copied while it is in use. */
export interface FileKeep extends Keep {
  writersOpen(): boolean
  /** The server has opened it. Only then is the file cleaned after an erase: a program beside it, such as a backup, would hold up everybody who saves. */
  serves(): void
  /** The whole of it in one new file. */
  backup(file: string): Promise<void>
}

/** A line of SQL is made ready once, and read to its end at once: it is used again and again, also while an earlier answer is still being looked at. */
function runOn(base: DatabaseSync): Run {
  const lines = new Map<string, StatementSync>(), line = (sql: string) => { let one = lines.get(sql); if (!one) lines.set(sql, one = base.prepare(sql)); return one }
  return (sql, ...given) => (/^SELECT kind, (id, )?value/.test(sql) ? line(sql).iterate(...given) : line(sql).all(...given)) as Iterable<Record<string, unknown>>
}

/** What is in a copy: whole, readable to the last thing, and how new it is. It is opened to be read only, and throws when it is no copy. */
export function checkCopy(file: string, label = file): { things: number; files: number; at: number; people: number; rows: number } {
  if (!existsSync(file)) throw new Error(`There is no ${file}`)
  let base: DatabaseSync | undefined
  try {
    base = new DatabaseSync(file, { readOnly: true })
    const wrong = base.prepare('PRAGMA integrity_check').all().map((one) => String(one.integrity_check)).filter((one) => one !== 'ok')
    if (wrong.length) throw new Error(wrong[0])
    mustKnow(runOn(base))
    let things = 0, people = 0, rows = 0
    for (const { kind, value } of base.prepare('SELECT kind, value FROM items').iterate()) { JSON.parse(String(value)); things += 1; if (kind === 'person') people += 1; else if (kind === 'row') rows += 1 }
    if (!base.prepare("SELECT 1 FROM items WHERE kind = 'house'").get()) throw new Error('no business is in it')
    return { things, people, rows, files: Number(base.prepare('SELECT COUNT(*) AS n FROM files').get()?.n ?? 0), at: Number(base.prepare('SELECT MAX(at) AS at FROM log').get()?.at ?? 0) }
  } catch (error) { throw new Error(`${label} is no whole copy: ${error instanceof Error ? error.message : String(error)}`) } finally { base?.close() }
}

const SYSTEM_ROOTS = new Set(['/', '/etc', '/usr', '/bin', '/sbin', '/dev', '/proc', '/sys', '/boot', '/lib', '/lib64', '/root', '/System', '/Library', '/private/etc', '/var/www'])

function isSystemPath(target: string): boolean {
  const normalized = resolve(target)
  for (const sys of SYSTEM_ROOTS) {
    if (normalized === sys || (sys !== '/' && normalized.startsWith(sys + sep))) return true
  }
  return false
}

function realAncestorPath(target: string): string {
  const tail: string[] = []
  let current = resolve(target)
  while (!existsSync(current)) {
    const parent = dirname(current)
    if (parent === current) break
    tail.unshift(basename(current))
    current = parent
  }
  const base = existsSync(current) ? realpathSync(current) : current
  return tail.length ? join(base, ...tail) : base
}

function isInsideRoot(root: string, target: string, allowEqual: boolean): boolean {
  const rel = relative(root, target)
  if (!rel) return allowEqual
  return rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel)
}

function assertSafeSegments(label: string, raw: string): void {
  if (raw.includes('\0')) throw new Error(`${label} must not contain null bytes`)
  if (raw.split(/[\\/]+/).some((seg) => seg === '..')) throw new Error(`${label} refuses path traversal ('..'): ${raw}`)
}

/** Where the backups lie. Must resolve strictly inside DATA (or an explicit non-system COPIES_ROOT); refuses '..' and system paths. */
export function copiesOf(folder: string, env: NodeJS.ProcessEnv = process.env): string {
  const dataRoot = resolve(folder)
  const rawRoot = env.COPIES_ROOT?.trim()
  let allowedRoot = dataRoot
  let allowRootEqual = false
  if (rawRoot) {
    assertSafeSegments('COPIES_ROOT', rawRoot)
    if (!isAbsolute(rawRoot)) throw new Error(`COPIES_ROOT must be an absolute path: ${rawRoot}`)
    allowedRoot = resolve(rawRoot)
    if (isSystemPath(allowedRoot)) throw new Error(`COPIES_ROOT refuses system path: ${allowedRoot}`)
    allowRootEqual = true
  }

  const raw = env.COPIES?.trim()
  const target = raw
    ? (() => {
        assertSafeSegments('COPIES', raw)
        return isAbsolute(raw) ? resolve(raw) : resolve(allowedRoot, raw)
      })()
    : join(dataRoot, 'copies')

  if (isSystemPath(target)) throw new Error(`COPIES refuses system path: ${target}`)
  if (!isInsideRoot(allowedRoot, target, allowRootEqual)) {
    throw new Error(`COPIES must stay inside allowed root (${allowedRoot}): ${target}`)
  }
  const realRoot = realAncestorPath(allowedRoot)
  const realTarget = realAncestorPath(target)
  if (isSystemPath(realTarget) || !isInsideRoot(realRoot, realTarget, allowRootEqual)) {
    throw new Error(`COPIES symlink resolves outside allowed root (${realRoot}): ${realTarget}`)
  }
  return target
}
/** A newer workspace may keep things in another way, and the one before it cannot read that: what stood there is laid aside whole first, by itself. */
function layAside(folder: string, run: Run, at: number, copy: (to: string) => void, steps: number): void {
  if (at >= steps || !hasAny(run)) return
  // One that failed half way is started again and again by whatever watches it: the same copy is not made twice.
  const place = copiesOf(folder), had = asideIn(place, steps - 1); if (had && isSame(join(place, had), run)) return
  const file = join(place, `${BEFORE}${steps}-${stamp()}.db`)
  try { mkdirSync(place, { recursive: true, mode: 0o700 }); closeSync(openSync(file, 'wx', 0o600)); copy(file) } catch (error) { rmSync(file, { force: true }); throw new Error(`The copy of before the update could not be laid aside in ${place} (${error instanceof Error ? error.message : String(error)}). Nothing was changed.`) }
}
const BEFORE = 'before-step-', hasAny = (run: Run) => [...run("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'items'")].length > 0 && [...run('SELECT 1 FROM items LIMIT 1')].length > 0
const LAST = 'SELECT (SELECT MAX(n) FROM log) AS n, (SELECT COUNT(*) FROM items) AS items'
function isSame(copy: string, run: Run): boolean {
  let one: DatabaseSync | undefined
  try { one = new DatabaseSync(copy, { readOnly: true }); return JSON.stringify(one.prepare(LAST).get()) === JSON.stringify([...run(LAST)][0]) } catch { return false } finally { one?.close() }
}
/** The newest one of before a step this version does not know, for whoever goes back to it. */
const asideIn = (place: string, steps: number) => (existsSync(place) ? readdirSync(place).filter((one) => one.startsWith(BEFORE) && Number.parseInt(one.slice(BEFORE.length), 10) > steps).sort((a, z) => (a.slice(-18) < z.slice(-18) ? 1 : -1))[0] : undefined)

/** The business as a copy has it: the one named, or the newest of before an update that this version does not know. What is there now is laid aside whole. */
export function goBack(folder: string, named?: string): { from: string; aside: string; checked: ReturnType<typeof checkCopy> } {
  const place = copiesOf(folder), found = asideIn(place, STEPS.length), from = named ? resolve(named) : found && join(place, found), file = join(folder, 'business.db'), beside = [`${file}-wal`, `${file}-shm`]
  if (!from) throw new Error(`There is no copy of before an update in ${place}. Say which file: \`npm start back monday.db\`.`)
  if (!existsSync(from)) throw new Error(`There is no ${from}`)
  mkdirSync(place, { recursive: true, mode: 0o700 })
  // Validate exactly the bytes that will be installed. The receipt must not reopen
  // a source that another process could have replaced since the check.
  const stage = mkdtempSync(join(folder, '.restore-')), next = join(stage, 'business.db')
  try {
    copyFileSync(from, next)
    chmodSync(next, 0o600)
    const checked = checkCopy(next, from)
    const aside = join(place, `after-${stamp()}.db`), base = new DatabaseSync(file)
    // Only one who is alone with it may close the file beside it: a server that runs is noticed here, and not by its customers.
    try { base.exec('PRAGMA journal_mode = DELETE') } catch { base.close(); throw new Error('The business is running. Stop it first: nothing was changed.') }
    try { closeSync(openSync(aside, 'wx', 0o600)); base.prepare('VACUUM INTO ?').run(aside) } finally { base.close() }
    pauseRestore(folder)
    for (const one of beside) rmSync(one, { force: true })
    renameSync(next, file)
    return { from, aside, checked }
  } finally { rmSync(stage, { recursive: true, force: true }) }
}
/** The file whoever puts a business back lays at the top of where the app is installed (`hold.ts`). */
export { HOLD }
/** It lies beside what is kept, or in a folder the running code lies in: the app runs in `releases/`, and the file is above that. */
export function holdOf(data: string, code: string, given = process.env.HOLD_FILE?.trim()): import('./hold.ts').Holds {
  const local = join(data, HOLD), places = given ? [given, local] : [local]
  if (!given) for (let at = realpathSync(code); at !== dirname(at); at = dirname(at)) places.push(join(at, HOLD))
  const held = () => places.find(one => existsSync(one) && (!given || one !== local || given === local || !!localHold(local))) ?? null
  const review = () => held() === local && !places.some(path => path !== local && existsSync(path)) ? localHold(local) : null
  return Object.assign(held, { review, release(id: string) {
    if (!id || review() !== id) return false
    rmSync(local)
    return true
  } })
}
/** On a full disk SQLite takes it back by itself; to ask for it again is an error of its own, and hid what was wrong. */
const undone = (base: DatabaseSync) => { try { base.exec('ROLLBACK') } catch { /* taken back already */ } }
/** Takes the store in one file as far as this version knows, and nothing else. For whoever installs a version: it is done on a copy, before
 *  anybody opens it, and all of it or none. */
export function raiseFile(file: string): { from: number; to: number } {
  checkCopy(file)
  const base = new DatabaseSync(file), run = runOn(base)
  try {
    base.exec('BEGIN IMMEDIATE')
    try { base.exec(TABLES); const went = raise(run); base.exec('COMMIT'); return went } catch (error) { undone(base); throw error }
  } finally { base.close() }
}
const stamp = () => new Date().toISOString().slice(0, 19).replace(/[-:]/g, '').replace('T', '-')

// A managed candidate is admitted explicitly after health. A follower can lift the
// barrier without restarting by removing its pending file after a successful flip.
function writerGate(file: string, env: NodeJS.ProcessEnv): () => boolean {
  const pending = env.WRITERS_PAUSED_FILE?.trim()
  // Only a first installation has no store to roll back. Explicit probes never create one.
  if (env.PROBE_ONLY === '1') return () => false
  if (env.MANAGED === '1' && !pending && env.WRITERS_OPEN !== '1' && existsSync(file)) return () => false
  return pending ? () => !existsSync(pending) : () => true
}

function busy(error: unknown) {
  return error instanceof Error && 'errcode' in error && (error.errcode === 5 || error.errcode === 6)
}
export function sqliteKeep(folder: string, quiet?: Quiet): FileKeep {
  try { return openIn(folder, false, quiet).keep } catch (error) {
    if (busy(error)) throw new Error('The business is being updated. Try starting it again when the update finishes.')
    throw error
  }
}
// Unlike changing the journal mode for restore, an exclusive WAL connection
// leaves the database header alone on a no-op. Hold it from read through write.
export function settingsKeep(folder: string): FileKeep { return openIn(folder, true).keep }
function openIn(folder: string, exclusive = false, quiet: Quiet = {}): { keep: FileKeep; run: Run } {
  const file = join(folder, 'business.db'), admitted = writerGate(file, process.env)
  let probing = !admitted(), serving = false
  function connect(readOnly: boolean) {
    if (!readOnly) {
      mkdirSync(folder, { recursive: true, mode: 0o700 })
      closeSync(openSync(file, 'a', 0o600))
      for (const one of [file, `${file}-wal`, `${file}-shm`]) if (existsSync(one)) chmodSync(one, 0o600)
    }
    return new DatabaseSync(file, { readOnly })
  }
  if (exclusive && probing) throw new Error('The business is closed for updates.')
  let base = connect(probing), execute = runOn(base)
  if (exclusive) {
    try { base.exec('PRAGMA locking_mode = EXCLUSIVE; BEGIN EXCLUSIVE; COMMIT') }
    catch (error) {
      base.close()
      if (busy(error)) throw new Error('The business is running. Stop it first. Nothing was changed.')
      throw error
    }
  }
  const run: Run = (sql, ...args) => execute(sql, ...args)
  // The wait is for a backup or a link made beside it.
  base.exec('PRAGMA busy_timeout = 5000')
  const copy = (to: string) => { base.prepare('VACUUM INTO ?').run(to) }
  try {
    const step = mustKnow(run)
    // Whoever installs versions here takes the store further by itself, so that going back finds it as it was (`raiseFile`).
    if (step < STEPS.length && (exclusive || probing || (process.env.MANAGED === '1' && base.prepare("SELECT 1 FROM sqlite_master WHERE name = 'items'").get()))) throw new Error(`This business is at step ${step}, and this version needs ${STEPS.length}. Nothing was changed. Take it there first: \`npm start raise ${file}\`.`)
    if (!probing) layAside(folder, run, step, copy, STEPS.length)
  } catch (error) {
    base.close(); const place = copiesOf(folder), was = asideIn(place, STEPS.length)
    throw was ? new Error(`${(error as Error).message} Or go on with this one from before that update: \`npm start back\` puts ${join(place, was)} in its place, and lays aside what is there now.`) : error
  }
  // A writable connection can change the file even on close. Keep the probe on a
  // read-only handle until the release owner has removed the admission barrier.
  const writable = 'PRAGMA busy_timeout = 5000; PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL; PRAGMA secure_delete = ON; PRAGMA cache_size = -32000; PRAGMA temp_store = MEMORY;'
  const readerPragmas = 'PRAGMA query_only = ON; PRAGMA busy_timeout = 5000; PRAGMA cache_size = -32000; PRAGMA temp_store = MEMORY;'
  /** Dedicated read-only WAL reader connections: point/snapshot queries and streaming iterators never serialize behind the writer. */
  let reader: DatabaseSync | undefined
  let readerExecute: Run | undefined
  let streamReader: DatabaseSync | undefined
  let inWriteTx = 0
  let inReadTx = 0
  let activeStreams = 0
  let closed = false
  const openWalReader = (): DatabaseSync | undefined => {
    try {
      const db = new DatabaseSync(file, { readOnly: true })
      db.exec(readerPragmas)
      return db
    } catch {
      return undefined
    }
  }
  const closeReaders = (force = false) => {
    if ((force || inReadTx === 0) && reader) {
      const old = reader
      reader = undefined
      readerExecute = undefined
      try { old.close() } catch { /* already closed */ }
    }
    if ((force || activeStreams === 0) && streamReader) {
      const old = streamReader
      streamReader = undefined
      try { old.close() } catch { /* already closed */ }
    }
  }
  const ensureReader = (): { db: DatabaseSync; exec: Run } | undefined => {
    if (closed || probing || exclusive || inWriteTx > 0) return undefined
    if (!reader) {
      const db = openWalReader()
      if (!db) return undefined
      reader = db
      readerExecute = runOn(db)
    }
    return { db: reader, exec: readerExecute! }
  }
  const ensureStreamReader = (): DatabaseSync | undefined => {
    if (closed || probing || exclusive || inWriteTx > 0) return undefined
    if (!streamReader) streamReader = openWalReader()
    return streamReader
  }
  const readRun: Run = (sql, ...args) => {
    const r = ensureReader()
    return r ? r.exec(sql, ...args) : execute(sql, ...args)
  }
  const readSnapshot = <T>(work: (r: Run) => T): T => {
    const r = ensureReader()
    if (!r) return work(execute)
    if (inReadTx > 0) return work(r.exec)
    inReadTx += 1
    r.db.exec('BEGIN DEFERRED')
    try {
      const out = work(r.exec)
      r.db.exec('COMMIT')
      return out
    } catch (error) {
      undone(r.db)
      throw error
    } finally {
      inReadTx -= 1
    }
  }
  /** Only a server that writes has one. */
  let log: LogTidy | undefined
  const tidies = () => { base.exec(`PRAGMA wal_autocheckpoint = ${LAST_RESORT}`); log = logTidy(file, () => { try { base.exec('PRAGMA wal_autocheckpoint = 1000') } catch { /* closed meanwhile */ } }) }
  let big: ReturnType<typeof createBigTables> | undefined
  // Written anew without the gaps, and nothing of before is left in the file beside it either.
  const clean = cleanFile({ ...quiet, run, exec: (sql) => { base.exec(sql) }, before: (unsure) => big?.beforeTidy(run, unsure), releaseReaders: () => closeReaders(false) })
  function writersOpen() {
    if (!probing) return true
    if (!admitted()) return false
    const next = connect(false)
    try { next.exec(writable); next.exec(BESIDE) } catch (error) { next.close(); throw error }
    closeReaders(true)
    base.close()
    base = next
    execute = runOn(base)
    probing = false
    tidies()
    big?.startBackground()
    if (serving) clean.start()
    return true
  }
  const whole = (work: () => void) => {
    const writing = writersOpen()
    inWriteTx += 1
    base.exec(writing ? 'BEGIN IMMEDIATE' : 'BEGIN')
    try { work(); base.exec('COMMIT') } catch (error) { undone(base); throw error } finally { inWriteTx -= 1 }
    log?.saved(); clean.saved()
  }
  if (!probing && !exclusive) {
    try {
      // Enable incremental auto-vacuum on brand-new empty DBs so hot paths stay compact without blocking full VACUUM.
      if (!hasAny(run)) { try { base.exec('PRAGMA auto_vacuum = INCREMENTAL') } catch { /* ignore */ } }
      base.exec(writable)
      whole(() => { base.exec(TABLES); raise(run) })
    } catch (error) { base.close(); throw error }
    tidies()
  }
  const stream: Run = function* (sql, ...args) {
    const r = ensureStreamReader()
    const iter = (r ?? base).prepare(sql).iterate(...args) as Iterable<Record<string, unknown>>
    if (r) activeStreams += 1
    try {
      for (const row of iter) yield row
    } finally {
      if (r) activeStreams -= 1
    }
  }
  big = createBigTables({ run, readRun, stream, readSnapshot, whole, writersOpen })
  const activeBig = big
  if (!probing && !exclusive) { activeBig.startBackground() }
  const pending = new Set<Promise<void>>()
  const keep: FileKeep = {
    holdCopies() {
      let release!: () => void
      const done = new Promise<void>(resolve => { release = resolve })
      pending.add(done)
      return () => { pending.delete(done); release() }
    },
    writersOpen,
    ...sqlKeep({ run, readRun, readSnapshot, whole, big: activeBig, close: () => { closed = true; clean.close(); log?.close(); closeReaders(true); base.close() }, owe: clean.owe, tidy: clean.done }),
    async backup(file) { if (existsSync(file)) throw new Error(`${file} is already there`); closeSync(openSync(file, 'wx', 0o600))
      // Half a copy is no copy, and on a full disk it takes the room the next save needs.
      // Somebody erased while it was made is still in it, whole: then it is made again. Every one of them ends, so this does too.
      const old = () => { const made = new DatabaseSync(file, { readOnly: true }); try { const last = Number(made.prepare('SELECT MAX(n) AS n FROM log').get()?.n ?? 0); return [...run('SELECT 1 FROM log WHERE n > ? AND kind = ? LIMIT 1', last, ERASED)].length > 0 } finally { made.close() } }
      try { if (exclusive) copy(file); else for (;;) { await gentleCopy(join(folder, 'business.db'), file); while (pending.size) await Promise.all(pending); if (!old()) break; rmSync(file); closeSync(openSync(file, 'wx', 0o600)) } } catch (error) { for (const one of [file, `${file}-journal`]) rmSync(one, { force: true }); throw error }
    },
    serves() { serving = true; if (!probing && !exclusive) clean.start() },
    rehearse: () => rehearse(folder, run, copy, openIn),
  }
  return { keep, run }
}
