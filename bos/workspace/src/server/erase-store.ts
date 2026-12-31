// Persist an erasure, including the approval and the new seals, under the caller's transaction.
import { newId, type Deed, type Kind } from '../base/model.ts'
import { slim, same } from '../base/merge.ts'
import { ERASED, IN_ROW, entries, eraseLog, writeLog, since, type Entry, type Words } from './chain.ts'
import type { Here } from './sight.ts'
import type { Run, Written } from './sql.ts'

type Any = Record<string, unknown>
const thing = (one: unknown): one is Any => !!one && typeof one === 'object' && !Array.isArray(one)
export interface Forgotten { gone: number; stays: number; books: number; lines: number; later?: true; files: number; maybe: number }
export interface Ready { upTo: number; step: Omit<Written, 'n'>[]; found: Entry[] }
export interface Eraser {
  plan?(run: Run, upTo: number): Generator<void, Ready>
  concerns?(entry: Entry): boolean
  inspect?(entry: Entry): void
  step(): Ready['step']
  clean(one: Entry): Entry | null
  words(text: string, proposal?: string): string
  files(): string[]
  drawer(key: string, value: string): boolean
  said(): Omit<Forgotten, 'lines'>
  approve?(run: Run): void
  outgoing?(run: Run): void
}
/** Somebody at a customer was taken off the list (`trade/people.ts`): the log, what an agent asked for and the answers given once are read through, and whatever
 *  stands under their name for good (`ids`) is cut out of it. The customer stays, and so does everybody else there. */
export function parting(here: Here, ids: ReadonlySet<string>, by: string, at: number): Eraser {
  const cut = (value: unknown): unknown => (Array.isArray(value) ? value.filter((one) => !(thing(one) && ids.has(String(one.id)))).map(cut) : thing(value) ? Object.fromEntries(Object.entries(value).filter(([key]) => !ids.has(key)).map(([key, one]) => [key, cut(one)])) : value)
  const plain = (words: string | null) => { if (words === null || ![...ids].some((id) => words.includes(id))) return words; try { return JSON.stringify(cut(JSON.parse(words))) } catch { return words } }
  const step = () => here.all('deed').flatMap((one) => { const now = cut(one) as Deed; if (same(one, now)) return []; const { why: _why, ...rest } = now, whole = { ...rest, told: '' }; return [{ id: newId(), of: 'deed' as const, item: one.id, by, at, was: null, now: slim(one, whole).now as Written['now'], whole: whole as Written['whole'] }] })
  return {
    step, words: (words) => plain(words)!, files: () => [], drawer: () => false,
    clean(one) { const was = plain(one.was), now = plain(one.now); return was === one.was && now === one.now ? null : { ...one, was, now } },
    said: () => ({ gone: ids.size, stays: 0, books: 0, files: 0, maybe: 0 }),
  }
}
/** Somebody who applied for a job and whose time here is over, or who asked for it (`hiring/`): what they wrote, their papers, the hour we met them and what was said of
 *  it go, and every line of the log about them says only that there was something. Whoever works here now stays: that is another record. */
export function leaving(here: Here, ids: ReadonlySet<string>, by: string, at: number): Eraser {
  const files = new Set<string>(), gone = new Set([...ids].map((id) => `hopeful/${id}`)), theirs = (on: unknown) => thing(on) && on.of === 'hopeful' && ids.has(String(on.id))
  const see = (kind: string, id: string, side: Any | null) => { if (!side) return; if (kind === 'hopeful' && ids.has(id)) { for (const file of Array.isArray(side.files) ? side.files : []) files.add(String(file)); if (side.day) gone.add(`day/${String(side.day)}`) } else if (kind === 'file' && typeof side.of === 'string' && side.of.startsWith('hopeful/') && ids.has(side.of.slice(8))) files.add(id); else if ((kind === 'notice' || kind === 'remark') && theirs(side.on)) gone.add(`${kind}/${id}`) }
  for (const kind of ['hopeful', 'file', 'notice', 'remark'] as const) for (const one of here.all(kind)) see(kind, one.id, one as never as Any)
  const read = (words: string | null) => (words === null ? null : JSON.parse(words) as Any), whole = () => { for (const id of files) gone.add(`file/${id}`) }
  const blank = (value: unknown): unknown => (Array.isArray(value) ? value.map(blank) : !thing(value) ? value : gone.has(`${String(value.of)}/${String(value.item)}`) ? { ...value, ...('was' in value ? { was: null } : {}), ...('now' in value ? { now: null } : {}), ...('whole' in value ? { whole: null } : {}) } : Object.fromEntries(Object.entries(value).map(([key, one]) => [key, blank(one)])))
  let many = 0
  return {
    inspect: (one) => { if ([...ids].some((id) => one.item === id || `${one.was ?? ''}${one.now ?? ''}`.includes(id))) { see(one.kind, one.item, read(one.was)); see(one.kind, one.item, read(one.now)) } },
    step: () => { whole(); const out = [...gone].flatMap((key) => { const [of, item] = key.split('/') as [Kind, string]; return here.one(of, item) ? [{ id: newId(), of, item, by, at, was: null, now: null, whole: null }] : [] }); many = out.length; return out },
    clean: (one) => (gone.has(`${one.kind}/${one.item}`) ? { ...one, was: null, now: null } : null),
    words: (words) => { if (![...ids].some((id) => words.includes(id))) return words; try { return JSON.stringify(blank(JSON.parse(words))) } catch { return words } },
    files: () => [...files], drawer: () => false, said: () => ({ gone: many, stays: 0, books: 0, files: files.size, maybe: 0 }),
  }

}
/** Where the book of every yes says something in words (`packages/foundation.js`), and the answers that were given once. */
const BESIDE: { table: string; read: string; /** For each column its own line, written out whole. */ keep: Record<string, string> }[] = [
  { table: 'approval_proposal', read: 'SELECT rowid AS line, body, subject FROM approval_proposal', keep: { body: 'UPDATE approval_proposal SET body = ? WHERE rowid = ?', subject: 'UPDATE approval_proposal SET subject = ? WHERE rowid = ?' } },
  { table: 'approval_decision', read: 'SELECT rowid AS line, reason FROM approval_decision', keep: { reason: 'UPDATE approval_decision SET reason = ? WHERE rowid = ?' } },
  { table: 'approval_finish', read: 'SELECT rowid AS line, result FROM approval_finish', keep: { result: 'UPDATE approval_finish SET result = ? WHERE rowid = ?' } },
  { table: 'once', read: 'SELECT key AS line, answer FROM once', keep: { answer: 'UPDATE once SET answer = ? WHERE key = ?' } },
]

export function readyWith(run: Run, how: Eraser): Generator<void, Ready> {
  const upTo = Number([...run('SELECT MAX(n) AS n FROM log')][0]?.n ?? 0)
  return how.plan!(run, upTo)
}
export function stillReady(run: Run, how: Eraser, { upTo }: Ready) {
  for (const one of since(run, upTo)) if (one.kind === ERASED || how.concerns!(one)) return false
  return true
}
export function foreseeWith(run: Run, how: Eraser): Ready {
  const steps = readyWith(run, how)
  for (;;) { const next = steps.next(); if (next.done) return next.value }
}
/** All of it, inside the transaction that is open. `items` and `files` are how this store writes those. Gives the step as it was written. */
export function eraseWith(run: Run, how: Eraser, { at, by, after }: { at: number; by: string; /** The number of the last change. */ after: number }, store: { item(of: string, id: string, value: string | null): void; file(id: string): void; words?: Words }, ready?: Ready): { step: Written[]; lines: number } {
  const words = store.words ?? IN_ROW
  how.approve?.(run)
  if (!ready && how.plan) ready = foreseeWith(run, how)
  if (!ready && how.inspect) for (const one of entries(run, words)) how.inspect(one)
  const step = (ready?.step ?? how.step()).map((one, i): Written => ({ ...one, n: after + i + 1 })), seals = eraseLog(run, (one) => how.clean(one), words, ready?.found)
  const there = (sql: string, ...given: string[]) => [...run(sql, ...given)]
  for (const { table, read, keep } of BESIDE) {
    if (!there("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?", table).length) continue
    // The book refuses to be changed. Its rule is lifted for this, in this transaction, and stands again before it ends.
    const rules = there("SELECT name, sql FROM sqlite_master WHERE type = 'trigger' AND tbl_name = ? AND name LIKE '%_no_update'", table)
    for (const { name } of rules) run(`DROP TRIGGER ${String(name)}`)
    for (const line of there(read)) for (const [column, write] of Object.entries(keep)) { const had = line[column]; if (typeof had !== 'string') continue; const now = how.words(had, column === 'body' ? String(line.subject) : undefined); if (now !== had) run(write, now, line.line as string | number) }
    for (const { sql } of rules) run(String(sql))
  }
  how.outgoing?.(run)
  for (const { key, value } of there('SELECT key, value FROM secrets')) if (how.drawer(String(key), String(value))) run('DELETE FROM secrets WHERE key = ?', String(key))
  for (const id of how.files()) store.file(id)
  for (const { of, item, whole } of step) store.item(of, item, whole && JSON.stringify(whole))
  const text = (value: unknown) => (value === null || value === undefined ? null : JSON.stringify(value))
  writeLog(run, [...step.map(({ n, id, of, item, by, at, was, now }): Entry => ({ n, id, kind: of, item, who: by, at, was: text(was), now: text(now) })), { n: after + step.length + 1, id: newId(), kind: ERASED, item: ERASED, who: by, at, was: null, now: JSON.stringify({ seals }) }], words)
  return { step, lines: Object.keys(seals).length }
}
