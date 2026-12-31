import type { Run } from '../sql.ts'
import { assertStoreTenantWall, type ScopedStoreContext } from './tenant.ts'

export type Row = Record<string, unknown>
export type Params = Parameters<Run> extends [string, ...infer Values] ? Values : never
export type Query = (sql: string, ...values: Params) => Promise<Row[]>
export interface Session {
  read: Query
  write: Query
  scope: [string, string]
  lock: ' FOR UPDATE' | ''
  share: ' FOR SHARE' | ''
  clock: string
  cursorKey: Uint8Array
}

export function integer(value: unknown) {
  const n = Number(value)
  if (!Number.isSafeInteger(n)) throw new Error('UNSAFE_INTEGER')
  return n
}

export function session(query: Query, context: ScopedStoreContext, cursorKey: Uint8Array, pg: boolean) {
  if (context.wall) assertStoreTenantWall(context, context.readonly ? 'READ' : 'WRITE')
  if (!context.tenantId || !context.scope || cursorKey.length < 32) throw new Error('INVALID_STORE_CONTEXT')
  assertStoreTenantWall(context, context.readonly ? 'READ' : 'WRITE')
  let active = true
  const read: Query = async (sql, ...args) => {
    if (!active) throw new Error('TRANSACTION_ENDED')
    assertStoreTenantWall(context, 'READ')
    return query(sql, ...args)
  }
  const write: Query = context.readonly
    ? async () => { throw new Error('READ_ONLY_PROBE_REJECTED') }
    : async (sql, ...args) => {
      if (!active) throw new Error('TRANSACTION_ENDED')
      assertStoreTenantWall(context, 'WRITE')
      return query(sql, ...args)
    }
  const db: Session = {
    read, write, scope: [context.tenantId, context.scope], cursorKey,
    lock: pg && !context.readonly ? ' FOR UPDATE' : '',
    share: pg && !context.readonly ? ' FOR SHARE' : '',
    clock: pg ? 'floor(extract(epoch from clock_timestamp()) * 1000)::bigint' : "CAST(unixepoch('subsec') * 1000 AS INTEGER)",
  }
  return { db, end() { active = false } }
}
