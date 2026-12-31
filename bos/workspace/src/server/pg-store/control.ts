import { randomUUID } from 'node:crypto'
import type { Pool } from 'pg'
import type { StoreContext, StoreFencing, StoreOptions, StoreTransaction, WriterControl } from './contract.ts'
import { integer, type Session } from './query.ts'

export async function writerControl(db: Session, fencing: StoreFencing = 'agency_os'): Promise<WriterControl> {
  if (fencing === 'bedrock') {
    const [row] = await db.read(`SELECT writer_epoch,writer FROM public.bedrock_switch_control WHERE singleton=true${db.share}`)
    if (!row) throw new Error('WRITERS_CLOSED')
    const activeRelease = String(row.writer)
    return { activeRelease, writerEpoch: integer(row.writer_epoch), opened: activeRelease !== '' }
  }
  const [row] = await db.read(`SELECT writer_epoch,active_release,opened FROM agency_os.writer_control WHERE singleton=1${db.share}`)
  if (!row) throw new Error('WRITERS_CLOSED')
  return { activeRelease: String(row.active_release), writerEpoch: integer(row.writer_epoch), opened: row.opened === 1 }
}

export async function admit(db: Session, context: StoreContext, fencing: StoreFencing = 'agency_os') {
  const control = await writerControl(db, fencing)
  if (!context.readonly) {
    if (control.writerEpoch !== context.writerEpoch) throw new Error('WRITER_EPOCH_STALE')
    if (!control.opened) throw new Error('WRITERS_CLOSED')
    if (control.activeRelease !== context.releaseId) throw new Error('WRITER_EPOCH_STALE')
  }
  return control
}

// Installer connection only. UPDATE waits for all admitted writers to commit or roll back.
// Both closing and reopening invalidate every outstanding lease.
export async function advanceWriters(
  installer: Pool,
  expectedEpoch: number,
  releaseId: string,
  opened: boolean,
  options?: StoreOptions,
) {
  if (options?.fencing === 'bedrock') throw new Error('BEDROCK_CONTROL_READ_ONLY')
  if (!releaseId) throw new Error('INVALID_RELEASE')
  const result = await installer.query(`UPDATE agency_os.writer_control
    SET writer_epoch=writer_epoch+1, active_release=$1, opened=$2
    WHERE singleton=1 AND writer_epoch=$3 RETURNING writer_epoch`, [releaseId, Number(opened), expectedEpoch])
  if (!result.rowCount) throw new Error('WRITER_EPOCH_STALE')
  return integer(result.rows[0].writer_epoch)
}

export function jobs(db: Session, epoch: number): StoreTransaction['jobs'] {
  const { write, scope, clock } = db
  return {
    async claim(id, durationMs) {
      if (!Number.isSafeInteger(durationMs) || durationMs < 1) throw new Error('INVALID_LEASE')
      const leaseToken = randomUUID()
      const [row] = await write(`INSERT INTO agency_os.jobs AS current_job
        (tenant_id,scope,id,writer_epoch,lease_token,expires_at) VALUES(?,?,?,?,?,${clock}+?)
        ON CONFLICT (tenant_id,scope,id) DO UPDATE SET writer_epoch=excluded.writer_epoch,
          lease_token=excluded.lease_token, expires_at=excluded.expires_at
        WHERE current_job.completed=0 AND (current_job.writer_epoch<>excluded.writer_epoch OR current_job.expires_at<=${clock})
        RETURNING expires_at`, ...scope, id, epoch, leaseToken, durationMs)
      return row ? { id, writerEpoch: epoch, leaseToken, expiresAt: integer(row.expires_at) } : null
    },
    async complete(lease) {
      const rows = await write(`UPDATE agency_os.jobs SET completed=1 WHERE tenant_id=? AND scope=? AND id=?
        AND writer_epoch=? AND writer_epoch=? AND lease_token=? AND completed=0 AND expires_at>${clock} RETURNING id`,
        ...scope, lease.id, epoch, lease.writerEpoch, lease.leaseToken)
      if (!rows.length) throw new Error('LEASE_LOST')
    },
  }
}
