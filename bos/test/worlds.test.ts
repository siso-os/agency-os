import { readFileSync, readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { WORLD_FACTS, WORLD_FILES, WORLD_HOURS, WORLD_LAMPS, WORLD_NAMES } from '../src/scenery/index.ts'

describe('living places', () => {
  it.each(WORLD_NAMES)('%s has eight registered hours and a land mask in one frame', (name) => {
    const dir = new URL(`../src/scenery/worlds/${name}/`, import.meta.url)
    const keys = [...WORLD_HOURS, 'land'] as const
    expect(readdirSync(dir).sort()).toEqual(keys.map(key => key + '.webp').sort())
    expect(new Set(Object.values(WORLD_FILES[name])).size).toBe(9)
    for (const key of keys) {
      const path = key + '.webp'
      expect(WORLD_FILES[name][key]).toContain(`/${name}/${path}`)
      const bytes = readFileSync(new URL(path, dir))
      expect(bytes.length, path).toBeLessThan(key === 'land' ? 40_000 : 60_000)
      // Opaque lossy WebP stores its frame size directly after the VP8 start code.
      expect(bytes.toString('ascii', 8, 16)).toBe('WEBPVP8 ')
      expect([bytes.readUInt16LE(26), bytes.readUInt16LE(28)]).toEqual([2021, 778])
    }
  })
})

it('keeps twilight lighting separate and supplies names and geography for the painter', () => {
  for (const name of WORLD_NAMES) {
    const facts = WORLD_FACTS[name]
    expect(facts.en && facts.vi).toBeTruthy()
    expect(facts.ridge).toBeGreaterThan(0)
    expect(facts.ridge).toBeLessThan(facts.shore ?? 1)
    if (name === 'forest') {
      expect(WORLD_LAMPS[name]).toBeUndefined()
      continue
    }
    expect(WORLD_LAMPS[name]).toContain(`/lamps/${name}.webp`)
    const lamp = readFileSync(new URL(`../src/scenery/worlds/lamps/${name}.webp`, import.meta.url))
    expect(lamp.length).toBeLessThan(40_000)
    expect(lamp.toString('ascii', 8, 16)).toBe('WEBPVP8X')
    expect(lamp[20]! & 16).toBe(16)
    expect([lamp.readUIntLE(24, 3) + 1, lamp.readUIntLE(27, 3) + 1]).toEqual([2021, 778])
  }
})
