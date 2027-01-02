// @vitest-environment jsdom
// A phone shows the first lines of a long list at once: they are the same lines the whole list begins with, and the whole list follows by itself.
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Kind, Row, Table } from '../workspace/src/base/model.ts'
import { hasWorked, worked } from '../workspace/src/base/worked.ts'
import { removeVariant } from '../workspace/src/goods/kinds.ts'
import { variantRows } from '../workspace/src/goods/left.ts'
import { firstThings, inOrder, thingsIn, thingsOf, type Thing } from '../workspace/src/goods/list.ts'
import { FEW, useMore, useThings, useThingsSoon } from '../workspace/src/goods/use.ts'
import { useWins } from '../workspace/src/wins/use-news.ts'

globalThis.IS_REACT_ACT_ENVIRONMENT = true
const table: Table = { id: 't', name: 'Things', one: 'Thing', icon: 'Table2', order: 1, by: 'me', at: 1, views: [], fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'price', name: 'Price', type: 'money', currency: 'GBP' }, { id: 'fam', name: 'Family', type: 'text' }, { id: 'n', name: 'Left', type: 'number' }], sell: { price: 'price', family: 'fam' }, stock: { field: 'n', moves: [] } }
/** Every third is one of four of a family; every `gone`th is sold out. */
const shop = (many: number, gone: number, source = memorySource()) => { const held = bare({}); return new Box(source, { ...held, table: [table], row: Array.from({ length: many }, (_, n): Row => ({ id: `r${n}`, table: 't', order: n, by: 'me', at: 1, made: 1, values: { name: `Thing ${n}`, price: 10 + n, n: n % gone ? 3 : 0, ...(n % 3 ? {} : { fam: `F${Math.floor(n / 12)}` }) } })) }) }
const lines = (all: Thing[], few: number) => variantRows(inOrder(all, null), new Set()).slice(0, few).map((one) => ('members' in one ? [one.key, one.stock, one.low, one.high, one.members.map((each) => each.id)] : one.id))

describe('the first lines', () => {
  for (const gone of [2, 5, 9]) it(`are those of the whole list, families as full as there (one in ${gone} sold out)`, () => {
    const box = shop(900, gone), first = firstThings(thingsIn(box), FEW)!
    expect(first.length).toBeLessThan(120); expect(lines(first, 99)).toEqual(lines(thingsOf(box), FEW))
  })
  it('are not guessed where too few are sold out to know them', () => { expect(firstThings(thingsIn(shop(400, 100)), FEW)).toBeUndefined() })
})

describe('on the page', () => {
  let root: Root | undefined; afterEach(() => { act(() => root?.unmount()); root = undefined; vi.useRealTimers() })
  const draw = (box: Box, One: () => null) => { root = createRoot(document.createElement('div')); act(() => root!.render(<BoxContext value={box}><One /></BoxContext>)) }
  it('the whole list follows the first lines, and stays while the next one is worked out', async () => {
    vi.useFakeTimers(); const box = shop(900, 4), seen: [number, boolean][] = [], calls = vi.fn()
    draw(box, () => { const { all, part } = useThingsSoon(true); seen.push([all.length, !!part]); calls(all); return null })
    expect(seen[0]![1]).toBe(true); expect(seen[0]![0]).toBeLessThan(120)
    await act(async () => { await vi.advanceTimersByTimeAsync(5_000) }); expect(seen.at(-1)).toEqual([900, false]); expect(calls.mock.lastCall![0]).toEqual(thingsOf(box))
    act(() => box.patch('row', 'r1', { values: { ...box.one('row', 'r1')!.values, price: 77 } })); expect(seen.at(-1)).toEqual([900, false])
    await act(async () => { await vi.advanceTimersByTimeAsync(5_000) }); expect((calls.mock.lastCall![0] as Thing[]).find((one) => one.id === 'r1')!.price).toBe(7700)
    expect(seen.slice(1).every(([, part], n, all) => !part || all.slice(0, n).every(([, before]) => before))).toBe(true)
  })
  it('whoever searches, and a short list, get all of it at once', () => {
    const seen: [number, boolean][] = []; draw(shop(900, 4), () => { const { all, part } = useThingsSoon(false); seen.push([all.length, !!part]); return null }); act(() => root!.unmount())
    draw(shop(200, 4), () => { const { all, part } = useThingsSoon(true); seen.push([all.length, !!part]); return null }); expect([...new Set(seen.map(String))]).toEqual(['900,false', '200,false'])
  })
  it('two parts of a page share one list', () => { const box = shop(20, 4), got: Thing[][] = []; draw(box, () => { got.push(useThings()); got.push(useThings()); return null }); expect(new Set(got).size).toBe(1) })
  it('a few lines are drawn first and the rest of a step in bites', async () => {
    vi.useFakeTimers(); vi.stubGlobal('IntersectionObserver', class { observe() {} disconnect() {} }); const seen: number[] = []
    draw(shop(1, 2), () => { seen.push(useMore(500, 'a', 0, FEW).to); return null }); expect(seen).toEqual([14])
    for (let n = 0; n < 9; n++) await act(async () => { await vi.advanceTimersByTimeAsync(200) }); expect(seen.slice(0, 3)).toEqual([14, 28, 42]); expect(seen.at(-1)).toBe(84); vi.unstubAllGlobals()
  })
})

it('what was worked out is kept until something it is made from is another', () => {
  const box = {}, work = vi.fn(() => ({})), a = worked(box, 'x', [1, 'a'], work); expect(worked(box, 'x', [1, 'a'], work)).toBe(a); expect(work).toHaveBeenCalledTimes(1)
  expect([hasWorked(box, 'x', [1, 'a']), hasWorked(box, 'x', [2, 'a']), hasWorked({}, 'x', [1, 'a'])]).toEqual([true, false, false]); expect(worked(box, 'x', [2, 'a'], work)).not.toBe(a)
})

it('lists that are still to come are asked for side by side, each once', async () => {
  const asked: Kind[] = [], free: (() => void)[] = [], source = { ...memorySource(), deferred: { counts: { row: 1, order: 1, bill: 1 }, load: (kind: Kind) => { asked.push(kind); return new Promise<Record<string, unknown>>((done) => { free.push(() => done({ [kind]: [{ id: 'one' }] })) }) }, refresh: () => {} } }
  const held = bare({}), box = await Box.open({ ...source, read: async () => held } as never, () => held), wait = () => { try { box.require(['row', 'order', 'bill']); return undefined } catch (coming) { return coming as Promise<unknown> } }
  expect(box.away(['row'])).toBe(true); const first = wait(); expect(asked).toEqual(['row', 'order', 'bill']); void wait(); expect(asked).toHaveLength(3)
  free.forEach((go) => go()); await first; expect(wait()).toBeUndefined(); expect(box.away()).toBe(false)
}, 20_000)

it('a product can be changed while the orders are still on their way', async () => {
  const from = shop(40, 4), held = { ...bare({}), table: [table], row: [...from.all('row')] }, box = await Box.open({ ...memorySource(), read: async () => held, deferred: { counts: { order: 1, bill: 1, payment: 1 }, load: () => new Promise(() => {}), refresh: () => {} } } as never, () => held)
  expect(box.away()).toBe(true); expect(thingsOf(box)).toHaveLength(40)
  box.patch('row', 'r1', { values: { ...box.one('row', 'r1')!.values, price: 5 } }); expect(box.one('row', 'r1')!.values.price).toBe(5)
  expect(removeVariant(box, 'r3')).toBe(true); expect(thingsOf(box).find((one) => one.id === 'r3')!.family).toBe('')
})

it('what was reached is only counted once the orders are here', async () => {
  vi.useFakeTimers(); const held = { ...bare({}), table: [table] }; let free = () => {}
  const box = await Box.open({ ...memorySource(), read: async () => held, deferred: { counts: { order: 1 }, load: () => new Promise((done) => { free = () => done({ order: [{ id: 'o1', number: '1', who: 'A', state: 'over', by: box.me, at: 1, steps: [], lines: [] }] }) }), refresh: () => {} } } as never, () => held), root = createRoot(document.createElement('div')), looks = vi.spyOn(box, 'all')
  const One = () => { useWins(); return null }; act(() => root.render(<BoxContext value={box}><One /></BoxContext>))
  await act(async () => { await vi.advanceTimersByTimeAsync(2_000) }); expect(looks.mock.calls.some(([kind]) => kind === 'order')).toBe(false)
  void box.ahead(); free(); await act(async () => { await vi.advanceTimersByTimeAsync(2_000) }); expect(box.away()).toBe(false); expect(looks.mock.calls.some(([kind]) => kind === 'order')).toBe(true); act(() => root.unmount()); vi.useRealTimers()
})
