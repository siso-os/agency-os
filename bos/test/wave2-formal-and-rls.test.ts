// Wave 2 formal verification and cross-tenant RLS isolation proofs:
// 1. bos/bin/verify/formal-lean/verify.ts audits the 8 real AgencyRules money-math Lean theorems and fails closed on planted faults.
// 2. pg-store/tenant.ts matches the 576-entry Rattle LUT from client-wall-core byte-for-byte, and client-wall-core/check.sh passes.
// 3. Two-tenant isolation across sqliteStore, pgStore (with transaction-local app.tenant_id + Postgres 16 RLS), and sight.ts.
import { spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { afterAll, describe, expect, it } from 'vitest'
import {
  EXPECTED_THEOREMS,
  auditAxiomReport,
  computeProofHash,
  scanForbiddenTokens,
  verifyLeanProject,
} from '../bin/verify/formal-lean/verify.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Doc, Held, Person, Row, Table } from '../workspace/src/base/model.ts'
import { pgStore } from '../workspace/src/server/pg-store/pg-store.ts'
import { prepareSqlite, sqliteStore } from '../workspace/src/server/pg-store/sqlite-store.ts'
import {
  WALL_DATA_CLASSES,
  WALL_ENV_TIERS,
  WALL_LUT,
  WALL_OPS,
  WALL_TARGET_ZONES,
  WALL_TENANT_ZONES,
  assertTenantWall,
  decideTenantWall,
  tenantWallAllowed,
  type ScopedStoreContext,
} from '../workspace/src/server/pg-store/tenant.ts'
import {
  judge,
  mayWrite,
  opens,
  reaches,
  seenPast,
  sees,
  tenantWallDecision,
  withTenantWall,
} from '../workspace/src/server/sight.ts'
import type { Item, Run } from '../workspace/src/server/sql.ts'
import { cluster, key as pgCursorKey, release } from './pg-store/cluster.ts'

const BOS_DIR = resolve(fileURLToPath(new URL('..', import.meta.url)))
const FORMAL_LEAN_DIR = join(BOS_DIR, 'formal-lean')
const VERIFY_SCRIPT = join(BOS_DIR, 'bin/verify/formal-lean/verify.ts')
const CLIENT_WALL_DIR = resolve(fileURLToPath(new URL('../../../client-wall-core', import.meta.url)))
const CLIENT_WALL_MODULE = join(CLIENT_WALL_DIR, 'client-wall.mjs')
const CLIENT_WALL_CHECK = join(CLIENT_WALL_DIR, 'check.sh')
const PG16_BIN = [
  process.env.PG_BIN,
  join(homedir(), '.local/share/mise/installs/postgres/16/bin'),
  '/usr/lib/postgresql/16/bin',
  '/opt/homebrew/opt/postgresql@16/bin',
].find((dir) => dir && existsSync(join(dir, 'initdb')))
if (PG16_BIN && !(process.env.PATH ?? '').split(':').includes(PG16_BIN)) {
  process.env.PATH = `${PG16_BIN}:${process.env.PATH ?? ''}`
}
const HAS_PG16 = Boolean(PG16_BIN)
const SCRATCH = mkdtempSync(join(tmpdir(), 'wave2-formal-rls-'))
afterAll(() => rmSync(SCRATCH, { recursive: true, force: true }))

describe('formal-lean verify.ts real AgencyRules theorem gate', () => {
  it('audits the 8 AgencyRules money-math theorems and removes unrelated defaults', () => {
    expect(EXPECTED_THEOREMS).toEqual([
      'AgencyRules.MoneyRounding.roundHalfUpNat_error_le_half',
      'AgencyRules.MoneyRounding.roundHalfUpNat_half_rounds_up',
      'AgencyRules.MoneyRounding.roundToNat_dvd',
      'AgencyRules.MoneyRounding.roundToNat_error_le_half',
      'AgencyRules.MoneyRounding.roundToNat_monotone',
      'AgencyRules.SplitConservation.splitMinorNat_length',
      'AgencyRules.SplitConservation.splitMinorNat_sum',
      'AgencyRules.SplitConservation.splitMinorNat_fair',
    ])
    for (const name of EXPECTED_THEOREMS) {
      expect(name.startsWith('AgencyRules.')).toBe(true)
    }

    const result = verifyLeanProject({ dir: FORMAL_LEAN_DIR })
    expect(result.ok, result.violations.join('\n')).toBe(true)
    expect(result.toolchain).toBe('leanprover/lean4:v4.16.0')
    expect(result.sorryCount).toBe(0)
    expect(result.violations).toEqual([])
    expect(result.theorems.map((t) => t.theorem)).toEqual([...EXPECTED_THEOREMS])

    const cli = spawnSync(process.execPath, ['--no-warnings', VERIFY_SCRIPT, '--json'], {
      encoding: 'utf8',
      timeout: 60_000,
    })
    expect(cli.status, cli.stderr || cli.stdout).toBe(0)
    const parsed = JSON.parse(cli.stdout) as { ok: boolean; theorems: unknown[]; sorryCount: number }
    expect(parsed.ok).toBe(true)
    expect(parsed.theorems).toHaveLength(8)
    expect(parsed.sorryCount).toBe(0)
  })

  it('fails closed on planted sorry, sorryAx, Lean.ofReduceBool, axiom, missing theorem, and proved.json tamper', () => {
    const copyLean = (tag: string): string => {
      const dir = join(SCRATCH, tag)
      cpSync(FORMAL_LEAN_DIR, dir, { recursive: true, filter: (p) => !p.includes('.lake') })
      return dir
    }

    // 1. Planted `sorry`
    const sorryDir = copyLean('planted-sorry')
    const rounding = join(sorryDir, 'AgencyRules/MoneyRounding.lean')
    writeFileSync(rounding, `${readFileSync(rounding, 'utf8')}\ntheorem bad_sorry : True := by sorry\n`)
    const sorryRes = verifyLeanProject({ dir: sorryDir })
    expect(sorryRes.ok).toBe(false)
    expect(sorryRes.violations.some((v) => v.includes("forbidden token 'sorry'"))).toBe(true)

    // 2. Planted `sorryAx` and `Lean.ofReduceBool`
    const axTokenDir = copyLean('planted-reduce-bool')
    const split = join(axTokenDir, 'AgencyRules/SplitConservation.lean')
    writeFileSync(split, `${readFileSync(split, 'utf8')}\n#check Lean.ofReduceBool\n#check sorryAx\n`)
    const tokViolations = scanForbiddenTokens(axTokenDir)
    expect(tokViolations.some((v) => v.includes('ofReduceBool') || v.includes('Lean.ofReduceBool'))).toBe(true)
    expect(tokViolations.some((v) => v.includes('sorryAx'))).toBe(true)
    expect(verifyLeanProject({ dir: axTokenDir }).ok).toBe(false)

    // 3. Planted custom `axiom`
    const axiomDir = copyLean('planted-axiom')
    const axiomSplit = join(axiomDir, 'AgencyRules/SplitConservation.lean')
    writeFileSync(axiomSplit, `${readFileSync(axiomSplit, 'utf8')}\naxiom unsound_cheat : False\n`)
    const axiomRes = verifyLeanProject({ dir: axiomDir })
    expect(axiomRes.ok).toBe(false)
    expect(axiomRes.violations.some((v) => v.includes("forbidden token 'axiom'"))).toBe(true)

    // 4. Missing expected theorem in AxiomGate.lean
    const gateDir = copyLean('missing-gate-theorem')
    const gatePath = join(gateDir, 'AgencyRules/AxiomGate.lean')
    writeFileSync(
      gatePath,
      readFileSync(gatePath, 'utf8').replace('#print axioms AgencyRules.SplitConservation.splitMinorNat_fair', ''),
    )
    const gateRes = verifyLeanProject({ dir: gateDir })
    expect(gateRes.ok).toBe(false)
    expect(gateRes.violations.some((v) => v.includes('splitMinorNat_fair'))).toBe(true)

    // 5. Tampered proved.json (non-zero sorryCount, missing theorem, mismatched proof hash)
    const keptDir = copyLean('tampered-proved-json')
    const keptPath = join(keptDir, 'proved.json')
    const kept = JSON.parse(readFileSync(keptPath, 'utf8')) as Record<string, unknown>
    expect(kept.proof).toBe(computeProofHash(keptDir))
    writeFileSync(keptPath, JSON.stringify({ ...kept, sorryCount: 1 }))
    expect(verifyLeanProject({ dir: keptDir }).ok).toBe(false)
    writeFileSync(keptPath, JSON.stringify({ ...kept, proof: '0'.repeat(64) }))
    expect(verifyLeanProject({ dir: keptDir }).ok).toBe(false)

    // 6. Direct auditAxiomReport fail-closed checks
    const withSorryAx = auditAxiomReport(
      EXPECTED_THEOREMS.map((theorem, i) => ({ theorem, axioms: i === 0 ? ['sorryAx'] : ['propext'] })),
      EXPECTED_THEOREMS,
    )
    expect(withSorryAx.sorryCount).toBe(1)
    expect(withSorryAx.violations.some((v) => v.includes('sorryAx'))).toBe(true)

    const withReduceBool = auditAxiomReport(
      EXPECTED_THEOREMS.map((theorem, i) => ({ theorem, axioms: i === 0 ? ['Lean.ofReduceBool'] : [] })),
      EXPECTED_THEOREMS,
    )
    expect(withReduceBool.violations.some((v) => v.includes('Lean.ofReduceBool'))).toBe(true)

    const emptyAudit = auditAxiomReport([], EXPECTED_THEOREMS)
    expect(emptyAudit.violations.length).toBeGreaterThanOrEqual(EXPECTED_THEOREMS.length + 1)
  })
})

describe('client-wall-core Rattle LUT parity and check.sh proof', () => {
  it('enforces 576-entry Rattle LUT invariants, matches client-wall-core when present, and passes check.sh', async () => {
    expect(WALL_LUT).toHaveLength(576)

    if (existsSync(CLIENT_WALL_MODULE)) {
      const wall = (await import(pathToFileURL(CLIENT_WALL_MODULE).href)) as {
        LUT: string
        decide: (req: Record<string, unknown>) => string
      }
      expect(WALL_LUT).toBe(wall.LUT)

      let checked = 0
      for (const tokenMatches of [false, true]) {
        for (const op of WALL_OPS) {
          for (const tenantZone of WALL_TENANT_ZONES) {
            for (const targetZone of WALL_TARGET_ZONES) {
              for (const envTier of WALL_ENV_TIERS) {
                for (const dataClass of WALL_DATA_CLASSES) {
                  for (const hasSecret of [false, true]) {
                    const req = {
                      tokenTenant: tokenMatches ? 'tenant-a' : 'tenant-b',
                      tenant: 'tenant-a',
                      op,
                      tenantZone,
                      targetZone,
                      envTier,
                      dataClass,
                      hasSecret,
                    }
                    expect(decideTenantWall(req)).toBe(wall.decide(req))
                    checked += 1
                  }
                }
              }
            }
          }
        }
      }
      expect(checked).toBe(576)
    }

    // Unknown/missing/empty values fail closed
    expect(decideTenantWall({ tokenTenant: '', tenant: '', op: 'READ', tenantZone: 'OPEN', targetZone: 'LOCAL_HOST', envTier: 'DEV', dataClass: 'TENANT', hasSecret: false })).toBe('DENY_CROSS_TENANT')
    expect(decideTenantWall({ tokenTenant: 'tenant-a', tenant: 'tenant-a', op: 'DELETE', tenantZone: 'OPEN', targetZone: 'LOCAL_HOST', envTier: 'DEV', dataClass: 'TENANT', hasSecret: false })).toBe('DENY_UNKNOWN')
    expect(tenantWallAllowed({ tokenTenant: 'tenant-a', tenant: 'tenant-a', op: 'READ', tenantZone: 'OPEN', targetZone: 'LOCAL_HOST', envTier: 'LIVE_FROZEN', dataClass: 'TENANT', hasSecret: false })).toBe(true)
    expect(tenantWallAllowed({ tokenTenant: 'tenant-a', tenant: 'tenant-a', op: 'WRITE', tenantZone: 'OPEN', targetZone: 'LOCAL_HOST', envTier: 'LIVE_FROZEN', dataClass: 'TENANT', hasSecret: false })).toBe(false)
    expect(() => assertTenantWall({ tokenTenant: 'tenant-a', tenant: 'tenant-b', op: 'READ', tenantZone: 'OPEN', targetZone: 'LOCAL_HOST', envTier: 'DEV', dataClass: 'TENANT', hasSecret: false }))
      .toThrow('tenant wall: DENY_CROSS_TENANT')

    if (existsSync(CLIENT_WALL_CHECK)) {
      const res = spawnSync('sh', [CLIENT_WALL_CHECK], { encoding: 'utf8', timeout: 60_000 })
      expect(res.status, res.stderr || res.stdout).toBe(0)
    }
  }, 90_000)
})

describe('two-tenant isolation in pg-store (sqliteStore + Postgres 16 RLS)', () => {
  const mkItem = (id: string, owner: string): Item => ({
    kind: 'invoice',
    id,
    sortKey: `2026-${id}`,
    value: { label: `${owner}-secret-${id}` },
    money: { amount: 250_000n, currency: 'VND' },
  })

  it('denies cross-tenant read, update, delete, paging, and policy violations in sqliteStore', async () => {
    const db = new DatabaseSync(':memory:')
    const run: Run = (sql, ...args) => db.prepare(sql).all(...args)
    try {
      prepareSqlite(run, 'rel-1')
      const store = sqliteStore(run, randomBytes(32))
      const tenantAWrite: ScopedStoreContext = {
        tenantId: 'tenant-a',
        scope: 'main',
        writerEpoch: 1,
        releaseId: 'rel-1',
        wall: { tokenTenant: 'tenant-a', tenantZone: 'OPEN', targetZone: 'LOCAL_HOST', envTier: 'DEV', dataClass: 'TENANT', hasSecret: false },
      }
      const tenantARead: ScopedStoreContext = {
        tenantId: 'tenant-a',
        scope: 'main',
        readonly: true,
        wall: { tokenTenant: 'tenant-a', tenantZone: 'OPEN', targetZone: 'LOCAL_HOST', envTier: 'DEV', dataClass: 'TENANT', hasSecret: false },
      }
      const tenantBWrite: ScopedStoreContext = {
        tenantId: 'tenant-b',
        scope: 'main',
        writerEpoch: 1,
        releaseId: 'rel-1',
        wall: { tokenTenant: 'tenant-b', tenantZone: 'OPEN', targetZone: 'LOCAL_HOST', envTier: 'DEV', dataClass: 'TENANT', hasSecret: false },
      }
      const tenantBRead: ScopedStoreContext = {
        tenantId: 'tenant-b',
        scope: 'main',
        readonly: true,
        wall: { tokenTenant: 'tenant-b', tenantZone: 'OPEN', targetZone: 'LOCAL_HOST', envTier: 'DEV', dataClass: 'TENANT', hasSecret: false },
      }

      await store.transaction(tenantAWrite, async (tx) => {
        await tx.items.put(mkItem('inv-a1', 'tenant-a'))
      })
      await store.transaction(tenantBWrite, async (tx) => {
        await tx.items.put(mkItem('inv-b1', 'tenant-b'))
        await tx.items.put(mkItem('inv-b2', 'tenant-b'))
      })

      // Tenant A cannot read, delete, or count Tenant B's records
      expect(await store.transaction(tenantARead, (tx) => tx.items.get('invoice', 'inv-b1'))).toBeNull()
      expect(await store.transaction(tenantAWrite, (tx) => tx.items.delete('invoice', 'inv-b1'))).toBe(false)
      expect(await store.transaction(tenantARead, (tx) => tx.items.bootSummary())).toEqual({ counts: { invoice: 1 } })
      const pageB = await store.transaction(tenantBRead, (tx) => tx.items.page({ kind: 'invoice', limit: 1 }))
      expect(pageB.nextCursor).toBeTruthy()
      await expect(store.transaction(tenantARead, (tx) => tx.items.page({ kind: 'invoice', limit: 1, cursor: pageB.nextCursor! })))
        .rejects.toThrow('INVALID_CURSOR')

      // Tenant A token attempting to open a transaction against Tenant B is rejected fail-closed
      const spoofedRead: ScopedStoreContext = { ...tenantBRead, wall: { ...tenantBRead.wall, tokenTenant: 'tenant-a' } }
      const spoofedWrite: ScopedStoreContext = { ...tenantBWrite, wall: { ...tenantBWrite.wall, tokenTenant: 'tenant-a' } }
      await expect(store.transaction(spoofedRead, (tx) => tx.items.get('invoice', 'inv-b1'))).rejects.toMatchObject({ code: 'DENY_CROSS_TENANT' })
      await expect(store.transaction(spoofedWrite, (tx) => tx.items.put(mkItem('inv-b1', 'hacked')))).rejects.toMatchObject({ code: 'DENY_CROSS_TENANT' })
      await expect(store.transaction(spoofedWrite, (tx) => tx.items.delete('invoice', 'inv-b1'))).rejects.toMatchObject({ code: 'DENY_CROSS_TENANT' })

      // LIVE_FROZEN allows READ and blocks WRITE
      const frozenRead: ScopedStoreContext = { ...tenantBRead, wall: { ...tenantBRead.wall, envTier: 'LIVE_FROZEN' } }
      const frozenWrite: ScopedStoreContext = { ...tenantBWrite, wall: { ...tenantBWrite.wall, envTier: 'LIVE_FROZEN' } }
      expect((await store.transaction(frozenRead, (tx) => tx.items.get('invoice', 'inv-b1')))?.id).toBe('inv-b1')
      await expect(store.transaction(frozenWrite, (tx) => tx.items.put(mkItem('inv-b3', 'tenant-b')))).rejects.toMatchObject({ code: 'DENY_LIVE_FROZEN' })

      // Residency and public egress walls reject fail-closed
      const residencyEscape: ScopedStoreContext = {
        ...tenantBRead,
        wall: { ...tenantBRead.wall, tenantZone: 'VN_LOCAL_ONLY', targetZone: 'PRIVATE_CLOUD', envTier: 'LIVE' },
      }
      await expect(store.transaction(residencyEscape, (tx) => tx.items.get('invoice', 'inv-b1'))).rejects.toMatchObject({ code: 'DENY_RESIDENCY' })

      const publicEgress: ScopedStoreContext = {
        ...tenantBRead,
        wall: { ...tenantBRead.wall, targetZone: 'PUBLIC_CI', dataClass: 'TENANT' },
      }
      await expect(store.transaction(publicEgress, (tx) => tx.items.get('invoice', 'inv-b1'))).rejects.toMatchObject({ code: 'DENY_PUBLIC_EGRESS' })

      // Tenant B's records remained completely intact
      expect((await store.transaction(tenantBRead, (tx) => tx.items.get('invoice', 'inv-b1')))?.value).toEqual({ label: 'tenant-b-secret-inv-b1' })
      expect(await store.transaction(tenantBRead, (tx) => tx.items.bootSummary())).toEqual({ counts: { invoice: 2 } })
    } finally {
      db.close()
    }
  })

  it.skipIf(!HAS_PG16)('binds SET LOCAL app.tenant_id in pgStore and enforces client-wall-core RLS on real Postgres 16', async () => {
    const wall = existsSync(CLIENT_WALL_MODULE)
      ? (await import(pathToFileURL(CLIENT_WALL_MODULE).href)) as { emitRlsSql: (opts: Record<string, unknown>) => string }
      : null
    const pg = await cluster()
    try {
      const store = pgStore(pg.runtime, pgCursorKey)
      const tenantAWrite: ScopedStoreContext = {
        tenantId: 'tenant-a',
        scope: 'rls',
        writerEpoch: 1,
        releaseId: release,
        wall: { tokenTenant: 'tenant-a', tenantZone: 'OPEN', targetZone: 'LOCAL_HOST', envTier: 'LIVE', dataClass: 'TENANT', hasSecret: false },
      }
      const tenantBWrite: ScopedStoreContext = {
        tenantId: 'tenant-b',
        scope: 'rls',
        writerEpoch: 1,
        releaseId: release,
        wall: { tokenTenant: 'tenant-b', tenantZone: 'OPEN', targetZone: 'LOCAL_HOST', envTier: 'LIVE', dataClass: 'TENANT', hasSecret: false },
      }
      const tenantARead: ScopedStoreContext = {
        tenantId: 'tenant-a',
        scope: 'rls',
        readonly: true,
        wall: { tokenTenant: 'tenant-a', tenantZone: 'OPEN', targetZone: 'LOCAL_HOST', envTier: 'LIVE', dataClass: 'TENANT', hasSecret: false },
      }
      const tenantBRead: ScopedStoreContext = {
        tenantId: 'tenant-b',
        scope: 'rls',
        readonly: true,
        wall: { tokenTenant: 'tenant-b', tenantZone: 'OPEN', targetZone: 'LOCAL_HOST', envTier: 'LIVE', dataClass: 'TENANT', hasSecret: false },
      }

      await store.transaction(tenantAWrite, (tx) => tx.items.put(mkItem('pg-a', 'tenant-a')))
      await store.transaction(tenantBWrite, (tx) => tx.items.put(mkItem('pg-b', 'tenant-b')))

      // Cross-tenant read/update/delete denied at store boundary
      expect(await store.transaction(tenantARead, (tx) => tx.items.get('invoice', 'pg-b'))).toBeNull()
      expect(await store.transaction(tenantAWrite, (tx) => tx.items.delete('invoice', 'pg-b'))).toBe(false)
      const spoofPgWrite: ScopedStoreContext = { ...tenantBWrite, wall: { ...tenantBWrite.wall, tokenTenant: 'tenant-a' } }
      await expect(
        store.transaction(spoofPgWrite, (tx) => tx.items.put(mkItem('pg-b', 'spoof'))),
      ).rejects.toMatchObject({ code: 'DENY_CROSS_TENANT' })

      // Verify transaction-local app.tenant_id GUC never leaks outside the transaction
      const outsideGuc = await pg.runtime.query("SELECT current_setting('app.tenant_id', true) AS tid")
      expect(outsideGuc.rows[0]?.tid ?? '').toBe('')

      if (wall) {
        // Apply client-wall-core RESTRICTIVE RLS policies on a real Postgres 16 table and prove engine-level cross-tenant denial
        await pg.admin.query(`
          CREATE TABLE public.wall_records (
            id text PRIMARY KEY,
            tenant_id text NOT NULL,
            tenant_zone text NOT NULL,
            data_class text NOT NULL,
            has_secret boolean NOT NULL,
            payload text NOT NULL
          );
          GRANT USAGE ON SCHEMA public TO agency_os_runtime;
          GRANT SELECT, INSERT, UPDATE, DELETE ON public.wall_records TO agency_os_runtime;
        `)
        const rlsSql = wall.emitRlsSql({
          table: 'public.wall_records',
          envTier: 'LIVE',
          roles: { LOCAL_HOST: 'agency_os_runtime' },
        })
        await pg.admin.query(`BEGIN;\n${rlsSql}\nCOMMIT;`)

        // Seed Tenant A and Tenant B rows under their own transaction-local app.tenant_id
        for (const [tid, id] of [['tenant-a', 'rec-a'], ['tenant-b', 'rec-b']] as const) {
          const c = await pg.runtime.connect()
          try {
            await c.query('BEGIN')
            await c.query("SELECT pg_catalog.set_config('app.tenant_id', $1, true)", [tid])
            await c.query(
              "INSERT INTO public.wall_records(id, tenant_id, tenant_zone, data_class, has_secret, payload) VALUES ($1,$2,'OPEN','TENANT',false,$3)",
              [id, tid, `secret-${tid}`],
            )
            await c.query('COMMIT')
          } finally {
            c.release()
          }
        }

        // As Tenant A, Postgres RLS hides Tenant B on SELECT, UPDATE, and DELETE, and rejects INSERT for Tenant B
        const c = await pg.runtime.connect()
        try {
          await c.query('BEGIN')
          await c.query("SELECT pg_catalog.set_config('app.tenant_id', 'tenant-a', true)")
          const visible = await c.query('SELECT id FROM public.wall_records ORDER BY id')
          expect(visible.rows).toEqual([{ id: 'rec-a' }])
          const upd = await c.query("UPDATE public.wall_records SET payload = 'pwned' WHERE id = 'rec-b'")
          expect(upd.rowCount).toBe(0)
          const del = await c.query("DELETE FROM public.wall_records WHERE id = 'rec-b'")
          expect(del.rowCount).toBe(0)
          await expect(
            c.query("INSERT INTO public.wall_records(id, tenant_id, tenant_zone, data_class, has_secret, payload) VALUES ('rec-b2','tenant-b','OPEN','TENANT',false,'bad')"),
          ).rejects.toMatchObject({ code: '42501' })
          await c.query('ROLLBACK')
        } finally {
          c.release()
        }
      }

      // Confirm Tenant B still owns its untouched record
      expect((await store.transaction(tenantBRead, (tx) => tx.items.get('invoice', 'pg-b')))?.value).toEqual({ label: 'tenant-b-secret-pg-b' })
    } finally {
      await pg.close()
    }
  }, 60_000)
})

describe('two-tenant isolation at sight.ts visibility and write boundaries', () => {
  const mkWorkspace = (): { box: Box; docA: Doc; docB: Doc; rowA: Row; rowB: Row } => {
    const ann: Person = { id: 'ann', name: 'Ann', role: 'Owner', team: 'Ops', email: 'ann@quay.example', access: 'owner' }
    const table: Table = {
      id: 'orders',
      name: 'Orders',
      icon: 'list',
      fields: [{ id: 'name', name: 'Name', type: 'text' }],
      views: [{ id: 'v1', name: 'All' }],
      by: 'ann',
      at: 1,
    } as unknown as Table
    const docA = { id: 'doc-a', parent: null, title: 'Tenant A Plan', body: [], by: 'ann', at: 1, made: 1, order: 1, tenantId: 'tenant-a' } as unknown as Doc
    const docB = { id: 'doc-b', parent: null, title: 'Tenant B Secrets', body: [], by: 'ann', at: 1, made: 1, order: 2, tenantId: 'tenant-b' } as unknown as Doc
    const rowA = { id: 'row-a', table: 'orders', values: { name: 'A-Order' }, by: 'ann', at: 1, made: 1, order: 1, tenantId: 'tenant-a' } as unknown as Row
    const rowB = { id: 'row-b', table: 'orders', values: { name: 'B-Order' }, by: 'ann', at: 1, made: 1, order: 2, tenantId: 'tenant-b' } as unknown as Row
    const fileB = { id: 'file-b', name: 'secret.pdf', type: 'application/pdf', size: 12, by: 'ann', at: 1, tenantId: 'tenant-b' }
    const noticeB = { id: 'note-b', to: 'ann', by: 'ann', at: 1, words: 'Tenant B alert', tenantId: 'tenant-b' }
    const held: Held = {
      house: [{ id: 'house', name: 'Quay', look: 'tide', mode: 'light', currency: 'VND', zone: 'Asia/Ho_Chi_Minh', lang: 'en', ground: 'white', places: ['home', 'docs', 'tables'], me: 'ann' } as never],
      person: [ann],
      table: [table],
      doc: [docA, docB],
      row: [rowA, rowB],
      file: [fileB as never],
      notice: [noticeB as never],
    }
    const box = new Box(memorySource(), held)
    return { box, docA, docB, rowA, rowB }
  }

  it('prevents Tenant A (even an owner) from reading, updating, deleting, relabeling, or opening Tenant B records', () => {
    const { box, docA, docB, rowA, rowB } = mkWorkspace()
    const hereA = withTenantWall(box, {
      tokenTenant: 'tenant-a',
      tenant: 'tenant-a',
      tenantZone: 'OPEN',
      targetZone: 'LOCAL_HOST',
      envTier: 'LIVE',
      dataClass: 'TENANT',
      hasSecret: false,
    })

    // Tenant A can read, update, and delete its own records
    expect(sees(hereA, 'ann', 'doc', docA)).toBe(true)
    expect(sees(hereA, 'ann', 'row', rowA)).toBe(true)
    expect(judge(hereA, 'ann', { of: 'doc', was: docA, now: { ...docA, title: 'Updated A' } })).toBe(true)
    expect(judge(hereA, 'ann', { of: 'doc', was: docA, now: null })).toBe(true)
    expect(mayWrite(hereA, 'ann', { of: 'doc', was: docA, now: { ...docA, title: 'Updated A' } })).toBe(true)

    // Tenant A can NEVER read, reach, open, inspect history, create, update, relabel, or delete Tenant B's records
    expect(sees(hereA, 'ann', 'doc', docB)).toBe(false)
    expect(sees(hereA, 'ann', 'row', rowB)).toBe(false)
    expect(reaches(hereA, 'ann', 'notice', box.one('notice', 'note-b')!)).toBe(false)
    expect(opens(hereA, 'ann', 'file-b')).toBe(false)
    expect(seenPast(hereA, 'ann', 'row-b', [{ id: 'c1', of: 'row', item: 'row-b', by: 'ann', at: 2, was: null, now: rowB }])).toEqual([])

    expect(judge(hereA, 'ann', { of: 'doc', was: docB, now: { ...docB, title: 'Tampered' } })).toBe('gone')
    expect(judge(hereA, 'ann', { of: 'doc', was: docB, now: null })).toBe('gone')
    expect(judge(hereA, 'ann', { of: 'doc', was: null, now: docB })).toBe('gone')
    // Relabeling a Tenant A record into Tenant B is refused fail-closed
    expect(judge(hereA, 'ann', { of: 'doc', was: docA, now: { ...docA, tenantId: 'tenant-b' } as unknown as Doc })).toBe('gone')
    expect(mayWrite(hereA, 'ann', { of: 'doc', was: docB, now: { ...docB, title: 'Tampered' } })).toBe('That is not here, or it is not for you.')
    expect(tenantWallDecision(hereA, 'ann', 'READ', docB)).toBe('DENY_CROSS_TENANT')
    expect(tenantWallDecision(hereA, 'ann', 'WRITE', docA, { ...docA, tenantId: 'tenant-b' })).toBe('DENY_CROSS_TENANT')

    // Cross-tenant workspace boundary (token=tenant-a on tenant-b workspace) blocks everything
    const crossHere = withTenantWall(box, {
      tokenTenant: 'tenant-a',
      tenant: 'tenant-b',
      tenantZone: 'OPEN',
      targetZone: 'LOCAL_HOST',
      envTier: 'LIVE',
      dataClass: 'TENANT',
      hasSecret: false,
    })
    expect(sees(crossHere, 'ann', 'house', box.one('house', 'house')!)).toBe(false)
    expect(sees(crossHere, 'ann', 'doc', docA)).toBe(false)
    expect(judge(crossHere, 'ann', { of: 'doc', was: docA, now: { ...docA, title: 'Nope' } })).toBe('gone')

    // LIVE_FROZEN workspace allows READ and refuses WRITE
    const frozenHere = withTenantWall(box, {
      tokenTenant: 'tenant-a',
      tenant: 'tenant-a',
      tenantZone: 'OPEN',
      targetZone: 'LOCAL_HOST',
      envTier: 'LIVE_FROZEN',
      dataClass: 'TENANT',
      hasSecret: false,
    })
    expect(sees(frozenHere, 'ann', 'doc', docA)).toBe(true)
    expect(judge(frozenHere, 'ann', { of: 'doc', was: docA, now: { ...docA, title: 'Frozen edit' } })).toBe('gone')
    expect(tenantWallDecision(frozenHere, 'ann', 'WRITE', docA)).toBe('DENY_LIVE_FROZEN')

    // VN_LOCAL_ONLY residency wall refuses cloud egress even for reads
    const residencyHere = withTenantWall(box, {
      tokenTenant: 'tenant-a',
      tenant: 'tenant-a',
      tenantZone: 'VN_LOCAL_ONLY',
      targetZone: 'PRIVATE_CLOUD',
      envTier: 'LIVE',
      dataClass: 'PUBLIC',
      hasSecret: false,
    })
    expect(sees(residencyHere, 'ann', 'doc', docA)).toBe(false)
    expect(tenantWallDecision(residencyHere, 'ann', 'READ', docA)).toBe('DENY_RESIDENCY')
  })

  it('preserves single-tenant sight behavior when no tenant wall or tenantId is attached', () => {
    const ann: Person = { id: 'ann', name: 'Ann', role: 'Owner', team: 'Ops', email: 'ann@quay.example', access: 'owner' }
    const plainDoc = { id: 'plain', parent: null, title: 'Plain', body: [], by: 'ann', at: 1, made: 1, order: 1 } as unknown as Doc
    const box = new Box(memorySource(), {
      house: [{ id: 'house', name: 'Quay', look: 'tide', mode: 'light', currency: 'USD', zone: 'UTC', lang: 'en', ground: 'white', places: ['home', 'docs'], me: 'ann' } as never],
      person: [ann],
      doc: [plainDoc],
    })
    expect(sees(box, 'ann', 'doc', plainDoc)).toBe(true)
    expect(judge(box, 'ann', { of: 'doc', was: plainDoc, now: { ...plainDoc, title: 'Edited' } })).toBe(true)
  })
})
