#!/usr/bin/env node
// Start an Agency OS: a whole working one, on this kit, in a folder of its own.
//   node bos/bin/new-os.mjs ../quay --name "Quay" --line "Boats, by the hour" --look tide --currency GBP
//   node bos/bin/new-os.mjs ../quay --website quay.example      its name, line, logo, colour and currency from there, and the ready-made business nearest to it
//   node bos/bin/new-os.mjs ../shop --settings bos/bin/settings-printing.json
//   A first print needs every answer, and names each one that is missing before it writes a file (bos/bin/business-settings.mjs).
//   Reapply with the app stopped. Settings update data/business.db and leave the app source alone.
//   cd ../quay && npm install && npm run dev
// `npm run build && npm start` is the business itself: many people at once, kept for good, and a door for agents.
// You get Home, Docs, Tables, Whiteboards, Calendar, Chat, Time, Agents, Money, Files and People, empty and ready for any business.
// --tables   ready-made tables to start with: --tables applicant-tracker,company-asset-tracker (`parts.mjs tables` lists 87 sets; --examples brings their example rows)
// --filled   the same with a made-up company in it, to look around in
// --look     the business's own colour, '#e4572e', or harbour, sky, tide, lagoon, moss, olive, brass, clay, claret, rose, plum, ink
// --logo     its logo, an SVG, PNG, JPG or WebP file; by itself it gives the colour (an SVG does)
// --style    a whole look but the colours: night, bright, studio, paper, gentle, press, gallery, club      --second  a second colour, '#f2b705'
//            and any part by itself: --corners sharp|soft|round  --spacing close|normal|open  --sheet white|tint  --icons tone|colour|line
// --keeps    who looks after the look (an agency, for its client): it is locked for everybody inside. All of this lies in own/style.json
// --letters  how its headings look: lively, plain, bookish, round, tall, wide, editorial      --frame  the places along the top: night (what it opens with), colour, pale; or side, down the left on white
// --places   what stands in the menu, the rest is off: --places home,inbox,calendar,tables,money (Settings, Blocks turns them on and off later)
// --address  what stands under its name on an invoice: --address "12 Quay Street, Leeds | +44 113 496 0000 | VAT GB 123 4567 89"
// --currency GBP, USD, EUR, VND …   --lang en or vi   --zone Europe/London
// --trade    what SISO knows about a trade, by itself: its records, stages and roles, and what it pays for today that this does (`trade.mjs` lists them): --trade law-firms
// --as       a whole business that stands ready: its tables, views, checklists, colours and picture (`parts.mjs businesses` lists them; --examples brings their rows, --team six made-up people who share them, to show it)
// --shape agency-ops    an empty agency workspace: clients, projects, deliverables, approvals, retainers, repeating bills, hours, team, hiring, books (--examples adds linked example rows)
// --shape shop --filled   a home shop with a year behind it: 425 products, 900 orders, two tills (--pictures: where its pictures lie)
// --shape    a whole business of your own, said in one file: tables, views, rows, checklists, booking. Start from one: `parts.mjs businesses groomer --json > ours.json`
// --no-library   without the Library: every file, link and old paper of the business, found by words, for people and for agents, on its own machine
// --stays    nothing that is put in the Library may ever leave that machine, not to a model either
// --like     a smaller app of eight pages for one trade instead: restaurant, rental, law, studio, clinic, courier, nursery, roastery
// --kit-only put only the kit into an app you already have, and print the lines that turn it on
// --no-agent-kit  without Bedrock's Agent Kit, which is in by default: guards for every agent that works there, skills, a doctor
// Every app has `npm run check`: types, build, the core rules of money, stock and roles, its own tests (tests/), every page in a real browser and
// the money and stock faults, in one receipt; GitHub runs it on every pull request (.github/workflows/check.yml), and an update runs it before it goes live.
// The kit goes in as source under blocks/, so the app owns every line.
import { machinePin } from './machine-pin.mjs'
import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { tmpdir } from 'node:os'
import { basename, dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { logoFrom } from '../src/frame/logo-from.ts'
import { CORNERS, FRAMES, ICONS, LETTERS, LOOKS, SHEETS, SPACINGS, STYLES } from '../src/frame/looks.ts'
import { hexOf, lookFor } from '../src/frame/own-look.ts'
import { NEEDS, PACKAGES } from '../vite.mjs'
import { LISTED } from '../workspace/src/templates/list.ts'
import { CONNECT_BLOCKS, checkConnect, connected, withConnect } from '../workspace/connect/install.mjs'
import { agentKit, LOOK } from './agent-kit.mjs'
import { DISK_POLICY, diskPolicyFor, laid, leftBehind, versionOf, writeLock } from './laid.mjs'
import { asSet, find } from './parts.mjs'
import { placesIn } from './places.mjs'
import { pack } from './shelf.mjs'
import { SHOP_PLACES, resolveScaffoldPacks } from './business-settings.mjs'
import { meant, start } from './trade.mjs'
import { VIETNAM_FILES } from './vietnam-files.mjs'

const KIT = resolve(dirname(fileURLToPath(import.meta.url)), '../..'), STARTER = join(KIT, 'bos/starter/src'), WORKSPACE = join(KIT, 'bos/workspace/src')
/** Data OS lies beside the kit in our own repository. A release of the kit alone has none, and an app is then made without its Library. */
const DATA_OS = resolve(KIT, '../data-os'), LAYS = join(DATA_OS, 'bin/data-os.mjs')
const json = (path) => JSON.parse(readFileSync(path, 'utf8')), text = (path) => readFileSync(path, 'utf8')
export const LIKE = readdirSync(join(STARTER, 'made-up')).filter((one) => one.endsWith('.tsx')).map((one) => one.slice(0, -4))
export const BUSINESSES = readdirSync(join(WORKSPACE, 'ready/all')).filter((one) => one.endsWith('.json')).map((one) => one.slice(0, -5))
const FLAGS = ['settings', 'shape', 'trade', 'address', 'places', 'website', 'name', 'line', 'as', 'like', 'look', 'logo', 'letters', 'frame', 'style', 'second', 'corners', 'spacing', 'sheet', 'icons', 'keeps', 'currency', 'lang', 'zone', 'tables', 'pictures', 'whatsapp-link', 'client-desk', 'task-os', 'task-os-house']
/** What makes a client's look a file of its own, `own/style.json`, and not only what the house opens with. */
const STYLED = ['style', 'second', 'corners', 'spacing', 'sheet', 'icons', 'keeps']
const slug = (words) => words.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'business'

/** Where the types of each part of the kit stand in a new app: every one its package gives out, so a part that is added is known there too. */
const typed = (name, part) => Object.fromEntries(Object.entries(json(join(KIT, part, 'package.json')).exports).filter(([, at]) => /\.tsx?$/.test(at)).map(([as, at]) => [name + as.slice(1), [`./blocks/${part}/${at.slice(2)}`]]))
/** The kit's source, without its tests and its own starter. */
export function copyKit(into) {
  for (const part of PACKAGES) cpSync(join(KIT, part), join(into, part), { recursive: true, filter: (from) => { const at = relative(join(KIT, part), from); return !/^(test|starter|workspace|node_modules|dist)(\/|$)/.test(at) && !/(^|\/)\.lake(\/|$)/.test(at) } })
  for (const note of ['PROVENANCE.md']) if (existsSync(join(KIT, note))) cpSync(join(KIT, note), join(into, note))
  // The shelf goes in packed; `npm run parts -- take` unpacks the part that is wanted.
  pack(join(into, 'shelf'))
}
/** What the workspace needs besides the kit: what it writes with, and what it draws with. */
const EDITOR = ['@blocknote/ariakit', '@blocknote/core', '@blocknote/react', '@excalidraw/excalidraw']
/** The packages the kit needs at the versions it is tested on. */
export function packages(more = [], dev = []) {
  const root = json(join(KIT, 'package.json')).devDependencies, kit = { ...json(join(KIT, 'ui/package.json')).dependencies, ...json(join(KIT, 'bos/package.json')).dependencies }
  const from = (names, versions) => Object.fromEntries([...names].sort().map((name) => [name, versions[name]]))
  return { dependencies: from([...NEEDS, ...more, 'react', 'react-dom'], { ...kit, ...root }), devDependencies: from([...dev, 'playwright-core', '@tailwindcss/vite', '@types/react', '@types/react-dom', 'tailwindcss', 'typescript', 'vite'], root) }
}
const names = () => PACKAGES.map((part) => json(join(KIT, part, 'package.json')).name)

/** The sets of tables asked for, by id. A name that is none of them is answered with the ones nearest to it. */
function setsOf(asked = '') {
  const sets = asked.split(',').map((one) => one.trim().replace(/^tables:/, '')).filter(Boolean), missing = sets.filter((one) => !LISTED.some(({ id }) => id === one))
  if (!missing.length) return sets
  const near = missing.map((one) => { const found = find(one.replaceAll('-', ' '), LISTED.map(asSet), 3).map(({ entry }) => entry.one); return found.length ? `\n  ${one}: ${found.map(({ id, name }) => `${id} (${name})`).join(', ')}` : '' }).join('')
  throw new Error(`no ready-made tables called ${missing.join(', ')}.${near ? `\nNearest:${near}` : ''}\nAll of them: ${process.env.KIT_CALLED ? `${process.env.KIT_CALLED} tables` : 'node bos/bin/parts.mjs tables'}. Tables of your own are made in the app, or in src/first.ts.`)
}
/** The parts of the menu asked for, by the id each module has in `src/all.tsx`. */
function placesOf(asked) {
  const all = placesIn(WORKSPACE).filter((place) => !place.aside).map((place) => place.id).concat(existsSync(LAYS) ? 'library' : [], CONNECT_BLOCKS), wanted = asked.split(',').map((one) => one.trim().toLowerCase()).filter(Boolean), wrong = wanted.filter((one) => !all.includes(one))
  if (wrong.length) throw new Error(`--places: ${wrong.join(', ')} is none of ${all.join(', ')}`)
  return all.filter((id) => id === 'home' || wanted.includes(id))
}
/** Where the pictures of the made-up shop lie. A copy of the kit has no such place, and shows that shop without them. */
const samplePictures = () => { const at = join(KIT, 'module.json'); return (existsSync(at) && json(at).sample_pictures) || '' }
/** The workspace as the app's own source, opened on this business's name and look. */
function workspace(folder, asked, put) {
  const { sets, as, kept, pages = [] } = asked, opens = pages.length ? 'const opened' : 'export const first'
  // Our tests stay here: a client's app has no test tool, so its own type check would stop on them.
  cpSync(WORKSPACE, join(folder, 'src'), { recursive: true, filter: (from) => !/\.(spec|test)\.tsx?$/.test(from) })
  // The parts of SISO Bedrock it stands on, with their own tests, and operational restore scripts.
  // Regional pack files are switch-on only: never ship them unless explicitly enabled (or VN locale/VND), and never to an agency.
  const includeVietnam = resolveScaffoldPacks(asked).vietnam
  const packagesRoot = join(WORKSPACE, '..', 'packages')
  for (const one of ['packages', 'ops', '.upstream-graft.json']) {
    cpSync(join(WORKSPACE, '..', one), join(folder, one), {
      recursive: true,
      filter: (from) => {
        if (leftBehind(from)) return false
        if (one === 'packages' && !includeVietnam) {
          const rel = relative(packagesRoot, from).replaceAll('\\', '/')
          if (rel === 'vietnam' || rel.startsWith('vietnam/') || rel === 'vn-keys.ts') return false
        }
        return true
      },
    })
  }
  if (includeVietnam) {
    // Beside the kit in our own repository; a kit that was given out holds them in `packages` already.
    const vietnam = join(KIT, '../pack-vn-sea/src')
    if (existsSync(vietnam)) for (const [from, to] of Object.entries(VIETNAM_FILES)) cpSync(join(vietnam, from), join(folder, 'packages', to))
  } else {
    put('packages/vn-keys.ts', '// Optional keyboard normalizer stub (regional pack disabled).\nexport function vietnameseKeys(_word: string): string | undefined { return undefined }\n')
    put('src/server/with.ts', text(join(WORKSPACE, 'server/with.ts'))
      .replace(/^import \{ createVietnamCountryPack \} from ['"][^'"]+['"]\r?\n/m, '')
      .replace(/^\s*countryPack:\s*createVietnamCountryPack\(\),?\r?\n/m, ''))
  }
  // A kit that was given out holds this pin already, among the `ops` just laid: the list of all our pins stays home (bin/release.mjs).
  const pins = join(KIT, 'platform.json')
  if (existsSync(pins)) put('ops/machine/pin.json', machinePin(json(pins)))
  const house = Object.fromEntries(['name', 'line', 'look', 'logo', 'letters', 'frame', 'currency', 'lang', 'zone'].filter((key) => asked[key]).map((key) => [key, asked[key]]))
  const linked = connected(asked).filter((one) => !asked.places?.includes(one))
  if (asked.places) house.places = [...placesOf(asked.places), ...linked]
  else if (asked.shopPack === false) house.places = [...SHOP_PLACES.map((id) => `-${id}`), ...linked.map((one) => `+${one}`)]
  else if (asked.shopPack === true) house.places = linked.map((one) => `+${one}`)
  else if (linked.length) house.places = linked.map((one) => `+${one}`)
  if (asked.uploadCaps && Object.keys(asked.uploadCaps).length) house.uploadCaps = asked.uploadCaps
  if (asked.address) house.head = asked.address.split(/\s*(?:\||\\n|\n)\s*/).filter(Boolean).join('\n')
  if (kept) put(`src/ready/all/${as}.json`, `${JSON.stringify(kept, null, 1)}\n`)
  if (pages.length) put('src/trade.ts', tradePages(pages))
  const plain = !asked.filled && !asked.shop && !as && asked.shape !== 'agency-ops' && !asked.fromSettings
  if (asked.shape === 'agency-ops') {
    const withExamples = !!(asked.examples || asked.filled)
    put('src/first.ts', `// What the workspace opens with, the very first time. After that it is what people made of it, and this is not read again.
import { agencyOps } from './sample/agency-ops.ts'

export const first = () => agencyOps(${JSON.stringify(house)}${withExamples ? ', { examples: true }' : ''})
`)
  } else put('src/first.ts', `// What the workspace opens with, the very first time. After that it is what people made of it, and this is not read again.
${plain ? "import { enroll } from './agents/enroll.ts'\n" : ''}${pages.length ? "import { withTrade } from './trade.ts'\n" : ''}${asked.shop ? '' : `import { ${asked.filled ? 'sample' : 'bare'} } from './${asked.filled ? 'sample' : 'bare'}.ts'\n`}${asked.shop ? `import type { House } from './base/model.ts'

const house: Partial<House> = ${JSON.stringify(house)}
export const first = async () => (await import('./sample/shop/open.ts')).shop({ house, pictures: ${JSON.stringify(asked.pictures ?? samplePictures())} })
` : as ? `import type { House } from './base/model.ts'

const house: Partial<House> = ${JSON.stringify(house)}
${opens} = async () => (await import('./ready/open.ts')).withReady(bare(house), ${JSON.stringify(as)}, { rows: ${!!(asked.examples || asked.team)}, name: house.name, house${asked.team ? ", team: (await import('./ready/team.ts')).team(" + (asked.lang ? JSON.stringify(asked.lang) : '') + ')' : ''} })
` : `${sets.length ? "import { withTables } from './templates/make.ts'\n" : ''}
${opens} = () => ${sets.length ? 'withTables(' : ''}${plain ? 'enroll(' : ''}${asked.filled ? 'sample' : 'bare'}(${JSON.stringify(house)})${plain ? ')' : ''}${sets.length ? `, ${JSON.stringify(sets)}${asked.examples ? ', true' : ''})` : ''}
`}${pages.length ? 'export const first = async () => withTrade(await opened())\n' : ''}`)
  put('src/main.tsx', `// Opens the workspace: on its server (\`npm start\`, \`npm run dev\`), or, for somebody who chooses it, in this browser when no server answers.
import { begin } from './begin.tsx'
import './main.css'

void begin(document.getElementById('root') ?? document.body, async () => (await import('./base/browser.ts')).browserSource(${JSON.stringify(asked.id)}), async () => (await import('./first.ts')).first())
`)
  put('src/main.css', `/* The kit, and the classes this app itself uses. Each module has its own file beside it. */\n@import "../blocks/bos/kit.css";\n@source ".";\n@source "../own";\n`)
  return asked.lang ?? 'en'
}
/** What was known about the trade when the business was made, as pages it opens with in Docs. */
const tradePages = (pages) => `// What was known about this trade when the business was made: pages in Docs, the first time it opens. After that this is not read again.
import type { Held } from './base/model.ts'
import { write } from './docs/write.ts'

const PAGES = ${JSON.stringify(pages.map(({ id, title, icon, words }) => ({ id, title, icon, words: words.split('\n') })), null, 2)}
export function withTrade(held: Held): Held {
  const now = Date.now(), by = held.house![0]!.me
  return { ...held, doc: [...(held.doc ?? []), ...PAGES.map(({ words, ...page }, n) => ({ ...page, parent: null, order: 10 + n, by, at: now, made: now, star: true, body: write(words.join('\\n')) }))] }
}
`
/** One of the smaller apps, made for a trade: its name, look and region go in the one line that holds them. */
function likeOne(folder, like, head, put) {
  cpSync(STARTER, join(folder, 'src'), { recursive: true, filter: (from) => { const at = relative(join(STARTER, 'made-up'), from); return at.startsWith('..') || at === '' || at === 'rows.ts' || at === `${like}.tsx` } })
  const file = join(folder, 'src/made-up', `${like}.tsx`), source = text(file), at = source.indexOf(': Shelved = {'), end = source.indexOf('fill:', at)
  let top = source.slice(at, end)
  for (const key of ['id', 'name', 'line', 'look', 'currency', 'lang', 'zone']) if (head[key]) { const was = new RegExp(`\\b${key}: '(?:[^'\\\\]|\\\\.)*'`); if (!was.test(top)) throw new Error(`${like}.tsx has no ${key}`); top = top.replace(was, () => `${key}: '${head[key].replaceAll('\\', '\\\\').replaceAll("'", "\\'")}'`) }
  writeFileSync(file, source.slice(0, at) + top + source.slice(end))
  put('src/made-up/index.ts', `// The rows the app opens with, made up. Replace them with yours: src/business.ts says what each one holds.\nimport type { Shelved } from '../business.ts'\nimport { ${like} } from './${like}.tsx'\n\nexport const MADE_UP: Shelved[] = [${like}]\n`)
  put('src/main.css', `/* The kit, and the classes this app itself uses. Your own rules go in @layer app. */\n@import "../blocks/bos/kit.css";\n@source ".";\n`)
  return head.lang ?? /lang: '(\w+)'/.exec(top)?.[1] ?? 'en'
}
/** A logo from a file, as the app will serve it: its pictures go in `public/`, and what they say about themselves goes with the name. */
function logoOf(file) {
  if (!existsSync(file)) throw new Error(`--logo: there is no file ${file}`)
  const type = { svg: 'svg', png: 'png', jpg: 'jpeg', jpeg: 'jpeg', webp: 'webp' }[file.split('.').pop().toLowerCase()], files = []
  if (!type) throw new Error('--logo is an SVG, PNG, JPG or WebP file')
  const { logo, colours } = logoFrom(type === 'svg' ? text(file) : `data:image/${type};base64,${readFileSync(file).toString('base64')}`), end = type === 'jpeg' ? 'jpg' : type
  const kept = (name, url) => { files.push([`public/${name}.${end}`, Buffer.from(url.split(',')[1], 'base64')]); return `/${name}.${end}` }
  return { colours, files, logo: { ...logo, url: kept('logo', logo.url), ...(logo.night ? { night: kept('logo-night', logo.night) } : {}) } }
}
/** What a website says of its business, as if it had been typed here; what was typed goes before it. Its logo is laid in `into` for as long as it is needed. */
export async function fromWebsite(asked, into, reach) {
  // The reader belongs to the app, where the kit has a name; here the part of it that needs no page answers to that name.
  registerHooks({ resolve: (name, from, next) => next(name === '@siso-blocks/bos' ? pathToFileURL(join(KIT, 'bos/src/frame/sums.ts')).href : name, from) })
  const { readSite, siteSaid } = await import('../workspace/src/website/said.ts'), bring = reach ?? (await import('../workspace/src/server/reach.ts')).openReach()
  await readSite(asked.website, async (address) => { const { bytes, type, at } = await bring(address); return { blob: new Blob([bytes]), type, at } })
  const site = siteSaid(asked.website); if (typeof site === 'string') throw new Error(`--website ${asked.website}: ${site === 'address' ? 'that is not the address of a website' : 'it did not answer'}`)
  const { logo, ...house } = site.house, picture = logo && /^data:image\/(\w+)/.exec(logo)?.[1], file = logo && join(into, `logo.${logo.startsWith('<svg') ? 'svg' : picture}`)
  if (file) writeFileSync(file, picture ? Buffer.from(logo.split(',')[1], 'base64') : logo)
  const chosen = asked.as || asked.like || asked.tables || asked.filled || asked.shape === 'agency-ops'
  return { ...house, ...(file ? { logo: file } : {}), ...(site.like && !chosen ? { as: site.like } : {}), ...asked, told: site.told }
}
/** What we know about its trade: the one that was asked for, or the one its ready-made business is. A name `--like` has no small app for is a trade too. */
export async function tradeOf(asked, how = {}) {
  const like = asked.like && !LIKE.includes(asked.like) ? asked.like : undefined, trade = asked.trade ?? like
  if (!trade && (!asked.as || meant(asked.as).guess)) return {}
  if (trade && asked.as) throw new Error('--trade brings its own business: leave out --as')
  const own = !asked.as && !asked.tables && !asked.filled, brought = await start(trade ?? asked.as, { lang: asked.lang, places: asked.places && placesOf(asked.places), own, ...how }).catch((error) => { if (trade) throw error; return {} })
  return { ...brought, ...(like ? { like: undefined } : {}), ...(asked.as ? { as: asked.as } : {}) }
}
/** A whole business said in one file: read and tried out first, with everything in it that does not hold said at once and nothing written yet. */
async function shaped(asked) {
  if (!asked.shape || asked.shape === 'agency-ops') return asked
  if (asked.shape === 'shop') {
    for (const one of ['as', 'like', 'tables', 'trade']) if (asked[one]) throw new Error(`--shape shop is a whole business by itself: leave out --${one}`)
    if (!asked.filled) throw new Error('--shape shop is the made-up home shop: add --filled. For an empty one of your own take --as shop')
    return { ...asked, shop: true }
  }
  for (const one of ['as', 'like', 'tables', 'trade', 'filled']) if (asked[one]) throw new Error(`--shape is a whole business by itself: leave out --${one}`)
  let kept
  try { kept = { made: new Date().toISOString().slice(0, 10), ...JSON.parse(readFileSync(resolve(asked.shape), 'utf8')) } } catch (error) { throw new Error(`${asked.shape}: ${error.message}`) }
  const { faults } = await (await import('./lay.mjs')).lay(kept, { rows: true }).catch((error) => { throw new Error(`${asked.shape}: ${error.message}`) }), name = asked.name ?? kept.business?.name
  if (faults.length) throw new Error(`${asked.shape} does not hold:\n  ${faults.join('\n  ')}`)
  return { ...asked, kept, as: 'ours', examples: true, ...(name ? { name } : {}) }
}
/** The Library as a place of the workspace, laid in by Data OS itself. Its files are kept count of like the workspace's own, so an update brings the newer ones. */
function withLibrary(folder, stays) {
  if (!existsSync(LAYS)) { if (stays) throw new Error('--stays is about the Library, and Data OS is not beside this kit'); return {} }
  execFileSync(process.execPath, ['--no-warnings', LAYS, 'block', folder, ...(stays ? ['--stays'] : [])], { stdio: ['ignore', 'ignore', 'inherit'] })
  return { library: versionOf(DATA_OS) }
}
/** Writes a new Agency OS into `folder`, which must be empty or not there. */
export function newOs(folder, asked = {}) {
  if (asked.shape === 'agency-ops') {
    for (const one of ['as', 'like', 'tables', 'trade', 'team']) if (asked[one]) throw new Error(`--shape agency-ops is a whole business by itself: leave out --${one}`)
    asked = { name: 'Agency Operations', ...asked }
    resolveScaffoldPacks(asked)
  }
  const { like } = asked
  if (asked.inventory) throw new Error('--inventory is retired: stock is kept in data/business.db')
  if (like && !LIKE.includes(like)) throw new Error(`--like is one of ${LIKE.join(', ')}`)
  if (asked.as && !asked.kept && !BUSINESSES.includes(asked.as)) throw new Error(`--as is one of ${BUSINESSES.join(', ')}`)
  if (asked.as && (like || asked.tables || asked.filled)) throw new Error('--as is a whole business by itself: leave out --like, --tables and --filled')
  if (asked.stays && (like || asked.noLibrary)) throw new Error('--stays is about the Library: leave out --like and --no-library')
  if (asked.team && !asked.as) throw new Error('--team comes with a whole business: --as vet --team')
  if (like && (asked.logo || asked.letters || asked.frame)) throw new Error('--logo, --letters and --frame are for the whole workspace: leave out --like')
  for (const [flag, all] of [['letters', LETTERS], ['frame', FRAMES], ['style', Object.keys(STYLES)], ['corners', CORNERS], ['spacing', SPACINGS], ['sheet', SHEETS], ['icons', ICONS]]) if (asked[flag] && !all.includes(asked[flag])) throw new Error(`--${flag} is one of ${all.join(', ')}`)
  const own = asked.look && (like ? LOOKS.find((one) => one === asked.look) : lookFor(asked.look))
  if (asked.look && !own) throw new Error(`--look is ${like ? '' : "a colour, as '#e4572e', or "}one of ${LOOKS.join(', ')}`)
  const logo = asked.logo && logoOf(asked.logo)
  if (like && STYLED.some((key) => asked[key])) throw new Error('A style is for the whole workspace: leave out --like')
  if (asked.second && !hexOf(asked.second)) throw new Error("--second is a colour, as '#f2b705'")
  asked = { ...asked, look: own ?? logo?.colours[0], logo: logo && (own ? { ...logo.logo, rough: true } : logo.logo) }
  // A workspace opens in the dark frame with its places along the top. A ready-made business keeps the colour that came with it.
  if (!like) asked = { ...asked, frame: asked.frame ?? STYLES[asked.style]?.frame ?? 'night', look: asked.look ?? (asked.as ? undefined : 'harbour') }
  if (asked.lang && !['en', 'vi'].includes(asked.lang)) throw new Error('--lang is en or vi')
  if (asked.currency) { asked = { ...asked, currency: asked.currency.toUpperCase() }; if (!Intl.supportedValuesOf('currency').includes(asked.currency)) throw new Error(`${asked.currency} is not a currency code: GBP, USD, VND`) }
  if (asked.zone) try { new Intl.DateTimeFormat('en', { timeZone: asked.zone }) } catch { throw new Error(`${asked.zone} is not a time zone: Europe/London`) }
  if (asked.ownBoundary !== undefined && (asked.ownBoundary?.dir !== 'own/' || asked.ownBoundary?.protected !== true)) throw new Error('own boundary must be { dir: "own/", protected: true }')
  if (existsSync(folder) && readdirSync(folder).some((one) => one !== '.git')) throw new Error(`${folder} is not empty. Give a new folder, or --kit-only to add the kit to the app that is there.`)
  const sets = like ? [] : setsOf(asked.tables)
  if (asked.places) placesOf(asked.places)
  if (!like) checkConnect(asked)
  const name = asked.name ?? basename(folder).replace(/[-_]+/g, ' ').replace(/^./, (one) => one.toUpperCase()), id = slug(name)
  const put = (path, body) => { mkdirSync(dirname(join(folder, path)), { recursive: true }); writeFileSync(join(folder, path), body) }
  copyKit(join(folder, 'blocks'))
  for (const [path, body] of logo?.files ?? []) put(path, body)
  const lang = like ? likeOne(folder, like, { ...asked, id, name }, put) : workspace(folder, { ...asked, id, name, sets }, put)
  put('src/vite.d.ts', `/// <reference types="vite/client" />\n`)
  put('index.html', `<!doctype html>\n<html lang="${lang}">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover,interactive-widget=resizes-content">\n<title>${name.replace(/[<&]/g, (one) => (one === '<' ? '&lt;' : '&amp;'))}</title>\n<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23808a8c' stroke-width='2' stroke-linejoin='round'%3E%3Cpath d='M12 3 2.5 8 12 13l9.5-5zM2.5 12.5l9.5 5 9.5-5M2.5 17l9.5 5 9.5-5'/%3E%3C/svg%3E">\n${like ? '' : `<link rel="manifest" href="/app/manifest.webmanifest">\n<link rel="apple-touch-icon" href="/app/icon/180.png">\n<meta name="apple-mobile-web-app-capable" content="yes">\n<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">\n`}</head>\n<body><div id="root"${like ? '' : ` data-wait${{ side: '="side"', pale: '="pale"', colour: '="pale"' }[asked.frame] ?? ''}`}></div><script type="module" src="/src/main.tsx"></script></body>\n</html>\n`)
  put('vite.config.js', `import tailwindcss from '@tailwindcss/vite'\nimport blocks from './blocks/bos/vite.mjs'\n${like ? '' : "import server from './src/server/dev.mjs'\n"}\n// icons 'first': an icon from lucide-react is drawn by the kit when the kit has drawn it.\nexport default { plugins: [tailwindcss(), blocks({ icons: 'first' })${like ? '' : ', server()'}] }\n`)
  const deps = packages(like ? [] : EDITOR, like ? [] : ['@types/node', '@types/pg', 'agent-browser', '@ast-grep/cli'])
  if (!like) deps.dependencies.xlsx = json(join(KIT, 'sheets/package.json')).dependencies.xlsx
  put('package.json', `${JSON.stringify({ name: id, version: '0.1.0', private: true, type: 'module', ...(like ? {} : { engines: { node: !asked.noLibrary && existsSync(LAYS) ? '>=22.18' : '>=22.13' } }), scripts: { dev: 'vite', build: `tsc --noEmit && vite build${like ? '' : ` && vite build --ssr && ${BUILT}`}`, ...(like ? {} : { machine: 'python3 -B ops/machine/install.py', see: 'node blocks/bos/bin/see.mjs', 'prove-screens': 'node --no-warnings blocks/bos/bin/prove-screens.mjs', start: 'node --disable-warning=ExperimentalWarning blocks/bos/bin/follow.mjs --start', follow: 'node --no-warnings blocks/bos/bin/follow.mjs', 'prove-rules': 'node --no-warnings blocks/bos/bin/prove-rules.mjs', check: CHECK, 'check:press': `${CHECK} --press`, demo: 'npm start demo', test: 'node blocks/bos/bin/check-foundation.mjs' }), preview: 'vite preview', parts: 'node --no-warnings blocks/bos/bin/parts.mjs', look: 'node --no-warnings blocks/bos/bin/look.mjs --out dist/look' }, ...deps }, null, 2)}\n`)
  const [, BOS] = names()
  put('tsconfig.json', `${JSON.stringify({ compilerOptions: { target: 'es2023', module: 'esnext', moduleResolution: 'bundler', lib: ['es2023', 'dom', 'dom.iterable'], types: ['vite/client'], jsx: 'react-jsx', strict: true, noEmit: true, incremental: true, tsBuildInfoFile: 'node_modules/.cache/agency-os.tsbuildinfo', skipLibCheck: true, allowImportingTsExtensions: true, paths: Object.assign({}, ...PACKAGES.map((part, n) => typed(names()[n], part))) }, include: like ? ['src'] : ['src', 'own', 'connect', 'library'] }, null, 2)}\n`)
  // Spreadsheets come straight from their maker, which npm 12 refuses unless the app says so: only what the app itself asks for.
  if (!like) put('.npmrc', 'allow-remote=root\n')
  put('.gitignore', `node_modules\ndist\n${like ? '' : 'dist-server\ndata\n.follow\n.os-kit-new\n'}`)
  if (!like) { put('Dockerfile', DOCKER); put('.dockerignore', 'node_modules\ndist\ndist-server\ndata\n.follow\n.git\n'); put('README.md', workspaceReadme(name)) }
  put('AGENTS.md', like ? guide(name, like, BOS) : workspaceGuide(name, BOS))
  put('CLAUDE.md', '@AGENTS.md\n')
  // What is the workspace's is written down, so that `update` knows it from what the business wrote itself.
  if (!like) {
    put(DISK_POLICY, `${JSON.stringify(diskPolicyFor(folder), null, 2)}\n`)
    put('own/README.md', OWN)
    for (const [path, body] of Object.entries(TESTS)) put(path, body.replaceAll('{{name}}', JSON.stringify(name)))
    put(WORKFLOW, CHECK_WORKFLOW)
    if (STYLED.some((key) => asked[key])) put('own/style.json', `${JSON.stringify(Object.fromEntries(['look', 'letters', 'frame', ...STYLED].filter((key) => asked[key]).map((key) => [key, asked[key]])), null, 2)}\n`)
    withConnect(folder, asked)
    writeLock(folder, { name, kit: versionOf(KIT), packs: resolveScaffoldPacks(asked), ...(asked.noLibrary ? {} : withLibrary(folder, asked.stays)), files: laid(folder, asked.kept ? [`src/ready/all/${asked.as}.json`] : []) })
  }
  return { id, name, like: like ?? 'workspace' }
}
/** Where Bedrock lies for its Agent Kit: KIT_BEDROCK when it is named, else the release this kit is pinned to (platform.json), fetched once and checked by its sha256. */
export function bedrockAt(env = process.env) {
  if (env.KIT_BEDROCK) return env.KIT_BEDROCK
  try {
    const platform = join(KIT, 'bin/platform.mjs'), out = execFileSync(process.execPath, ['--no-warnings', platform, 'fetch', 'bedrock', '--json'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 120_000 })
    return JSON.parse(out).fetched?.find((one) => one.name === 'bedrock')?.treeDir
  } catch { return undefined }
}
/** The one check of an app, and what the build ends with: the foundation and what it opens with, quick, so a build never runs the whole check. */
export const CHECK = 'node --no-warnings blocks/bos/bin/check-app.mjs', BUILT = 'npm test && npm start check'
/** The commands earlier kits wrote for `check`, which an update replaces with CHECK; a command of the business's own stays. */
export const OLD_CHECKS = ['npm start check', 'npm test && npm start check']
export const WORKFLOW = '.github/workflows/check.yml'
/** GitHub runs the one check on every pull request. A private repository spends no paid minutes on a runner of its own. */
export const CHECK_WORKFLOW = `# The app's one check, on every pull request and every change to main: types, build, the core rules of money, stock and roles, its own
# tests (tests/), every page opened in a real browser, the money and stock faults. Buttons are pressed by \`npm run check:press\`. The receipt is kept with the run (dist/check.json).
# A private repository spends no paid minutes when it names a runner of its own: Settings, Secrets and variables, Actions, Variables,
# RUNNER = self-hosted (or that runner's label). Without GitHub, the same command runs before an update goes live (npm run follow).
name: check
on:
  pull_request:
  push:
    branches: [main]
  workflow_dispatch:
permissions:
  contents: read
concurrency:
  group: check-\${{ github.ref }}
  cancel-in-progress: true
jobs:
  check:
    runs-on: \${{ vars.RUNNER || 'ubuntu-latest' }}
    timeout-minutes: 30
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0
      - uses: actions/setup-node@v4
        with:
          node-version: 24
      - run: if [ -f package-lock.json ]; then npm ci --no-audit --no-fund; else npm install --no-audit --no-fund; fi
      # Every page is opened; nothing is pressed here. \`npm run check:press\` presses every button, by hand or by schedule.
      - run: npm run check
      - uses: actions/upload-artifact@v4
        if: always()
        with:
          name: check
          path: dist/check*.json
          if-no-files-found: ignore
`
/** Where the business's own tests go, beside own/: \`npm run check\` runs each one. Theirs from the day it is made: an update never touches it. */
const TESTS = {
  'tests/README.md': `# Tests of this business

\`npm run check\` runs every \`*.test.mjs\` and \`*.test.ts\` here, after the build and with the rules of the kit. One by itself:
\`node --import ./blocks/bos/checks/hooks.mjs --test tests/rule.test.mjs\`. The hooks let a test import the app's own \`src/\` and \`own/\` as the build does.

Before a version goes to a client, run \`npm run check:press\`: the same check with every different button, tab and menu pressed once.

- \`rule.test.mjs\`: a rule, on the app's own code. No browser.
- \`page.test.mjs\`: a page, opened in a real browser on the built app (\`blocks/bos/checks/page.mjs\`).

An update of the workspace never touches this folder.
`,
  'tests/rule.test.mjs': `// A rule of this business, on its own code: a bill paid partly by card and the rest in cash comes to the bill, to the penny.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { app } from '../blocks/bos/checks/hooks.mjs'

const { partsOf } = await import(app('src/till/split.ts'))
const { paidBy } = await import(app('src/till/pay.ts'))

test('a bill of 19.99 paid 10.00 by card and 9.99 in cash comes to 19.99', () => {
  assert.equal(paidBy(partsOf({ card: 1000, cash: 999, transfer: 0, debt: 0 })), 1999)
})
`,
  'tests/page.test.mjs': `// A page of this business, in a real browser: Home opens without an error and says whose it is.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { openPage } from '../blocks/bos/checks/page.mjs'

test('Home opens without an error and says the name of the business', async (t) => {
  const page = await openPage('/#/home')
  t.after(page.close)
  assert.deepEqual(page.errors, [])
  const text = await page.text()
  assert.ok(text.includes({{name}}), 'Home does not say ' + {{name}} + ': ' + text.slice(0, 200))
})
`,
}
/** What stands in `own/` before anything of the business does. */
const OWN = `# What only this business has

A folder here is a block: a place in the workspace with its own page, beside Home, Docs and the rest. Found by itself, on and off in
Settings, Blocks. An update of the workspace never touches this folder.

    own/debts/block.tsx     its name, its icon, its page, what waits in it, what search finds
    own/debts/page.tsx      the page
    own/debts/server.ts     its server, when it needs one: answers under /api/own/debts/

\`\`\`tsx
// own/debts/block.tsx
import { HandCoins } from 'lucide-react'
import { late } from '../../src/base/late.ts'
import { lastSaid } from '../../src/own/ask.ts'
import { block } from '../../src/own/block.ts'

export default block((t) => ({ id: 'debts', label: t('Debts', 'Công nợ'), line: t('Who owes us, and whom to call today', 'Ai còn nợ, hôm nay gọi ai'), icon: <HandCoins />,
  page: late(() => import('./page.tsx')),
  // instead: 'money',      it does the work of our Money: that one is away while this one is on
  // needs: ['customers'],  another block here it cannot do without
  waits: (box) => lastSaid<{ late: number }>(box, 'debts', '/how-many')?.late ?? 0 }))
\`\`\`

\`\`\`ts
// own/debts/server.ts: an app that runs already, as it is. It learns who asks from the line \`x-pass\` (\`passOf\` in src/server/pass.ts, one file to take along).
import { through } from '../../src/server/own.ts'

export default through({ at: process.env.DEBTS_AT ?? 'http://127.0.0.1:5100', key: process.env.DEBTS_KEY, under: '/api/debts' })
\`\`\`

A few lines of its own instead: \`export default door(async (request, who, box) => Response.json(…))\`. The page asks with \`useOwn('debts', '/list')\` and
\`askOwn('debts')('/paid', { id })\` (src/own/ask.ts). What it keeps can be rows of a table (\`src/tables/named.ts\`): then people, agents, search and undo work on it
without a line more.

## An app you have already, with its own screens

**Start with all of it, as it runs.** Two files of one line, and every screen it has stands in this workspace, at its own address, under this sign-in:

\`\`\`tsx
// own/shop/block.tsx
import { running } from '../../src/own/running.ts'
export default running((t) => ({ id: 'shop', label: t('Shop', 'Cửa hàng'), icon: <Store /> }))
\`\`\`

\`\`\`ts
// own/shop/server.ts
import { running } from '../../src/server/running.ts'
export default running({ at: process.env.SHOP_AT ?? 'http://127.0.0.1:3400', key: process.env.SHOP_KEY })
\`\`\`

Then one screen after the other is built here, when there is a reason to: a block that says \`behind: '/m/debts/*'\` takes that address over, and gives it back when it
is switched off. All of it, what it does not do and how to go back: \`blocks/bos/docs/AN-APP-THAT-RUNS.md\`.

**Its screens as files.** They go in as they are, and what stands between them and this workspace is a few lines. A copy goes stale while the app goes on being
worked on, so this is for a screen that is done moving there:

\`\`\`tsx
// own/debts/page.tsx: its screen, in a room of its own: its words, colours, dialogs and toasts stay its own, and end where its page ends.
import { room } from '../../src/own/room.tsx'
import '../shop/their-tokens.css?inside'

export default room(() => import('../shop/debts/Page.tsx'))
\`\`\`

\`\`\`ts
// own/shop/server.ts: one server behind all of its screens.
export default through({ at: process.env.SHOP_AT ?? 'http://127.0.0.1:5100', key: process.env.SHOP_KEY })
export const parts = { debts: ['/api/debt'], till: ['/api/pos'] }   // whose address is whose: a block that is off has none
export const plain = ['/api/session']                               // it asks for /api/… by itself, in pictures and downloads too
export const links = '/m/'                                          // links it sent people before: /m/debts?tab=late opens #/debts
\`\`\`

Its router gets \`useAddress('debts', path)\` (src/own/address.ts): \`path\`, \`search\` and \`go\`. Its server learns who asks from \`x-pass\`, with their email and the
names of their roles. Leave the truth where it is: what its server keeps, no table here keeps a second time.

## Its look

\`own/style.json\` dresses the whole workspace. Every line is optional, and it is read again when the file changes:

\`\`\`json
{ "style": "paper", "look": "#0a7d5a", "second": "#f2b705", "corners": "round", "keeps": "Tarn Agency" }
\`\`\`

| Line | What it takes |
|---|---|
| \`style\` | ${Object.keys(STYLES).join(', ')} |
| \`look\`, \`second\` | the business's colour and a second one, each as \`#0a7d5a\` |
| \`corners\`, \`spacing\`, \`sheet\` | ${CORNERS.join(', ')}; ${SPACINGS.join(', ')}; ${SHEETS.join(', ')} |
| \`letters\`, \`frame\`, \`icons\` | ${LETTERS.join(', ')}; ${FRAMES.join(', ')}; ${ICONS.join(', ')} |
| \`keeps\` | who looks after it. With this line nobody inside can change the look; without it they can, in Settings, Look |

One that turned out good for everybody? It is written the way the workspace's own places are: give it back, and every business has it.
`
/** The business in a box: what runs is Node, two folders and the engine of the Library. Everything it keeps is in /data. */
const DOCKER = `FROM node:24-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm install --no-audit --no-fund
COPY . .
RUN npm run build && mkdir -p library/engine

FROM node:24-slim
WORKDIR /app
COPY --from=build /app/package.json ./
COPY --from=build /app/dist dist
COPY --from=build /app/dist-server dist-server
COPY --from=build /app/ops ops
COPY --from=build /app/library/engine library/engine
RUN mkdir /data && chown node:node /data
ENV NODE_ENV=production HOST=0.0.0.0 PORT=4600 DATA=/data
USER node
VOLUME /data
EXPOSE 4600
HEALTHCHECK --interval=30s --timeout=3s CMD ["node", "-e", "fetch('http://127.0.0.1:'+process.env.PORT+'/health').then((r)=>process.exit(r.ok?0:1),()=>process.exit(1))"]
CMD ["node", "dist-server/start.js"]
`
const guide = (name, like, BOS) => `# ${name}

An Agency OS on the kit in \`blocks/\`. It started as a copy of the made-up \`${like}\` business and already works.

**First check:** \`npm install && npm run build\`. Run it: \`npm run dev\`.

## Where things are

- \`src/business.ts\`: what a business is, as one type. \`src/made-up/${like}.tsx\` fills it with rows. Put the real ones there, or
  fetch them in \`openBusiness\`.
- \`src/desk.tsx\`: what every page reads, and the changes people make (\`move\`, \`add\`, \`mark\`, \`answer\`). Send those to your server here.
- \`src/pages/\`: one file a page. Take one out, or copy one to make another. \`src/app.tsx\` holds the side bar and the addresses.
- \`src/words.ts\`: the app's own words, in each language.

${making(BOS)}`
const making = (BOS) => `## Making a screen

1. **Ask whether it is there already:** \`npm run parts -- has paid in parts\` names the file that does it.
   **Find it before you draw it:** \`npm run parts -- find late invoices\`, then \`npm run parts -- show work-queue\` for its props and
   code that works. \`npm run parts -- pages\` lists whole pages to copy. A * marks a part chosen by hand: take it first.
   No part says it? \`npm run parts -- shelf sankey\` searches 725 more from Arc UI, Evil Charts and 38 other open libraries, and
   \`npm run parts -- take bklit:sankey-chart src/taken\` copies one in, licence and all.
2. Import it: \`import { WorkQueue } from '${BOS}'\`. Give it data and callbacks; it draws its own loading, empty, error and
   offline states from \`status\`.
3. **No colour of your own.** Use the \`--sys-*\` roles (\`blocks/ui/tokens/default.css\`). Then all twelve looks, light and dark, work.
4. Money is in whole minor units (pence). Days are \`2026-12-24\`. The business's currency, language and clock are set once, in \`openBusiness\`.
5. **It goes in when the picture check passes.** With the app running, \`npm run look -- http://localhost:5173 --pages home,orders\` (the address
   it printed) opens each page on a phone, a tablet and a desk, day and night, English and Vietnamese. It counts what is wrong, with the place and
   the number: errors, overflow, cut or faint or tiny words, small targets, nameless buttons, boxes in boxes, a press with no answer and more.
   Open \`dist/look/index.png\` and each \`dist/look/<page>.png\` and look. \`--ratchet look.json\` writes down what is there today, then fails only on what is new.

An icon the kit has not drawn: \`node blocks/bos/bin/icon.mjs find forklift\`. A part it lacks: \`blocks/bos/docs/MAKE-A-PART.md\`.
`
// The two one-time setup lines for encrypted off-server backups (never a default target).
const OFFSITE_INIT = 'sudo node ops/restore/offsite-init.mjs --config /etc/bos-backup/config.json --engine sqlite --target <sftp:user@host:/path|s3:https://endpoint/bucket/prefix> --data ./data'
const OFFSITE_TIMER = 'sudo node ops/restore/install-systemd.mjs --config /etc/bos-backup/config.json --enable'
const workspaceReadme = (name) => `# ${name}

## Run

\`\`\`sh
npm install
npm run build
npm start
\`\`\`

Work locally: \`npm run dev\`. Demo without sign-in: \`npm run build && npm run demo\`.
Prove every screen in a real browser: \`npm run prove-screens -- --all\` (or \`--only home\`).

## Off-server backups

By default all copies lie on this same server, with no default off-server target.
Run these two lines once on the server with your own SFTP or S3-compatible target, then start the server with \`BACKUP_STATUS=/var/lib/bos-backup/status.json\`:

\`\`\`sh
${OFFSITE_INIT}
${OFFSITE_TIMER}
\`\`\`

On a Mac the second line is \`install-launchd.mjs\` with \`--user <your Mac user>\` added.

For a dedicated Linux server, see \`ops/machine/README.md\` for signed updates, restore checks and alarms.
See \`ops/restore/README.md\` for Postgres, restore, and check commands, and \`AGENTS.md\` for workspace details.
`
// How whoever runs this calls the kit and puts an app online; the kit itself knows only its own files.
const UPDATE = process.env.KIT_CALLED ? `${process.env.KIT_CALLED} update` : 'node ../kit/bos/bin/update.mjs', GIVE = process.env.KIT_CALLED ? `${process.env.KIT_CALLED} give` : 'node ../kit/bos/bin/give-os.mjs', ONLINE = process.env.KIT_ONLINE
const workspaceGuide = (name, BOS) => `# ${name}

A whole Agency OS that already works: Home, Docs, Tables, Whiteboards, Calendar, Chat, Checklists, Time, Agents, Automations, Money,
Files and People, with search, news, undo, twelve looks, day and night, English and Vietnamese, phone and desktop. \`src/\` is that workspace and \`blocks/\` the kit it is drawn
with, the same for every business; what only this one has goes in \`own/\`.

${LOOK}

**First check:** \`npm install && npm run build\`. Work on it: \`npm run dev\`. Run the business: \`npm start\`.
**Prove every screen in a real browser:** \`npm run prove-screens -- --all\` (or \`--only home\`, \`--changed origin/main\`).
**Show it:** \`npm run demo\` opens it on this machine without a sign-in, and the menu under your face takes anybody else's seat.
The build ends with \`npm run check\`: everything that does not hold in \`src/first.ts\` (a link to nothing, a column nobody has, half a cent), all of it at once.

## Fit it to the business, in this order

1. **A business like it may stand ready.** \`npm run parts -- businesses\` lists 15, whole: tables, views, checklists, rooms, colours, a picture.
   Take one in \`src/first.ts\` (\`withReady(bare({ … }), 'gym')\`), or start again with \`--as gym\`, then change what is different here.
   **None fits? Say yours in one file,** the quickest way there is: \`npm run parts -- businesses groomer --json\` prints one whole (tables, columns,
   views, rows, checklists, booking, screens). Change it, keep it as \`src/ready/all/ours.json\`, and take \`'ours'\` in \`src/first.ts\`; or start again with \`--shape ours.json\`, which
   tells everything that does not hold before it writes anything.
2. **Then tables.** Most of what a trade needs is a table with the right columns and views: stock, bookings, cases, jobs, patients.
   Look for them ready made: \`npm run parts -- tables patients\` searches 87 sets, linked and with their views. Put the ones that fit
   in \`src/first.ts\`: \`withTables(bare({ … }), ['electronic-health-record'])\`; rename and drop columns on the page. Write the rest yourself in
   \`bare()\` in \`src/sample.ts\`, with \`fields\`, \`views\` (grid, board, calendar, gallery, timeline, form, chart) and links
   between them. A page can show a table live.
3. **Then docs:** the handbook, the price list, how each job is done. \`src/docs/templates.ts\` has 34, a whole handbook among them.
   \`write()\` in \`src/docs/write.ts\` turns plain text into a page; \`must\` on one asks everybody to read it.
4. **Then screens, each a sentence and no code.** \`await withScreens(first, ['Front desk: customers waiting, late jobs as tickets, who is on,
   how many open jobs, a button to add a job, a button that tells Workshop "Bring it up"'])\` makes a page of the app of it, laid out for a desk,
   a phone and a screen on the wall. It knows your tables, rooms, checklists, pages and people by their names, and says which words it did not
   understand. People make them under Screens in the app, agents with the tool \`screen\`.
5. **Then a block of its own** in \`own/\`, only when none of these can say it: a floor plan, a till, a route map. An app the business has already comes in whole, on
   the first day, with two lines there: \`blocks/bos/docs/AN-APP-THAT-RUNS.md\`.
5. **What happens again and again** needs no code: a checklist (\`src/checks/\`, opening up, a safety round) comes back by itself, and an
   automation (\`src/rules/\`) says "when a row becomes Paid, tell its owner".
6. Turn off what the business does not need: \`places\` of the house in \`src/first.ts\` names what stands in the menu, and Settings, Blocks changes it later.

## A block of its own

An owner changes the name in Settings → Workspace, colours in Look, the menu in Blocks and permissions in Roles.
Switching a block off keeps its data. For a column, open the table's grid and choose Add a field.
After the first start, editing \`src/first.ts\` will not change saved settings.

Give each page a new folder directly under \`own/\`. Its id must match the folder. These three files make an
owner-only list at \`#/bookings\`. No registration step is needed. Rebuild and restart after adding a server.
If the menu lists only selected pages, ask the owner to enable Bookings in Settings → Blocks.

\`\`\`tsx
// own/bookings/block.tsx
import { CalendarDays } from 'lucide-react'
import { late } from '../../src/base/late.ts'
import { block } from '../../src/own/block.ts'

export default block(t => ({
  id: 'bookings', label: t('Bookings', 'Đặt chỗ'), icon: <CalendarDays />,
  page: late(() => import('./page.tsx')),
}))
\`\`\`

\`\`\`tsx
// own/bookings/page.tsx
import { useOwn } from '../../src/own/ask.ts'

export default function Bookings() {
  const { said, wrong } = useOwn<{ id: number, note: string }[]>('bookings', '/list')
  if (wrong) return <p>Bookings unavailable</p>
  return <section><h1>Bookings {said?.length}</h1>{said?.map(row => <p key={row.id}>{row.note}</p>)}</section>
}
\`\`\`

\`\`\`ts
// own/bookings/server.ts
import { DatabaseSync } from 'node:sqlite'
import { join } from 'node:path'
import { door } from '../../src/server/own.ts'

export default door((request, who) => {
  if (who.access !== 'owner') return new Response(null, { status: 403 })
  if (request.method !== 'GET' || new URL(request.url).pathname !== '/list') return new Response(null, { status: 404 })
  const db = new DatabaseSync(join(process.env.DATA || 'data', 'bookings.db'))
  try {
    db.exec('CREATE TABLE IF NOT EXISTS bookings (id INTEGER PRIMARY KEY, note TEXT NOT NULL)')
    return Response.json(db.prepare('SELECT * FROM bookings ORDER BY id').all())
  } finally { db.close() }
})
\`\`\`

The workspace signs people in. Check their access in every handler. A GET to \`/api/own/bookings/list\` reaches
the handler as \`/list\`. This example starts empty. Back up and restore \`bookings.db\` separately. For an existing
PostgreSQL table, install \`pg\` and \`@types/pg\`, read the connection settings from the server environment and
return the query rows from an async handler. Keep credentials out of the page and repository.
Here is the PostgreSQL version of the same file. Run \`npm install pg && npm install -D @types/pg\` first.
Set \`PGHOST\`, \`PGDATABASE\`, \`PGUSER\`, and any credentials on the server. Create the table once as the database
owner, then grant the app user only the access it needs.

\`\`\`sql
CREATE TABLE bookings (id INTEGER PRIMARY KEY, note TEXT NOT NULL);
\`\`\`

\`\`\`ts
// PostgreSQL alternative for own/bookings/server.ts
import pg from 'pg'
import { door } from '../../src/server/own.ts'

export default door(async (request, who) => {
  if (who.access !== 'owner') return new Response(null, { status: 403 })
  if (request.method !== 'GET' || new URL(request.url).pathname !== '/list') return new Response(null, { status: 404 })
  const db = new pg.Client()
  await db.connect()
  try { return Response.json((await db.query('SELECT * FROM bookings ORDER BY id')).rows) }
  finally { await db.end() }
})
\`\`\`

To replace Calendar, add \`instead: 'calendar',\` next to the new block's id. Use the first word after \`#/\` in the
shared page's address. The replacement keeps its own id and address. Turning it off restores Calendar if enabled.
Use a second folder for a second page. More options, including search and badges, are in \`own/README.md\`.

## Update, undo and share

Keep business-specific code in \`own/\`. For an improvement that belongs everywhere, edit the shared file in
\`src/\` or \`blocks/\` and keep its original version in git. Start in this app. The commands below assume the latest kit
is in \`../kit\`. Substitute its actual folder.

1. Preview with \`${UPDATE} . --look\`. Stop the app and back up the data. Apply with \`${UPDATE} .\`.
2. When both sides changed the same lines, your file stays in use. Compare it to the copy under \`.os-kit-new/\`.
   Combine the changes in your file, then remove that copy. Run \`npm install && npm run build\` and restart.
3. To undo, stop the app. If the new server upgraded the database, restore the matching pre-update file first
   with \`npm start back data/copies/<file>\` using the new build. This takes the data back to that time.
   Run \`${UPDATE} . --back\`, then \`npm install && npm run build\` and restart.
4. To offer one shared change, run \`${GIVE} . src/base/fold.ts --look\` with your changed path.
   Review the lines for names, addresses, data and keys. Use \`${GIVE} . src/base/fold.ts --into ../kit\`
   with a writable kit checkout, then review its git diff. The change reaches others after it is accepted and released.

## Page actions and data

\`late\` (\`src/base/late.ts\`) fetches the page ahead of time, so it opens at once. The top edge is the same on every page, so nothing of a page stands in it:
its one main action is \`<Do icon={<Plus />} label="New booking" onClick={…} />\` in \`<Head title="Bookings">…</Head>\`. Every \`starts\` is found with Ctrl K.
Give its CSS classes names no other folder uses: styles stay once they are loaded.

The page reads with \`useAll('row')\`, \`useOne\`, \`useMe\` and changes things with \`box.put\`, \`box.patch\`, \`box.drop\`, or
\`box.together(() => …)\` when several changes are one act. Undo, two people editing at once and a lost connection are then taken care of.
A new kind of thing is one line in \`Kinds\` and \`KINDS\` in \`src/base/model.ts\`.

**Tables by their names.** A value is kept by the id of its column, so \`row.values.name\` is mostly nothing. \`src/tables/named.ts\` reads and
writes by the words on the page: \`rowsIn(box, 'Pets')\`, \`wordsIn(box, pet, 'Owner')\`, \`linkedTo(box, pet, 'Owner')\`, \`putIn(box, visit, 'State', 'With the vet')\`.
**Money.** A table holds whole euros (19.5), an invoice whole cents (1950): \`priceIn(box, row, 'Price')\` gives the price for a line of one.

## Agents

Most of the work in here is done by agents, so everything a person can do, an agent can do with a tool (\`src/hands/tools.ts\`): look around,
find, open, write rows, pages and messages, plan a meeting, make an invoice, set up an automation, tick a checklist, report on a job.

- **Let one in:** Agents, the agent's page, "Its way in", "Make a key". It shows the line to paste into Claude Code, Codex or any tool that
  speaks MCP. The address is \`/mcp\` on the server below.
- **What it may do** is set there too, for each kind of thing: on its own, asks first, never (\`src/hands/may.ts\`). What asks first waits under
  "Needs your yes" for whoever the agent works for. Each thing it did shows before and after, and goes back with one press.
- **A new kind of thing** needs a line in \`may.ts\` (which limit it falls under), in \`told.ts\` (how it is said) and, if agents should make it, a tool.

## Who answers to whom

Whoever has people under them is their manager; nothing else makes one (\`src/base/line.ts\`). Days off, hours, bills and what agents ask go
to the nearest one who is there, then to whoever covers for them, then to an owner. "A manager may agree to bills up to" is in the settings.

## What needs a yes first

Approvals, "What needs a yes" is a page of sentences an owner changes: "Sending an invoice over 5,000 needs a yes from an owner". It holds a person's
change as well as an agent's, and it holds in the database: \`packages/foundation.js\` is Bedrock's own, with its tests (\`npm test\`), and
the same file keeps one press from happening twice. \`.upstream-graft.json\` says which Bedrock they came from: change them there, not
here, and \`adopt --upgrade <this folder>\` in Bedrock brings the newer ones.

## A server

\`npm run build && npm start\` runs the business on http://127.0.0.1:4600: many people at once, each seeing the others' work as it happens,
kept for good in \`data/business.db\`. \`npm run dev\` runs the same beside the pages. It needs the Node \`package.json\` names, or a newer one, and nothing else.

- **Coming in.** The first start prints a link for the owner. Owners invite the others from their page under People: a link that works
  once, for seven days. Lost every way in? \`npm start link\` prints a new one (\`npm start link ann@example.com\` for somebody else).
${ONLINE ? `- **Online, with a link for a phone:** \`${ONLINE} <this folder>\` puts it on Cloudflare, with no server of your own to look after.\n` : ''}- **On a machine of your own.** Put a proxy with https in front and say where it is: \`ADDRESS=https://team.example.com npm start\`. \`PORT\`, \`HOST\` and
  \`DATA\` are the other settings. Phones put it on their home screen and get
  notices only over https (Settings, Your phone). Calls go from browser to browser and need https; \`ICE\` names a relay of your own for offices whose network
  lets nothing straight through (\`[{"urls":"turn:…","username":"…","credential":"…"}]\`). \`docker build -t ${slug(name)} . && docker run -p 4600:4600 -v ${slug(name)}:/data -e ADDRESS=… ${slug(name)}\` does it in a box.
- **A backup** while it runs: \`npm start backup monday.db\`, and \`npm start check monday.db\` reads one through and says what is in it. To go back, stop it: \`npm start back monday.db\`. An update that keeps things in another way lays a copy in \`data/copies/\` first, by itself; back on the version before, \`npm start back\` finds it.
  Put back from a copy, it has the messages of back then waiting again. Lay \`data/OUTBOUND_PAUSED.json\` (any words in it) before it starts: nothing goes out until the file is gone, and owners are told.
  Once a week, at night, the server gets everything back out of a copy by itself and compares it: Settings, Data says how that went.
  For encrypted copies off this server (no default target), run once on the server and start with \`BACKUP_STATUS=/var/lib/bos-backup/status.json\`:
  \`${OFFSITE_INIT}\`
  \`${OFFSITE_TIMER}\`
- **A newer workspace on older data.** \`src/server/steps.ts\` holds the steps the database took, each one once and only forward. Changed how something is kept?
  Add a step at the end, never change one that is there. A database of a newer workspace than this one is refused, and left as it is.
- **Which one is running?** \`/health?version=1\` at its address says the commit it was built from and its kit (\`APP_COMMIT=<sha> npm run build\` where there is no Git). \`/health\` alone says ok.
- **What was done stays done.** Each line of the log is tied to the one before it (\`src/server/chain.ts\`); Settings, Data says whether one was altered.
- **Somebody asks to be forgotten:** their record in the customers' table, "Erase for good" (\`src/server/forget.ts\`). Their name, numbers, words and pictures go, out of the
  log too; bills stay, without the name. Backups made before still hold them: delete those yourself.
- **Agents** come in at \`/mcp\` with a key an owner made for them. What they can do there is \`hands\` in \`src/server/with.ts\`. They read how it stood at any hour with \`as_of\`.
- **Who sees and changes what** is \`src/server/sight.ts\`, and nowhere else. A new kind of thing does not compile until it is in there.
- **The Library** (\`library/\`, configured in \`own/library/library.json\`) runs beside it, by itself, and keeps what people and agents put in it in \`data/library/\`. This server's backups do not hold that:
  \`library/engine/README.md\` says how it copies itself to a second place every day. A business that wants none deletes \`library/\`: an update leaves it out.
- **Your own sign-in** is \`who\` in \`src/server/with.ts\`: a request in, a person's id out. Another database is another \`Keep\` (\`src/server/sql.ts\`).
- **What it opens with** the first time is \`src/first.ts\`. After that the data is the truth: delete \`data/\` to begin again.
- **Pages without a server** (\`dist/\` on any web host) still work: they say that no server answers, and whoever chooses it gets a workspace in that browser only.

${making(BOS)}`

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const rest = process.argv.slice(2), asked = {}, folders = []
  try {
    for (let i = 0; i < rest.length; i++) {
      const [flag, given] = rest[i].startsWith('--') ? rest[i].slice(2).split(/=(.*)/s) : []
      if (!flag) folders.push(rest[i])
      else if (flag === 'help') { folders.length = 0; break }
      else if (flag === 'kit-only') asked.kitOnly = true
      else if (flag === 'agent-kit') asked.noAgentKit = false
      else if (flag === 'no-agent-kit') asked.noAgentKit = true
      else if (flag === 'no-library') asked.noLibrary = true
      else if (flag === 'no-whatsapp') asked.noWhatsapp = true
      else if (flag === 'no-client-desk') asked.noClientDesk = true
      else if (flag === 'no-task-os') asked.noTaskOs = true
      else if (flag === 'filled' || flag === 'examples' || flag === 'team' || flag === 'stays' || flag === 'haravan') asked[flag] = true
      else if (FLAGS.includes(flag)) { const val = given ?? rest[++i]; if (!val) throw new Error(`--${flag} needs a value`); asked[flag.replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = val }
      else throw new Error(`no such option: --${flag}`)
    }
    if (folders.length !== 1) { console.log(text(fileURLToPath(import.meta.url)).split('\n').slice(1, 26).map((line) => line.replace(/^\/\/ ?/, '').replace('node bos/bin/new-os.mjs', process.env.KIT_CALLED ? `${process.env.KIT_CALLED} new` : 'node bos/bin/new-os.mjs')).join('\n')); process.exit(folders.length ? 2 : 0) }
    const folder = resolve(folders[0]), short = relative(process.cwd(), folder) || '.', near = short.startsWith('../../..') ? folder : short
    if (asked.settings) {
      if (Object.keys(asked).length !== 1) throw new Error('--settings describes the whole business. Leave out other switches.')
      const { applyFile } = await import('./settings.mjs')
      try {
        const file = json(resolve(asked.settings))
        console.log(await applyFile(folder, file, newOs))
      }
      catch (error) { throw new Error(asked.settings + ' ' + error.message) }
    } else if (asked.kitOnly) {
      const there = [...PACKAGES, 'shelf'].find((one) => existsSync(join(folder, 'blocks', one))); if (there) throw new Error(`${near}/blocks/${there} is already there`)
      // Laid down apart first, so that what is written down is the kit's and nothing else that stands in blocks/.
      const apart = mkdtempSync(join(tmpdir(), 'new-os-'))
      try { copyKit(join(apart, 'blocks')); cpSync(apart, folder, { recursive: true }); writeLock(folder, { name: basename(folder), only: 'kit', kit: versionOf(KIT), files: laid(apart) }) } finally { rmSync(apart, { recursive: true }) }
      const { dependencies, devDependencies } = packages()
      console.log(`The kit is in ${near}/blocks.\n1. npm install ${Object.entries({ ...dependencies, ...devDependencies }).map(([one, version]) => `${one}@${version.replace('^', '')}`).join(' ')}\n2. vite.config: import blocks from './blocks/bos/vite.mjs' and plugins: [tailwindcss(), blocks({ icons: 'first' })]\n3. Your stylesheet: @import "../blocks/bos/kit.css"; then @source "."; in place of @import "tailwindcss"\n4. Before the first draw: dressPage('your-app', 'harbour') from ${names()[1]}\nFind a part: node ${near}/blocks/bos/bin/parts.mjs find late invoices\nA newer kit later: ${UPDATE} ${near}. What you change in blocks/ is kept, and \`give\` offers it back.`)
    } else {
      const beside = asked.website ? mkdtempSync(join(tmpdir(), 'new-os-')) : '', read = asked.website ? await fromWebsite(asked, beside) : asked, brought = asked.shape ? {} : await tradeOf(read), said = await shaped({ ...read, ...brought }), made = newOs(folder, said), kitted = !asked.noAgentKit && made.like === 'workspace' ? agentKit(folder, made.id, bedrockAt()) : ''
      if (beside) { rmSync(beside, { recursive: true }); console.log(`${said.told.replace(/^## (.*)\n[\s\S]*$/, '$1')} was read: ${[said.logo && 'its logo', said.look && 'its colour', said.line && 'its line', said.as && `the ready-made ${said.as}`].filter(Boolean).join(', ')}.`) }
      console.log(`${made.name} is in ${near}, ${made.like === 'workspace' ? `a whole Agency OS, ${asked.shape === 'agency-ops' ? (asked.examples || asked.filled ? 'with example agency projects' : 'ready for an agency, empty') : asked.filled ? 'with a made-up business in it to look around in' : 'ready to fill'}` : `started from the ${made.like} business`}.\n  cd ${near} && npm install && npm run dev\n${made.like === 'workspace' ? `To prove every screen in a real browser: npm run prove-screens -- --all\nTo show it, without a sign-in: npm run build && npm run demo\nFor real, with everybody in it: npm run build && npm start\nTo turn on encrypted off-server backups (choose your own SFTP or S3 target, no default):\n  ${OFFSITE_INIT}\n  ${OFFSITE_TIMER}\n` : ''}${made.like === 'workspace' && ONLINE ? `Online, with a link for a phone: ${ONLINE} ${near}\n` : ''}Then read ${made.like === 'workspace' ? `${near}/README.md and ` : ''}${near}/AGENTS.md.${kitted ? `\n${kitted}` : ''}${brought.told?.length ? `\nWhat is known of ${brought.trade} is in it: ${brought.told.join('; ')}.` : ''}`)
    }
  } catch (error) { console.error(`new-os: ${error.message}`); process.exit(1) }
}
