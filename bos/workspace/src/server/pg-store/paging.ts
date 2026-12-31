import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto'
import { gzipSync } from 'node:zlib'
import type { Item, StoreTransaction } from './contract.ts'
import { integer, type Row, type Session } from './query.ts'
import { itemJson, vnd } from './tenant.ts'

function item(row: Row): Item {
  return {
    kind: String(row.kind), id: String(row.id), sortKey: String(row.sort_key), value: JSON.parse(String(row.value)),
    ...(row.amount_vnd === null ? {} : { money: { amount: BigInt(String(row.amount_vnd)), currency: 'VND' as const } }),
  }
}

function cursors(key: Uint8Array, binding: string[], generation: string, revision: number) {
  const sign = (body: string) => createHmac('sha256', key).update(JSON.stringify([binding, body])).digest('base64url')
  return {
    encode(last: Item) {
      const body = Buffer.from(JSON.stringify([generation, revision, last.sortKey, last.id])).toString('base64url')
      return body + '.' + sign(body)
    },
    decode(cursor: string): [string, string] {
      const [body, signature, extra] = cursor.split('.')
      if (!body || !signature || extra !== undefined || !/^[a-zA-Z0-9_-]{43}$/.test(signature) ||
        !timingSafeEqual(Buffer.from(sign(body)), Buffer.from(signature))) throw new Error('INVALID_CURSOR')
      const [history, at, sortKey, id] = JSON.parse(Buffer.from(body, 'base64url').toString())
      if (history !== generation || at !== revision) throw new Error('STALE_CURSOR')
      return [sortKey, id]
    },
  }
}

const scoped = 'tenant_id=? AND scope=? AND kind=?'
const columns = 'kind,id,sort_key,value,amount_vnd'
export function items(db: Session): StoreTransaction['items'] {
  const { read, write, scope } = db
  return {
    async get(kind, id) {
      const [row] = await read(`SELECT ${columns} FROM agency_os.items WHERE ${scoped} AND id=?`, ...scope, kind, id)
      return row ? item(row) : null
    },
    async put(one) {
      const { kind, id, sortKey, value, money } = one
      if (money && money.currency !== 'VND') throw new Error('INVALID_VND')
      const json = itemJson(value), amount = money ? vnd(money.amount, money.currency, money.minorDigits).toString() : null
      // All changes take the collection lock first. A page observes count, revision and rows together.
      await write(`INSERT INTO agency_os.collections AS collections(tenant_id,scope,kind,history_generation,revision,total)
        VALUES(?,?,?,?,1,0) ON CONFLICT (tenant_id,kind,scope) DO UPDATE SET revision=collections.revision+1`,
        ...scope, kind, randomUUID())
      const inserted = await write(`INSERT INTO agency_os.items(tenant_id,scope,${columns}) VALUES(?,?,?,?,?,?,?)
        ON CONFLICT DO NOTHING RETURNING id`, ...scope, kind, id, sortKey, json, amount)
      if (inserted.length) await write(`UPDATE agency_os.collections SET total=total+1 WHERE ${scoped}`, ...scope, kind)
      else await write(`UPDATE agency_os.items SET sort_key=?,value=?,amount_vnd=? WHERE ${scoped} AND id=?`,
        sortKey, json, amount, ...scope, kind, id)
    },
    async delete(kind, id) {
      await write(`SELECT revision FROM agency_os.collections WHERE ${scoped}${db.lock}`, ...scope, kind)
      const gone = await write(`DELETE FROM agency_os.items WHERE ${scoped} AND id=? RETURNING id`, ...scope, kind, id)
      if (gone.length) await write(`UPDATE agency_os.collections SET total=total-1,revision=revision+1 WHERE ${scoped}`, ...scope, kind)
      return !!gone.length
    },
    async page({ kind, order = 'asc', limit = 50, cursor }) {
      if (!Number.isInteger(limit) || limit < 1 || limit > 250 || (order !== 'asc' && order !== 'desc')) throw new Error('INVALID_PAGE')
      const [state] = await read(`SELECT history_generation,revision,total FROM agency_os.collections WHERE ${scoped}${db.share}`,
        ...scope, kind)
      const historyGeneration = String(state?.history_generation ?? ''), revision = integer(state?.revision ?? 0)
      const token = cursors(db.cursorKey, [...scope, kind, order], historyGeneration, revision)
      const after = cursor === undefined ? [] : token.decode(cursor)
      const where = after.length ? ` AND (sort_key,id) ${order === 'asc' ? '>' : '<'} (?,?)` : ''
      const orderBy = order === 'asc' ? 'sort_key,id' : 'sort_key DESC,id DESC'
      const rows = state ? (await read(`SELECT ${columns} FROM agency_os.items WHERE ${scoped}${where}
        ORDER BY ${orderBy} LIMIT ?`, ...scope, kind, ...after, limit + 1)).map(item) : []
      const nextCursor = rows.length > limit ? token.encode(rows[limit - 1]!) : null
      return { rows: rows.slice(0, limit), nextCursor, total: integer(state?.total ?? 0), revision, historyGeneration }
    },
    async bootSummary() {
      const rows = await read('SELECT kind,total FROM agency_os.collections WHERE tenant_id=? AND scope=? AND total>0 ORDER BY kind', ...scope)
      const summary = { counts: Object.fromEntries(rows.map(r => [String(r.kind), integer(r.total)])) }
      if (gzipSync(JSON.stringify(summary)).length >= 16384) throw new Error('BOOT_SUMMARY_TOO_LARGE')
      return summary
    },
  }
}
