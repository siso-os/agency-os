// origin: siso build. Bringing a business in on this computer: opens the store, does it, and closes it again. The app is stopped meanwhile, because it
// keeps a part of the business in its memory and would write over what came.
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { sqliteKeep } from '../server/keep.ts'
import type { Run } from '../server/sql.ts'
import { bring, type How, type Report } from './move.ts'

/** Somebody else who has the file open is noticed here, and not by the customers. */
export function alone(folder: string): void {
  const file = join(folder, 'business.db'); if (!existsSync(file)) throw new Error(`Nothing is kept in ${folder} yet. Start the app once first.`)
  const base = new DatabaseSync(file)
  try { base.exec('PRAGMA journal_mode = DELETE') } catch { throw new Error('The app is running. Stop it first: nothing was changed.') } finally { base.close() }
}
/** Looks and writes nothing: the file is opened to be read only, so this may be done while everybody works. */
export function look<T>(folder: string, work: (run: Run) => T): T {
  const file = join(folder, 'business.db'); if (!existsSync(file)) throw new Error(`Nothing is kept in ${folder} yet. Start the app once first.`)
  const base = new DatabaseSync(file, { readOnly: true }), run: Run = (sql, ...given) => (/^SELECT kind, (id, )?value/.test(sql) ? base.prepare(sql).iterate(...given) : base.prepare(sql).all(...given)) as Iterable<Record<string, unknown>>
  try { base.exec('PRAGMA busy_timeout = 5000; BEGIN'); return work(run) } finally { base.close() }
}
export async function change<T>(folder: string, work: (run: Run) => T): Promise<T> { alone(folder); const keep = sqliteKeep(folder); try { return await keep.beside(work) } finally { await keep.close() } }
export const moveIn = async (folder: string, file: string, how: How = {}): Promise<Report> => (how.dry ? look(folder, (run) => bring(run, file, how)) : change(folder, (run) => bring(run, file, how)))
