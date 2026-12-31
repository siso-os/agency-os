#!/usr/bin/env node
// Read one JSON bundle on stdin. The only output is the receipt. Exit 0 accepts, 1 rejects.
import { readFileSync } from 'node:fs'
import { runContribution } from './runner.ts'

const raw = readFileSync(0, 'utf8')
let input: unknown
try {
  input = JSON.parse(raw)
} catch {
  // Even an unwrapped patch should receive the specific rejection.
  input = raw
}
const receipt = runContribution(input)
process.stdout.write(JSON.stringify(receipt) + '\n')
process.exitCode = receipt.verdict === 'ACCEPT' ? 0 : 1
