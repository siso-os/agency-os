import { DatabaseSync } from 'node:sqlite'
import { setTimeout as delay } from 'node:timers/promises'
import { expect, it } from 'vitest'
import type { Item, Run, Store, StoreTransaction } from '../../workspace/src/server/sql.ts'
import { checkLog, eraseLog, writeLog, type Entry } from '../../workspace/src/server/chain.ts'
import { probe, writer } from './cluster.ts'

export const change = { id: 'post-1', kind: 'invoice', item: 'one', who: 'operator', at: 1760000000000,
  was: null, now: '{ "note": "đã nhận", "amount": 10000000000 }' }
export const invoice: Item = { id: 'one', sortKey: '2026', kind: 'invoice', value: { paid: false },
  money: { amount: 10_000_000_000n, currency: 'VND' } }
const clean = (e: Entry) => e.n === 1 ? { ...e, who: 'erased', was: null, now: null } : null

export function conformance(store: () => Store, resetSalts: () => void) {
  const write = <T>(work: (tx: StoreTransaction) => Promise<T>) => store().transaction(writer, work)
  const read = <T>(work: (tx: StoreTransaction) => Promise<T>) => store().transaction(probe, work)

  it('rolls back item, audit head, log and approval together on a mid-flight throw', async () => {
    await write(tx => tx.approvals.issue('approve', 7))
    await expect(write(tx => tx.approvals.consume('approve', 6))).rejects.toThrow('APPROVAL_STALE')
    await expect(write(async tx => {
      await tx.approvals.consume('approve', 7)
      await tx.items.put(invoice)
      await tx.audit.append(change)
      throw new Error('abort')
    })).rejects.toThrow('abort')
    expect(await read(tx => tx.items.get('invoice', 'one'))).toBeNull()
    expect(await read(tx => tx.audit.verify())).toEqual({ ok: true, many: 0, head: '' })
    const attempts = await Promise.allSettled([1, 2].map(() => write(tx => tx.approvals.consume('approve', 7))))
    expect(attempts.filter(t => t.status === 'fulfilled')).toHaveLength(1)
  })

  it('matches chain.ts byte for byte before and after erasure, with identical test salts', async () => {
    const db = new DatabaseSync(':memory:')
    const run: Run = (sql, ...args) => db.prepare(sql).all(...args)
    try {
      db.exec(`CREATE TABLE log(n INTEGER PRIMARY KEY, id TEXT UNIQUE, kind TEXT, item TEXT, who TEXT,
        at INTEGER, was TEXT, now TEXT, salt TEXT, seal TEXT, hash TEXT);
        CREATE TABLE about(key TEXT PRIMARY KEY, value TEXT)`)
      resetSalts()
      writeLog(run, [{ ...change, n: 1 }])
      const first = await checkLog(run)
      const seals = eraseLog(run, clean)
      writeLog(run, [{ n: 2, id: 'remove-1', kind: 'erased', item: 'erased', who: 'admin', at: 99, was: null, now: JSON.stringify({ seals }) }])
      const last = await checkLog(run)
      expect(last.ok).toBe(true)
      resetSalts()
      expect(await write(tx => tx.audit.append(change))).toEqual({ n: 1, hash: first.head })
      expect(await read(tx => tx.audit.verify())).toEqual(first)
      expect(await write(tx => tx.audit.erase('remove-1', 'admin', 99, clean))).toEqual({ n: 2, hash: last.head })
      await expect(write(tx => tx.audit.append(change))).rejects.toThrow()
      expect(await read(tx => tx.audit.verify())).toEqual(last)
    } finally { db.close() }
  })

  it('persists binary pieces and checkpoint metadata across transactions', async () => {
    const piece = { fileId: 'f', n: 1, type: 'application/octet-stream', bytes: new Uint8Array([0, 128, 13, 255, 0]) }
    await write(async tx => {
      await tx.files.put({ ...piece, n: 0, bytes: new Uint8Array(0) })
      await tx.files.put(piece)
      await tx.checkpoints.put('import', '15')
    })
    expect(await read(tx => tx.files.get('f', 1))).toEqual(piece)
    expect((await read(tx => tx.files.get('f', 0)))?.bytes.length).toBe(0)
    expect(await read(tx => tx.checkpoints.get('import'))).toBe('15')
    await write(tx => tx.files.remove('f'))
    expect(await read(tx => tx.files.get('f', 1))).toBeNull()
  })

  it('binds a single intent and immutable result to the same digest', async () => {
    const results = await Promise.all([1, 2].map(() => write(tx => tx.effects.intent('mail', 'a'))))
    expect(results.filter(r => r.created)).toHaveLength(1)
    await write(tx => tx.effects.finish('mail', 'a', 'receipt'))
    await write(tx => tx.effects.finish('mail', 'a', 'receipt'))
    expect(await read(tx => tx.effects.replay('mail', 'a'))).toBe('receipt')
    expect(await write(tx => tx.effects.intent('mail', 'a'))).toEqual({ created: false, result: 'receipt' })
    await expect(write(tx => tx.effects.intent('mail', 'b'))).rejects.toThrow('EFFECT_CONFLICT')
    await expect(write(tx => tx.effects.finish('mail', 'a', 'other'))).rejects.toThrow('EFFECT_CONFLICT')
  })

  it('rejects an expired holder both before and after another worker claims the job', async () => {
    const lease = await write(tx => tx.jobs.claim('sync', 10))
    await delay(20)
    await expect(write(tx => tx.jobs.complete(lease!))).rejects.toThrow('LEASE_LOST')
    const claims = await Promise.all([1, 2].map(() => write(tx => tx.jobs.claim('sync', 60_000))))
    const current = claims.find(Boolean)!
    expect(claims.filter(Boolean)).toHaveLength(1)
    expect(current.leaseToken).not.toBe(lease!.leaseToken)
    await expect(write(tx => tx.jobs.complete(lease!))).rejects.toThrow('LEASE_LOST')
    await expect(write(tx => tx.jobs.complete({ ...current, writerEpoch: 0 }))).rejects.toThrow('LEASE_LOST')
    await write(tx => tx.jobs.complete(current))
    await expect(write(tx => tx.jobs.complete(current))).rejects.toThrow('LEASE_LOST')
    expect(await write(tx => tx.jobs.claim('sync', 10))).toBeNull()
  })

  it('requires the current writer release and epoch, including for empty work', async () => {
    for (const ctx of [{ ...writer, writerEpoch: 2 }, { ...writer, releaseId: 'old' }]) {
      await expect(store().transaction(ctx, async () => 1)).rejects.toThrow('WRITER_EPOCH_STALE')
    }
    expect(await read(tx => tx.writerControl.read())).toEqual({ activeRelease: writer.releaseId, writerEpoch: 1, opened: true })
  })

  it('rejects probe writes including leases and forbids a leaked transaction handle', async () => {
    await expect(read(tx => tx.items.put(invoice))).rejects.toThrow('READ_ONLY_PROBE_REJECTED')
    await expect(read(tx => tx.jobs.claim('probe', 30000))).rejects.toThrow('READ_ONLY_PROBE_REJECTED')
    await expect(read(tx => tx.checkpoints.put('new', 'x'))).rejects.toThrow('READ_ONLY_PROBE_REJECTED')
    expect(await read(tx => tx.items.get('invoice', 'one'))).toBeNull()
    expect(await write(tx => tx.jobs.claim('probe', 30000))).not.toBeNull()
    const leaked = await write(async tx => tx)
    await expect(leaked.items.put(invoice)).rejects.toThrow('TRANSACTION_ENDED')
  })

  it('scopes counts, tied sort keys, both directions, stale and invalid cursors, edits and deletes', async () => {
    await write(async tx => {
      for (const id of ['a', 'c', 'b']) await tx.items.put({ ...invoice, id })
    })
    const page = await read(tx => tx.items.page({ kind: 'invoice', limit: 2 }))
    expect(page.rows.map(row => row.id)).toEqual(['a', 'b'])
    expect(page.total).toBe(3)
    expect(page.rows[0]?.money).toEqual(invoice.money)
    const next = { kind: 'invoice', limit: 2, cursor: page.nextCursor! }
    expect((await read(tx => tx.items.page(next))).rows.map(row => row.id)).toEqual(['c'])
    expect((await read(tx => tx.items.page({ kind: 'invoice', order: 'desc' }))).rows.map(row => row.id)).toEqual(['c', 'b', 'a'])
    for (const ctx of [{ ...probe, scope: 'west' }, { ...probe, tenantId: 'acorn' }]) {
      expect(await store().transaction(ctx, tx => tx.items.bootSummary())).toEqual({ counts: {} })
      expect(await store().transaction(ctx, tx => tx.items.get('invoice', 'a'))).toBeNull()
      await expect(store().transaction(ctx, tx => tx.items.page(next))).rejects.toThrow('INVALID_CURSOR')
    }
    for (const bad of [{ ...next, cursor: next.cursor + 'x' }, { ...next, kind: 'sku' }, { ...next, order: 'desc' as const }]) {
      await expect(read(tx => tx.items.page(bad))).rejects.toThrow('INVALID_CURSOR')
    }
    await write(tx => tx.items.put({ ...invoice, id: 'a', sortKey: '2027' }))
    await expect(read(tx => tx.items.page(next))).rejects.toThrow('STALE_CURSOR')
    expect(await write(tx => tx.items.delete('invoice', 'b'))).toBe(true)
    expect(await write(tx => tx.items.delete('invoice', 'b'))).toBe(false)
    expect(await read(tx => tx.items.bootSummary())).toEqual({ counts: { invoice: 2 } })
  })
}
