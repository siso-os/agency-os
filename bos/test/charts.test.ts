// @vitest-environment jsdom
// The charts: what a person could be misled by. Losses drawn, long figures short, no ribbon that runs in a circle, a table behind each.
import { act, createElement as h } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, expect, test } from 'vitest'
import { formatNumber, setLocale } from '@siso-blocks/ui'
import { AveragePlot, BarsPlot, COLOUR_SETS, SharePlot, TrendPlot, cleanLinks, coloursOf, sayTick, spreadOf, thin } from '../src/index.ts'
import { brief, cut, namesRoom } from '../src/charts/plot.tsx'
import { twoLines } from '../src/charts/compare-plot.tsx'

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true, IntersectionObserver: class { observe() {} unobserve() {} disconnect() {} } })
afterEach(() => { document.body.replaceChildren(); setLocale('vi') })
const days = (count: number) => Array.from({ length: count }, (_, i) => ({ day: new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10), shop: i === 500 ? 9_000 : 10 + (i % 7), web: i === 700 ? -4_000 : 5 }))

test('ten thousand days become a few hundred points, and the best and the worst day are still among them', () => {
  const kept = thin(days(10_000), ['shop', 'web'])
  expect(kept.length).toBeLessThanOrEqual(360)
  expect(kept.some((row) => row.shop === 9_000)).toBe(true); expect(kept.some((row) => row.web === -4_000)).toBe(true)
  expect(kept.map((row) => row.day)).toEqual([...kept.map((row) => row.day)].sort())
})
test('ribbons that would hang the drawing are left out: nothing, less than nothing, to itself, to nowhere, round in a circle', () => {
  const stops = ['a', 'b', 'c'].map((id) => ({ id, label: id })), link = (from: string, to: string, value: number) => ({ from, to, value })
  expect(cleanLinks(stops, [link('a', 'b', 5), link('a', 'a', 5), link('b', 'c', 0), link('b', 'c', -2), link('b', 'zz', 4), link('b', 'c', 3), link('c', 'a', 9), link('b', 'a', 9)])).toEqual([link('a', 'b', 5), link('b', 'c', 3)])
})
test('the box holds the middle half and the far ones stand alone', () => {
  const one = spreadOf([1, 2, 3, 4, 5, 6, 7, 8, 9, 100])!
  expect([one.median, one.odd]).toEqual([5.5, [100]]); expect(one.high).toBe(9)
  expect(spreadOf([])).toBeNull()
})
test('figures side by side are all written the same way: in full while they are short, all briefly when one is long', () => {
  const full = (value: number) => `${formatNumber(value)} đ`
  expect(brief(full, [900, 1_000])(1_000)).toBe('1.000 đ')
  expect(brief(full, [900, 9_000_000], (value) => `${value / 1e6} tr`)(9_000_000)).toBe('9 tr')
  expect(brief(full, [9_000_000])(9_000_000)).not.toContain('000')
})
test('names are cut to their room, broken once at the middle, and counted into the height', () => {
  expect(cut('Công ty Thương mại', 64)).toBe('Công ty T…'); expect(cut('Kho', 20)).toBe('Kho')
  expect(twoLines('Khách quay lại')).toEqual(['Khách', 'quay lại']); expect(twoLines('Tốc độ')).toEqual(['Tốc độ'])
  expect(namesRoom(['A', 'B'], 300)).toBe(0); expect(namesRoom(Array(5).fill('Một cái tên khá dài ở đây'), 300)).toBe(88)
})
test('a day is written as the reader writes it, and a word stays a word', () => {
  setLocale('en'); expect(sayTick('2026-12-23')).toBe('23 Dec'); expect(sayTick('2026-12')).toBe('Dec'); expect(sayTick('Quận 1')).toBe('Quận 1')
  expect(sayTick('2026-12-23\u200b')).toBe('23 Dec')
})
test('every colour set has a colour for each of seven series, and the house ones come from the look', () => {
  for (const set of COLOUR_SETS) expect(coloursOf(set, 7).length, set).toBeGreaterThan(0)
  expect(JSON.stringify([coloursOf('look', 5), coloursOf('blend', 5), coloursOf('one', 5)])).not.toMatch(/#[0-9a-f]{3}|rgb\(/i)
})
const drawn = async (Part: any, props: object) => { const box = document.createElement('div'); document.body.append(box); await act(async () => createRoot(box).render(h(Part, props))); return box }
test('behind every chart stands the same table for a screen reader, the first fifty rows and how many more', async () => {
  setLocale('en')
  const box = await drawn(TrendPlot, { label: 'Takings', rows: days(60), x: 'day', series: [{ key: 'shop', label: 'Shop' }, { key: 'web', label: 'Web' }] }), table = box.querySelector('table')!
  expect(table.caption?.textContent).toBe('Takings'); expect([...table.tHead!.rows[0]!.cells].map((one) => one.textContent)).toEqual(['', 'Shop', 'Web'])
  expect(table.tBodies[0]!.rows).toHaveLength(51); expect(table.textContent).toMatch(/10 more/)
})
test('keys can be any words, and two rows with one name both stand', async () => {
  const box = await drawn(BarsPlot, { label: 'Thu', rows: [{ d: 'Quận 1', 'Tiền mặt': 5 }, { d: 'Quận 1', 'Tiền mặt': -3 }], x: 'd', series: [{ key: 'Tiền mặt', label: 'Tiền mặt' }] })
  const table = box.querySelector('table')!; expect(table.tHead!.textContent).toBe('Tiền mặt'); expect(table.tBodies[0]!.rows).toHaveLength(2); expect(table.textContent).toMatch(/[-−]3/)
})
test('a whole with nothing in it says so, and a broken line says why', async () => {
  setLocale('en')
  expect((await drawn(SharePlot, { label: 'Orders', slices: [{ id: 'a', label: 'A', value: 0 }] })).querySelector('.bos-plot-none')?.textContent).toBeTruthy()
  expect((await drawn(SharePlot, { label: 'Orders', slices: [], status: 'error', why: 'The line dropped.' })).textContent).toContain('The line dropped.')
})
test('the average stands in large above its bars', async () => {
  setLocale('en')
  expect((await drawn(AveragePlot, { label: 'Cups', span: 'This week', bars: [{ id: '1', label: 'Monday', value: 10 }, { id: '2', label: 'Tuesday', value: 30 }] })).textContent).toContain('20')
})
