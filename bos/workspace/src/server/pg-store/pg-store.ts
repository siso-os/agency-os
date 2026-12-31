import type { Pool } from 'pg'
import type { Store, StoreFencing, StoreOptions } from './contract.ts'
import { runtimeCheck } from './migrate.ts'
import { session, type Query } from './query.ts'
import { assertStoreTenantWall, type ScopedStoreContext } from './tenant.ts'
import { operations } from './transaction.ts'

/** The host owns the pool and a stable random cursor signing key. No migration or
 * alternate backend is attempted when the connection or its permissions fail. */
export function pgStore(pool: Pool, cursorKey: Uint8Array, options?: StoreOptions): Store {
  const fencing: StoreFencing = options?.fencing ?? 'agency_os'
  if (fencing !== 'agency_os' && fencing !== 'bedrock') throw new Error('INVALID_FENCING')
  return {
    async transaction(context, work) {
      const request: ScopedStoreContext = { ...(context as ScopedStoreContext) }
      if (request.wall) assertStoreTenantWall(request, request.readonly ? 'READ' : 'WRITE')
      const client = await pool.connect()
      let discard = false
      try {
        await client.query(request.readonly ? 'BEGIN TRANSACTION READ ONLY ISOLATION LEVEL REPEATABLE READ' : 'BEGIN')
        await client.query('SET LOCAL search_path = agency_os')
        if (request.tenantId) {
          await client.query("SELECT pg_catalog.set_config('app.tenant_id', $1, true)", [request.tenantId])
        }
        if (!request.readonly) {
          if (!Number.isSafeInteger(request.writerEpoch) || request.writerEpoch <= 0 || !request.releaseId) {
            throw new Error('INVALID_STORE_CONTEXT')
          }
          await client.query(
            "SELECT pg_catalog.set_config('bedrock.writer_epoch', $1, true), pg_catalog.set_config('bedrock.release_id', $2, true)",
            [String(request.writerEpoch), request.releaseId],
          )
        }
        const role = await client.query(runtimeCheck + " AND current_user = r.rolname AND session_user = r.rolname")
        if (!role.rows[0]?.safe) throw new Error('UNSAFE_RUNTIME_GRANTS')
        const query: Query = async (sql, ...args) => {
          let i = 0
          return (await client.query(sql.replaceAll('?', () => '$' + ++i), args)).rows
        }
        const tx = session(query, request, cursorKey, true)
        const execute = async () => work(await operations(tx.db, request, fencing))
        const result = await execute().finally(tx.end)
        const commit = await client.query('COMMIT')
        if (commit.command !== 'COMMIT') throw new Error('TRANSACTION_ABORTED')
        return result
      } catch (error) {
        try { await client.query('ROLLBACK') } catch { discard = true }
        throw error
      } finally { client.release(discard) }
    },
  }
}
