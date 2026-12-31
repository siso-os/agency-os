#!/usr/bin/env node
// One command to update whatever a client holds of ours: whole app (.os-kit.json), released blocks (siso-blocks.json or blocks.json),
// single parts (.siso-parts.json), or more than one in the same repository.
//   node bos/bin/update.mjs <their folder> [--look] [--to <tag>] [--take-all] [--adopt-defaults] [--adopt-start] [--record-kit] [--json]
//   node bos/bin/update.mjs <their folder> --back   puts files and locks back as they were before the last update; with --over also the
//                                                 ones changed since, each kept beside itself as <file>.before-back
import { spawnSync } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, rmdirSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join, relative, resolve, sep } from 'node:path'
import { setImmediate } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { legacyConnectors } from './legacy-connectors.mjs'
import { laid, readLock, versionOf } from './laid.mjs'
import { CLASH_SUFFIX, PARTS_LOCK, readPartsLock, updateParts } from './take-part.mjs'
import { BACK_DIR, bytesAt, newestRelease, sha256, TAG_RE, WAITS } from './three.mjs'
import { update as updateOs } from './update-os.mjs'

export { BACK_DIR }
export const SINCE_SUFFIX = '.before-back'
const KIT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const VENDOR = join(KIT, 'host/bin/vendor.mjs')
/** This command as it is written from where somebody stands. */
const self = () => { if (process.env.KIT_CALLED) return `${process.env.KIT_CALLED} update`; const file = fileURLToPath(import.meta.url), beside = relative(process.cwd(), file); return `node ${beside.length < file.length ? beside : file}` }
const SKIP_SCAN = new Set(['.follow', 'node_modules', '.git', 'dist', 'dist-server', WAITS, BACK_DIR, 'data', 'blocks'])
const SKIP_WALK = new Set(['.follow', 'node_modules', '.git', BACK_DIR])

const parseTag = (tag) => TAG_RE.exec(tag)?.[0].slice(1).split('.').map(Number) ?? null
const cmpTag = (a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]

function findPartsDirs(root, cur = root, out = []) {
  if (existsSync(join(cur, PARTS_LOCK))) out.push(relative(root, cur).split(sep).join('/') || '.')
  for (const one of readdirSync(cur, { withFileTypes: true })) {
    if (!one.isDirectory() || SKIP_SCAN.has(one.name) || one.name.startsWith('.')) continue
    findPartsDirs(root, join(cur, one.name), out)
  }
  return out.sort()
}

/** `topSkips`: names left out at the top of the repository only, where its data and builds are; a part may well have a folder called data. */
function walkUnder(root, relDir, out, topSkips = SKIP_WALK) {
  const abs = relDir === '.' ? root : join(root, relDir)
  if (!existsSync(abs)) return
  for (const one of readdirSync(abs, { withFileTypes: true })) {
    if (SKIP_WALK.has(one.name) || (relDir === '.' && topSkips.has(one.name))) continue
    const nextRel = relDir === '.' ? one.name : `${relDir}/${one.name}`
    if (one.isDirectory()) walkUnder(root, nextRel, out)
    else if (one.isFile()) out.add(nextRel)
  }
}

export { dbStepCount } from './update-os.mjs'

/** Detect which of the three kinds live in `folder`. More than one may be present. */
export function detectKinds(folder, { takeAll = false } = {}) {
  const dir = resolve(folder)
  const app = Boolean(readLock(dir)) || (takeAll && existsSync(join(dir, 'package.json')) && existsSync(join(dir, 'src/server/server.ts')))
  const blocks = existsSync(join(dir, 'siso-blocks.json')) || existsSync(join(dir, 'blocks.json'))
  const parts = findPartsDirs(dir)
  return { app, blocks, parts }
}

/** Choose the target release tag for vendored blocks. */
export function targetTagForBlocks({ toTag = '', kitRoot = KIT } = {}) {
  const explicit = toTag || process.env.SISO_BLOCKS_TAG || ''
  if (explicit) return explicit
  const relFile = join(kitRoot, 'RELEASE.json')
  if (existsSync(relFile)) {
    const tag = JSON.parse(readFileSync(relFile, 'utf8')).tag
    if (TAG_RE.test(tag ?? '')) return tag
  }
  if (process.env.SISO_BLOCKS_FROM && existsSync(process.env.SISO_BLOCKS_FROM)) {
    const tags = readdirSync(process.env.SISO_BLOCKS_FROM)
      .filter((name) => TAG_RE.test(name))
      .sort((a, b) => cmpTag(parseTag(b), parseTag(a)))
    if (tags[0]) return tags[0]
  }
  const newest = process.env.SISO_BLOCKS_FROM ? null : newestRelease()
  if (newest) return newest
  throw new Error('pass --to vX.Y.Z for the released blocks: which release is the newest could not be asked (sign in with gh, or set SISO_BLOCKS_TOKEN)')
}

/** The release the vendored blocks are on now, or nothing. */
function pinnedTag(folder) {
  const read = (file) => (existsSync(join(folder, file)) ? JSON.parse(readFileSync(join(folder, file), 'utf8')) : null)
  const tag = read('blocks.json')?.release ?? read('blocks/RELEASE.json')?.tag ?? read('siso-blocks.json')?.release
  return TAG_RE.test(tag ?? '') ? tag : ''
}

/** A kit older than what stands there would take newer work away without a word. Only an asked-for release may do that. */
function notBackwards(what, from, to) {
  if (TAG_RE.test(from ?? '') && TAG_RE.test(to ?? '') && cmpTag(parseTag(to), parseTag(from)) < 0) {
    throw new Error(`${what} is on ${from} and this kit is ${to}, which is older. Take the newest kit first${what === 'blocks' ? `, or ask for that release with --to ${to}` : ''}`)
  }
}

function prefixPath(sub, p) {
  return sub === '.' ? p : `${sub}/${p}`
}

/** Every file path in `folder` that an update of `found` kinds could read, modify, add or remove. */
function managedPaths(folder, found, adoptDefaults = false) {
  const paths = new Set([
    'package.json', 'package-lock.json', '.gitignore',
    '.os-kit.json', 'siso-blocks.json', 'blocks.json',
    'blocks/RELEASE.json', 'blocks/LOCK.json', 'blocks/CONFLICTS.md',
  ])
  for (const name of readdirSync(folder)) {
    if (/^\.[a-z]+-os\.json$/.test(name)) paths.add(name)
  }
  if (found.app) {
    const lock = readLock(folder)
    if (adoptDefaults) for (const c of legacyConnectors(folder, lock)) if (c.known) for (const path of c.files) paths.add(path)
    for (const p of Object.keys(lock?.files ?? {})) paths.add(p)
    for (const p of Object.keys(laid(folder))) paths.add(p)
    walkUnder(folder, WAITS, paths)
  }
  if (found.blocks) {
    walkUnder(folder, 'blocks', paths)
    if (existsSync(join(folder, 'package-lock.json'))) {
      try {
        const lock = JSON.parse(readFileSync(join(folder, 'package-lock.json'), 'utf8'))
        for (const ws of Object.keys(lock.packages ?? {})) {
          if (ws && !ws.startsWith('node_modules/') && !ws.includes('/node_modules/')) paths.add(`${ws}/package.json`)
        }
      } catch { /* ignore */ }
    }
  }
  for (const sub of found.parts) walkUnder(folder, sub, paths, SKIP_SCAN)
  return paths
}

function captureSnapshot(folder, paths, blobDir) {
  mkdirSync(blobDir, { recursive: true })
  const map = new Map()
  let idx = 0
  for (const p of [...paths].sort()) {
    const abs = join(folder, p)
    if (!existsSync(abs)) continue
    const st = statSync(abs)
    if (!st.isFile()) continue
    const bytes = readFileSync(abs)
    const blob = String(idx++)
    writeFileSync(join(blobDir, blob), bytes)
    map.set(p, { sha256: sha256(bytes), mode: st.mode & 0o7777, blob })
  }
  return map
}

function saveBackup(folder, beforeSnap, stageBlobs, afterPaths, { kinds, dbStepAdded }) {
  const changes = []
  const all = new Set([...beforeSnap.keys(), ...afterPaths])
  const keptBlobs = []
  for (const p of [...all].sort()) {
    const prev = beforeSnap.get(p) ?? null
    const curBytes = bytesAt(folder, p)
    const curSha = curBytes ? sha256(curBytes) : null
    const mode = curBytes ? statSync(join(folder, p)).mode & 0o7777 : null
    if (prev && curSha === prev.sha256 && mode === prev.mode) continue
    if (!prev && !curBytes) continue
    if (prev) {
      const blobId = String(keptBlobs.length)
      keptBlobs.push([prev.blob, blobId])
      changes.push({
        path: p,
        before: { exists: true, sha256: prev.sha256, mode: prev.mode, blob: blobId },
        after: curBytes ? { exists: true, sha256: curSha, mode } : { exists: false },
      })
    } else {
      changes.push({
        path: p,
        before: { exists: false },
        after: { exists: true, sha256: curSha, mode },
      })
    }
  }
  if (!changes.length) return false
  const backRoot = join(folder, BACK_DIR)
  const blobsOut = join(backRoot, 'blobs')
  rmSync(backRoot, { recursive: true, force: true })
  mkdirSync(blobsOut, { recursive: true })
  for (const [srcBlob, dstBlob] of keptBlobs) {
    writeFileSync(join(blobsOut, dstBlob), readFileSync(join(stageBlobs, srcBlob)))
  }
  writeFileSync(join(backRoot, '.gitignore'), '*\n')
  writeFileSync(join(backRoot, 'manifest.json'), `${JSON.stringify({ at: new Date().toISOString(), kinds, dbStepAdded, changes }, null, 2)}\n`)
  return true
}

/** An update that stopped halfway leaves nothing half done: every file is again what it was. */
function putBack(folder, beforeSnap, stageBlobs, afterPaths) {
  for (const [p, prev] of beforeSnap) {
    const cur = bytesAt(folder, p)
    if (cur && sha256(cur) === prev.sha256) {
      if ((statSync(join(folder, p)).mode & 0o7777) !== prev.mode) chmodSync(join(folder, p), prev.mode)
      continue
    }
    mkdirSync(dirname(join(folder, p)), { recursive: true })
    restoreFile(join(folder, p), readFileSync(join(stageBlobs, prev.blob)), prev.mode)
  }
  for (const p of afterPaths) if (!beforeSnap.has(p) && existsSync(join(folder, p))) removeWithEmptyFolders(folder, p)
}

// writeFileSync's mode only affects new files, and even then is filtered by umask.
function restoreFile(path, bytes, mode) {
  writeFileSync(path, bytes, { mode: 0o600 })
  chmodSync(path, mode)
}

function removeWithEmptyFolders(folder, path) {
  const abs = join(folder, path)
  rmSync(abs, { force: true })
  for (let cur = dirname(abs); cur.startsWith(folder + sep) && existsSync(cur) && !readdirSync(cur).length; cur = dirname(cur)) rmdirSync(cur)
}

// Always this kit's own tool: the one a client has may be from before it could look first or answer in JSON.
function runVendorBlocks(folder, { look = false, toTag = '', kitRoot = KIT } = {}) {
  const tag = targetTagForBlocks({ toTag, kitRoot })
  if (!toTag) notBackwards('blocks', pinnedTag(folder), tag)
  const args = [VENDOR, 'upgrade', tag, '--root', folder, '--json', ...(look ? ['--look'] : [])]
  const r = spawnSync(process.execPath, args, { encoding: 'utf8', env: process.env })
  const lastJson = r.stdout.trim().split('\n').reverse().find((line) => line.startsWith('{'))
  if (!lastJson) throw new Error((r.stderr || r.stdout || `vendor.mjs exited ${r.status}`).trim())
  const data = JSON.parse(lastJson)
  if (r.status !== 0 && r.status !== 3) throw new Error(data.lockErr || (r.stderr || r.stdout).trim())
  return data
}

/** Run updates for every kind detected in `folder`, saving a rollback snapshot unless `--look` is set. */
export function runUpdate(folder, options) {
  const update = stagedUpdate(folder, options)
  const first = update.next()
  return first.done ? first.value : update.next().value
}

// Copying the kit is synchronous. Give the CLI a chance to receive a pending Ctrl+C
// while the old snapshot and the previous undo copy are both still available.
async function updateFromTerminal(folder, options) {
  let stopped = false
  const stop = () => { stopped = true }
  process.on('SIGINT', stop)
  process.on('SIGTERM', stop)
  try {
    const update = stagedUpdate(folder, options)
    const first = update.next()
    if (first.done) return first.value
    await setImmediate()
    await setImmediate()
    if (stopped) update.throw(new Error('Update stopped.'))
    return update.next().value
  } finally {
    process.off('SIGINT', stop)
    process.off('SIGTERM', stop)
  }
}

function* stagedUpdate(folder, { adoptDefaults = false, adoptStart = false, recordKit = false, look = false, toTag = '', takeAll = false, kitRoot = KIT } = {}) {
  const dir = resolve(folder)
  const found = detectKinds(dir, { takeAll })
  if (!found.app && !found.blocks && !found.parts.length) {
    throw new Error(`nothing from the kit found in ${dir} (looked for .os-kit.json, siso-blocks.json, blocks.json, .siso-parts.json)`)
  }
  if (recordKit && !found.app) {
    throw new Error(`--record-kit requires an app with .os-kit.json in ${dir}`)
  }
  const kitTag = versionOf(kitRoot)
  if (found.app && !recordKit) { const lock = readLock(dir); notBackwards('the app', lock?.pending ?? lock?.kit, kitTag) }
  if (!recordKit) for (const sub of found.parts) notBackwards(`the folder of parts ${sub}`, readPartsLock(sub === '.' ? dir : join(dir, sub))?.kit, kitTag)
  const stage = look ? null : mkdtempSync(join(tmpdir(), 'siso-update-snap-'))
  const beforeSnap = stage ? captureSnapshot(dir, managedPaths(dir, found, adoptDefaults), join(stage, 'blobs')) : null
  try {
    const kinds = []
    const replaced = [], merged = [], clashes = [], leftAlone = [], homed = [], moved = [], settings = []
    let packagesChanged = false, lockFiles = [], dbStepAdded = null, unknownKit = null, recordedKit = null
    const packageChanges = [], scriptsChanged = [], open = [], previousOpen = [], notices = [], retired = []

    if (found.app) {
      const res = updateOs(dir, { look, takeAll, metaDir: kitRoot, adoptDefaults, adoptStart, recordKit, quiet: true })
      notices.push(...res.notices)
      retired.push(...res.retire)
      unknownKit = res.unknownKit ?? null
      recordedKit = res.recordedKit ?? null
      const rep = [...res.plan.add, ...res.plan.take, ...res.plan.drop]
      const cls = [...res.plan.both, ...res.plan.blind].map((p) => `${p} (${WAITS}/${p})`)
      const left = [...res.plan.keep, ...res.plan.left]
      kinds.push({ kind: 'app', label: 'app', from: res.from ?? 'before', to: res.to, replaced: rep, merged: res.plan.merged, clashes: cls, leftAlone: left, homed: res.plan.homed ?? [], moved: res.moved ?? [] })
      replaced.push(...rep)
      merged.push(...res.plan.merged)
      clashes.push(...cls)
      leftAlone.push(...left)
      homed.push(...(res.plan.homed ?? []))
      moved.push(...(res.moved ?? []))
      open.push(...res.open)
      previousOpen.push(...res.previousOpen)
      packageChanges.push(...res.packageChanges)
      scriptsChanged.push(...res.scriptsChanged)
      dbStepAdded = res.dbStepAdded
      if (res.packages) packagesChanged = true
    }

    if (found.blocks && !recordKit) {
      const res = runVendorBlocks(dir, { look, toTag, kitRoot })
      const cls = res.clashes.map((p) => `${p} (see blocks/CONFLICTS.md)`)
      kinds.push({ kind: 'blocks', label: 'blocks', from: res.from, to: res.to, replaced: res.replaced, merged: res.merged, clashes: cls, leftAlone: res.kept, homed: res.homed, moved: res.moved, settings: res.settings })
      replaced.push(...res.replaced)
      merged.push(...res.merged)
      clashes.push(...cls)
      leftAlone.push(...res.kept)
      homed.push(...res.homed)
      moved.push(...res.moved)
      settings.push(...(res.settings ?? []))
      lockFiles = res.lockFiles ?? []
    }

    if (!recordKit) for (const sub of found.parts) {
      const partDir = sub === '.' ? dir : join(dir, sub)
      const res = updateParts(partDir, { look, kitRoot })
      const rep = [...res.plan.add, ...res.plan.take, ...res.plan.drop].map((p) => prefixPath(sub, p))
      const mrg = res.plan.merged.map((p) => prefixPath(sub, p))
      const cls = [...res.plan.both, ...res.plan.blind].map((p) => `${prefixPath(sub, p)} (${prefixPath(sub, `${p}${CLASH_SUFFIX}`)})`)
      const left = [...res.plan.keep, ...res.plan.left].map((p) => prefixPath(sub, p))
      const hmd = (res.plan.homed ?? []).map((p) => prefixPath(sub, p))
      kinds.push({ kind: 'parts', label: sub === '.' ? 'parts' : `parts (${sub})`, from: res.from, to: res.to, replaced: rep, merged: mrg, clashes: cls, leftAlone: left, homed: hmd, moved: res.moved ?? [] })
      replaced.push(...rep)
      merged.push(...mrg)
      clashes.push(...cls)
      leftAlone.push(...left)
      homed.push(...hmd)
      moved.push(...(res.moved ?? []))
    }

    let backupSaved = false
    if (stage && beforeSnap) {
      const afterFound = detectKinds(dir, { takeAll })
      const afterPaths = managedPaths(dir, afterFound)
      yield
      backupSaved = saveBackup(dir, beforeSnap, join(stage, 'blobs'), afterPaths, { kinds: kinds.map((k) => k.label), dbStepAdded })
    }

    const uniqueMoved = [...new Set(moved)]
    const near = relative(process.cwd(), dir) || '.'
    const nextSteps = []
    if (recordKit) {
      if (look && unknownKit?.status === 'found') nextSteps.push(`run without --look to record: ${self()} ${near} --record-kit`)
      else if (recordedKit) {
        nextSteps.push(`preview the update next: ${self()} ${near} --look`)
        if (backupSaved) nextSteps.push(`to undo this change: ${self()} ${near} --back`)
      }
    } else if (look) {
      const options = [toTag && '--to ' + toTag, takeAll && '--take-all', adoptDefaults && '--adopt-defaults', adoptStart && '--adopt-start'].filter(Boolean)
      if (unknownKit?.status === 'found') nextSteps.push(`to record the matched starting kit first: ${self()} ${near} --record-kit`)
      if (retired.length || previousOpen.length || packagesChanged || scriptsChanged.length || replaced.length || merged.length || clashes.length) nextSteps.push(`run without --look to apply: ${[self(), near, ...options].join(' ')}`)
    } else {
      if (found.app && kinds[0].clashes.length) nextSteps.push("we kept your version where both sides changed a file. Ask your agent to compare it with the copy in .os-kit-new/ and remove that copy once you decide what to keep. Then run the update again to confirm the release")
      if (kinds.some(k => k.kind !== 'app' && k.clashes.length)) nextSteps.push('settle each clash listed above, then remove its clash file')
      if (found.app && (retired.length || scriptsChanged.length || replaced.length || merged.length || packagesChanged)) nextSteps.push(`cd ${near} && ${packagesChanged ? 'npm install && ' : ''}npm run build`)
      if (found.blocks && (replaced.length || merged.length || clashes.length)) {
        nextSteps.push(clashes.length ? 'after settling blocks/CONFLICTS.md, run: node blocks/host/bin/vendor.mjs lock' : `review and commit blocks${lockFiles.length ? ` and ${lockFiles.join(', ')}` : ''}`)
      }
      if (found.parts.length && !found.app && (replaced.length || merged.length)) nextSteps.push('run your build and tests')
      if (backupSaved) nextSteps.push(`to undo this update: ${self()} ${near} --back`)
    }

    return {
      folder: dir,
      look,
      kinds,
      replaced,
      merged,
      clashes,
      leftAlone,
      homed,
      moved: uniqueMoved,
      settings,
      packagesChanged,
      packageChanges,
      scriptsChanged,
      open,
      previousOpen,
      notices,
      retired,
      dbStepAdded,
      unknownKit,
      recordedKit,
      recordKit,
      backupSaved,
      nextSteps,
    }
  } catch (wrong) {
    if (stage && beforeSnap) {
      putBack(dir, beforeSnap, join(stage, 'blobs'), managedPaths(dir, found))
      wrong.message = `${wrong.message}\nNothing was changed: every file is as it was before.`
    }
    throw wrong
  } finally {
    if (stage) rmSync(stage, { recursive: true, force: true })
  }
}

/** Restore files and locks to how they were before the last update. Files changed since stop it, unless `over`: then each is kept beside itself first. */
export function rollbackUpdate(folder, { over = false } = {}) {
  const dir = resolve(folder)
  const backRoot = join(dir, BACK_DIR)
  const manifestPath = join(backRoot, 'manifest.json')
  if (!existsSync(manifestPath)) {
    throw new Error(`nothing to go back to in ${dir} (no previous update saved)`)
  }
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
  const dirty = [], beside = []
  for (const entry of manifest.changes ?? []) {
    const cur = bytesAt(dir, entry.path)
    if (entry.after.exists) {
      if (!cur || sha256(cur) !== entry.after.sha256 || (entry.after.mode != null && (statSync(join(dir, entry.path)).mode & 0o7777) !== entry.after.mode)) dirty.push(entry.path)
    } else if (cur) {
      dirty.push(entry.path)
    }
  }
  if (dirty.length && !over) {
    return { ok: false, folder: dir, dirty, restored: [], removed: [], dbStepAdded: manifest.dbStepAdded ?? null }
  }
  for (const path of dirty) {
    const cur = bytesAt(dir, path)
    if (!cur) continue
    let name = `${path}${SINCE_SUFFIX}`
    for (let n = 2; existsSync(join(dir, name)); n += 1) name = `${path}${SINCE_SUFFIX}-${n}`
    restoreFile(join(dir, name), cur, statSync(join(dir, path)).mode & 0o7777)
    beside.push(name)
  }
  const restored = [], removed = []
  for (const entry of manifest.changes ?? []) {
    const abs = join(dir, entry.path)
    if (entry.before.exists) {
      mkdirSync(dirname(abs), { recursive: true })
      const bytes = readFileSync(join(backRoot, 'blobs', entry.before.blob))
      restoreFile(abs, bytes, entry.before.mode)
      restored.push(entry.path)
    } else {
      removeWithEmptyFolders(dir, entry.path)
      removed.push(entry.path)
    }
  }
  rmSync(backRoot, { recursive: true, force: true })
  return { ok: true, folder: dir, dirty: [], beside, restored, removed, packages: restored.some((p) => /(?:^|\/)package(?:-lock)?\.json$/.test(p)), dbStepAdded: manifest.dbStepAdded ?? null }
}

export function formatSummary(result) {
  const name = basename(result.folder)
  if (result.recordKit) {
    return [
      result.recordedKit
        ? `${name}: recorded starting kit ${result.recordedKit} in .os-kit.json.`
        : result.look && result.unknownKit?.status === 'found'
          ? `${name}: would record starting kit ${result.unknownKit.kit} in .os-kit.json.`
          : `${name}: starting kit unchanged.`,
      ...(result.notices ?? []),
      result.nextSteps.length ? `  what to run now: ${result.nextSteps.join('; ')}` : '',
    ].filter(Boolean).join('\n')
  }
  const list = (items) => items.slice(0, 12).map((one) => `\n    ${one}`).join('') + (items.length > 12 ? `\n    and ${items.length - 12} more` : '')
  const header = result.kinds.map((k) => `${k.label} (${k.from} to ${k.to})`).join(', ')
  const active = result.replaced.length + result.merged.length + result.clashes.length
  if (!active && !result.notices?.length && !result.previousOpen?.length && !result.packagesChanged && !result.scriptsChanged?.length && !result.dbStepAdded && !result.moved.length && !result.settings.length) {
    return `${name} is already up to date (${header}).\n  left alone: ${result.leftAlone.length}`
  }
  return [
    `${name}: ${result.open?.length ? (result.look ? 'would leave an incomplete update for' : 'incomplete update for') : result.look ? 'would update' : 'updated'} ${header}`,
    `  replaced: ${result.replaced.length}${result.replaced.length ? list(result.replaced) : ''}`,
    `  merged: ${result.merged.length}${result.merged.length ? list(result.merged) : ''}`,
    `  clashes to settle: ${result.clashes.length}${result.clashes.length ? list(result.clashes) : ''}`,
    `  left alone: ${result.leftAlone.length}${result.leftAlone.length ? list(result.leftAlone) : ''}`,
    ...(result.notices ?? []),
    result.open?.length ? '  incomplete update: the target applies except for these files. Release on hold.' + list(result.open) : '',
    result.look && result.previousOpen?.length && !result.open.length ? '  release on hold until you apply the resolutions: ' + result.previousOpen.join(', ') : '',
    result.packageChanges?.length ? '  packages to install: ' + result.packageChanges.join(', ') : '',
    result.scriptsChanged?.length ? '  commands changed: ' + result.scriptsChanged.join(', ') : '',
    result.homed.length ? `  already in the newest kit: ${result.homed.length}${list(result.homed)}` : '',
    result.settings.length ? `  changed defaults: ${result.settings.length}${list(result.settings)}` : '',
    result.moved.length ? `  for your own code to answer: ${result.moved.length}${list(result.moved)}` : '',
    result.dbStepAdded ? `  database: this update brings ${result.dbStepAdded.to - result.dbStepAdded.from} new step(s) (step ${result.dbStepAdded.from} to ${result.dbStepAdded.to}). The database has its own way back. Before undoing the code, stop the server. If you started this version, run npm start back with the copy from just before this update` : '',
    result.nextSteps.length ? `  what to run now: ${result.nextSteps.join('; ')}` : '',
  ].filter(Boolean).join('\n')
}

export function formatRollback(res) {
  const name = basename(res.folder)
  const list = (items) => items.slice(0, 20).map((one) => `\n    ${one}`).join('') + (items.length > 20 ? `\n    and ${items.length - 20} more` : '')
  if (!res.ok) {
    return [
      `${name}: cannot go back because ${res.dirty.length} file(s) changed since the last update:${list(res.dirty)}`,
      `  what to run now: the same with --over. It goes back all the same, and keeps each of those files as it is now beside itself, as <file>${SINCE_SUFFIX}`,
    ].join('\n')
  }
  return [
    `${name}: put back as before the last update (${res.restored.length} file(s) restored, ${res.removed.length} new file(s) removed).`,
    res.beside.length ? `  changed since the update, kept beside: ${res.beside.length}${list(res.beside)}` : '',
    res.packages ? '  what to run now: npm install, then your build' : '',
    res.dbStepAdded ? `  database: the update brought a new database step (step ${res.dbStepAdded.from} to ${res.dbStepAdded.to}). If the database was upgraded, restore its pre-update copy before starting the old version. With the newer build still in place, run npm start back followed by the path to that copy` : '',
  ].filter(Boolean).join('\n')
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const args = process.argv.slice(2)
  const flag = (name) => args.includes(name) && Boolean(args.splice(args.indexOf(name), 1))
  const valueOf = (name) => { const i = args.indexOf(name); return i < 0 ? '' : args.splice(i, 2)[1] ?? '' }
  const help = flag('--help'), look = flag('--look'), back = flag('--back'), over = flag('--over'), takeAll = flag('--take-all'), asJson = flag('--json')
  const adoptDefaults = flag('--adopt-defaults'), adoptStart = flag('--adopt-start'), recordKit = flag('--record-kit')
  const toTag = valueOf('--to')
  const wrong = args.find((a) => a.startsWith('--'))
  const target = args.find((a) => !a.startsWith('--'))
  if (help || wrong || !target || (back && (look || adoptDefaults || adoptStart || recordKit)) || (over && !back)) {
    console.log(`${wrong ? `no such option: ${wrong}\n` : ''}usage: node bos/bin/update.mjs <their folder> [--look | --back [--over]] [--to <tag>] [--take-all] [--adopt-defaults] [--adopt-start] [--record-kit] [--json]`)
    process.exit(help ? 0 : 1)
  }
  try {
    if (back) {
      const res = rollbackUpdate(target, { over })
      if (asJson) console.log(JSON.stringify(res))
      else if (res.ok) console.log(formatRollback(res))
      else console.error(formatRollback(res))
      process.exitCode = res.ok ? 0 : 1
    } else {
      const res = await updateFromTerminal(target, { look, toTag, takeAll, adoptDefaults, adoptStart, recordKit })
      if (asJson) console.log(JSON.stringify(res))
      else console.log(formatSummary(res))
      process.exitCode = !look && res.clashes.length ? 3 : 0
    }
  } catch (err) {
    console.error(`update: ${err.message}`)
    process.exitCode = 1
  }
}
