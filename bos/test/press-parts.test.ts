// The presser's parts add up only when every page was pressed by exactly one of them: a page left out on purpose, a page
// pressed twice and a part of an older build are each named.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { addUp, pagesOfPart, parsePart, summary, told } from '../bin/press-parts.mjs'

const PAGES = ['home', 'shop', 'orders', 'people', 'roles']
const part = (at: number, of = 2, pages: string[] = pagesOfPart(PAGES, { at, of }), build = 'now') =>
  ({ name: `press-part-${at}of${of}.json`, report: { build, measuredPages: pages.length, totalPressed: pages.length * 3, pages: pages.map((name) => ({ page: { name }, status: 'measured' })), faults: [] } })

describe('the presser in parts', () => {
  it('shares every page out once, and the parts add up', () => {
    const { wrong, report } = addUp(PAGES, [part(1), part(2)], 'now')
    expect(wrong).toEqual([])
    expect([report.measuredPages, report.totalPressed]).toEqual([5, 15])
  })
  it('names a page no part pressed: one left out on purpose, or a whole part missing', () => {
    expect(addUp(PAGES, [part(1, 2, ['home', 'roles']), part(2)], 'now').wrong).toEqual(['orders: pressed by no part'])
    expect(addUp(PAGES, [part(1)], 'now').wrong).toEqual(['shop: pressed by no part', 'people: pressed by no part'])
  })
  it('names a page two parts pressed, and a part that pressed an older build', () => {
    expect(addUp(PAGES, [part(1), part(2, 2, ['shop', 'people', 'home'])], 'now').wrong).toEqual(['home: pressed by 2 parts (press-part-1of2.json, press-part-2of2.json)'])
    expect(addUp(PAGES, [part(1), part(2, 2, undefined, 'before')], 'now').wrong).toEqual(['press-part-2of2.json: it pressed another build than the one here'])
  })
  it('does not count a page the presser could not open', () => {
    const second = part(2); second.report.pages[0] = { page: { name: 'shop' }, status: 'not-measured' }
    expect(addUp(PAGES, [part(1), second], 'now').wrong).toEqual(['shop: pressed by no part'])
  })
  it('takes a part only as a part of a number', () => {
    expect(parsePart('2/4')).toEqual({ at: 2, of: 4 })
    for (const wrong of ['0/4', '5/4', '2', '2/0']) expect(() => parsePart(wrong)).toThrow('--part')
  })
})

describe('what was pressed is said as it was', () => {
  it('counts a control once however many pages show it, and says why the rest were left', () => {
    const page = (...controls: [string, boolean, string?][]) => ({ controls: controls.map(([key, pressed, why]) => ({ key, pressed, why })) })
    const said = told({ pages: [page(['menu', true], ['save', true], ['wipe', false, 'skipped:blocked']), page(['menu', false, 'seen:pressed-before'], ['row 9', false, 'limit:perGroup'], ['deeper', false])] })
    expect(said).toMatch(/^5 different controls, 2 pressed, 3 left out: /)
    for (const part of ['1 because it is not safe to press them', '1 because they are further rows', '1 because they are on a screen only a press leads to']) expect(said).toContain(part)
  })
})

it('a run names the pages it did not see', () => {
  const said = summary({ asked: ['home', 'shop'], notSeen: [{ id: 'shop', why: 'Shop is switched off' }], pages: [{ controls: [{ key: 'a', pressed: true }] }] })
  expect(said).toBe('2 pages: 1 seen, 1 not seen (shop). 1 different controls, 1 pressed, 0 left out')
})

describe('taking an update on a client\'s machine', () => {
  it('runs the everyday check there and presses nothing', () => {
    const call = readFileSync(resolve(import.meta.dirname, '../bin/follow.mjs'), 'utf8').split('\n').find((line) => line.includes('checkApp,'))!
    expect(call).toContain("'--built'")
    expect(call).not.toMatch(/'--(release|press|part)'/)
  })
})
