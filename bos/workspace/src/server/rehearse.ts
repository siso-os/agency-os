/// <reference types="node" />
// origin: siso build. A copy nobody has opened is a hope. Once a week the server makes one, opens it in an empty place as if all else were
// lost, counts everything in it and compares it with the business, and throws it away. What came of it stands in Settings, Data.
import { createHash } from 'node:crypto'
import { mkdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import type { LogCheck } from './chain.ts'
import { safely } from './say.ts'
import type { Keep, Run } from './sql.ts'

export interface Tried { at: number; ok: boolean; things: number; files: number; changes: number; /** What was not the same, in words. */ why?: string }
const DAY = 86_400_000

const one = (run: Run, sql: string) => { for (const row of run(sql)) return Object.values(row).map(String).join('/'); return '' }
/** Written out whole, so nothing is ever put into a line of SQL. */
const HOW_MANY = {
  items: 'SELECT COUNT(*) FROM items',
  log: 'SELECT COUNT(*) FROM log',
  files: 'SELECT COUNT(*) FROM files',
  secrets: 'SELECT COUNT(*) FROM secrets',
  approval_proposal: 'SELECT COUNT(*) FROM approval_proposal',
  approval_decision: 'SELECT COUNT(*) FROM approval_decision',
  approval_start: 'SELECT COUNT(*) FROM approval_start',
  approval_finish: 'SELECT COUNT(*) FROM approval_finish',
  once: 'SELECT COUNT(*) FROM once',
} as const
/** Everything in a store, counted. The things word for word, the log by its last hash, the files by their number and size. */
export function census(run: Run): Record<string, string> {
  const words = createHash('sha256')
  for (const { kind, id, value } of run('SELECT kind, id, value FROM items ORDER BY kind, id')) words.update(JSON.stringify([kind, id, value]))
  const many = (table: keyof typeof HOW_MANY) => one(run, HOW_MANY[table])
  return { things: many('items'), 'what the things say': words.digest('hex'), changes: many('log'), 'the end of the log': one(run, "SELECT value FROM about WHERE key = 'head'"), files: many('files'), 'the size of the files': one(run, 'SELECT (SELECT COALESCE(SUM(length(bytes)), 0) FROM files) + (SELECT COALESCE(SUM(length(bytes)), 0) FROM pieces)'), 'ways in': many('secrets'), 'every yes': `${many('approval_proposal')}/${many('approval_decision')}/${many('approval_start')}/${many('approval_finish')}`, 'answers given once': many('once') }
}
/** `copy` puts all of it in a new file; `open` opens a folder as a start of the business would. Nothing of either stays behind. */
export async function rehearse(folder: string, run: Run, copy: (file: string) => void, open: (folder: string) => { keep: Keep; run: Run }): Promise<Tried> {
  const place = join(folder, 'rehearsal'), at = Date.now(), had = census(run), counts = { things: Number(had.things), files: Number(had.files), changes: Number(had.changes) }
  let there: { keep: Keep; run: Run } | undefined
  try {
    rmSync(place, { recursive: true, force: true }); mkdirSync(place, { mode: 0o700 })
    copy(join(place, 'business.db'))
    there = open(place)
    const { held } = there.keep.big ? await there.keep.big.allSmall() : await there.keep.all(), got = census(there.run), wrong = Object.keys(had).find((what) => had[what] !== got[what]), log: LogCheck = await there.keep.checkLog()
    if (wrong) throw new Error(`${wrong}: ${had[wrong]} here, ${got[wrong]} in the copy`)
    if (!held.house?.length || !held.person?.length) throw new Error('no business came out of the copy')
    if (!log.ok) throw new Error(`the log does not fit at entry ${log.wrong!.n}`)
    return { at, ok: true, ...counts }
  } catch (error) { return { at, ok: false, ...counts, why: safely(error) } } finally { await there?.keep.close().catch(() => {}); rmSync(place, { recursive: true, force: true }) }
}

export const lastTried = (keep: Keep): Promise<Tried | null> => keep.beside((run) => { for (const { value } of run("SELECT value FROM about WHERE key = 'tried'")) return JSON.parse(String(value)) as Tried; return null })
/** Once a week, in the small hours of the business. After one that went wrong, the next night. One that is a day late waits for no night: the machine may be off then. */
export function isDue(last: Tried | null, begun: number, now: number, hour = new Date(now).getHours()): boolean {
  const next = last ? last.at + (last.ok ? 7 : 1) * DAY - DAY / 4 : begun + DAY / 4
  return now >= next && ((hour >= 2 && hour < 5) || now >= next + DAY)
}
/** Asked whenever the server looks at its clock. Gives what came of it when it was tried just now. */
export function weekly(keep: Keep): (asked?: boolean) => Promise<Tried | null> {
  let last: Tried | null | undefined, begun = 0, going = false
  return async (asked = false) => {
    if (!keep.rehearse || going) return null
    going = true
    try {
      if (last === undefined) { last = await lastTried(keep); begun = (await keep.after(0, 1)).first }
      if (!asked && !isDue(last, begun, Date.now())) return null
      const now = last = await keep.rehearse()
      await keep.beside((run) => { run("INSERT OR REPLACE INTO about (key, value) VALUES ('tried', ?)", JSON.stringify(now)) })
      return now
    } finally { going = false }
  }
}
