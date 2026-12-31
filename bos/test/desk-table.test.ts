// @vitest-environment jsdom
// Every table sorts and filters by column. The shared DataTable (bos/src/desk/screen/data-table.tsx) sorts
// any column that has a `value` by a click on its name (the page opts out with `sortable: false`), filters by column
// (words, ticked values, a from–to range), clears the filters in one tap, and remembers both for the person on that
// table. A table that shows one page of a longer list does neither on its own: the screen answers the sort.
import { act, createElement, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DataTable, setLocale, setTableOwner, type DeskColumn } from './desk-all.ts'
import { filterKind, parseNumber, passes } from '../src/desk/screen/table-filters.ts'

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

interface Row { id: string; name: string; qty: number; price: string; day: string; state: string }
const ROWS: Row[] = [
  { id: 'a', name: 'Đèn bàn', qty: 12, price: '1.200.000', day: '2026-12-01', state: 'Còn hàng' },
  { id: 'b', name: 'Quạt trần', qty: 3, price: '850.000', day: '2026-12-05', state: 'Hết hàng' },
  { id: 'c', name: 'Ổ cắm', qty: 40, price: '95.000', day: '2026-11-20', state: 'Còn hàng' },
  { id: 'd', name: 'Bóng đèn', qty: 0, price: '45.000', day: '2026-12-09', state: 'Hết hàng' },
  { id: 'e', name: 'Công tắc', qty: 7, price: '60.000', day: '2026-10-15', state: 'Còn hàng' },
  { id: 'f', name: 'Dây điện', qty: 100, price: '300.000', day: '2026-12-03', state: 'Còn hàng' },
]
const COLUMNS: DeskColumn<Row>[] = [
  { id: 'name', header: 'Tên', value: (r) => r.name },
  { id: 'qty', header: 'Số lượng', numeric: true, value: (r) => r.qty },
  { id: 'price', header: 'Giá', numeric: true, value: (r) => r.price },
  { id: 'day', header: 'Ngày', value: (r) => r.day },
  { id: 'state', header: 'Tình trạng', value: (r) => r.state },
  { id: 'act', header: 'Thao tác', cell: () => 'Mở' },
  { id: 'id', header: 'Mã hàng', cell: (r) => r.id.toUpperCase() }, // no `value`: the row's own field of that name
  { id: 'tick', header: '', cell: () => 'x', value: () => 1, sortable: false },
  { id: 'fixed', header: 'Cố định', value: (r) => r.id, sortable: false, filter: false },
]

let host: HTMLDivElement
let root: Root
// This runtime's jsdom has no storage of its own: a small one with the same calls.
const kept = new Map<string, string>()
const storage = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => { kept.set(k, String(v)) }, removeItem: (k: string) => { kept.delete(k) } }
beforeEach(() => { vi.stubGlobal('localStorage', storage); kept.clear(); setLocale('vi'); setTableOwner('lan'); host = document.createElement('div'); document.body.append(host); root = createRoot(host) })
afterEach(() => { act(() => root.unmount()); host.remove(); vi.unstubAllGlobals() })
const table = (extra: object = {}): ReactNode => createElement(DataTable<Row>, { rows: ROWS, columns: COLUMNS, rowKey: (r: Row) => r.id, label: 'Hàng hoá', ...extra })
const draw = async (node: ReactNode) => { await act(async () => { root.render(node) }) }
const names = () => [...host.querySelectorAll('tbody tr.kit-dt-row')].map((tr) => tr.querySelector('td')?.textContent ?? '')
const click = async (el: Element | null | undefined) => { if (!el) throw new Error('nothing to click'); await act(async () => { (el as HTMLElement).click() }) }
const button = (name: string) => [...host.querySelectorAll('button')].find((b) => b.textContent?.trim() === name)
const sortBy = async (header: string) => click([...host.querySelectorAll('thead .kit-dt-sort')].find((b) => b.textContent === header))
const type = async (el: Element | null, value: string) => {
  const input = el as HTMLInputElement
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

describe('sorting is the default for a column with a value', () => {
  it('turns every column that has a value into a sort button, and leaves out the ones that opt out or have no value', async () => {
    await draw(table())
    const sortable = [...host.querySelectorAll('thead .kit-dt-sort')].map((b) => b.textContent)
    expect(sortable).toEqual(['Tên', 'Số lượng', 'Giá', 'Ngày', 'Tình trạng', 'Mã hàng'])
  })

  it('orders the rows by a click: text in Vietnamese order, numbers by value, then the other way, then back', async () => {
    await draw(table())
    await sortBy('Tên')
    expect(names()).toEqual(['Bóng đèn', 'Công tắc', 'Dây điện', 'Đèn bàn', 'Ổ cắm', 'Quạt trần'])
    await sortBy('Số lượng')
    expect(names()).toEqual(['Bóng đèn', 'Quạt trần', 'Công tắc', 'Đèn bàn', 'Ổ cắm', 'Dây điện'])
    await sortBy('Số lượng')
    expect(names()).toEqual(['Dây điện', 'Ổ cắm', 'Đèn bàn', 'Công tắc', 'Quạt trần', 'Bóng đèn'])
    expect(host.querySelector('th[aria-sort="descending"]')?.textContent).toContain('Số lượng')
    await sortBy('Số lượng')
    expect(host.querySelector('th[aria-sort]')).toBeNull()
  })

  it('remembers the order for this person on this table, and starts a different person from the page\'s own order', async () => {
    await draw(table({ initialSort: { id: 'name', dir: 'desc' } }))
    expect(names()[0]).toBe('Quạt trần')
    await sortBy('Số lượng')
    await draw(null)
    await draw(table({ initialSort: { id: 'name', dir: 'desc' } }))
    expect(names()[0]).toBe('Bóng đèn')
    expect(host.querySelector('th[aria-sort="ascending"]')?.textContent).toContain('Số lượng')
    await draw(null)
    setTableOwner('minh')
    await draw(table({ initialSort: { id: 'name', dir: 'desc' } }))
    expect(names()[0]).toBe('Quạt trần')
  })

  it('remembers that the person turned sorting off, instead of going back to the page\'s own order', async () => {
    await draw(table({ initialSort: { id: 'name', dir: 'asc' } }))
    await sortBy('Tên'); await sortBy('Tên')
    expect(host.querySelector('th[aria-sort]')).toBeNull()
    await draw(null)
    await draw(table({ initialSort: { id: 'name', dir: 'asc' } }))
    expect(host.querySelector('th[aria-sort]')).toBeNull()
  })

  it('forgets nothing it cannot keep: blocked storage is not an error', async () => {
    const set = vi.spyOn(storage, "setItem").mockImplementation(() => { throw new Error("full") })
    await draw(table())
    await sortBy('Tên')
    expect(names()[0]).toBe('Bóng đèn')
    set.mockRestore()
  })
})

describe('filtering by column', () => {
  it('offers a filter for each column with a value and the right kind of field for what the rows hold', async () => {
    await draw(table())
    await click(button('Lọc theo cột'))
    const panel = host.querySelector('.desk-dtf-panel')!
    const kinds = [...panel.querySelectorAll('.desk-dtf-field')].map((f) => `${f.querySelector('.desk-dtf-name')?.textContent}:${f.getAttribute('data-kind')}`)
    expect(kinds).toEqual(['Tên:text', 'Số lượng:number', 'Giá:number', 'Ngày:date', 'Tình trạng:select', 'Mã hàng:text'])
  })

  it('finds words without accent marks, picks values, and keeps a from–to range of numbers and of dates', async () => {
    await draw(table())
    await click(button('Lọc theo cột'))
    await type(host.querySelector('.desk-dtf-field[data-kind="text"] input'), 'den')
    expect(names()).toEqual(['Đèn bàn', 'Bóng đèn'])
    await click(button('Xoá lọc'))
    expect(names()).toHaveLength(6)

    const box = [...host.querySelectorAll('.desk-dtf-pick')].find((l) => l.textContent?.startsWith('Hết hàng'))!.querySelector('input')
    await click(box)
    expect(names()).toEqual(['Quạt trần', 'Bóng đèn'])
    await click(button('Xoá lọc'))

    await type(host.querySelector('input[aria-label="Số lượng: Từ"]'), '5')
    await type(host.querySelector('input[aria-label="Số lượng: Đến"]'), '40')
    expect(names()).toEqual(['Đèn bàn', 'Ổ cắm', 'Công tắc'])
    await click(button('Xoá lọc'))

    await type(host.querySelector('input[aria-label="Giá: Từ"]'), '100.000')
    expect(names()).toEqual(['Đèn bàn', 'Quạt trần', 'Dây điện'])
    await click(button('Xoá lọc'))

    await type(host.querySelector('input[aria-label="Ngày: Từ"]'), '2026-12-01')
    await type(host.querySelector('input[aria-label="Ngày: Đến"]'), '2026-12-05')
    expect(names()).toEqual(['Đèn bàn', 'Quạt trần', 'Dây điện'])
  })

  it('shows each active filter as a chip that drops that one, and "Xoá lọc" drops all of them', async () => {
    await draw(table())
    await click(button('Lọc theo cột'))
    await type(host.querySelector('input[aria-label="Số lượng: Từ"]'), '10')
    await click([...host.querySelectorAll('.desk-dtf-pick')].find((l) => l.textContent?.startsWith('Còn hàng'))!.querySelector('input'))
    expect([...host.querySelectorAll('.desk-dtf-chip')].map((c) => c.textContent)).toEqual(['Số lượng từ 10', 'Tình trạng Còn hàng'])
    expect(names()).toEqual(['Đèn bàn', 'Ổ cắm', 'Dây điện'])
    expect(host.querySelector('.kit-dt-count')?.textContent).toContain('lọc từ 6')
    await click(host.querySelector('.desk-dtf-chip[aria-label="Bỏ lọc cột Số lượng"]'))
    expect(names()).toHaveLength(4)
    await click(button('Xoá lọc'))
    expect(names()).toHaveLength(6)
    expect(host.querySelector('.desk-dtf-chip')).toBeNull()
  })

  it('remembers the filters for this person on this table', async () => {
    await draw(table())
    await click(button('Lọc theo cột'))
    await type(host.querySelector('.desk-dtf-field[data-kind="text"] input'), 'quat')
    await draw(null)
    await draw(table())
    expect(names()).toEqual(['Quạt trần'])
    expect(host.querySelector('.desk-dtf-chip')?.textContent).toBe('Tên “quat”')
    await draw(null)
    setTableOwner('minh')
    await draw(table())
    expect(names()).toHaveLength(6)
  })

  it('says when the filters hide every row and offers the way back, and leaves a small table to its sort', async () => {
    await draw(table())
    await click(button('Lọc theo cột'))
    await type(host.querySelector('.desk-dtf-field[data-kind="text"] input'), 'khong co')
    expect(host.querySelector('.kit-notice')?.textContent).toContain('Không có dòng nào khớp.')
    await click(host.querySelector('.kit-dt-state button'))
    expect(names()).toHaveLength(6)
    await draw(table({ rows: ROWS.slice(0, 3) }))
    expect(button('Lọc theo cột')).toBeUndefined()
    expect(host.querySelectorAll('thead .kit-dt-sort')).toHaveLength(6)
  })

  it('keeps the page\'s own filter and search working beside the column filters, and lets a column stay out', async () => {
    await draw(table({ filter: (r: Row) => r.qty > 0 }))
    expect(names()).toHaveLength(5)
    await click(button('Lọc theo cột'))
    expect(host.querySelector('.desk-dtf-panel')?.textContent).not.toContain('Cố định')
    await type(host.querySelector('.desk-dtf-field[data-kind="text"] input'), 'den')
    expect(names()).toEqual(['Đèn bàn'])
  })
})

describe('a table that shows one page of a longer list', () => {
  it('neither sorts nor filters that page on its own', async () => {
    await draw(table({ serverPaged: true }))
    expect(host.querySelectorAll('thead .kit-dt-sort')).toHaveLength(0)
    expect(button('Lọc theo cột')).toBeUndefined()
  })

  it('hands the sort to the screen when it answers one, without sorting the page again by itself first', async () => {
    const seen: unknown[] = []
    await draw(table({ serverPaged: true, onSortChange: (s: unknown) => seen.push(s), sort: { id: 'qty', dir: 'desc' } }))
    expect(button('Lọc theo cột')).toBeUndefined()
    expect(host.querySelector('th[aria-sort="descending"]')?.textContent).toContain('Số lượng')
    await sortBy('Tên')
    expect(seen).toEqual([{ id: 'name', dir: 'asc' }])
    expect([...kept.keys()].filter((k) => k.startsWith('desk.table'))).toEqual([])
  })
})

describe('the rules of a column filter', () => {
  it('reads numbers the way people write them', () => {
    expect([parseNumber('1.200.000'), parseNumber('1,200,000'), parseNumber('12,5'), parseNumber('0.500'), parseNumber('45.000 đ'), parseNumber('-3'), parseNumber('abc'), parseNumber('')])
      .toEqual([1200000, 1200000, 12.5, 0.5, 45000, -3, null, null])
  })
  it('picks a kind from the cells: numbers, ISO dates, a few repeating values, else words', () => {
    expect(filterKind([1, 2, null], false)).toBe('number')
    expect(filterKind(['1.000', '2.500'], true)).toBe('number')
    expect(filterKind(['2026-12-01', '2026-12-02T10:00:00Z'], false)).toBe('date')
    expect(filterKind(['a', 'b', 'a', 'b', 'a', 'b'], false)).toBe('select')
    expect(filterKind(['a1', 'b2', 'c3', 'd4'], false)).toBe('text')
    expect(filterKind(['a', 'b', 'a', 'b'], false, 'text')).toBe('text')
  })
  it('lets an empty cell fail a range but pass an unset filter', () => {
    expect(passes({ min: '5' }, 'number', null)).toBe(false)
    expect(passes({}, 'number', null)).toBe(true)
    expect(passes({ pick: [''] }, 'select', null)).toBe(true)
  })
})

describe('a table that opens a record opens it from anywhere on the row', () => {
  const cell = (r: number, c: number) => [...host.querySelectorAll('tbody tr.kit-dt-row')][r]?.querySelectorAll('td')[c]
  it('once per click, on the name or beside it; a cell with its own control keeps its clicks', async () => {
    const onOpen = vi.fn(), onTap = vi.fn()
    const columns: DeskColumn<Row>[] = [...COLUMNS.slice(0, 2), { id: 'go', header: 'Việc', cell: () => createElement('button', { type: 'button', onClick: onTap }, 'Thu tiền') }]
    await draw(table({ onOpen, columns }))
    await click(cell(1, 1))
    expect(onOpen.mock.calls.map(([r]) => (r as Row).id)).toEqual(['b'])
    await click(cell(0, 0)?.querySelector('.kit-dt-open'))
    expect(onOpen).toHaveBeenCalledTimes(2)
    await click(cell(2, 2)?.querySelector('button')); await click(cell(2, 2))
    expect(onTap).toHaveBeenCalledTimes(1)
    expect(onOpen).toHaveBeenCalledTimes(2)
  })
  it('does nothing on a table that opens nothing', async () => {
    await draw(table())
    await click(cell(1, 1))
    expect(host.querySelector('.desk-dt')?.hasAttribute('data-opens')).toBe(false)
  })
})
