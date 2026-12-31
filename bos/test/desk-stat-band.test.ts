// The glance band on a phone (bos/src/desk/screen/stat-band.tsx): one compact row that scrolls sideways unless a page
// asks for the grid.
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { StatBand } from './desk-all.ts'

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const items = [
  { id: 'a', label: 'Doanh thu hôm nay', value: '50,9 tr' },
  { id: 'b', label: 'Tiền mặt', value: '939 tr' },
  { id: 'c', label: 'Công nợ quá hạn', value: '8,46 tr' },
]

describe('the glance band on a phone', () => {
  it('comes with the desk, as the fading of its row does', () => {
    const door = readFileSync(path.join(REPO, 'bos/src/desk/index.ts'), 'utf8')
    for (const sheet of ['scroll-rows', 'stat-band-row', 'print', 'dense']) expect(door).toContain(`import './screen/${sheet}.css'`)
  })

  it('is one compact row by default', () => {
    const html = renderToStaticMarkup(h(StatBand, { items }))
    expect(html).toMatch(/class="[^"]*\bkit-statband\b/)
    expect(html).toContain('data-phone="row"')
  })

  it('keeps the grid for a page that asks for it, and the row when asked', () => {
    expect(renderToStaticMarkup(h(StatBand, { items, phone: 'grid' }))).not.toContain('data-phone=')
    expect(renderToStaticMarkup(h(StatBand, { items, phone: 'row' }))).toContain('data-phone="row"')
  })

  // The kit's tracks never grow past 8.5rem, so a longer label ran under the next tile: here a tile is as wide as its words.
  it('draws each tile of the row as wide as its label, so no label runs under the next tile', () => {
    const css = readFileSync(path.join(REPO, 'bos/src/desk/screen/stat-band-row.css'), 'utf8')
    const phone = css.slice(css.indexOf('@media (max-width: 640px)'))
    expect(css).toContain('@layer kit {')
    expect(phone).toMatch(/\.kit-statband\[data-phone="row"\] \{ grid-auto-columns: max-content; \}/)
    expect(phone).toMatch(/\.kit-statband\[data-phone="row"\] \.st-tile \{ min-width: 8\.5rem; \}/)
  })
})
