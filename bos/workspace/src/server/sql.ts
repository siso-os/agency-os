// origin: siso build. Where a workspace is kept, and how it is written down. The rest of the server knows only `Keep`. `sqlKeep` is all of
// it over a few lines of SQLite, so the same tables stand in a file on a computer (keep.ts) and inside an isolate, and
// a copy of the one opens in the other.
import type { DayKind } from '../base/model-source.ts'
import { LAID } from '../then/stretch.ts'
import { balances, PaymentImbalance } from '../order-rules/book.ts'
import { schema } from './foundation.ts'
import type { Change, Held, Kind, Kinds } from '../base/model.ts'
import { typeOf } from './bytes.ts'
import { ERASED, checkLog, writeLog, type LogCheck } from './chain.ts'
import { linkSql } from './big-tables.ts'
import { eraseWith, foreseeWith, readyWith, stillReady, type Eraser, type Ready } from './erase-store.ts'
import type { BigTables } from './big-tables.ts'
import type { Tried } from './rehearse.ts'

/** A change as it is written down. `n` counts every change since the beginning; `was` and `now` hold only what it changed (`slim`), and neither is there once it was erased. */
export interface Logged extends Change { n: number }
/** What the store is handed: the line for the log, and the item as it stands after it. */
export interface Written extends Logged { whole: Kinds[Kind] | null }
export interface KeptFile { bytes: Uint8Array<ArrayBuffer>; type: string; by: string }
/** One line of SQL, and what stands in its question marks. */
export type Run = (sql: string, ...given: (string | number | null | Uint8Array<ArrayBuffer>)[]) => Iterable<Record<string, unknown>>
export interface Keep {
  holdCopies?(): () => void
  /** False while an installed version is being probed read-only. */
  writersOpen?(): boolean
  /** Everything as it stands, and the number of the last change in it. */
  all(): Promise<{ held: Held; at: number }>
  /** One step: all of it or none of it, and on the disk before this returns. A number that is taken already is an error: somebody else writes here too. */
  write(step: Written[], /** What has to stand beside it in the same breath: who said yes to it (book.ts). When this throws, nothing is written. */ also?: (run: Run) => void, after?: (run: Run) => void): Promise<void>
  /** Something that stands beside the workspace, whole or not at all. */
  beside<T>(work: (run: Run) => T): Promise<T>
  /** The changes after a number, oldest first, `most` of them. */
  since(n: number, most: number): Promise<Logged[]>
  /** The changes after an hour, oldest first, `most` of them, and the hour of the very first there is. */
  after(at: number, most: number, day?: { until: number; kind?: DayKind }): Promise<{ log: Logged[]; first: number }>
  /** The changes of one thing, oldest first: the last `most` of them. */
  about(of: Kind, item: string, most: number): Promise<Logged[]>
  /** Which of these changes are written already. */
  known(ids: string[]): Promise<Map<string, { of: string; item: string; by: string }>>
  putFile(id: string, file: KeptFile): Promise<void>
  file(id: string): Promise<KeptFile | null>
  /** Nobody wants it: its bytes are gone for good. Gives whether there were any. */
  dropFile(id: string): Promise<boolean>
  /** Links, sessions and keys, under their hash. Never in the workspace's own data, so never sent to a page. */
  secrets: {
    get(key: string): Promise<string | null>
    put(key: string, value: string): Promise<void>
    /** Gives it and takes it away in one go: of two who ask at once, one gets it. */
    take(key: string): Promise<string | null>
    list(prefix: string): Promise<[key: string, value: string][]>
  }
  /** Somebody is erased (`forget.ts`): from the things, the log and all that stands beside them, whole or not at all. `lines`: so many entries of the log were cleaned. */
  erase(how: Eraser, by: string, at: number, ready?: Ready): Promise<{ step: Written[]; lines: number }>
  /** Works an erasing out in small pieces, before anybody has to wait. Not there where the store cannot. `still`: may it be written like that? */
  ready?(how: Eraser, only?: boolean): Generator<void, Ready>
  still?(how: Eraser, ready: Ready): boolean
  /** What an erasing would take, without taking it. */
  foresee(how: Eraser): Promise<Ready>
  /** Is the log as it was written? Names the first entry that does not fit (`chain.ts`). */
  checkLog(): Promise<LogCheck>
  /** Is what was taken out written over in the file as well? False: that happens by itself, soon. Not there where the store cannot do that itself. */
  tidy?(): boolean
  /** The server has opened it, and looks after the file from here on. */
  serves?(): void
  /** Opens a copy in an empty place and compares it. Only where there is one (`keep.ts`). */
  rehearse?(): Promise<Tried>
  /** Optional SQLite index & keyset-paging access for the four large kinds (order, bill, payment, row). */
  big?: BigTables
  /** Runs a consistent read-only WAL snapshot query on a dedicated reader connection when available. */
  readOnly?<T>(work: (read: Run) => T): T
  close(): Promise<void>
}

/** What `sqlKeep` needs of a database. */
export interface Lines {
  run: Run
  /** Dedicated read-only WAL reader connection for non-blocking concurrent reads (defaults to `run`). */
  readRun?: Run
  /** Runs a consistent multi-statement read snapshot on the WAL reader connection. */
  readSnapshot?<T>(work: (read: Run) => T): T
  /** All of it, or none of it. */
  whole(run: () => void): void
  /** The most bytes in one line; a larger file is cut in pieces. */
  most?: number
  tidy?(): boolean
  /** Said in the same breath as an erase: the file still has to be cleaned. */
  owe?(run: Run): void
  close?(): void
  big?: BigTables
}
/** What stands beside the workspace: who said yes to what, and what came in once. SISO Bedrock's own tables and rules; made again at every start. */
export const BESIDE = schema()
/** The tables as they were before there were steps. What has changed in them since is in `steps.ts`, and nothing is changed here any more. */
export const TABLES = `
  CREATE TABLE IF NOT EXISTS items (kind TEXT NOT NULL, id TEXT NOT NULL, value TEXT NOT NULL, PRIMARY KEY (kind, id)) WITHOUT ROWID;
  CREATE TABLE IF NOT EXISTS log (n INTEGER PRIMARY KEY, id TEXT NOT NULL UNIQUE, kind TEXT NOT NULL, item TEXT NOT NULL, who TEXT NOT NULL, at INTEGER NOT NULL, was TEXT, now TEXT);
  CREATE INDEX IF NOT EXISTS log_item ON log (kind, item, n);
  CREATE INDEX IF NOT EXISTS log_at ON log (at, n);
  CREATE TABLE IF NOT EXISTS files (id TEXT PRIMARY KEY, type TEXT NOT NULL, who TEXT NOT NULL, at INTEGER NOT NULL, bytes BLOB NOT NULL);
  CREATE TABLE IF NOT EXISTS pieces (id TEXT NOT NULL, n INTEGER NOT NULL, bytes BLOB NOT NULL, PRIMARY KEY (id, n)) WITHOUT ROWID;
  CREATE TABLE IF NOT EXISTS secrets (key TEXT PRIMARY KEY, value TEXT NOT NULL) WITHOUT ROWID;
  ${BESIDE}`
const text = (value: unknown) => (value === null || value === undefined ? null : JSON.stringify(value)), readJson = (value: unknown) => (typeof value === 'string' ? JSON.parse(value) : null)

const bytesOf = (value: unknown) => (value instanceof ArrayBuffer ? new Uint8Array(value) : value as Uint8Array<ArrayBuffer>)
const logged = (one: Record<string, unknown>): Logged => ({ n: Number(one.n), id: String(one.id), of: one.kind as Kind, item: String(one.item), by: String(one.who), at: Number(one.at), was: readJson(one.was), now: readJson(one.now) })

/** A `Keep` over tables that are there already (`TABLES`) and up to date (`raise`). */
export function sqlKeep({ run, readRun, readSnapshot, whole, most = Infinity, tidy, owe, close, big }: Lines): Keep {
  const read = readRun ?? run
  const first = (sql: string, ...given: (string | number)[]) => { for (const one of run(sql, ...given)) return one; return undefined }
  const readFirst = (sql: string, ...given: (string | number)[]) => { for (const one of read(sql, ...given)) return one; return undefined }
  const inRead = <T>(work: (r: Run) => T): T => (readSnapshot ? readSnapshot(work) : work(read))
  const putItem = (of: string, item: string, value: string | null) => { if (value) run('INSERT INTO items (kind, id, value) VALUES (?, ?, ?) ON CONFLICT (kind, id) DO UPDATE SET value = excluded.value', of, item, value); else run('DELETE FROM items WHERE kind = ? AND id = ?', of, item) }
  return {
    async all() {
      return inRead((r) => {
        const held: Record<string, unknown[]> = {}
        for (const { kind, value } of r('SELECT kind, value FROM items')) (held[String(kind)] ??= []).push(readJson(value))
        let at = 0
        for (const one of r('SELECT MAX(n) AS n FROM log')) { at = Number(one.n ?? 0); break }
        return { held: held as Held, at }
      })
    },
    async write(step, also, after) {
      whole(() => {
        const payments = new Map<string, Kinds['payment'] | null>()
        for (const one of step) if (one.of === 'payment') payments.set(one.item, one.whole as Kinds['payment'] | null)
        // Only the initial load of an empty house brings an existing book.
        if (payments.size && !(step.some(one => one.of === 'house' && one.item === 'house') && !first('SELECT 1 FROM items LIMIT 1'))) {
          const stored = (id: string) => readJson(first('SELECT value FROM items WHERE kind=? AND id=?', 'payment', id)?.value) as Kinds['payment'] | undefined
          const final = (id: string) => payments.has(id) ? payments.get(id) ?? undefined : stored(id)
          const reversed = new Set<string>()
          for (const [id, payment] of payments) {
            const old = stored(id)
            if (old && payment && (['id', 'amount', 'round', 'given', 'dir', 'way', 'currency', 'turns', 'order', 'bill'] as const).every(key => old[key] === payment[key])) continue
            if (payment && (payment.id !== id || !balances(payment, final))) throw new PaymentImbalance(id)
            if (payment?.turns) {
              if (reversed.has(payment.turns)) throw new PaymentImbalance(id)
              reversed.add(payment.turns)
            }
            // Only reversals and edits to existing money need to look for a counterpart.
            if (payment?.turns || old) {
              // One at a time: with both in one question the index is passed over, and every payment there is was read.
              for (const turned of new Set([payment?.turns, old?.id])) if (turned) for (const row of run(linkSql('payment', 'turns'), turned)) {
                const other = final(String(row.id))
                if (!other || other.id === id) continue
                if (payment?.turns && other.turns === payment.turns) throw new PaymentImbalance(id)
                if (other.turns === id && !balances(other, final)) throw new PaymentImbalance(other.id)
              }
            }
          }
        }
        also?.(run)
        writeLog(run, step.map(({ n, id, of, item, by, at, was, now }) => ({ n, id, kind: of, item, who: by, at, was: text(was), now: text(now) })))
        for (const { of, item, whole: all } of step) putItem(of, item, all && JSON.stringify(all))
        big?.onWrite(run, step)
        after?.(run)
      })
    },
    ready: (how) => readyWith(read, how),
    still: (how, ready) => stillReady(read, how, ready),
    async erase(how, by, at, ready) {
      let out!: ReturnType<typeof eraseWith>
      whole(() => {
        out = eraseWith(run, how, { at, by, after: Number(first('SELECT MAX(n) AS n FROM log')?.n ?? 0) }, { item: putItem, file(id) { run('DELETE FROM pieces WHERE id = ?', id); run('DELETE FROM files WHERE id = ?', id) } }, ready)
        big?.onErase(run, out.step); owe?.(run)
      })
      return out
    },
    async foresee(how) { return foreseeWith(read, how) },
    checkLog: () => checkLog(read),
    ...(tidy ? { tidy } : {}),
    async beside(work) { let out!: ReturnType<typeof work>; whole(() => { out = work(run) }); return out },
    async since(n, many) { return [...read('SELECT * FROM log WHERE n > ? AND kind <> ? ORDER BY n LIMIT ?', n, ERASED, many)].map(logged) },
    async after(at, many, day) {
      return inRead((r) => {
        const oneOf = (sql: string, ...given: (string | number)[]) => { for (const row of r(sql, ...given)) return row; return undefined }
        const since = Number(oneOf('SELECT at FROM log ORDER BY n LIMIT 1')?.at ?? at)
        if (!day) return { log: [...r('SELECT * FROM log WHERE at > ? AND kind <> ? ORDER BY n LIMIT ?', at, ERASED, many)].map(logged), first: since }
        // Find only the day's keys via log_at, then undo later edits to those keys via log_item.
        // The initial import is a baseline, as in stretchInBites. A later edit to it still counts.
        const began = oneOf("SELECT at FROM log WHERE kind = 'house' AND item = 'house' AND was IS NULL ORDER BY n LIMIT 1")?.at
        const laid = began == null ? at : Number(began) + LAID
        const kinds = day.kind ? [day.kind] : ['order', 'bill', 'payment', 'row']
        const keys = `SELECT DISTINCT kind, item FROM log INDEXED BY log_at WHERE at > ? AND at <= ?
          AND kind IN (${kinds.map(() => '?').join(',')}) AND (was IS NOT NULL OR at > ?) LIMIT ?`
        const rows = r(`SELECT * FROM log INDEXED BY log_item WHERE (kind, item) IN (${keys}) AND at > ?
          AND (was IS NOT NULL OR at > ?) LIMIT ?`, at, day.until, ...kinds, laid, many, at, laid, many)
        const log = [...rows].map(logged)
        // Table definitions at the time decide which fields were visible. Identity and roles are always today's.
        if (log.length < many) for (const row of r("SELECT * FROM log WHERE kind = 'table' AND at > ? AND (was IS NOT NULL OR at > ?) LIMIT ?", at, laid, many - log.length)) log.push(logged(row))
        return { first: since, log: log.sort((a, b) => a.n - b.n) }
      })
    },
    async about(of, item, many) { return [...read('SELECT * FROM log WHERE kind = ? AND item = ? ORDER BY n DESC LIMIT ?', of, item, many)].map(logged).reverse() },
    async known(ids) { return new Map(ids.flatMap((id) => { const one = readFirst('SELECT kind, item, who FROM log WHERE id = ?', id); return one ? [[id, { of: String(one.kind), item: String(one.item), by: String(one.who) }] as const] : [] })) },
    async putFile(id, { bytes, type, by }) {
      whole(() => {
        run('DELETE FROM pieces WHERE id = ?', id)
        run('INSERT INTO files (id, type, who, at, bytes) VALUES (?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET type=excluded.type, who=excluded.who, at=excluded.at, bytes=excluded.bytes', id, typeOf(bytes, type), by, Date.now(), bytes.slice(0, most === Infinity ? undefined : most))
        for (let n = 1; n * most < bytes.length; n++) run('INSERT INTO pieces (id, n, bytes) VALUES (?, ?, ?)', id, n, bytes.slice(n * most, (n + 1) * most))
      })
    },
    async dropFile(id) { let had = false; whole(() => { had = !!first('SELECT id FROM files WHERE id = ?', id); if (had) { run('DELETE FROM pieces WHERE id = ?', id); run('DELETE FROM files WHERE id = ?', id) } }); return had },
    async file(id) {
      return inRead((r) => {
        let one: Record<string, unknown> | undefined
        for (const row of r('SELECT type, who, bytes FROM files WHERE id = ?', id)) { one = row; break }
        if (!one) return null
        const parts = [bytesOf(one.bytes), ...[...r('SELECT bytes FROM pieces WHERE id = ? ORDER BY n', id)].map((each) => bytesOf(each.bytes))], bytes = parts.length === 1 ? parts[0]! : new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0))
        if (parts.length > 1) { let at = 0; for (const part of parts) { bytes.set(part, at); at += part.length } }
        return { type: String(one.type), by: String(one.who), bytes }
      })
    },
    secrets: {
      async get(key) { return (readFirst('SELECT value FROM secrets WHERE key = ?', key)?.value as string | undefined) ?? null },
      async put(key, value) { run('INSERT OR REPLACE INTO secrets (key, value) VALUES (?, ?)', key, value) },
      async take(key) { return ([...run('DELETE FROM secrets WHERE key = ? RETURNING value', key)][0]?.value as string | undefined) ?? null },
      async list(prefix) { return [...read('SELECT key, value FROM secrets WHERE substr(key, 1, ?) = ?', prefix.length, prefix)].map((one) => [String(one.key), String(one.value)]) },
    },
    readOnly: inRead,
    ...(big ? { big } : {}),
    async close() { big?.close(); close?.() },
  }
}

// Type-only so standalone SQLite and isolate builds never load the PostgreSQL driver.
export type * from './pg-store/contract.ts'
