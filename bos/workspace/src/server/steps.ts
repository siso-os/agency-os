// origin: siso build. How the store of an older business becomes the one this code knows: a number in the store says how far it is, and
// each step here takes it one further. Only ever forward, one after the other, all in the transaction that opens it. A step that was sent
// out is never changed: what comes next is a new one at the end. The file on a computer and the database online take the same steps.
import { FIXED, IN_ROW, tieAll, type Words } from './chain.ts'
import { layDays } from './days.ts'
import type { Run } from './sql.ts'

export interface Step { /** What it brings, for whoever reads the list. */ what: string; /** It only lays tables that may be there already. */ lays?: true; run(run: Run, words: Words): void }
export const STEPS: Step[] = [
  { what: 'every entry of the log is tied to the one before it', run(run, words) {
    for (const column of ['salt', 'seal', 'hash']) run(`ALTER TABLE log ADD COLUMN ${column} TEXT`)
    tieAll(run, words)
  } },
  { what: 'what runs by itself writes a line for every run', lays: true, run(run) {
    run('CREATE TABLE IF NOT EXISTS job (id TEXT PRIMARY KEY, lease INTEGER NOT NULL DEFAULT 0, holder TEXT, value TEXT) WITHOUT ROWID')
    run('CREATE TABLE IF NOT EXISTS ran (n INTEGER PRIMARY KEY, job TEXT NOT NULL, at INTEGER NOT NULL, since INTEGER NOT NULL, took INTEGER NOT NULL, ok INTEGER NOT NULL, did INTEGER NOT NULL, many INTEGER NOT NULL, why TEXT NOT NULL)')
    run('CREATE INDEX IF NOT EXISTS ran_job ON ran (job, n)')
  } },
  { what: 'one way out for every message', lays: true, run(run) {
    run('CREATE TABLE IF NOT EXISTS out (id TEXT PRIMARY KEY, once TEXT NOT NULL UNIQUE, way TEXT NOT NULL, dest TEXT NOT NULL, kind TEXT NOT NULL, about TEXT NOT NULL, body TEXT NOT NULL, by TEXT NOT NULL, alone INTEGER NOT NULL, at INTEGER NOT NULL, until INTEGER NOT NULL, state TEXT NOT NULL, next INTEGER, lease INTEGER NOT NULL DEFAULT 0, holder TEXT, called INTEGER, doubt INTEGER, tries INTEGER NOT NULL DEFAULT 0, ended INTEGER, ref TEXT, why TEXT) WITHOUT ROWID')
    run('CREATE INDEX IF NOT EXISTS out_next ON out (state, next)')
    run('CREATE TABLE IF NOT EXISTS out_to (way TEXT NOT NULL, dest TEXT NOT NULL, key TEXT NOT NULL UNIQUE, stop INTEGER, at INTEGER NOT NULL, PRIMARY KEY (way, dest)) WITHOUT ROWID')
    run('CREATE TABLE IF NOT EXISTS out_rules (key TEXT PRIMARY KEY, value TEXT NOT NULL) WITHOUT ROWID')
  } },
  { what: 'reserve outbound work and remember confirmed card postings and till receipts', lays: true, run(run) {
    run("CREATE TABLE IF NOT EXISTS effect (id TEXT PRIMARY KEY, digest TEXT NOT NULL, actor TEXT NOT NULL, expires INTEGER NOT NULL, state TEXT NOT NULL DEFAULT 'ready', refund TEXT, capture TEXT, amount INTEGER, currency TEXT, ref TEXT UNIQUE) WITHOUT ROWID")
    run('CREATE INDEX IF NOT EXISTS effect_capture ON effect (capture)')
    run('CREATE UNIQUE INDEX IF NOT EXISTS effect_refund ON effect (refund, capture)')
    run('CREATE TABLE IF NOT EXISTS refund_posting (effect TEXT PRIMARY KEY, currency TEXT NOT NULL, debit INTEGER NOT NULL, credit INTEGER NOT NULL, CHECK(debit = credit AND debit > 0)) WITHOUT ROWID')
    run("INSERT OR IGNORE INTO about(key,value) VALUES('installation',lower(hex(randomblob(16))))")
    run('CREATE TABLE IF NOT EXISTS till_receipt (id TEXT PRIMARY KEY, principal TEXT NOT NULL, fingerprint TEXT NOT NULL, receipt TEXT NOT NULL) WITHOUT ROWID')
  } },
  { what: 'index waiting cases and remember incoming replies across restarts', lays: true, run(run) {
    run('CREATE TABLE IF NOT EXISTS case_event (eventId TEXT, topic TEXT, occurred INTEGER NOT NULL, PRIMARY KEY(eventId,topic)) WITHOUT ROWID')
    run('CREATE INDEX IF NOT EXISTS case_inbox ON case_event(topic,occurred)')
    run('CREATE TABLE IF NOT EXISTS case_wait (caseId TEXT, runId TEXT, jobId TEXT, stepPath TEXT, generation INTEGER, topic TEXT, since INTEGER NOT NULL, until INTEGER NOT NULL, PRIMARY KEY(caseId,runId,jobId,stepPath,generation,topic)) WITHOUT ROWID')
    run('CREATE INDEX IF NOT EXISTS case_topic ON case_wait(topic)')
    run('CREATE INDEX IF NOT EXISTS case_run ON case_wait(runId)')
    run('CREATE INDEX IF NOT EXISTS case_due ON case_wait(until)')
  } },
  { what: 'the days somebody was in the app, for themselves', lays: true, run(run) { layDays(run) } },
]
/** How far a store is: 0 is one from before there were steps, or a new one. */
export function versionOf(run: Run): number {
  for (const _ of run("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'about'")) for (const row of run("SELECT value FROM about WHERE key = 'version'")) return Number(row.value)
  return 0
}
/** Said before anything of a newer store is touched. */
export function mustKnow(run: Run, steps = STEPS): number {
  const at = versionOf(run)
  if (at > steps.length) throw new Error(`This business was last opened by a newer version of the workspace (its data is at step ${at}, this version knows ${steps.length}). Nothing was changed. Update this workspace, then open it again.`)
  return at
}
/** To be run in one transaction, over tables that are there (`TABLES`). */
export function raise(run: Run, words: Words = IN_ROW, steps = STEPS): { from: number; to: number } {
  const from = mustKnow(run, steps)
  run('CREATE TABLE IF NOT EXISTS about (key TEXT PRIMARY KEY, value TEXT NOT NULL) WITHOUT ROWID')
  // A copy of an online business holds what is the business's, and not the tables a machine keeps for its own jobs: they are laid again.
  steps.forEach((step, at) => { if (at >= from || step.lays) step.run(run, words) })
  if (from !== steps.length) run("INSERT OR REPLACE INTO about (key, value) VALUES ('version', ?)", String(steps.length))
  for (const one of FIXED) run(one)
  return { from, to: steps.length }
}
// What a store beside this one needs of the log: it is handed this whole file (`siso online`).
export { ERASED, FIXED, checkLog, entries, eraseLog, tieAll, writeLog } from './chain.ts'
export { eraseWith } from './erase-store.ts'
