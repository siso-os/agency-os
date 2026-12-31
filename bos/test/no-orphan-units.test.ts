// A unit of the workspace that nobody opens is work no business ever sees. Each has a door and somebody outside it who comes in, or stands on
// the list below, which only gets shorter.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { basename, dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const kit = resolve(dirname(fileURLToPath(import.meta.url)), '../..'), UNITS = 'bos/workspace/src'
const BOS = (JSON.parse(readFileSync(join(kit, 'bos/package.json'), 'utf8')) as { name: string }).name

// Built before this rule and not yet opened anywhere. Take a name off when its unit is wired, and lower MOST with it. Never add one, never
// raise MOST: a new unit is wired in the change that brings it.
const MOST = 4
const WAITING = ['ad-attribution', 'demo-sandbox', 'enterprise', 'intake']

interface Unit { id: string; door: unknown }
interface Code { /** From the kit's folder, with `/`. */ path: string; text: string }
const isTest = (path: string) => /(^|\/)(tests?|__tests__)\/|\.(test|spec)\.\w+$/.test(path)
const SPEC = /(?:\bfrom|\bimport|\bimport\s*\(|@import)\s*(['"`])([^'"`\n]+)\1/g
const bare = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
/** Who opens each unit from outside it, tests left out. */
export function callersOf(files: Code[]): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>()
  for (const { path, text } of files) {
    if (isTest(path)) continue
    for (const [, , spec] of bare(text).matchAll(SPEC)) {
      const to = spec!.startsWith('.') ? relative(kit, resolve(kit, dirname(path), spec!)).split(sep).join('/') : spec!.startsWith(`${BOS}/`) ? `bos/${spec!.slice(BOS.length + 1)}` : ''
      if (!to.startsWith(`${UNITS}/`)) continue
      const id = to.slice(UNITS.length + 1).split('/')[0]!
      if (!path.startsWith(`${UNITS}/${id}/`)) out.set(id, (out.get(id) ?? new Set()).add(path))
    }
  }
  return out
}
/** What asks for the kit by a path. In a made app the workspace lies in `src/` and the kit in `blocks/`, so only its name leads there from both. */
export const byPath = (files: Code[]): string[] => files.filter(({ path }) => path.startsWith(`${UNITS}/`) && !isTest(path)).flatMap(({ path, text }) => [...bare(text).matchAll(SPEC)]
  .filter(([, , spec]) => spec!.startsWith('.') && !relative(kit, resolve(kit, dirname(path), spec!)).split(sep).join('/').startsWith('bos/workspace/')).map(([, , spec]) => `${path}: ${spec}`))
export function orphans(units: Unit[], callers: Map<string, Set<string>>, waiting: string[]): string[] {
  return units.filter((one) => !waiting.includes(one.id)).flatMap(({ id, door }) => {
    if (!Array.isArray(door) || !door.length) return [`${id}: its door is empty, so no part of the app may open it`]
    return callers.get(id)?.size ? [] : [`${id}: only tests open it, or nobody does`]
  })
}

const SKIP = new Set(['node_modules', 'dist', '_archive', 'engines', '.git'])
const walk = (folder: string): string[] => readdirSync(folder, { withFileTypes: true }).flatMap((one) => (one.isDirectory() ? (SKIP.has(one.name) ? [] : walk(join(folder, one.name))) : /\.(m?[jt]s|[jt]sx|css)$/.test(one.name) ? [join(folder, one.name)] : []))
const around = resolve(kit, '..'), beside = basename(around) === 'packages' ? readdirSync(around, { withFileTypes: true }).filter((one) => one.isDirectory() && one.name !== basename(kit) && !SKIP.has(one.name)).map((one) => join(around, one.name)) : []
const code = (folders: string[]) => Promise.all(folders.flatMap(walk).map((file) => ({ path: relative(kit, file).split(sep).join('/'), file })).filter(({ path }) => !isTest(path)).map(async ({ path, file }) => ({ path, text: await readFile(file, 'utf8') })))
const units = readdirSync(join(kit, UNITS)).filter((id) => existsSync(join(kit, UNITS, id, 'unit.json'))).map((id) => ({ id, door: (JSON.parse(readFileSync(join(kit, UNITS, id, 'unit.json'), 'utf8')) as { door?: unknown }).door }))

describe('no unit without somebody who opens it', () => {
  it('holds for every unit of the workspace', async () => {
    expect(units.length).toBeGreaterThan(100)
    // The kit first; the packages beside it are only read for a unit nobody in the kit opens.
    const inside = callersOf(await code([kit])), left = orphans(units, inside, WAITING).length ? callersOf(await code(beside)) : inside
    const all = new Map(units.map(({ id }) => [id, new Set([...inside.get(id) ?? [], ...left.get(id) ?? []])]))
    expect(orphans(units, all, WAITING), 'wire it into a page, a server or a command in the same change').toEqual([])
  }, 180_000)

  it('asks for the kit by its name, so that an app made from it still builds', async () => {
    expect(byPath(await code([join(kit, UNITS)])), `import it from '${BOS}' and put it in that door when it is not there yet`).toEqual([])
    // Built from parts so host/test/scratch-paths.test.ts does not see a test-file literal climbing out of the block.
    const up = (n: number, rest: string) => [...Array(n).fill('..'), rest].join('/')
    const text = `import { grip } from '${up(3, 'src/ops/grip.ts')}'\nimport { key } from '${up(2, 'packages/keys.ts')}'\nimport { desk } from '${BOS}/desk'`
    expect(byPath([{ path: `${UNITS}/calendar/hands.ts`, text }])).toEqual([`${UNITS}/calendar/hands.ts: ${up(3, 'src/ops/grip.ts')}`])
  })

  it('lets the list of those still waiting only get shorter', () => {
    expect(MOST).toBeLessThanOrEqual(4); expect(new Set(WAITING).size).toBe(WAITING.length); expect(WAITING.length).toBeLessThanOrEqual(MOST)
    expect(WAITING.filter((id) => !units.some((one) => one.id === id)), 'gone from the kit: take the name off').toEqual([])
  })

  const file = (path: string, text: string): Code => ({ path, text }), page = `${UNITS}/home/home.tsx`
  it('refuses a new unit with an empty door, by name, however many open it', () => {
    const callers = callersOf([file(page, "import { lost } from '../lost/index.ts'")])
    expect(orphans([{ id: 'lost', door: [] }], callers, WAITING)).toEqual(['lost: its door is empty, so no part of the app may open it']); expect(orphans([{ id: 'lost', door: undefined }], callers, WAITING)).toHaveLength(1)
  })
  it('refuses a door that only tests, the unit itself or a remark come in by', () => {
    const spoken = [file('bos/test/lost.test.ts', "import { lost } from '../workspace/src/lost/index.ts'"), file(`${UNITS}/lost/more.ts`, "import { lost } from '../lost/index.ts'"), file(page, "// import { lost } from '../lost/index.ts'\nimport { lostly } from '../lostly/index.ts'")]
    expect(orphans([{ id: 'lost', door: ['index.ts'] }], callersOf(spoken), WAITING)).toEqual(['lost: only tests open it, or nobody does'])
  })
  it.each(["import { found } from '../found/index.ts'", "export * from '../found/index.ts'", "const page = late(() => import('../found/page.tsx'))", "import '../found/found.css'", `import { found } from '${BOS}/workspace/src/found/index.ts'`])('takes a real caller: %s', (text) => {
    expect(orphans([{ id: 'found', door: ['index.ts'] }], callersOf([file(page, text)]), WAITING)).toEqual([])
  })
})
