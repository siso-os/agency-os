#!/usr/bin/env node
// origin: siso build. CI staleness gate for script-to-video guides.
// Fails when UI selectors or routes referenced by a guide script no longer exist in the codebase,
// or when a recorded timeline.json fingerprint drifts from its guide script.
import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { collectScriptReferences, fingerprintReferences, validateGuideScript } from './record.mjs'

const SELF = fileURLToPath(import.meta.url)
const SOURCE_EXT = /\.(?:[cm]?[jt]sx?|html|css)$/i
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'build', '.cache'])

function walkSourceFiles(dir, out = []) {
  if (!existsSync(dir)) return out
  for (const name of readdirSync(dir)) {
    if (SKIP_DIRS.has(name)) continue
    const full = join(dir, name)
    const st = statSync(full)
    if (st.isDirectory()) walkSourceFiles(full, out)
    else if (SOURCE_EXT.test(name)) out.push(full)
  }
  return out
}

/**
 * Derive concrete source-code search tokens from a CSS/Playwright UI selector.
 * Examples:
 *   `[data-testid="new-order-btn"]` -> matches `data-testid="new-order-btn"` or `data-testid='new-order-btn'`
 *   `#checkout-total`               -> matches `id="checkout-total"` or `id='checkout-total'` or `#checkout-total`
 *   `[aria-label="Save"]`           -> matches `aria-label="Save"` or `aria-label='Save'`
 *   `.order-submit`                 -> matches `order-submit`
 */
export function selectorMatchers(selector) {
  const trimmed = String(selector ?? '').trim()
  const attr = /^\[([a-zA-Z0-9_-]+)\s*=\s*["']([^"']+)["']\]$/.exec(trimmed)
  if (attr) {
    const [, name, value] = attr
    return [
      `${name}="${value}"`,
      `${name}='${value}'`,
      `${name}={\`${value}\`}`,
      `${name}={'${value}'}`,
      `${name}={"${value}"}`,
    ]
  }
  if (trimmed.startsWith('#') && /^#[\w-]+$/.test(trimmed)) {
    const id = trimmed.slice(1)
    return [`id="${id}"`, `id='${id}'`, trimmed]
  }
  if (trimmed.startsWith('.') && /^\.[\w-]+$/.test(trimmed)) {
    const cls = trimmed.slice(1)
    return [cls]
  }
  return [trimmed]
}

/** Derive concrete source-code tokens for a UI route (e.g. `#/orders/new` or `/orders/new`). */
export function routeMatchers(route) {
  const trimmed = String(route ?? '').trim()
  const noHash = trimmed.replace(/^#/, '')
  const noLeadingSlash = noHash.replace(/^\/+/, '')
  const variants = new Set([trimmed, noHash])
  if (noLeadingSlash) {
    variants.add(`/${noLeadingSlash}`)
    variants.add(`'${noLeadingSlash}'`)
    variants.add(`"${noLeadingSlash}"`)
  }
  return [...variants].filter(Boolean)
}

function corpusMatchesAny(corpus, tokens) {
  return tokens.some((tok) => corpus.includes(tok))
}

/**
 * Check one or more declarative guide scripts against target UI source files and optional recorded timelines.
 */
export function checkGuideStaleness({ guides, sourceRoot, sourceFiles, timelinesByGuideId = {} }) {
  const files = sourceFiles
    ? [...sourceFiles]
    : sourceRoot
      ? walkSourceFiles(sourceRoot)
      : []

  const corpus = files.map((file) => readFileSync(file, 'utf8')).join('\n')
  const stale = []

  for (const guide of guides) {
    const { references } = validateGuideScript(guide)
    const missingSelectors = []
    const missingRoutes = []

    for (const selector of references.selectors) {
      if (!corpusMatchesAny(corpus, selectorMatchers(selector))) {
        missingSelectors.push(selector)
      }
    }

    for (const route of references.routes) {
      if (!corpusMatchesAny(corpus, routeMatchers(route))) {
        missingRoutes.push(route)
      }
    }

    let unrecordedDrift = false
    const recorded = timelinesByGuideId[guide.id]
    if (recorded) {
      const currentFp = fingerprintReferences(references)
      if (recorded.referenceFingerprint !== currentFp) {
        unrecordedDrift = true
      }
    }

    if (missingSelectors.length > 0 || missingRoutes.length > 0 || unrecordedDrift) {
      stale.push({
        guideId: guide.id,
        title: guide.title,
        missingSelectors,
        missingRoutes,
        unrecordedDrift,
      })
    }
  }

  return {
    ok: stale.length === 0,
    checkedGuides: guides.length,
    scannedFiles: files.length,
    stale,
  }
}

function loadGuidesFromPath(targetPath) {
  const st = statSync(targetPath)
  if (st.isFile()) return [JSON.parse(readFileSync(targetPath, 'utf8'))]
  const out = []
  for (const name of readdirSync(targetPath)) {
    if (name.endsWith('.json') && name !== 'timeline.json') {
      out.push(JSON.parse(readFileSync(join(targetPath, name), 'utf8')))
    }
  }
  return out
}

function main(argv) {
  const getArg = (flag) => {
    const i = argv.indexOf(flag)
    return i >= 0 ? argv[i + 1] : undefined
  }
  const guidesPath = getArg('--guides')
  const srcRoot = getArg('--src')
  const timelinePath = getArg('--timeline')
  if (!guidesPath || !srcRoot) {
    console.error('Usage: node stale.mjs --guides <file-or-dir> --src <ui-source-dir> [--timeline <timeline.json>]')
    process.exit(2)
  }

  const guides = loadGuidesFromPath(guidesPath)
  const timelinesByGuideId = {}
  if (timelinePath && existsSync(timelinePath)) {
    const tl = JSON.parse(readFileSync(timelinePath, 'utf8'))
    if (tl.guideId) timelinesByGuideId[tl.guideId] = tl
  }

  const report = checkGuideStaleness({ guides, sourceRoot: srcRoot, timelinesByGuideId })
  if (!report.ok) {
    console.error(`FAIL guide-stale: ${report.stale.length} stale guide(s) across ${relative(process.cwd(), srcRoot) || srcRoot}`)
    for (const item of report.stale) {
      console.error(
        `  - ${item.guideId}: missingSelectors=[${item.missingSelectors.join(', ')}] missingRoutes=[${item.missingRoutes.join(', ')}] unrecordedDrift=${item.unrecordedDrift}`,
      )
    }
    process.exit(1)
  }
  console.log(`PASS guide-stale: ${report.checkedGuides} guide(s) verified against ${report.scannedFiles} source file(s)`)
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(SELF)) {
  main(process.argv.slice(2))
}
