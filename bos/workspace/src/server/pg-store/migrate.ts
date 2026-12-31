import { createHash } from 'node:crypto'
import type { Pool, PoolClient } from 'pg'
import { grants, migrations } from './schema.ts'

// Provision an unprivileged login agency_os_runtime and a NOLOGIN schema owner
// agency_os_migrator with CREATE on this database. Only the installer may assume it.
export const runtimeCheck = `
SELECT r.rolname = 'agency_os_runtime' AND NOT (r.rolsuper OR r.rolcreaterole OR r.rolcreatedb OR r.rolbypassrls OR r.rolreplication)
  AND EXISTS (SELECT FROM pg_catalog.pg_roles owner JOIN pg_catalog.pg_namespace n ON n.nspowner=owner.oid
    WHERE n.nspname='agency_os' AND owner.rolname='agency_os_migrator'
    AND NOT (owner.rolcanlogin OR owner.rolsuper OR owner.rolcreaterole OR owner.rolcreatedb))
  AND NOT EXISTS (SELECT FROM pg_catalog.pg_auth_members WHERE member = r.oid)
  AND NOT pg_catalog.has_database_privilege(r.oid, current_database(), 'CREATE')
  AND NOT pg_catalog.has_schema_privilege(r.oid, 'agency_os', 'CREATE')
  AND NOT EXISTS (SELECT FROM pg_catalog.pg_namespace n WHERE n.nspname='public'
    AND pg_catalog.has_schema_privilege(r.oid,n.oid,'CREATE'))
  AND NOT EXISTS (
    SELECT FROM pg_catalog.pg_namespace n, LATERAL pg_catalog.aclexplode(n.nspacl) a
    WHERE n.nspname = 'agency_os' AND a.grantee <> n.nspowner
      AND (a.grantee <> r.oid OR a.is_grantable))
  AND NOT EXISTS (
    SELECT FROM pg_catalog.pg_class c, LATERAL pg_catalog.aclexplode(c.relacl) a
    WHERE c.relnamespace = 'agency_os'::regnamespace AND (
      a.grantee NOT IN (c.relowner, r.oid) OR (a.grantee = r.oid AND (
        a.is_grantable OR a.privilege_type NOT IN ('SELECT','INSERT','UPDATE','DELETE')
        OR c.relname = 'schema_migrations'
        OR (c.relname = 'writer_control' AND a.privilege_type <> 'SELECT')
        OR (c.relname = 'audit_log' AND a.privilege_type = 'UPDATE')
        OR (a.privilege_type = 'DELETE' AND c.relname NOT IN ('items','pieces'))))))
  AND NOT EXISTS (
    SELECT FROM pg_catalog.pg_attribute col JOIN pg_catalog.pg_class c ON col.attrelid = c.oid,
      LATERAL pg_catalog.aclexplode(col.attacl) a
    WHERE c.relnamespace = 'agency_os'::regnamespace AND (a.grantee NOT IN (c.relowner, r.oid) OR
      (a.grantee = r.oid AND (a.is_grantable OR a.privilege_type <> 'UPDATE' OR NOT (
        (c.relname = 'writer_control' AND col.attname = 'singleton') OR
        (c.relname = 'audit_log' AND col.attname IN ('operation_id','item','who','was','now','salt')))))))
  AS safe FROM pg_catalog.pg_roles r WHERE r.rolname = 'agency_os_runtime'`

async function ensureNamespace(client: PoolClient) {
  const { rows } = await client.query(`
    SELECT n.nspowner = current_user::regrole AND
      EXISTS (SELECT FROM pg_catalog.pg_class c WHERE c.relnamespace = n.oid
        AND c.relname = 'schema_migrations' AND c.relkind = 'r' AND c.relowner = n.nspowner)
      AND NOT EXISTS (SELECT FROM pg_catalog.pg_class c WHERE c.relnamespace = n.oid AND c.relowner <> n.nspowner)
      AS ours FROM pg_catalog.pg_namespace n WHERE n.nspname = 'agency_os'`)
  if (rows.length) {
    if (!rows[0].ours) throw new Error('SCHEMA_COLLISION')
    return false
  }
  await client.query(`CREATE SCHEMA agency_os;
    REVOKE ALL ON SCHEMA agency_os FROM PUBLIC;
    CREATE TABLE agency_os.schema_migrations (
      filename text PRIMARY KEY, sha256_raw text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now(),
      release_id text NOT NULL
    )`)
  return true
}

const digest = (raw: string) => createHash('sha256').update(raw, 'utf8').digest('hex')

/** Each prefix is committed independently. A failed first prefix leaves no namespace behind. */
export async function migrate(pool: Pool, releaseId: string, through: number = migrations.length) {
  if (!releaseId || !Number.isInteger(through) || through < 1 || through > migrations.length) throw new Error('INVALID_MIGRATION')
  const client = await pool.connect(), applied: string[] = []
  let discard = false
  try {
    for (;;) {
      await client.query('BEGIN')
      await client.query('SET LOCAL ROLE agency_os_migrator')
      await client.query('SET LOCAL search_path = agency_os')
      await client.query("SELECT pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('agency_os.migrate'))")
      const fresh = await ensureNamespace(client)
      const { rows } = await client.query('SELECT filename, sha256_raw FROM agency_os.schema_migrations ORDER BY filename')
      if (!fresh && !rows.length) throw new Error('SCHEMA_COLLISION')
      for (const [i, row] of rows.entries()) {
        const step = migrations[i]
        if (!step || step.filename !== row.filename || digest(step.sql) !== row.sha256_raw) throw new Error('MIGRATION_DIGEST_MISMATCH')
      }
      if (rows.length < through) {
        const step = migrations[rows.length]!
        await client.query(step.sql)
        if (fresh) {
          await client.query(grants)
          await client.query('INSERT INTO agency_os.writer_control VALUES (1, 1, $1, 1)', [releaseId])
        }
        await client.query('INSERT INTO agency_os.schema_migrations(filename, sha256_raw, release_id) VALUES ($1,$2,$3)',
          [step.filename, digest(step.sql), releaseId])
        applied.push(step.filename)
      }
      if (!(await client.query(runtimeCheck)).rows[0]?.safe) throw new Error('UNSAFE_RUNTIME_GRANTS')
      await client.query('COMMIT')
      if (rows.length + 1 >= through) return applied
    }
  } catch (error) {
    try { await client.query('ROLLBACK') } catch { discard = true }
    throw error
  } finally { client.release(discard) }
}
