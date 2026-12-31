import { expect, it } from 'vitest'
import type { Clip } from '../workspace/src/base/model.ts'
import { EMPTY_STYLE, type EditFile, type EditItem } from '../workspace/src/studio/edit-types.ts'
import { changesBetween, lengthOf, spansOf, stepClock } from '../workspace/src/studio/changes.ts'
import { filmRef, isLate, layWall, nearestRatio, nextAct, stillOf, titleFrom, wallOrder } from '../workspace/src/studio/engine.ts'

const shot = (id: string, start: number, duration: number): EditItem => ({ id, track: 'video', kind: 'clip', name: id, start, duration, params: { mediaId: id }, source: 'you', reason: '', enabled: true })
const words = (id: string, start: number, text: string, y = 74): EditItem => ({ id, track: 'text', kind: 'caption', name: id, start, duration: 2, params: { text, y }, source: 'you', reason: '', enabled: true })
const edit = (duration: number, items: EditItem[]): EditFile => ({ file: 'a', version: 1, title: 'a', duration, ratio: '9:16', strength: 'more', style: EMPTY_STYLE, cuts: [], items })
const clip = (over: Partial<Clip> = {}): Clip => ({ id: 'c', title: 'c', kind: 'short', ratio: '9:16', state: 'cutting', cutter: 'me', shots: [], versions: [], remarks: [], approvals: [], by: 'x', at: 1, made: 1, ...over })

it('says what changed, and leaves out what only slid along', () => {
  const was = edit(12, [shot('a', 0, 5), shot('b', 5, 4), shot('c', 9, 3), words('w', 5.4, 'Doors 19.30', 90)])
  const now = edit(11, [shot('a', 0, 3), shot('n', 3, 4), shot('b', 7, 4), words('w', 7.4, 'Doors 19.30', 70)])
  expect(changesBetween(was, now).map((one) => `${one.id}`)).toEqual(['a:shorter', 'n:new', 'w:higher', 'c:gone'])
  expect(changesBetween(was, was)).toEqual([])
})
it('names new words with the old ones, and a caption that starts later in the same shot', () => {
  const was = edit(6, [shot('a', 0, 6), words('w', 1, 'Tonight')]), now = edit(6, [shot('a', 0, 6), words('w', 2, 'Tomorrow')])
  expect(changesBetween(was, now)).toMatchObject([{ how: 'words', name: 'Tomorrow', was: 'Tonight' }, { how: 'later', by: 1 }])
})
it('joins the stretches that touch and plays only those', () => {
  const at = (from: number, to: number) => ({ id: `${from}`, of: 'clip' as const, how: 'new' as const, name: '', from, to })
  const spans = spansOf([at(5, 6), at(1, 2), at(2.1, 3), at(0, 10)], 10)
  expect(spans).toEqual([[1, 3], [5, 6]]); expect(lengthOf(spans)).toBe(3)
  expect(stepClock(2.95, 0.1, 10, spans)).toEqual({ at: 5, over: false })
  expect(stepClock(0, 0.1, 10, spans)).toEqual({ at: 1, over: false })
  expect(stepClock(5.95, 0.1, 10, spans)).toEqual({ at: 6, over: true })
  expect(stepClock(9.95, 0.1, 10)).toEqual({ at: 10, over: true })
})
it('keeps every picture in its shape, none over another, the first ones on top', () => {
  const all = Array.from({ length: 9 }, (_, n) => ({ id: `${n}`, ratio: [9 / 16, 1, 16 / 9][n % 3]!, wide: n === 2 || n === 4, words: 60 }))
  for (const width of [358, 700, 1330]) {
    const { laid, high } = layWall(all, width, 16)
    expect(laid[0]).toMatchObject({ x: 0, y: 0 })
    laid.forEach((a, n) => { expect(Math.abs(a.w / a.h - all[n]!.ratio)).toBeLessThan(0.03); expect(a.x + a.w).toBeLessThanOrEqual(width + 1); expect(a.y + a.h).toBeLessThanOrEqual(high)
      for (const z of laid.slice(n + 1)) expect(a.x + a.w <= z.x + 1 || z.x + z.w <= a.x + 1 || a.y + a.h <= z.y + 1 || z.y + z.h <= a.y + 1).toBe(true) })
  }
  expect(layWall(all, 0, 16).laid).toEqual([])
})
it('puts what waits for me first, late before the rest, then what stood out', () => {
  const all = [clip({ id: 'out', state: 'out' }), clip({ id: 'star', state: 'out' }), clip({ id: 'soon', due: '2026-12-27' }), clip({ id: 'late', due: '2026-12-20' }), clip({ id: 'other', cutter: 'you' })]
  expect(wallOrder(all, 'me', '2026-12-25', (id) => (id === 'star' ? 2.9 : 0)).map((one) => one.id)).toEqual(['late', 'soon', 'star', 'other', 'out'])
  expect(isLate(all[3]!, '2026-12-25')).toBe(true); expect(isLate(clip({ state: 'out', due: '2020-01-01' }), '2026-12-25')).toBe(false)
})
it('knows its picture, its film, its next step and what a dropped file is', () => {
  const v = (n: number, more = {}) => ({ id: `v${n}`, label: '', n, by: 'x', at: n, ...more })
  expect(stillOf(clip({ still: 'a', versions: [v(1, { poster: 'one' }), v(2, { poster: 'two' })] }))).toBe('two')
  expect(stillOf(clip({ kind: 'photo', versions: [v(1, { file: 'f1' })] }))).toBe('kept:f1')
  expect(stillOf(clip({ versions: [v(1, { file: 'f1' })], still: 'a' }))).toBe('a'); expect(stillOf(clip())).toBeUndefined()
  expect(filmRef(v(1, { file: 'https://x/y.mp4' }))).toBe('https://x/y.mp4')
  expect(nextAct(clip({ state: 'check' }))).toBe('cut'); expect(nextAct(clip({ state: 'check', versions: [v(1)] }))).toBe('yes')
  expect(nearestRatio(1080, 1920)).toBe('9:16'); expect(nearestRatio(1200, 1000)).toBe('1:1'); expect(nearestRatio(1920, 1080)).toBe('16:9')
  expect(titleFrom('evening_lights-final.v2.MP4')).toBe('Evening lights final v2')
})
