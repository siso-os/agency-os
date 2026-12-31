// Regression tests for the opt-in `[data-glow="lit"]` token layer, close-density ERP header rules,
// mobile horizon opaque corner backdrop, and desktop/phone touch-target fixes.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { GLOWS, STYLES, isGlow, styleOf, worn, wornTag } from '../src/frame/index.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { bare } from '../workspace/src/bare.ts'
import { dress, heldLook, readStyle } from '../workspace/src/settings/style.ts'

const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), 'utf8')
const looksCss = read('../src/frame/looks.css')
const listCss = read('../workspace/src/base/list.css')
const denseCss = read('../src/desk/screen/dense.css')
const horizonCss = read('../workspace/src/shell/horizon.css')
const seeAppJs = read('../bin/see-app.mjs')
const seeReadJs = read('../bin/see-read.mjs')

describe('opt-in glow finish (`data-glow="lit"`)', () => {
  it('validates GLOWS and serialises data-glow cleanly without breaking STYLES or XSS safety', () => {
    expect(GLOWS).toEqual(['plain', 'lit'])
    expect(isGlow('lit')).toBe(true)
    expect(isGlow('plain')).toBe(true)
    expect(isGlow('neon')).toBe(false)
    expect(styleOf({ ...STYLES.studio, glow: 'lit' })).toBe('studio')
    expect(worn('iris', 'plain', { spacing: 'close', glow: 'lit' })).toEqual({
      'data-look': 'iris',
      'data-letters': 'plain',
      'data-spacing': 'close',
      'data-glow': 'lit',
    })
    expect(wornTag('iris', 'plain', { glow: 'lit' })).toBe('data-look="iris" data-letters="plain" data-glow="lit"')
    expect(wornTag('iris', 'plain', { glow: '"><script>' as never })).toBe('data-look="iris" data-letters="plain"')
  })

  it('parses glow in own/style.json, applies it via dress(), and protects it under heldLook()', () => {
    expect(readStyle({ style: 'studio', look: 'iris', glow: 'lit' })).toEqual({
      ...STYLES.studio,
      look: 'iris',
      glow: 'lit',
    })
    expect(() => readStyle({ glow: 'disco' })).toThrow('glow is one of plain, lit')
    const box = new Box(memorySource(), { ...bare() })
    expect(dress(box, { style: 'studio', look: 'iris', glow: 'lit', keeps: 'Design System' })).toBe(true)
    const h = box.one('house', 'house')!
    expect(h).toMatchObject({ look: 'iris', spacing: 'close', glow: 'lit' })
    expect(heldLook(h, { ...h, glow: 'plain' })).toContain('Design System')
  })

  it('defines the five lit surfaces in looks.css with accessibility/print walls and zero client brand strings', () => {
    expect(looksCss).toContain("[data-glow='lit']")
    expect(looksCss).toContain('--sys-room:')
    expect(looksCss).toContain('--sys-neon:')
    expect(looksCss).toContain('--sys-glow-action:')
    expect(looksCss).toContain('--sys-glow-spark:')
    expect(looksCss).toContain('--sys-row-lit:')
    expect(looksCss).toContain('@media (prefers-reduced-transparency: reduce), (prefers-contrast: more)')
    expect(looksCss).toContain('@media (prefers-reduced-motion: reduce)')
    expect(looksCss).toMatch(/@media print \{[\s\S]*\[data-glow='lit'\]/)
    expect(looksCss).not.toMatch(/light-dark\(\s*\d+(?:\.\d+)?%/)
    expect(looksCss).not.toMatch(/\.da-(?:bar|drum|watch|profile)\b/i)
  })
})

describe('BOS UI audit fixes (targets, density, real sample photos, mobile dark horizon)', () => {
  it('enforces >= 24px interactive targets in .ws-top and preserves full 52px hero numbers under [data-spacing="close"]', () => {
    expect(listCss).toMatch(/\.ws-top li > button \{[^}]*min-block-size:\s*24px/)
    expect(listCss).toMatch(/\.ws-top p :is\(a, button\) \{[^}]*min-block-size:\s*24px/)
    expect(listCss).toContain("[data-spacing='close'] .ws-top")
    expect(listCss).not.toMatch(/\[data-spacing='close'\]\s+\.ws-top\s+strong/)
  })

  it('expands mobile sort select to the full 44x44 border-box, keeps readable 52px close rows, and compacts numeric/action cells', () => {
    expect(denseCss).toContain('.desk-dt .kit-dt-by select { inset: -1px; width: calc(100% + 2px); height: calc(100% + 2px); }')
    expect(denseCss).toContain("[data-spacing='close'] .desk-dt .kit-dt-table td { height: 52px; }")
    expect(denseCss).toContain('.desk-dt .kit-dt-table :is(th, td)[data-numeric] { width: 1%; white-space: nowrap; }')
    expect(denseCss).toContain('.desk-dt .kit-dt-table td:last-child:has(.ws-sale-do, .so-next, [data-row-go]) { width: 1%; white-space: nowrap; }')
  })

  it('hydrates sample_pictures via a strict local proxy in see-app.mjs instead of hardcoding empty pictures', () => {
    expect(seeAppJs).toContain('sample_pictures')
    expect(seeAppJs).toContain('/__see_media/')
    expect(seeAppJs).toContain('MEDIA_FILE')
    expect(seeAppJs).not.toContain("pictures: ''")
  })

  it('gives mobile horizon home an opaque night backdrop so rounded agenda corners never punch alpha holes', () => {
    // With Ask open beside Home the page keeps the opaque sheet of the rule before it.
    expect(horizonCss).toMatch(/\[data-horizon='home'\] \.bos-notch-page(?::not\(:has\(\.ws-page\[data-beside\]\)\))? \{[^}]*background:\s*var\(--ws-night\)/)
    expect(horizonCss).toMatch(/\[data-horizon\] \.bos-notch-page \{[^}]*background:\s*var\(--ws-sheet\)/)
    expect(horizonCss).toMatch(/\[data-horizon='home'\] \.ws-home \{[^}]*background:\s*var\(--ws-night\)/)
  })

  it('measures wrapped label hit areas for checkboxes/radios and ignores disabled controls in see-read.mjs', () => {
    expect(seeReadJs).toContain("!el.matches(':disabled')")
    expect(seeReadJs).toContain("el.matches('input[type=checkbox], input[type=radio]') ? (el.closest('label') ?? el) : el")
  })
})
