#!/usr/bin/env node
// origin: siso build. Transparent byte-counting wrapper around OpenSSH sftp-server for measuring exact SFTP wire bandwidth.
// Usage: node sftp-wire-meter.mjs <log-jsonl-path> <sftp-server-bin> [args...]
import { spawn } from 'node:child_process'
import { appendFileSync } from 'node:fs'

const [logFile, serverBin, ...serverArgs] = process.argv.slice(2)
if (!logFile || !serverBin) {
  console.error('Usage: node sftp-wire-meter.mjs <log-jsonl-path> <sftp-server-bin> [args...]')
  process.exit(2)
}

let txBytes = 0
let rxBytes = 0
const startedAt = Date.now()
const child = spawn(serverBin, serverArgs, { stdio: ['pipe', 'pipe', 'inherit'] })

process.stdin.on('data', (chunk) => {
  txBytes += chunk.length
  if (!child.stdin.write(chunk)) {
    process.stdin.pause()
    child.stdin.once('drain', () => process.stdin.resume())
  }
})
process.stdin.on('end', () => { child.stdin.end() })

child.stdout.on('data', (chunk) => {
  rxBytes += chunk.length
  if (!process.stdout.write(chunk)) {
    child.stdout.pause()
    process.stdout.once('drain', () => child.stdout.resume())
  }
})

child.on('close', (code) => {
  try {
    appendFileSync(logFile, JSON.stringify({ at: Date.now(), duration_ms: Date.now() - startedAt, tx_bytes: txBytes, rx_bytes: rxBytes }) + '\n')
  } catch { /* ignore */ }
  process.exit(code ?? 0)
})
