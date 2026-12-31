#!/usr/bin/env node
// origin: siso build. Verify an Agency OS PostgreSQL database (counts, monetary totals, file bytes, SHA-256 log chain).
import { basename } from 'node:path'
import { censusPostgres, findPgBin, parseArgs } from './common.mjs'

async function main() {
  const args = parseArgs(process.argv.slice(2))
  if (!args.pg) {
    console.error('Usage: node verify-pg.mjs --pg <postgres-url>')
    process.exit(2)
  }
  const census = await censusPostgres(args.pg, findPgBin())
  console.log(JSON.stringify(census, null, 2))
}

if (process.argv[1] && basename(process.argv[1]) === 'verify-pg.mjs') {
  main().catch((err) => {
    console.error(err.message)
    process.exit(1)
  })
}
