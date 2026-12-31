// origin: siso build
// Verifies the brand-tinted clay spot catalogue, its files, and the dim state.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { ClaySpot } from '../src/scenery/clay.tsx'
import { describe, expect, it } from 'vitest'
import { readdirSync, statSync } from 'node:fs'
import { CLAY_ALIASES, CLAY_BY_NAME, CLAY_NAMES, CLAY_SPOTS, isClaySpot } from '../src/scenery/clay-data.ts'
import { CLAY_FILES } from '../src/scenery/clay-files.ts'

describe('clay spots', () => {
  it('has unique spots with both English and Vietnamese labels', () => {
    expect(CLAY_SPOTS).toHaveLength(48)
    expect(new Set(CLAY_NAMES).size).toBe(CLAY_SPOTS.length)
    for (const spot of CLAY_SPOTS) {
      expect(spot.label.en.length).toBeGreaterThan(2)
      expect(spot.label.vi.length).toBeGreaterThan(2)
      expect(isClaySpot(spot.name)).toBe(true)
    }
    expect(isClaySpot('missing-spot')).toBe(false)
  })

  it('keeps an old name working with the nearest picture, and shows each picture once', () => {
    for (const [name, of] of Object.entries(CLAY_ALIASES) as [keyof typeof CLAY_ALIASES, (typeof CLAY_NAMES)[number]][]) {
      expect(isClaySpot(name)).toBe(true)
      expect(CLAY_NAMES).not.toContain(name)
      expect(CLAY_NAMES).toContain(of)
      expect(CLAY_FILES[name]).toBe(CLAY_FILES[of])
      expect(CLAY_BY_NAME[name].label).toBe(CLAY_BY_NAME[of].label)
      expect(renderToStaticMarkup(createElement(ClaySpot, { name }))).toContain(CLAY_FILES[of].paint)
    }
    expect(new Set(CLAY_NAMES.map((name) => CLAY_FILES[name].shape)).size).toBe(CLAY_NAMES.length)
  })

  it('reuses one form and one mask across award finishes', () => {
    for (const name of ['star-medal', 'trophy-cup'] as const) {
      for (const tier of ['brand', 'bronze', 'silver', 'gold'] as const) {
        const html = renderToStaticMarkup(createElement(ClaySpot, { name, tier, size: 28 }))
        expect(html).toContain(`data-tier="${tier}"`)
        expect(html).toContain(CLAY_FILES[name].shape)
        expect(html).toContain(CLAY_FILES[name].paint)
      }
      const dim = renderToStaticMarkup(createElement(ClaySpot, { name, tier: 'gold', dim: true }))
      expect(dim).not.toContain('cl-paint')
    }
  })

  it('has both files of each on disk, and no file that is not drawn', () => {
    const folder = new URL('../src/scenery/clay/', import.meta.url), files = readdirSync(folder).sort()
    expect(Object.keys(CLAY_FILES).sort()).toEqual([...CLAY_NAMES, ...Object.keys(CLAY_ALIASES)].sort())
    expect(files).toEqual(CLAY_NAMES.flatMap((name) => [`${name}-mask.webp`, `${name}.webp`]).sort())
    for (const file of files) expect(statSync(new URL(file, folder)).size, file).toBeLessThan(40_000)
  })
})
