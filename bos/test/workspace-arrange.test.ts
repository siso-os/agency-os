// Arranging Home (workspace/src/home-board): what a hand on a card means, worked out without a page. The page itself, with its keys and
// what is kept, is in home-board.test.ts.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { fairSpan, fromChoice, isDefaultHomeBoardLayout, placeWidget, resetHomeBoardLayout, resolveHomeBoardLayout, setWidgetSpan, showWidget, toChoice, withoutAway, type HomeWidgetId } from '../workspace/src/home-board/engine.ts'
import { laid } from '../workspace/src/home-board/on-page.ts'
import { columnsAt, widthBeside } from '../workspace/src/home-board/hands.ts'
import { BAND, nearest, pack, reach } from '../workspace/src/home-board/pack.ts'
import { validChoices } from '../workspace/src/yours/choices.ts'

const valid = (key: string, value: unknown) => validChoices({ [key]: { v: 1, value } }, undefined, false)
const SHOP = { isShop: true, hasCapability: ['numbers'] }, start = resetHomeBoardLayout(SHOP), ids = (of = start) => of.widgets.filter((one) => !one.hidden).map((one) => one.id)

describe('a hand on a card of Home', () => {
  it('lays it at a place among those that are seen, and the ones put away keep theirs', () => {
    const away = showWidget(start, 'shop_money', false), next = placeWidget(away, 'today', 1)
    expect(ids(next).slice(0, 3)).toEqual(['needs', 'today', 'cards']); expect(next.widgets.findIndex((one) => one.id === 'shop_money')).toBe(1)
    expect(placeWidget(start, 'needs', 0)).toBe(start); expect(ids(placeWidget(start, 'needs', 99)).at(-1)).toBe('needs'); expect(placeWidget(start, 'nothing' as HomeWidgetId, 2)).toBe(start)
  })
  it('puts one away and takes it out to where it is let go of', () => {
    const away = showWidget(start, 'news', false); expect(ids(away)).not.toContain('news'); expect(showWidget(away, 'news', false)).toBe(away)
    expect(ids(showWidget(away, 'news', true, 0))[0]).toBe('news'); expect(showWidget(showWidget(start, 'news', false), 'news', true)).toEqual(start)
  })
  it('draws the edge to a width it reads well at, and to no other', () => {
    expect([1, 2, 3].map((n) => fairSpan('today', n))).toEqual(['half', 'wide', 'wide']); expect([1, 2, 3].map((n) => fairSpan('needs', n))).toEqual(['wide', 'wide', 'full']); expect(fairSpan('cards', 1)).toBe('full')
    expect([90, 420, 700, 1300, 9000].map((width) => columnsAt(width, 400, 44))).toEqual([1, 1, 2, 3, 3])
    expect(widthBeside(start, 'goals', 1)).toBe('wide'); expect(widthBeside(setWidgetSpan(start, 'goals', 'wide'), 'goals', 1)).toBe('full'); expect(widthBeside(start, 'goals', -1)).toBe('half'); expect(widthBeside(start, 'cards', -1)).toBe('full')
  })
  const board = { columns: 3, column: 300, gap: { x: 44, y: 46 }, from: { x: 0, y: 0 } }
  it('knows beforehand where each card will lie, as the grid of the page lays them', () => {
    const lies = [{ id: 'needs', wide: 3, high: 300 }, { id: 'today', wide: 1, high: 90 }, { id: 'goals', wide: 2, high: 200 }, { id: 'news', wide: 1, high: 80 }]
    expect(pack(lies, board)).toEqual([{ id: 'needs', x: 0, y: 0, w: 988, h: 300 }, { id: 'today', x: 0, y: 346, w: 300, h: 90 }, { id: 'goals', x: 344, y: 346, w: 644, h: 200 }, { id: 'news', x: 0, y: 592, w: 300, h: 80 }])
    // On a tablet a card of three lies over both columns.
    expect(pack(lies, { ...board, columns: 2 }).map(({ x, y, w }) => [x, y, w])).toEqual([[0, 0, 644], [0, 346, 300], [0, 482, 644], [0, 728, 300]])
  })
  it('gives the hand the place nearest to it, and does not waver between two', () => {
    const lies = ['a', 'b', 'c'].map((id) => ({ id, wide: 1, high: 100 }))
    expect(nearest(lies, 'a', { x: 150, y: 50 }, board)).toBe(0); expect(nearest(lies, 'a', { x: 480, y: 60 }, board)).toBe(1); expect(nearest(lies, 'a', { x: 2000, y: 400 }, board)).toBe(2); expect(nearest(lies, 'nobody', { x: 0, y: 0 }, board)).toBe(-1)
    // Half way between two places it keeps the one it has, from either side.
    const between = { x: 322, y: 50 }; expect(nearest(lies, 'a', between, board)).toBe(0); expect(nearest([lies[1]!, lies[0]!, lies[2]!], 'a', between, board)).toBe(1)
    // A low card held beside a high one goes there and stays: the page moving away under the hand does not send it back.
    const mixed = [{ id: 'low', wide: 1, high: 60 }, { id: 'high', wide: 3, high: 300 }], held = { x: 150, y: 260 }, to = nearest(mixed, 'low', held, board); const next = to ? [mixed[1]!, mixed[0]!] : mixed
    expect(nearest(next, 'low', held, board)).toBe(to)
  })
  it('goes by where the finger is on a phone, and by nothing else: in the tray it is put away, in the band above it the page rolls', () => {
    const page = { top: 80, bottom: 844 }, tray = { top: 774, bottom: 838 }, at = (y: number) => reach(y, page, tray)
    // The whole tray, its first line and what is left of the screen under it: put away, and the page stands still.
    for (const y of [774, 775, 806, 838, 844]) expect(at(y), `${y}`).toEqual({ away: true, roll: 0 })
    // The band, down to its last line: it rolls, the faster the nearer, and nothing falls into the tray.
    for (let y = 774 - BAND + 1; y < 774; y++) { expect(at(y).away).toBe(false); expect(at(y).roll).toBeGreaterThan(at(y - 1).roll); expect(at(y).roll).toBeLessThanOrEqual(1) }
    expect(at(773).roll).toBeGreaterThan(.98); expect(at(774 - BAND)).toEqual({ away: false, roll: 0 }); expect(at(400)).toEqual({ away: false, roll: 0 })
    // At the top it goes back up. A page that ends above the tray rolls at its own end.
    expect(at(100).roll).toBeLessThan(0); expect(at(0)).toEqual({ away: false, roll: -1 }); expect(reach(590, { top: 80, bottom: 600 }, tray).roll).toBeGreaterThan(.8)
    // On a desk the tray stands beside the page: the edge of the page is all there is.
    expect(reach(890, { top: 0, bottom: 900 }).away).toBe(false); expect(reach(890, { top: 0, bottom: 900 }).roll).toBeGreaterThan(.8); expect(reach(806, { top: 0, bottom: 900 }).roll).toBe(0)
  })
  it('says the whole order in one sheet of style: on a phone every card is as wide as the page', () => {
    const next = showWidget(setWidgetSpan(start, 'today', 'wide'), 'news', false)
    expect(laid(next, false)).toContain("[data-home-widget='today']{order:5;grid-column:span 2!important}"); expect(laid(next, true)).toContain("[data-home-widget='today']{order:5;grid-column:1/-1!important}"); expect(laid(next, false)).toMatch(/'news'\]\{[^}]*visibility:hidden/)
  })
  it('comes on a phone with what waits right after the numbers, then the day, and the pages last, and knows that as untouched', () => {
    const phone = resetHomeBoardLayout(SHOP, true), ids = phone.widgets.map((one) => one.id)
    expect(ids).toEqual(['shop_money', 'needs', 'today', 'upcoming', 'news', 'goals', 'people', 'moves', 'steps', 'shop_best', 'cards']); expect(new Set(ids)).toEqual(new Set(start.widgets.map((one) => one.id)))
    expect(isDefaultHomeBoardLayout(phone, SHOP, true)).toBe(true); expect(isDefaultHomeBoardLayout(phone, SHOP)).toBe(false); expect(isDefaultHomeBoardLayout(start, SHOP, true)).toBe(false)
  })
  it('says the name of a card once while it is arranged: the heading it hides is the one the list has', () => {
    const read = (path: string) => readFileSync(new URL(`../workspace/src/${path}`, import.meta.url), 'utf8')
    expect(read('home-board/arrange.css')).toContain(':has(> .ws-arr-name) [data-asks] > h2 { display: none; }')
    expect(read('home/asks.tsx')).toMatch(/<section [^>]*data-asks=""[^>]*>\s*<h2 /)
  })
  it('keeps the letters and icons of a card in the tray: the rules of the panel and the tray stop at their own', () => {
    const read = (path: string) => readFileSync(new URL(`../workspace/src/${path}`, import.meta.url), 'utf8')
    expect(read('home-board/arrange.css')).not.toMatch(/\.ws-tray [a-z]/); expect(read('dress/studio.css')).not.toMatch(/\.ws-dp (?:(?:h2|svg|b)\b|button svg \{)/)
    expect(read('dress/studio.css')).toContain('.ws-dp button svg:where(:not(.ws-tray-live svg))')
  })
  it('leaves out what was put away on the other screen, and keeps the order of this one', () => {
    const phone = resetHomeBoardLayout(SHOP, true), desk = placeWidget(showWidget(start, 'news', false), 'moves', 0), next = withoutAway(phone, toChoice(desk))
    expect(next.widgets.map((one) => one.id)).toEqual(phone.widgets.map((one) => one.id)); expect(next.widgets.filter((one) => one.hidden).map((one) => one.id)).toEqual(['news']); expect(withoutAway(phone, toChoice(start))).toBe(phone)
  })
  it('is kept with the person and read back as it was; what nobody could have chosen is not', () => {
    const next = placeWidget(showWidget(setWidgetSpan(start, 'goals', 'full'), 'moves', false), 'goals', 0), kept = toChoice(next)
    expect(resolveHomeBoardLayout(JSON.parse(JSON.stringify(fromChoice(kept))), SHOP)).toEqual(next); expect(valid('home.board.desk', kept)).toBe(true); expect(valid('home.board.phone', kept)).toBe(true)
    for (const bad of [null, 'today', [{ id: 'today' }], [{ id: 'today', span: 'huge' }], [{ id: 5, span: 'half' }]]) expect(valid('home.board.desk', bad), JSON.stringify(bad)).toBe(false)
  })
})
