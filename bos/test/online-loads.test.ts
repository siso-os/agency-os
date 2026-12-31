// origin: siso build. packages/online runs parts of the workspace's server in plain Node, which reads .ts and no .tsx. On 30 Dec 2026 a screen went behind
// buying/api.ts, three of its test files could not start, and only the long run on main saw it. This loads what they load, in a second or two.
import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { expect, it } from 'vitest'

const shop = join(import.meta.dirname, '../../../online/tests/shop.mjs') // not in the copy a client gets
it.skipIf(!existsSync(shop))('packages/online still loads the server parts it runs', () => {
  const run = spawnSync(process.execPath, ['--no-warnings', '--input-type=module', '-e', `const { shopOf } = await import(${JSON.stringify(pathToFileURL(shop).href)}); console.log(typeof shopOf); process.exit(0)`], { encoding: 'utf8', timeout: 60_000 })
  expect(run.stderr).toBe('')
  expect(run.stdout).toBe('function\n')
}, 60_000)
