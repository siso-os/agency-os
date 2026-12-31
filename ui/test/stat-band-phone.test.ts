// StatBand's phone form (ui/src/stat-band): 'grid' (the default) keeps today's two tiles to a row under 640 px;
// 'row' is one compact row that scrolls sideways inside itself, hairlines between the tiles. The mark is on the band
// itself (data-phone="row"); the layout is in the CSS, read from the file.
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { StatBand, type StatItem } from '../src/stat-band/stat-band.tsx'

const items: StatItem[] = [
  { id: 'sales', label: 'Doanh thu', value: '12,4 tr' },
  { id: 'orders', label: 'Đơn', value: '38' },
  { id: 'debt', label: 'Công nợ', value: '3,1 tr', tone: 'crit' },
]

const band = (html: string) => {
  const m = html.match(/^<div\b([^>]*)>/)
  expect(m, html.slice(0, 300)).not.toBeNull()
  return m![1]!
}

const here = path.dirname(fileURLToPath(import.meta.url))
const css = readFileSync(path.join(here, '../src/stat-band/stat-band.css'), 'utf8')

describe('StatBand phone form', () => {
  it("marks the band itself for 'row'", () => {
    const attrs = band(renderToStaticMarkup(h(StatBand, { items, phone: 'row' })))
    expect(attrs).toMatch(/\sclass="[^"]*\bkit-statband\b[^"]*"/)
    expect(attrs).toContain(' data-phone="row"')
  })

  it("leaves 'grid' and no prop as today: no mark", () => {
    expect(band(renderToStaticMarkup(h(StatBand, { items, phone: 'grid' })))).not.toContain('data-phone')
    expect(band(renderToStaticMarkup(h(StatBand, { items })))).not.toContain('data-phone')
  })

  it('keeps its other props on the band', () => {
    const attrs = band(renderToStaticMarkup(h(StatBand, { items, phone: 'row', loading: true, label: 'Hôm nay', className: 'mine' })))
    expect(attrs).toMatch(/\sclass="[^"]*\bkit-statband mine\b/)
    expect(attrs).toContain(' aria-label="Hôm nay"')
    expect(attrs).toContain(' aria-busy="true"')
  })

  it('has the row rule inside a 640 px query: one row, scrolling inside the band, hairlines between tiles', () => {
    const query = css.match(/@media \(max-width: 640px\) \{([\s\S]*?)\n\}/)?.[1] ?? ''
    expect(query).toMatch(/\.kit-statband\[data-phone="row"\]\s*\{[^}]*grid-auto-flow:\s*column/)
    expect(query).toMatch(/\.kit-statband\[data-phone="row"\]\s*\{[^}]*overflow-x:\s*auto/)
    expect(query).toMatch(/\.kit-statband\[data-phone="row"\]\s*\{[^}]*min-width:\s*0/)
    expect(query).toMatch(/\.kit-statband\[data-phone="row"\] \.st-tile\s*\{[^}]*border-right:\s*1px solid var\(--sys-line\)/)
    expect(css.replace(query, '')).not.toMatch(/data-phone/)
  })
})
