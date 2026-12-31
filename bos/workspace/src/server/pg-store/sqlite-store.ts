import type { Run, Store } from '../sql.ts'
import { migrations } from './schema.ts'
import { session } from './query.ts'
import { operations } from './transaction.ts'

// The existing Run binding owns a dedicated SQLite connection. Namespaced tables
// can coexist with the legacy sqlKeep tables, whose schema and callers stay intact.
const sqlite = (sql: string) => sql.replaceAll('agency_os.', 'aos_')
  .replaceAll('COLLATE "C"', 'COLLATE BINARY').replaceAll('bytea', 'BLOB')

/** Explicit installation only. No schema work is performed when opening a probe. */
export function prepareSqlite(run: Run, releaseId: string) {
  run('BEGIN IMMEDIATE')
  try {
    for (const step of migrations) for (const sql of sqlite(step.sql).split(';')) {
      if (sql.trim()) run(sql.replace('CREATE TABLE ', 'CREATE TABLE IF NOT EXISTS ')
        .replace('CREATE INDEX ', 'CREATE INDEX IF NOT EXISTS aos_'))
    }
    run('INSERT INTO aos_writer_control VALUES (1, 1, ?, 1) ON CONFLICT DO NOTHING', releaseId)
    run('COMMIT')
  } catch (error) { run('ROLLBACK'); throw error }
}

export function sqliteStore(run: Run, cursorKey: Uint8Array): Store {
  // BEGIN/COMMIT span the awaited work. Lines.whole is synchronous and cannot do this.
  let pending = Promise.resolve()
  return {
    async transaction(context, work) {
      const request = { ...context }
      const execute = async () => {
        const tx = session(async (sql, ...args) => [...run(sqlite(sql), ...args)], request, cursorKey, false)
        run(request.readonly ? 'BEGIN' : 'BEGIN IMMEDIATE')
        try {
          const result = await work(await operations(tx.db, request))
          run('COMMIT')
          return result
        } catch (error) { run('ROLLBACK'); throw error }
        finally { tx.end() }
      }
      const result = pending.then(execute)
      pending = result.then(() => {}, () => {})
      return result
    },
  }
}
