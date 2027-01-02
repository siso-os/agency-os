#!/usr/bin/env node
// origin: siso build. Agency OS has a core, which every business runs, and packs, which are what one kind of business has besides. A core that imports a pack
// cannot be given out without it. This counts those imports, and how many modules hang in one ring of imports, and lets neither grow.
//
//   node bin/pack-boundary-ratchet.mjs              the counts, and where the most of them are
//   node bin/pack-boundary-ratchet.mjs --json       the same for a program, with every import
//   node bin/pack-boundary-ratchet.mjs --check      fails when one is over pack-boundary-baseline.json; says when the baseline can come down
//   node bin/pack-boundary-ratchet.mjs --ratchet    brings the baseline down to what is there. It never goes up by itself
//
// What is counted. A module is a folder of bos/workspace/src; a folder or file of bos/workspace/packages is one too, and a pack unless the baseline says
// `sdk` or `foundation`. `core` in the baseline names the folders of the core, and every other one is a pack, also a new one. Files that stand in src/
// itself are the lists the app is put together from: naming modules is their work, so they are on neither side. Tests are left out.
// An import that is only a type disappears when the app is built. It is counted by itself, and a ring is made of the others.
import { existsSync, readFileSync, readdirSync, realpathSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const SELF = fileURLToPath(import.meta.url)
export const WORKSPACE = resolve(dirname(SELF), '../bos/workspace')
export const BASELINE = join(dirname(SELF), 'pack-boundary-baseline.json')
/** The counts that may only go down. */
export const COUNTS = ['corePackImports', 'corePackTypeImports', 'largestCycle', 'modulesInCycles']
const slashed = (path) => path.split(sep).join('/')
const CODE = /\.(?:ts|tsx|mts|js|mjs)$/, LEFT_OUT = /\.(?:test|spec)\.[cm]?[jt]sx?$|\.d\.m?ts$/

function walk(folder, out = []) {
  if (!existsSync(folder)) return out
  for (const one of readdirSync(folder, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
    if (one.name.startsWith('.') || ['node_modules', 'dist', 'unit-notes', 'test'].includes(one.name)) continue
    const at = join(folder, one.name)
    if (one.isDirectory()) walk(at, out)
    else if (CODE.test(one.name) && !LEFT_OUT.test(one.name)) out.push(at)
  }
  return out
}

// Strings are matched first and kept, so the `/*` in a glob like '../../own/*/server.ts' opens no comment.
const bare = (text) => text.replace(/'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, (one) => (one[0] === '/' ? ' ' : one))
const STATIC = /(?:^|[;}\n])[ \t]*(?:import|export)\b(?:[ \t]*(type)\b(?!\s*(?:,|from\b)))?((?:\s*[\w$]+\s*,?)?\s*(?:\{[^}]*\}|\*(?:\s*as\s+[\w$]+)?)?\s*\bfrom\s*|\s*)(['"])([^'"\n]+)\3/g
const LATE = /\bimport\s*\(\s*(['"])([^'"\n]+)\1/g
/** Every import of a file: where from, and whether only a type is wanted. `typeof import('…')` and `import('…').Name` are types as well. */
export function importsOf(text) {
  const code = bare(text), out = []
  for (const [, type, middle, , from] of code.matchAll(STATIC)) {
    const names = /^\s*\{([^}]*)\}\s*from\s*$/.exec(middle ?? '')?.[1].split(',').map((one) => one.trim()).filter(Boolean)
    out.push({ from, type: !!type || (!!names?.length && names.every((one) => one.startsWith('type '))) })
  }
  for (const match of code.matchAll(LATE)) {
    const before = code.slice(Math.max(0, match.index - 12), match.index), after = code.slice(match.index + match[0].length)
    out.push({ from: match[2], type: /\btypeof\s*$/.test(before) || (/^\s*\)\s*\.\s*(?!then\b|catch\b|finally\b)[A-Za-z_$]/.test(after) && !/\bawait\s*$/.test(before)) })
  }
  return out
}

/** The modules that reach each other in a circle, the largest circle first (Tarjan). */
export function rings(modules, edges) {
  const to = new Map([...modules].sort().map((one) => [one, new Set()]))
  for (const [a, b] of edges) if (to.has(a) && to.has(b)) to.get(a).add(b)
  let n = 0
  const index = new Map(), low = new Map(), stack = [], on = new Set(), out = []
  const go = (one) => {
    index.set(one, n); low.set(one, n++); stack.push(one); on.add(one)
    for (const next of to.get(one)) {
      if (!index.has(next)) { go(next); low.set(one, Math.min(low.get(one), low.get(next))) }
      else if (on.has(next)) low.set(one, Math.min(low.get(one), index.get(next)))
    }
    if (low.get(one) !== index.get(one)) return
    const ring = []
    for (let last; last !== one;) { last = stack.pop(); on.delete(last); ring.push(last) }
    if (ring.length > 1) out.push(ring.sort())
  }
  for (const one of to.keys()) if (!index.has(one)) go(one)
  return out.sort((a, b) => b.length - a.length || (a[0] < b[0] ? -1 : 1))
}

/** Every import there is, by the file that has it. The counts decide; this only lets a failure name the new ones. */
const knownOf = (crossings) => { const out = {}; for (const { file, to } of crossings) (out[file] ??= new Set()).add(to); return Object.fromEntries(Object.entries(out).sort(([a], [b]) => (a < b ? -1 : 1)).map(([file, all]) => [file, [...all].sort().join(' ')])) }

export function measure(workspace, core) {
  const src = join(workspace, 'src'), packages = join(workspace, 'packages'), files = [...walk(src), ...walk(packages)], there = new Set(files), inCore = new Set(core)
  const moduleOf = (file) => {
    const [first, ...rest] = slashed(relative(src, file)).split('/')
    if (first !== '..') return rest.length ? first : null
    return `packages/${slashed(relative(packages, file)).split('/')[0].replace(/\.[^.]+$/, '')}`
  }
  const modules = new Set(files.map(moduleOf).filter(Boolean)), missing = core.filter((one) => !modules.has(one)), crossings = [], edges = []
  for (const file of files) {
    const a = moduleOf(file)
    if (!a) continue
    for (const { from, type } of importsOf(readFileSync(file, 'utf8'))) {
      if (!from.startsWith('.')) continue
      const path = resolve(dirname(file), from.replace(/[?#].*$/, '')), target = [path, `${path}.ts`, `${path}.tsx`, join(path, 'index.ts')].find((one) => there.has(one))
      const b = target && moduleOf(target)
      if (!b || b === a) continue
      if (!type) edges.push([a, b])
      if (inCore.has(a) && !inCore.has(b)) crossings.push({ file: slashed(relative(workspace, file)), to: slashed(relative(workspace, target)), core: a, pack: b, type })
    }
  }
  // Packages stand beside the modules. The ring is the one among the modules of src/.
  const own = [...modules].filter((one) => !one.startsWith('packages/')), cycles = rings(own, edges), byCore = {}
  for (const { core: one, type } of crossings) if (!type) byCore[one] = (byCore[one] ?? 0) + 1
  return {
    modules: own.length, missing, crossings, cycles,
    counts: { corePackImports: crossings.filter((one) => !one.type).length, corePackTypeImports: crossings.filter((one) => one.type).length, largestCycle: cycles[0]?.length ?? 0, modulesInCycles: cycles.flat().length },
    byCore: Object.fromEntries(Object.entries(byCore).sort(([a], [b]) => (a < b ? -1 : 1))),
    known: knownOf(crossings),
  }
}

/** What is over the baseline, and what is under it. A core folder has a count of its own, so an import cannot be paid for by one taken out elsewhere. */
export function compare(found, baseline) {
  const over = [], under = [], look = (name, now, was) => { if (now > was) over.push({ name, now, was }); else if (now < was) under.push({ name, now, was }) }
  for (const name of COUNTS) look(name, found.counts[name], baseline.counts[name])
  for (const one of new Set([...Object.keys(baseline.byCore), ...Object.keys(found.byCore)])) look(`byCore.${one}`, found.byCore[one] ?? 0, baseline.byCore[one] ?? 0)
  return { ok: !over.length && !found.missing.length, over, under, missing: found.missing }
}

export function main(args, { workspace = WORKSPACE, baselineFile = BASELINE, say = console.log } = {}) {
  const baseline = JSON.parse(readFileSync(baselineFile, 'utf8')), found = measure(workspace, baseline.core)
  if (args.includes('--json')) { say(JSON.stringify(found, null, 2)); return 0 }
  const { ok, over, under, missing } = compare(found, baseline), { counts } = found
  const line = `${counts.corePackImports} imports from core to pack (${counts.corePackTypeImports} more of types only), and ${counts.largestCycle} of ${found.modules} modules in one ring`
  if (args.includes('--check') || args.includes('--ratchet')) {
    for (const one of missing) say(`pack boundary: the baseline calls ${one} core, and there is no such module`)
    for (const { name, now, was } of over) say(`pack boundary: ${name} went up, ${was} -> ${now}`)
    if (over.length) for (const { file, to, type } of found.crossings) if (!(baseline.known[file] ?? '').split(' ').includes(to)) say(`  new: ${file} imports ${type ? 'a type of ' : ''}${to}`)
    if (!ok) { say('Let the pack declare what it brings (`@agency-os/sdk`, bos/workspace/packages/sdk/README.md), and let the core look it up. `--json` lists every import.'); return 1 }
    if (args.includes('--ratchet')) {
      if (!under.length) { say(`pack boundary: nothing to bring down. ${line}`); return 0 }
      writeFileSync(baselineFile, `${JSON.stringify({ ...baseline, counts, byCore: found.byCore, known: found.known }, null, 2)}\n`)
      say(`pack boundary: brought down ${under.map(({ name, now, was }) => `${name} ${was} -> ${now}`).join(', ')}`)
      return 0
    }
    say(`pack boundary: ${line}`)
    if (under.length) say(`It is less than the baseline allows (${under.map(({ name, now, was }) => `${name} ${was} -> ${now}`).join(', ')}). Keep it: node bin/pack-boundary-ratchet.mjs --ratchet`)
    return 0
  }
  say(line)
  for (const [one, n] of Object.entries(found.byCore).sort(([, a], [, b]) => b - a)) say(`  ${String(n).padStart(4)}  ${one}`)
  return 0
}
if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(SELF)) process.exitCode = main(process.argv.slice(2))
