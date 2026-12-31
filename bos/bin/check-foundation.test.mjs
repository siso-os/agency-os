// Runs the foundation check under `node --test` so Bedrock's `strict-test-assert` sees a real passing test case.
import { execFileSync } from 'node:child_process'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

test('foundation checks pass and match .upstream-graft.json', () => {
  const out = execFileSync(process.execPath, [fileURLToPath(new URL('./check-foundation.mjs', import.meta.url))], { encoding: 'utf8', cwd: fileURLToPath(new URL('../workspace', import.meta.url)) })
  if (!out.includes('Passed ')) throw new Error('Foundation checks did not report Passed')
})
