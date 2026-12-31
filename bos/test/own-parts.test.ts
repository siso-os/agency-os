// A client's own plain JavaScript counts as used when something that runs imports it, and only then (`npm run check`, the connected step).
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, expect, it } from 'vitest'
import { ownParts } from '../bin/check-app.mjs'

const app = mkdtempSync(join(tmpdir(), 'own-parts-'))
afterEach(() => rmSync(app, { recursive: true, force: true }))
const CHECK = join(import.meta.dirname, '../bin/verify/code-grader/bin/connected-check.ts')

it('a rule file that the server imports is used; one that nothing imports, or only its twin, is not', () => {
  for (const [path, text] of Object.entries({
    'src/main.tsx': "import '../own/watch/block.tsx'\n", 'src/server/start.ts': 'export {}\n',
    'own/watch/block.tsx': "import { late } from './late.ts'\nexport default late\n",
    'own/watch/late.ts': "import { old } from './rules.mjs'\nexport const late = old\n",
    'own/watch/rules.mjs': "import { day } from './day.mjs'\nexport const old = day\n", 'own/watch/rules.d.mts': 'export const old: number\n',
    'own/watch/day.mjs': 'export const day = 1\n',
    'own/watch/ping.mjs': "import './pong.mjs'\n", 'own/watch/pong.mjs': "import './ping.mjs'\n",
    'own/watch/said.mjs': 'export {}\n', 'own/watch/note.ts': "// import './said.mjs'\nexport {}\n",
  })) { mkdirSync(dirname(join(app, path)), { recursive: true }); writeFileSync(join(app, path), text) }
  const config = join(app, 'parts.json'); writeFileSync(config, JSON.stringify(ownParts(app)))
  let said = ''
  try { execFileSync(process.execPath, ['--no-warnings', CHECK, '--repo', app, '--config', config, '--json'], { encoding: 'utf8' }) } catch (error) { said = (error as { stdout: string }).stdout }
  const parts = (JSON.parse(said) as { parts: { path: string; status: string }[] }).parts
  expect(parts.filter((one) => one.status === 'connected').map((one) => one.path).sort()).toEqual(['own/watch/day.mjs', 'own/watch/late.ts', 'own/watch/rules.mjs'])
  expect(parts.filter((one) => one.status !== 'connected').map((one) => one.path).sort()).toEqual(['own/watch/note.ts', 'own/watch/ping.mjs', 'own/watch/pong.mjs', 'own/watch/said.mjs'])
}, 60_000)
