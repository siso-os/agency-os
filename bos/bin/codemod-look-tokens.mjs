#!/usr/bin/env node
// origin: siso build. Codemod (siso how 37): replaces pixel-identical hardcoded black/white colours and workspace --lift
// shadow across bos/workspace/src/**/*.css with --sys-shade / --sys-sheen / --sys-shadow-lift tokens so overriding
// the look in one file reaches every page without changing a single default pixel.
//   node bos/bin/codemod-look-tokens.mjs            dry run
//   node bos/bin/codemod-look-tokens.mjs --write    apply changes
import { readFileSync, readdirSync, realpathSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, '../workspace/src')
const EXCLUDE = /(?:^|\/)(?:shop-brand\/|shop\/shop\.css$|shop\/sheet\.css$)/

function walk(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || entry.name === 'node_modules') continue
    const full = join(dir, entry.name)
    if (entry.isDirectory()) walk(full, out)
    else if (entry.name.endsWith('.css')) out.push(full)
  }
  return out
}

const pct = (alpha) => {
  const n = Number(alpha)
  if (!Number.isFinite(n)) return null
  const p = Math.round(n * 10000) / 100
  return `${p}%`
}

/** Transform one CSS string, leaving comments, mask-image, url(...) and data URIs untouched. */
export function tokeniseCss(css, rel = '') {
  // Split into protected segments (comments, url(...), mask-image: ...;) and editable CSS text.
  const parts = css.split(/(\/\*[\s\S]*?\*\/|url\([^)]*\)|(?:-webkit-)?mask(?:-image)?\s*:[^;}\n]+)/g)
  for (let i = 0; i < parts.length; i += 2) {
    let chunk = parts[i]
    if (rel === 'workspace.css') {
      chunk = chunk.replace(
        /--lift:\s*0 1px 2px light-dark\(color-mix\(in oklab, var\(--sys-ink\) 7%, transparent\), rgb\(0 0 0 \/ \.4\)\), 0 12px 28px -14px light-dark\(color-mix\(in oklab, var\(--sys-ink\) 26%, transparent\), rgb\(0 0 0 \/ \.6\)\);/,
        '--lift: var(--sys-shadow-lift);',
      )
    }
    // rgb(0 0 0 / .42) and rgba(0, 0, 0, .42) -> color-mix(in srgb, var(--sys-shade) 42%, transparent)
    chunk = chunk.replace(/\brgba?\(\s*0[\s,]+0[\s,]+0\s*(?:\/|,)\s*([01]?(?:\.\d+)?)\s*\)/g, (all, a) => {
      const p = pct(a)
      return p ? `color-mix(in srgb, var(--sys-shade) ${p}, transparent)` : all
    })
    // rgb(255 255 255 / .42) and rgba(255, 255, 255, .42) -> color-mix(in srgb, var(--sys-sheen) 42%, transparent)
    chunk = chunk.replace(/\brgba?\(\s*255[\s,]+255[\s,]+255\s*(?:\/|,)\s*([01]?(?:\.\d+)?)\s*\)/g, (all, a) => {
      const p = pct(a)
      return p ? `color-mix(in srgb, var(--sys-sheen) ${p}, transparent)` : all
    })
    // Pure white #fff / #ffffff in CSS values (not selectors) -> var(--sys-sheen)
    chunk = chunk.replace(/(:\s*[^;{}\n]*?)(#(?:fff|ffffff))\b/gi, (all) =>
      all.replace(/#(?:ffffff|fff)\b/gi, 'var(--sys-sheen)'),
    )
    // Pure black #000 / #000000 in CSS values -> var(--sys-shade)
    chunk = chunk.replace(/(:\s*[^;{}\n]*?)(#(?:000|000000))\b/gi, (all) =>
      all.replace(/#(?:000000|000)\b/gi, 'var(--sys-shade)'),
    )
    parts[i] = chunk
  }
  return parts.join('')
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const write = process.argv.includes('--write')
  const files = walk(ROOT).sort()
  let changed = 0
  for (const full of files) {
    const rel = relative(ROOT, full).replace(/\\/g, '/')
    if (EXCLUDE.test(rel)) continue
    const was = readFileSync(full, 'utf8')
    const now = tokeniseCss(was, rel)
    if (now !== was) {
      changed += 1
      if (write) writeFileSync(full, now)
      console.log(`${write ? 'updated' : 'would update'} ${rel}`)
    }
  }
  console.log(`${changed} CSS files ${write ? 'updated' : 'would be updated'}.`)
}
