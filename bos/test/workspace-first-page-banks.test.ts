import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { expect, it } from 'vitest'
import { createVietnamCountryPack } from '../workspace/packages/vietnam/country-pack.ts'
import * as pack from '../workspace/src/base/country-pack.ts'
import { packSummary } from '../workspace/src/base/pack-summary.ts'

const src = resolve(import.meta.dirname, '../workspace/src')
/** Every file of the app that one file brings along when it opens; what is only a type is not there any more. */
function brought(from: string) {
  const all = new Set([from])
  for (const file of all) for (const [, types, path] of readFileSync(file, 'utf8').matchAll(/^(?:import|export)\s+(type\s)?[^'"]*?from\s+['"](\.[^'"]+)['"]/gm)) {
    const at = join(dirname(file), path!)
    if (!types && /\.tsx?$/.test(at) && existsSync(at)) all.add(at)
  }
  return all
}

it('opens the first page without the list of banks: what every page reads does not bring the country file along', () => {
  const box = brought(join(src, 'base/box.ts'))
  expect(box.size).toBeGreaterThan(20)
  expect(box.has(join(src, 'base/pack-summary.ts'))).toBe(true)
  expect([...box].filter((one) => /country-pack|vn-banks/.test(one))).toEqual([])
})

it('says the same of a house\'s pack from both files', () => {
  expect(pack.packSummary).toBe(packSummary)
  const said = packSummary(createVietnamCountryPack())!
  expect(said.transferQr).toBe(true); expect(said.carriers.length).toBeGreaterThan(0); expect(packSummary(undefined)).toBeUndefined()
})
