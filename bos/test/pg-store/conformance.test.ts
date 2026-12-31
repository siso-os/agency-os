import { DatabaseSync } from 'node:sqlite'
import { afterAll, beforeAll, describe, vi } from 'vitest'
import type { Run } from '../../workspace/src/server/sql.ts'
import { prepareSqlite, sqliteStore } from '../../workspace/src/server/pg-store/sqlite-store.ts'
import { cluster, key, release, type Cluster } from './cluster.ts'
import { conformance } from './conformance.ts'

// Replay the same salt sequence through the reference and both stores. Production
// code takes no caller-supplied salt and uses a fresh 16 bytes on each write.
const salts = vi.hoisted(() => ({ n: 0 }))
vi.mock('node:crypto', async importOriginal => {
  const crypto = await importOriginal<typeof import('node:crypto')>()
  return { ...crypto, randomBytes: (size: number) => size === 16 ? Buffer.alloc(16, ++salts.n) : crypto.randomBytes(size) }
})
const resetSalts = () => { salts.n = 0 }

describe('SQLite Run', () => {
  const db = new DatabaseSync(':memory:')
  const run: Run = (sql, ...args) => db.prepare(sql).all(...args)
  const store = sqliteStore(run, key)
  beforeAll(() => prepareSqlite(run, release))
  afterAll(() => db.close())
  conformance(() => store, resetSalts)
})

describe('PostgreSQL 16', () => {
  let pg: Cluster
  beforeAll(async () => { pg = await cluster() })
  afterAll(async () => { await pg?.close() })
  conformance(() => pg.store, resetSalts)
})
