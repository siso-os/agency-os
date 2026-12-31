// A script that asks "was I started?" by comparing its address with the typed path says no when it is started through a link:
// it does nothing and exits 0, which reads as a pass. Every script of ours compares the real files, or asks import.meta.main.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, it } from 'vitest'

const HERE = fileURLToPath(new URL('../..', import.meta.url))
function* scripts(dir: string): Generator<string> {
  for (const one of readdirSync(dir, { withFileTypes: true })) {
    if (one.isDirectory()) { if (!/^(node_modules|dist|\.)/.test(one.name)) yield* scripts(join(dir, one.name)) } else if (/\.(mjs|mts)$/.test(one.name)) yield join(dir, one.name)
  }
}
/** True when the file decides that it was started by the text of the path. */
const byText = (code: string) => /import\.meta\.url\s*={2,3}\s*(pathToFileURL|`file:|'file:|new URL)/.test(code) || /={2,3}\s*import\.meta\.url/.test(code)

it('every script also starts through a link', () => {
  const all = [...scripts(HERE)]
  // A house that keeps some of the blocks has some of the scripts.
  // The standalone core also has bos/ for shared utilities, but no BOS workspace.
  const full = existsSync(join(HERE, 'bos', 'package.json'))
  expect(all.length).toBeGreaterThan(full ? 30 : 3)
  expect(all.filter((at) => byText(readFileSync(at, 'utf8'))).map((at) => at.slice(HERE.length))).toEqual([])
})
it('sees the fault when it is there', () => {
  expect(byText(`if (import.meta.url === ${'pathToFileURL'}(process.argv[1]).href) run()`)).toBe(true)
  expect(byText('if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) run()')).toBe(false)
})
