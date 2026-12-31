// A little drawing named in a made-up business is one we have: an unknown name would quietly become a sheet of paper.
import { expect, it } from 'vitest'
import { GLYPH_NAMES } from '../workspace/src/base/glyph-names.ts'
import type { Start } from '../workspace/src/base/model.ts'
import { sample } from '../workspace/src/sample.ts'
import { agency } from '../workspace/src/sample/agency/open.ts'
import { shop } from '../workspace/src/sample/shop/open.ts'

const NAMES = new Set<string>(GLYPH_NAMES)
/** Every `icon` and `mark` in it that is written as a name, or as a name and a tone. */
function named(one: unknown, at: string, out: string[]): void {
  if (Array.isArray(one)) return one.forEach((each) => named(each, at, out))
  if (!one || typeof one !== 'object') return
  for (const [key, value] of Object.entries(one)) if ((key === 'icon' || (key === 'mark' && at === 'house')) && typeof value === 'string' && /^[A-Z]\w+(:\w+)?$/.test(value)) { if (!NAMES.has(value.split(':')[0]!)) out.push(`${at}: ${value}`) } else named(value, at, out)
}
it.each<[string, () => Start | Promise<Start>]>([['Common', () => sample()], ['the shop', () => shop()], ['the agency', () => agency()]])('%s names only drawings we have', async (_name, first) => {
  const out: string[] = []; for (const [of, all] of Object.entries(await first())) named(all, of, out)
  expect([...new Set(out)]).toEqual([])
})
