// Every file of the workspace is read by the type check. A folder takes `x.ts` and leaves `x.tsx` beside it out, without a word: five screens stood
// there that way, never checked and never opened. What nothing reads is not used either.
import { execFileSync } from 'node:child_process'
import { readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { expect, it } from 'vitest'

const ROOT = resolve(import.meta.dirname, '../..'), WORKSPACE = join(ROOT, 'bos/workspace')
const files = (folder: string): string[] => readdirSync(folder, { withFileTypes: true }).flatMap((one) => {
  const at = join(folder, one.name)
  if (one.isDirectory()) return one.name === 'node_modules' || one.name === 'optional' ? [] : files(at)
  return /\.tsx?$/.test(one.name) ? [at] : []
})

it('TypeScript reads every file of the workspace', () => {
  const read = new Set(execFileSync(join(ROOT, 'node_modules/.bin/tsc'), ['-p', join(ROOT, 'tsconfig.web.json'), '--listFilesOnly'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 32 << 20 }).split('\n').map((one) => resolve(ROOT, one)))
  expect(files(WORKSPACE).filter((one) => !read.has(one)).map((one) => one.slice(ROOT.length + 1))).toEqual([])
}, 60_000)
