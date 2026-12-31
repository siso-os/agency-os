import type { StoreContext, StoreFencing, StoreTransaction } from './contract.ts'
import { audit } from './audit.ts'
import { admit, jobs, writerControl } from './control.ts'
import { items } from './paging.ts'
import { integer, type Session } from './query.ts'

const scoped = 'tenant_id=? AND scope=?'
export async function operations(db: Session, context: StoreContext, fencing: StoreFencing = 'agency_os'): Promise<StoreTransaction> {
  const { read, write, scope } = db
  const { writerEpoch } = await admit(db, context, fencing)
  async function replay(id: string, digest: string) {
    const [row] = await read(`SELECT digest,result FROM agency_os.effects WHERE ${scoped} AND id=?`, ...scope, id)
    if (row && row.digest !== digest) throw new Error('EFFECT_CONFLICT')
    return row?.result == null ? null : String(row.result)
  }
  return {
    writerControl: { read: () => writerControl(db, fencing) },
    items: items(db), audit: audit(db), jobs: jobs(db, writerEpoch),
    approvals: {
      async issue(id, revision) {
        await write('INSERT INTO agency_os.approvals(tenant_id,scope,id,revision) VALUES(?,?,?,?)', ...scope, id, integer(revision))
      },
      async consume(id, revision) {
        const rows = await write(`UPDATE agency_os.approvals SET consumed=1
          WHERE ${scoped} AND id=? AND revision=? AND consumed=0 RETURNING id`, ...scope, id, integer(revision))
        if (!rows.length) throw new Error('APPROVAL_STALE')
      },
    },
    effects: {
      async intent(id, digest) {
        const rows = await write(`INSERT INTO agency_os.effects(tenant_id,scope,id,digest) VALUES(?,?,?,?)
          ON CONFLICT DO NOTHING RETURNING id`, ...scope, id, digest)
        return { created: !!rows.length, result: rows.length ? null : await replay(id, digest) }
      },
      async finish(id, digest, result) {
        const rows = await write(`UPDATE agency_os.effects SET result=?
          WHERE ${scoped} AND id=? AND digest=? AND result IS NULL RETURNING id`, result, ...scope, id, digest)
        if (!rows.length && await replay(id, digest) !== result) throw new Error('EFFECT_CONFLICT')
      },
      replay,
    },
    files: {
      async put({ fileId, n, type, bytes }) {
        await write(`INSERT INTO agency_os.pieces(tenant_id,scope,file_id,n,type,bytes) VALUES(?,?,?,?,?,?)
          ON CONFLICT (tenant_id,scope,file_id,n) DO UPDATE SET type=excluded.type,bytes=excluded.bytes`,
          ...scope, fileId, integer(n), type, bytes)
      },
      async get(fileId, n) {
        const [row] = await read(`SELECT type,bytes FROM agency_os.pieces WHERE ${scoped} AND file_id=? AND n=?`, ...scope, fileId, n)
        return row ? { fileId, n, type: String(row.type), bytes: new Uint8Array(row.bytes as Uint8Array) } : null
      },
      async remove(fileId) { await write(`DELETE FROM agency_os.pieces WHERE ${scoped} AND file_id=?`, ...scope, fileId) },
    },
    checkpoints: {
      async put(name, value) {
        await write(`INSERT INTO agency_os.checkpoints(tenant_id,scope,name,value) VALUES(?,?,?,?)
          ON CONFLICT (tenant_id,scope,name) DO UPDATE SET value=excluded.value`, ...scope, name, value)
      },
      async get(name) {
        const [row] = await read(`SELECT value FROM agency_os.checkpoints WHERE ${scoped} AND name=?`, ...scope, name)
        return row ? String(row.value) : null
      },
    },
  }
}
