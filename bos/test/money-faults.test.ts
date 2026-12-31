// origin: siso build. Ensures every planted money fault still matches one exact anchor in its source file and points at an existing test.
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { applyFault, MONEY_FAULTS } from './money-faults.ts'

const BOS_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')

describe('planted money faults', () => {
  it('has unique ids and valid exact anchors matching existing guard tests', () => {
    const ids = new Set<string>()
    for (const fault of MONEY_FAULTS) {
      expect(ids.has(fault.id), `duplicate id ${fault.id}`).toBe(false)
      ids.add(fault.id)
      const srcPath = join(BOS_ROOT, fault.file)
      const testPath = join(BOS_ROOT, fault.test)
      expect(existsSync(srcPath), `missing source ${fault.file}`).toBe(true)
      expect(existsSync(testPath), `missing test ${fault.test}`).toBe(true)
      const src = readFileSync(srcPath, 'utf8')
      const mutated = applyFault(src, fault)
      expect(mutated).not.toBe(src)
    }
  })

  it('refuses missing, duplicate, or no-op anchors', () => {
    expect(() => applyFault('abc', { id: 'T1', before: 'xyz', after: '123' })).toThrow('anchor not found')
    expect(() => applyFault('aa', { id: 'T2', before: 'a', after: 'b' })).toThrow('more than once')
    expect(() => applyFault('abc', { id: 'T3', before: 'a', after: 'a' })).toThrow('equals anchor')
  })
})
