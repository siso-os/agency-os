// Node reads our TypeScript by taking the types out, and what does that in Node 22 stumbles over a few lines that TypeScript itself takes: "for (const of of [" is
// one. Then the server does not start there, and nothing else says so before.
import { readdirSync, readFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
import { join } from 'node:path'
import { expect, it } from 'vitest'

const SRC = join(import.meta.dirname, '../workspace/src')
const reads = (text: string) => { try { stripTypeScriptTypes(text); return true } catch { return false } }

it('has no line that Node cannot read', () => {
  const files = readdirSync(SRC, { recursive: true, encoding: 'utf8' }).filter((one) => /\.ts$/.test(one) && !/\.(?:d|test)\.ts$/.test(one))
  expect(files.length).toBeGreaterThan(400)
  expect(files.filter((one) => !reads(readFileSync(join(SRC, one), 'utf8')))).toEqual([])
  expect(reads('const = 1')).toBe(false)
})
