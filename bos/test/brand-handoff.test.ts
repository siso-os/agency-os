// @vitest-environment jsdom
// A business's name, colour and language out of an address: what is taken, what is refused, and that it reaches the page.
import { beforeEach, describe, expect, it } from 'vitest'
import { READABLE, brandColour, brandHandoff, brandName, keptFor, wornBy } from '../src/frame/brand-handoff.ts'
import { actOf, contrast, wearLook } from '../src/frame/own-look.ts'
import { wear } from '../workspace/src/wear.ts'
import { bare } from '../workspace/src/index.ts'

const read = (address: string) => brandHandoff(new URLSearchParams(address))
beforeEach(() => { document.title = 'Before'; document.documentElement.removeAttribute('style'); wearLook(undefined); window.matchMedia ??= (() => ({ matches: false, addEventListener() {}, removeEventListener() {} })) as never })

describe('a business handed over in the address', () => {
  it('dresses the page in its name, colour and language', () => {
    const got = read('?brand=Lotus+Cafe&color=%232d6a4f&lang=vi')!
    expect(got).toEqual({ name: 'Lotus Cafe', look: '#2d6a4f', lang: 'vi', refused: [] })
    const house = bare({ name: 'Workspace', ...wornBy(got) } as never).house![0] as never; wear(house)
    const root = document.documentElement
    expect([document.title, root.lang, root.dataset.look]).toEqual(['Lotus Cafe', 'vi', 'own']); expect(root.style.getPropertyValue('--look-ah')).not.toBe('')
  })
  it.each(['red;background:url(evil)', '#2d6a4f;background:url(evil)', 'red', '2d6a4f', '#2d6', '#2d6a4f80', '#2d6a4g', 'var(--x)', '#2d6a4f\n', ''])('refuses %j as a colour', (color) => {
    const got = read(`?brand=Lotus&color=${encodeURIComponent(color)}`)!; expect(got).toEqual({ name: 'Lotus', refused: ['color'] })
  })
  it.each(['<script>alert(1)</script>', 'Lotus<img src=x onerror=alert(1)>', 'a\u0000b', 'Lotus\u202eefaC', 'x'.repeat(61), '   ', '!!!'])('refuses %j as a name, whole', (brand) => {
    const got = read(`?brand=${encodeURIComponent(brand)}&color=%232d6a4f`)!; expect(got).toEqual({ look: '#2d6a4f', refused: ['brand'] })
  })
  it('keeps a name as people write it', () => { for (const name of ['Cà Phê Sen', "Joe's Bar & Grill", '花屋', 'Studio 54']) expect(brandName(name)).toBe(name) })
  it('takes the two languages there are', () => { expect(read('?brand=A&lang=en')!.lang).toBe('en'); for (const lang of ['fr', 'VI', 'vi"><script>', '__proto__']) expect(read(`?brand=A&lang=${encodeURIComponent(lang)}`)).toEqual({ name: 'A', refused: ['lang'] }) })
  it('says nothing where no business is named', () => { expect(read('')).toBeNull(); expect(read('?lang=vi&look=harbour')).toBeNull() })
  it('keeps words readable on every colour it takes', () => {
    const steps = ['00', '33', '66', '99', 'cc', 'ff']
    for (const r of steps) for (const g of steps) for (const b of steps) { const hex = brandColour(`#${r}${g}${b}`); if (!hex) continue; const { fill, on } = actOf(hex); expect(contrast(fill, on), hex).toBeGreaterThanOrEqual(READABLE) }
    for (const hex of ['#ffff00', '#ffffff', '#000000', '#808080']) expect(brandColour(hex), hex).toBe(hex)
  })
  it('keeps two businesses apart in one browser', () => { expect(keptFor('ws-store')).toBe('ws-store'); expect(keptFor('ws-store', 'Lotus Cafe')).toBe(keptFor('ws-store', 'lotus cafe')); expect(keptFor('ws-store', 'Lotus')).not.toBe(keptFor('ws-store', 'Tide')) })
})
