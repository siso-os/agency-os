// The command agents find parts with: it must know every part, answer in the words people use, and never point at one that is not there.
import { execFileSync } from 'node:child_process'
import { readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { BASE, HINTS } from '../src/base.ts'
import { CHART_FOR, CHOSEN } from '../src/chosen.ts'
import { everything, find, pages } from '../bin/parts.mjs'
import blocks, { direct, handsOut, through } from '../vite.mjs'

const KIT = resolve(fileURLToPath(new URL('../..', import.meta.url)))
type Entry = { id: string; name: string; names: string[]; summary: string; from: string; job: string }
const all = everything() as Entry[], ids = new Set(all.map((one) => one.id))
const best = (words: string) => (find(words, all) as { entry: Entry }[]).map((row) => row.entry.id)
const run = (...args: string[]) => execFileSync(process.execPath, ['--no-warnings', join(KIT, 'bos/bin/parts.mjs'), ...args], { encoding: 'utf8', cwd: KIT })

it('the drawing board of an app leaves the page as Chrome allows', () => {
  const folder = join(KIT, 'node_modules/@excalidraw/excalidraw/dist/prod'), asks = readdirSync(folder).filter((name) => name.endsWith('.js') && /window,"unload"/.test(readFileSync(join(folder, name), 'utf8')))
  // A new version that no longer asks for it ends the need for the change in vite.mjs.
  expect(asks.length).toBeGreaterThan(0)
  const change = blocks().transform as (code: string, id: string) => { code: string }
  for (const name of asks) { const { code } = change(readFileSync(join(folder, name), 'utf8'), join(folder, name)); expect(code).not.toMatch(/["']unload["']/); expect(code).toContain('window,"pagehide"'); expect(code).toContain('"beforeunload"') }
})

describe('finding a part', () => {
  it.each([
    ['late invoices', 'work-queue'], ['kanban', 'stage-board'], ['login', 'sign-in'], ['leaderboard', 'rank-board'], ['donut chart', 'share-plot'], ['upload a file', 'files'],
    ['approve', 'approval-card'], ['calendar', 'calendar-board'], ['chat with an agent', 'assistant-answer'], ['profile page', 'profile-page'], ['background', 'backdrop'],
  ])('%s', (words, id) => expect(best(words).slice(0, 4)).toContain(id))
  it('says so when nothing does it', () => expect(best('submarine')).toEqual([]))
  it('hints and choices name parts that are there', () => {
    expect(Object.values(HINTS).flat().filter((id) => !ids.has(id))).toEqual([])
    expect([...CHOSEN, ...CHART_FOR.map(([, id]) => id)].filter((id) => !ids.has(id))).toEqual([])
  })
  it('every folder of the base kit has its line', () => {
    const folders = readdirSync(join(KIT, 'ui/src'), { withFileTypes: true }).filter((one) => one.isDirectory()).map((one) => one.name), listed = all.filter((one) => one.job === 'base')
    expect(listed.filter((one) => !one.summary).map((one) => one.id)).toEqual([])
    expect(Object.keys(BASE).filter((one) => !folders.includes(one))).toEqual([])
  })
  it('pages to copy say what they are and what they are made of', () => {
    const found = pages() as { file: string; says: string; parts: string[] }[]
    expect(found.length).toBeGreaterThan(7)
    expect(found.filter((one) => one.says.length < 20 || !one.parts.length).map((one) => one.file)).toEqual([])
  })
  it('shows a part with its props and code to paste', () => {
    const said = run('show', 'stage-board', 'button')
    expect(said).toContain("import { StageBoard } from '")
    expect(said).toMatch(/<StageBoard\n?/)
    expect(said).toContain('source: bos/src/')
    expect(said).toContain('source: ui/src/button/')
  }, 30_000)
})

describe('an import from the index goes to the file that has it', () => {
  const door = (part: string) => handsOut(join(KIT, part, 'src/index.ts')) as Map<string, { file: string; name: string }>
  it('finds the file of every part', () => {
    const there = { bos: door('bos'), ui: door('ui') }
    expect(all.filter((one) => one.job !== 'base' && one.from === '@siso-blocks/bos' && one.name.split(', ').some((name) => !there.bos.has(name))).map((one) => one.name)).toEqual([])
    // The heavier ones have a door of their own, and it is open.
    const own = all.filter((one) => one.job !== 'base' && one.from !== '@siso-blocks/bos'), doors = JSON.parse(readFileSync(join(KIT, 'bos/package.json'), 'utf8')).exports as Record<string, string>
    for (const one of own) for (const name of one.name.split(', ')) expect(handsOut(join(KIT, 'bos', doors[one.from.replace('@siso-blocks/bos', '.')]!)).has(name), name).toBe(true)
    expect(there.ui.get('Button')?.file).toBe(join(KIT, 'ui/src/button/button.tsx'))
  })
  it('every name it moves is written in the file it is moved to', async () => {
    for (const [part, index] of [['ui', await import('../../ui/src/index.ts')], ['bos', await import('../src/index.ts')]] as [string, Record<string, unknown>][]) {
      const moved = door(part)
      expect(Object.keys(index).filter((name) => !moved.has(name)), part).toEqual([])
      for (const [name, where] of moved) if (name in index) { const file = await import(/* @vite-ignore */ where.file) as Record<string, unknown>; expect(where.name === '*' ? typeof file : file[where.name], `${part} ${name}`).toBe(where.name === '*' ? 'object' : index[name]) }
    }
  }, 60_000)
  it('keeps types, other names, other packages and the count of lines', () => {
    const ui = all.find((one) => one.job === 'base')!.from, was = `import {\n  Button as B,\n  type Tone,\n} from '${ui}'\nimport { x } from 'y'\nconst say = "\\nimport { Button } from '${ui}'"`, now = direct(was) as string
    expect(now).toContain(`import { Button as B } from ${JSON.stringify(join(KIT, 'ui/src/button/button.tsx'))}`)
    expect(now).toContain(`import { type Tone } from "${ui}"`)
    expect(now).toContain("import { x } from 'y'")
    expect(now.split('\n').length).toBe(was.split('\n').length)
    expect(now.split('\n').at(-1)).toBe(was.split('\n').at(-1))
  })
  // One keypad or scanner on a page would otherwise bring the whole kit there, and break up the first page of the app.
  it('goes past the file the parts take the kit through', () => {
    const was = "import { Button, Input } from './kit.ts'\nimport { usePartT } from './words.ts'", now = direct(through(was, join(KIT, 'bos/src/parts/scanner.tsx'))) as string
    expect(now).toContain(`import { Button } from ${JSON.stringify(join(KIT, 'ui/src/button/button.tsx'))}`); expect(now).not.toContain('./kit.ts'); expect(now).toContain("from './words.ts'")
    expect(through(was, join(KIT, 'bos/src/money/other.ts'))).toBe(was)
    // The desk's own copy of the parts has the same door. Left out, it brought every chart of the kit to whatever opens a sheet.
    expect(through(was, join(KIT, 'bos/src/desk/parts/scanner.tsx'))).not.toContain('./kit.ts')
  })
})
