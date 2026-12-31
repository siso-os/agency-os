// The light the kit is drawn in (tokens/default.css, "Material"; css/material.css): one set of shadows and edges for every
// part, so a new look or a client's colour needs no drawing of its own. Contrast is measured in bos/test/looks.test.ts.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
const tokens = read('tokens/default.css'), material = read('css/material.css')
const value = (name: string) => tokens.match(new RegExp(`${name}:\\s*([^;]+);`))?.[1] ?? ''
const PARTS = { button: 'src/button/button.css', field: 'src/field/cut.css', box: 'css/material.css', tabs: 'src/tabs/tabs.css', segments: 'src/arc/segmented-control/segmented-control.module.css', toast: 'src/arc/toast-stack/toast-stack.module.css', drawer: 'src/drawer/drawer.css', sheet: 'src/bottom-sheet/bottom-sheet.css' }

describe('the light', () => {
  it('names the paper, wood, metal, enamel, inks and shadows and resolves their layers', () => {
    const roles = JSON.parse(readFileSync(new URL('../tokens/roles.json', import.meta.url), 'utf8')).roles as Record<string, string>
    function check(name: string, parents: string[]) {
      expect(parents).not.toContain(name)
      expect(roles[name], name).toBeTruthy()
      const layer = value('--sys-' + name)
      expect(layer, name).not.toBe('')
      for (const match of layer.matchAll(/var\(--sys-([\w-]+)\)/g)) check(match[1]!, [...parents, name])
    }
    for (const name of ['paper', 'paper-fold', 'oak', 'brass', 'enamel-green', 'stamp-blue', 'stamp-red', 'shadow-paper-edge', 'shadow-oak', 'shadow-paper-margin', 'shadow-brass-lip', 'stamp-strike', 'lamp-night', 'shadow-lamp-water']) check(name, [])
  })
  it('has every shadow and edge by name, and each is told what it is for', () => {
    const roles = JSON.parse(readFileSync(new URL('../tokens/roles.json', import.meta.url), 'utf8')).roles as Record<string, string>
    for (const name of ['edge', 'edge-soft', 'control', 'field', 'off', 'band', 'ink-off', 'shadow-control', 'shadow-action', 'shadow-press', 'shadow-cut', 'shadow-card', 'shadow-lift', 'shadow-overlay', 'shadow-sheet']) {
      expect(value(`--sys-${name}`), name).not.toBe(''); expect(roles[name], name).toBeTruthy()
    }
  })
  it('falls from above: what stands up is lit on its top edge, what is cut in holds a shadow there', () => {
    for (const name of ['control', 'action', 'card', 'lift', 'overlay', 'sheet']) expect(value(`--sys-shadow-${name}`), name).toMatch(/^inset 0 1px 0 /)
    for (const name of ['press', 'cut']) expect(value(`--sys-shadow-${name}`), name).toMatch(/^inset 0 1px 2px /)
  })
  it('takes the colour of a shadow from the ground, never a fixed one', () => {
    for (const name of ['control', 'action', 'card', 'lift', 'overlay', 'sheet', 'press', 'cut']) expect(value(`--sys-shadow-${name}`), name).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(/i)
  })
  it('answers a finger in 80 ms, and stands still for a person who asked for less movement', () => {
    expect(value('--sys-dur-press')).toBe('80ms')
    expect(read(PARTS.button)).toMatch(/:active[^{]*\{[^}]*--sys-dur-press/)
    for (const css of [material, read(PARTS.button), read(PARTS.field)]) expect(css).toContain('prefers-reduced-motion: reduce')
  })
  it.each(Object.entries(PARTS))('%s draws no colour of its own', (_, path) => { // The black in a mask is a stencil, not a colour.
    expect(read(path).replace(/(-webkit-)?mask[a-z-]*:[^;}]+/g, '')).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|oklch\(/i)
  })
  it('glows nowhere: no light spreads evenly round a thing, the chosen place on a phone included', () => {
    for (const path of [...Object.values(PARTS), 'tokens/default.css', '../bos/src/loved/thumb-bar.css']) {
      const cast = [...read(path).matchAll(/(?:box-shadow|--sys-shadow-[a-z]+):\s*([^;}]+)/g)].flatMap((one) => one[1]!.split(/,(?![^(]*\))/)).map((one) => one.trim())
      expect(cast.filter((one) => /^0 0 [1-9]/.test(one)), path).toEqual([])
    }
  })
  it('puts one plain shade behind what waits for an answer: no blur, and a white dialog stands 3 to 1 from the page', () => {
    for (const path of ['src/dialog/dialog.tsx', 'src/sheet/sheet.tsx', 'src/drawer/drawer.css', 'src/bottom-sheet/bottom-sheet.css', '../bos/src/loved/thumb-bar.css', '../bos/workspace/src/shell/horizon.css']) {
      expect(read(path), path).not.toMatch(/backdrop-(filter:\s*)?blur|backdrop-filter:\s*blur/)
      expect([...read(path).matchAll(/::backdrop[^{]*\{\s*background:\s*([^;}]+)/g)].filter((one) => one[1] !== 'var(--sys-scrim)'), path).toEqual([])
    }
    const [day, night] = [...value('--sys-scrim').matchAll(/(\d+)%/g)].map((one) => Number(one[1]) / 100), grey = 1 - day!, light = ((grey + .055) / 1.055) ** 2.4
    expect(1.05 / (light + .05)).toBeGreaterThan(3); expect(night).toBeGreaterThan(day!)
  })
  it('lights the person page, Ask, the drop-downs and the tray as everything else: no soft shadow and no shade of their own', () => {
    const own = ['src/pick/pick.css', 'src/date/date-box.css', 'src/select/select.css', 'src/arc/combobox/combobox.module.css', ...['src/profile/person-card.css', 'workspace/src/people/page/page.css', 'workspace/src/ask/ask.css', 'workspace/src/dress/studio.css', 'workspace/src/home-board/arrange.css'].map((one) => `../bos/${one}`)]
    for (const path of own) {
      const cast = [...read(path).matchAll(/box-shadow:\s*([^;}]+)/g)].flatMap((one) => one[1]!.split(/,(?![^(]*\))/)).map((one) => one.trim().replace(/^inset /, ''))
      expect(cast.filter((one) => /^\S+ \S+ (?!0[ ;])\d/.test(one)), path).toEqual([])
    }
    expect(read('src/pick/pick.css')).toMatch(/\[data-phone\] \{[^}]*background: var\(--sys-scrim\)/)
  })
  it('keeps the frame of a desk one colour all the way round: only a phone sees the picture through it', () => {
    const [desk, ...phone] = read('../bos/workspace/src/shell/horizon.css').split('@media (max-width: 520px) {'), clear = /\.bos-notch \{[^}]*background(-color)?: *(transparent|none)/
    expect(desk).not.toMatch(clear); expect(phone.join('')).toMatch(clear)
    expect(read('../bos/src/loved/loved.css')).toMatch(/\.bos-notch \{[^}]*background-color: var\(--bos-frame\)/)
  })
  it('looks off the same whether it cannot be pressed at all or not yet', () => {
    const button = readFileSync(new URL('../src/button/button.tsx', import.meta.url), 'utf8'), off = [...button.matchAll(/(?<![\w-])disabled:([^\s"]+)/g)].map((one) => one[1]!).filter((one) => one !== 'pointer-events-none')
    expect(off.length).toBeGreaterThan(6)
    for (const one of off) expect(button).toContain(`data-off:${one}`)
  })
  it('never outweighs a page: the boxes and the pages\' own controls carry no specificity', () => {
    const rules = [...material.matchAll(/(?:^|[{}])\s*([^{}@]+)\{/g)].map((one) => one[1]!.trim()).filter((one) => /input\[|\.ws-|\.bos-/.test(one))
    expect(rules.length).toBeGreaterThan(8)
    expect(rules.filter((one) => !/^:where\([\s\S]*\)(::before)?(,\s*:where\([\s\S]*\)(::before)?)*$/.test(one))).toEqual([])
  })
  it('keeps a tick a real tick when a device wants its own colours', () => { expect(material).toMatch(/forced-colors: active\)[^}]*appearance: auto/) })
})
