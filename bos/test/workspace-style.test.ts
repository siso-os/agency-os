import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { STYLES, contrast, isStyle, lchOf, styleOf, worn, wornTag, type Style } from '../src/frame/index.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { bare } from '../workspace/src/bare.ts'
import type { House } from '../workspace/src/base/model.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve } from '../workspace/src/server/server.ts'
import { mayWrite } from '../workspace/src/server/sight.ts'
import { dress, heldLook, readStyle } from '../workspace/src/settings/style.ts'

const fresh = () => new Box(memorySource(), { ...bare() })
const house = (box: Box) => box.one('house', 'house')!

describe('whole styles', () => {
  it('goes with any colour, for none has one', () => {
    for (const [name, cut] of Object.entries(STYLES)) { expect(isStyle(name)).toBe(true); expect(JSON.stringify(cut)).not.toMatch(/#|look|second/) }
  })
  it('knows which one a house wears, and that a house with a part of its own wears none', () => {
    for (const name of Object.keys(STYLES) as Style[]) expect(styleOf(STYLES[name])).toBe(name)
    expect(styleOf({})).toBe('night')
    expect(styleOf({ ...STYLES.paper, corners: 'round' })).toBeUndefined()
  })
  it('dresses a part of a page and a page of the server alike', () => {
    const part = worn('#0a7d5a', 'bookish', { corners: 'round', spacing: 'close', sheet: 'tint', second: '#f2b705' })
    expect(part).toMatchObject({ 'data-look': 'own', 'data-letters': 'bookish', 'data-corners': 'round', 'data-spacing': 'close', 'data-sheet': 'tint' })
    expect(part.style!['--look-second']).toBe('#f2b705')
    expect(wornTag('moss', 'plain', { corners: 'sharp', second: '"><script>' })).toBe('data-look="moss" data-letters="plain" data-corners="sharp"')
  })
  it('keeps the words of a tinted sheet readable by day and by night, in every colour', () => {
    const tint = readFileSync(new URL('../src/frame/looks.css', import.meta.url), 'utf8').match(/\[data-sheet='tint'\] \{([\s\S]*?)\n {2}\}/)![1]!, pair = (role: string) => [...tint.match(new RegExp(`--ref-${role}: (.*);`))![1]!.matchAll(/oklch\((\.\d+)/g)].map((one) => Number(one[1])), on = pair('panel'), faint = pair('faint').map((l, n) => ({ l, on: on[n]! }))
    expect(faint).toHaveLength(2)
    for (const hex of ['#0a7d5a', '#f2b705', '#e4572e', '#1d4ed8', '#c026d3', '#64748b', '#111111']) for (const { l, on } of faint) {
      const { c, h } = lchOf(hex)
      expect(contrast({ l, c: .01, h }, { l: on, c: Math.min(.026, c * .12), h }), `${hex} ${l}`).toBeGreaterThan(4.5)
    }
  })
})

describe('the look of one business, as a file of its own', () => {
  it('says what is wrong in the file, by name', () => {
    expect(() => readStyle([])).toThrow('own/style.json is')
    expect(() => readStyle({ colour: 'red' })).toThrow('"colour"')
    expect(() => readStyle({ look: 'reddish' })).toThrow('look is a colour')
    expect(() => readStyle({ style: 'constructor' })).toThrow('style is one of')
    expect(() => readStyle({ corners: 'spiky' })).toThrow('corners is one of sharp, soft, round')
    expect(() => readStyle({ keeps: ' ' })).toThrow('keeps')
  })
  it('takes a known cover and protects it when the house look is held', () => {
    expect(() => readStyle({ cover: '../unknown' })).toThrow('unknown cover')
    const box = fresh()
    dress(box, { cover: 'garden', keeps: 'Studio' })
    const was = house(box)
    expect(was).toMatchObject({ ground: 'master:garden', groundChosen: true })
    expect(heldLook(was, { ...was, ground: 'drawn:contour' })).toContain('Studio')
    expect(heldLook(was, { ...was, groundChosen: false })).toContain('Studio')
  })
  it('puts a style on, with one part of it otherwise', () => {
    expect(readStyle({ style: 'paper', look: '0A7D5A', corners: 'round' })).toEqual({ ...STYLES.paper, look: '#0a7d5a', corners: 'round' })
  })
  it('takes a side bar in the colour of the business, taken deep, and no other word for it', () => {
    expect(readStyle({ frame: 'side', side: 'deep' })).toEqual({ frame: 'side', side: 'deep' })
    expect(() => readStyle({ side: 'wine' })).toThrow('own/style.json: side is one of soft, deep')
  })
  it('is taken in once, and what the business picks afterwards stays', () => {
    const box = fresh(), said = { style: 'studio', look: '#0a7d5a' }
    expect(dress(box, said)).toBe(true)
    expect(house(box)).toMatchObject({ look: '#0a7d5a', frame: 'side', spacing: 'close' })
    box.patch('house', 'house', { look: 'clay' })
    expect(dress(box, said)).toBe(false)
    expect(house(box).look).toBe('clay')
    expect(dress(box, { ...said, look: '#1d4ed8' })).toBe(true)
    expect(house(box).look).toBe('#1d4ed8')
  })
  it('stays as it is while somebody else looks after it, and is the business\'s again when they let go', () => {
    const box = fresh(), said = { style: 'press', look: '#e4572e', keeps: 'Tarn Agency' }
    dress(box, said); const was = structuredClone(house(box)), owner = box.all('person').find((one) => one.access === 'owner')!
    const now: House = { ...was, look: 'moss' }
    expect(mayWrite(box, owner.id, { of: 'house', was, now })).toContain('Tarn Agency')
    expect(mayWrite(box, owner.id, { of: 'house', was, now: { ...was, keeps: undefined } })).toContain('own/style.json')
    expect(mayWrite(box, owner.id, { of: 'house', was, now: { ...was, line: 'Another line' } })).toBe(true)
    box.patch('house', 'house', { look: 'moss' }); expect(dress(box, said)).toBe(true); expect(house(box).look).toBe('#e4572e')
    expect(dress(box, undefined)).toBe(true); expect(house(box).keeps).toBeUndefined(); expect(house(box).look).toBe('#e4572e')
    expect(heldLook(house(box), { ...house(box), look: 'moss' })).toBeNull()
  })
})

describe('on a server', () => {
  const folder = mkdtempSync(join(tmpdir(), 'bos-style-'))
  afterAll(() => rmSync(folder, { recursive: true, force: true }))
  it('is worn from the first page on, and again after a restart with a newer file', async () => {
    const first = () => bare()
    const one = await serve({ keep: sqliteKeep(folder), first, style: { style: 'gentle', look: '#c026d3' } })
    expect(house(one.box)).toMatchObject({ look: '#c026d3', corners: 'round' }); await one.box.settled(); await one.close()
    const two = await serve({ keep: sqliteKeep(folder), first, style: { style: 'club', look: '#c026d3', keeps: 'Tarn Agency' } })
    expect(house(two.box)).toMatchObject({ corners: 'soft', letters: 'bookish', keeps: 'Tarn Agency' }); await two.close()
  })
})

describe('the logo in the file of a business', () => {
  const gold = { url: '/logo/gold.webp', day: '/logo/deep.webp', flat: '/logo/tones.webp', wide: 1.3, reads: 'any', plain: true, colours: ['#be8f44'], symbol: { url: '/logo/small.webp', wide: 1, reads: 'any' } }
  it('comes in the place of the one that was there, once, and what the business picks afterwards stays', () => {
    const box = fresh(); box.patch('house', 'house', { logo: { url: '/logo.png', wide: 1, reads: 'light', rough: true } })
    expect(dress(box, { look: '#2c103d', logo: gold })).toBe(true); expect(house(box).logo).toEqual(gold); expect(dress(box, { look: '#2c103d', logo: gold })).toBe(false)
    box.patch('house', 'house', { logo: { url: '/other.png', wide: 1, reads: 'any' } }); expect(dress(box, { look: '#2c103d', logo: gold })).toBe(false); expect(house(box).logo!.url).toBe('/other.png')
  })
  it('takes a picture and nothing that could be more than one', () => {
    for (const logo of ['/logo.png', { ...gold, url: 'javascript:alert(1)' }, { ...gold, wide: 0 }, { ...gold, reads: 'both' }]) expect(() => readStyle({ logo })).toThrow(/logo is/)
  })
})
