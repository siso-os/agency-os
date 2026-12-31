// The shelf keeps its word: every part is whole, licensed, in the kit's colours, needs no server of its own, and lands in an app that asks for it.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { afterAll, describe, expect, it } from 'vitest'
import { pack, shelf, take } from '../../bos/bin/shelf.mjs'

const HOME = fileURLToPath(new URL('..', import.meta.url)), KIT = join(HOME, '..'), SRC = join(HOME, 'vendor')
type Row = { id: string; title: string; from: string; group: string; kind: string; says: string; url: string; entry: string; draws: string; files: string[]; npm: string[] }
const { rows, needs, read } = shelf() as { rows: Row[]; needs: Record<string, string>; read: (file: string) => string }
const walk = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((one) => (one.isDirectory() ? walk(join(dir, one.name)) : [join(dir, one.name)]))
const files = walk(SRC).map((file) => relative(SRC, file).split('\\').join('/')).sort(), code = files.filter((file) => /\.(tsx?|css)$/.test(file)), text = new Map(code.map((file) => [file, readFileSync(join(SRC, file), 'utf8')]))
const dirs: string[] = [], temp = () => { const dir = mkdtempSync(join(tmpdir(), 'shelf-')); dirs.push(dir); return dir }
afterAll(() => dirs.forEach((dir) => rmSync(dir, { recursive: true, force: true })))

describe('the shelf', () => {
  it('has each part once, with every file it leans on and nothing left over', () => {
    expect(rows.length).toBeGreaterThan(700); expect(new Set(rows.map((row) => row.id)).size).toBe(rows.length)
    expect([...new Set(rows.flatMap((row) => row.files))].sort()).toEqual(files)
    expect(rows.filter((row) => !row.files.includes(row.entry)).map((row) => row.id)).toEqual([])
  })
  it('says what each part is, plainly', () => {
    expect(rows.filter((row) => !row.title || !row.from || !row.kind || /[—–]|\becharts\b/i.test(row.title)).map((row) => row.id)).toEqual([])
  })
  it('carries the licence with every part, and only licences that let a business use it', () => {
    const wrong = rows.filter((row) => {
      const maker = row.entry.split('/')[0]!
      const own = row.files.filter((file) => file.includes('/licences/'))
      return !own.includes(maker + '/licences/' + maker.replace(/-2$/, '') + '.txt') || own.some((file) => {
        const said = read(file)
        if (/GNU (AFFERO )?GENERAL PUBLIC|non-?commercial/i.test(said)) return true
        if (/Apache License/.test(said)) return !said.includes('END OF TERMS AND CONDITIONS')
        return !/Permission is hereby granted/i.test(said) || !/SOFTWARE IS PROVIDED/i.test(said) ||
          (!/MIT-0/.test(said) && !/copyright/i.test(said))
      })
    })
    expect(wrong.map((row) => row.id)).toEqual([])
  })
  it('asks only for packages it names, at a version we draw it with', () => {
    // What the kit itself brings.
    const kit = new Set(['react', 'react-dom', 'recharts', 'lucide-react', 'clsx', 'tailwind-merge', '@base-ui/react', 'class-variance-authority'])
    const asked = new Map<string, string>()
    for (const [file, said] of text) for (const [, from] of said.matchAll(/^(?:import|export)\s+(?:[\w$*\s{},]+\sfrom\s+)?["']([^."'][^"']*)["']/gm)) { const name = from?.split('/').slice(0, from.startsWith('@') ? 2 : 1).join('/'); if (name && !kit.has(name)) asked.set(name, file) }
    expect([...asked].filter(([name]) => !needs[name] && !needs[`@types/${name}`])).toEqual([])
    expect(rows.flatMap((row) => row.npm.filter((name) => !needs[name] && !kit.has(name)).map((name) => `${row.id} ${name}`))).toEqual([])
  })
  it('reads no colour or size that nothing defines', () => {
    // The last test names what the controls set on themselves as they open.
    const known = new Set<string>(), learn = (said: string, rx: RegExp) => { for (const [, name] of said.matchAll(rx)) known.add(name!) }
    for (const file of ['shelf/shelf.css', 'bos/src/frame/looks.css', 'bos/kit.css', 'ui/tokens/default.css', 'ui/css/bridge.css', 'ui/css/theme.css', 'node_modules/tailwindcss/theme.css']) if (existsSync(join(KIT, file))) learn(readFileSync(join(KIT, file), 'utf8'), /(--[\w-]+)\s*:/g)
    for (const said of text.values()) for (const rx of [/(--[\w-]+)["'`]?\]?\s*(?:as string\])?\s*:/g, /setProperty\(\s*[`"'](--[\w-]+)/g, /\[["'`](--[\w-]+)["'`]/g, /@property (--[\w-]+)/g]) learn(said, rx)
    const missing = [...text].flatMap(([file, said]) => [...said.matchAll(/var\(\s*(--[\w-]+)\s*\)/g)].map(([, name]) => name!).filter((name) => !known.has(name) && !/^--(tw|radix|color|anchor|available|popup|active-tab)-/.test(name) && name !== '--chart-N').map((name) => `${file} ${name}`))
    expect([...new Set(missing)]).toEqual([])
  })
  it('fetches nothing from anyone else’s server', () => {
    const asks = [...text].flatMap(([file, said]) => [...said.matchAll(/(?:\bsrc=\{?|\bfetch\(|url\(|\b(?:image|avatar|cover|photo|poster)(?:Url)?:\s*)\s*["'`]?https?:\/\/[^"'`)\s]+/gi)].map(([found]) => `${file} ${found}`))
    expect(asks).toEqual([])
  })
  it('holds every free part of Arc UI, and first', () => {
    const arc = Object.entries(JSON.parse(readFileSync(join(HOME, 'intake/arc.json'), 'utf8')) as Record<string, string>).filter(([kind]) => kind !== '_').flatMap(([, names]) => names.split(' ')), own = rows.filter((row) => row.from === 'Arc UI').map((row) => row.id.slice(4))
    expect(own.filter((id) => !arc.includes(id))).toEqual([]); expect(arc.filter((id) => !own.includes(id))).toEqual([]); for (const group of ['charts', 'parts']) expect(rows.find((row) => row.group === group)!.from).toBe('Arc UI')
  })
})

describe('taking a part', () => {
  const app = () => { const dir = temp(); mkdirSync(join(dir, 'src')); writeFileSync(join(dir, 'package.json'), JSON.stringify({ dependencies: { motion: '1' } })); writeFileSync(join(dir, 'src/main.css'), '@import "../blocks/bos/kit.css";\nbody { margin: 0 }\n'); return dir }
  it('brings its files, its licence and its colours, and says what to install', () => {
    const dir = app(), got = take('arc:calendar', join(dir, 'src/taken'))
    for (const file of got.row.files) expect(readFileSync(join(dir, 'src/taken', file), 'utf8')).toBe(read(file))
    expect(got.install.some((one: string) => one.startsWith('motion@'))).toBe(false); expect(got.code).toMatch(/^import \{ CalendarExample \} from '\.\/taken\//)
    expect(readFileSync(join(dir, 'src/main.css'), 'utf8')).toMatch(/kit\.css";\n@import ".*taken\/shelf\.css";/); expect(got.line).toBe('')
    expect(take('arc:donut-chart', join(dir, 'src/taken')).changed).toEqual([]); expect(readFileSync(join(dir, 'src/main.css'), 'utf8').match(/shelf\.css/g)).toHaveLength(1)
  })
  it('leaves a file the app has made its own', () => {
    const dir = app(), first = take('arc:badge', join(dir, 'src/taken')), mine = join(dir, 'src/taken', first.row.entry); writeFileSync(mine, '// mine')
    expect(take('arc:badge', join(dir, 'src/taken')).changed).toEqual([first.row.entry]); expect(readFileSync(mine, 'utf8')).toBe('// mine')
  })
  it('says which of the app’s own checks it was not written for', () => {
    const dir = app(); expect(take('arc:badge', join(dir, 'src/taken')).strict).toEqual([]); writeFileSync(join(dir, 'tsconfig.json'), '{ "compilerOptions": { "strict": true, "noUncheckedIndexedAccess": true } }')
    expect(take('arc:badge', join(dir, 'src/taken')).strict).toEqual(['noUncheckedIndexedAccess'])
  })
  it('says so when there is no such part', () => { expect(() => take('arc:submarine', temp())).toThrow('nothing on the shelf is called arc:submarine') })
  it('is the same from the packed boxes an app carries, none of them too large for a checked repository', async () => {
    const blocks = temp(); pack(join(blocks, 'shelf')); for (const box of walk(join(blocks, 'shelf'))) expect(statSync(box).size).toBeLessThan(256 * 1024)
    mkdirSync(join(blocks, 'bos/bin'), { recursive: true }); writeFileSync(join(blocks, 'bos/bin/shelf.mjs'), readFileSync(join(KIT, 'bos/bin/shelf.mjs')))
    const packed = (await import(/* @vite-ignore */ pathToFileURL(join(blocks, 'bos/bin/shelf.mjs')).href)).shelf(); expect(packed.rows).toEqual(rows); expect(packed.needs).toEqual(needs)
    expect(files.filter((file) => packed.read(file) !== read(file))).toEqual([])
  })
})
