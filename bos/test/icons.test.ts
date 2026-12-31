// The icon set (bos/src/icons): each is a quiet drawing in the text's colour, stays inside its 24 box, has one line, is our
// own drawing and not the library's, and every icon the kit and the bank import from lucide-react has one of ours to land on.
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import * as set from '../src/icons/index.ts'
import type { Icon } from '../src/icons/draw.tsx'
import { box } from './path-box.ts'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const ICONS = Object.entries(set) as [string, Icon][]
const sources = (dir: string): string[] => readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((e) =>
  e.isDirectory() ? sources(`${dir}/${e.name}`) : /\.tsx?$/.test(e.name) ? [`${dir}/${e.name}`] : [])

const paths = (markup: string) => [...markup.matchAll(/<path[^>]*? d="([^"]+)"[^>]*>/g)].map((m) => ({ d: m[1] ?? "", line: !m[0].includes('stroke="none"') }))
const near = (d: string) => (d.match(/-?\d*\.?\d+/g) ?? []).map((v) => Math.round(Number(v))).join(' ')

describe('the icon set', () => {
  it('has one of ours for every lucide icon the kit and the bank import, so one alias changes them all', () => {
    const missing: string[] = []
    for (const file of ['ui/src', 'bos/src', 'bos/workspace/src', 'bos/starter/src'].flatMap(sources)) {
      for (const m of readFileSync(path.join(ROOT, file), 'utf8').matchAll(/import\s+(?:type\s+)?\{([^}]*)\}\s*from\s*['"]lucide-react['"]/g)) {
        for (const raw of m[1]!.split(',')) {
          const name = raw.trim().replace(/^type\s+/, '').split(/\s+as\s+/)[0]!
          if (name && !['LucideIcon', 'LucideProps'].includes(name) && !(name in set)) missing.push(`${file}: ${name}`)
        }
      }
    }
    expect(missing).toEqual([])
  })

  it.each(ICONS)('%s is a quiet drawing, in the text\'s colour, with the one line, inside its box', (_, Icon) => {
    const markup = renderToStaticMarkup(h(Icon))
    expect(markup).toMatch(/^<svg [^>]*viewBox="0 0 24 24"[^>]*aria-hidden="true"/)
    expect(markup).not.toContain('<title')
    expect(markup.match(/(?:stroke|fill)="(?!none|currentColor)[^"]*"/g)).toBeNull()
    const drawn = paths(markup)
    expect(drawn.length).toBeGreaterThan(0)
    for (const { d, line } of drawn) {
      // Half of a 1.5 px line at 16 px is 1.13 on the grid; the ink itself may touch the edge, never pass it.
      const edge = line ? 1.125 : 0, [x0, y0, x1, y1] = box(d)
      expect(Math.min(x0, y0), d).toBeGreaterThanOrEqual(edge - 0.01)
      expect(Math.max(x1, y1), d).toBeLessThanOrEqual(24 - edge + 0.01)
    }
    expect((markup.match(/stroke-width="1.5" vector-effect="non-scaling-stroke"/g) ?? []).length).toBe(drawn.filter((p) => p.line).length)
  })

  it('takes a size, a class and a name; a name makes it speak; the line stays the one line', () => {
    const markup = renderToStaticMarkup(h(set.Search, { size: 16, className: 'size-4', strokeWidth: 3, 'aria-label': 'Search' }))
    expect(markup).toContain('width="16" height="16"')
    expect(markup).toContain('class="size-4"')
    expect(markup).toContain('aria-label="Search"')
    expect(markup).not.toContain('aria-hidden')
    expect(markup).not.toContain('stroke-width="3"')
  })

  it('no drawing is the library\'s own (its paths, to the nearest unit)', async () => {
    const theirs = await import(pathToFileURL(path.join(ROOT, 'node_modules/lucide-react/dist/esm/lucide-react.mjs')).href) as { icons: Record<string, Icon> }
    // A tick, a cross, a plus or a bar has one way to be drawn; from six numbers and more a drawing is somebody's.
    expect(ICONS.filter(([name]) => theirs.icons[name!]).length, 'the library was read').toBeGreaterThan(200)
    const same = ICONS.filter(([name, Icon]) => {
      const other = theirs.icons[name!]
      if (!other) return false
      const a = paths(renderToStaticMarkup(h(Icon))).map((p) => near(p.d)).filter((d) => d.split(' ').length > 12)
      const b = new Set(paths(renderToStaticMarkup(h(other))).map((p) => near(p.d)))
      return a.some((d) => b.has(d))
    }).map(([name]) => name)
    expect(same).toEqual([])
  })
})
