// Cross-engine compatibility rules for Gecko (Firefox / Zen) and Chromium:
// 1. HTML5 drag-and-drop: Gecko cancels any drag whose `dragstart` does not call `dataTransfer.setData(...)`.
// 2. WebKit-only pseudo-elements require standard or Gecko counterparts.
// 3. Chromium-only CSS features without Gecko support are forbidden without a fallback.
// 4. Hidden date-input overlays using `::-webkit-calendar-picker-indicator` wire `showPicker` so clicks open the calendar in Gecko.
// 5. A part that is drawn by the window's width follows it (`useMedia`): read once, a phone turned upright keeps the wide page.
import { readFileSync, readdirSync } from 'node:fs'
import { join, relative } from 'node:path'
import { expect, it } from 'vitest'

const root = join(import.meta.dirname, '../..')
const walk = (dir: string, ext: RegExp): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) return entry.name === 'node_modules' || entry.name === 'dist' ? [] : walk(full, ext)
    return ext.test(entry.name) ? [full] : []
  })

const cssFiles = [
  ...walk(join(root, 'bos/src'), /\.css$/),
  ...walk(join(root, 'bos/workspace/src'), /\.css$/),
  ...walk(join(root, 'ui/src'), /\.css$/),
].filter((file) => !file.endsWith('shop/sheet.css'))

const tsxFiles = [
  ...walk(join(root, 'bos/src'), /\.tsx$/),
  ...walk(join(root, 'bos/workspace/src'), /\.tsx$/),
  ...walk(join(root, 'ui/src'), /\.tsx$/),
]

/** Extract every JSX opening tag that contains a truthy `draggable` attribute, balancing `{}` and quotes so `=>` inside handlers does not truncate the tag. */
function draggableOpeningTags(text: string): { line: number; tag: string }[] {
  const out: { line: number; tag: string }[] = []
  for (const match of text.matchAll(/\bdraggable\b/g)) {
    const pos = match.index ?? 0
    // Ignore comments, strings, property keys/declarations (`draggable?:`, `draggable:`, `.draggable`)
    const before = text.slice(Math.max(0, pos - 2), pos)
    const after = text.slice(pos + 9, pos + 24)
    if (/[.]/.test(before.slice(-1)) || /^\s*[?:]/.test(after) || /^\s*=\s*false\b/.test(after)) continue
    if (/^\s*=\s*\{\s*false\s*\}/.test(after) || /^\s*=\s*["']false["']/.test(after)) continue
    // Walk backward to the enclosing `<Tag` outside braces/strings
    let start = -1
    let depth = 0
    for (let i = pos - 1; i >= 0; i--) {
      const ch = text[i]
      if (ch === '}') depth++
      else if (ch === '{') {
        if (depth === 0) break
        depth--
      } else if (depth === 0 && ch === '<') {
        if (/^<[A-Za-z][\w.-]*(?=[\s/>])/.test(text.slice(i))) start = i
        break
      } else if (depth === 0 && ch === '>' && text[i - 1] !== '=') {
        break
      }
    }
    if (start < 0) continue
    // Walk forward from `start` balancing `{}` and quotes to the closing `>`
    let end = -1
    let brace = 0
    let quote: string | null = null
    for (let i = start + 1; i < text.length; i++) {
      const ch = text[i]
      if (quote) {
        if (ch === '\\') { i++; continue }
        if (ch === quote) quote = null
      } else if (ch === '"' || ch === "'" || ch === '`') {
        quote = ch
      } else if (ch === '{') {
        brace++
      } else if (ch === '}') {
        if (brace > 0) brace--
      } else if (brace === 0 && ch === '>') {
        end = i + 1
        break
      }
    }
    if (end < 0) continue
    const line = text.slice(0, pos).split('\n').length
    out.push({ line, tag: text.slice(start, end) })
  }
  return out
}

it('every HTML5 draggable element sets dataTransfer in onDragStart so Firefox starts the drag', () => {
  const missing: string[] = []
  let checked = 0
  for (const file of tsxFiles) {
    const text = readFileSync(file, 'utf8')
    for (const { line, tag } of draggableOpeningTags(text)) {
      checked++
      const hasDragStart = /\bonDragStart\s*=/.test(tag)
      const hasSetData = /dataTransfer\s*\.\s*setData\s*\(/.test(tag)
      if (!hasDragStart || !hasSetData) missing.push(`${relative(root, file)}:${line}`)
    }
  }
  expect(checked).toBeGreaterThanOrEqual(8)
  expect(missing).toEqual([])
})

it('every WebKit-only CSS pseudo-element has its standard or Firefox counterpart', () => {
  const pairs: [label: string, webkit: RegExp, counterpart: RegExp][] = [
    ['::-webkit-scrollbar needs scrollbar-width', /::-webkit-scrollbar\b/, /\bscrollbar-width\s*:/],
    ['::-webkit-details-marker needs list-style', /::-webkit-details-marker\b/, /\blist-style(?:-type)?\s*:/],
    ['::-webkit-inner-spin-button needs appearance: textfield', /::-webkit-inner-spin-button\b/, /\b(?:-moz-)?appearance\s*:\s*textfield\b/],
    ['::-webkit-color-swatch needs ::-moz-color-swatch', /::-webkit-color-swatch\b/, /::-moz-color-swatch\b/],
    ['::-webkit-slider-thumb needs ::-moz-range-thumb', /::-webkit-slider-thumb\b/, /::-moz-range-thumb\b/],
    ['::-webkit-progress-value needs ::-moz-progress-bar', /::-webkit-progress-value\b/, /::-moz-progress-bar\b/],
  ]
  const faults: string[] = []
  for (const file of cssFiles) {
    const text = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    for (const [label, webkit, counterpart] of pairs) {
      if (webkit.test(text) && !counterpart.test(text)) faults.push(`${relative(root, file)}: ${label}`)
    }
  }
  expect(faults).toEqual([])
})

it('no Chromium-only CSS features unsupported in Firefox are used in stylesheets', () => {
  const forbidden: [label: string, pattern: RegExp][] = [
    ['interpolate-size is not supported in Firefox', /\binterpolate-size\s*:/],
    ['appearance: base-select is not supported in Firefox', /\bappearance\s*:\s*base-select\b/],
  ]
  const hits: string[] = []
  for (const file of cssFiles) {
    const text = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    for (const [label, pattern] of forbidden) {
      if (pattern.test(text)) hits.push(`${relative(root, file)}: ${label}`)
    }
  }
  expect(hits).toEqual([])
})

it('hidden date-picker overlays using ::-webkit-calendar-picker-indicator also wire showPicker for Firefox', () => {
  // When an invisible <input type="date"> stretches ::-webkit-calendar-picker-indicator to cover a label,
  // Firefox ignores that pseudo-element and clicks land on the text segments unless showPicker() is invoked.
  const overlayFiles = cssFiles.filter((file) => {
    const text = readFileSync(file, 'utf8')
    return /::-webkit-calendar-picker-indicator\s*\{[^}]*inset\s*:\s*0/.test(text)
  })
  const missing: string[] = []
  for (const cssFile of overlayFiles) {
    const dir = join(cssFile, '..')
    const siblings = walk(dir, /\.tsx$/).map((f) => readFileSync(f, 'utf8')).join('\n')
    if (!/\bshowPicker\b/.test(siblings)) missing.push(relative(root, cssFile))
  }
  expect(missing).toEqual([])
})

it('a part follows the width of the window, and does not read it once', () => {
  // Dress looks for the page beside it at the moment it opens, and shuts when that page goes.
  const once = tsxFiles.filter((file) => /matchMedia\((['\"`])[^'\"`]*\b(?:max|min)-width[^'\"`]*\1\)\.matches/.test(readFileSync(file, 'utf8'))).map((file) => relative(root, file))
  expect(once).toEqual(['bos/workspace/src/dress/studio.tsx'])
})
