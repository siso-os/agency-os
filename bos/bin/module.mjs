#!/usr/bin/env node
// The units this kit is made of, each with a front page, a door and versions. A unit is a folder: a module of the workspace (`wins`), a
// family of parts (`parts/charts`) or a control (`ui/button`). What is known of one stands in its `unit.json`: what it is, its door (the
// only files others may import), what it needs, and the original versions. Each later change adds one sealed file in unit-notes/.
//   list [words]                          every unit: version, files, size, how many it needs, how many need it
//   shared --since YYYY-MM-DD              files changed on multiple branches or by multiple authors since midnight UTC
//   show <id>                             read this before you change one
//   new <id> [--name "X"] [--vi "Y"]      makes a working empty module (kinds, said, page, server, walk, test, both languages)
//                                         and plugs it into the gathering files. --group <group> --kind <kind> --few
//   remove <id>                           takes away a module made with `new` and its lines in the gathering files
//   note <id> "<what changed>"            after a change: the next version. --why "<reason>"; --small adds the words to the newest version
//                                         instead. Several ids with commas. --from <file.tsv> applies a table (id, what, why, small, name).
//                                         With no id: every unit that changed and has no line for it yet
//   door <id> +file.ts -file.ts           a new way in, or one taken away, on purpose. `door --today` makes today's imports the doors of all
//   get <id> <n> <folder>                 the files of that version, whole
//   diff <id> <n> [<m>]                   what changed between two versions, or between one and now
//   back <id> <n>                         puts that version back in place, as a change to look at
//   check                                 fails when a unit has no page, changed without a line, or is opened past its door
// Plain Node and git. In an app made from this kit it is `node blocks/bos/bin/module.mjs`, and the modules are the folders of its `src`.
import { execFileSync, spawnSync } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { NOTES, isNote, notesIn, versionsOf } from './unit-notes.mjs'
import { checkModular } from './modular.mjs'
import { PACKAGES, handsOut } from '../vite.mjs'

const SELF = fileURLToPath(import.meta.url), KIT = resolve(dirname(SELF), '../..'), PAGE = 'unit.json', CODE = /\.(tsx?|mjs|css)$/
const COMMAND = `node ${relative(process.cwd(), SELF) || SELF}`
/** Where units lie, and what stands before their name. The workspace is in the kit itself, or it is the `src` of an app made from it. */
export const rootsOf = (kit = KIT) => [['', existsSync(join(kit, 'bos/workspace/src')) ? join(kit, 'bos/workspace/src') : resolve(kit, '../src')], ['parts/', join(kit, 'bos/src')], ['ui/', join(kit, 'ui/src')]].filter(([before, at]) => existsSync(before ? at : join(at, 'os.tsx')))

const slashed = (path) => path.split(sep).join('/')
const filesIn = (folder, from = folder) => readdirSync(from, { withFileTypes: true }).filter((one) => !one.name.startsWith('.') && one.name !== 'node_modules').flatMap((one) => (one.isDirectory() ? filesIn(folder, join(from, one.name)) : [slashed(relative(folder, join(from, one.name)))]))
/** Keep the original byte-for-byte seal. Neither kind of version metadata is part of the code. */
const hashes = (files) => new Map([...files].filter(([path]) => path !== PAGE && !isNote(path)).map(([path, bytes]) => [path, createHash('sha256').update(bytes).digest('hex')]))
function seal(hashes) {
  const all = createHash('sha256')
  for (const path of [...hashes.keys()].sort()) all.update(`${path}\0${hashes.get(path)}\n`)
  return all.digest('hex').slice(0, 16)
}
export const sealOf = (files) => seal(hashes(files))

// Keep just the previous hash of each touched path. After a clean join we can prove each sibling's
// original seal by undoing the others, even on a client without git. Overlapping edits need a new note.
function previous(unit) {
  const before = hashes(filesAt(unit.folder, 'HEAD')), now = hashes(unit.files)
  if (!before.size) return
  const paths = [...new Set([...before.keys(), ...now.keys()])].filter(path => before.get(path) !== now.get(path))
  return { base: seal(before), was: Object.fromEntries(paths.map(path => [path, before.get(path) ?? null])) }
}
function joined(unit) {
  const last = unit.notes?.at(-1)
  if (!last?.base) return false
  const peers = unit.notes.filter(one => one.name.slice(0, 8) === last.name.slice(0, 8))
  if (peers.length < 2 || peers.some(one => one.base !== last.base || !one.was)) return false
  const now = hashes(unit.files), base = new Map(now), seen = new Set()
  for (const one of peers) for (const [path, hash] of Object.entries(one.was)) {
    if (seen.has(path)) return false
    seen.add(path)
    if (hash === null) base.delete(path)
    else base.set(path, hash)
  }
  return seal(base) === last.base && peers.every(one => {
    const own = new Map(base)
    for (const path of Object.keys(one.was)) {
      if (now.has(path)) own.set(path, now.get(path))
      else own.delete(path)
    }
    return seal(own) === one.seal
  })
}

/** A door edit never copies the combined history back onto the page. */
export function write(unit) {
  const { versions: combined, ...head } = unit.page
  const versions = unit.legacy ?? combined
  const list = (value) => (Array.isArray(value) ? `[${value.map((one) => JSON.stringify(one)).join(', ')}]` : JSON.stringify(value))
  writeFileSync(join(unit.folder, PAGE), `{\n${Object.entries(head).map(([key, value]) => `  ${JSON.stringify(key)}: ${list(value)},\n`).join('')}  "versions": [\n${versions.map((one) => `    ${JSON.stringify(one)}`).join(',\n')}\n  ]\n}\n`)
}

/** How a module of the workspace is plugged in: the lists beside the modules take these files from every folder that has them (`base/gather.ts`). That is no way in for others. */
const LISTS = { 'kinds.ts': /^kinds?\.ts$/, 'said-kinds.ts': /^said(-kind)?\.ts$/, 'finds-kinds.tsx': /^find(-kind)?\.tsx$/, 'asks-kinds.ts': /^asks(-kind)?\.ts$/, 'pages.tsx': /^module\.tsx$/, 'server-kinds.ts': /^server(-kind)?\.ts$/ }
const plugged = (from, path, workspace) => !from.unit && workspace && dirname(from.file) === workspace && Boolean(LISTS[basename(from.file)]?.test(path))

/** Every unit as it lies there now: its files, its page, whom it needs, and who opens which of its files. */
export function read(kit = KIT) {
  const units = new Map(), roots = rootsOf(kit), workspace = roots.find(([before]) => !before)?.[1], loose = []
  for (const [before, at] of roots) for (const one of readdirSync(at, { withFileTypes: true })) {
    if (!one.isDirectory()) { if (CODE.test(one.name)) loose.push(join(at, one.name)); continue }
    const folder = join(at, one.name), files = new Map(filesIn(folder).filter(path => !isNote(path)).map((path) => [path, readFileSync(join(folder, path))]))
    if (!files.size) continue
    const unit = { id: before + one.name, folder, files, seal: sealOf(files), needs: new Set(), ways: new Map() }
    if (files.has(PAGE)) try {
      unit.page = JSON.parse(files.get(PAGE))
      unit.legacy = unit.page.versions
      unit.notes = notesIn(folder)
      unit.page.versions = versionsOf(unit.legacy, unit.notes)
    } catch (error) { unit.broken = error.message }
    units.set(unit.id, unit)
  }
  const place = (file) => { for (const [before, at] of roots) if (file.startsWith(at + sep)) { const [name, ...rest] = relative(at, file).split(sep); return rest.length ? { unit: units.get(before + name), path: rest.join('/') } : null } return null }
  // The kit's packages by name: `import { WorkQueue } from '<the kit>'` needs the unit WorkQueue is written in.
  const packages = PACKAGES.filter((part) => existsSync(join(kit, part, 'package.json'))).map((part) => ({ at: join(kit, part), ...JSON.parse(readFileSync(join(kit, part, 'package.json'), 'utf8')) }))
  const opens = (from, file, names) => {
    const to = place(file)
    if (!to?.unit || to.unit === from.unit || !to.unit.files.has(to.path)) return
    from.unit?.needs.add(to.unit.id)
    if (plugged(from, to.path, workspace)) return
    if (!to.unit.ways.has(to.path)) to.unit.ways.set(to.path, [])
    to.unit.ways.get(to.path).push({ by: from.unit?.id, file: from.file, names })
  }
  for (const pack of packages) for (const file of Object.values(pack.exports)) if (!file.includes('*')) opens({ file: join(pack.at, 'package.json') }, resolve(pack.at, file), [])
  const sources = [...[...units.values()].flatMap((unit) => [...unit.files].filter(([path]) => CODE.test(path)).map(([path, bytes]) => ({ unit, file: join(unit.folder, path), text: String(bytes) }))),
    ...[...loose, join(kit, 'bos/kit.css')].filter(existsSync).map((file) => ({ file, text: readFileSync(file, 'utf8') }))]
  for (const from of sources) for (const { to, names } of importsOf(from.text)) {
    const pack = packages.find((one) => to === one.name || to.startsWith(`${one.name}/`))
    if (to.startsWith('.')) opens(from, found(resolve(dirname(from.file), to)), names)
    else if (pack) {
      const file = pack.exports[`.${to.slice(pack.name.length)}`]
      if (!file) continue
      if (to !== pack.name) opens(from, resolve(pack.at, file), names)
      else for (const name of names) { const at = handsOut(resolve(pack.at, file)).get(name), unit = at && place(at.file)?.unit; if (unit && unit !== from.unit) from.unit?.needs.add(unit.id) }
    }
  }
  for (const unit of units.values()) if (unit.notes?.length) unit.page.needs = [...unit.needs].sort()
  return units
}
const found = (path) => ['', '.ts', '.tsx', '/index.ts'].map((end) => path + end).find((one) => CODE.test(one) && existsSync(one)) ?? path
/** What a file imports, and the names it takes. Comments are left out, so an example in one opens nothing. */
export function importsOf(text) {
  const code = text.replace(/^\s*(?:\/\/|\*).*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, (all) => (/^\/\*[^'"`]*\*\/$/.test(all) ? '' : all))
  return [...code.matchAll(/(?:\{([^{}]*)\}\s*from\s*|\bfrom\s*|\bimport\s*\(\s*|\bimport\s+|new URL\(\s*)(['"])([^'"\n]+)\2/g)].map(([, names, , to]) => ({ to: to.replace(/\?.*$/, ''), names: (names ?? '').split(',').map((one) => one.trim().replace(/^type\s+/, '').split(/\s+as\s+/)[0]).filter(Boolean) }))
}

const git = (folder, args, more = {}) => execFileSync('git', ['-C', folder, ...args], { maxBuffer: 1 << 29, stdio: ['pipe', 'pipe', 'ignore'], ...more })
/** Git stores ancestry, not the name of the branch a commit was made on. --source gives each commit one
 *  reaching ref. Keep main's own history on main and count local and remote copies of a branch only once. */
export function shared(kit, since) {
  const date = new Date(`${since}T00:00:00Z`)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(since) || !Number.isFinite(+date) || date.toISOString().slice(0, 10) !== since)
    throw new Error(`Give a date: ${COMMAND} shared --since YYYY-MM-DD`)
  const refs = String(git(kit, ['for-each-ref', '--format=%(refname)', 'refs/heads', 'refs/remotes'])).split('\n').filter(ref => ref && !ref.endsWith('/HEAD'))
  if (!refs.length) return []
  const branch = ref => ref.replace(/^refs\/(heads|remotes\/[^/]+)\//, '')
  const main = refs.filter(ref => branch(ref) === 'main')
  const from = `--since=${date.toISOString()}`
  const trunk = new Set(main.length ? String(git(kit, ['rev-list', '--first-parent', from, ...main])).split('\n') : [])
  // A shallow boundary looks like a commit adding every file in the repository.
  const shallow = resolve(kit, String(git(kit, ['rev-parse', '--git-path', 'shallow'])).trim())
  const boundary = new Set(existsSync(shallow) ? readFileSync(shallow, 'utf8').split('\n') : [])
  const log = git(kit, ['log', '--stdin', from, '--no-merges', '--source', '--format=%x00%H %S %aE', '--name-only', '--no-renames', '--relative', '-z', '--', '.'], { input: refs.join('\n') + '\n' })
  const files = new Map()
  for (const entry of String(log).slice(1).split('\0\0')) {
    if (!entry) continue
    const [header, ...paths] = entry.split('\0'), [commit, ref, author] = header.split(' ')
    if (boundary.has(commit)) continue
    const name = trunk.has(commit) ? 'main' : branch(ref)
    for (const [i, path] of paths.entries()) {
      if (!path) continue
      const file = i === 0 ? path.replace(/^\n/, '') : path
      if (!files.has(file)) files.set(file, { branches: new Set(), people: new Set(), commits: 0 })
      const row = files.get(file)
      row.branches.add(name)
      row.people.add(author.toLowerCase())
      row.commits++
    }
  }
  return [...files].map(([file, row]) => ({ file, branches: row.branches.size, people: row.people.size, commits: row.commits }))
    .filter(row => row.branches > 1 || row.people > 1)
    .sort((a, b) => b.branches - a.branches || b.people - a.people || b.commits - a.commits || a.file.localeCompare(b.file))
}

/** The files of a folder as a commit holds them. */
export function filesAt(folder, commit) {
  const files = new Map()
  try {
    const rows = String(git(folder, ['ls-tree', '-r', '-z', commit, '.'])).split('\0').filter(Boolean).map((row) => /^\d+ (\w+) (\w+)\t([\s\S]+)$/.exec(row)).filter((row) => row[1] === 'blob' && !isNote(row[3]))
    const all = rows.length ? git(folder, ['cat-file', '--batch'], { input: rows.map((row) => row[2]).join('\n') + '\n' }) : Buffer.alloc(0)
    let at = 0
    for (const [, , , path] of rows) { const line = all.indexOf(10, at), size = Number(String(all.subarray(at, line)).split(' ')[2]); files.set(path, all.subarray(line + 1, line + 1 + size)); at = line + size + 2 }
  } catch { /* this repository never held that commit */ }
  return files
}
/** The files of a version: from the commit its line names, else from the commit that wrote its seal. The seal says whether it is the one. */
export function versionFiles(unit, n) {
  const one = unit.page?.versions.find((version) => version.n === Number(n))
  if (!one) throw new Error(`${unit.id} has no version ${n}. It has ${unit.page?.versions.map((version) => version.n).join(', ') || 'none'}.`)
  if (one.seal === unit.seal) return unit.files
  const right = (commit) => { const files = filesAt(unit.folder, commit); return files.size && sealOf(files) === one.seal ? files : null }
  const wrote = (where) => { try { return String(git(unit.folder, ['log', ...where, '--format=%H', `-S${one.seal}`, '--', PAGE, NOTES])).split('\n').filter(Boolean).reverse() } catch { return [] } }
  const files = (one.at && right(one.at)) || wrote(['HEAD']).map(right).find(Boolean) || wrote(['--all']).map(right).find(Boolean)
  if (!files) throw new Error(`Version ${n} of ${unit.id} cannot be had here: no commit or tag of this repository holds it. Either its history is somewhere else (an app made from the kit has only its own), or it landed together with a later version and was never kept by itself.`)
  return files
}
const lay = (files, folder) => { for (const [path, bytes] of files) if (path !== PAGE) { mkdirSync(dirname(join(folder, path)), { recursive: true }); writeFileSync(join(folder, path), bytes) } }

const old = (unit) => unit.page?.versions?.at(-1)?.seal !== unit.seal && !joined(unit)
const hasWord = (text, name) => new RegExp(`\\b${name.replace(/\$/g, '\\$')}\\b`).test(text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, ''))
/** Units that changed since their last line. Their words are for the news of a release, so they are asked for and never fail a check. */
export const unsaid = (units) => [...units.values()].filter((unit) => !unit.broken && unit.page?.versions?.length && old(unit)).map((unit) => unit.id)
/** Everything `check` holds against the units, each with the line that puts it right. */
export function faults(units) {
  const out = []
  for (const unit of units.values()) {
    const where = slashed(relative(process.cwd(), join(unit.folder, PAGE)))
    if (unit.broken) { out.push(`${where} cannot be read: ${unit.broken}`); continue }
    if (!unit.page) { out.push(`${unit.id} has no ${PAGE}. Say what it is: ${COMMAND} note ${unit.id} "<what somebody can do with it>" --name "<its name>"`); continue }
    if (unit.page.id !== unit.id || !unit.page.name || !unit.page.what || !Array.isArray(unit.page.door) || !unit.page.versions?.length) { out.push(`${where} needs its id (${unit.id}), a name, what it is, a door and a version`); continue }
    for (const [path, ways] of unit.ways) {
      if (unit.page.door.includes(path)) continue
      const wanted = ways.flatMap((way) => way.names), instead = unit.page.door.filter((file) => wanted.some((name) => new RegExp(`^export\\b[^\\n]*\\b${name.replace(/\$/g, '\\$')}\\b`, 'm').test(String(unit.files.get(file)))))
      out.push(`${[...new Set(ways.map((way) => slashed(relative(process.cwd(), way.file))))].join(', ')} opens ${unit.id}/${path}, which is not in its door. Take it from ${instead.join(' or ') || unit.page.door.join(', ') || 'nowhere: the door is shut'}, or open it on purpose: ${COMMAND} door ${unit.id} +${path}`)
    }
    const unused = unit.page.door.filter((path) => !unit.ways.has(path))
    if (unused.length) out.push(`Nobody comes in by ${unused.join(', ')} of ${unit.id} any more: ${COMMAND} door ${unit.id} ${unused.map((path) => `-${path}`).join(' ')}`)
  }
  return out
}
/** Full module check: every unit's page, version note, door, plus ratcheted screen modularity ceilings when present. */
export function checkAll(kit = KIT, ceilingsFile = join(kit, 'bos/bin/modular-ceilings.json')) {
  const units = read(kit)
  const wrong = faults(units)
  if (existsSync(ceilingsFile)) {
    const mod = checkModular(kit, ceilingsFile)
    if (!mod.ok) wrong.push(...mod.faults)
  }
  return { units, wrong }
}
const today = () => { const now = new Date(); return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((part) => String(part).padStart(2, '0')).join('-') }
/** The next version of a unit, or more words for its newest. A unit nobody has written of gets its page, with today's ways in as its door. */
export function note(unit, words, { why, small, name, on = today() } = {}) {
  if (unit.broken) throw new Error(unit.broken)
  const last = unit.page?.versions.at(-1)
  if (last && !old(unit)) throw new Error(`Nothing in ${unit.id} changed since version ${last.n}.`)
  if (!unit.page) {
    unit.legacy = []
    unit.notes = []
    unit.page = { id: unit.id, name: name ?? unit.id, what: words, door: [...unit.ways.keys()].sort(), needs: [...unit.needs].sort(), versions: [] }
    write(unit)
  }
  const change = { on, what: words, ...(why && { why }), seal: unit.seal, ...(small && last && { repair: last.seal }), ...(last && previous(unit)) }
  const file = `${String(unit.notes.length + 1).padStart(8, '0')}-${randomUUID()}.json`
  mkdirSync(join(unit.folder, NOTES), { recursive: true })
  writeFileSync(join(unit.folder, NOTES, file), JSON.stringify(change) + '\n', { flag: 'wx' })
  unit.notes.push({ ...change, name: file })
  unit.page.versions = versionsOf(unit.legacy, unit.notes)
  unit.page.needs = [...unit.needs].sort()
  return unit.page.versions.at(-1)
}

/** Applies many notes from a TSV (id, what, why, small, name). Fails before writing if any id is unknown; skips unchanged units. */
export function noteFrom(units, text, { on } = {}) {
  const lines = text.replace(/\r\n?/g, '\n').split('\n').map((line) => line.trimEnd()).filter((line) => line.trim() && !line.trimStart().startsWith('#'))
  const rows = lines.map((line, index) => ({ at: index + 1, cols: line.split('\t').map((cell) => cell.trim()) }))
  if (rows[0] && rows[0].cols[0] === 'id' && rows[0].cols[1] === 'what') rows.shift()
  const plan = [], seen = new Set()
  for (const { at, cols } of rows) {
    const [id = '', what = '', why = '', small = '', name = ''] = cols
    if (!id) throw new Error(`Row ${at}: missing unit id.`)
    const unit = units.get(id)
    if (!unit) { const near = [...units.keys()].filter((key) => key.split('/').pop() === id || key.includes(id)); throw new Error(`Row ${at}: there is no unit ${id}.${near.length ? ` There is ${near.join(', ')}.` : ''}`) }
    if (unit.broken) throw new Error(`Row ${at}: ${unit.id}/${PAGE} cannot be read: ${unit.broken}`)
    if (seen.has(id)) throw new Error(`Row ${at}: duplicate unit ${id}.`)
    seen.add(id)
    if (!what) throw new Error(`Row ${at} (${id}): missing what changed.`)
    if (small && small !== 'yes') throw new Error(`Row ${at} (${id}): small must be "yes" or empty, got ${JSON.stringify(small)}.`)
    if (name && unit.page && old(unit)) throw new Error(`Row ${at} (${id}): name is only for a unit without a ${PAGE}.`)
    plan.push({ unit, what, why: why || undefined, small: small === 'yes', name: name || undefined })
  }
  const noted = [], skipped = []
  for (const row of plan) {
    if (row.unit.page && !old(row.unit)) { skipped.push(row.unit.id); continue }
    const made = note(row.unit, row.what, { why: row.why, small: row.small, name: row.name, ...(on && { on }) })
    noted.push({ id: row.unit.id, n: made.n, what: made.what })
  }
  return { noted, skipped }
}

/** What a file is for: its first comment, without the word on where it came from, up to the end of the first sentence. */
export const purpose = (text) => {
  const said = /^(?:#!.*\n)?\s*(?:\/\*+([\s\S]*?)\*\/|((?:\/\/.*\n?)+))/.exec(text), words = (said?.[1] ?? said?.[2] ?? '').replace(/^\s*(?:\/\/|\*)\s?/gm, '').replace(/\s+/g, ' ').trim().replace(/^origin: .*?(?:\.\s|$)/, '')
  return (/^.*?\.(?=\s|$)/.exec(words)?.[0] ?? words).slice(0, 150)
}
function show(unit, units, kit = KIT) {
  const page = unit.page ?? { name: unit.id, what: `(no ${PAGE} yet)`, door: [], versions: [] }, code = [...unit.files].filter(([path]) => path !== PAGE), by = [...units.values()].filter((one) => one.needs.has(unit.id)).map((one) => one.id)
  const model = units.get('base')?.files.get('model.ts'), kinds = new Set([...(/interface Kinds \{([\s\S]*?)\}/.exec(String(model))?.[1] ?? '').matchAll(/(\w+):/g)].map((one) => one[1]))
  const used = [...new Set(code.filter(([path]) => /\.tsx?$/.test(path)).flatMap(([, text]) => [...String(text).matchAll(/\.\w+\(\s*'(\w+)'/g)].map((one) => one[1])).filter((kind) => kinds.has(kind)))]
  const short = unit.id.split('/').pop(), root = unit.id.startsWith('ui/') ? 'ui/src/' : unit.id.startsWith('parts/') ? '(?:bos|\\.\\.)/src/' : '(?:[./]*workspace/src/)?'
  const tests = ['bos/test', 'ui/test'].map((at) => join(kit, at)).filter(existsSync).flatMap((at) => filesIn(at).filter((path) => /\.test\.tsx?$/.test(path) && new RegExp(`['"\`][^'"\`\\s]*?(?<![\\w-])${root}${short}/[\\w./-]+['"\`]`).test(readFileSync(join(at, path), 'utf8'))).map((path) => slashed(relative(process.cwd(), join(at, path)))))
  const lines = (title, rows) => (rows.length ? [`\n${title}`, ...rows.map((row) => `  ${row}`)] : [])
  return [`${page.name} (${unit.id})${unit.page ? `, version ${page.versions.at(-1).n}${old(unit) ? ', changed since' : ''}` : ''}`, page.what, slashed(relative(process.cwd(), unit.folder)),
    ...lines('Door: the only files others may import', page.door.map((path) => `${path}   (${new Set((unit.ways.get(path) ?? []).map((way) => way.by ?? 'the app itself')).size} units come in here)`)),
    ...lines('Files', code.length > 60 ? [`${code.length} files; the largest: ${code.sort((a, b) => b[1].length - a[1].length).slice(0, 12).map(([path]) => path).join(', ')}`] : code.sort(([a], [b]) => a.localeCompare(b)).map(([path, text]) => `${path.padEnd(22)} ${CODE.test(path) ? purpose(String(text)) : ''}`.trimEnd())),
    ...lines('Kinds of data it reads or writes', used.length ? [used.sort().join(', ')] : []), ...lines('Needs', unit.needs.size ? [[...unit.needs].sort().join(', ')] : []), ...lines('Needed by', by.length ? [by.sort().join(', ')] : []), ...lines('Tests that hold it', tests),
    ...lines('Versions', page.versions.toReversed().map((one) => `${one.n}  ${one.on}  ${one.what}${one.why ? `  Why: ${one.why}` : ''}`)),
    ...lines('To change it', [`change files inside its folder, then: ${COMMAND} note ${unit.id} "<what changed>" --why "<reason>"`, `see an older one beside it:           ${COMMAND} diff ${unit.id} ${page.versions.at(-2)?.n ?? page.versions.at(-1)?.n ?? 1}`, `before you hand it in:                ${COMMAND} check`])].join('\n')
}

/** Puts a version back in its place, and says what does not fit it any more. */
export function back(unit, n) {
  const files = versionFiles(unit, n)
  let dirty = null
  try { dirty = String(git(unit.folder, ['status', '--porcelain', '--', '.'])) } catch { /* no git here */ }
  if (dirty === null) throw new Error('This folder is not in git, so what is there now could not be had again. Nothing was changed.')
  if (dirty) throw new Error(`${unit.id} has changes that are not committed, and they would be lost:\n${dirty}Commit them first. Nothing was changed.`)
  for (const path of unit.files.keys()) if (path !== PAGE && !files.has(path)) rmSync(join(unit.folder, path))
  lay(files, unit.folder)
  const says = [`${unit.id} is version ${n} again, in place and not committed. Take it with: ${COMMAND} note ${unit.id} "Back to version ${n}" --why "<reason>"    Or leave it: git checkout HEAD -- ${slashed(relative(process.cwd(), unit.folder))}`]
  for (const [path, ways] of unit.ways) {
    const text = files.has(path) ? String(files.get(path)) : null, missing = [...new Set(ways.flatMap((way) => way.names))].filter((name) => text !== null && !hasWord(text, name)), who = [...new Set(ways.filter((way) => text === null || way.names.some((name) => missing.includes(name))).map((way) => way.by ?? slashed(relative(process.cwd(), way.file))))]
    if (text === null) says.push(`Not in that version: ${path}, which ${who.join(', ')} needs.`)
    else if (missing.length) says.push(`${path} did not have ${missing.join(', ')} then, which ${who.join(', ')} needs.`)
  }
  for (const [path, bytes] of files) if (/\.(tsx?|css)$/.test(path)) for (const { to, names } of importsOf(String(bytes))) {
    if (!to.startsWith('.')) continue
    const file = found(resolve(dirname(join(unit.folder, path)), to))
    if (!existsSync(file)) { says.push(`${path} of that version opens ${to}, which is not there any more.`); continue }
    const gone = file.startsWith(unit.folder + sep) || !CODE.test(file) ? [] : names.filter((name) => !hasWord(readFileSync(file, 'utf8'), name))
    if (gone.length) says.push(`${path} of that version takes ${gone.join(', ')} from ${to}, which has no such thing any more.`)
  }
  if (says.length === 1) says.push('Everything it opens, and everything others open of it, is there.')
  return says.join('\n')
}

const MENU_GROUPS = new Set(['day', 'keep', 'sell', 'shelf', 'purse', 'push', 'team', 'self'])
const RESERVED = new Set(['as', 'async', 'await', 'break', 'case', 'catch', 'class', 'const', 'continue', 'debugger', 'default', 'delete', 'do', 'else', 'enum', 'export', 'exports', 'extends', 'false', 'finally', 'for', 'from', 'function', 'if', 'import', 'in', 'instanceof', 'let', 'module', 'new', 'null', 'return', 'super', 'switch', 'this', 'throw', 'true', 'try', 'type', 'typeof', 'var', 'void', 'while', 'with', 'yield'])
const IDENT = /^[a-z][a-z0-9]*$/
const titleCase = (word) => word[0].toUpperCase() + word.slice(1)
const cleanLabel = (text) => text.replace(/'/g, '’').replace(/[\r\n]+/g, ' ').trim()

function existingKinds(src) {
  const taken = new Set()
  const modelPath = join(src, 'base/model.ts')
  if (existsSync(modelPath)) {
    const baseMatch = /const BASE_KINDS[^=]*=\s*\[([^\]]*)\]/.exec(readFileSync(modelPath, 'utf8'))
    for (const one of (baseMatch?.[1] ?? '').matchAll(/'(\w+)'/g)) taken.add(one[1])
  }
  const kindsList = join(src, 'kinds.ts')
  if (existsSync(kindsList)) {
    for (const [, file] of readFileSync(kindsList, 'utf8').matchAll(/from '\.\/([^']+)'/g)) {
      const full = join(src, file)
      if (!existsSync(full)) continue
      const block = /kinds:\s*\{([\s\S]*?)\n\s*\}/.exec(readFileSync(full, 'utf8'))
      for (const one of (block?.[1] ?? '').matchAll(/^\s*(\w+):\s*kind</gm)) taken.add(one[1])
    }
  }
  return taken
}

function insertAfterLast(text, pattern, line) {
  const lines = text.split('\n')
  let at = -1
  for (let i = 0; i < lines.length; i += 1) if (pattern.test(lines[i])) at = i
  if (at < 0) throw new Error(`Could not find insertion point for ${line}`)
  lines.splice(at + 1, 0, line)
  return lines.join('\n')
}

function insertBeforeClosing(text, startPattern, closeLine, line) {
  const lines = text.split('\n')
  const start = lines.findIndex((one) => startPattern.test(one))
  if (start < 0) throw new Error(`Could not find block matching ${startPattern}`)
  const end = lines.findIndex((one, idx) => idx > start && one === closeLine)
  if (end < 0) throw new Error(`Could not find closing ${closeLine} after ${startPattern}`)
  lines.splice(end, 0, line)
  return lines.join('\n')
}

function appendLine(text, line) {
  const hadNl = text.endsWith('\n')
  const body = hadNl ? text.slice(0, -1) : text
  return `${body ? `${body}\n` : ''}${line}${hadNl ? '\n' : ''}`
}

function dropExactLines(text, toDrop) {
  const set = new Set(toDrop)
  return text.split('\n').filter((line) => !set.has(line)).join('\n')
}

/** Creates a working empty workspace module folder, its test (when in the kit), and plugs it into every gathering file. */
export function createModule(id, { kit = KIT, name, vi, kind, group = 'keep', few = false, line, viLine, on = today() } = {}) {
  if (!id || !IDENT.test(id) || RESERVED.has(id)) throw new Error(`Module id must be lowercase letters/digits starting with a letter (got ${JSON.stringify(id)}).`)
  if (!MENU_GROUPS.has(group)) throw new Error(`Unknown menu group ${JSON.stringify(group)}. Choose one of: ${[...MENU_GROUPS].join(', ')}.`)
  const src = rootsOf(kit).find(([before]) => !before)?.[1]
  if (!src) throw new Error(`Could not find workspace source under ${kit}.`)
  const folder = join(src, id)
  if (existsSync(folder)) throw new Error(`Module folder already exists: ${slashed(relative(process.cwd(), folder))}.`)
  const kindsFile = join(src, 'kinds.ts'), pagesFile = join(src, 'pages.tsx'), saidFile = join(src, 'said-kinds.ts'), serverFile = join(src, 'server-kinds.ts')
  for (const req of [kindsFile, pagesFile, saidFile, serverFile]) if (!existsSync(req)) throw new Error(`Missing gathering file: ${req}`)
  if (new RegExp(`\\b${id}\\b`).test(readFileSync(kindsFile, 'utf8')) || new RegExp(`\\b${id}\\b`).test(readFileSync(pagesFile, 'utf8'))) throw new Error(`Module ${id} is already registered in kinds.ts or pages.tsx.`)
  const taken = existingKinds(src)
  let kindId = kind
  if (kindId !== undefined) {
    if (!IDENT.test(kindId) || RESERVED.has(kindId)) throw new Error(`Kind id must be lowercase letters/digits starting with a letter (got ${JSON.stringify(kindId)}).`)
    if (taken.has(kindId)) throw new Error(`Kind ${kindId} already exists. Pass a different --kind <name>.`)
  } else {
    kindId = taken.has(id) ? `${id}item` : id
    if (taken.has(kindId)) throw new Error(`Kind ${id} and ${kindId} already exist. Pass --kind <name>.`)
  }

  const enLabel = cleanLabel(name || titleCase(id))
  const viLabel = cleanLabel(vi || enLabel)
  const enLine = (line || `${enLabel} in this workspace`).trim()
  const viDesc = (viLine || `${viLabel} trong không gian làm việc`).trim()
  const TypeName = `${titleCase(kindId)}Record`
  const PageName = titleCase(id)

  const files = {
    'kinds.ts': [
      `// origin: own build. The kinds of data ${enLabel} keeps (\`${kindId}\`) and the tiny facts the first page needs.`,
      `import { defineModuleKinds, kind, to } from '../base/kind.ts'`,
      ``,
      `export interface ${TypeName} {`,
      `  id: string`,
      `  title: string`,
      `  by: string`,
      `  at: number`,
      `}`,
      ``,
      `export const ${id} = defineModuleKinds({`,
      `  id: '${id}',`,
      `  page: { group: '${group}'${few ? ', few: true' : ''} },`,
      `  kinds: {`,
      `    ${kindId}: kind<${TypeName}>(null, { href: (item) => to('${id}', item), name: (one) => one.title }),`,
      `  },`,
      `})`,
      ``,
    ].join('\n'),
    'said.ts': [
      `// origin: own build. Words, history, worth, walls and role rules for ${enLabel}. Never imported by the first page.`,
      `import { to } from '../base/kind.ts'`,
      `import type { PageLine, SaidFor } from '../base/said-kind.ts'`,
      `import type { ${id} } from './kinds.ts'`,
      ``,
      `export const line: PageLine = {`,
      `  en: ${JSON.stringify(enLine)},`,
      `  vi: ${JSON.stringify(viDesc)},`,
      `}`,
      ``,
      `export const said: SaidFor<typeof ${id}> = {`,
      `  ${kindId}: {`,
      `    worth: 'free',`,
      `    reach: 'pages',`,
      `    says: 'no',`,
      `    wall: 'open',`,
      `    told: {`,
      `      en: {`,
      `        new: 'Added {name}|Add {name}|Added {n} items|Add {n} items',`,
      `        changed: 'Updated {name}|Update {name}|Updated {n} items|Update {n} items',`,
      `        gone: 'Removed {name}|Remove {name}|Removed {n} items|Remove {n} items',`,
      `      },`,
      `      vi: {`,
      `        new: 'Thêm {name}|Thêm {n} mục',`,
      `        changed: 'Cập nhật {name}|Cập nhật {n} mục',`,
      `        gone: 'Xoá {name}|Xoá {n} mục',`,
      `      },`,
      `      about: (one, item, here) => ({ name: one.title, where: '', at: '', href: here ? to('${id}', item) : undefined }),`,
      `    },`,
      `  },`,
      `}`,
      ``,
    ].join('\n'),
    'module.tsx': [
      `// origin: own build. Navigation entry for ${enLabel}.`,
      `import { FileText } from 'lucide-react'`,
      `import type { Lang } from '../base/kind.ts'`,
      `import { late } from '../base/late.ts'`,
      `import type { Module } from '../modules.tsx'`,
      ``,
      `export const ${id}Module = (_lang: Lang, t: (en: string, vi: string) => string): Module => ({`,
      `  id: '${id}',`,
      `  label: t('${enLabel}', '${viLabel}'),`,
      `  icon: <FileText />,`,
      `  page: late(() => import('./${id}.tsx')),`,
      `  bleed: true,`,
      `})`,
      ``,
    ].join('\n'),
    [`${id}.tsx`]: [
      `// origin: own build. ${enLabel}: empty starting page, ready in English and Vietnamese.`,
      `import { useAll } from '../base/box.ts'`,
      `import { Nothing } from '../base/nothing.tsx'`,
      `import { Head } from '../base/parts.tsx'`,
      `import { count, words } from '../base/words.ts'`,
      ``,
      `const useT = words(`,
      `  { title: ${JSON.stringify(enLabel)}, line: 'item|items', empty: 'Nothing here yet', emptyLine: 'Items added here will show up on this page.' },`,
      `  { title: ${JSON.stringify(viLabel)}, line: 'mục', empty: 'Chưa có gì ở đây', emptyLine: 'Mục được thêm sẽ hiện ở trang này.' },`,
      `)`,
      ``,
      `export default function ${PageName}({ path: _path }: { path: string[] }) {`,
      `  const t = useT(), items = useAll('${kindId}')`,
      `  return (`,
      `    <div className="ws-sheet">`,
      `      <Head title={t.title} line={items.length ? count(items.length, t.line) : undefined} />`,
      `      {items.length`,
      `        ? <ul className="ws-list">{items.map((one) => <li key={one.id}>{one.title}</li>)}</ul>`,
      `        : <Nothing scene="reading-room" title={t.empty} line={t.emptyLine} under />}`,
      `    </div>`,
      `  )`,
      `}`,
      ``,
    ].join('\n'),
    'server.ts': [
      `// origin: own build. Server-only rules for ${enLabel} (\`${kindId}\`): who sees, who writes and customer erasure. Never imported by the browser.`,
      `import type { ForgetFor, SeesFor, WritesFor } from '../base/server-kind.ts'`,
      `import type { ${id} } from './kinds.ts'`,
      ``,
      `export const sees: SeesFor<typeof ${id}> = {`,
      `  ${kindId}: (me, _one, { inside }) => inside(me),`,
      `}`,
      ``,
      `export const writes: WritesFor<typeof ${id}> = {`,
      `  ${kindId}: ({ me, was, now, touched }) => (!now ? true : touched({ me, was, now })),`,
      `}`,
      ``,
      `export const forget: ForgetFor<typeof ${id}> = {`,
      `  ${kindId}: 'open',`,
      `}`,
      ``,
    ].join('\n'),
    'walk.ts': [
      `// origin: own build. Walk-test fixtures for ${enLabel} (\`${kindId}\`). Imported only by tests, never by the server or browser.`,
      `import type { WalkFor } from '../base/server-kind.ts'`,
      `import type { ${id} } from './kinds.ts'`,
      ``,
      `export const walk: WalkFor<typeof ${id}> = {`,
      `  ${kindId}: () => [],`,
      `}`,
      ``,
    ].join('\n'),
  }

  mkdirSync(folder, { recursive: true })
  for (const [file, content] of Object.entries(files)) writeFileSync(join(folder, file), content)

  writeFileSync(kindsFile, appendLine(readFileSync(kindsFile, 'utf8'), `export { ${id} } from './${id}/kinds.ts'`))
  writeFileSync(pagesFile, appendLine(readFileSync(pagesFile, 'utf8'), `export { ${id}Module as ${id} } from './${id}/module.tsx'`))

  let saidSrc = readFileSync(saidFile, 'utf8')
  saidSrc = insertAfterLast(saidSrc, /^import \* as /, `import * as ${id} from './${id}/said.ts'`)
  saidSrc = insertBeforeClosing(saidSrc, /^export const GATHERED_SAID\b/, '}', `  ...${id}.said,`)
  saidSrc = insertBeforeClosing(saidSrc, /^export const GATHERED_LINES\b/, '}', `  ${id}: ${id}.line,`)
  writeFileSync(saidFile, saidSrc)

  let serverSrc = readFileSync(serverFile, 'utf8')
  serverSrc = insertAfterLast(serverSrc, /^import \* as /, `import * as ${id} from './${id}/server.ts'`)
  if (serverSrc.includes('const serverModules =')) serverSrc = insertBeforeClosing(serverSrc, /^const serverModules\b/, '})', `  ${id},`)
  else serverSrc = insertBeforeClosing(serverSrc, /^export const gatheredSees\b/, '})', `  ...${id}.sees,`)
  serverSrc = insertBeforeClosing(serverSrc, /^export const gatheredWrites\b/, '})', `  ...${id}.writes,`)
  serverSrc = insertBeforeClosing(serverSrc, /^export const gatheredForget\b/, '})', `  ...${id}.forget,`)
  writeFileSync(serverFile, serverSrc)

  const walkKindsFile = join(kit, 'bos/test/walk-kinds.ts')
  if (existsSync(walkKindsFile)) {
    let walkSrc = readFileSync(walkKindsFile, 'utf8')
    walkSrc = insertAfterLast(walkSrc, /^import \* as /, `import * as ${id} from '../workspace/src/${id}/walk.ts'`)
    walkSrc = insertBeforeClosing(walkSrc, /^\s*const all:/, '  }', `    ...${id}.walk,`)
    writeFileSync(walkKindsFile, walkSrc)
  }

  let testFile = null
  const testDir = join(kit, 'bos/test')
  if (existsSync(testDir) && existsSync(join(kit, 'bos/workspace/src'))) {
    testFile = join(testDir, `workspace-${id}.test.ts`)
    writeFileSync(testFile, [
      `// @vitest-environment jsdom`,
      `// ${enLabel}: opens as an empty page in both languages, is registered in the workspace, and enforces its server rules.`,
      `import { act, createElement as h } from 'react'`,
      `import { createRoot } from 'react-dom/client'`,
      `import { afterEach, expect, it } from 'vitest'`,
      `import { modulesFor } from '../workspace/src/all.tsx'`,
      `import { HOUSE } from '../workspace/src/bare.ts'`,
      `import { Box, BoxContext } from '../workspace/src/base/box.ts'`,
      `import { memorySource } from '../workspace/src/base/browser.ts'`,
      `import { KINDS, type Person } from '../workspace/src/base/model.ts'`,
      `import { judge, sees } from '../workspace/src/server/sight.ts'`,
      `import ${PageName} from '../workspace/src/${id}/${id}.tsx'`,
      ``,
      `Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })`,
      ``,
      `let cleanup = async () => {}`,
      `afterEach(async () => { await cleanup(); cleanup = async () => {} })`,
      ``,
      `const person = (id: string, access: Person['access'] = 'member'): Person => ({`,
      `  id, name: id, role: '', team: '', email: \`\${id}@example.com\`, access,`,
      `})`,
      ``,
      `const makeBox = (lang: 'en' | 'vi') => new Box(memorySource(), {`,
      `  house: [{ ...HOUSE, lang, me: 'ann' }],`,
      `  person: [person('ann', 'owner'), person('bob', 'member'), person('gus', 'guest')],`,
      `})`,
      ``,
      `it('registers ${id} and ${kindId} in the workspace', () => {`,
      `  expect(KINDS).toContain('${kindId}')`,
      `  expect(modulesFor('en').find((one) => one.id === '${id}')?.label).toBe(${JSON.stringify(enLabel)})`,
      `  expect(modulesFor('vi').find((one) => one.id === '${id}')?.label).toBe(${JSON.stringify(viLabel)})`,
      `})`,
      ``,
      `it('opens as an empty page in English and Vietnamese', async () => {`,
      `  for (const [lang, title, empty] of [['en', ${JSON.stringify(enLabel)}, 'Nothing here yet'], ['vi', ${JSON.stringify(viLabel)}, 'Chưa có gì ở đây']] as const) {`,
      `    const box = makeBox(lang), host = document.body.appendChild(document.createElement('div')), root = createRoot(host)`,
      `    cleanup = async () => { await act(async () => root.unmount()); host.remove() }`,
      `    await act(async () => { root.render(h(BoxContext, { value: box }, h(${PageName}, { path: [] }))) })`,
      `    expect(host.textContent).toContain(title)`,
      `    expect(host.textContent).toContain(empty)`,
      `    await cleanup(); cleanup = async () => {}`,
      `  }`,
      `})`,
      ``,
      `it('lets team members see and write ${kindId} while hiding it from guests', () => {`,
      `  const box = makeBox('en'), item = { id: 'one', title: 'First', by: 'bob', at: 1 }`,
      `  expect(sees(box, 'bob', '${kindId}', item)).toBe(true)`,
      `  expect(sees(box, 'gus', '${kindId}', item)).toBe(false)`,
      `  expect(judge(box, 'bob', { of: '${kindId}', was: null, now: item })).toBe(true)`,
      `  expect(judge(box, 'ann', { of: '${kindId}', was: null, now: item })).toBe('name')`,
      `})`,
      ``,
    ].join('\n'))
  }

  const unit = read(kit).get(id)
  note(unit, enLine, { name: enLabel, on })

  return { id, kind: kindId, folder, files: [...Object.keys(files), PAGE, ...unit.notes.map(one => `${NOTES}/${one.name}`)], testFile }
}

/** Removes a module made by `createModule`, its test file, and its lines in every gathering file. */
export function removeModule(id, { kit = KIT } = {}) {
  if (!id || !IDENT.test(id)) throw new Error(`Module id must be lowercase letters/digits starting with a letter (got ${JSON.stringify(id)}).`)
  const src = rootsOf(kit).find(([before]) => !before)?.[1]
  if (!src) throw new Error(`Could not find workspace source under ${kit}.`)
  const folder = join(src, id)
  const kindsFile = join(src, 'kinds.ts'), pagesFile = join(src, 'pages.tsx'), saidFile = join(src, 'said-kinds.ts'), serverFile = join(src, 'server-kinds.ts')
  const walkKindsFile = join(kit, 'bos/test/walk-kinds.ts'), testFile = join(kit, 'bos/test', `workspace-${id}.test.ts`)
  const exists = existsSync(folder) || (existsSync(kindsFile) && readFileSync(kindsFile, 'utf8').includes(`'./${id}/kinds.ts'`))
  if (!exists) throw new Error(`There is no module ${id}.`)
  if (existsSync(folder)) rmSync(folder, { recursive: true, force: true })
  if (existsSync(testFile)) rmSync(testFile, { force: true })
  if (existsSync(kindsFile)) writeFileSync(kindsFile, dropExactLines(readFileSync(kindsFile, 'utf8'), [`export { ${id} } from './${id}/kinds.ts'`]))
  if (existsSync(pagesFile)) writeFileSync(pagesFile, dropExactLines(readFileSync(pagesFile, 'utf8'), [`export { ${id}Module as ${id} } from './${id}/module.tsx'`]))
  if (existsSync(saidFile)) writeFileSync(saidFile, dropExactLines(readFileSync(saidFile, 'utf8'), [`import * as ${id} from './${id}/said.ts'`, `  ...${id}.said,`, `  ${id}: ${id}.line,`]))
  if (existsSync(serverFile)) writeFileSync(serverFile, dropExactLines(readFileSync(serverFile, 'utf8'), [`  ${id},`, `import * as ${id} from './${id}/server.ts'`, `  ...${id}.sees,`, `  ...${id}.writes,`, `  ...${id}.forget,`]))
  if (existsSync(walkKindsFile)) writeFileSync(walkKindsFile, dropExactLines(readFileSync(walkKindsFile, 'utf8'), [`import * as ${id} from '../workspace/src/${id}/walk.ts'`, `    ...${id}.walk,`]))
  return { id, removed: true }
}

function main([command = 'help', ...rest]) {
  const args = [], flag = {}
  const VALUE_FLAGS = new Set(['why', 'name', 'vi', 'kind', 'group', 'line', 'vi-line', 'from', 'since'])
  for (let at = 0; at < rest.length; at += 1) { const one = /^--(why|name|vi|kind|group|line|vi-line|small|today|few|from|since)$/.exec(rest[at])?.[1]; if (!one) args.push(rest[at]); else flag[one] = VALUE_FLAGS.has(one) ? rest[at += 1] : true }
  const say = (text) => console.log(text), [id, ...more] = args
  if (command === 'shared') {
    const rows = shared(KIT, flag.since)
    say('branches  people  commits  file')
    for (const { file, branches, people, commits } of rows) say(`${String(branches).padStart(8)}${String(people).padStart(8)}${String(commits).padStart(9)}  ${file}`)
    return
  }
  if (!['list', 'show', 'new', 'remove', 'note', 'door', 'get', 'diff', 'back', 'check'].includes(command)) {
    const lines = readFileSync(SELF, 'utf8').split('\n'), help = []
    for (let i = 1; i < lines.length && lines[i].startsWith('//'); i += 1) help.push(lines[i].slice(3))
    return say(help.join('\n'))
  }
  if (command === 'new') {
    if (!id) throw new Error(`Give a module id: ${COMMAND} new <id>`)
    const made = createModule(id, { name: flag.name, vi: flag.vi, kind: flag.kind, group: flag.group, few: Boolean(flag.few), line: flag.line, viLine: flag['vi-line'] })
    say(`Created module ${made.id} (kind: ${made.kind}) in ${slashed(relative(process.cwd(), made.folder))}${made.testFile ? ` with test ${slashed(relative(process.cwd(), made.testFile))}` : ''}.`)
    return
  }
  if (command === 'remove') {
    if (!id) throw new Error(`Give a module id: ${COMMAND} remove <id>`)
    removeModule(id)
    say(`Removed module ${id} and its lines in the gathering files.`)
    return
  }
  const units = read(), one = (name) => units.get(name) ?? (() => { const near = [...units.keys()].filter((key) => key.split('/').pop() === name || key.includes(name)); throw new Error(`There is no unit ${name}.${near.length ? ` There is ${near.join(', ')}.` : ` All of them: ${COMMAND} list`}`) })()
  if (command === 'list') {
    const by = new Map(); for (const unit of units.values()) for (const need of unit.needs) by.set(need, (by.get(need) ?? 0) + 1)
    say('unit                    version  files     KB  needs  needed by')
    for (const unit of units.values()) if (args.every((word) => `${unit.id} ${unit.page?.name} ${unit.page?.what}`.toLowerCase().includes(word.toLowerCase()))) say(`${unit.id.padEnd(24)}${String(unit.page?.versions?.at(-1)?.n ?? '-').padStart(6)}${old(unit) ? '+' : ' '}${String(unit.files.size - (unit.files.has(PAGE) ? 1 : 0)).padStart(7)}${String(Math.round([...unit.files.values()].reduce((sum, bytes) => sum + bytes.length, 0) / 1024)).padStart(7)}${String(unit.needs.size).padStart(7)}${String(by.get(unit.id) ?? 0).padStart(11)}  ${unit.page?.what ?? ''}`)
  } else if (command === 'check') {
    const { units: checked, wrong } = checkAll(KIT)
    say(wrong.length ? wrong.join('\n') : `${checked.size} units: each has its page, nobody opens one past its door, and screen modularity holds within ceilings.`)
    const quiet = unsaid(checked); if (quiet.length) say(`${quiet.length} changed since their last line in the news (${quiet.slice(0, 6).join(', ')}${quiet.length > 6 ? ', …' : ''}). Worth telling a client? ${COMMAND} note`)
    process.exitCode = wrong.length ? 1 : 0
  } else if (command === 'note' && flag.from !== undefined) {
    if (!flag.from || id || more.length) throw new Error(`Give a TSV file: ${COMMAND} note --from <file.tsv>`)
    const { noted, skipped } = noteFrom(units, readFileSync(flag.from, 'utf8'))
    for (const one of noted) say(`${one.id}, version ${one.n}: ${one.what}`)
    for (const name of skipped) say(`${name}: skipped (nothing changed)`)
  } else if (command === 'note' && !id) {
    const changed = [...units.values()].filter((unit) => !unit.broken && old(unit))
    say(changed.length ? changed.map((unit) => `${COMMAND} note ${unit.id} "<what changed>" --why "<reason>"`).join('\n') : 'Nothing changed since its last line.')
  } else if (command === 'door' && flag.today) {
    for (const unit of units.values()) if (unit.page) { const door = [...unit.ways.keys()].sort(); if (String(door) !== String(unit.page.door)) { say(`${unit.id}: ${[...door.filter((path) => !unit.page.door.includes(path)).map((path) => `+${path}`), ...unit.page.door.filter((path) => !door.includes(path)).map((path) => `-${path}`)].join(' ')}`); unit.page.door = door; write(unit) } }
  } else if (!id) throw new Error(`Which unit? All of them: ${COMMAND} list`)
  else if (command === 'show') say(show(one(id), units))
  else if (command === 'note') {
    if (!more[0]?.trim() || more.length > 1) throw new Error(`Say what changed, in quotes: ${COMMAND} note ${id} "<what changed>"`)
    for (const unit of id.split(',').map(one)) { if (unit.broken) throw new Error(`${unit.id}/${PAGE} cannot be read: ${unit.broken}`); const made = note(unit, more[0].trim(), flag); say(`${unit.id}, version ${made.n}: ${made.what}\n  ${slashed(relative(process.cwd(), join(unit.folder, NOTES, unit.notes.at(-1).name)))}`) }
  } else if (command === 'door') {
    const unit = one(id)
    if (!unit.page) throw new Error(`${id} has no ${PAGE} yet.`)
    if (!more.length) return say(unit.page.door.join('\n'))
    for (const way of more) { const path = way.slice(1); if (!/^[+-]/.test(way) || (way[0] === '+' && !unit.files.has(path))) throw new Error(`${way}: +file.ts opens a file of ${id}, -file.ts shuts it.`); unit.page.door = way[0] === '+' ? [...new Set([...unit.page.door, path])].sort() : unit.page.door.filter((file) => file !== path) }
    write(unit); say(`The door of ${id}: ${unit.page.door.join(', ') || 'shut'}`)
  } else if (!more[0]) throw new Error(`Which version? ${COMMAND} show ${id}`)
  else if (command === 'get') {
    const to = more[1] && resolve(more[1])
    if (!to || (existsSync(to) && readdirSync(to).length)) throw new Error(to ? `${to} is not empty.` : 'Into which folder?')
    const files = versionFiles(one(id), more[0]); lay(files, to); say(`${[...files.keys()].filter((path) => path !== PAGE).length} files of ${id}, version ${more[0]}, in ${to}`)
  } else if (command === 'diff') {
    const unit = one(id), at = mkdtempSync(join(tmpdir(), 'unit-')), last = more[1] ? `version-${more[1]}` : 'now'
    try {
      mkdirSync(join(at, `version-${more[0]}`)); mkdirSync(join(at, last), { recursive: true })
      lay(versionFiles(unit, more[0]), join(at, `version-${more[0]}`)); lay(more[1] ? versionFiles(unit, more[1]) : unit.files, join(at, last))
      spawnSync('git', ['diff', '--no-index', '--no-prefix', '--stat', '-p', `version-${more[0]}`, last], { cwd: at, stdio: 'inherit' })
    } finally { rmSync(at, { recursive: true }) }
  } else say(back(one(id), more[0]))
}
if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(SELF)) try { main(process.argv.slice(2)) } catch (error) { console.error(error.message); process.exitCode = 1 }
