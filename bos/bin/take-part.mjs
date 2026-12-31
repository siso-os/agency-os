#!/usr/bin/env node
// Copies one part of the kit into any React app, keeps a lock (.siso-parts.json), updates what was taken without losing edits,
// and gives improvements back to the kit.
//   node bos/bin/take-part.mjs approval-card src/taken [--at <commit>] [--plain] [--own-colours]
//   node bos/bin/take-part.mjs page-orders src/taken      the rules of a page: its files without React
//   node bos/bin/take-part.mjs update src/taken [--look]  brings taken parts up to the newest kit, keeping local edits
//   node bos/bin/take-part.mjs give src/taken --into <kit> [--look]  merges clean changes back into a kit checkout
//   --plain         for a client's own repository: nothing in the files says where they came from. The licences of others come along all the same
//   --own-colours   for an app that has the kit's colour names (--sys-…) already: no stylesheet of ours, only the classes each part brings itself
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, rmdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { asksFor, namesOf, staysFor } from '../../host/bin/leak-guard.mjs'
import { homeOf as homeSumsOf, movedSince } from '../../host/bin/release-meta.mjs'
import { loadDictionary } from '../../host/bin/tenant-words.mjs'
import { at, BOS, doorsAt, isDoor, json, KIT, listed, near, origin, text, UI, where } from './doors.mjs'
import { svgs } from './drawn.mjs'
import { layOver } from './give-os.mjs'
import { versionOf } from './laid.mjs'
import { rulesOf } from './rules.mjs'
import { bytesAt, fetchRelease, layTogether, onceHeld, sha256, TAG_RE } from './three.mjs'

export const PARTS_LOCK = '.siso-parts.json'
export const CLASH_SUFFIX = '.siso-new'

const OWN = (({ dependencies, devDependencies }) => ({ ...dependencies, ...devDependencies }))(json(at('package.json')))
const NAMED = /(^|[;\n])(\s*)(import|export)( type)? (?:([A-Za-z_$][\w$]*), )?\{([^}]*)\} from (['"])([^'"\n]+)\7/g
const REST = /(^|[;\n])(\s*)(import|export)( type)? ((?:[A-Za-z_$][\w$]*|\* as [\w$]+|\*|[A-Za-z_$][\w$]*, \* as [\w$]+)) from (['"])([^'"\n]+)\6/g
const PLAIN = /(^|[;\n])(\s*)import (['"])([^'"\n]+)\3/g, LATE = /\bimport\((['"])([^'"\n]+)\1\)(?:\.([A-Z]\w*))?/g, BESIDE = /new URL\((['"])(\.{1,2}\/[^'"\n]+)\1, import\.meta\.url\)/g

function usedWith(doors, source, as, file, needs, from) {
  const paths = [...source.matchAll(new RegExp(`(?<![\\w$.])${as}((?:\\.\\w+)*)`, 'g'))].map((one) => one[1]).filter((path, n) => n || path), lines = new Map(), tree = {}
  if (!paths.length || paths.some((path) => !path)) return null
  for (const path of new Set(paths)) {
    let at_ = file, here = tree; const steps = path.slice(1).split('.')
    for (const [n, step] of steps.entries()) {
      const hit = doors.origin(at_, step); if (!hit) return null
      if (hit.name === '*' && n < steps.length - 1 && doors.origin(hit.file, steps[n + 1])) { here = here[step] ??= {}; at_ = hit.file; continue }
      const own = `${as}_${steps.slice(0, n + 1).join('_')}`; needs.add(hit.file); here[step] = own
      lines.set(own, `import ${hit.name === '*' ? `* as ${own}` : `{ ${hit.name} as ${own} }`} from '${near(from, hit.file)}'`); break
    }
  }
  const say = (one) => (typeof one === 'string' ? one : `{ ${Object.entries(one).map(([key, value]) => `${key}: ${say(value)}`).join(', ')} }`)
  return `${[...lines.values()].join('; ')}; const ${as} = ${say(tree)}`
}

/** One file as it is copied: each import points at the file the name is written in. The same text whichever part asked for it, so two parts share it. */
export function opened(file, doors = { KIT, at, UI, BOS, text, where, origin, isDoor }) {
  const needs = new Set(), npm = new Set(), types = new Map(), source = doors.text(file)
  if (/\.css$/.test(file)) { for (const [, , spec] of source.matchAll(/(?:@import |url\()(['"]?)(\.{1,2}\/[^'")\s]+)\1/g)) needs.add(resolve(dirname(file), spec.split(/[?#]/)[0])); return { body: source, needs, npm, types } }
  if (!/\.[jt]sx?$/.test(file)) return { body: null, needs, npm, types }
  const asks = (to, names) => { const all = types.get(to) ?? types.set(to, new Set()).get(to); names.forEach((name) => all.add(name)) }
  const pack = (spec, type) => type || npm.add(spec.split('/').slice(0, spec.startsWith('@') ? 2 : 1).join('/'))
  const body = source
    .replace(NAMED, (all, front, gap, verb, type, own, names, quote, spec) => {
      const to = doors.where(spec, file); if (!to) { pack(spec, type); return all }
      const drawn = !type && listed(names).some((one) => !one.type)
      if (!doors.isDoor(to) && spec.startsWith('.')) { if (drawn) needs.add(to); else asks(to, listed(names).map((one) => one.name)); return all }
      const by = new Map(), css = new Set(), whole = []
      for (const one of listed(names)) { const hit = doors.origin(to, one.name); if (!hit) throw new Error(`${relative(doors.KIT, file)}: nobody hands out ${one.name} at ${spec}`); hit.css.forEach((each) => css.add(each)); if (hit.name === '*') { const few = usedWith(doors, source.replace(all, ''), one.as, hit.file, needs, file); whole.push(few ?? `import * as ${one.as} from ${quote}${near(file, hit.file)}${quote}`); if (!few) needs.add(hit.file); continue } by.set(hit.file, [...(by.get(hit.file) ?? []), `${one.type ? 'type ' : ''}${hit.name === one.as ? one.as : `${hit.name} as ${one.as}`}`]) }
      if (own) throw new Error(`${relative(doors.KIT, file)}: a default and names from ${spec}`)
      // A stylesheet belongs to a door, and its door is the kit's own first page: the cascade's order comes with kit.css.
      const styles = [...css].filter((each) => !each.endsWith('layers.css') && each !== file && !doors.text(file).includes(each.split('/').at(-1))); styles.forEach((each) => needs.add(each)); by.forEach((all, each) => { if (each !== file) { if (!type && all.some((one) => !one.startsWith('type '))) needs.add(each); else asks(each, all.map((one) => one.replace(/^type /, '').split(' as ')[0])) } })
      return front + gap + [...whole, ...[...by].filter(([each]) => each !== file).map(([each, all]) => `${verb}${type ?? ''} { ${all.join(', ')} } from ${quote}${near(file, each)}${quote}`), ...(verb === 'import' && !type ? styles.map((each) => `import ${quote}${near(file, each)}${quote}`) : [])].join('; ') + '\n'.repeat(all.split('\n').length - 1 - (front + gap).split('\n').length + 1)
    })
    .replace(REST, (all, front, gap, verb, type, what, quote, spec) => { const to = doors.where(spec, file); if (!to) { pack(spec, type); return all } if (type) asks(to, ['*']); else needs.add(to); return spec.startsWith('.') ? all : `${front}${gap}${verb}${type ?? ''} ${what} from ${quote}${near(file, to)}${quote}` })
    .replace(PLAIN, (all, front, gap, quote, spec) => { const to = doors.where(spec, file); if (!to) { pack(spec); return all } if (to.endsWith('layers.css')) return front + gap; needs.add(to); return spec.startsWith('.') ? all : `${front}${gap}import ${quote}${near(file, to)}${quote}` })
  for (const [, , spec, name] of source.matchAll(LATE)) { const to = doors.where(spec, file); if (!to) pack(spec, name); else if (name) asks(to, [name]); else needs.add(to) }
  for (const [, , spec] of source.matchAll(BESIDE)) if (existsSync(resolve(dirname(file), spec))) needs.add(resolve(dirname(file), spec))
  return { body, needs, npm, types }
}

/** Every file these need: { files: Map(path in the kit -> text, or null for a picture), npm: [names] }. */
export function gather(starts, doors = { KIT, at, UI, BOS, text, where, origin, isDoor }) {
  const files = new Map(), npm = new Set(), todo = [...starts]
  while (todo.length) { const file = todo.shift(), key = relative(doors.KIT, file).split(sep).join('/'); if (files.has(key)) continue; const one = opened(file, doors); files.set(key, one.body); one.npm.forEach((name) => npm.add(name)); todo.push(...one.needs, ...one.types.keys()) }
  return { files, npm: [...npm].filter((name) => !['react', 'react-dom'].includes(name)).sort() }
}

const bank = (kitRoot = KIT) => json(existsSync(join(kitRoot, 'bos/docs/bank.json')) ? join(kitRoot, 'bos/docs/bank.json') : at('bos/docs/bank.json'))
/** The kit, where this app has it already: its folder of blocks, or the package. */
function has(app, manifest) {
  const all = { ...manifest.dependencies, ...manifest.devDependencies }
  if (all[BOS.name]) return true
  return ['blocks', 'src/blocks', 'packages/siso-blocks'].some((one) => existsSync(join(app, one, 'bos/src/index.ts')) && !existsSync(join(app, one, 'taken.json')))
}
const LICENCES = [[/^\/\/ uihub: arc:/m, 'arc', 'LICENCE-arc-ui.txt'], [/Evil Charts/, 'evilcharts', 'LICENCE-evil-charts.txt'], [/Trophy UI/, 'trophy-ui', 'LICENCE-trophy-ui.txt']]
function licence(folder, kitRoot = KIT) { const from = join(kitRoot, `shelf/vendor/${folder}/licences`); return existsSync(from) ? readdirSync(from).map((name) => readFileSync(join(from, name), 'utf8')).join('\n\n') : '' }

const STYLE_FILES = ['ui/css/layers.css', 'ui/tokens/default.css', 'ui/css/bridge.css', 'ui/css/theme.css', 'ui/css/material.css', 'ui/css/shadcn-variants.css', 'bos/src/frame/looks.css', 'bos/src/frame/token-bridge.css']
const doorOfWith = (doors, part) => doors.at(/from '([^']+)'/.exec(part.import)[1] === doors.UI.name ? 'ui/src/index.ts' : join('bos', doors.BOS.exports[`.${/from '([^']+)'/.exec(part.import)[1].slice(doors.BOS.name.length)}`] ?? 'src/index.ts'))
const standingWith = (doors, part) => part.name.split(', ').map((name) => ({ as: name, ...(doors.origin(doorOfWith(doors, part), name) ?? { file: doors.at(part.at), name, css: [] }) }))
const KIT_CSS_WITH = (doors) => `/* origin: siso build. The colours, letters and classes of what was taken from the Agency OS. */\n${doors.text(doors.at('bos/kit.css')).split('\n').filter((line) => /^@import/.test(line) && !/sources\.css|fonts\.css/.test(line)).map((line) => line.replace('"../ui/', '"./ui/').replace('"./src/', '"./bos/src/')).join('\n')}\n@source "./bos";\n@source "./ui";\n@layer base { :root { font-family: var(--sys-font-body); } :where([data-slot]) { border-color: var(--sys-line); } }\n`

export const readPartsLock = (folder) => {
  const file = join(folder, PARTS_LOCK)
  return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null
}
export const writePartsLock = (folder, lock) => {
  mkdirSync(folder, { recursive: true })
  writeFileSync(join(folder, PARTS_LOCK), `${JSON.stringify(lock, null, 2)}\n`)
}

/** Build the files map for one part id against `kitRoot`: Map(relPath -> { bytes: Buffer, from: string | null }). */
function buildPart(id, { kitRoot = KIT, commit = '', plain = false, ownColours = false } = {}) {
  const doors = kitRoot === KIT ? { KIT, at, UI, BOS, text, where, origin, isDoor } : doorsAt(kitRoot)
  const all = bank(kitRoot), part = all.parts.find((one) => one.id === id), page = all.pages.find((one) => one.id === id)
  const set = id === 'icon-set' && { id, name: '', at: 'bos/src/icons/index.ts' }
  const icons = !set && (id === 'marks-svg' ? [id, 'marks'] : /^(icon|mark)-(.+)$/.exec(id) ?? /^(icons|marks)(?:-(.+))?$/.exec(id))
  if (!part && icons) {
    const out = new Map()
    for (const [name, body] of Object.entries(svgs([icons[1], icons[2]].filter(Boolean).join('/')))) out.set(name, { bytes: Buffer.from(body), from: null })
    return { kind: 'icons', icons, out, all }
  }
  if (!part && !page && !set) throw new Error(`the Agency OS has no part called ${id}`)
  if (page) {
    const got = rulesOf(page.rules.map(doors.at)); if (!got.own.length) throw new Error(`the page ${page.name} has no rules apart from its screens; start from the whole OS: siso uihub os new <folder>`)
    const out = new Map()
    for (const [name, body] of got.files) out.set(name, { bytes: body === null ? readFileSync(doors.at(name)) : Buffer.from(body), from: null })
    return { kind: 'page', page, got, out, all }
  }
  const mark = plain ? '' : `// uihub: siso:bos-${id}${commit && ` @${commit}`}\n`
  const names = set ? [] : part.name.split(', '), start = doors.at((part ?? set).at), hits = set ? [] : standingWith(doors, part)
  const css = new Set(hits.flatMap((one) => one.css).filter((one) => !one.endsWith('layers.css')))
  const { files, npm } = gather([...new Set([...hits.map((one) => one.file), ...css, ...(set ? [start] : [])])], doors)
  const door = set ? `${mark}export * from './bos/src/icons/index.ts'\n` : `${mark}${[...css].map((one) => `import './${relative(doors.KIT, one)}'\n`).join('')}${[...Map.groupBy(hits, (one) => one.file)].map(([file, own]) => `export { ${own.map((one) => (one.name === one.as ? one.name : `${one.name} as ${one.as}`)).join(', ')} } from './${relative(doors.KIT, file)}'\n`).join('')}`
  const styled = !set && !ownColours
  const raw = new Map()
  for (const [name, body] of files) raw.set(name, { body, from: name })
  if (styled) { for (const one of STYLE_FILES) raw.set(one, { body: readFileSync(doors.at(one), 'utf8'), from: one }); raw.set('kit.css', { body: KIT_CSS_WITH(doors), from: null }) }
  const written = [...raw.values()].map((one) => one.body).filter(Boolean).join('\n')
  for (const [asks, from, name] of LICENCES) if (asks.test(written) && licence(from, doors.KIT)) raw.set(name, { body: licence(from, doors.KIT), from: null })
  raw.set(`${id}.ts`, { body: door, from: null })
  const out = new Map(), named = []
  for (const [name, { body, from }] of raw) {
    let textOrBuf = body === null ? readFileSync(doors.at(name)) : body
    if (plain && /\.(?:[mc]?[jt]sx?|css)$/.test(name)) textOrBuf = unmarked(String(textOrBuf))
    if (plain && !/^LICEN/i.test(name) && typeof textOrBuf === 'string' && /siso/i.test(textOrBuf)) named.push(name)
    out.set(name, { bytes: Buffer.isBuffer(textOrBuf) ? textOrBuf : Buffer.from(textOrBuf), from })
  }
  return { kind: 'part', part, set, names, npm, styled, named, out, all }
}

/** Combined files map for a list of parts taken into one folder. */
export function renderParts(parts, opts = {}) {
  const combined = new Map()
  for (const id of parts) {
    const built = buildPart(id, opts)
    for (const [name, entry] of built.out) combined.set(name, entry)
  }
  return combined
}

export function take(id, folder, commit = '', { plain = false, ownColours = false } = {}) {
  const into = resolve(folder)
  let app = into; while (!existsSync(join(app, 'package.json')) && dirname(app) !== app) app = dirname(app)
  const manifest = existsSync(join(app, 'package.json')) ? json(join(app, 'package.json')) : {}, own = { ...manifest.dependencies, ...manifest.devDependencies }
  const built = buildPart(id, { kitRoot: KIT, commit, plain, ownColours })
  if (built.kind === 'icons') {
    const res = layAndLock(into, id, built.out, commit || versionOf(KIT), { plain, ownColours })
    const icons = built.icons
    return { ...res, steps: [icons[1].startsWith('icon') ? `they take the colour of the text round them when the SVG stands in the page. In React, with the kit: ${icons[1] === 'icon' ? `import { … } from '${BOS.name}/icons'` : `siso uihub take siso:bos-icon-set <folder>`}` : `each is one colour, #2a5fd0, on a light ground: change it in the file for yours. In React, moving, in the look's own colour: siso uihub take siso:bos-marks <folder>`] }
  }
  if (built.kind === 'part' && has(app, manifest)) return { files: [], kept: [], steps: [`this app already has the kit: ${built.set ? `import { … } from '${BOS.name}/icons'` : built.part.import}`] }
  if (built.kind === 'page') {
    const res = layAndLock(join(into, id), id, built.out, commit || versionOf(KIT), { plain, ownColours })
    return { ...res, steps: [install(built.got.npm, own, false), `the rules of "${built.page.name}", without React: ${built.got.names} functions and lists in ${built.got.own.join(', ')}`, `the page itself comes with the whole OS: siso uihub os new <folder>`].filter(Boolean) }
  }
  const { set, part, names, npm, styled, named, out, all } = built
  const src = existsSync(join(app, 'src')) ? join(app, 'src') : app, asked = near(join(src, 'x'), join(into, `${id}.ts`))
  const res = layAndLock(into, id, out, commit || versionOf(KIT), { plain, ownColours })
  return { ...res, steps: [install(npm, own, styled), named.length && `our name still stands in: ${named.join(', ')}`, styled && !own['@tailwindcss/vite'] && !own['@tailwindcss/postcss'] && `vite.config: import tailwindcss from '@tailwindcss/vite', and plugins: [react(), tailwindcss()]`,
    styled && `once, before your own styles: import '${near(join(src, 'x'), join(into, 'kit.css'))}'. Its colours: <html data-look="harbour">; data-mode="dark" or "light" holds one`,
    ownColours && !set && `its colours are the ones your app names --sys-action, --sys-surface, --sys-ink and so on; the classes come with the import`,
    `use it: import { ${set ? 'Truck' : names[0]} } from '${asked}'`, `the look, and the whole of it live: ${set ? `${all.shown}/#/icons` : part.page ?? all.shown}`].filter(Boolean) }
}

/** Every file a part is drawn from, as paths in the kit. */
export const filesOf = (id) => [...gather([...new Set(standingWith({ KIT, at, UI, BOS, text, where, origin, isDoor }, bank().parts.find((one) => one.id === id)).map((one) => one.file))]).files.keys()]
function install(npm, own, styled) {
  const wants = { ...UI.dependencies, ...BOS.dependencies, tailwindcss: OWN.tailwindcss, '@tailwindcss/vite': OWN['@tailwindcss/vite'] }, all = [...npm, ...(styled ? ['tailwindcss', ...(own['@tailwindcss/postcss'] ? [] : ['@tailwindcss/vite'])] : [])].filter((name) => !own[name])
  return all.length ? `npm install ${all.map((name) => (wants[name] ? `${name}@${wants[name]}` : name)).join(' ')}` : ''
}
function put(into, files) { for (const [name, bytes] of files) { mkdirSync(dirname(join(into, name)), { recursive: true }); writeFileSync(join(into, name), bytes) } return [...files.keys()].map((name) => join(into, name)) }
const OURS = /(?:origin|uihub): (?:siso build|kit build|another SISO product|siso:[\w-]+)(?: @\w+)?(?: \([^)\n]*\))?[.,;]?[ \t]*/gi
/** The same file without the words that say it was ours. A remark keeps what it goes on to explain; one that said nothing else goes. */
export const unmarked = (body) => body.replace(new RegExp(`^[ \\t]*//[ \\t]*(?:${OURS.source})+$\\n`, 'gim'), '').replace(OURS, '').replace(/,? (?:from|via) siso-ui-hub[^,*\n]*(?:, ported [\d-]+ by [\w/.-]*\w)?/g, '').replace(/(['`]?)@siso-blocks\/(?:ui|bos)(?:\/[\w-]+)?\1/g, 'the kit').replace(/a siso build/g, 'built here').replace(/`siso:[\w<>-]+`/g, 'the same').replace(/^[ \t]*\/\*\s*\*\/[ \t]*\n?/, '')

/** What is there already and says something else stays as the app made it, and is named; writes .siso-parts.json beside it. */
function layAndLock(into, id, entries, kitVersion, options) {
  const kept = [], fresh = new Map()
  for (const [name, { bytes }] of entries) {
    const to = join(into, name)
    if (!existsSync(to)) fresh.set(name, bytes)
    else if (!readFileSync(to).equals(bytes)) kept.push(name)
  }
  const written = put(into, fresh)
  const prev = readPartsLock(into)
  const files = { ...(prev?.files ?? {}) }
  const keptSet = new Set(kept)
  for (const [name, { bytes, from }] of entries) {
    if (keptSet.has(name) && files[name]) continue
    files[name] = { from, sha256: sha256(bytes) }
  }
  // What was taken from an earlier kit keeps that kit's name, or its old version could not be found again at the next update.
  if (prev && prev.kit !== kitVersion) for (const [name, one] of Object.entries(files)) if (prev.files[name] === one && !one.kit) files[name] = { ...one, kit: prev.kit }
  const sorted = Object.fromEntries(Object.entries(files).sort(([a], [b]) => (a < b ? -1 : 1)))
  writePartsLock(into, {
    kit: kitVersion,
    parts: [...new Set([...(prev?.parts ?? []), id])].sort(),
    // One way of taking for the whole folder: a mark left out stays out, and the colours stay as long as one part needs them.
    options: { plain: Boolean(options.plain || prev?.options?.plain), ownColours: Boolean(options.ownColours && (prev?.options?.ownColours ?? true)) },
    files: sorted,
    ...(prev?.open ? { open: prev.open } : {}),
  })
  return { files: written, kept }
}

/** A clash file stays open until settled (moved over the original or deleted). */
export const isPartOpen = (folder, lock, path) => Boolean(lock?.open?.[path]) && existsSync(join(folder, `${path}${CLASH_SUFFIX}`))
/** The kit a taken file came from. */
const kitOf = (folder, lock, path) => (isPartOpen(folder, lock, path) ? lock.open[path].kit : lock.files?.[path]?.kit ?? lock.kit)
export const partStartOf = (folder, lock, path) => (isPartOpen(folder, lock, path) ? lock.open[path].sha256 : lock?.files?.[path]?.sha256)

/** Extract an archived kit tree from git history, supporting both a kit tree hash and a monorepo commit hash. */
function extractKitFromGit(repo, version, into) {
  const has = (spec) => spawnSync('git', ['-C', repo, 'cat-file', '-e', spec], { stdio: 'ignore' }).status === 0
  let spec = null
  if (has(`${version}:ui/package.json`)) spec = version
  else {
    const prefix = spawnSync('git', ['-C', repo, 'rev-parse', '--show-prefix'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
    const p = prefix.status === 0 ? prefix.stdout.trim().replace(/\/$/, '') : ''
    if (p && has(`${version}:${p}/ui/package.json`)) spec = `${version}:${p}`
  }
  if (!spec) return null
  mkdirSync(into, { recursive: true })
  const tar = `${into}.tar`
  const top = execFileSync('git', ['-C', repo, 'rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim()
  execFileSync('git', ['-C', top, 'archive', '-o', tar, spec])
  execFileSync('tar', ['-xf', tar, '-C', into])
  rmSync(tar, { force: true })
  return into
}

/** Render a single file (or the full part set) from an unpacked older kit directory and check its sha256. */
function bytesFromKitDir(dir, cache, { parts, options, path, from, wanted, version }) {
  if (!cache.rendered) {
    try { cache.rendered = renderParts(parts, { kitRoot: dir, plain: Boolean(options?.plain), ownColours: Boolean(options?.ownColours) }) } catch { cache.rendered = new Map() }
  }
  const direct = cache.rendered.get(path)?.bytes
  if (direct && sha256(direct) === wanted) return direct
  if (version && !options?.plain && path.endsWith('.ts') && !path.includes('/')) {
    try {
      const withAt = renderParts(parts, { kitRoot: dir, commit: version, plain: false, ownColours: Boolean(options?.ownColours) }).get(path)?.bytes
      if (withAt && sha256(withAt) === wanted) return withAt
    } catch { /* fall through */ }
  }
  if (from && existsSync(join(dir, from))) {
    const raw = readFileSync(join(dir, from))
    if (sha256(raw) === wanted) return raw
    try {
      cache.doors ??= doorsAt(dir)
      const one = opened(join(dir, from), cache.doors)
      let body = one.body === null ? raw : one.body
      if (options?.plain && /\.(?:[mc]?[jt]sx?|css)$/.test(from)) body = unmarked(String(body))
      const buf = Buffer.isBuffer(body) ? body : Buffer.from(body)
      if (sha256(buf) === wanted) return buf
    } catch { /* fall through */ }
  }
  return null
}

/** Find the base bytes of a taken part file: kit git history first, then the client's git history, then the published release named in the lock. */
export function olderPart({ folder, lock, beside, kit = KIT }) {
  const repos = [kit, process.env.KIT_REPO].filter(Boolean)
  const extracted = new Map(), released = new Map()
  const fromKitGit = (path, wanted, from, version) => {
    if (!/^(?:[0-9a-f]{7,40}|v\d+\.\d+\.\d+)$/.test(version ?? '')) return null
    if (!extracted.has(version)) {
      let dir = null
      for (const repo of repos) {
        dir = extractKitFromGit(repo, version, join(beside, `part-kit-${version}`))
        if (dir) break
      }
      extracted.set(version, dir ? { dir, cache: {} } : null)
    }
    const entry = extracted.get(version)
    if (!entry) return null
    return bytesFromKitDir(entry.dir, entry.cache, { parts: lock.parts, options: lock.options, path, from, wanted, version })
  }
  const fromRelease = (path, wanted, from, version) => {
    if (!TAG_RE.test(version ?? '')) return null
    if (!released.has(version)) {
      const dir = fetchRelease(version)
      released.set(version, dir ? { dir, cache: {} } : null)
    }
    const entry = released.get(version)
    if (!entry) return null
    return bytesFromKitDir(entry.dir, entry.cache, { parts: lock.parts, options: lock.options, path, from, wanted, version })
  }
  return (path, wanted, from) => {
    const version = kitOf(folder, lock, path)
    return fromKitGit(path, wanted, from, version) ?? onceHeld(folder, path, wanted) ?? fromRelease(path, wanted, from, version)
  }
}

/** Update every part tracked by `.siso-parts.json` in `folder`. */
export function updateParts(folder, { look = false, kitRoot = KIT, metaDir = kitRoot, older } = {}) {
  const dir = resolve(folder), lock = readPartsLock(dir)
  if (!lock) throw new Error(`${dir} has no ${PARTS_LOCK}: take a part into it first`)
  const to = versionOf(kitRoot), home = homeSumsOf(metaDir), moved = movedSince(metaDir, lock.kit, { to })
  const options = { plain: Boolean(lock.options?.plain), ownColours: Boolean(lock.options?.ownColours) }
  const nextFiles = renderParts(lock.parts, { kitRoot, ...options })
  const beside = mkdtempSync(join(tmpdir(), 'take-part-update-'))
  try {
    const findBase = older ?? olderPart({ folder: dir, lock, beside, kit: kitRoot })
    const plan = { add: [], take: [], drop: [], keep: [], merged: [], both: [], blind: [], left: [], homed: [], same: 0 }
    const laying = new Map(), open = {}, nextLockFiles = {}
    for (const [path, { bytes: nextBytes, from }] of nextFiles) {
      const nextSha = sha256(nextBytes)
      nextLockFiles[path] = { from, sha256: nextSha }
      const mine = bytesAt(dir, path), atSha = mine && sha256(mine), start = partStartOf(dir, lock, path)
      if (atSha === nextSha) plan.same += 1
      else if (atSha === null) (start ? plan.keep : plan.add).push(path)
      else if (atSha === start) plan.take.push(path)
      else if (Object.hasOwn(home, atSha)) { plan.take.push(path); plan.homed.push(path) }
      else if (start === nextSha) plan.keep.push(path)
      else {
        const was = findBase(path, start, from)
        const { bytes, clash } = was ? layTogether({ mine, was, next: nextBytes, names: ['your copy', 'when it was taken', 'the kit today'] }, beside) : { bytes: nextBytes, clash: 1 }
        laying.set(path, bytes)
        if (clash) {
          (was ? plan.both : plan.blind).push(path)
          open[path] = isPartOpen(dir, lock, path) ? lock.open[path] : { kit: kitOf(dir, lock, path), sha256: start }
        } else {
          (bytes.equals(mine) ? plan.keep : plan.merged).push(path)
        }
      }
    }
    for (const [path, info] of Object.entries(lock.files ?? {})) {
      if (nextFiles.has(path)) continue
      const mine = bytesAt(dir, path)
      if (!mine) continue
      const mineSha = sha256(mine)
      if (mineSha === info.sha256) plan.drop.push(path)
      else if (Object.hasOwn(home, mineSha)) { plan.drop.push(path); plan.homed.push(path) }
      else plan.left.push(path)
    }
    const clashes = [...plan.both, ...plan.blind].map((path) => `${path}${CLASH_SUFFIX}`)
    if (look) return { plan, from: lock.kit, to, clashes, moved }
    const changed = plan.add.length + plan.take.length + plan.drop.length + plan.merged.length + plan.both.length + plan.blind.length
    // Remove clash side-files that were settled or replaced.
    for (const path of Object.keys(lock.open ?? {})) {
      if (!(path in open)) rmSync(join(dir, `${path}${CLASH_SUFFIX}`), { force: true })
    }
    for (const path of [...plan.add, ...plan.take]) {
      mkdirSync(dirname(join(dir, path)), { recursive: true })
      writeFileSync(join(dir, path), nextFiles.get(path).bytes)
    }
    for (const path of plan.merged) writeFileSync(join(dir, path), laying.get(path))
    for (const path of [...plan.both, ...plan.blind]) {
      const side = join(dir, `${path}${CLASH_SUFFIX}`)
      mkdirSync(dirname(side), { recursive: true })
      writeFileSync(side, laying.get(path))
    }
    for (const path of plan.drop) {
      rmSync(join(dir, path))
      for (let cur = dirname(join(dir, path)); cur.startsWith(dir) && cur !== dir && !readdirSync(cur).length; cur = dirname(cur)) rmdirSync(cur)
    }
    const sorted = Object.fromEntries(Object.entries(nextLockFiles).sort(([a], [b]) => (a < b ? -1 : 1)))
    const openKeys = Object.keys(open)
    if (changed > 0 || lock.kit !== to || JSON.stringify(lock.open ?? {}) !== JSON.stringify(open) || JSON.stringify(lock.files) !== JSON.stringify(sorted)) {
      writePartsLock(dir, { kit: to, parts: lock.parts, options, files: sorted, ...(openKeys.length ? { open } : {}) })
    }
    return { plan, from: lock.kit, to, clashes, moved }
  } finally {
    rmSync(beside, { recursive: true, force: true })
  }
}

function formatUpdate(folder, { plan, from, to, clashes, moved = [] }, look) {
  const many = plan.add.length + plan.take.length + plan.drop.length + plan.merged.length
  const list = (paths) => paths.slice(0, 12).map((one) => `\n    ${one}`).join('') + (paths.length > 12 ? `\n    and ${paths.length - 12} more` : '')
  if (!many && !plan.both.length && !plan.blind.length && !moved.length) return `${basename(folder)} is on the newest parts already.`
  return [
    `${basename(folder)}: ${look ? 'an update would bring' : 'brought'} ${plan.take.length + plan.merged.length} newer files, ${plan.add.length} new ones, and take ${plan.drop.length} away (${from} to ${to}).`,
    plan.homed.length ? `  changes already in this kit, so its version is used: ${plan.homed.length}${list(plan.homed)}` : '',
    plan.keep.length ? `  changed here, and kept: ${plan.keep.length}${list(plan.keep)}` : '',
    plan.merged.length ? `  changed here and in the kit, both changes ${look ? 'would be' : 'are'} in: ${plan.merged.length}${list(plan.merged)}` : '',
    plan.both.length ? `  the same lines changed here and in the kit: ${plan.both.length}. ${look ? 'They would stay as they are here, with marked copies beside them' : 'Kept as they are here; settle each marked copy beside it and move it over yours, or delete it to keep yours'}${list(plan.both.map((p) => `${p} -> ${p}${CLASH_SUFFIX}`))}` : '',
    plan.blind.length ? `  changed here and in the kit, and the old version (${from}) was not found, so nothing was guessed: ${plan.blind.length}. ${look ? 'The newer copies would be written beside yours' : 'Kept as they are here; the newer copies lie beside them'}${list(plan.blind.map((p) => `${p} -> ${p}${CLASH_SUFFIX}`))}` : '',
    plan.left.length ? `  changed here, and the kit no longer has it (kept as yours): ${plan.left.length}${list(plan.left)}` : '',
    moved.length ? `  for your own code to answer: ${moved.length}${list(moved)}` : '',
    !look && clashes.length ? `Settle the clashes (${clashes.join(', ')}), then run your build.` : '',
  ].filter(Boolean).join('\n')
}

const APP_ALIAS = /(?:\bfrom\s*|\bimport\s*\(?\s*|@import\s+)["']((?:@\/|~\/)[^"'?]+)/g
function resolveTakenImport(folder, target) {
  if (target.startsWith('..')) return null
  for (const cand of [target, `${target}.ts`, `${target}.tsx`, `${target}/index.ts`, `${target}/index.tsx`]) {
    if (existsSync(join(folder, cand))) return cand
  }
  return null
}

/** What a folder of taken parts changed: what can go back to the kit, and what stays with the reason. */
export function partChangesIn(folder, { only = [], beside, kitRoot = KIT } = {}) {
  const dir = resolve(folder), lock = readPartsLock(dir)
  if (!lock) throw new Error(`${dir} has no ${PARTS_LOCK}: take a part into it first`)
  let appDir = dir
  while (!existsSync(join(appDir, 'package.json')) && dirname(appDir) !== appDir) appDir = dirname(appDir)
  const appPkg = existsSync(join(appDir, 'package.json')) ? json(join(appDir, 'package.json')) : {}
  const words = loadDictionary(process.env.TENANT_GUARD_REGISTRY, { words: namesOf(appPkg.name) })
  const findBase = olderPart({ folder: dir, lock, beside, kit: kitRoot })
  const wanted = (path) => !only.length || only.some((one) => path === one || path.startsWith(`${one.replace(/\/$/, '')}/`))
  const give = new Map(), stays = [], gone = [], taken = new Set()

  for (const [path, info] of Object.entries(lock.files ?? {})) {
    if (!wanted(path)) continue
    const mine = bytesAt(dir, path)
    if (!mine) { gone.push(path); continue }
    const start = partStartOf(dir, lock, path)
    if (sha256(mine) === start) continue
    const home = info.from
    const was = home ? findBase(path, start, home) : null
    const alias = [...mine.toString().matchAll(APP_ALIAS)].map((m) => m[1]).find((spec) => !was?.toString().includes(spec))
    const why = !home
      ? 'it is written new for each folder'
      : !was
        ? `the version it was taken from (${lock.kit}) was not found, so nobody can tell your lines from ours`
        : alias
          ? `it asks for ${alias}, which stays here`
          : staysFor(path, mine, was, words)
    if (why) stays.push([path, why])
    else give.set(path, { home, mine, was })
  }

  // Follow added files inside the taken folder when a given file asks for them.
  for (const todo = [...give.keys()]; todo.length;) {
    const cur = todo.shift()
    for (const rawTarget of asksFor(cur, give.get(cur).mine)) {
      if (rawTarget.startsWith('..') || rawTarget.startsWith('own/')) continue
      const target = resolveTakenImport(dir, rawTarget) ?? rawTarget
      if (target in lock.files || give.has(target) || taken.has(target)) continue
      if (!existsSync(join(dir, target))) continue
      const isKitPath = /^(?:ui|bos|shelf)\//.test(target)
      const mine = bytesAt(dir, target)
      const why = isKitPath ? staysFor(target, mine, null, words) : 'it is no file of the kit'
      taken.add(target)
      if (why) stays.push([target, why])
      else { give.set(target, { home: target, mine, was: null }); todo.push(target) }
    }
  }

  // Anything that leans on client code or on a file that stays, stays with it.
  for (let more = true; more;) {
    more = false
    for (const [path, { mine }] of give) {
      const leans = asksFor(path, mine).find((rawTarget) => {
        if (rawTarget.startsWith('..') || rawTarget.startsWith('own/')) return true
        const target = resolveTakenImport(dir, rawTarget) ?? rawTarget
        return !(target in lock.files) && (stays.some(([left]) => left === target) || !give.has(target))
      })
      if (leans) {
        give.delete(path)
        stays.push([path, `it asks for ${leans}, which stays here`])
        more = true
      }
    }
  }

  const unsettled = Object.keys(lock.open ?? {}).filter((path) => isPartOpen(dir, lock, path))
  return { give, stays, gone, unsettled }
}

/** Merge clean client improvements from a taken-parts folder back into a kit checkout. */
export function giveParts(folder, { into, look = false, only = [], kitRoot = KIT } = {}) {
  if (!look && !into) throw new Error('pass --into <kit checkout> or --look')
  const beside = mkdtempSync(join(tmpdir(), 'take-part-give-'))
  try {
    const dir = resolve(folder)
    const { give, stays, gone, unsettled } = partChangesIn(dir, { only, beside, kitRoot })
    const res = look
      ? { laid: [...give].map(([, { home }]) => home), clash: [], had: [], refused: [] }
      : layOver(give, resolve(into), beside)
    return { ...res, stays, gone, unsettled }
  } finally {
    rmSync(beside, { recursive: true, force: true })
  }
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const args = process.argv.slice(2), flag = (name) => args.includes(name) && Boolean(args.splice(args.indexOf(name), 1))
  const valueOf = (name) => { const idx = args.indexOf(name); return idx < 0 ? '' : args.splice(idx, 2)[1] ?? '' }
  const commit = valueOf('--at'), into = valueOf('--into')
  const asJson = flag('--json'), look = flag('--look'), how = { plain: flag('--plain'), ownColours: flag('--own-colours') }
  try {
    if (args[0] === 'update') {
      const target = args[1]
      if (!target) throw new Error('usage: node bos/bin/take-part.mjs update <dir> [--look]')
      const res = updateParts(target, { look })
      if (asJson) console.log(JSON.stringify(res))
      else console.log(formatUpdate(resolve(target), res, look))
    } else if (args[0] === 'give') {
      const [, target, ...only] = args
      if (!target || (!look && !into)) {
        console.log('usage: node bos/bin/take-part.mjs give <dir> [files...] --into <kit checkout> [--look]')
        process.exitCode = 2
      } else {
        const res = giveParts(target, { into, look, only })
        if (asJson) console.log(JSON.stringify(res))
        else {
          const list = (paths) => paths.map((one) => `\n    ${one}`).join('')
          const left = [...res.stays, ...res.refused]
          console.log([
            res.laid.length ? `${look ? 'Would go back' : `Laid over the kit in ${resolve(into)}`}: ${res.laid.length}${list(res.laid)}` : 'Nothing here goes back: no taken file was changed in a way every business could have.',
            res.had.length ? `  in the kit already: ${res.had.length}${list(res.had)}` : '',
            left.length ? `  stays here: ${left.length}${list(left.map(([path, why]) => `${path}: ${why}`))}` : '',
            res.gone.length ? `  taken out here; the kit keeps them: ${res.gone.length}` : '',
            res.unsettled.length ? `  still open from the last update, so its newer lines may be missing: ${res.unsettled.length}${list(res.unsettled)}` : '',
            res.clash.length ? `The kit changed the same lines since. Settle the marked places in:${list(res.clash)}` : '',
            res.laid.length && !look ? `Read it, then:\n  cd ${resolve(into)} && git diff` : '',
          ].filter(Boolean).join('\n'))
        }
        process.exitCode = res.laid.length ? (res.clash.length ? 3 : 0) : 4
      }
    } else {
      const got = take(args[0], args[1] ?? 'src/taken', commit, how)
      if (asJson) console.log(JSON.stringify(got))
      else console.log([...got.files, ...(got.kept.length ? [`kept as you have them: ${got.kept.join(', ')}`] : []), ...got.steps].join('\n'))
    }
  } catch (wrong) { console.error(wrong.message); process.exitCode = 1 }
}
