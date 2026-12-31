// Small generated workspace so every path runs through the real planner, snapshot and rollback.
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { filesIn, hash, leftBehind, readLock, writeLock } from '../bin/laid.mjs'
import { formatSummary, rollbackUpdate, runUpdate } from '../bin/update.mjs'

vi.mock('../bin/new-os.mjs', async original => ({
  ...await original<object>(),
  newOs(folder: string, options: { noWhatsapp: boolean }) {
    if (!options.noWhatsapp) cpSync(new URL('../workspace/connect/whatsapp/', import.meta.url), join(folder, 'connect/whatsapp'), { recursive: true })
    mkdirSync(join(folder, 'src/server'), { recursive: true })
    writeFileSync(join(folder, 'package.json'), JSON.stringify({ engines:{node:'>=22.18'}, dependencies: { react: '20' }, devDependencies: { helper: '2' }, scripts: { start: 'node blocks/bos/bin/follow.mjs --start' } }))
    writeFileSync(join(folder, 'src/server/server.ts'), 'upstream')
    writeFileSync(join(folder, 'src/server/steps.ts'), 'export const STEPS = [\n { what: "first" },\n]\n')
  },
}))

let dir: string
const file = (name:string) => join(dir, name)
const server = 'src/server/server.ts'
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'truth-'))
  mkdirSync(file('src/server'), { recursive: true })
  mkdirSync(file('own'))
  writeFileSync(file('package.json'), '{"dependencies":{"react":"18"},"scripts":{"start":"our command"}}')
  writeFileSync(file(server), 'before')
  writeLock(dir, { kit: 'unknown', name: 'Example', files: { [server]: hash('before') } })
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

it('previews the exact dependency additions, first database step and overlapping edits', () => {
  writeFileSync(file(server), 'ours')
  const look = runUpdate(dir, { look: true })
  expect(look.packagesChanged).toBe(true)
  expect(look.packageChanges).toEqual(['devDependencies.helper@2'])
  expect(look.dbStepAdded).toEqual({ from: 0, to: 1 })
  expect(look.clashes[0]).toContain(server)
  expect(formatSummary(look)).toContain('helper@2')
  expect(existsSync(file('src/server/steps.ts'))).toBe(false)
  const result = runUpdate(dir)
  for (const key of ['packageChanges','dbStepAdded','clashes','merged','replaced'] as const) expect(result[key]).toEqual(look[key])
})

it('undo restores private executable permissions, even when the updated file already exists', () => {
  chmodSync(file(server), 0o700)
  runUpdate(dir)
  expect(rollbackUpdate(dir).ok).toBe(true)
  expect(readFileSync(file(server), 'utf8')).toBe('before')
  expect(statSync(file(server)).mode & 0o777).toBe(0o700)
})

it('keeps a partial release pending through repeated previews until the owner resolves it', async () => {
  const { installation } = await import('../bin/follow.mjs')
  writeFileSync(file(server), 'ours')
  const up = runUpdate(dir), target = up.kinds[0].to
  expect(readLock(dir)).toMatchObject({ kit: 'unknown', pending: target, open: { [server]: { kit: 'unknown' } } })
  expect(installation(dir)).toEqual({ version: 'unknown', target, open: 1 })
  const again = runUpdate(dir, { look: true })
  expect(again.open).toEqual([server])
  expect(formatSummary(again)).toContain('except')
  expect(formatSummary(again)).not.toContain('already up to date')
  rmSync(file('.os-kit-new/' + server))
  runUpdate(dir)
  expect(installation(dir)).toEqual({ version: target })
  expect(readFileSync(file(server), 'utf8')).toBe('ours')
})

const oldStart = 'node --disable-warning=ExperimentalWarning dist-server/start.js'
it.each([true,false])('offers known defaults, keeps config, requires consent, and can undo (tracked %s)', tracked => {
  const old = file('own/whatsapp')
  cpSync(new URL('../workspace/connect/whatsapp/', import.meta.url), old, { recursive:true })
  writeFileSync(file('own/whatsapp/config.ts'), 'local')
  if (tracked) {
    const lock = readLock(dir)
    for (const name of ['block.tsx','server.ts']) lock.files['own/whatsapp/'+name] = hash(readFileSync(join(old,name)))
    writeLock(dir, lock)
  }
  writeFileSync(file('package.json'), JSON.stringify({ scripts:{start:oldStart} }))
  const offered = runUpdate(dir)
  expect(formatSummary(offered)).toContain('--adopt-defaults')
  expect(formatSummary(offered)).toContain('--adopt-start')
  expect(existsSync(join(old,'block.tsx'))).toBe(true)
  expect(JSON.parse(readFileSync(file('package.json'),'utf8')).scripts.start).toBe(oldStart)
  const result = runUpdate(dir, { adoptDefaults:true, adoptStart:true })
  expect(formatSummary(result)).toContain('connect/whatsapp')
  expect(existsSync(join(old,'server.ts'))).toBe(false)
  expect(existsSync(file('connect/whatsapp/server.ts'))).toBe(true)
  expect(readFileSync(join(old,'config.ts'),'utf8')).toBe('local')
  expect(JSON.parse(readFileSync(file('package.json'),'utf8')).scripts.start).toContain('follow.mjs --start')
  expect(rollbackUpdate(dir).ok).toBe(true)
  expect(existsSync(join(old,'server.ts'))).toBe(true)
  expect(JSON.parse(readFileSync(file('package.json'),'utf8')).scripts.start).toBe(oldStart)
})
it('never adopts changed code or a custom start command', () => {
  cpSync(new URL('../workspace/connect/whatsapp/', import.meta.url), file('own/whatsapp'), { recursive:true })
  writeFileSync(file('own/whatsapp/wire.ts'), 'private')
  const result = runUpdate(dir, { adoptDefaults:true, adoptStart:true })
  expect(formatSummary(result)).toContain('own/whatsapp')
  expect(readFileSync(file('own/whatsapp/wire.ts'),'utf8')).toBe('private')
  expect(existsSync(file('own/whatsapp/server.ts'))).toBe(true)
  expect(JSON.parse(readFileSync(file('package.json'),'utf8')).scripts.start).toBe('our command')
})

it('does not promote a legacy partial lock or replace a resolution in progress on retry', async () => {
  const { installation } = await import('../bin/follow.mjs')
  writeFileSync(file(server), 'ours')
  const first = runUpdate(dir)
  const lock = readLock(dir), target = lock.pending
  // Earlier updaters stamped the target even with unresolved files.
  lock.kit = target
  delete lock.pending
  delete lock.open[server].draft
  writeLock(dir, lock)
  const side = file('.os-kit-new/' + server)
  writeFileSync(side, 'resolution in progress')
  const retry = runUpdate(dir)
  expect(readFileSync(side,'utf8')).toBe('resolution in progress')
  expect(installation(dir)).toEqual({version:'partial',target,open:1})
  expect(formatSummary(first)).not.toContain('updated app')
  expect(formatSummary(retry)).toContain('run the update again')
})

it('keeps the opt-in flags in the preview command', () => {
  writeFileSync(file('package.json'), JSON.stringify({ scripts:{start:oldStart} }))
  const preview = runUpdate(dir, { look:true, adoptDefaults:true, adoptStart:true })
  expect(preview.nextSteps[0]).toContain('--adopt-defaults --adopt-start')
})

it('gives the same migration notice to the app planner and reports runtime changes before writing', async () => {
  const { update } = await import('../bin/update-os.mjs')
  writeFileSync(file('package.json'), JSON.stringify({engines:{node:'>=18'}}))
  const look = runUpdate(dir,{look:true})
  expect(update(dir,{look:true}).dbStepAdded).toEqual(look.dbStepAdded)
  expect(formatSummary(look)).toContain('>=22.18')
  expect(runUpdate(dir).notices).toEqual(look.notices)
})

it('never lists or sends what Python leaves beside our files', () => {
  mkdirSync(file('ops/machine/__pycache__'), { recursive: true })
  writeFileSync(file('ops/machine/install.py'), 'ours')
  writeFileSync(file('ops/machine/__pycache__/install.cpython-314.pyc'), 'left behind')
  expect(filesIn(file('ops'))).toEqual(['machine/install.py'])
  expect(['ops/machine/__pycache__', 'ops/machine/__pycache__/a.pyc', 'ops/machine/install.py'].map(leftBehind)).toEqual([true, true, false])
})
