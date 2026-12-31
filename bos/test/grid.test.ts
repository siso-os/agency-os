// @vitest-environment jsdom
// Tests for RecordGrid: keyboard state machine, 100-step safe undo, paste refusal, save ordering, conflicts,
// row/column window maths at both ends (100,000 rows x 60 cols), and ARIA/phone rendering.
import { act, createElement as h } from 'react'
import { createRoot } from 'react-dom/client'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import {
  CellSaveQueue,
  MAX_UNDO_STEPS,
  RecordGrid,
  buildColumnPrefix,
  computeColumnWindow,
  computeRowWindow,
  createGridKeyState,
  createHistory,
  formatTsv,
  getSelectionRange,
  parseTsv,
  planPaste,
  pushHistory,
  redoHistory,
  reduceGridKey,
  safeSpreadsheetCell,
  scrollOffsetForCell,
  undoHistory,
  type GridColumn,
  type GridKeyState,
  type GridPatch,
  type GridSaveResult,
} from '../src/grid/index.ts'

beforeAll(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() })))
})

describe('keyboard state machine', () => {
  const ctx = { rowCount: 5, colCount: 3, pageSize: 2 }

  it('moves with arrows and wraps Tab at row ends forward and backward', () => {
    let s: GridKeyState = { ...createGridKeyState(), focus: { row: 0, col: 2 }, anchor: { row: 0, col: 2 } }
    s = reduceGridKey(s, { key: 'Tab' }, ctx).state
    expect(s.focus).toEqual({ row: 1, col: 0 })

    s = reduceGridKey(s, { key: 'Tab', shiftKey: true }, ctx).state
    expect(s.focus).toEqual({ row: 0, col: 2 })

    s = reduceGridKey(s, { key: 'ArrowDown' }, ctx).state
    expect(s.focus).toEqual({ row: 1, col: 2 })
  })

  it('moves down on Enter, up on Shift+Enter, and handles Home/End/PageUp/PageDown', () => {
    let s: GridKeyState = { ...createGridKeyState(), focus: { row: 0, col: 1 }, anchor: { row: 0, col: 1 } }
    s = reduceGridKey(s, { key: 'Enter' }, ctx).state
    expect(s.focus).toEqual({ row: 1, col: 1 })
    s = reduceGridKey(s, { key: 'Enter', shiftKey: true }, ctx).state
    expect(s.focus).toEqual({ row: 0, col: 1 })
    s = reduceGridKey(s, { key: 'End' }, ctx).state
    expect(s.focus).toEqual({ row: 0, col: 2 })
    s = reduceGridKey(s, { key: 'Home' }, ctx).state
    expect(s.focus).toEqual({ row: 0, col: 0 })
    s = reduceGridKey(s, { key: 'PageDown' }, ctx).state
    expect(s.focus).toEqual({ row: 2, col: 0 })
    s = reduceGridKey(s, { key: 'PageUp' }, ctx).state
    expect(s.focus).toEqual({ row: 0, col: 0 })
    s = reduceGridKey(s, { key: 'End', ctrlKey: true }, ctx).state
    expect(s.focus).toEqual({ row: 4, col: 2 })
    s = reduceGridKey(s, { key: 'Home', metaKey: true }, ctx).state
    expect(s.focus).toEqual({ row: 0, col: 0 })
  })

  it('extends a range with Shift+Arrow and collapses on Escape', () => {
    let s: GridKeyState = { ...createGridKeyState(), focus: { row: 1, col: 1 }, anchor: { row: 1, col: 1 } }
    s = reduceGridKey(s, { key: 'ArrowDown', shiftKey: true }, ctx).state
    s = reduceGridKey(s, { key: 'ArrowRight', shiftKey: true }, ctx).state
    expect(getSelectionRange(s)).toEqual({ start: { row: 1, col: 1 }, end: { row: 2, col: 2 } })

    s = reduceGridKey(s, { key: 'Escape' }, ctx).state
    expect(getSelectionRange(s)).toEqual({ start: { row: 2, col: 2 }, end: { row: 2, col: 2 } })
  })

  it('starts edit and replaces on typing, keeps on F2, cancels on Escape', () => {
    const base = { ...createGridKeyState(), focus: { row: 0, col: 0 }, anchor: { row: 0, col: 0 } }
    const typed = reduceGridKey(base, { key: 'A' }, ctx)
    expect(typed.state.mode).toBe('edit')
    expect(typed.state.editSeed).toBe('A')
    expect(typed.state.editReplace).toBe(true)
    expect(typed.effects[0]).toEqual({ type: 'startEdit', coord: { row: 0, col: 0 }, seed: 'A', replace: true })

    const cancelled = reduceGridKey(typed.state, { key: 'Escape' }, ctx)
    expect(cancelled.state.mode).toBe('nav')
    expect(cancelled.effects[0]).toEqual({ type: 'cancelEdit', coord: { row: 0, col: 0 } })

    const f2 = reduceGridKey(base, { key: 'F2' }, ctx)
    expect(f2.state.mode).toBe('edit')
    expect(f2.state.editSeed).toBeNull()
    expect(f2.state.editReplace).toBe(false)
  })

  it('emits Delete, Copy, Cut, Paste, FillDown, Undo, and Redo effects', () => {
    const base = { ...createGridKeyState(), focus: { row: 2, col: 1 }, anchor: { row: 1, col: 0 } }
    const expectedRange = { start: { row: 1, col: 0 }, end: { row: 2, col: 1 } }
    expect(reduceGridKey(base, { key: 'Delete' }, ctx).effects).toEqual([{ type: 'clear', range: expectedRange }])
    expect(reduceGridKey(base, { key: 'c', ctrlKey: true }, ctx).effects).toEqual([{ type: 'copy', range: expectedRange }])
    expect(reduceGridKey(base, { key: 'x', metaKey: true }, ctx).effects).toEqual([{ type: 'cut', range: expectedRange }])
    expect(reduceGridKey(base, { key: 'v', ctrlKey: true }, ctx).effects).toEqual([{ type: 'paste', coord: { row: 2, col: 1 } }])
    expect(reduceGridKey(base, { key: 'd', ctrlKey: true }, ctx).effects).toEqual([{ type: 'fillDown', range: expectedRange }])
    expect(reduceGridKey(base, { key: 'z', ctrlKey: true }, ctx).effects).toEqual([{ type: 'undo' }])
    expect(reduceGridKey(base, { key: 'z', ctrlKey: true, shiftKey: true }, ctx).effects).toEqual([{ type: 'redo' }])
  })

  it('blocks edits on locked cells and mutating keys when readOnly', () => {
    const base = { ...createGridKeyState(), focus: { row: 0, col: 0 }, anchor: { row: 0, col: 0 } }
    expect(reduceGridKey(base, { key: 'x' }, { ...ctx, canEdit: () => false }).state.mode).toBe('nav')
    expect(reduceGridKey(base, { key: 'Delete' }, { ...ctx, readOnly: true }).effects).toEqual([])
    expect(reduceGridKey(base, { key: 'v', ctrlKey: true }, { ...ctx, readOnly: true }).effects).toEqual([])
    expect(reduceGridKey(base, { key: 'x', ctrlKey: true }, { ...ctx, readOnly: true }).effects[0]?.type).toBe('copy')
  })
})

describe('undo/redo history (100 steps, conflict-safe)', () => {
  it('caps history at 100 steps, dropping the oldest', () => {
    let h = createHistory(MAX_UNDO_STEPS)
    for (let i = 0; i < 120; i++) {
      h = pushHistory(h, [{ rowId: 'r1', colId: 'qty', before: i, after: i + 1 }], 'edit', i)
    }
    expect(h.past.length).toBe(100)
    expect(h.past[0]!.deltas[0]!.before).toBe(20)
    expect(h.past[99]!.deltas[0]!.after).toBe(120)
  })

  it('refuses to overwrite a cell someone else changed since', () => {
    let h = createHistory()
    h = pushHistory(h, [
      { rowId: 'r1', colId: 'name', before: 'Old A', after: 'New A' },
      { rowId: 'r1', colId: 'qty', before: 5, after: 10 },
    ])
    const current = new Map<string, unknown>([
      ['r1:name', 'Edited by colleague'],
      ['r1:qty', 10],
    ])
    const res = undoHistory(h, (r, c) => current.get(`${r}:${c}`), 'Changed elsewhere')
    expect(res.applied).toEqual([{ rowId: 'r1', colId: 'qty', value: 5, previousValue: 10 }])
    expect(res.skipped).toHaveLength(1)
    expect(res.skipped[0]).toMatchObject({ rowId: 'r1', colId: 'name', reason: 'Changed elsewhere' })

    current.set('r1:qty', 99)
    const redoRes = redoHistory(res.history, (r, c) => current.get(`${r}:${c}`), 'Changed elsewhere')
    expect(redoRes.applied).toEqual([])
    expect(redoRes.skipped.length).toBe(2)
  })
})

describe('clipboard TSV & paste refusal', () => {
  interface Item { id: string; name: string; qty: number; price: number; status: string; locked?: boolean }
  const cols: GridColumn<Item>[] = [
    { id: 'name', header: 'Name', type: 'text' },
    { id: 'qty', header: 'Qty', type: 'number', edit: (r) => (r.locked ? 'Month closed' : true) },
    { id: 'price', header: 'Price', type: 'money' },
    { id: 'status', header: 'Status', type: 'choice', options: [{ value: 'ok', label: 'Active' }, { value: 'off', label: 'Off' }] },
    { id: 'total', header: 'Total', type: 'calculated', compute: (r) => r.qty * r.price },
  ]
  const rows: Item[] = [
    { id: '1', name: 'Bearing', qty: 2, price: 100_000, status: 'ok' },
    { id: '2', name: 'Seal', qty: 5, price: 50_000, status: 'ok', locked: true },
  ]

  it('neutralizes formula injection while keeping signed numbers', () => {
    expect(safeSpreadsheetCell('=SUM(A1:A2)')).toBe("'=SUM(A1:A2)")
    expect(safeSpreadsheetCell('  +cmd')).toBe("'  +cmd")
    expect(safeSpreadsheetCell('@evil')).toBe("'@evil")
    expect(safeSpreadsheetCell('-12.5')).toBe('-12.5')
    expect(safeSpreadsheetCell('+42')).toBe('+42')
  })

  it('round-trips TSV with tabs, quotes, and newlines', () => {
    const tsv = formatTsv(rows, cols, { start: { row: 0, col: 0 }, end: { row: 1, col: 3 } })
    const parsed = parseTsv(tsv)
    expect(parsed).toEqual([
      ['Bearing', '2', '100000', 'Active'],
      ['Seal', '5', '50000', 'Active'],
    ])
    const quoted = parseTsv('"Line 1\nLine 2"\t"A""B"\nplain\t10')
    expect(quoted).toEqual([
      ['Line 1\nLine 2', 'A"B'],
      ['plain', '10'],
    ])
  })

  it('reports valid changes and exact refusal reasons per cell', () => {
    const matrix = [
      ['Bolt', 'not-a-num', '150.000', 'bad-choice', '999'],
      ['Nut', '9', '80000', 'Off', '111'],
    ]
    const plan = planPaste(
      matrix,
      0,
      0,
      rows,
      cols,
      (r) => r.id,
      (_rid, _cid, r, c) => (c.compute ? c.compute(r) : (r as unknown as Record<string, unknown>)[c.id]),
    )
    expect(plan.changes.map((c) => `${c.rowId}:${c.colId}=${c.after}`)).toEqual([
      '1:name=Bolt',
      '1:price=150000',
      '2:name=Nut',
      '2:price=80000',
      '2:status=off',
    ])
    expect(plan.refused.map((r) => `${r.rowId}:${r.colId}:${r.reason}`)).toEqual([
      '1:qty:“not-a-num” không phải là số',
      '1:status:“bad-choice” không có trong danh sách',
      '1:total:Ô tự tính, chỉ đọc',
      '2:qty:Month closed',
      '2:total:Ô tự tính, chỉ đọc',
    ])
  })
})

describe('CellSaveQueue ordering, rollback, and conflict', () => {
  it('sends patches to one cell strictly in order and last one wins on screen even if first fails', async () => {
    const queue = new CellSaveQueue()
    const sent: number[] = []
    const resolvers: Array<(r: GridSaveResult) => void> = []

    const send = (patch: GridPatch) => {
      sent.push(patch.value as number)
      return new Promise<GridSaveResult>((resolve) => {
        resolvers.push(resolve)
      })
    }

    const p1 = queue.enqueue({ rowId: 'r1', colId: 'qty', value: 10, baseValue: 1 }, send)
    const p2 = queue.enqueue({ rowId: 'r1', colId: 'qty', value: 20, baseValue: 1 }, send)

    // Screen immediately shows 20 while patch 1 starts on the FIFO chain
    expect(queue.getOverlay('r1', 'qty')?.value).toBe(20)
    await Promise.resolve()
    await Promise.resolve()
    expect(sent).toEqual([10])

    resolvers[0]!({ ok: false, kind: 'refused', reason: 'Transient error' })
    await p1
    expect(queue.getOverlay('r1', 'qty')?.value).toBe(20)
    expect(queue.getOverlay('r1', 'qty')?.status).toBe('saving')

    // Wait for patch 1 failure to finish and patch 2 to start on the FIFO chain
    await new Promise((r) => setTimeout(r, 0))
    expect(sent).toEqual([10, 20])
    resolvers[1]!({ ok: true, value: 20 })
    await p2
    expect(queue.getOverlay('r1', 'qty')).toBeUndefined()
  })

  it('rolls back on latest refusal and exposes both values on conflict', async () => {
    const queue = new CellSaveQueue()
    const refused = await queue.enqueue(
      { rowId: 'r1', colId: 'qty', value: -5, baseValue: 12 },
      async () => ({ ok: false, kind: 'refused', reason: 'Cannot be negative' }),
    )
    expect(refused.ok).toBe(false)
    expect(queue.getOverlay('r1', 'qty')).toMatchObject({ status: 'refused', value: 12, reason: 'Cannot be negative' })

    const conflict = await queue.enqueue(
      { rowId: 'r2', colId: 'price', value: 200_000, baseValue: 100_000 },
      async () => ({ ok: false, kind: 'conflict', serverValue: 250_000, serverVersion: 3, reason: 'Updated elsewhere' }),
    )
    expect(conflict.ok).toBe(false)
    const ov = queue.getOverlay('r2', 'price')
    expect(ov?.status).toBe('conflict')
    expect(ov?.conflict).toEqual({ localValue: 200_000, serverValue: 250_000, serverVersion: 3, reason: 'Updated elsewhere' })
    expect(queue.acceptServer('r2', 'price')).toBe(250_000)
    expect(queue.getOverlay('r2', 'price')).toBeUndefined()
  })
})

describe('virtualizer window maths at both ends (100,000 rows x 60 columns)', () => {
  it('handles 0 rows and 1 row safely', () => {
    expect(computeRowWindow(0, 44, 0, 500)).toEqual({ start: 0, end: 0, topSpacer: 0, bottomSpacer: 0, totalHeight: 0 })
    expect(computeRowWindow(1, 44, 0, 500)).toEqual({ start: 0, end: 1, topSpacer: 0, bottomSpacer: 0, totalHeight: 44 })
  })

  it('computes exact start, middle, and end windows for 100,000 rows', () => {
    const start = computeRowWindow(100_000, 44, 0, 440, 6)
    expect(start.start).toBe(0)
    expect(start.end).toBe(16)
    expect(start.topSpacer).toBe(0)
    expect(start.bottomSpacer).toBe((100_000 - 16) * 44)
    expect(start.totalHeight).toBe(4_400_000)

    const end = computeRowWindow(100_000, 44, 100_000 * 44 - 440, 440, 6)
    expect(end.end).toBe(100_000)
    expect(end.start).toBe(100_000 - 16)
    expect(end.bottomSpacer).toBe(0)
    expect(end.topSpacer).toBe((100_000 - 16) * 44)
  })

  it('keeps pinned columns mounted across 60 columns at start and far right', () => {
    const widths = Array.from({ length: 60 }, (_, i) => (i === 0 ? 200 : 120))
    const prefix = buildColumnPrefix(widths, 2)
    expect(prefix.pinnedWidth).toBe(320)
    expect(prefix.totalWidth).toBe(200 + 59 * 120)

    const leftWin = computeColumnWindow(prefix, 0, 920, 2)
    expect(leftWin.pinned).toEqual([0, 1])
    expect(leftWin.start).toBe(2)
    expect(leftWin.end).toBeLessThan(12)

    const maxScroll = prefix.totalWidth - 920
    const rightWin = computeColumnWindow(prefix, maxScroll, 920, 2)
    expect(rightWin.pinned).toEqual([0, 1])
    expect(rightWin.end).toBe(60)
    expect(rightWin.rightSpacer).toBe(0)
    expect(rightWin.start).toBeGreaterThan(48)

    const scroll = scrollOffsetForCell(500, 59, 44, prefix, 0, 0, 480, 920, 40, 42)
    expect(scroll.scrollTop).toBeGreaterThan(0)
    expect(scroll.scrollLeft).toBeGreaterThan(0)
  })
})

describe('RecordGrid component rendering', () => {
  interface Row { id: string; name: string; qty: number; price: number }
  const cols: GridColumn<Row>[] = [
    { id: 'name', header: 'Name', type: 'text' },
    { id: 'qty', header: 'Qty', type: 'number' },
    { id: 'price', header: 'Price', type: 'money' },
  ]

  it('renders role=grid with counts, one tab stop, and virtualizes 100,000 rows', () => {
    const rows = Array.from({ length: 100_000 }, (_, i) => ({ id: `r-${i}`, name: `Item ${i}`, qty: i % 10, price: 10_000 }))
    const host = document.createElement('div')
    document.body.append(host)
    const root = createRoot(host)
    act(() => {
      root.render(h(RecordGrid<Row>, { rows, columns: cols, rowKey: (r) => r.id, label: 'Stock' }))
    })
    const grid = host.querySelector('[role="grid"]')
    expect(grid).not.toBeNull()
    expect(grid?.getAttribute('aria-rowcount')).toBe('100001')
    expect(grid?.getAttribute('aria-colcount')).toBe('3')
    expect(host.querySelectorAll('[tabindex="0"]').length).toBe(1)
    expect(host.querySelectorAll('*').length).toBeLessThan(1200)
    act(() => root.unmount())
    host.remove()
  })

  it('opens a phone row form on tap', () => {
    const rows: Row[] = [{ id: 'r1', name: 'Bearing 6204', qty: 4, price: 145_000 }]
    const host = document.createElement('div')
    document.body.append(host)
    const root = createRoot(host)
    act(() => {
      root.render(h(RecordGrid<Row>, { rows, columns: cols, rowKey: (r) => r.id, label: 'Stock', compact: true }))
    })
    const btn = host.querySelector('.bos-grid-phone-row') as HTMLButtonElement | null
    expect(btn).not.toBeNull()
    act(() => { btn!.click() })
    expect(host.querySelector('.bos-grid-form')).not.toBeNull()
    act(() => root.unmount())
    host.remove()
  })
})

describe('what a person does in it', () => {
  type Line = { id: string; qty: number; price: number }
  const columns: GridColumn<Line>[] = [{ id: 'qty', header: 'Số lượng', type: 'number', total: 'sum', edit: (row) => (row.id === 'b' ? 'Tháng 11 đã khóa' : true) }, { id: 'price', header: 'Đơn giá', type: 'money' }]
  const draw = async () => {
    const box = document.createElement('div'); document.body.replaceChildren(box)
    await act(async () => createRoot(box).render(h(RecordGrid<Line>, { label: 'Kho', rows: [{ id: 'a', qty: 4, price: 95_000 }, { id: 'b', qty: 6, price: 72_000 }], columns, rowKey: (row: Line) => row.id })))
    return { box, cell: (row: number, col: number) => box.querySelectorAll('.bos-grid-row')[row]!.querySelectorAll<HTMLElement>('.bos-grid-td')[col]! }
  }
  const press = async (at: HTMLElement, key: string, more = {}) => { const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...more }); await act(async () => { at.dispatchEvent(event) }); return event }

  it('lets the browser’s own paste through, and reads 1.000 from a Vietnamese sheet as a thousand', async () => {
    const { cell, box } = await draw(); await act(async () => cell(0, 0).click())
    expect((await press(cell(0, 0), 'v', { ctrlKey: true })).defaultPrevented).toBe(false); expect((await press(cell(0, 0), 'c', { ctrlKey: true })).defaultPrevented).toBe(true)
    const paste = Object.assign(new Event('paste', { bubbles: true, cancelable: true }), { clipboardData: { getData: () => '1.000\t2.500.000 ₫' } })
    await act(async () => { cell(0, 0).dispatchEvent(paste) })
    expect(cell(0, 0).textContent).toBe('1.000'); expect(cell(0, 1).textContent).toContain('2.500.000'); expect(box.querySelector('.bos-grid-said')?.textContent).toBeTruthy()
  })
  it('says why a locked cell takes no typing, and never adds up prices nobody asked it to', async () => {
    const { cell, box } = await draw(); await act(async () => cell(1, 0).click()); await press(cell(1, 0), '9')
    expect(cell(1, 0).textContent).toBe('6'); expect(box.querySelector('.bos-grid-said')?.textContent).toBe('Tháng 11 đã khóa')
    expect([...box.querySelectorAll('.bos-grid-tcell')].map((one) => one.textContent).join('|')).not.toContain('167')
  })
})
