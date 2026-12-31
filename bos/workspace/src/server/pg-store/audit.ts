import { createHash, randomBytes } from 'node:crypto'
import { ERASED, type Entry, type LogCheck } from '../chain.ts'
import type { AuditEntry, AuditHead, StoreTransaction } from './contract.ts'
import { integer, type Row, type Session } from './query.ts'

// chain.ts hashes JSON arrays of the original strings. Never parse/re-serialize was/now
// or put them in jsonb. The independent legacy verifier reads our persisted rows in tests.
const hash = (...parts: unknown[]) => createHash('sha256').update(JSON.stringify(parts)).digest('base64url')
const sealOf = (salt: string, e: AuditEntry) => hash(salt, e.id, e.item, e.who, e.was, e.now)
const link = (before: string, e: Entry, seal: string) => hash(before, e.n, e.kind, e.at, seal)
const saltOf = () => randomBytes(16).toString('base64url')
const where = 'tenant_id=? AND scope=?'
const words = (value: unknown) => value === null ? null : String(value)
const entry = (r: Row): Entry => ({
  n: integer(r.n), id: String(r.operation_id), kind: String(r.kind), item: String(r.item),
  who: String(r.who), at: integer(r.at), was: words(r.was), now: words(r.now),
})

export function audit(db: Session): StoreTransaction['audit'] {
  const { read, write, scope } = db
  async function head(lock: boolean): Promise<AuditHead> {
    if (lock) await write(`INSERT INTO agency_os.audit_heads (tenant_id,scope,n,hash) VALUES(?,?,0,'')
      ON CONFLICT DO NOTHING`, ...scope)
    const [row] = await read(`SELECT n,hash FROM agency_os.audit_heads WHERE ${where}${lock ? db.lock : db.share}`, ...scope)
    return { n: integer(row?.n ?? 0), hash: String(row?.hash ?? '') }
  }
  async function append(before: AuditHead, value: AuditEntry) {
    const e = { ...value, n: integer(before.n + 1) }
    if (!e.id || !Number.isSafeInteger(e.at)) throw new Error('INVALID_AUDIT_ENTRY')
    const salt = saltOf(), seal = sealOf(salt, e), hash = link(before.hash, e, seal)
    await write(`INSERT INTO agency_os.audit_log
      (tenant_id,scope,n,operation_id,kind,item,who,at,was,now,salt,seal,hash)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`, ...scope, e.n, e.id, e.kind, e.item, e.who, e.at, e.was, e.now, salt, seal, hash)
    await write(`UPDATE agency_os.audit_heads SET n=?,hash=? WHERE ${where}`, e.n, hash, ...scope)
    return { n: e.n, hash }
  }
  async function* walk() {
    let n = 0
    for (;;) {
      const rows = await read(`SELECT * FROM agency_os.audit_log WHERE ${where} AND n>? ORDER BY n LIMIT 500`, ...scope, n)
      for (const row of rows) { n = integer(row.n); yield row }
      if (rows.length < 500) break
    }
  }
  return {
    async append(value) {
      if (value.kind === ERASED) throw new Error('RESERVED_AUDIT_KIND')
      return append(await head(true), value)
    },
    async erase(id, who, at, clean) {
      const before = await head(true), seals: Record<string, string> = {}
      for await (const row of walk()) {
        if (row.kind === ERASED) continue
        const one = clean(entry(row))
        if (!one) continue
        if (one.n !== integer(row.n) || one.kind !== row.kind || one.at !== integer(row.at)) throw new Error('AUDIT_FIXED')
        const salt = saltOf()
        seals[one.n] = sealOf(salt, one)
        await write(`UPDATE agency_os.audit_log SET operation_id=?,item=?,who=?,was=?,now=?,salt=?
          WHERE ${where} AND n=?`, one.id, one.item, one.who, one.was, one.now, salt, ...scope, one.n)
      }
      return append(before, { id, who, at, kind: ERASED, item: ERASED, was: null, now: JSON.stringify({ seals }) })
    },
    async verify() {
      const expected = await head(false)
      let many = 0, before = '', last: Entry | undefined
      const changed = new Map<number, { one: Entry; seal: string }>(), erased = new Map<number, string>()
      const fail = (one: Entry | undefined, why: 'missing' | 'changed' | 'cut'): LogCheck => ({
        ok: false, many, head: before,
        wrong: { n: one?.n ?? 0, at: one?.at ?? 0, by: one?.who ?? '', of: one?.kind ?? '', item: one?.item ?? '', why },
      })
      for await (const row of walk()) {
        const one = entry(row)
        if (one.n !== many + 1) return fail(one, 'missing')
        if (link(before, one, String(row.seal)) !== row.hash) return fail(one, 'changed')
        const seal = sealOf(String(row.salt), one)
        if (seal !== row.seal) changed.set(one.n, { one, seal })
        else if (one.kind === ERASED) {
          const { seals } = JSON.parse(one.now!) as { seals: Record<string, string> }
          for (const [n, value] of Object.entries(seals)) erased.set(Number(n), value)
        }
        last = one
        before = String(row.hash)
        many++
      }
      for (const [n, value] of changed) if (erased.get(n) !== value.seal) return fail(value.one, 'changed')
      if (expected.n !== many || expected.hash !== before) return fail(last, 'cut')
      return { ok: true, many, head: before }
    },
  }
}
