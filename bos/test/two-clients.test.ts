import { join } from 'node:path'
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { expect, it } from 'vitest'
import { readLock } from '../bin/laid.mjs'
import { newOs } from '../bin/new-os.mjs'
import { planOf } from '../bin/update-os.mjs'
import { clients, command, customise, kit, read, snapshot } from './two-clients/clients.mjs'

// The historical run in two-clients/full.mjs applies both updates and boots all four installations.
// Here only stage the file being offered, so a routine check needn't copy or build another kit.
it('the shop shares a search helper while the agency keeps its own edit in the same file', () => {
  const root = mkdtempSync(join(tmpdir(), 'two-apps-'))
  try {
    const path = 'src/base/fold.ts', file = join(kit, 'bos/workspace', path)
    const apps = clients.map((client: { trade: string; label: string }) => {
      const app = join(root, client.trade)
      newOs(app, { as: client.trade, name: client.label + 'Trial', noLibrary: true })
      const guide = read(join(app, 'AGENTS.md'))
      for (const phrase of ["instead: 'calendar'", ' --back', ' --into ', ' --look', 'Settings → Blocks']) expect(guide).toContain(phrase)
      expect(JSON.parse(read(join(app, 'package.json'))).devDependencies['@types/pg']).toBeTruthy()
      customise(app, guide, client)
      return { app, own: snapshot(join(app, 'own')) }
    })
    const [shop, agency] = apps
    const fresh = join(root, 'bos/workspace')
    mkdirSync(join(root, 'bos/bin'), { recursive: true })
    cpSync(join(kit, 'bos/bin/new-os.mjs'), join(root, 'bos/bin/new-os.mjs'))
    cpSync(file, join(fresh, path))
    command(kit, 'give-os', shop!.app, path, '--into', root)
    expect(read(join(fresh, path))).toEqual(read(join(shop!.app, path)))
    for (const { app, own } of apps) {
      const lock = readLock(app)
      const { plan, laying } = planOf(app, fresh, { ...lock, files: { [path]: lock.files[path] } }, {
        beside: root, older: () => Buffer.from(read(file)),
      })
      expect(plan.both).toEqual([])
      expect(plan.blind).toEqual([])
      if (app === agency!.app) {
        expect(plan.merged).toEqual([path])
        writeFileSync(join(app, path), laying.get(path))
        expect(read(join(app, path))).toContain('sameWords')
      }
      expect(read(join(app, path))).toContain('foldedWords')
      expect(snapshot(join(app, 'own'))).toEqual(own)
    }
  } finally { rmSync(root, { recursive: true, force: true }) }
}, 60_000)
