#!/usr/bin/env node
// Brings the workspace of an app you made up to the one in this kit, and leaves everything of the business as it is.
//   node bos/bin/update-os.mjs ../quay            lays the newer workspace down
//   node bos/bin/update-os.mjs ../quay --look     only says what it would do
//   node bos/bin/update-os.mjs ../old --take-all  replace workspace files, keeping backups in `.os-kit-new/before/`
// Existing SQL migrations and dependency versions stay in place even with --take-all.
// `own/`, what it opened with, its name, its look and its data are never touched. A file of the workspace somebody changed keeps their
// change, and gets the kit's laid around it. Where both changed the same lines it stays as they left it, is named, and lies in
// `.os-kit-new/` with those places marked. Settle them, move it over yours (or delete it there to keep yours), and it is not asked again.
import { spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, rmdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { homeOf as homeSumsOf, movedSince } from '../../host/bin/release-meta.mjs'
import { legacyConnectors } from './legacy-connectors.mjs'
import { identifyKit } from './known-kit.mjs'
import { guideIn, STAMPED, unseen } from './agent-kit.mjs'
import { CONNECT_PREFIX, LIBRARY, hasLibrary, hash, isTheirs, laid, packsOf, readLock, versionOf, writeLock } from './laid.mjs'
import { CHECK, BUILT, OLD_CHECKS, copyKit, newOs, packages } from './new-os.mjs'
import { bytesAt, isOpen, layTogether, olderKit, sha256, startOf, wentTo, WAITS } from './three.mjs'

const KIT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
// A migration already on disk may have run and had its checksum recorded.
const STANDING_SQL = /(^|\/)migrations\/.+\.sql$/
const LEGACY_OWN_RE = /^own\/(library|whatsapp|client-desk|task-os)\//
const OWN_CONFIG_RE = /^own\/(?:library\/library\.json|(?:whatsapp|client-desk|task-os)\/config\.ts)$/
const formatObsoleteOwn = (paths) => `  older kit files in own/ (review local edits and keep settings): ${paths.slice(0, 12).join(', ')}${paths.length > 12 ? `, and ${paths.length - 12} more` : ''}`

/** Count database migration steps in src/server/steps.ts (0 when absent). */
export function dbStepCount(folder) {
  const file = join(folder, 'src/server/steps.ts')
  if (!existsSync(file)) return 0
  return countSteps(readFileSync(file, 'utf8'))
}

function countSteps(src) {
  const start = src.indexOf('export const STEPS')
  if (start < 0) return 0
  const tail = src.slice(start)
  const end = tail.indexOf('\n]')
  const block = end < 0 ? tail : tail.slice(0, end)
  return (block.match(/\{\s*what\s*:/g) ?? []).length
}

/** What an update does, file by file. `laying` holds what goes down for a file both sides changed: in its place when it could be laid together, beside it when not. */
export function planOf(folder, fresh, lock, { takeAll = false, older = () => null, beside, home = {}, protectedPaths = new Set() } = {}) {
  const now = laid(fresh), was = Object.fromEntries(Object.entries(lock?.files ?? {}).filter(([path]) => !LEGACY_OWN_RE.test(path) && !isTheirs(path))), plan = { add: [], take: [], drop: [], keep: [], merged: [], both: [], blind: [], left: [], homed: [], same: 0 }, laying = new Map(), open = {}
  // The Library of a kit that has none beside it stays as it is.
  if (!hasLibrary(fresh)) for (const [path, had] of Object.entries(was)) if (path.startsWith(LIBRARY) && bytesAt(folder, path)) { now[path] = had; plan.same += 1; delete was[path] }
  // A person may be resolving the marked copy between two runs. A legacy lock has
  // no draft hash, so treat that copy as work in progress too.
  for (const [path, entry] of Object.entries(lock?.open ?? {})) {
    const draft = bytesAt(folder, join(WAITS, path))
    if (!draft) continue
    const edited = !entry.draft || hash(draft) !== entry.draft
    if ((now[path] !== was[path] || takeAll) && edited) {
      throw Error(`Finish the changes in ${WAITS}/${path} before replacing it. Move the finished copy into the app or remove the copy to keep yours, then run the update again.`)
    }
    if (!takeAll && now[path] === was[path]) {
      open[path] = entry
      laying.set(path, draft)
      ;(entry.marked ? plan.both : plan.blind).push(path)
    }
  }
  for (const [path, next] of Object.entries(now)) {
    if (Object.hasOwn(open, path)) continue
    const mine = bytesAt(folder, path), at = mine && hash(mine), start = startOf(folder, lock, path)
    if (at === next) plan.same += 1
    else if (at === null) (start && !takeAll ? plan.keep : plan.add).push(path) // taken out by them: it stays out
    else if (STANDING_SQL.test(path)) { now[path] = at; plan.keep.push(path) }
    else if (takeAll || (at === start && !protectedPaths.has(path))) plan.take.push(path)
    else if (Object.hasOwn(home, sha256(mine))) { plan.take.push(path); plan.homed.push(path) }
    else if (start === next) plan.keep.push(path)
    else {
      const from = older(path), newer = bytesAt(fresh, path)
      if (!start && from?.equals(mine)) { plan.take.push(path); continue }
      const { bytes, clash } = from ? layTogether({ mine, was: from, next: newer }, beside) : { bytes: newer, clash: 1 }
      laying.set(path, bytes)
      if (clash) {
        const base = isOpen(folder, lock, path) ? lock.open[path] : { kit: lock?.pending ?? lock?.kit, was: start }
        open[path] = { ...base, draft: hash(bytes), marked: !!from }
        ;(from ? plan.both : plan.blind).push(path)
      } else (bytes.equals(mine) ? plan.keep : plan.merged).push(path)
    }
  }
  for (const [path, old] of Object.entries(was)) {
    if (path in now) continue
    const mine = bytesAt(folder, path)
    if (!mine) continue
    if (STANDING_SQL.test(path)) plan.left.push(path)
    else if (hash(mine) === old) plan.drop.push(path)
    else if (Object.hasOwn(home, sha256(mine))) { plan.drop.push(path); plan.homed.push(path) }
    else plan.left.push(path)
  }
  return { plan, now, laying, open }
}
export function update(folder, { look = false, takeAll = false, metaDir = KIT, adoptDefaults = false, adoptStart = false, recordKit = false, quiet = false } = {}) {
  const app = join(folder, 'package.json'), lock = readLock(folder)
  if (!existsSync(app) || !(lock?.only || existsSync(join(folder, 'src/server/server.ts')))) throw new Error(`${folder} is no app made with \`new\``)
  if (!lock && !takeAll) throw new Error('this app was made before updates were kept count of. If nobody changed src/ or blocks/ in it, take all of the workspace new: --take-all')
  const kitIsUnknown = Boolean(lock && (!lock.kit || lock.kit === 'unknown'))
  const unknownKit = kitIsUnknown ? identifyKit(folder, lock, { kitRoot: metaDir }) : null
  if (recordKit) {
    const emptyPlan = { add: [], take: [], drop: [], keep: [], merged: [], both: [], blind: [], left: [], homed: [], same: 0 }
    if (!kitIsUnknown) {
      return { notices: [`  Starting kit is already recorded as ${lock.kit} in .os-kit.json.`], retire: [], open: [], previousOpen: [], plan: emptyPlan, from: lock.kit, to: lock.kit, moved: [], obsoleteOwn: [], packages: false, packageChanges: [], scriptsChanged: [], dbStepAdded: null, unknownKit: null, recordedKit: null }
    }
    if (unknownKit.status === 'ambiguous') {
      throw new Error(`Cannot record starting kit: file hashes match more than one known kit equally (${unknownKit.candidates.map((c) => c.kit).join(', ')}). Not guessing.`)
    }
    if (unknownKit.status !== 'found') {
      throw new Error(`Cannot record starting kit: no known kit on this machine matched this app's file hashes. Not guessing.`)
    }
    const notice = look
      ? `  Would record starting kit "${unknownKit.kit}" in .os-kit.json (${unknownKit.matched} of ${unknownKit.total} files matched). No app files would change.`
      : `  Recorded starting kit "${unknownKit.kit}" in .os-kit.json (${unknownKit.matched} of ${unknownKit.total} files matched). No app files were changed.`
    if (!look) {
      const mergedFiles = { ...(lock.files ?? {}), ...unknownKit.files }
      writeLock(folder, { ...lock, kit: unknownKit.kit, files: mergedFiles })
    }
    return { notices: [notice], retire: [], open: [], previousOpen: [], plan: emptyPlan, from: lock.kit ?? 'unknown', to: unknownKit.kit, moved: [], obsoleteOwn: [], packages: false, packageChanges: [], scriptsChanged: [], dbStepAdded: null, unknownKit, recordedKit: look ? null : unknownKit.kit }
  }
  const beside = mkdtempSync(join(tmpdir(), 'update-os-')), fresh = join(beside, 'app')
  try {
    const legacy = legacyConnectors(folder, lock)
    const legacyKeys = Object.keys(lock?.files ?? {}).filter((path) => LEGACY_OWN_RE.test(path)).sort()
    const hasConnector = (name) => (adoptDefaults && legacy.some(c => c.name === name && c.known)) || existsSync(join(folder, CONNECT_PREFIX, name)) || (legacyKeys.some((path) => path.startsWith(`own/${name}/`)) && existsSync(join(folder, 'own', name, 'block.tsx')))
    const wantLibrary = hasLibrary(folder) || (legacyKeys.some((path) => path.startsWith('own/library/')) && existsSync(join(folder, 'own/library/engine/bin/data-os.mjs')))
    const packs = packsOf(folder, lock)
    if (lock?.only) copyKit(join(fresh, 'blocks')); else newOs(fresh, { name: lock?.name ?? JSON.parse(readFileSync(app, 'utf8')).name, noLibrary: !wantLibrary, noWhatsapp: !hasConnector('whatsapp'), noClientDesk: !hasConnector('client-desk'), noTaskOs: !hasConnector('task-os'), vietnamPack: packs.vietnam, haravan: existsSync(join(folder, CONNECT_PREFIX, 'haravan')) })
    const kitted = !lock?.only && existsSync(join(folder, STAMPED)), dress = (made) => { if (kitted) guideIn(made) }; dress(fresh)
    const to = versionOf(KIT), home = homeSumsOf(metaDir), moved = movedSince(metaDir, lock?.kit, { to })
    const protectedPaths = new Set()
    if (unknownKit?.status === 'found') {
      for (const [path, baseHash] of Object.entries(unknownKit.files)) {
        const recorded = lock?.files?.[path]
        if (recorded && recorded !== baseHash) protectedPaths.add(path)
      }
    }
    const { plan, now, laying, open } = planOf(folder, fresh, lock, { takeAll, beside, home, protectedPaths, older: lock ? olderKit({ folder, lock, beside, kit: KIT, dress }) : undefined })
    const obsoleteOwn = legacyKeys.filter((path) => !OWN_CONFIG_RE.test(path) && (!path.startsWith('own/library/') || hasLibrary(fresh) || hasLibrary(folder)) && existsSync(join(folder, path)))
    const today = plan.both.length ? new Map(Object.keys(now).filter((path) => /^src\/.*\.tsx?$/.test(path)).map((path) => [path, new Set(String(readFileSync(join(fresh, path))).split('\n').map((line) => line.trim()))])) : new Map()
    plan.went = Object.fromEntries(plan.both.map((path) => [path, wentTo(laying.get(path), today).filter((one) => one !== path)]).filter(([, places]) => places.length))
    const next = lock?.only ? packages() : JSON.parse(readFileSync(join(fresh, 'package.json'), 'utf8')), mine = JSON.parse(readFileSync(app, 'utf8'))
    // A client pin in either section wins, even when the kit puts the package in the other one.
    const all = { ...mine.dependencies, ...mine.devDependencies }
    const lacking = (some) => Object.fromEntries(Object.entries(some).filter(([one]) => !Object.hasOwn(all, one)))
    const merged = { ...mine, dependencies: { ...mine.dependencies, ...lacking(next.dependencies) }, devDependencies: { ...mine.devDependencies, ...lacking(next.devDependencies) } }
    // Replace only the old generated commands. Business-specific scripts stay their own.
    if (!lock?.only) {
      merged.engines = next.engines
      merged.scripts = { ...next.scripts, ...mine.scripts }
      // The one check came later: an app whose check and build are still the ones its kit wrote gets the newer ones; its own commands stay.
      if (OLD_CHECKS.includes(mine.scripts?.check)) merged.scripts.check = next.scripts.check
      if (mine.scripts?.build === 'tsc --noEmit && vite build && vite build --ssr && npm run check' && next.scripts.check === CHECK) merged.scripts.build = `tsc --noEmit && vite build && vite build --ssr && ${BUILT}`
      // Older apps had their `test` wrapped in Bedrock's kit, which stops where there is no Bedrock checkout: the same test, run by node.
      const wrapped = /^node \.agents\/siso-kit\.ts strict-test-assert \. -- (.+)$/.exec(mine.scripts?.test ?? '')
      if (wrapped) merged.scripts.test = wrapped[1] === 'blocks/bos/bin/check-foundation.test.mjs' ? 'node blocks/bos/bin/check-foundation.mjs' : `node --test ${wrapped[1]}`
      if (/^node (?:--no-warnings --test|\.agents\/siso-kit\.ts strict-test-assert \. --) packages\/approvals\/approvals\.test\.ts packages\/do-once\/once-sqlite\.test\.ts$/.test(mine.scripts?.test)) merged.scripts.test = next.scripts.test
    }
    const notices = [], defaults = {}, retire = []
    if (unknownKit) {
      if (unknownKit.status === 'found') {
        notices.push(`  Starting kit is unknown ("kit": "unknown" in .os-kit.json), so the update cannot look up its original files by version. File hashes match known kit ${unknownKit.kit} (${unknownKit.matched} of ${unknownKit.total} files). Use --record-kit to write "${unknownKit.kit}" into .os-kit.json without changing your files.`)
      } else if (unknownKit.status === 'ambiguous') {
        notices.push(`  Starting kit is unknown ("kit": "unknown" in .os-kit.json), so the update cannot look up its original files by version. File hashes match more than one known kit equally (${unknownKit.candidates.map((c) => c.kit).join(', ')}). Not guessing.`)
      } else {
        notices.push(`  Starting kit is unknown ("kit": "unknown" in .os-kit.json), so the update cannot look up its original files by version. No known kit on this machine matched these file hashes. Not guessing.`)
      }
    }
    for (const {name, known, digest, files} of legacy) {
      const prefix = 'connect/' + name + '/'
      const ready = ['block.tsx','server.ts'].every(file => now[prefix + file]) &&
        ![...plan.keep, ...plan.both, ...plan.blind, ...plan.merged].some(path => path.startsWith(prefix))
      if (known && adoptDefaults && ready) {
        retire.push(...files)
        notices.push(`Using connect/${name} after the update. Its settings stay in own/${name}/config.ts.`)
      } else {
        if (known) defaults[name] = digest
        const active = ['block.tsx','server.ts'].map(file => files.includes('own/' + name + '/' + file) ? 'own/' + name + '/' + file : now[prefix + file] ? prefix + file : 'absent')
        notices.push(`Active page and server: ${active.join(', ')}. ` + (!known ? 'Local code stays yours.' : adoptDefaults ? 'Review the shared copy before switching.' : 'Original defaults. Use --adopt-defaults to move to the shared version.'))
      }
    }
    if (JSON.stringify(merged.engines) !== JSON.stringify(mine.engines)) {
      notices.push('Runtime requirements change from ' + JSON.stringify(mine.engines ?? {}) + ' to ' + JSON.stringify(merged.engines ?? {}) + '.')
    }
    const oldStart = 'node --disable-warning=ExperimentalWarning dist-server/start.js'
    if (!lock?.only && mine.scripts?.start === oldStart && next.scripts.start !== oldStart) {
      if (adoptStart) merged.scripts.start = next.scripts.start
      notices.push(adoptStart ? 'Startup will use the release follower.' : 'Startup runs the old server directly. Use --adopt-start to follow releases.')
    } else if (!lock?.only && mine.scripts?.start && mine.scripts.start !== next.scripts.start) notices.push('Startup uses your own command. It was left alone.')
    if (!lock?.only && mine.scripts?.check && merged.scripts.check === mine.scripts.check && mine.scripts.check !== next.scripts.check) notices.push('`npm run check` uses your own command. It was left alone. The check of the kit is: ' + next.scripts.check)
    const packageChanges = ['dependencies', 'devDependencies'].flatMap(section =>
      Object.entries(merged[section]).filter(([key]) => !Object.hasOwn(all, key)).map(([key, pin]) => section + '.' + key + '@' + pin))
    const scriptsChanged = Object.keys(merged.scripts ?? {}).filter(key => mine.scripts?.[key] !== merged.scripts[key])
    const steps = 'src/server/steps.ts'
    const stepSource = plan.merged.includes(steps) ? laying.get(steps) : plan.add.includes(steps) || plan.take.includes(steps)
      ? bytesAt(fresh, steps) : plan.drop.includes(steps) ? null : bytesAt(folder, steps)
    const beforeSteps = lock?.only ? 0 : dbStepCount(folder)
    const afterSteps = lock?.only ? 0 : countSteps(String(stepSource ?? ''))
    const dbStepAdded = afterSteps > beforeSteps ? { from: beforeSteps, to: afterSteps } : null
    const previousOpen = Object.keys(lock?.open ?? {})
    const from = previousOpen.length && !lock.pending ? 'partial' : lock?.kit
    const result = { notices, retire, open: Object.keys(open), previousOpen, plan, from, to, moved, obsoleteOwn, packages: !!packageChanges.length, packageChanges, scriptsChanged, dbStepAdded, unknownKit, recordedKit: null }
    if (look) return result
    const lay = (path) => { mkdirSync(dirname(join(folder, path)), { recursive: true }); cpSync(join(fresh, path), join(folder, path)) }
    // Leave drafts in place, including their permissions. Only clear a superseded kit copy.
    for (const path of previousOpen) if (!open[path]) rmSync(join(folder, WAITS, path), { force: true })
    if (takeAll) for (const path of plan.take) { mkdirSync(dirname(join(folder, WAITS, 'before', path)), { recursive: true }); cpSync(join(folder, path), join(folder, WAITS, 'before', path)) }
    for (const path of [...plan.add, ...plan.take]) lay(path)
    for (const path of plan.merged) writeFileSync(join(folder, path), laying.get(path))
    for (const path of [...plan.both, ...plan.blind]) {
      if (open[path] === lock?.open?.[path]) continue
      mkdirSync(dirname(join(folder, WAITS, path)), { recursive: true })
      writeFileSync(join(folder, WAITS, path), laying.get(path))
    }
    for (const path of plan.drop) { rmSync(join(folder, path)); for (let at = dirname(join(folder, path)); at.startsWith(folder) && at !== folder && !readdirSync(at).length; at = dirname(at)) rmdirSync(at) }
    if (!lock?.only && !existsSync(join(folder, 'own'))) cpSync(join(fresh, 'own'), join(folder, 'own'), { recursive: true })
    // Its tests are its own: the examples come in once, when it has no tests/ yet.
    if (!lock?.only && !existsSync(join(folder, 'tests')) && existsSync(join(fresh, 'tests'))) cpSync(join(fresh, 'tests'), join(folder, 'tests'), { recursive: true })
    writeFileSync(app, `${JSON.stringify(merged, null, 2)}\n`)
    const ignored = join(folder, '.gitignore'), lines = existsSync(ignored) ? readFileSync(ignored, 'utf8') : ''
    if (kitted) { if (Object.keys(open).length || takeAll) unseen(join(folder, WAITS)) }
    else if (!lines.split('\n').includes(WAITS)) writeFileSync(ignored, `${lines.replace(/\n?$/, '\n')}${WAITS}\n`)
    if (retire.length) {
      const checked = legacyConnectors(folder, lock)
      for (const c of legacy.filter(c => retire.includes(c.files[0]))) {
        if (!checked.some(x => x.name === c.name && x.known && x.digest === c.digest)) throw Error('Local connector changed during update: ' + c.name)
      }
      for (const path of retire) rmSync(join(folder, path))
    }
    const { open: _, pending: _pending, defaults: _defaults, ...kept } = lock ?? { name: mine.name }
    // A partially applied tree is a merge base, never an installed release.
    const release = result.open.length ? { kit: from ?? 'unknown', pending: to, open } : { kit: to }
    writeLock(folder, { ...kept, ...release, ...(lock?.only ? {} : { packs }), ...(Object.keys(defaults).length ? {defaults} : {}), ...(hasLibrary(fresh) ? { library: readLock(fresh).library } : {}), files: now })
    if (!quiet && obsoleteOwn.length) console.log(formatObsoleteOwn(obsoleteOwn))
    if (kitted) { const { status, stdout, stderr } = spawnSync(process.execPath, ['--no-warnings', join(folder, '.agents/siso-kit.ts'), 'laid', folder, '--generator', KIT], { encoding: 'utf8' }); if (status !== 0) console.error(`The Agent Kit does not take the new list yet: ${(stdout || stderr).trim().split('\n')[0]}`) }
    return result
  } finally { rmSync(beside, { recursive: true, force: true }) }
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const rest = process.argv.slice(2), flags = rest.filter((one) => one.startsWith('--')), [given] = rest.filter((one) => !one.startsWith('--')), wrong = flags.find((one) => !['--look', '--take-all', '--record-kit'].includes(one))
  try {
    if (!given || wrong) { console.log(`${wrong && wrong !== '--help' ? `no such option: ${wrong}\n` : ''}${readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(1, 9).map((line) => line.replace(/^\/\/ ?/, '').replace('node bos/bin/update-os.mjs', process.env.KIT_CALLED ? `${process.env.KIT_CALLED} update` : 'node bos/bin/update-os.mjs')).join('\n')}`); process.exit(given || !wrong || wrong === '--help' ? 0 : 1) }
    const folder = resolve(given), look = flags.includes('--look'), recordKit = flags.includes('--record-kit'), { plan, from, to, moved, packages, packageChanges, scriptsChanged, notices, obsoleteOwn, open, previousOpen, dbStepAdded, recordedKit } = update(folder, { look, takeAll: flags.includes('--take-all'), recordKit }), near = relative(process.cwd(), folder) || '.'
    const many = plan.add.length + plan.take.length + plan.drop.length + plan.merged.length, list = (paths, more = () => '') => paths.slice(0, 12).map((one) => `\n    ${one}${more(one)}`).join('') + (paths.length > 12 ? `\n    and ${paths.length - 12} more` : '')
    const lacks = !readLock(folder)?.only && !readLock(folder)?.library && !hasLibrary(folder) && existsSync(join(KIT, '../data-os/bin/data-os.mjs'))
    const own = existsSync(join(folder, 'own')) ? readdirSync(join(folder, 'own'), { withFileTypes: true }).filter((one) => one.isDirectory()).map((one) => one.name) : []
    console.log([
      recordedKit ? `${basename(folder)}: recorded starting kit ${recordedKit} in .os-kit.json. No app files were changed.` :
      open.length ? `${basename(folder)}: incomplete update. ${from} remains installed. ${to} is on hold until the files below are settled.` :
      previousOpen.length && look ? 'Release on hold. Run the update again to confirm your choices.' :
      many || packages || scriptsChanged.length || notices.length || previousOpen.length ? `${basename(folder)}: ${look ? 'an update would bring' : 'brought'} ${plan.take.length + plan.merged.length} newer files, ${plan.add.length} new ones, and take ${plan.drop.length} away (${from ?? 'before'} to ${to}).` : `${basename(folder)} is on the newest workspace already.`,
      `  its own, untouched: ${own.length ? `own/ (${own.join(', ')}), ` : ''}its name, its look, its data`,
      ...notices,
      notices.some(line => line.includes('--adopt-')) ? `  To apply a choice with undo available, use node bos/bin/update.mjs ${near} followed by the chosen option.` : '',
      dbStepAdded ? `  database steps ${dbStepAdded.from} to ${dbStepAdded.to}. Save a copy before starting the new build.` : '',
      packages ? '  package additions: ' + packageChanges.join(', ') : '',
      scriptsChanged.length ? '  commands changed: ' + scriptsChanged.join(', ') : '',
      look && obsoleteOwn.length ? formatObsoleteOwn(obsoleteOwn) : '',
      plan.homed.length ? `  changes already in this kit, so its version is used: ${plan.homed.length}${list(plan.homed)}` : '',
      plan.keep.length ? `  changed here, and kept: ${plan.keep.length}${list(plan.keep)}` : '',
      plan.merged.length ? `  changed here and in the kit, both changes ${look ? 'would be' : 'are'} in: ${plan.merged.length}${list(plan.merged)}` : '',
      plan.both.length ? `  the same lines changed here and in the kit: ${plan.both.length}. ${look ? 'They would stay as they are here' : `Kept as they are here. In ${WAITS}/ each lies with the places marked: settle it and move it over yours, or delete it there to keep yours`}${list(plan.both, (path) => (plan.went[path] ? `   (those lines live in ${plan.went[path].join(', ')} now: make the change there)` : ''))}` : '',
      plan.blind.length ? `  changed here and in the kit, and the kit this app was made with (${from ?? 'unknown'}) is not on this machine, so nothing could be laid together: ${plan.blind.length}. ${look ? 'They would stay as they are here' : `Kept as they are here; the newer ones are in ${WAITS}/. Run this where that kit is, or lay them together by hand`}${list(plan.blind)}` : '',
      plan.left.length ? `  changed here, and the kit no longer has it. Yours from now on: ${plan.left.length}${list(plan.left)}` : '',
      moved.length ? `  for your own code to answer: ${moved.length}${list(moved)}` : '',
      lacks ? `  not in it: the Library, where every file, link and old paper is found by words. To have it: node ${relative(process.cwd(), join(KIT, '../data-os/bin/data-os.mjs'))} block ${near}` : '',
      look || !(many || packages) ? '' : `Now: cd ${near} && ${packages ? 'npm install && ' : ''}npm run build. It says so if something of its own does not fit the newer one.`,
    ].filter(Boolean).join('\n'))
  } catch (error) { console.error(`update: ${error.message}`); process.exit(1) }
}
