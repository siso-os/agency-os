// `bos/bin/module.mjs new <id>` lays a working empty module (kinds, said, page, server, walk, test, both languages),
// plugs it into the gathering files, compiles and builds cleanly, and `remove <id>` takes it away without a trace.
import { execFile } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { gzipSync } from 'node:zlib'
import { afterAll, describe, expect, it, vi } from 'vitest'
import { createModule, faults, read, removeModule } from '../bin/module.mjs'
import { newOs } from '../bin/new-os.mjs'
import { placesIn } from '../bin/places.mjs'
import { FIRST_PAGE_KB } from './fair.ts'

vi.setConfig({ testTimeout: 300_000, hookTimeout: 300_000 })
const KIT = resolve(fileURLToPath(new URL('../..', import.meta.url)))
const DIR = join(KIT, 'node_modules/.cache', `module-new-${process.pid}`)
afterAll(() => rmSync(DIR, { recursive: true, force: true }))

describe('module.mjs new and remove', () => {
  it('makes an empty module in a workspace app, compiles and builds it without growing the first page, and takes it away cleanly', async () => {
    const app = join(DIR, 'app'), blocks = join(app, 'blocks'), src = join(app, 'src')
    newOs(app, { name: 'Module Probe', look: 'harbour', currency: 'GBP', zone: 'UTC' })

    const lists = ['kinds.ts', 'pages.tsx', 'said-kinds.ts', 'server-kinds.ts']
    const before = Object.fromEntries(lists.map((file) => [file, readFileSync(join(src, file), 'utf8')]))

    const made = createModule('probe', { kit: blocks, name: 'Probe', vi: 'Thử nghiệm', group: 'keep', on: '2026-12-25' })
    expect(made.id).toBe('probe')
    expect(made.kind).toBe('probe')
    for (const file of ['kinds.ts', 'said.ts', 'module.tsx', 'probe.tsx', 'server.ts', 'walk.ts', 'unit.json']) {
      expect(existsSync(join(src, 'probe', file)), file).toBe(true)
    }

    const place = placesIn(src).find((one: { id: string }) => one.id === 'probe')
    expect(place).toEqual({ id: 'probe', en: 'Probe', vi: 'Thử nghiệm', file: 'probe/probe.tsx', aside: false })
    expect(faults(read(blocks)).filter((one: string) => one.includes('probe'))).toEqual([])

    const tscOut = await new Promise<string>((done) => {
      execFile(process.execPath, [join(KIT, 'node_modules/typescript/bin/tsc'), '--noEmit', '-p', app], { maxBuffer: 1 << 24 }, (_, out) => done(out))
    })
    expect(tscOut).toBe('')

    vi.stubEnv('NODE_ENV', 'production')
    try {
      const [{ build }, { default: tailwind }, { default: blocksPlugin }] = await Promise.all([
        import('vite'),
        import('@tailwindcss/vite'),
        import(/* @vite-ignore */ pathToFileURL(join(blocks, 'bos/vite.mjs')).href),
      ])
      type Chunk = { type: string; fileName: string; isEntry?: boolean; imports?: string[]; code?: string }
      const built = await build({ root: app, configFile: false, logLevel: 'silent', plugins: [tailwind(), blocksPlugin({ icons: 'first' })], build: { write: false } }) as unknown as { output: Chunk[] }
      const chunks = new Map(built.output.filter((one) => one.type === 'chunk').map((one) => [one.fileName, one]))
      const first = new Set([[...chunks.values()].find((one) => one.isEntry)!.fileName])
      for (const name of first) for (const next of chunks.get(name)?.imports ?? []) first.add(next)
      const firstKb = [...first].reduce((sum, name) => sum + gzipSync(chunks.get(name)?.code ?? '').length, 0) / 1024
      expect(firstKb).toBeLessThan(FIRST_PAGE_KB)
      const probeChunk = [...chunks.values()].find((one) => one.code?.includes('Items added here will show up on this page.'))
      expect(probeChunk).toBeDefined()
      expect(first.has(probeChunk!.fileName)).toBe(false)
    } finally {
      vi.unstubAllEnvs()
    }

    removeModule('probe', { kit: blocks })
    expect(existsSync(join(src, 'probe'))).toBe(false)
    for (const file of lists) expect(readFileSync(join(src, file), 'utf8')).toBe(before[file])
  })

  it('wires all five gathering files and a test in kit layout, rejects bad or duplicate ids, and restores exact bytes on remove', () => {
    const kit = mkdtempSync(join(tmpdir(), 'module-new-kit-'))
    const put = (rel: string, body: string) => { mkdirSync(dirname(join(kit, rel)), { recursive: true }); writeFileSync(join(kit, rel), body) }
    try {
      put('bos/workspace/src/os.tsx', 'export const os = 1\n')
      put('bos/workspace/src/base/model.ts', "const BASE_KINDS = ['house', 'person']\n")
      put('bos/workspace/src/kinds.ts', "export { retainer } from './retainer/kinds.ts'\n")
      put('bos/workspace/src/pages.tsx', "export { retainer } from './retainer/module.tsx'\n")
      put('bos/workspace/src/said-kinds.ts', "import * as retainer from './retainer/said.ts'\n\nexport const GATHERED_SAID = {\n  ...retainer.said,\n}\n\nexport const GATHERED_LINES = {\n  retainer: retainer.line,\n}\n")
      put('bos/workspace/src/server-kinds.ts', "import * as retainer from './retainer/server.ts'\n\nexport const gatheredSees = () => ({\n  ...retainer.sees,\n})\n\nexport const gatheredWrites = () => ({\n  ...retainer.writes,\n})\n\nexport const gatheredForget = () => ({\n  ...retainer.forget,\n})\n")
      put('bos/test/walk-kinds.ts', "import * as retainer from '../workspace/src/retainer/walk.ts'\n\nexport const gatheredWalk = () => {\n  const all: Record<string, unknown> = {\n    ...retainer.walk,\n  }\n  return all\n}\n")

      const files = ['bos/workspace/src/kinds.ts', 'bos/workspace/src/pages.tsx', 'bos/workspace/src/said-kinds.ts', 'bos/workspace/src/server-kinds.ts', 'bos/test/walk-kinds.ts']
      const before = Object.fromEntries(files.map((rel) => [rel, readFileSync(join(kit, rel), 'utf8')]))

      expect(() => createModule('Bad-Name', { kit })).toThrow('lowercase letters/digits')
      expect(() => createModule('class', { kit })).toThrow('lowercase letters/digits')
      expect(() => createModule('retainer', { kit })).toThrow('already registered')
      expect(() => createModule('notes', { kit, group: 'unknown' })).toThrow('Unknown menu group')

      const made = createModule('notes', { kit, name: 'Notes', vi: 'Ghi chú', on: '2026-12-25' })
      expect(made.testFile).toBe(join(kit, 'bos/test/workspace-notes.test.ts'))
      expect(existsSync(made.testFile!)).toBe(true)
      expect(readFileSync(join(kit, 'bos/workspace/src/kinds.ts'), 'utf8')).toContain("export { notes } from './notes/kinds.ts'")
      expect(readFileSync(join(kit, 'bos/workspace/src/pages.tsx'), 'utf8')).toContain("export { notesModule as notes } from './notes/module.tsx'")
      expect(readFileSync(join(kit, 'bos/workspace/src/said-kinds.ts'), 'utf8')).toContain('notes: notes.line,')
      expect(readFileSync(join(kit, 'bos/workspace/src/server-kinds.ts'), 'utf8')).toContain('...notes.forget,')
      expect(readFileSync(join(kit, 'bos/test/walk-kinds.ts'), 'utf8')).toContain('...notes.walk,')
      expect(() => createModule('notes', { kit })).toThrow('already exists')

      removeModule('notes', { kit })
      expect(existsSync(join(kit, 'bos/workspace/src/notes'))).toBe(false)
      expect(existsSync(join(kit, 'bos/test/workspace-notes.test.ts'))).toBe(false)
      for (const rel of files) expect(readFileSync(join(kit, rel), 'utf8')).toBe(before[rel])
      expect(() => removeModule('notes', { kit })).toThrow('There is no module notes')
    } finally {
      rmSync(kit, { recursive: true, force: true })
    }
  })
})
