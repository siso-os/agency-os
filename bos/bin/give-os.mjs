#!/usr/bin/env node
// Gives back what an app made better in the kit's own files, so that every business gets it with its next update.
//   node bos/bin/give-os.mjs ../quay --look               what it changed in the kit's files, and which of it can go back
//   node bos/bin/give-os.mjs ../quay --into ../siso       lays all of that over the kit in that checkout, line by line, and prints how to commit it
//   node bos/bin/give-os.mjs ../quay src/home/home.tsx --into ../siso       only these files or folders
// What is in `own/` and what the business opened with stays with the business. A file goes back only when nothing that was written into it
// names the business or anybody, holds a key, or is somebody's data; one that does is named, with the line, and nothing of it is copied.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { asksFor, namesOf, staysFor } from '../../host/bin/leak-guard.mjs'
import { loadDictionary } from '../../host/bin/tenant-words.mjs'
import { guideIn, STAMPED } from './agent-kit.mjs'
import { LIBRARY, filesIn, hash, readLock } from './laid.mjs'
import { bytesAt, homeOf, isOpen, layTogether, olderKit, startOf } from './three.mjs'

export { staysFor }

const KIT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
/** Where the kit lies in the repository it is kept in. Whoever runs this from a copy without git says it. */
const placeOf = () => { if (process.env.KIT_AT) return process.env.KIT_AT; const { status, stdout } = spawnSync('git', ['-C', KIT, 'rev-parse', '--show-prefix'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); return status === 0 ? stdout.trim().replace(/\/$/, '') : '' }

/** What an app changed in the kit's files: what can go back, and what stays with the reason. */
export function changesIn(folder, { only = [], beside }) {
  const lock = readLock(folder); if (!lock) throw new Error(`${folder} has no list of what the kit laid down there. Only an app made with \`new\` gives back; run an update with --take-all first if it is an old one`)
  const kitted = !lock.only && existsSync(join(folder, STAMPED)), older = olderKit({ folder, lock, beside, kit: KIT, dress: (made) => { if (kitted) guideIn(made) } })
  const words = loadDictionary(undefined, { words: namesOf(lock.name) })
  const wanted = (path) => !only.length || only.some((one) => path === one || path.startsWith(`${one.replace(/\/$/, '')}/`)), give = new Map(), stays = [], gone = [], own = lock.only ? [] : filesIn(folder, join(folder, 'src')).filter((path) => !(path in lock.files) && !/^src\/(first\.ts|trade\.ts|main\.tsx|main\.css|vite\.d\.ts)$/.test(path)), taken = new Set()
  for (const path of Object.keys(lock.files).filter(wanted)) {
    const mine = bytesAt(folder, path); if (!mine) { gone.push(path); continue }
    if (hash(mine) === startOf(folder, lock, path)) continue
    const home = homeOf(path), was = home && older(path)
    const why = !home ? (/^packages\//.test(path) ? 'the pieces in packages/ are changed where .upstream-graft.json says they come from' : path.startsWith(LIBRARY) ? 'the Library is changed in packages/data-os, where it comes from' : 'it is written new for each app') : !was ? `the kit it was made with (${lock.kit}) is not in this repository, so nobody can tell your lines from ours` : staysFor(path, mine, was, words)
    if (why) stays.push([path, why]); else give.set(path, { home, mine, was })
  }
  // A file they added goes along when one that goes back asks for it.
  for (const todo = [...give.keys()]; todo.length;) for (const path of asksFor(todo[0], give.get(todo.shift()).mine)) {
    if (path in lock.files || give.has(path) || !existsSync(join(folder, path)) || path.startsWith('own/')) continue
    const home = homeOf(path), mine = bytesAt(folder, path), why = home ? staysFor(path, mine, null, words) : 'it is no file of the kit'; if (taken.has(path)) continue
    taken.add(path); if (why) stays.push([path, why]); else { give.set(path, { home, mine, was: null }); todo.push(path) }
  }
  // And what leans on something that stays, stays with it.
  for (let more = true; more;) { more = false; for (const [path, { mine }] of give) { const leans = asksFor(path, mine).find((one) => one.startsWith('own/') || (!(one in lock.files) && stays.some(([left]) => left === one))); if (leans) { give.delete(path); stays.push([path, `it asks for ${leans}, which stays here`]); more = true } } }
  return { give, stays, gone, extra: own.filter((path) => wanted(path) && !give.has(path) && !stays.some(([one]) => one === path)), unsettled: Object.keys(lock.open ?? {}).filter((path) => isOpen(folder, lock, path)) }
}
/** Lays it over the kit in `into`. Answers with each file's place there, and those where both changed the same lines. */
export function layOver(give, into, beside) {
  const kit = [join(into, placeOf()), into].find((one) => existsSync(join(one, 'bos/bin/new-os.mjs'))); if (!kit) throw new Error(`${into} holds no kit`)
  const laid = [], clash = [], had = [], refused = []
  for (const [path, { home, mine, was }] of give) {
    const today = bytesAt(kit, home), at = relative(into, join(kit, home))
    if (today?.equals(mine)) { had.push(at); continue }
    if (was && !today) { refused.push([path, 'the kit no longer has this file']); continue }
    if (!was && today) { refused.push([path, 'the kit has another file by that name: give yours a name of its own']); continue }
    const { bytes, clash: places } = was ? layTogether({ mine: today, was, next: mine, names: ['the kit today', 'when it was taken', 'given back'] }, beside) : { bytes: mine, clash: 0 }
    if (was && bytes.equals(today)) { had.push(at); continue }
    mkdirSync(dirname(join(kit, home)), { recursive: true }); writeFileSync(join(kit, home), bytes); laid.push(at); if (places) clash.push(at)
  }
  return { laid, clash, had, refused }
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const rest = process.argv.slice(2), at = rest.indexOf('--into'), into = at >= 0 ? rest.splice(at, 2)[1] : undefined, look = rest.includes('--look'), [given, ...only] = rest.filter((one) => one !== '--look'), wrong = [given, ...only].find((one) => one?.startsWith('--'))
  const beside = mkdtempSync(join(tmpdir(), 'give-os-'))
  try {
    if (!given || wrong || (!look && !into)) { console.log(`${wrong && wrong !== '--help' ? `no such option: ${wrong}\n` : ''}${readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(1, 7).map((line) => line.replace(/^\/\/ ?/, '').replace('node bos/bin/give-os.mjs', process.env.KIT_CALLED ? `${process.env.KIT_CALLED} give` : 'node bos/bin/give-os.mjs')).join('\n')}`); process.exitCode = wrong === '--help' ? 0 : 2 } else {
      const folder = resolve(given), { give, stays, gone, extra, unsettled } = changesIn(folder, { only: only.map((one) => (existsSync(join(folder, one)) ? one : relative(folder, resolve(one)))), beside })
      const { laid, clash, had, refused } = look ? { laid: [...give].map(([, { home }]) => join(placeOf(), home)), clash: [], had: [], refused: [] } : layOver(give, resolve(into), beside), list = (paths) => paths.map((one) => `\n    ${one}`).join(''), left = [...stays, ...refused]
      console.log([
        laid.length ? `${look ? 'Would go back' : `Laid over the kit in ${resolve(into)}`}: ${laid.length}${list(laid)}` : 'Nothing here goes back: no file of the kit was changed in a way every business could have.',
        had.length ? `  in the kit already: ${had.length}${list(had)}` : '',
        left.length ? `  stays here: ${left.length}${list(left.map(([path, why]) => `${path}: ${why}`))}` : '',
        extra.length ? `  new files nothing given asks for, so they stay: ${extra.length}${list(extra.slice(0, 12))}` : '',
        gone.length ? `  taken out here; the kit keeps them: ${gone.length}` : '',
        unsettled.length ? `  still open from the last update, so its newer lines may be missing: ${unsettled.length}${list(unsettled)}` : '',
        clash.length ? `The kit changed the same lines since. Settle the marked places in:${list(clash)}` : '',
        laid.length && !look ? `Read it, then:\n  cd ${resolve(into)} && git diff\n  git add --sparse -- ${laid.join(' ')}\n  git commit -m "Agency OS: <what is better, for any business>"\n  bin/land --prove && bin/land` : '',
      ].filter(Boolean).join('\n'))
      process.exitCode = laid.length ? (clash.length ? 3 : 0) : 4
    }
  } catch (error) { console.error(`give: ${error.message}`); process.exitCode = 1 } finally { rmSync(beside, { recursive: true, force: true }) }
}
