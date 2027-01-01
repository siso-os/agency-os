// The round through every page: it reaches each page there is, once; and each page has a guide in both languages that names only buttons the app has.
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { modulesFor } from '../workspace/src/all.tsx'
import { placeLine } from '../workspace/src/base/wall.ts'
import dutyEn from '../workspace/src/every-page/duty-en.ts'
import dutyVi from '../workspace/src/every-page/duty-vi.ts'
import en from '../workspace/src/every-page/guide-en.ts'
import vi from '../workspace/src/every-page/guide-vi.ts'
import { guideOf, type Guides } from '../workspace/src/every-page/guides.ts'
import { chaptersOf, restOf } from '../workspace/src/every-page/list.ts'
import { readIn } from '../workspace/src/every-page/play.ts'
import { mainOf } from '../workspace/src/every-page/whose.ts'

const every = modulesFor('en'), ids = every.map((one) => one.id).sort(), stops = (chapters: ReturnType<typeof chaptersOf>) => chapters.flatMap((one) => one.stops)
const root = join(import.meta.dirname, '../workspace')
/** Everything the app says somewhere, as it stands in its code: the example's own words, the tests and the guides themselves do not count. */
const said = () => {
  const all = new Set<string>()
  for (const name of readdirSync(root, { recursive: true }) as string[]) {
    if (!/\.tsx?$/.test(name) || /\.(test|spec)\./.test(name) || /(^|\/)(node_modules|sample|every-page|dist)\//.test(name)) continue
    for (const [, one, two] of readFileSync(join(root, name), 'utf8').matchAll(/'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"/g)) all.add((one ?? two ?? '').replaceAll("\\'", "'"))
  }
  return all
}

describe('the round through every page', () => {
  it('has every page of an example that shows them all, once each', () => {
    expect(stops(chaptersOf(every, every, { all: true }, 'en')).map((one) => one.id).sort()).toEqual(ids)
  })
  it('hands on what one example has no use for, in an order the next one keeps', () => {
    const open = every.filter((one) => !['till', 'goods', 'stock', 'haravan', 'debts'].includes(one.id)), first = stops(chaptersOf(open, open, { all: true }, 'en')), rest = restOf(every, first)
    expect([...first.map((one) => one.id), ...rest].sort()).toEqual(ids)
    expect(stops(chaptersOf([], every, { only: rest }, 'en')).map((one) => one.id)).toEqual(rest)
    expect(rest.at(-1)).toBe('haravan')
  })
  it('leaves a page that stands empty here for the example that has it full, and shows it once', () => {
    const first = stops(chaptersOf(every, every, { all: true, leave: ['help', 'hiring'] }, 'en')).map((one) => one.id), rest = restOf(every, stops(chaptersOf(every, every, { all: true, leave: ['help', 'hiring'] }, 'en')))
    expect(first).not.toContain('help'); expect([...rest].sort()).toEqual(['help', 'hiring']); expect([...first, ...rest].sort()).toEqual(ids)
  })
  it('leaves out what stands in no menu in somebody’s own house, but for papers and settings', () => {
    const mine = stops(chaptersOf(every, every, {}, 'en')).map((one) => one.id), aside = every.filter((one) => one.aside).map((one) => one.id)
    expect(aside.filter((id) => mine.includes(id)).sort()).toEqual(['paper', 'settings'])
  })
  it('says in a line what each page is for, in both languages', () => {
    const mute = (['en', 'vi'] as const).flatMap((lang) => modulesFor(lang).filter((one) => !(one.line ?? placeLine(one.id, lang))).map((one) => `${lang} ${one.id}`))
    expect(mute).toEqual([])
  })
})

describe('what its card says', () => {
  it('is there in both languages for each page: what the owner does, and what the team does', () => {
    for (const all of [dutyEn, dutyVi] as Record<string, readonly string[]>[]) {
      expect(Object.keys(all).sort()).toEqual(ids)
      for (const [id, two] of Object.entries(all)) { expect([2, 3], id).toContain(two.length); // A third, for a job that only looks.
        expect(two[0], id).not.toBe(two[1]); for (const one of two) { expect(one.length, `${id}: ${one}`).toBeGreaterThan(12); expect(one.length, `${id}: ${one}`).toBeLessThanOrEqual(130) } }
    }
  })
  it('stands long enough to be read when it plays by itself, and never for ages', () => {
    expect(readIn('Open')).toBeGreaterThanOrEqual(2_600); expect(readIn('word '.repeat(300))).toBeLessThanOrEqual(9_000)
  })
})

describe('the pages that matter most', () => {
  it('begin with Home and what this house has in front, twelve at most, and only what is there', () => {
    expect(mainOf(ids, ['till', 'goods']).slice(0, 3)).toEqual(['home', 'till', 'goods'])
    expect(mainOf(ids)).toHaveLength(12); expect(mainOf(['home', 'money'], ['till'])).toEqual(['home', 'money'])
  })
})

describe('the guide of each page', () => {
  it('stands in both languages, for the pages there are and for no other', () => {
    expect(Object.keys(en).sort()).toEqual(ids)
    expect(Object.keys(vi).sort()).toEqual(ids)
  })
  it('has three steps of a line or two', () => {
    for (const steps of [...Object.values(en as Guides), ...Object.values(vi as Guides)]) { expect(new Set(steps).size).toBe(3); for (const step of steps) { expect(step.length).toBeGreaterThan(12); expect(step.length, step).toBeLessThan(150) } }
  })
  it('names only what is written somewhere in the app, letter for letter', () => {
    const all = said(), missing = Object.entries({ en, vi } as Record<string, Guides>).flatMap(([lang, guides]) => Object.entries(guides).flatMap(([id, steps]) => steps.flatMap((step) => [...step.matchAll(/“([^”]+)”/g)].map((found) => found[1]!).filter((name) => !all.has(name)).map((name) => `${lang} ${id}: ${name}`))))
    expect(missing).toEqual([])
  })
  it('gives a page of somebody’s own the steps that fit any', async () => {
    const guide = await guideOf('own-page', 'vi')
    expect(guide.steps).toHaveLength(3)
    expect((await guideOf('orders', 'en')).steps).toBe((en as Guides).orders)
  })
})
