// @vitest-environment jsdom
import { act, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, test } from 'vitest'
import { NumberBand, numberAt, numberSeries, type NumberSelection } from '../src/number/number.tsx'

const parts = [{ id: 'a', label: 'Shop', colour: 'blue' }, { id: 'b', label: 'Online', colour: 'green' }]
const rows = [{ part: 'a', day: '21', value: 12 }, { part: 'b', day: '21', value: 7 }, { part: 'b', day: '19', value: 4 }]
const series = numberSeries(rows, parts, row => row)

test('selected dates and parts share the exact source records', () => {
  expect(series.days).toEqual(['19', '21'])
  expect(series.all.value).toBe(23)
  expect(numberAt(series, { day: '21', part: 'b' })).toEqual({ rows: [rows[1]], value: 7 })
  expect(numberAt(series, { day: '19', part: 'a' }).rows).toEqual([])
})

test('arrow keys move the amount, active spark and rows together, and a single date has no chart', () => {
  const el = document.createElement('div'), root = createRoot(el)
  function Demo({ one = false }: { one?: boolean }) {
    const [selection, onSelect] = useState<NumberSelection>({})
    return <NumberBand series={one ? numberSeries(rows.slice(0, 1), parts, r => r) : series} label="Money" axis="Due" selection={selection} onSelect={onSelect} format={String} date={String} count={String} />
  }
  try {
    act(() => root.render(<Demo />))
    const slider = el.querySelector('[role=slider]')!
    act(() => { slider.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true })) })
    expect(slider.getAttribute('aria-valuetext')).toBe('21, 2, 19')
    const split = () => [...el.querySelectorAll<HTMLButtonElement>('.num-band-split button')]
    const widths = () => split().map(button => Number(button.parentElement!.style.flexGrow))
    expect(widths()[0]).toBeCloseTo(12 / 19)
    expect(widths()[1]).toBeCloseTo(7 / 19)
    expect(split().map(button => button.getAttribute('aria-label'))).toEqual(['Shop 12', 'Online 7'])
    const sum = split().reduce((n, button) => n + Number(button.getAttribute('aria-label')!.split(' ')[1]), 0)
    expect(sum).toBe(Number(el.querySelector('.num-band-amount')?.textContent))
    act(() => split()[1]!.click())
    expect(el.querySelector('.num-band-amount')?.textContent).toBe('7')
    expect(widths()).toEqual([1])
    expect(el.querySelector('.num-band-title button')?.textContent).toBe('Online, 21')
    act(() => split()[0]!.click())
    expect(el.querySelector('.num-band-title button')?.textContent).toBe('21')
    expect(el.querySelector('.num-band-amount')?.textContent).toBe('19')
    expect(el.querySelector('.num-band-spark rect[fill]')).not.toBeNull()
    act(() => el.querySelector<HTMLButtonElement>('.num-band-keys button')!.click())
    expect(el.querySelector('.num-band-amount')?.textContent).toBe('12')
    act(() => root.render(<Demo one />))
    expect(el.querySelector('[role=slider]')).toBeNull()
  } finally { act(() => root.unmount()) }
})

test('100 dates collapse into Monday weeks without dropping or double counting any row or segment', () => {
  const many = Array.from({ length: 100 }, (_, i) => ({ day: new Date(Date.UTC(2026, 11, i + 1)).toISOString().slice(0, 10), part: i % 2 ? 'a' : 'b', value: i + 1 }))
  const weeks = numberSeries(many, parts, row => row)
  expect(weeks.weekly).toBe(true)
  expect(weeks.days.length).toBeLessThan(17)
  expect(weeks.days.every(day => new Date(day).getUTCDay() === 1)).toBe(true)
  for (const part of [undefined, 'a', 'b']) {
    const bins = weeks.days.map(day => numberAt(weeks, part ? { part, day } : { day }))
    const matched = many.filter(row => !part || row.part === part)
    expect(bins.flatMap(bin => bin.rows)).toEqual(matched)
    expect(bins.reduce((sum, bin) => sum + bin.value, 0)).toBe(matched.reduce((sum, row) => sum + row.value, 0))
  }
})

test('a drag omits empty segments from the split, marks the day, mutes absent values and speaks only through the slider', () => {
  const el = document.createElement('div'), root = createRoot(el)
  function Band() {
    const [selection, onSelect] = useState<NumberSelection>({})
    return <NumberBand series={series} label="Sales" axis="Day" selection={selection} onSelect={onSelect} format={String} date={String} count={String} />
  }
  try {
    act(() => root.render(<Band />))
    const graph = el.querySelector<HTMLElement>('[role=slider]')!
    graph.setPointerCapture = () => {}
    graph.getBoundingClientRect = () => new DOMRect(0, 0, 100, 80)
    act(() => { graph.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, clientX: 10 })) })
    expect(el.querySelector('.num-band-amount')?.textContent).toBe('4')
    expect(el.querySelector('[data-live]')).toBeNull()
    expect(el.querySelector('[aria-live]')).toBeNull()
    expect(el.querySelectorAll('.num-band-split button')).toHaveLength(1)
    expect(el.querySelector('.num-band-split button')?.getAttribute('aria-label')).toBe('Online 4')
    expect(el.querySelector('.num-band-split b')).toBeNull()
    expect([...el.querySelectorAll<HTMLElement>('.num-band-split > span')].map(el => el.style.flexGrow)).toEqual(['0', '1'])
    expect(el.querySelector('.num-band-value[data-empty]')?.textContent).toBe('–')
    expect(el.querySelector('.num-band-title button')?.textContent).toBe('19')
    expect(el.querySelector('.num-band-axis b')?.textContent).toBe('19')
    act(() => { graph.dispatchEvent(new Event('lostpointercapture', { bubbles: true })) })
    expect(el.querySelector('[data-live]')).not.toBeNull()
  } finally { act(() => root.unmount()) }
})
