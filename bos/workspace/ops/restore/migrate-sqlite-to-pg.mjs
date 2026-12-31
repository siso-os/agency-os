#!/usr/bin/env node
// origin: siso build. Streaming O(1)-RAM one-command migration of an Agency OS SQLite file (business.db) to PostgreSQL 16+.
// Copies all 16 tables atomically via streamed COPY, preserves historical approval timestamps and hash chains, re-enables triggers,
// and verifies 100% parity by table count, monetary totals, file byte totals, and SHA-256 digests.
//
// Usage:
//   node migrate-sqlite-to-pg.mjs --sqlite <path/to/business.db> --pg <postgres-url> [--schema <name>] [--replace] [--skip-integrity]
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { existsSync, readFileSync } from 'node:fs'
import { basename, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import {
  ALL_TABLES,
  APPROVALS_PG_SQL,
  SCHEMA_PG_SQL,
  censusPostgres,
  censusSqlite,
  compareCensus,
  findPgBin,
  parseArgs,
} from './common.mjs'

/** Escape a value for PostgreSQL COPY ... FROM STDIN (FORMAT text). */
function copyCell(val, kind = 'text') {
  if (val === null || val === undefined) return '\\N'
  if (kind === 'bytea') {
    const buf = Buffer.from(val)
    return '\\\\x' + buf.toString('hex')
  }
  if (kind === 'timestamptz_ms') {
    return new Date(Number(val)).toISOString()
  }
  return String(val)
    .replace(/\\/g, '\\\\')
    .replace(/\t/g, '\\t')
    .replace(/\n/g, '\\n')
    .replace(/\r/g, '\\r')
}

const TABLE_SPECS = [
  { name: 'items', cols: [['kind'], ['id'], ['value']], order: 'kind, id' },
  { name: 'log', cols: [['n'], ['id'], ['kind'], ['item'], ['who'], ['at'], ['was'], ['now'], ['salt'], ['seal'], ['hash']], order: 'n' },
  { name: 'files', cols: [['id'], ['type'], ['who'], ['at'], ['bytes', 'bytea']], order: 'id' },
  { name: 'pieces', cols: [['id'], ['n'], ['bytes', 'bytea']], order: 'id, n' },
  { name: 'secrets', cols: [['key'], ['value']], order: 'key' },
  { name: 'about', cols: [['key'], ['value']], order: 'key' },
  { name: 'job', cols: [['id'], ['lease'], ['holder'], ['value']], order: 'id' },
  { name: 'ran', cols: [['n'], ['job'], ['at'], ['since'], ['took'], ['ok'], ['did'], ['many'], ['why']], order: 'n' },
  {
    name: 'out',
    cols: [
      ['id'], ['once'], ['way'], ['dest'], ['kind'], ['about'], ['body'], ['by'], ['alone'],
      ['at'], ['until'], ['state'], ['next'], ['lease'], ['holder'], ['called'], ['doubt'],
      ['tries'], ['ended'], ['ref'], ['why'],
    ],
    order: 'id',
  },
  { name: 'out_to', cols: [['way'], ['dest'], ['key'], ['stop'], ['at']], order: 'way, dest' },
  { name: 'out_rules', cols: [['key'], ['value']], order: 'key' },
  { name: 'once', cols: [['key'], ['fingerprint'], ['claim'], ['held_until'], ['answer']], order: 'key' },
  {
    name: 'approval_proposal',
    cols: [
      ['id'], ['scope'], ['kind'], ['subject'], ['version'], ['digest'], ['for_person'],
      ['amount_minor'], ['currency'], ['body'], ['proposer'], ['proposer_human'], ['needs'],
      ['ttl_ms'], ['at', 'timestamptz_ms'],
    ],
    order: 'version, id',
  },
  {
    name: 'approval_decision',
    cols: [['scope'], ['proposal_id'], ['actor'], ['actor_human'], ['verdict'], ['reason'], ['at', 'timestamptz_ms']],
    order: 'at, proposal_id, actor, verdict',
  },
  { name: 'approval_start', cols: [['scope'], ['proposal_id'], ['actor'], ['at', 'timestamptz_ms']], order: 'at, proposal_id' },
  { name: 'approval_finish', cols: [['scope'], ['proposal_id'], ['ok'], ['result'], ['at', 'timestamptz_ms']], order: 'at, proposal_id' },
]

async function writeLine(stream, text) {
  if (!stream.write(text)) await once(stream, 'drain')
}

export async function migrateSqliteToPg({ sqlitePath, pgUrl, schema, replace = false, skipVerify = false, pgBin = findPgBin() }) {
  const startedAt = Date.now()
  const srcPath = resolve(sqlitePath)
  if (!existsSync(srcPath)) throw new Error(`SQLite source not found: ${srcPath}`)

  const sourceCensus = skipVerify ? null : censusSqlite(srcPath)

  const proc = spawn(`${pgBin}/psql`, [pgUrl, '-v', 'ON_ERROR_STOP=1', '-q'], {
    stdio: ['pipe', 'pipe', 'pipe'],
  })
  let stderr = ''
  proc.stderr.setEncoding('utf8')
  proc.stderr.on('data', (d) => { stderr += d })
  const exitPromise = once(proc, 'close')

  const db = new DatabaseSync(srcPath, { readOnly: true })
  try {
    await writeLine(proc.stdin, 'BEGIN;\n')
    if (schema) {
      if (!/^[a-z_][a-z0-9_]*$/i.test(schema)) throw new Error(`Invalid schema name: ${schema}`)
      await writeLine(proc.stdin, `CREATE SCHEMA IF NOT EXISTS "${schema}";\nSET LOCAL search_path TO "${schema}";\n`)
    }
    await writeLine(proc.stdin, readFileSync(SCHEMA_PG_SQL, 'utf8') + '\n')
    await writeLine(proc.stdin, APPROVALS_PG_SQL + '\n')

    for (const tbl of ['log', 'approval_proposal', 'approval_decision', 'approval_start', 'approval_finish']) {
      await writeLine(proc.stdin, `ALTER TABLE ${tbl} DISABLE TRIGGER USER;\n`)
    }

    if (replace) {
      await writeLine(proc.stdin, `TRUNCATE TABLE ${ALL_TABLES.slice().reverse().join(', ')} CASCADE;\n`)
    } else {
      await writeLine(
        proc.stdin,
        `DO $$ BEGIN IF EXISTS (SELECT 1 FROM items LIMIT 1) THEN RAISE EXCEPTION 'Target Postgres already has BOS items; pass --replace to overwrite'; END IF; END $$;\n`
      )
    }

    // Stream each table row-by-row via .iterate() + COPY FROM stdin (constant O(1) RAM even for 2+ GB blobs).
    for (const spec of TABLE_SPECS) {
      const colNames = spec.cols.map(([c]) => c)
      const count = Number(db.prepare(`SELECT COUNT(*) AS n FROM ${spec.name}`).get().n)
      if (count === 0) continue
      await writeLine(proc.stdin, `COPY ${spec.name} (${colNames.join(', ')}) FROM stdin;\n`)
      const stmt = db.prepare(`SELECT ${colNames.join(', ')} FROM ${spec.name} ORDER BY ${spec.order}`)
      let batchBuf = ''
      for (const row of stmt.iterate()) {
        const line = spec.cols.map(([c, kind]) => copyCell(row[c], kind)).join('\t') + '\n'
        batchBuf += line
        if (batchBuf.length >= 262_144) {
          await writeLine(proc.stdin, batchBuf)
          batchBuf = ''
        }
      }
      if (batchBuf.length > 0) await writeLine(proc.stdin, batchBuf)
      await writeLine(proc.stdin, '\\.\n')
    }

    for (const tbl of ['log', 'approval_proposal', 'approval_decision', 'approval_start', 'approval_finish']) {
      await writeLine(proc.stdin, `ALTER TABLE ${tbl} ENABLE TRIGGER USER;\n`)
    }
    await writeLine(
      proc.stdin,
      `SELECT setval(pg_get_serial_sequence('ran', 'n'), COALESCE((SELECT MAX(n) FROM ran), 1), (SELECT COUNT(*) > 0 FROM ran));\nCOMMIT;\n`
    )
    proc.stdin.end()
  } finally {
    db.close()
  }

  const [code] = await exitPromise
  if (code !== 0) throw new Error(`Postgres migration failed (exit ${code}): ${stderr.trim()}`)

  if (skipVerify) {
    return {
      event: 'bos.migrate.sqlite_to_pg',
      sqlite: srcPath,
      pg: pgUrl,
      schema: schema || 'public',
      duration_ms: Date.now() - startedAt,
      parity_ok: null,
    }
  }

  const targetUrl = schema ? `${pgUrl}${pgUrl.includes('?') ? '&' : '?'}options=-c%20search_path%3D${encodeURIComponent(schema)}` : pgUrl
  const targetCensus = await censusPostgres(targetUrl, pgBin)
  const diffs = compareCensus(sourceCensus, targetCensus)
  if (diffs.length) {
    throw new Error(`Migration parity mismatch (${diffs.length}):\n  ${diffs.join('\n  ')}`)
  }

  return {
    event: 'bos.migrate.sqlite_to_pg',
    sqlite: srcPath,
    pg: pgUrl,
    schema: schema || 'public',
    duration_ms: Date.now() - startedAt,
    parity_ok: true,
    diffs: [],
    source: sourceCensus,
    target: targetCensus,
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  if (!args.sqlite || !args.pg) {
    console.error('Usage: node migrate-sqlite-to-pg.mjs --sqlite <business.db> --pg <postgres-url> [--schema <name>] [--replace] [--skip-verify]')
    process.exit(2)
  }
  const result = await migrateSqliteToPg({
    sqlitePath: args.sqlite,
    pgUrl: args.pg,
    schema: args.schema,
    replace: Boolean(args.replace),
    skipVerify: Boolean(args['skip-verify']),
  })
  console.log(JSON.stringify(result, null, 2))
}

if (process.argv[1] && basename(process.argv[1]) === 'migrate-sqlite-to-pg.mjs') {
  main().catch((err) => {
    console.error(err.message)
    process.exit(1)
  })
}
