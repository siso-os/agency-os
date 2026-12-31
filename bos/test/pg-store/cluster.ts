import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { randomBytes } from 'node:crypto'
import pg from 'pg'
import { pgStore } from '../../workspace/src/server/pg-store/pg-store.ts'
import { migrate } from '../../workspace/src/server/pg-store/migrate.ts'

export const release = 'demo-erp'
export const key = randomBytes(32)
export const writer = { tenantId: 'northstar', scope: 'east', writerEpoch: 1, releaseId: release }
export const probe = { tenantId: writer.tenantId, scope: writer.scope, readonly: true } as const

// Private Unix socket only. Never pick up a developer's PGHOST, user or database.
// Any PostgreSQL 16 will do, also one that is installed and not on the path (Debian and Ubuntu keep it beside).
const BESIDE = '/usr/lib/postgresql/16/bin', at = (cmd: string) => existsSync(join(BESIDE, cmd)) ? join(BESIDE, cmd) : cmd
// The clock of the tests is UTC, wherever they run.
process.env.TZ = 'UTC'

export async function cluster(install = true) {
  const run = (cmd: string, ...args: string[]) => execFileSync(at(cmd), args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
  if (new Date(2026, 6, 1).getTimezoneOffset() !== 0 || !/ 16\.\d+/.test(run('postgres', '--version'))) throw new Error('Requires UTC and PostgreSQL 16')
  const root = mkdtempSync(join(process.env.PG_TEST_TMP || '/tmp', 'tmp-e1-pg-')), data = join(root, 'data')
  // The tests stop the server on purpose. A connection that waits hears of it (57P01), and that is not a fault.
  const pool = (user: string) => {
    const made = new pg.Pool({ user, host: root, port: 5432, database: 'postgres', ssl: false })
    made.on('error', (error: Error & { code?: string }) => { if (error.code !== '57P01') throw error })
    return made
  }
  let admin = pool('installer'), runtime = pool('agency_os_runtime')
  const start = () => run('pg_ctl', '-D', data, '-l', join(root, 'server.log'), '-o', `-h '' -k ${root} -p 5432 -c fsync=off -c synchronous_commit=off -c full_page_writes=off -c shared_buffers=32MB`, '-w', 'start')
  async function stop() {
    try { await Promise.all([admin.end(), runtime.end()]) }
    finally {
      if (existsSync(join(data, 'postmaster.pid'))) run('pg_ctl', '-D', data, '-m', 'fast', '-w', 'stop')
    }
  }
  async function close() {
    try { await stop() }
    finally { if (!existsSync(join(data, 'postmaster.pid'))) rmSync(root, { recursive: true, force: true }) }
  }
  try {
    run('initdb', '-D', data, '-U', 'installer', '--locale=C', '-E', 'UTF8', '-A', 'trust', '--no-sync')
    start()
    if (!/^16\d{4}$/.test((await admin.query('SHOW server_version_num')).rows[0].server_version_num)) throw new Error('Wrong server version')
    await admin.query(`CREATE ROLE agency_os_migrator NOLOGIN;
      GRANT CREATE ON DATABASE postgres TO agency_os_migrator;
      CREATE ROLE agency_os_runtime LOGIN NOINHERIT;
      ALTER ROLE agency_os_runtime SET search_path = agency_os`)
    if (install) await migrate(admin, release)
    return {
      get admin() { return admin }, get runtime() { return runtime },
      get store() { return pgStore(runtime, key) },
      async restart() {
        await stop()
        admin = pool('installer')
        runtime = pool('agency_os_runtime')
        start()
      },
      close,
    }
  } catch (error) { await close(); throw error }
}
export type Cluster = Awaited<ReturnType<typeof cluster>>
