// The marks of the blocks (bos/src/marks): every place has one, each is light, stands inside its box, has its colours from the look and one bright place.
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { DRAWN, type Part } from '../src/marks/drawn.ts'
import { BlockMark, MARKS, isMark, markSvg } from '../src/marks/index.ts'
import { modulesFor } from '../workspace/src/all.tsx'
import { box } from './path-box.ts'

const css = readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '../src/marks/marks.css'), 'utf8')
describe('the marks of the blocks', () => {
  it('has one for every place of the workspace', () => { expect(modulesFor('en').filter((one) => !isMark(one.mark ?? one.id)).map((one) => one.id)).toEqual([]) })
  it('no two are the same drawing', () => { expect(new Set(MARKS.map((name) => (DRAWN[name] as readonly Part[]).map(([, d]) => d).join())).size).toBe(MARKS.length) })
  it.each(MARKS)('%s is light, inside its box, one drawing with one bright place', (name) => {
    const parts: readonly Part[] = DRAWN[name], markup = renderToStaticMarkup(h(BlockMark, { name, size: 48 }))
    expect(markup.length, 'bytes').toBeLessThan(1500); expect(markSvg(name, { colour: '#2a5fd0' }).length, 'bytes as a file').toBeLessThan(2200)
    expect(markup).toMatch(/^<svg [^>]*viewBox="0 0 48 48"/); expect(markup).toContain('aria-hidden="true"'); expect(markup).not.toMatch(/#[0-9a-f]{3,8}\b|rgb|gradient|<title/i)
    expect(parts.some(([ink]) => ink === 'point' || ink === 'light')).toBe(true); expect(parts.filter(([ink]) => ink === 'point').length).toBeLessThanOrEqual(2)
    for (const [ink, d, go] of parts) { const [left, top, right, bottom] = box(d); expect(Math.min(left, top), `${ink} ${d}`).toBeGreaterThanOrEqual(3); expect(Math.max(right, bottom), `${ink} ${d}`).toBeLessThanOrEqual(45); for (const far of [go?.x, go?.y]) expect(Math.abs(far ?? 0)).toBeLessThanOrEqual(12) }
  })
  it('takes every colour from the look, and moves for 300 ms at most and only where movement is welcome', () => {
    expect(css).not.toMatch(/#[0-9a-f]{3,8}\b|gradient|blur/i)
    expect(css.slice(0, css.indexOf('@media (prefers-reduced-motion: no-preference)'))).not.toMatch(/transition|animation/)
    for (const [, ms] of css.matchAll(/(\d+)ms/g)) expect(Number(ms)).toBeLessThanOrEqual(300)
  })
  it('says its name when it stands alone', () => { expect(renderToStaticMarkup(h(BlockMark, { name: 'till', 'aria-label': 'Till' }))).toMatch(/role="img"/) })
})
