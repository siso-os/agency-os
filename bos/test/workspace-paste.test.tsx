// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { setLocale, ToastProvider } from '@siso-blocks/ui'
import { bare } from '../workspace/src/bare.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Row, Table } from '../workspace/src/base/model.ts'
import { planPaste, type PasteRights } from '../workspace/src/tables/carry.ts'
import { Grid } from '../workspace/src/tables/grid.tsx'

const held = bare({ name: 'Example', lang: 'en' })
const table: Table = { ...held.table![0]!, fields: [
  { id: 'name', name: 'Title', type: 'text' }, { id: 'n', name: 'Count', type: 'number' },
  { id: 'kind', name: 'State', type: 'choice', options: [] }, { id: 'sum', name: 'Total', type: 'sum' },
] }
const row: Row = { id: 'r', table: table.id, by: 'me', order: 1, at: 1, made: 1, values: { name: 'Old', n: 13 } }
let box: Box
const origin = { top: 0, left: 0, right: 0, end: 0 }
const plan = (cells: string[][], rights?: PasteRights) => planPaste(box, table, table.fields, [box.one('row', 'r')!], origin, cells, undefined, {}, 20_000, rights)
const rows = () => box.all('row').filter(r => r.table === table.id)
beforeEach(() => {
  setLocale('en')
  const all = { ...held, table: [table], row: [row] }
  box = new Box(memorySource(all), all)
})
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); setLocale('vi') })

it('counts skipped cells and missing columns, stages choices and preserves originals until one apply and undo', () => {
  const draft = plan([['A', 'bad', 'Warm', 'locked', 'past', 'end'], ['B', '7', 'Warm']])
  expect(draft).toMatchObject({ added: 1, updated: 1, extraColumns: 2, options: 1, lost: 4, accepted: 5, review: true, counts: { invalid: 1, fixed: 1, outside: 2 } })
  expect(draft.issues[0]).toMatchObject({ row: 1, column: 2, text: 'bad', why: 'invalid' })
  expect(rows()).toEqual([row])
  expect(box.one('table', table.id)!.fields[2]!.options).toEqual([])
  expect(box.canUndo).toBe(false)
  expect(draft.apply()?.added).toBe(1)
  expect(draft.apply()).toBeUndefined()
  expect(rows().map(r => r.values.n)).toEqual([13, 7])
  expect(box.one('table', table.id)!.fields[2]!.options).toHaveLength(1)
  expect(box.undo()).toBe('done')
  expect(rows()).toEqual([row])
  expect(box.one('table', table.id)!.fields[2]!.options).toEqual([])
})

it('reports the real 20,000-row boundary and every cell beyond it without writing', () => {
  const draft = plan([...Array.from({ length: 20_000 }, () => ['x']), ['past', '7'], ['last']])
  expect(draft).toMatchObject({ height: 20_002, extraRows: 2, accepted: 20_000, lost: 3, review: true })
  expect(draft.issues[0]?.row).toBe(20_001)
  expect(rows()).toEqual([row])
  expect(plan(Array.from({ length: 21 }, () => ['x'])).review).toBe(true)
})

it('leaves unreadable, repeated, partially matched and forbidden cells alone', () => {
  const draft = plan([['A', '42', 'New']], { may: (_, field) => field.id !== 'n', shape: false })
  expect(draft).toMatchObject({ accepted: 1, options: 0, counts: { denied: 2 } })
  draft.apply()
  expect(rows()[0]!.values).toEqual({ name: 'A', n: 13 })
  const first = rows()[0]!
  const repeated = planPaste(box, table, table.fields, [first, first], origin, [['First'], ['Second']], undefined, {})
  expect(repeated.counts.repeated).toBe(1)
  repeated.apply()
  expect(rows()[0]!.values.name).toBe('First')
  const partial = planPaste(box, table, [{ name: 'People', id: 'name', type: 'person' }], rows(), origin, [[box.all('person')[0]!.name + ', Unknown person']], undefined, {})
  expect(partial.accepted).toBe(0)
  partial.apply()
  expect(rows()[0]!.values.name).toBe('First')
})

it('keeps a paste separate from quick edits on both sides and refuses an obsolete plan', () => {
  const old = plan([['A']])
  const write = (name: string) => box.patch('row', row.id, { values: { name } })
  write('Before')
  expect(old.apply()).toBeUndefined()
  const clean = plan([['Pasted']])
  expect(clean.review).toBe(false)
  clean.apply()
  write('After')
  box.undo()
  expect(rows()[0]!.values.name).toBe('Pasted')
  box.undo()
  expect(rows()[0]!.values.name).toBe('Before')
})

it('accepts a clean clipboard immediately and offers Cancel before a mixed paste writes anything', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => { queueMicrotask(() => f(0)); return 1 })
  vi.stubGlobal('cancelAnimationFrame', () => {})
  Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { configurable: true, value() { this.open = true } })
  const host = document.body.appendChild(document.createElement('div')), root = createRoot(host)
  try {
    await act(async () => root.render(<BoxContext value={box}><ToastProvider><Grid table={table} view={{ ...table.views[0]!, hidden: [] }} rows={rows()} /></ToastProvider></BoxContext>))
    const grid = host.querySelector<HTMLElement>('[role="grid"]')!
    const paste = async (words: string) => act(async () => {
      const event = new Event('paste', { bubbles: true, cancelable: true })
      Object.defineProperty(event, 'clipboardData', { value: { getData: (format: string) => format === 'text/plain' ? words : '' } })
      grid.dispatchEvent(event)
    })
    const click = async (text: string) => act(async () => { [...document.querySelectorAll('dialog button')].find(button => button.textContent?.startsWith(text))!.dispatchEvent(new MouseEvent('click', { bubbles: true })) })
    await act(async () => grid.focus())
    await paste('Clean')
    expect(document.querySelector('dialog')).toBeNull()
    expect(rows()[0]!.values.name).toBe('Clean')
    await paste('New\tbad')
    expect(document.querySelector('dialog mark')?.textContent).toBe('bad')
    expect([...document.querySelectorAll('dialog thead th')].map(one => one.textContent)).toEqual(['Row', 'Title', 'Count'])
    expect(document.querySelector('dialog tbody td')?.textContent).toMatch(/^New./)
    expect(document.querySelector('dialog')?.textContent).toContain('1 cell is left out')
    expect(rows()[0]!.values.name).toBe('Clean')
    await click('Cancel')
    expect(rows()[0]!.values.name).toBe('Clean')
    await paste('New\tbad')
    await click('Paste')
    expect(rows()[0]!.values).toEqual({ name: 'New', n: 13 })
    await act(async () => { box.undo() })
    expect(rows()[0]!.values.name).toBe('Clean')
  } finally { await act(async () => root.unmount()); host.remove() }
})
