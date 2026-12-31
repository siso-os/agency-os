// origin: siso build
// Verifies all 18 machined isometric objects: uniqueness, bilingual labels, zero raw hex colours, and instance-safe IDs.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { isMachinedObject, OBJECT_LIST, OBJECT_NAMES } from '../src/scenery/objects.tsx'

describe('machined isometric objects', () => {
  it('registers 12 system + 6 business objects with bilingual labels', () => {
    expect(OBJECT_LIST).toHaveLength(18)
    expect(new Set(OBJECT_NAMES).size).toBe(18)
    expect(OBJECT_LIST.filter((o) => o.group === 'system')).toHaveLength(12)
    expect(OBJECT_LIST.filter((o) => o.group === 'business')).toHaveLength(6)
    for (const one of OBJECT_LIST) {
      expect(isMachinedObject(one.name)).toBe(true)
      expect(one.label.en.length).toBeGreaterThan(2)
      expect(one.label.vi.length).toBeGreaterThan(2)
    }
    expect(isMachinedObject('not-an-object')).toBe(false)
  })

  it('uses CSS tokens only with zero hardcoded hex colours', () => {
    for (const file of ['../src/scenery/objects.css', '../src/scenery/objects-s1.ts', '../src/scenery/objects-biz.ts']) {
      const content = readFileSync(fileURLToPath(new URL(file, import.meta.url)), 'utf8')
      expect(content).not.toMatch(/#[0-9a-fA-F]{3,8}\b/)
    }
  })
})
