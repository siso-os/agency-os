// A business made by bin/new-os.mjs stands on its own: it builds, opens on its first page quickly, and says no name but its own.
import { execFile, spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { isBuiltin } from 'node:module'
import { promisify } from 'node:util'
import { gzipSync } from 'node:zlib'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import type { Held } from '../workspace/src/base/model.ts'
import { AGENCY_CORE } from '../workspace/src/own/block.ts'
import { bare } from '../workspace/src/bare.ts'
import { LIKE, copyKit, fromWebsite, newOs, packages } from '../bin/new-os.mjs'
import { addressed } from '../vite.mjs'
import { FIRST_PAGE_KB } from './fair.ts'
import { STYLES } from '../src/frame/looks.ts'
import { READY } from '../workspace/src/ready/list.ts'
import { readStyle } from '../workspace/src/settings/style.ts'

/** Each of these lays down thousands of files, which takes a minute where others are at work. */
vi.setConfig({ testTimeout: 300_000, hookTimeout: 300_000 })
const KIT = resolve(fileURLToPath(new URL('../..', import.meta.url))), DIR = join(KIT, 'node_modules/.cache', `new-os-${process.pid}`), LIBRARY = join(KIT, '../data-os/bin/data-os.mjs')
afterAll(() => rmSync(DIR, { recursive: true, force: true }))
const execute = promisify(execFile)
const read = (...path: string[]) => readFileSync(join(DIR, ...path), 'utf8')

describe('a new Agency OS', () => {
  it('is the whole workspace, empty, with its own name, look and region', () => {
    const made = newOs(join(DIR, 'quay'), { name: "O'Neill & Sỹ </script>", line: 'Boats', look: 'tide', currency: 'gbp', zone: 'Europe/London' }), main = read('quay/src/main.tsx') + read('quay/src/first.ts')
    expect(made).toEqual({ id: 'o-neill-sy-script', name: "O'Neill & Sỹ </script>", like: 'workspace' })
    for (const said of ['bare(', '"name":"O\'Neill & Sỹ </script>"', '"look":"tide"', '"currency":"GBP"', '"zone":"Europe/London"', 'browserSource("o-neill-sy-script")']) expect(main).toContain(said)
    expect(read('quay/index.html')).toContain('&lt;/script>'); expect(read('quay/AGENTS.md')).toContain('## A block of its own')
    for (const module of ['docs', 'tables', 'calendar', 'talk', 'time', 'agents', 'money', 'files', 'people', 'boards']) expect(existsSync(join(DIR, 'quay/src', module))).toBe(true)
    expect(existsSync(join(DIR, 'quay/blocks/bos/workspace'))).toBe(false); expect(JSON.parse(read('quay/package.json')).dependencies).toMatchObject({ '@blocknote/core': expect.any(String), '@excalidraw/excalidraw': expect.any(String) })
    newOs(join(DIR, 'clinic'), { tables: 'electronic-health-record, tables:applicant-tracker' }); expect(read('clinic/src/first.ts')).toContain('() => withTables(enroll(bare({"name":"Clinic","look":"harbour","frame":"night"})), ["electronic-health-record","applicant-tracker"])')
    expect(() => newOs(join(DIR, 'none'), { tables: 'unicorns' })).toThrow('no ready-made tables called unicorns')
    expect(existsSync(join(DIR, 'none'))).toBe(false)
    expect(() => newOs(join(DIR, 'none'), { tables: 'Applicants' })).toThrow('applicant-tracker')
    newOs(join(DIR, 'filled'), { filled: true }); expect(read('filled/src/first.ts')).toContain('() => sample({"name":"Filled","look":"harbour","frame":"night"})')
  })
  it('enrolls a plain generated install with the ten pages and only internal Monday drafts', async () => {
    const check = (held: Held) => {
      expect(held.house?.[0]?.places).toEqual(AGENCY_CORE)
      expect(held.house?.[0]?.front).toEqual(AGENCY_CORE)
      expect(held.person?.filter(one => one.agent)).toMatchObject([{ id: 'monday-client-status-draft', boss: 'me', may: { talk: 'asks', customers: 'never', money: 'never' } }])
      expect(held.turn ?? []).toEqual([])
    }
    const open = async (name: string, places?: string) => {
      newOs(join(DIR, name), { name, places })
      const seed = await import(/* @vite-ignore */ pathToFileURL(join(DIR, name, 'src/first.ts')).href)
      return await seed.first() as Held
    }
    expect(() => check(bare())).toThrow()
    check(await open('plain'))
    const custom = await open('custom', 'docs')
    expect(custom.house![0]!.places).toEqual(['home', 'docs'])
    expect(custom.house![0]!.front).toBeUndefined()
  })
  it('is dressed from its first start, in a file of its own that is read back, and says what is no style', () => {
    newOs(join(DIR, 'dressed'), { name: 'Dressed', noLibrary: true, style: 'paper', look: '#0a7d5a', second: '#f2b705', corners: 'round', keeps: 'Tarn Agency' })
    const said = JSON.parse(read('dressed/own/style.json')) as Record<string, string>
    expect(said).toMatchObject({ style: 'paper', look: '#0a7d5a', second: '#f2b705', corners: 'round', keeps: 'Tarn Agency' })
    // The style's own frame stands, not the one a workspace opens in when nobody says a style.
    expect(readStyle(said)).toMatchObject({ frame: STYLES.paper.frame, corners: 'round', second: '#f2b705' })
    expect(read('dressed/own/README.md')).toContain('own/style.json')
    for (const wrong of [{ style: 'papery' }, { second: 'yellowish' }, { corners: 'pointy' }]) expect(() => newOs(join(DIR, 'wrong'), { name: 'Wrong', noLibrary: true, ...wrong })).toThrow(/is one of|is a colour/)
    expect(existsSync(join(DIR, 'wrong'))).toBe(false)
  })
  it('scaffolds an empty agency-ops workspace by default and adds example rows only when asked', async () => {
    const run = (folder: string, ...more: string[]) => new Promise<{ status: number | string | null; stderr: string }>((done) => {
      execFile(process.execPath, [join(KIT, 'bos/bin/new-os.mjs'), join(DIR, folder), '--shape', 'agency-ops', ...more],
        (error, _, stderr) => done({ status: error ? error.code ?? null : 0, stderr }))
    })
    const [made, withRows] = await Promise.all([
      run('agency-empty', '--lang', 'vi', '--client-desk', 'https://desk.example', '--no-library'),
      run('agency-examples', '--examples', '--no-library'),
    ])
    expect(made.status, made.stderr).toBe(0)
    const emptySeed = await import(/* @vite-ignore */ pathToFileURL(join(DIR, 'agency-empty/src/first.ts')).href)
    const emptyHeld: Held = await emptySeed.first()
    expect(emptyHeld.house![0]).toMatchObject({ name: 'Agency Operations', lang: 'vi', places: expect.arrayContaining(['tables', 'retainer', 'repeats', 'time', 'people', 'hiring', 'profit', 'client-desk']) })
    expect(emptyHeld.table!.find(one => one.id === 'projects')?.name).toBe('Dự án')
    expect(emptyHeld.row ?? []).toEqual([])
    expect(emptyHeld.thread ?? []).toEqual([])
    expect(read('agency-empty/own/client-desk/config.ts')).toContain('https://desk.example')

    expect(withRows.status, withRows.stderr).toBe(0)
    const exampleSeed = await import(/* @vite-ignore */ pathToFileURL(join(DIR, 'agency-examples/src/first.ts')).href)
    const exampleHeld: Held = await exampleSeed.first()
    expect(exampleHeld.row!.length).toBeGreaterThan(0)
    expect(exampleHeld.thread!.map(one => one.id)).toEqual(expect.arrayContaining(['creator-review', 'partner-intake']))

    expect((await run('mixed', '--as', 'gym')).stderr).toContain('leave out --as')
    expect(existsSync(join(DIR, 'mixed'))).toBe(false)
  })
  it('starts as the home shop with its year, and says what is missing when only half of that is asked', () => {
    const run = (folder: string, ...more: string[]) => spawnSync(process.execPath, ['--no-warnings', '--experimental-strip-types', join(KIT, 'bos/bin/new-os.mjs'), join(DIR, folder), '--shape', 'shop', ...more], { encoding: 'utf8' })
    expect(run('home-shop', '--filled', '--currency', 'VND', '--pictures', 'https://pictures.example/shop').status).toBe(0); const first = read('home-shop/src/first.ts')
    expect(first).toContain("import('./sample/shop/open.ts')"); expect(first).toContain('"currency":"VND"'); expect(first).toContain('pictures: "https://pictures.example/shop"'); expect(existsSync(join(DIR, 'home-shop/src/sample/shop/goods.json'))).toBe(true)
    expect(run('half').stderr).toContain('add --filled'); expect(run('both', '--filled', '--as', 'gym').stderr).toContain('leave out --as'); expect(existsSync(join(DIR, 'half'))).toBe(false)
  })
  it('starts from one file that says the whole business, and says what does not hold before anything is written', () => {
    mkdirSync(DIR, { recursive: true }); const file = join(DIR, 'ours.json'), like = JSON.parse(readFileSync(join(KIT, 'bos/workspace/src/ready/all/groomer.json'), 'utf8')), put = (change: (it: typeof like) => void) => { const it = structuredClone(like); change(it); writeFileSync(file, JSON.stringify(it)) }
    const run = (folder: string, ...more: string[]) => spawnSync(process.execPath, ['--no-warnings', '--experimental-strip-types', join(KIT, 'bos/bin/new-os.mjs'), join(DIR, folder), '--shape', file, ...more], { encoding: 'utf8' })
    put((it) => { delete it.made; it.business.name = 'Kite Dogs' }); expect(run('kite').stderr).toBe(''); expect(read('kite/src/first.ts')).toContain('withReady(bare(house), "ours", { rows: true'); expect(read('kite/index.html')).toContain('<title>Kite Dogs')
    expect(Object.keys(JSON.parse(read('kite/.os-kit.json')).files)).not.toContain('src/ready/all/ours.json')
    put((it) => { it.tables[0].fields[1].to = 'Cats' }); expect(run('none').stderr).toContain('no table called “Cats”')
    put((it) => { it.tables[0].rows[0].Day = 'banana' }); expect(run('none').stderr).toContain('“banana” is not a day')
    expect(run('none', '--as', 'gym').stderr).toContain('leave out --as'); expect(existsSync(join(DIR, 'none'))).toBe(false)
  })
  it('starts from a website: its name, its line, its logo and its colour, and the ready-made business nearest to it', async () => {
    const drawn = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 20"><path fill="#0b4f5c" d="M0 0h40v20z"/></svg>', page = '<title>Quay Bakery</title><meta name=description content="Bread by the harbour, every day."><header><a href="/"><img src="/quay-logo.svg"></a></header><p>Our bakery bakes sourdough bread. Beans we roast, espresso, wholesale.'
    const reach = async (address: string) => { const got = address.endsWith('/quay-logo.svg') ? drawn : address === 'https://quay.example/' ? page : null; if (!got) throw new Error('gone'); return { bytes: new TextEncoder().encode(got), type: got === drawn ? 'image/svg+xml' : 'text/html', at: address } }
    const beside = join(DIR, 'beside'); mkdirSync(beside, { recursive: true })
    const said = await fromWebsite({ website: 'quay.example/about', name: 'The Quay' }, beside, reach); newOs(join(DIR, 'site'), said); const first = read('site/src/first.ts')
    expect(first).toContain('"name":"The Quay","line":"Bread by the harbour, every day."'); expect(first).toContain('"roastery", { rows: false'); expect(first).toContain('#0b4f5c'); expect(read('site/public/logo.svg')).toContain('#0b4f5c')
    // What was asked for goes before what the page seems to be.
    expect((await fromWebsite({ website: 'quay.example', as: 'gym' }, beside, reach)).as).toBe('gym'); expect((await fromWebsite({ website: 'quay.example', filled: true }, beside, reach)).as).toBeUndefined()
    await expect(fromWebsite({ website: 'nobody.example' }, beside, reach)).rejects.toThrow('nobody.example')
  })
  it('has a server of its own: npm start, a box to run it in, and nothing kept in git', () => {
    newOs(join(DIR, 'served'), { name: 'Served' }); const { scripts, engines, devDependencies } = JSON.parse(read('served/package.json'))
    expect(scripts.machine).toBe('python3 -B ops/machine/install.py')
    expect(JSON.parse(read('served/ops/machine/pin.json')).commit).toMatch(/^[0-9a-f]{40}$/)
    expect(read('served/ops/machine/host.py')).toContain('WRITERS_PAUSED_FILE')
    expect(scripts.see).toBe('node blocks/bos/bin/see.mjs')
    expect((readdirSync(join(DIR, 'served/src'), { recursive: true }) as string[]).filter((file) => /\.(spec|test)\.tsx?$/.test(file))).toEqual([])
    expect(devDependencies['agent-browser']).toMatch(/^\d+\.\d+\.\d+$/)
    expect(read('served/AGENTS.md')).toContain('npm run see -- open orders')
    expect(read('served/blocks/bos/bin/verify/ui-verify/smoke.ts')).toContain('export async function runSmoke')
    expect(scripts.start).toContain('follow.mjs --start'); expect(scripts.follow).toContain('follow.mjs'); expect(scripts.build).toContain('vite build --ssr'); expect(engines.node).toBe(existsSync(LIBRARY) ? '>=22.18' : '>=22.13'); expect(devDependencies['@types/node']).toBeTruthy()
    expect(read('served/vite.config.js')).toContain("import server from './src/server/dev.mjs'"); for (const file of ['server', 'keep', 'sight', 'doors', 'start']) expect(existsSync(join(DIR, `served/src/server/${file}.ts`))).toBe(true)
    expect(JSON.parse(read('served/tsconfig.json')).compilerOptions).toMatchObject({
      noEmit: true, incremental: true, tsBuildInfoFile: 'node_modules/.cache/agency-os.tsbuildinfo',
    })
    expect(read('served/.gitignore')).toBe('node_modules\ndist\ndist-server\ndata\n.follow\n.os-kit-new\n'); expect(read('served/.dockerignore')).toContain('data'); for (const said of ['FROM node:24-slim', 'USER node', 'VOLUME /data', 'dist-server/start.js', 'library/engine']) expect(read('served/Dockerfile')).toContain(said); expect(read('served/Dockerfile')).not.toContain('own/library/engine'); expect(JSON.parse(read('served/tsconfig.json')).include).toEqual(['src', 'own', 'connect', 'library']); expect(read('served/AGENTS.md')).toContain('npm start backup')
  })
  it('is one of the smaller apps when a trade is asked for', () => {
    const made = newOs(join(DIR, 'bikes'), { name: "O'Neill & Sỹ Bikes", line: 'Bike hire', like: 'rental', look: 'tide', currency: 'gbp', lang: 'en', zone: 'Europe/London' })
    expect(made).toEqual({ id: 'o-neill-sy-bikes', name: "O'Neill & Sỹ Bikes", like: 'rental' })
    const rows = read('bikes/src/made-up/rental.tsx')
    for (const said of ["O\\'Neill & Sỹ Bikes", "look: 'tide'", "currency: 'GBP'", "zone: 'Europe/London'"]) expect(rows).toContain(said)
    expect(existsSync(join(DIR, 'bikes/src/made-up/law.tsx'))).toBe(false)
    expect(existsSync(join(DIR, 'bikes/blocks/bos/test'))).toBe(false)
    expect(Object.entries({ ...packages().dependencies, ...packages().devDependencies }).filter(([, version]) => !version)).toEqual([])
    expect(JSON.parse(read('bikes/package.json')).scripts.parts).toContain('parts.mjs'); expect(JSON.parse(read('bikes/package.json')).scripts.start).toBeUndefined(); expect(existsSync(join(DIR, 'bikes/Dockerfile'))).toBe(false)
  })
  it('refuses what it cannot make', () => {
    expect(() => newOs(join(DIR, 'bikes'))).toThrow('is not empty')
    for (const [asked, says] of [[{ like: 'submarine' }, '--like'], [{ look: 'beige' }, '--look'], [{ letters: 'gothic' }, '--letters'], [{ frame: 'red' }, '--frame'], [{ logo: 'nowhere.svg' }, 'no file'], [{ like: 'rental', logo: 'x.svg' }, '--like'], [{ currency: 'QQQ' }, 'not a currency'], [{ zone: 'Moon/Base' }, 'not a time zone'], [{ lang: 'xx' }, '--lang'], [{ inventory: true }, '--inventory']] as const) expect(() => newOs(join(DIR, 'no'), asked)).toThrow(says)
    const retired = spawnSync(process.execPath, ['--no-warnings', '--experimental-strip-types', join(KIT, 'bos/bin/new-os.mjs'), join(DIR, 'no'), '--inventory'], { encoding: 'utf8' })
    expect(retired.status).toBe(1); expect(retired.stderr).toContain('--inventory')
    expect(existsSync(join(DIR, 'no'))).toBe(false)
  })
  it.each(LIKE as string[])('starts from %s', (like) => { expect((newOs(join(DIR, `like-${like}`), { name: 'Mine', like }) as { like: string }).like).toBe(like); expect(read(`like-${like}/src/made-up/${like}.tsx`)).toContain("name: 'Mine'") })
  it('starts as a whole business that stands ready', async () => {
    newOs(join(DIR, 'gym'), { name: 'Riverside Gym', as: 'gym', examples: true })
    const { first } = await import(/* @vite-ignore */ pathToFileURL(join(DIR, 'gym/src/first.ts')).href) as { first: () => Promise<Record<string, { id: string; name?: string; table?: string }[]>> }, held = await first()
    expect(held.table!.map((one) => one.name)).toEqual(expect.arrayContaining(READY.find((one) => one.id === 'gym')!.tables.map(([name]) => name))); expect(held.row!.length).toBeGreaterThan(20)
    expect(JSON.stringify(held.house)).toContain('Riverside Gym')
    expect(() => newOs(join(DIR, 'no'), { as: 'submarine' })).toThrow('--as is one of'); expect(() => newOs(join(DIR, 'no'), { as: 'gym', tables: 'applicant-tracker' })).toThrow('--as')
  })
  it('starts in the business\'s own clothes: its logo gives the colour', () => {
    mkdirSync(DIR, { recursive: true }); writeFileSync(join(DIR, 'paws.svg'), '<svg viewBox="0 0 400 100"><path fill="#f2541b" d="M0 0h90v90z"/><text fill="#4a2a18" y="80">Muddy Paws</text></svg>')
    newOs(join(DIR, 'paws'), { name: 'Muddy Paws', logo: join(DIR, 'paws.svg'), letters: 'round', frame: 'colour' }); const said = read('paws/src/first.ts')
    for (const one of ['"look":"#f2541b"', '"letters":"round"', '"frame":"colour"', '"url":"/logo.svg"', '"night":"/logo-night.svg"', '"wide":4']) expect(said).toContain(one)
    expect(read('paws/public/logo.svg')).toContain('#f2541b'); expect(read('paws/public/logo-night.svg')).not.toContain('#4a2a18')
    newOs(join(DIR, 'mine'), { look: '#E57' }); expect(read('mine/src/first.ts')).toContain('"look":"#ee5577","frame":"night"')
  })
  it('adds only the kit to an app that is there', () => { copyKit(join(DIR, 'app/blocks')); expect(existsSync(join(DIR, 'app/blocks/bos/vite.mjs'))).toBe(true); expect(existsSync(join(DIR, 'app/blocks/bos/starter'))).toBe(false) })
  // Its own settings are not those of this repo: what passes here can fail there, on the first `npm run build` of somebody new.
  it.concurrent('has no type faults of its own, by its own settings', async () => {
    // The Library that another package lays in is part of that app: when a door of the server changes, it is seen here. Not every checkout has it.
    expect(existsSync(join(DIR, 'quay/library/server.ts'))).toBe(existsSync(LIBRARY))
    expect(existsSync(join(DIR, 'quay/own/library/library.json'))).toBe(existsSync(LIBRARY))
    const native = join(KIT, 'node_modules/.bin/tsgo')
    const compiler = existsSync(native) ? native : join(KIT, 'node_modules/.bin/tsc')
    const { stdout: said } = await execute(compiler, ['--noEmit', '-p', join(DIR, 'quay')], { maxBuffer: 1 << 24 })
    expect(said).toBe('')
  }, 300_000)
  it.concurrent('builds its server into files that need nothing but Node, and it answers', async () => {
    const root = join(DIR, 'served'), [{ build }, { default: blocks }, { default: server }] = await Promise.all([import('vite'), import(/* @vite-ignore */ pathToFileURL(join(root, 'blocks/bos/vite.mjs')).href), import(/* @vite-ignore */ pathToFileURL(join(root, 'src/server/dev.mjs')).href)])
    await build({ root, configFile: false, logLevel: 'silent', plugins: [blocks({ icons: 'first' }), server()], build: { ssr: true } })
    const made = readdirSync(join(root, 'dist-server'), { recursive: true, withFileTypes: true }).filter((one) => one.isFile() && one.name.endsWith('.js')).map((one) => readFileSync(join(one.parentPath, one.name), 'utf8')), needs = new Set(made.flatMap((text) => [...text.matchAll(/^(?:import|export)\b[^'"\n]*?from ?["']([^."'][^"']*)["']/gm)].map((one) => one[1]!)))
    expect(needs.size).toBeGreaterThan(3); expect([...needs].filter((one) => !isBuiltin(one))).toEqual([])
    // Any free port: it tells which one it got.
    const run = spawn(process.execPath, ['dist-server/start.js'], { cwd: root, env: { PATH: process.env.PATH, PORT: '0', HOST: '127.0.0.1' } }); let said = ''
    let paper = ''
    try {
      for await (const part of run.stdout) { said += String(part); if (/#\/door\/[\w-]{43}/.test(said)) break }
      // What writes a paper is only fetched when somebody asks for one: it has to be there, with all it reads.
      const at = /http:\/\/[\d.:]+/.exec(said)![0], json = { origin: at, 'content-type': 'application/json' }, door = await fetch(`${at}/api/door`, { method: 'POST', headers: json, body: JSON.stringify({ link: /#\/door\/([\w-]{43})/.exec(said)![1], name: 'Ann' }) }), signed = { ...json, cookie: door.headers.get('set-cookie')!.split(';')[0]! }, me = (await door.json() as { who: string }).who
      const page = { id: 'p1', parent: null, order: 1, title: 'Hello', body: [{ type: 'paragraph', content: 'On paper.' }], by: me, at: Date.now(), made: Date.now() }; await fetch(`${at}/api/changes`, { method: 'POST', headers: signed, body: JSON.stringify({ changes: [{ id: 'c1', of: 'doc', item: 'p1', was: null, now: page, at: Date.now() }] }) })
      paper = (await (await fetch(`${at}/api/paper?of=doc&id=p1`, { headers: signed })).text()).slice(0, 5)
    } finally { run.kill('SIGTERM') }
    expect(paper).toBe('%PDF-')
    expect(said).toMatch(/#\/door\/[\w-]{43}/); expect(await new Promise((done) => { if (run.exitCode !== null) done(run.exitCode); else run.on('exit', done) })).toBe(0); expect(existsSync(join(root, 'data/business.db'))).toBe(true)
  }, 120_000)
  it('finds every part of the kit it asks for beside itself, and not in the npm packages of this repo', async () => {
    const ours = new RegExp(`(?:from|import) ['"](${'@siso-blocks/bos'.split('/')[0]}/[^'"]+)['"]`, 'g'), root = join(DIR, 'served'), { default: blocks } = await import(/* @vite-ignore */ pathToFileURL(join(root, 'blocks/bos/vite.mjs')).href) as { default: () => { name: string; config?: (config: object) => { resolve?: { alias?: { find: RegExp; replacement: string }[] } } }[] }
    const alias = [blocks()].flat().flatMap((one) => one.config?.({ root })?.resolve?.alias ?? []), asked = new Set(readdirSync(join(root, 'src'), { recursive: true, withFileTypes: true }).filter((one) => one.isFile() && /\.tsx?$/.test(one.name)).flatMap((one) => [...readFileSync(join(one.parentPath, one.name), 'utf8').matchAll(ours)].map((found) => found[1]!)))
    expect(asked.size).toBeGreaterThan(2)
    const { compilerOptions: { paths } } = JSON.parse(readFileSync(join(root, 'tsconfig.json'), 'utf8')) as { compilerOptions: { paths: Record<string, string[]> } }
    for (const name of asked) if (!/\.css|\?/.test(name)) { expect(paths[name], name).toBeTruthy(); expect(existsSync(join(root, paths[name]![0]!)), name).toBe(true) }
    for (const name of asked) { const found = alias.find((one) => one.find.test(name)); expect(found, name).toBeTruthy(); expect(existsSync(name.replace(found!.find, found!.replacement).replace(/\?.*$/, '')), name).toBe(true) }
  })
  it('has pictures a server can name', () => {
    const code = `const a = new URL('./one.webp', import.meta.url).href, b = new URL("../two.svg", import.meta.url).href, c = new URL('..', import.meta.url).href`
    expect(addressed(code)).toBe(`import __at0 from "./one.webp";import __at1 from "../two.svg";const a = __at0, b = __at1, c = new URL('..', import.meta.url).href`)
  })
  describe('production builds', () => {
    // NODE_ENV belongs to both builds. Restore it only after both have finished.
    beforeAll(() => { vi.stubEnv('NODE_ENV', 'production') })
    afterAll(() => { vi.unstubAllEnvs() })
    it.concurrent.each([['the workspace', 'quay'], ['a smaller app', 'bikes']])('builds %s, and its first page is not the whole kit', async (_, folder) => {
      const root = join(DIR, folder), [{ build }, { default: tailwind }, { default: blocks }] = await Promise.all([import('vite'), import('@tailwindcss/vite'), import(/* @vite-ignore */ pathToFileURL(join(root, 'blocks/bos/vite.mjs')).href)])
      type Chunk = { type: string; fileName: string; isEntry?: boolean; imports?: string[]; code?: string }
      const made = await build({ root, configFile: false, logLevel: 'silent', plugins: [tailwind(), blocks({ icons: 'first' })], build: { write: false } }) as unknown as { output: Chunk[] }
      const chunk = new Map(made.output.filter((one) => one.type === 'chunk').map((one) => [one.fileName, one])), first = new Set([[...chunk.values()].find((one) => one.isEntry)!.fileName])
      for (const name of first) for (const next of chunk.get(name)?.imports ?? []) first.add(next)
      const size = (names: Iterable<string>) => [...names].reduce((sum, name) => sum + gzipSync(chunk.get(name)?.code ?? '').length, 0) / 1024
      expect(size(first)).toBeLessThan(FIRST_PAGE_KB); expect(first.size, 'the first page comes in one file, not in dozens').toBeLessThan(4)
      expect(size(chunk.keys()) - size(first)).toBeGreaterThan(150)
      // The file that starts it all may wait for a later page; a page that leaned on it would wait back, and the window would stay white.
      const start = [...chunk.values()].find((one) => one.isEntry)!.fileName; expect([...chunk.values()].filter((one) => one.imports?.includes(start)).map((one) => one.fileName)).toEqual([])
      // The drawing engine waits until a board is opened, and its letters come from here, only where there is a board.
      const engine = [...chunk.values()].filter((one) => one.code?.includes('excalidraw__canvas')).map((one) => one.fileName), letters = made.output.filter((one) => one.fileName.startsWith('board-fonts/fonts/'))
      expect(engine.length > 0).toBe(folder === 'quay'); expect(engine.filter((name) => first.has(name))).toEqual([])
      for (const kind of ['Nunito', 'Excalifont', 'Xiaolai']) expect(letters.some((one) => one.fileName.includes(kind))).toBe(folder === 'quay')
    }, 300_000)
  })
})
