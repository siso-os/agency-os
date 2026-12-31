// origin: siso build. The log, each entry tied to the one before it. An entry has two hashes: `seal` over what it says (who, what, before
// and after, with a salt), and `hash` over the hash before it, its number, its kind, its hour and its seal. So what an entry says can be
// erased for good while the chain still holds, and the erasing is an entry itself, which names the new seal of each one it touched.
// It shows what was changed by hand. Whoever has the file and this code can tie a whole new chain: keep `head` somewhere else to see that.
import { createHash, randomBytes } from 'node:crypto'
import type { Run } from './sql.ts'

/** An entry as its words stand in the store. */
export interface Entry { n: number; id: string; kind: string; item: string; who: string; at: number; was: string | null; now: string | null }
/** How a store keeps the words of an entry: in its row, or cut in parts beside it. */
export interface Words { read(value: unknown): string | null; keep(n: number, side: 'was' | 'now', words: string | null): string | null }
export const IN_ROW: Words = { read: (value) => (typeof value === 'string' ? value : null), keep: (_n, _side, words) => words }
/** The kind of the entry that says what was erased. No page and no list of changes ever gets it. */
export const ERASED = 'erased'
/** One page of a log that is walked through. */
const MANY = 500

const sha = (...parts: unknown[]) => createHash('sha256').update(JSON.stringify(parts)).digest('base64url')
const sealOf = (salt: string, { id, item, who, was, now }: Entry) => sha(salt, id, item, who, was, now)
const hashOf = (before: string, { n, kind, at }: Entry, seal: string) => sha(before, n, kind, at, seal)
const newSalt = () => randomBytes(16).toString('base64url')
const entryOf = (row: Record<string, unknown>, words: Words): Entry => ({ n: Number(row.n), id: String(row.id), kind: String(row.kind), item: String(row.item), who: String(row.who), at: Number(row.at), was: words.read(row.was), now: words.read(row.now) })
const pageAfter = (run: Run, n: number) => [...run('SELECT * FROM log WHERE n > ? ORDER BY n LIMIT ?', n, MANY)]
function* walk(run: Run, from = -1) { for (let n = from; ;) { const page = pageAfter(run, n); yield* page; if (page.length < MANY) return; n = Number(page.at(-1)!.n) } }
const setHead = (run: Run, n: number, hash: string) => { run("INSERT OR REPLACE INTO about (key, value) VALUES ('head', ?)", `${n} ${hash}`) }
const headOf = (run: Run) => { for (const row of run("SELECT value FROM about WHERE key = 'head'")) return String(row.value); return '' }

/** What nobody can do to the log by a slip: change an entry, take one out, or add one that is not tied. Erasing changes only what is said. */
export const FIXED = [
  "CREATE TRIGGER IF NOT EXISTS log_tied BEFORE INSERT ON log WHEN new.hash IS NULL BEGIN SELECT RAISE(ABORT, 'This business was opened by a newer version. Update this one to go on.'); END",
  "CREATE TRIGGER IF NOT EXISTS log_fixed BEFORE UPDATE ON log WHEN old.hash IS NOT NULL AND (new.hash IS NOT old.hash OR new.seal IS NOT old.seal OR new.n <> old.n OR new.kind <> old.kind OR new.at <> old.at OR new.salt IS old.salt) BEGIN SELECT RAISE(ABORT, 'What happened is not edited.'); END",
  "CREATE TRIGGER IF NOT EXISTS log_stays BEFORE DELETE ON log BEGIN SELECT RAISE(ABORT, 'What happened is not taken out.'); END",
]

/** Writes entries at the end of the chain, inside the transaction of the change they tell of. */
export function writeLog(run: Run, entries: Entry[], words: Words = IN_ROW): void {
  if (!entries.length) return
  let before = ''
  for (const row of run('SELECT hash FROM log ORDER BY n DESC LIMIT 1')) before = String(row.hash)
  for (const one of entries) {
    const salt = newSalt(), seal = sealOf(salt, one), hash = hashOf(before, one, seal)
    run('INSERT INTO log (n, id, kind, item, who, at, was, now, salt, seal, hash) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', one.n, one.id, one.kind, one.item, one.who, one.at, words.keep(one.n, 'was', one.was), words.keep(one.n, 'now', one.now), salt, seal, hash)
    before = hash
  }
  setHead(run, entries.at(-1)!.n, before)
}
/** Ties a log that was written before there was a chain. What it says is taken as it stands today. */
export function tieAll(run: Run, words: Words = IN_ROW): void {
  let before = '', last = 0
  for (const row of walk(run)) {
    const one = entryOf(row, words), salt = newSalt(), seal = sealOf(salt, one)
    before = hashOf(before, one, seal); last = one.n
    run('UPDATE log SET salt = ?, seal = ?, hash = ? WHERE n = ?', salt, seal, before, one.n)
  }
  if (last) setHead(run, last, before)
}

/** `clean` gives an entry as it may stay, or null when nothing of it has to go. Whatever is touched gets a new salt, so its old seal says
 *  nothing about what stood there. Gives the new seals, for the entry that tells of it. */
export function eraseLog(run: Run, clean: (one: Entry) => Entry | null, words: Words = IN_ROW, /** Those that change, when they were looked for before (`forget.ts`). */ found?: Entry[]): Record<string, string> {
  const seals: Record<string, string> = {}
  for (const one of found ?? cleaned(run, clean, words)) {
    const salt = newSalt()
    seals[one.n] = sealOf(salt, one)
    run('UPDATE log SET id = ?, item = ?, who = ?, was = ?, now = ?, salt = ? WHERE n = ?', one.id, one.item, one.who, words.keep(one.n, 'was', one.was), words.keep(one.n, 'now', one.now), salt, one.n)
  }
  return seals
}
function* cleaned(run: Run, clean: (one: Entry) => Entry | null, words: Words): Generator<Entry> { for (const row of walk(run)) { const one = row.kind === ERASED ? null : clean(entryOf(row, words)); if (one) yield one } }
/** What was said after `n`, the erasings among it. */
export function* since(run: Run, n: number, words: Words = IN_ROW): Generator<Entry> { for (const row of walk(run, n)) yield entryOf(row, words) }
/** Everything that was ever said, oldest first. */
export function* entries(run: Run, words: Words = IN_ROW): Generator<Entry> { for (const row of walk(run)) if (row.kind !== ERASED) yield entryOf(row, words) }

export interface LogCheck { ok: boolean; /** So many entries. */ many: number; /** The last hash: written down elsewhere, it shows a chain that was tied anew. */ head: string
  /** The first entry that does not fit: it says something else than it did (`changed`), others are gone from before it (`missing`), or from after it (`cut`). */
  wrong?: { n: number; at: number; by: string; of: string; item: string; why: 'changed' | 'missing' | 'cut' } }
/** Reads the whole log and names the first entry that does not fit. It rests between pages, so a server goes on answering. */
export async function checkLog(run: Run, words: Words = IN_ROW): Promise<LogCheck> {
  let before = '', last: Entry | undefined, many = 0, wrong: LogCheck['wrong']
  const said = new Map<number, { seal: string; one: Entry }>(), seals = new Map<number, string>()
  const name = ({ n, at, who, kind, item }: Entry, why: 'changed' | 'missing' | 'cut') => ({ n, at, by: who, of: kind, item, why })
  read: for (let n = -1; ;) {
    const page = pageAfter(run, n)
    for (const row of page) {
      const one = entryOf(row, words), seal = String(row.seal)
      if (hashOf(before, one, seal) !== row.hash) { wrong = name(one, one.n !== (last?.n ?? 0) + 1 ? 'missing' : 'changed'); break read }
      const now = sealOf(String(row.salt), one)
      if (now !== seal) said.set(one.n, { seal: now, one })
      if (one.kind === ERASED && now === seal) for (const [at, seal] of Object.entries((JSON.parse(one.now ?? '{}') as { seals?: Record<string, string> }).seals ?? {})) seals.set(Number(at), seal)
      before = String(row.hash); last = one; many += 1
    }
    if (page.length < MANY) break
    n = Number(page.at(-1)!.n); await new Promise((done) => { setTimeout(done) })
  }
  // One that says something else than its first seal was erased, and an entry says so, or it was changed by hand.
  for (const [n, { seal, one }] of said) if (seals.get(n) !== seal && (!wrong || n < wrong.n)) { wrong = name(one, 'changed'); break }
  if (!wrong && headOf(run) !== (last ? `${last.n} ${before}` : '')) wrong = last ? name(last, 'cut') : { n: 0, at: 0, by: '', of: '', item: '', why: 'cut' }
  return { ok: !wrong, many, head: before, ...(wrong ? { wrong } : {}) }
}
