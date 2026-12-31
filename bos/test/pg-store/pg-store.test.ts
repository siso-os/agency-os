import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { advanceWriters } from '../../workspace/src/server/pg-store/control.ts'
import { migrate } from '../../workspace/src/server/pg-store/migrate.ts'
import { pgStore } from '../../workspace/src/server/pg-store/pg-store.ts'
import { migrations } from '../../workspace/src/server/pg-store/schema.ts'
import { businessDay, tenant, vnd } from '../../workspace/src/server/pg-store/tenant.ts'
import { cluster, key, probe, release, writer, type Cluster } from './cluster.ts'
import { change, invoice } from './conformance.ts'

it('refuses an occupied namespace without modifying it', async () => {
  const pg = await cluster(false)
  try {
    await pg.admin.query('CREATE SCHEMA agency_os; CREATE TABLE agency_os.existing(x integer)')
    await expect(migrate(pg.admin, release)).rejects.toThrow('SCHEMA_COLLISION')
    expect((await pg.admin.query("SELECT tablename FROM pg_catalog.pg_tables WHERE schemaname='agency_os'")).rows)
      .toEqual([{ tablename: 'existing' }])
  } finally { await pg.close() }
})

it('keeps an old reader working at each committed prefix and fails closed on historical edits', async () => {
  const pg = await cluster(false)
  try {
    const oldReader = () => pg.runtime.query('SELECT id,value FROM agency_os.items WHERE tenant_id=$1 AND scope=$2 AND kind=$3',
      [writer.tenantId, writer.scope, invoice.kind])
    for (const [i, step] of migrations.entries()) {
      expect(await migrate(pg.admin, release, i + 1)).toEqual([step.filename])
      if (i === 0) await pg.store.transaction(writer, tx => tx.items.put(invoice))
      expect((await oldReader()).rows).toEqual([{ id: invoice.id, value: JSON.stringify(invoice.value) }])
    }
    expect(await migrate(pg.admin, 'next')).toEqual([])
    await pg.admin.query("UPDATE agency_os.schema_migrations SET sha256_raw='wrong' WHERE filename=$1", [migrations[0].filename])
    await expect(migrate(pg.admin, 'next')).rejects.toThrow('MIGRATION_DIGEST_MISMATCH')
    expect((await oldReader()).rowCount).toBe(1)
  } finally { await pg.close() }
})

describe('PostgreSQL isolation and fencing', () => {
  let pg: Cluster
  beforeAll(async () => { pg = await cluster() })
  afterAll(async () => { await pg?.close() })

  it.each(['CREATE TABLE agency_os.extra(id int)', 'DROP TABLE agency_os.items',
    'ALTER TABLE agency_os.items ADD COLUMN stray text', 'UPDATE agency_os.writer_control SET opened=0',
    'DELETE FROM agency_os.audit_log', 'DELETE FROM agency_os.schema_migrations', 'SET ROLE agency_os_migrator'])(
    'denies runtime SQL %s', async sql => {
      await expect(pg.runtime.query(sql)).rejects.toMatchObject({ code: '42501' })
    })

  it('refuses a privileged pool and widened runtime or PUBLIC grants', async () => {
    await expect(pgStore(pg.admin, key).transaction(probe, tx => tx.items.bootSummary())).rejects.toThrow('UNSAFE_RUNTIME_GRANTS')
    for (const privilege of ['CREATE ON SCHEMA agency_os TO agency_os_runtime', 'SELECT ON agency_os.items TO PUBLIC',
      'UPDATE(opened) ON agency_os.writer_control TO agency_os_runtime', 'DELETE ON agency_os.audit_log TO agency_os_runtime',
      'SELECT ON agency_os.items TO pg_monitor']) {
      await pg.admin.query('GRANT ' + privilege)
      try {
        await expect(migrate(pg.admin, release)).rejects.toThrow('UNSAFE_RUNTIME_GRANTS')
        await expect(pg.store.transaction(writer, tx => tx.items.put(invoice))).rejects.toThrow('UNSAFE_RUNTIME_GRANTS')
      } finally { await pg.admin.query('REVOKE ' + privilege.replace(' TO ', ' FROM ')) }
    }
  })

  it('has no DDL or lease side effects during read-only probes', async () => {
    const snapshot = async () => (await pg.admin.query(`SELECT (SELECT count(*) FROM agency_os.jobs) AS jobs,
      (SELECT count(*) FROM agency_os.schema_migrations) AS steps,
      (SELECT count(*) FROM agency_os.items) AS items`)).rows
    const before = await snapshot()
    await expect(pg.store.transaction(probe, tx => tx.jobs.claim('scan', 5000))).rejects.toThrow('READ_ONLY_PROBE_REJECTED')
    await expect(pg.store.transaction(probe, tx => tx.items.put(invoice))).rejects.toThrow('READ_ONLY_PROBE_REJECTED')
    expect(await snapshot()).toEqual(before)
  })

  it('rejects a cursor from a previous generation with the same revision', async () => {
    const ctx = { ...writer, scope: 'generation' }
    await pg.store.transaction(ctx, async tx => {
      await tx.items.put(invoice)
      await tx.items.put({ ...invoice, id: 'two' })
    })
    const page = await pg.store.transaction({ ...ctx, readonly: true }, tx => tx.items.page({ kind: 'invoice', limit: 1 }))
    await pg.admin.query("UPDATE agency_os.collections SET history_generation='restored' WHERE scope=$1", [ctx.scope])
    await expect(pg.store.transaction({ ...ctx, readonly: true }, tx => tx.items.page({
      kind: 'invoice', limit: 1, cursor: page.nextCursor!,
    }))).rejects.toThrow('STALE_CURSOR')
  })

  it('serializes competing first appends, survives a server restart and detects a missing link', async () => {
    const heads = await Promise.all(Array.from({ length: 32 }, (_, i) =>
      pg.store.transaction(writer, tx => tx.audit.append({ ...change, id: 'op-' + i }))))
    heads.sort((a, b) => a.n - b.n)
    expect(heads.map(h => h.n)).toEqual(Array.from({ length: 32 }, (_, i) => i + 1))
    const verify = () => pg.store.transaction(probe, tx => tx.audit.verify())
    const expected = { ok: true, many: 32, head: heads[31]!.hash }
    expect(await verify()).toEqual(expected)
    await pg.restart()
    expect(await verify()).toEqual(expected)
    await pg.admin.query("UPDATE agency_os.audit_heads SET hash='wrong' WHERE scope=$1", [writer.scope])
    expect(await verify()).toMatchObject({ ok: false, wrong: { why: 'cut' } })
    await pg.admin.query('UPDATE agency_os.audit_heads SET hash=$1 WHERE scope=$2', [expected.head, writer.scope])
    await pg.admin.query('DELETE FROM agency_os.audit_log WHERE scope=$1 AND n=11', [writer.scope])
    expect(await verify()).toMatchObject({ ok: false, wrong: { n: 12, why: 'missing' } })
  })

  it('rejects currency drift at the write boundary and preserves exact VND in a round trip', async () => {
    for (const amount of [100.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
      await expect(pg.store.transaction(writer, tx => tx.items.put({ ...invoice, money: { amount, currency: 'VND' } })))
        .rejects.toThrow('INVALID_VND')
    }
    for (const value of [{ currency: 'USD' }, { minorDigits: 2 }, { lines: [{ amount: 100.5 }] }]) {
      await expect(pg.store.transaction(writer, tx => tx.items.put({ ...invoice, value }))).rejects.toThrow('INVALID_VND')
    }
    const money = { amount: -9_007_199_254_740_993n, currency: 'VND' as const }
    await pg.store.transaction(writer, tx => tx.items.put({ ...invoice, money }))
    expect((await pg.store.transaction(probe, tx => tx.items.get('invoice', 'one')))?.money).toEqual(money)
  })

  it('holds a shared lock through commit, then fences the old release and its running jobs', async () => {
    const lease = await pg.store.transaction(writer, tx => tx.jobs.claim('release', 60_000))
    let closing!: Promise<number>
    await pg.store.transaction(writer, async tx => {
      await expect(pg.admin.query('SELECT singleton FROM agency_os.writer_control FOR UPDATE NOWAIT'))
        .rejects.toMatchObject({ code: '55P03' })
      closing = advanceWriters(pg.admin, 1, 'next', false)
      await tx.checkpoints.put('last', 'done')
    })
    expect(await closing).toBe(2)
    await expect(pg.store.transaction(writer, tx => tx.items.put(invoice))).rejects.toThrow('WRITER_EPOCH_STALE')
    await expect(advanceWriters(pg.admin, 1, release, true)).rejects.toThrow('WRITER_EPOCH_STALE')
    const next = { ...writer, releaseId: 'next', writerEpoch: 2 }
    await expect(pg.store.transaction(next, tx => tx.jobs.claim('release', 500))).rejects.toThrow('WRITERS_CLOSED')
    expect(await pg.store.transaction(probe, tx => tx.checkpoints.get('last'))).toBe('done')
    next.writerEpoch = await advanceWriters(pg.admin, 2, 'next', true)
    await expect(pg.store.transaction(next, tx => tx.jobs.complete(lease!))).rejects.toThrow('LEASE_LOST')
    expect(await pg.store.transaction(next, tx => tx.jobs.claim('release', 2000))).toMatchObject({ writerEpoch: 3 })
  })

  it('sets bedrock GUCs and fences against public.bedrock_switch_control and bedrock_writer_guard()', async () => {
    await pg.admin.query(`
      CREATE TABLE public.bedrock_switch_control (
        singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
        writer_epoch bigint NOT NULL DEFAULT 0 CHECK (writer_epoch >= 0),
        writer text NOT NULL DEFAULT '',
        schema_version bigint NOT NULL CHECK (schema_version >= 0),
        jobs_enabled boolean NOT NULL DEFAULT false,
        effects_enabled boolean NOT NULL DEFAULT false,
        CHECK (writer <> '' OR NOT jobs_enabled),
        CHECK (NOT effects_enabled OR jobs_enabled)
      );
      REVOKE ALL ON public.bedrock_switch_control FROM PUBLIC;
      GRANT USAGE ON SCHEMA public TO agency_os_runtime;
      GRANT SELECT, UPDATE(singleton) ON public.bedrock_switch_control TO agency_os_runtime;
      CREATE FUNCTION public.bedrock_writer_guard() RETURNS trigger
      LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $gate$
      DECLARE grant_row public.bedrock_switch_control;
      BEGIN
        SELECT * INTO STRICT grant_row FROM public.bedrock_switch_control FOR SHARE;
        IF grant_row.writer = ''
           OR grant_row.writer_epoch::text IS DISTINCT FROM current_setting('bedrock.writer_epoch', true)
           OR grant_row.writer IS DISTINCT FROM current_setting('bedrock.release_id', true)
           OR (TG_ARGV[0] = 'jobs' AND NOT grant_row.jobs_enabled)
           OR (TG_ARGV[0] = 'effects' AND NOT grant_row.effects_enabled)
        THEN
          RAISE EXCEPTION 'writer fenced';
        END IF;
        RETURN NULL;
      END
      $gate$;
      INSERT INTO public.bedrock_switch_control(singleton, writer_epoch, writer, schema_version, jobs_enabled, effects_enabled)
      VALUES (true, 7, 'bedrock-r7', 1, true, true);
      CREATE TRIGGER bedrock_items_guard BEFORE INSERT OR UPDATE OR DELETE ON agency_os.items
      FOR EACH STATEMENT EXECUTE FUNCTION public.bedrock_writer_guard('business');
      CREATE TRIGGER bedrock_jobs_guard BEFORE INSERT OR UPDATE OR DELETE ON agency_os.jobs
      FOR EACH STATEMENT EXECUTE FUNCTION public.bedrock_writer_guard('jobs')`)
    try {
      const bedrockStore = pgStore(pg.runtime, key, { fencing: 'bedrock' })
      const bWriter = { tenantId: writer.tenantId, scope: 'bedrock-fence', writerEpoch: 7, releaseId: 'bedrock-r7' }
      const bProbe = { tenantId: writer.tenantId, scope: 'bedrock-fence', readonly: true } as const

      // Direct write without bedrock GUCs is rejected by bedrock_writer_guard().
      await expect(pg.runtime.query(
        `INSERT INTO agency_os.items(tenant_id,scope,kind,id,sort_key,value) VALUES($1,$2,'invoice','raw','raw','{}')`,
        [bWriter.tenantId, bWriter.scope],
      )).rejects.toThrow('writer fenced')

      // Read-only probe reads public.bedrock_switch_control.
      expect(await bedrockStore.transaction(bProbe, tx => tx.writerControl.read()))
        .toEqual({ activeRelease: 'bedrock-r7', writerEpoch: 7, opened: true })

      // Valid writer sets bedrock.writer_epoch & bedrock.release_id, passes bedrock_writer_guard(), and pins FOR SHARE.
      await bedrockStore.transaction(bWriter, async tx => {
        await expect(pg.admin.query('SELECT singleton FROM public.bedrock_switch_control FOR UPDATE NOWAIT'))
          .rejects.toMatchObject({ code: '55P03' })
        await tx.items.put(invoice)
        expect(await tx.jobs.claim('bedrock-job', 60_000)).toMatchObject({ writerEpoch: 7 })
      })
      expect((await bedrockStore.transaction(bProbe, tx => tx.items.get('invoice', 'one')))?.id).toBe('one')

      // advanceWriters is refused in bedrock mode; invalid contexts and stale epochs/releases are rejected.
      await expect(advanceWriters(pg.admin, 7, 'bedrock-r8', true, { fencing: 'bedrock' }))
        .rejects.toThrow('BEDROCK_CONTROL_READ_ONLY')
      await expect(bedrockStore.transaction({ ...bWriter, writerEpoch: 0 }, tx => tx.items.put(invoice)))
        .rejects.toThrow('INVALID_STORE_CONTEXT')
      await expect(bedrockStore.transaction({ ...bWriter, releaseId: '' }, tx => tx.items.put(invoice)))
        .rejects.toThrow('INVALID_STORE_CONTEXT')
      await expect(bedrockStore.transaction({ ...bWriter, writerEpoch: 6 }, tx => tx.items.put(invoice)))
        .rejects.toThrow('WRITER_EPOCH_STALE')
      await expect(bedrockStore.transaction({ ...bWriter, releaseId: 'other' }, tx => tx.items.put(invoice)))
        .rejects.toThrow('WRITER_EPOCH_STALE')

      // Closing public.bedrock_switch_control (writer = '') fences writes with WRITERS_CLOSED.
      await pg.admin.query("UPDATE public.bedrock_switch_control SET writer='', jobs_enabled=false, effects_enabled=false")
      expect(await bedrockStore.transaction(bProbe, tx => tx.writerControl.read()))
        .toEqual({ activeRelease: '', writerEpoch: 7, opened: false })
      await expect(bedrockStore.transaction(bWriter, tx => tx.items.put(invoice))).rejects.toThrow('WRITERS_CLOSED')
    } finally {
      await pg.admin.query(`
        DROP TRIGGER IF EXISTS bedrock_items_guard ON agency_os.items;
        DROP TRIGGER IF EXISTS bedrock_jobs_guard ON agency_os.jobs;
        DROP FUNCTION IF EXISTS public.bedrock_writer_guard();
        DROP TABLE IF EXISTS public.bedrock_switch_control`)
    }
  })
})

it('uses Vietnamese business midnight under UTC and accepts exact zero, reversals and large sums', () => {
  expect(tenant).toMatchObject({ currency: 'VND', minorDigits: 0, locale: 'vi-VN', timeZone: 'Asia/Ho_Chi_Minh' })
  expect(businessDay(Date.parse('2026-12-31T16:59:59.999Z'))).toBe('2026-12-31')
  expect(businessDay(Date.parse('2026-12-31T17:00:00.000Z'))).toBe('2027-01-01')
  expect(vnd(0)).toBe(0n)
  expect(vnd(-10_000_000_000n) + vnd(20_000_000_000)).toBe(10_000_000_000n)
  expect(() => vnd(100, 'USD')).toThrow('INVALID_VND')
  expect(() => vnd(100, 'VND', 2)).toThrow('INVALID_VND')
})
