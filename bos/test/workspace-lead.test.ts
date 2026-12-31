// origin: a partner's tests, set on the box. What is worth pushing and why, what waits, and the team's week against its target.
import { describe, expect, it } from 'vitest'
import type { Order, Outlet, Pitch, Stint } from '../workspace/src/base/model.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { lacking, toPassOn, todoOf, waitsOf } from '../workspace/src/marketing/next.ts'
import { setAim, wrote } from '../workspace/src/marketing/acts.ts'
import { addDays, stamp } from '../workspace/src/marketing/post.ts'
import { placesOf, pushes, ranked, sitsOf, soldBy, type Cand } from '../workspace/src/marketing/push.ts'
import { doneOf, percentOf, weekOf } from '../workspace/src/marketing/team.ts'
import { sample } from '../workspace/src/sample.ts'
import { dayKey } from '../workspace/src/fields/values.ts'
import { goodsOf } from '../workspace/src/till/goods.ts'

const one = (id: string, part: Partial<Cand> = {}): Cand => ({ id, name: id, sold: 0, season: 0, years: 0, level: 10, ...part }), TODAY = '2026-12-24', open = () => new Box(memorySource(), sample())
describe('what to push', () => {
  it('places nothing at 0, and equals in the middle of their place', () => { expect(placesOf([0, 5, 5, 10])).toEqual([0, .5, .5, .875]); expect(placesOf([])).toEqual([]) })
  it('leaves out what is sold out, whatever it sells, and keeps what nobody counts', () => { expect(ranked([one('gone', { sold: 99, level: 0 }), one('there', { sold: 20 }), one('bread', { sold: 20, level: undefined })], false).map((each) => each.id)).toEqual(['bread', 'there']) })
  it('counts what is kept of the price only for whoever sees costs, and gives it to nobody else', () => {
    const all = [one('a', { sold: 10, margin: .1 }), one('b', { sold: 10, margin: .6 })], seen = ranked(all, true), blind = ranked(all, false)
    expect(seen[0]).toMatchObject({ id: 'b', margin: .6 }); expect(seen[0]!.why).toContainEqual({ is: 'margin', percent: 60 }); expect(blind.map((each) => each.id)).toEqual(['a', 'b']); expect(JSON.stringify(blind)).not.toContain('margin')
  })
  it('says the season first when the same weeks sold well before', () => { const [first] = ranked([one('fan', { sold: 5, season: 60, years: 2 }), one('pan', { sold: 4, season: 0, years: 2 })], false); expect(first).toMatchObject({ id: 'fan', angle: 'season' }); expect(first!.why[0]).toEqual({ is: 'season', n: 30, years: 2 }) })
  it('leaves out what has nothing to say for it, also when it keeps a lot', () => { expect(ranked([one('dull', { sold: 1, margin: .9 }), one('good', { sold: 9 })], true).map((each) => each.id)).toEqual(['good']) })
  it('puts what sits before what is slow before what is fine', () => { const all = ranked([one('fine', { sold: 3 }), one('slow', { sold: 3, sits: 'slow' }), one('stuck', { sold: 3, sits: 'stuck' })], false); expect(all.map((each) => each.id)).toEqual(['stuck', 'slow', 'fine']); expect(ranked([one('left', { sits: 'stuck' })], false)[0]!.angle).toBe('clear') })
  it('knows how long stock lasts at the pace it goes', () => { expect([sitsOf(10, 0, 200), sitsOf(10, 0, 20), sitsOf(50, 20, 200), sitsOf(30, 9, 200), sitsOf(5, 9, 200), sitsOf(undefined, 0, 900), sitsOf(0, 3, 900)]).toEqual(['stuck', undefined, 'slow', 'slow', undefined, undefined, undefined]) })
  it('reads what went out: not drafts, not what was called off, less what came back, and years before only in the same weeks', () => {
    const order = (id: string, day: string, count: number, part: Partial<Order> = {}): Order => ({ id, number: id, who: '', currency: 'GBP', state: 'over', steps: [], taxIn: true, by: 'a', at: Date.parse(`${day}T12:00:00`), lines: [{ id: 'l', words: 'Pan', count, price: 1200, tax: '20', stock: 'pan' }], ...part })
    const { late, season, years } = soldBy([order('1', '2026-12-01', 3), order('2', '2026-12-02', 9, { state: 'draft' }), order('3', '2026-12-02', 9, { state: 'cancelled' }), order('4', '2026-12-03', 5, { back: [{ id: 'b', by: 'a', at: 1, lines: [{ line: 'l', count: 2 }] }] }), order('5', '2026-08-01', 50), order('6', '2026-01-05', 7), order('7', '2024-12-30', 4), order('8', '2025-07-05', 70)], TODAY, () => 400, 'GBP')
    expect(late.get('pan')).toEqual({ units: 6, net: 6000, cost: 2400 }); expect(season.get('pan')).toBe(11); expect(years).toBe(2)
  })
  it('reads the made-up shop: reasons for each, and no cost where none is known', () => { const box = open(), { list, costs, of } = pushes(box, goodsOf(box), dayKey(Date.now())); expect(list.length).toBeGreaterThan(0); expect(list.every((each) => each.why.length > 0)).toBe(true); expect(of).toBeGreaterThanOrEqual(list.length); expect(costs).toBe(true)
    box.patch('table', 'counter', { stock: { ...box.one('table', 'counter')!.stock!, cost: undefined } }); expect(pushes(box, goodsOf(box), dayKey(Date.now())).costs).toBe(false) })
})
describe('what waits, and what to do next', () => {
  it('has one line for each thing that waits, each to its own list', () => { const box = open(), all = waitsOf(box, stamp(new Date())); expect(all.find((each) => each.is === 'failed')).toMatchObject({ n: 1, bad: true, to: ['posts', 'all', 'failed'] }); expect(all.every((each) => each.n > 0)).toBe(true); for (const each of box.all('pitch')) box.drop('pitch', each.id); for (const each of box.all('outlet')) box.drop('outlet', each.id); for (const each of box.all('copy')) box.drop('copy', each.id); expect(waitsOf(box, stamp(new Date()))).toEqual([]) })
  it('passes a post on once: written down, it leaves the list, and undo brings it back', () => { const box = open(), today = dayKey(Date.now()), before = toPassOn(box, today).waits; expect(before.map((each) => each.id)).toContain('post-buns'); wrote(box, { did: 'again', words: 'Buns', pitch: 'post-buns', to: ' The bakers ' }); expect(box.all('stint').at(-1)).toMatchObject({ to: 'The bakers', by: box.me }); expect(toPassOn(box, today).waits.map((each) => each.id)).not.toContain('post-buns'); box.undo(); expect(toPassOn(box, today).waits).toHaveLength(before.length) })
  it('puts what is wrong first on one list, and says nothing of what cannot be known', () => { const box = open(), { facts: _facts, words: _words, ...plain } = box.one('table', 'counter')!.sell!; box.patch('table', 'counter', { sell: plain }); const all = todoOf(box, goodsOf(box), stamp(new Date())); expect(all[0]!.is).toBe('failed'); expect(all.map((each) => each.is)).toContain('again'); expect(all.map((each) => each.is)).not.toContain('facts'); expect(lacking(box, goodsOf(box), 'words').n).toBeUndefined(); box.patch('table', 'counter', { sell: { ...box.one('table', 'counter')!.sell!, facts: ['kind'], words: 'code' } }); expect(lacking(box, goodsOf(box), 'words').n).toBe(0) })
})
describe('the week of the team', () => {
  const outlets: Outlet[] = [{ id: 'p', net: 'facebook', name: 'Page', by: 'a', at: 1 }], at = (day: string) => Date.parse(`${day}T12:00:00`), stint = (id: string, day: string, part: Partial<Stint> = {}): Stint => ({ id, did: 'web', words: id, by: 'a', at: at(day), ...part })
  const pitch: Pitch = { id: 'x', words: 'Out', state: 'yes', to: [{ outlet: 'p', state: 'out', at: at('2026-12-22'), by: 'b' }], by: 'a', at: at('2026-12-20') }
  it('counts posts that went out by themselves, and what was passed on as other pages', () => { const done = doneOf([stint('s', '2026-12-21'), stint('g', '2026-12-23', { did: 'again', pitch: 'x' }), stint('f', '2026-12-23', { did: 'photos' })], [pitch], outlets), week = weekOf(done, {}, outlets, TODAY), of = (key: string) => [...week.on, ...week.did, ...week.who].find((each) => each.key === key); expect(week.all).toBe(4); expect(of('on:facebook')).toMatchObject({ done: 1, aim: 5, percent: 20, usual: true }); expect(of('on:others')!.done).toBe(1); expect(of('did:photos')!.done).toBe(1); expect(of('who:b')).toMatchObject({ done: 1, aim: 10 }); expect(of('did:other')!.percent).toBeUndefined() })
  it('runs Monday to Sunday, with the three weeks before beside it', () => { const done = doneOf([stint('sun', '2026-12-20'), stint('mon', '2026-12-21'), stint('old', '2026-11-29'), stint('next', '2026-12-28')], [], outlets), week = weekOf(done, {}, outlets, TODAY); expect(week.span).toEqual({ from: '2026-12-21', until: '2026-12-27' }); expect(week.on[0]!.weeks.map((each) => each.done)).toEqual([0, 0, 1, 1]); expect(weekOf(done, {}, outlets, addDays(TODAY, -7)).all).toBe(1) })
  it('takes one person’s own target before the common one, and gives the usual back', () => { const done = doneOf([stint('s', '2026-12-21')], [], outlets); expect(weekOf(done, { 'who:*': 4 }, outlets, TODAY).who[0]).toMatchObject({ aim: 4, percent: 25 }); expect(weekOf(done, { 'who:*': 4, 'who:a': 2 }, outlets, TODAY).who[0]).toMatchObject({ aim: 2, usual: false }); const box = open(); setAim(box, 'did:post', 3); expect(box.one('house', 'house')!.aims).toEqual({ 'did:post': 3 }); setAim(box, 'did:post', undefined); expect(box.one('house', 'house')!.aims).toEqual({}); expect([percentOf(7, 10), percentOf(12, 10), percentOf(3, 0)]).toEqual([70, 120, undefined]) })
})
