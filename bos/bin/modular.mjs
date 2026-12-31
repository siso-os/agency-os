#!/usr/bin/env node
// origin: siso build. Measures how modular Agency OS screens really are across bos/workspace/src:
//   1. crossModuleInsides:   pages/files importing another module's internal files (not its public door)
//   2. directTakenParts:     pages/files importing taken parts (@siso-blocks/ui, shelf, raw primitives) directly instead of through @siso-blocks/bos
//   3. hardcodedLook:        colours, sizes, fonts and shadows written by hand in pages instead of --sys-* tokens
//   4. duplicatedParts:      the same UI part built more than once (hand-rolled primitives + duplicate UI components)
//   5. mixedDataDecideDraw:  page files that mix reading data, deciding business rules, and drawing JSX in one file
//
// Usage:
//   node bos/bin/modular.mjs           prints counts and worst 20 of each
//   node bos/bin/modular.mjs --json    machine-readable report
//   node bos/bin/modular.mjs --check   fails when any count exceeds bos/bin/modular-ceilings.json
//   node bos/bin/modular.mjs --ratchet lowers ceilings when counts drop (never raises them)
import { existsSync, readFileSync, readdirSync, realpathSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const SELF = fileURLToPath(import.meta.url)
const KIT = resolve(dirname(SELF), '../..')
export const CEILINGS_FILE = join(dirname(SELF), 'modular-ceilings.json')

const slashed = (path) => path.split(sep).join('/')
const isTest = (rel) => /(?:^|\/)(?:__tests__|test)\/|\.(?:test|spec)\.[cm]?[jt]sx?$/.test(rel)

function walk(dir, out = []) {
  if (!existsSync(dir)) return out
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || entry.name === 'node_modules' || entry.name === 'dist' || entry.name === 'unit-notes') continue
    const full = join(dir, entry.name)
    if (entry.isDirectory()) walk(full, out)
    else out.push(full)
  }
  return out
}

const stripComments = (text) => text
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/^\s*\/\/.*$/gm, '')

/** Shared workspace runtime & non-page folders (not peer page modules). */
const SHARED_INFRA = new Set(['base', 'own', 'server', 'sample'])
/** Public entry file names that a module may expose as its front door. */
const PUBLIC_ENTRY = /^(?:index|door|kinds|module|said|api)\.(?:ts|tsx)$/

/** Taken-part packages and paths that pages should consume through @siso-blocks/bos instead of directly. */
const TAKEN_RE = /^(?:@[a-z-]+-blocks\/(?:[a-z]+-)?(?:ui|shelf)(?:\/.*)?|@base-ui\/.*|@radix-ui\/.*|recharts(?:\/.*)?|framer-motion(?:\/.*)?|driver\.js(?:\/.*)?)$/
const TAKEN_REL_RE = /(?:^|\/)(?:ui\/(?:src|tokens|css)|shelf\/vendor)\//

const IMPORT_STMT_RE = /(?:import\s+(?:type\s+)?(?:(\{[^}]*\})|([\w$*,\s]+?))\s+from\s+|export\s+(?:type\s+)?(?:(\*)|(\{[^}]*\}))\s+from\s+|import\s*\(\s*|import\s+)(['"])([^'"\n]+)\5/g

const UI_PART_NAME_RE = /^(?:.*)(?:Card|Cards|Modal|Dialog|Drawer|Table|Badge|Pill|Chip|Chips|Tab|Tabs|Empty|Stat|Stats|Kpi|Filter|Filters|Search|Banner|Notice|Sheet|Popover|Tooltip|Header|Bar|Row|Rows|List|Form|Menu|Picker|Overlay|Toast|Skeleton|Pagination|Pager|Panel|Tile|Tiles|TileRow|Button|Toolbar|View)$/

const RAW_PRIMITIVE_RULES = [
  ['raw-table', /<table\b/],
  ['raw-dialog', /role=["'](?:alert)?dialog["']|<dialog\b|aria-modal=["']true["']/],
  ['raw-tablist', /role=["']tablist["']/],
  ['raw-switch', /role=["']switch["']/],
  ['raw-progress', /role=["']progressbar["']|<progress\b/],
]

function scanImports(text) {
  const code = stripComments(text)
  const out = []
  for (const match of code.matchAll(IMPORT_STMT_RE)) {
    const brace = match[1] ?? match[4] ?? ''
    const names = brace
      ? brace.slice(1, -1).split(',').map((s) => s.trim().replace(/^type\s+/, '').split(/\s+as\s+/)[0]).filter(Boolean)
      : []
    out.push({ spec: match[6], names })
  }
  return out
}

function scanCssHardcoded(text) {
  const clean = stripComments(text)
  // Mask alpha stops (e.g. mask-image: linear-gradient(..., #000 ..., transparent)) are geometry masks, not painted colours.
  const withoutMasks = clean.replace(/(?:-webkit-)?mask(?:-image)?\s*:[^;}\n]+/g, '')
  let colours = 0
  let sizes = 0
  let fonts = 0
  let shadows = 0

  colours += (withoutMasks.match(/#[0-9a-fA-F]{3,8}\b/g) ?? []).length
  colours += (withoutMasks.match(/\brgba?\s*\(/g) ?? []).length
  colours += (withoutMasks.match(/\bhsla?\s*\(/g) ?? []).length
  colours += (withoutMasks.match(/\boklch\s*\(/g) ?? []).length

  for (const match of clean.matchAll(/(?<![\w-])font-size\s*:\s*([^;}\n]+)/g)) {
    const val = match[1].trim()
    if (!/\bvar\(--sys-text-/.test(val) && /\d+(?:\.\d+)?(?:px|rem|em)\b/.test(val) && !/^0(?:px|rem|em)?(?:\s*!important)?$/.test(val)) {
      sizes += 1
    }
  }
  for (const match of clean.matchAll(/(?<![\w-])border(?:-[a-z]+){0,2}-radius\s*:\s*([^;}\n]+)/g)) {
    const val = match[1].trim()
    if (/\bvar\(--sys-radius-/.test(val)) continue
    const stripped = val.replace(/!important/g, '').trim()
    if (/^(?:0|50%|100%|inherit|initial|unset|9999?px|99px)(?:\s+(?:0|50%|100%|9999?px|99px))*$/.test(stripped)) continue
    if (/\d+(?:\.\d+)?(?:px|rem|em)\b/.test(stripped)) sizes += 1
  }

  for (const match of clean.matchAll(/(?<![\w-])font-family\s*:\s*([^;}\n]+)/g)) {
    const val = match[1].trim()
    if (!/\bvar\(--sys-font-/.test(val) && !/^(?:inherit|initial|unset)(?:\s*!important)?$/.test(val)) fonts += 1
  }
  for (const match of clean.matchAll(/(?<![\w-])font-weight\s*:\s*(\d{3})\b/g)) {
    fonts += 1
  }

  for (const match of clean.matchAll(/(?<![\w-])(?:box|text)-shadow\s*:\s*([^;}\n]+)/g)) {
    const val = match[1].trim().replace(/!important/g, '').trim()
    if (/^(?:none|inherit|initial|unset)$/.test(val)) continue
    // Pure token shadows or 1-2px token border rings are tokenised; anything with raw blur/offsets or raw colours is hardcoded.
    const layers = val.split(/,(?![^(]*\))/).map((s) => s.trim()).filter(Boolean)
    const isTokenised = layers.every((layer) =>
      /^var\(--(?:sys-shadow-[\w-]+|lift)\)$/.test(layer) ||
      /^(?:inset\s+)?0\s+0\s+0\s+[\d.]+px\s+(?:var\(--[\w-]+(?:\s*,\s*var\(--[\w-]+\))?\)|color-mix\([^)]*var\(--[\w-]+[^)]*\))$/.test(layer),
    )
    if (!isTokenised) shadows += 1
  }

  return { total: colours + sizes + fonts + shadows, colours, sizes, fonts, shadows }
}

function scanTsxHardcoded(text) {
  const clean = stripComments(text)
  let colours = 0
  let sizes = 0
  let fonts = 0
  let shadows = 0
  for (const match of clean.matchAll(/style=\{\{([\s\S]*?)\}\}/g)) {
    const body = match[1]
    colours += (body.match(/['"`](?:#[0-9a-fA-F]{3,8}|(?:rgba?|hsla?|oklch)\([^'"`]+\))['"`]/g) ?? []).length
    if (/\b(?:fontSize|borderRadius)\s*:\s*(?:\d+|['"`]\d+(?:\.\d+)?(?:px|rem|em)['"`])/.test(body)) sizes += 1
    if (/\b(?:fontFamily|fontWeight)\s*:\s*(?!['"`]var\(--sys-)(?:\d{3}|['"`][^'"`]+['"`])/.test(body)) fonts += 1
    if (/\b(?:boxShadow|textShadow)\s*:\s*['"`](?!none|var\(--sys-shadow-)/.test(body)) shadows += 1
  }
  return { total: colours + sizes + fonts + shadows, colours, sizes, fonts, shadows }
}

function scanMixed(text) {
  const clean = stripComments(text)
  const lines = text.split('\n').length
  const reads = (clean.match(/\b(?:useAll|useOne|useBox|useHouse|useMe|usePeople|useOwn|fetch|box\.(?:all|one|put|patch|remove))\s*\(/g) ?? []).length
  const decides = (clean.match(/\.(?:filter|reduce|sort|some|every|flatMap)\s*\(/g) ?? []).length
    + (clean.match(/\b(?:if|switch)\s*\(/g) ?? []).length
  const draws = (clean.match(/<[A-Za-z][A-Za-z0-9.]*[\s/>]/g) ?? []).length
  const mixed = reads > 0 && decides >= 5 && draws >= 5
  const score = mixed ? reads * 3 + decides * 2 + Math.round(lines / 10) : 0
  return { mixed, score, lines, reads, decides, draws }
}

export function workspaceSrcOf(kitRoot = KIT) {
  const direct = join(kitRoot, 'bos/workspace/src')
  if (existsSync(direct)) return direct
  const app = resolve(kitRoot, '../src')
  if (existsSync(join(app, 'os.tsx'))) return app
  return direct
}

export function measure(kitRoot = KIT) {
  const srcRoot = workspaceSrcOf(kitRoot)
  const files = walk(srcRoot).sort()

  const crossByFile = new Map()
  let crossTotal = 0

  const takenByFile = new Map()
  let takenTotal = 0

  const lookByFile = []
  let lookTotal = 0

  const rawPrimitiveHits = []
  const componentDefs = new Map()

  const mixedFiles = []

  for (const full of files) {
    const rel = slashed(relative(srcRoot, full))
    if (isTest(rel)) continue
    const ext = rel.slice(rel.lastIndexOf('.'))
    if (!['.ts', '.tsx', '.css'].includes(ext)) continue
    const text = readFileSync(full, 'utf8')
    const mod = rel.includes('/') ? rel.split('/')[0] : ''

    // 1 & 2: Imports
    if (ext === '.ts' || ext === '.tsx') {
      const imports = scanImports(text)
      for (const { spec, names } of imports) {
        const bare = spec.split('?')[0]
        if (ext === '.tsx' && (TAKEN_RE.test(bare) || TAKEN_REL_RE.test(bare))) { // a .ts file draws nothing
          const weight = Math.max(1, names.length)
          takenTotal += weight
          const row = takenByFile.get(rel) ?? { file: rel, count: 0, imports: [] }
          row.count += weight
          const label = names.length ? `${bare}:{${names.slice(0, 4).join(',')}${names.length > 4 ? ',…' : ''}}` : spec
          if (row.imports.length < 4 && !row.imports.includes(label)) row.imports.push(label)
          takenByFile.set(rel, row)
          continue
        }
        if (bare.startsWith('.')) {
          const resolved = resolve(dirname(full), bare)
          const targetRel = slashed(relative(srcRoot, resolved))
          if (targetRel.startsWith('..')) {
            if (TAKEN_REL_RE.test(targetRel) || /(?:^|\/)(?:ui|shelf)\//.test(targetRel)) {
              const weight = Math.max(1, names.length)
              takenTotal += weight
              const row = takenByFile.get(rel) ?? { file: rel, count: 0, imports: [] }
              row.count += weight
              if (row.imports.length < 4) row.imports.push(spec)
              takenByFile.set(rel, row)
            }
          } else if (mod && !SHARED_INFRA.has(mod) && targetRel.includes('/')) {
            const [targetMod, ...rest] = targetRel.split('/')
            const targetFile = rest.join('/')
            if (targetMod && targetMod !== mod && !SHARED_INFRA.has(targetMod) && !PUBLIC_ENTRY.test(targetFile)) {
              crossTotal += 1
              const row = crossByFile.get(rel) ?? { file: rel, count: 0, targets: [] }
              row.count += 1
              if (row.targets.length < 4 && !row.targets.includes(targetRel)) row.targets.push(targetRel)
              crossByFile.set(rel, row)
            }
          }
        }
      }
    }

    // 3: Hardcoded look values
    if (ext === '.css') {
      const hit = scanCssHardcoded(text)
      if (hit.total > 0) {
        lookTotal += hit.total
        lookByFile.push({ file: rel, ...hit })
      }
    } else if (ext === '.tsx') {
      const hit = scanTsxHardcoded(text)
      if (hit.total > 0) {
        lookTotal += hit.total
        lookByFile.push({ file: rel, ...hit })
      }
    }

    // 4 & 5: Duplicated parts and mixed data+decide+draw (TSX files)
    if (ext === '.tsx') {
      const clean = stripComments(text)
      for (const [kind, re] of RAW_PRIMITIVE_RULES) {
        if (re.test(clean)) rawPrimitiveHits.push({ kind, file: rel })
      }
      for (const match of clean.matchAll(/^(?:export\s+)?function\s+([A-Z][A-Za-z0-9_]*)\s*\(/gm)) {
        const name = match[1]
        if (!UI_PART_NAME_RE.test(name)) continue
        const list = componentDefs.get(name) ?? []
        list.push(rel)
        componentDefs.set(name, list)
      }
      const mix = scanMixed(text)
      if (mix.mixed) mixedFiles.push({ file: rel, ...mix })
    }
  }

  const repeatedComponents = [...componentDefs.entries()]
    .filter(([, list]) => list.length >= 2)
    .map(([name, list]) => ({ name, count: list.length, extra: list.length - 1, files: list }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))

  const rawByKind = new Map()
  for (const hit of rawPrimitiveHits) {
    const list = rawByKind.get(hit.kind) ?? []
    list.push(hit.file)
    rawByKind.set(hit.kind, list)
  }

  const duplicatedEntries = [
    ...[...rawByKind.entries()].map(([kind, list]) => ({
      part: kind,
      count: list.length,
      extra: list.length,
      files: list,
    })),
    ...repeatedComponents.map((row) => ({
      part: `component:${row.name}`,
      count: row.count,
      extra: row.extra,
      files: row.files,
    })),
  ].sort((a, b) => b.extra - a.extra || a.part.localeCompare(b.part))

  const duplicatedTotal = duplicatedEntries.reduce((sum, row) => sum + row.extra, 0)

  const worst = {
    crossModuleInsides: [...crossByFile.values()]
      .sort((a, b) => b.count - a.count || a.file.localeCompare(b.file))
      .slice(0, 20),
    directTakenParts: [...takenByFile.values()]
      .sort((a, b) => b.count - a.count || a.file.localeCompare(b.file))
      .slice(0, 20),
    hardcodedLook: lookByFile
      .sort((a, b) => b.total - a.total || a.file.localeCompare(b.file))
      .slice(0, 20),
    duplicatedParts: duplicatedEntries.slice(0, 20),
    mixedDataDecideDraw: mixedFiles
      .sort((a, b) => b.score - a.score || a.file.localeCompare(b.file))
      .slice(0, 20),
  }

  return {
    counts: {
      crossModuleInsides: crossTotal,
      directTakenParts: takenTotal,
      hardcodedLook: lookTotal,
      duplicatedParts: duplicatedTotal,
      mixedDataDecideDraw: mixedFiles.length,
    },
    worst,
  }
}

export function readCeilings(file = CEILINGS_FILE) {
  return JSON.parse(readFileSync(file, 'utf8'))
}

/** Checks measured counts against ceilings: counts may go down, never up. */
export function checkModular(kitRoot = KIT, ceilingsFile = CEILINGS_FILE) {
  const report = measure(kitRoot)
  if (!existsSync(ceilingsFile)) {
    return { ok: false, report, faults: [`Missing modular ceilings file: ${slashed(relative(process.cwd(), ceilingsFile))}`], lowered: [] }
  }
  const ceilings = readCeilings(ceilingsFile)
  const faults = []
  const lowered = []
  for (const [metric, max] of Object.entries(ceilings)) {
    const now = report.counts[metric]
    if (now === undefined) continue
    if (now > max) {
      const top = report.worst[metric]?.slice(0, 3).map((one) => one.file ?? one.part).join(', ') ?? ''
      faults.push(`modular:${metric} rose from ceiling ${max} to ${now} (worst: ${top}). Fix the violation or run node bos/bin/modular.mjs to inspect.`)
    } else if (now < max) {
      lowered.push({ metric, was: max, now })
    }
  }
  return { ok: faults.length === 0, report, faults, lowered, ceilings }
}

export function formatReport(report) {
  const lines = ['Agency OS screen modularity report', '']
  lines.push('Counts:')
  for (const [key, value] of Object.entries(report.counts)) {
    lines.push(`  ${key.padEnd(22)} ${value}`)
  }
  const section = (title, rows, render) => {
    lines.push('', `${title} (worst ${rows.length}):`)
    for (const row of rows) lines.push(`  ${render(row)}`)
  }
  section('1. Pages importing another module\'s insides', report.worst.crossModuleInsides,
    (r) => `${String(r.count).padStart(4)}  ${r.file.padEnd(38)} -> ${r.targets.join(', ')}`)
  section('2. Pages importing taken parts directly', report.worst.directTakenParts,
    (r) => `${String(r.count).padStart(4)}  ${r.file.padEnd(38)} <- ${r.imports.join(', ')}`)
  section('3. Hardcoded colours, sizes, fonts and shadows', report.worst.hardcodedLook,
    (r) => `${String(r.total).padStart(4)}  ${r.file.padEnd(38)} (c=${r.colours} s=${r.sizes} f=${r.fonts} sh=${r.shadows})`)
  section('4. Same part built more than once', report.worst.duplicatedParts,
    (r) => `${String(r.extra).padStart(4)}  ${r.part.padEnd(24)} (${r.count}x: ${r.files.slice(0, 4).join(', ')}${r.files.length > 4 ? ', …' : ''})`)
  section('5. Pages mixing reading data, deciding and drawing', report.worst.mixedDataDecideDraw,
    (r) => `${String(r.score).padStart(4)}  ${r.file.padEnd(38)} (${r.lines}L, reads=${r.reads}, decides=${r.decides}, draws=${r.draws})`)
  return lines.join('\n')
}

function main(argv) {
  const jsonOut = argv.includes('--json')
  const check = argv.includes('--check')
  const ratchet = argv.includes('--ratchet')
  const init = argv.includes('--init')

  if (init) {
    const report = measure(KIT)
    writeFileSync(CEILINGS_FILE, JSON.stringify(report.counts, null, 2) + '\n')
    console.log(`Initialized ceilings in ${slashed(relative(process.cwd(), CEILINGS_FILE))}:`, report.counts)
    return
  }

  if (ratchet) {
    const res = checkModular(KIT, CEILINGS_FILE)
    if (!res.ok) {
      console.error(res.faults.join('\n'))
      process.exitCode = 1
      return
    }
    const next = { ...res.ceilings }
    for (const { metric, now } of res.lowered) next[metric] = now
    writeFileSync(CEILINGS_FILE, JSON.stringify(next, null, 2) + '\n')
    console.log(res.lowered.length
      ? `Ratcheted ceilings down: ${res.lowered.map((one) => `${one.metric} ${one.was}->${one.now}`).join(', ')}`
      : 'Ceilings already match current counts.')
    return
  }

  if (check) {
    const res = checkModular(KIT, CEILINGS_FILE)
    if (jsonOut) console.log(JSON.stringify(res, null, 2))
    else if (!res.ok) console.error(res.faults.join('\n'))
    else {
      const note = res.lowered.length ? ` (${res.lowered.map((one) => `${one.metric} down ${one.was}->${one.now}`).join(', ')})` : ''
      console.log(`modular: all 5 counts within ceilings${note}`)
    }
    process.exitCode = res.ok ? 0 : 1
    return
  }

  const report = measure(KIT)
  console.log(jsonOut ? JSON.stringify(report, null, 2) : formatReport(report))
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(SELF)) {
  main(process.argv.slice(2))
}
