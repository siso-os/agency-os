// origin: siso build
// Verifies the lazy living grounds (caldera, dusk-tide): catalogue entries, size budget (<12 KB), and weak-device gate.
import { statSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { GROUNDS, LIVING_GROUNDS } from '../src/grounds/index.ts'
import { isWeakDevice } from '../src/grounds/use-caldera.ts'

describe('living grounds', () => {
  it('registers caldera and dusk-tide as dark-backed living grounds', () => {
    expect(LIVING_GROUNDS).toContain('caldera')
    expect(LIVING_GROUNDS).toContain('dusk-tide')
    expect(GROUNDS.caldera.kind).toBe('living')
    expect(GROUNDS.caldera.text).toBe('white')
    expect(GROUNDS['dusk-tide'].kind).toBe('living')
    expect(GROUNDS['dusk-tide'].text).toBe('white')
  })

  it('keeps each lazy shader module strictly under 12 KB', () => {
    const calderaBytes = statSync(fileURLToPath(new URL('../src/grounds/caldera.ts', import.meta.url))).size
    const duskBytes = statSync(fileURLToPath(new URL('../src/grounds/dusk-tide.ts', import.meta.url))).size
    expect(calderaBytes).toBeLessThan(12 * 1024)
    expect(duskBytes).toBeLessThan(12 * 1024)
  })

  it('detects weak devices without throwing when navigator is missing or sparse', () => {
    const orig = Object.getOwnPropertyDescriptor(globalThis, 'navigator')
    Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { hardwareConcurrency: 2 } })
    expect(isWeakDevice()).toBe(true)
    Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { hardwareConcurrency: 8, connection: { saveData: true } } })
    expect(isWeakDevice()).toBe(true)
    Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { hardwareConcurrency: 8, deviceMemory: 8 } })
    expect(isWeakDevice()).toBe(false)
    if (orig) Object.defineProperty(globalThis, 'navigator', orig)
  })
})
