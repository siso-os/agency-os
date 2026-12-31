// @vitest-environment jsdom
import { act, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { DataTable, Leaderboard, ProgressRing, setLocale, type LeaderRow } from '../src/index.ts'

const rows: LeaderRow[] = [
  { id: 'b', name: 'Notebook', byline: 'Paper', value: 1200, change: -2 },
  { id: 'a', name: 'Atlas', value: 2500000, change: 1 },
  { id: 'c', name: 'Guide', value: 0, change: 0 },
  { id: 'd', name: 'Map', value: 14 },
]
let host: HTMLDivElement, root: Root
const show = (view: ReactNode) => act(() => root.render(view))
beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  setLocale('en')
})
afterEach(() => {
  act(() => root.unmount())
  host.remove()
  setLocale('vi')
})

it('honours caller order, bylines, movement and units without making read-only rows interactive', () => {
  show(<Leaderboard label="Weekly sales" rows={rows} money={false} unit="sold" />)
  const list = host.querySelector('section[aria-label="Weekly sales"] ol')
  const entries = [...list!.querySelectorAll('li')].map(el => el.textContent)
  expect(entries).toHaveLength(4)
  expect(entries[0]).toMatch(/Rank 1.*Notebook.*Paper.*1,200 sold.*Down 2/)
  expect(entries[1]).toMatch(/Rank 2.*Atlas.*Up 1/)
  expect(entries[2]).toContain('No change')
  expect(entries[3]).not.toContain('No change')
  expect(host.querySelector('button, [tabindex]')).toBeNull()
})

it('opens the original row once from a native button and follows the live money locale', () => {
  const open = vi.fn()
  show(<Leaderboard label="Totals" rows={rows} onOpen={open} />)
  const second = host.querySelectorAll('button')[1]!
  expect(second.type).toBe('button')
  expect(second.textContent).toContain('2.5M')
  act(() => second.click())
  expect(open).toHaveBeenCalledTimes(1)
  expect(open.mock.calls[0]![0]).toBe(rows[1])
  act(() => setLocale('vi'))
  expect(second.textContent).toContain('2,5')
  expect(second.textContent).toContain('Hạng 2')
})

it('distinguishes a pending list, an empty result and a score of zero', () => {
  show(<Leaderboard label="Orders" rows={rows} loading />)
  expect(host.querySelector('[role=status]')?.textContent).toContain('Loading')
  expect(host.querySelector('li')).toBeNull()
  show(<Leaderboard label="Orders" rows={[]} />)
  expect(host.querySelector('[role=status]')?.textContent).toBe('No figures yet.')
  show(<Leaderboard label="Orders" rows={rows.slice(2, 3)} unit="orders" money={false} />)
  expect(host.textContent).toContain('0 orders')
})

it('exposes named progress in real table cells and bounds both the text and accessible value', () => {
  const data = [-2, 50, 120].map((value, i) => ({ name: 'Batch ' + i, value }))
  show(<DataTable label="Targets" rows={data} rowKey={row => row.name}
    columns={[{ id: 'name', header: 'Batch' }, { id: 'value', header: 'Done',
      cell: row => <ProgressRing label={row.name} value={row.value} /> }]} />)
  const marks = [...host.querySelectorAll('td [role=progressbar]')]
  expect(marks.map(el => el.getAttribute('aria-label'))).toEqual(data.map(row => row.name))
  expect(marks.map(el => el.getAttribute('aria-valuenow'))).toEqual(['0', '50', '100'])
  expect(marks.map(el => el.textContent)).toEqual(['0%', '50%', '100%'])
})

it('keeps unknown and loading percentages distinct from a measured zero', () => {
  for (const value of [null, NaN, Infinity]) {
    show(<ProgressRing value={value} />)
    expect(host.textContent).toBe('—')
    expect(host.querySelector('[aria-valuenow]')).toBeNull()
  }
  show(<ProgressRing value={null} loading />)
  const mark = host.querySelector('[role=progressbar]')
  expect(mark?.getAttribute('aria-label')).toBe('Progress')
  expect(mark?.hasAttribute('aria-valuenow')).toBe(false)
  expect(mark?.textContent).toBe('Loading')
})

it('keeps an unfinished percentage below 100 and reacts to the decimal separator', () => {
  show(<ProgressRing value={99.999} />)
  expect(host.textContent).toBe('99.99%')
  act(() => setLocale('vi'))
  expect(host.textContent).toBe('99,99%')
})
