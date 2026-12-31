// @vitest-environment jsdom
// origin: siso build. Civil days and the server's independent dependency check.
import { act, createElement as h } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import { dayNumber, dayString, delayFor, shiftSpan, spanOf, ticks, travel, wouldLoop, zoomScroll } from '../src/ops/plan-days.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { sample } from '../workspace/src/sample.ts'
import { mayWrite } from '../workspace/src/server/sight.ts'

it('counts civil dates across leap days and clock changes and clamps either end', () => {
  const span = spanOf('2028-02-28T14:30', '2028-03-01')!
  expect(dayString(shiftSpan(span, 'move', 1).from)).toBe('2028-02-29')
  expect(dayNumber('2027-02-29')).toBeUndefined()
  expect(spanOf('2026-03-07', '2026-03-09')!.until - dayNumber('2026-03-07')!).toBe(2)
  expect(shiftSpan(span, 'start', 99).from).toBe(span.until)
  expect(shiftSpan(span, 'end', -99).until).toBe(span.from)
  expect(spanOf(undefined, '2028-03-01')).toEqual({ from: span.until, until: span.until })
})
it('offers the smallest move that clears all inclusive predecessors', () => {
  const source = (until: number) => ({ name: String(until), span: { from: 0, until } })
  expect(delayFor({ from: 8, until: 9 }, [source(10), source(8), { name: 'Undated' }])).toEqual({ name: '10', days: 3 })
  expect(delayFor({ from: 11, until: 14 }, [source(10)])).toBeUndefined()
})
it('walks long chains iteratively and stops even on pre-existing cycles', () => {
  expect(wouldLoop('0', '20000', id => ({ id, waitsFor: [String(Number(id) - 1)] }))).toBe(true)
  expect(wouldLoop('other', 'a', id => ({ id, waitsFor: [id] }))).toBe(false)
})
it('rejects invalid links at write time even when the client skips its own checks', () => {
  const box = new Box(memorySource(), sample({ lang: 'en' }))
  const was = box.one('row', 'site')!
  const write = (waitsFor: string[]) => mayWrite(box, 'ines', { of: 'row', was, now: { ...was, waitsFor, by: 'ines' } })
  expect(write(['spring'])).toBe(true)
  for (const ids of [['site'], ['missing'], ['blue'], ['spring', 'spring']]) expect(write(ids)).not.toBe(true)
  box.patch('row', 'office', { waitsFor: ['site'] })
  box.patch('row', 'spring', { waitsFor: ['office'] })
  expect(write(['spring'])).toContain('wait for itself')
  box.patch('row', 'portal', { bin: Date.now() })
  expect(write(['portal'])).not.toBe(true)
  const point = { id: 'one', name: 'Review', day: '2026-04-01' }
  const mark = (milestones: typeof point[]) => mayWrite(box, 'ines', { of: 'row', was, now: { ...was, milestones, by: 'ines' } })
  expect(mark([point])).toBe(true)
  expect(mark([point, point])).not.toBe(true)
  expect(mark([{ ...point, day: '2026-02-30' }])).not.toBe(true)
  box.patch('person', 'ines', { access: 'guest' })
  expect(write(['brand'])).not.toBe(true)
})

const undo = vi.hoisted(() => vi.fn())
vi.mock('@siso-blocks/bos', async importOriginal => ({
  ...await importOriginal<typeof import('@siso-blocks/bos')>(), useUndo: () => undo,
}))

it('changes both table dates together, preserves times and unrelated edits, and refuses stale Undo', async () => {
  const { Timeline, RowDependencies } = await import('../workspace/src/tables/timeline.tsx')
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  const box = new Box(memorySource(), sample({ lang: 'en', me: 'ines' }))
  box.me = 'ines'
  const host = document.body.appendChild(document.createElement('div')), root = createRoot(host)
  const table = box.one('table', 'projects')!, view = table.views.find(one => one.kind === 'timeline')!
  const row = () => box.one('row', 'site')!, edit = (values: Record<string, unknown>) => box.patch('row', 'site', { values: { ...row().values, ...values } })
  const original = { from: '2026-12-28T09:20', until: '2026-12-31T16:30' }
  const move = () => act(() => { host.querySelector('[data-grip=move]')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })) })
  try {
    edit(original)
    const checkpoint = row().milestones![0]!
    act(() => root.render(h(BoxContext, { value: box }, h(Timeline, { table, view, rows: [row()] }))))
    move()
    expect(dayNumber(row().milestones![0]!.day)).toBe(dayNumber(checkpoint.day)! + 1)
    expect(row().values).toMatchObject({ from: '2026-12-29T09:20', until: '2027-01-01T16:30' })
    act(() => { edit({ name: 'New title' }); undo.mock.calls.at(-1)![0].back() })
    expect(row().milestones![0]).toEqual(checkpoint)
    expect(row().values).toMatchObject({ ...original, name: 'New title' })
    move()
    act(() => { edit({ until: '2027-02-01' }) })
    expect(undo.mock.calls.at(-1)![0].back()).toBeTruthy()
    expect(row().values.until).toBe('2027-02-01')
    act(() => root.render(h(BoxContext, { value: box }, h(RowDependencies, { table, row: row() }))))
    const select = host.querySelector('select')!
    act(() => { select.value = 'spring'; select.dispatchEvent(new Event('change', { bubbles: true })) })
    expect(row().waitsFor).toEqual(['spring'])
    act(() => { box.patch('person', 'ines', { access: 'guest' }) })
    expect(host.querySelector('select')).toBeNull()
    act(() => root.render(h(BoxContext, { value: box }, h(Timeline, { table, view, rows: [row()] }))))
    expect(host.querySelector('[data-grip]')).toBeNull()
    expect(host.querySelector('[data-plan-row=site]')).not.toBeNull()
  } finally {
    act(() => root.unmount())
    host.remove()
    vi.unstubAllGlobals()
  }
})

it('aligns month and quarter ticks to real civil boundaries and never drifts when zooming back', () => {
  const first = dayNumber('2027-12-31')!, last = dayNumber('2028-04-02')!
  expect(ticks('months', first, last).map(dayString)).toEqual(['2027-12-01', '2028-01-01', '2028-02-01', '2028-03-01', '2028-04-01'])
  expect(ticks('quarters', first, last).map(dayString)).toEqual(['2027-10-01', '2028-01-01', '2028-04-01'])
  expect(zoomScroll(zoomScroll(768, 99, 15, 2), 99, 2, 15)).toBeCloseTo(768)
  expect(travel({ from: 1, until: 7 }, { from: 2, until: 7 })).toBe(0)
  expect(travel({ from: 1, until: 7 }, { from: 2, until: 8 })).toBe(1)
})
