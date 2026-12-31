// @vitest-environment jsdom
// A column's place in a phone row (Column.phone, ui/src/data-table): under 480 px 'end' sits on the title's line at the
// right and 'sub' is a muted line under it, both without the header label, whatever the column's priority. The marks
// are on the cells themselves (data-phone) and on the row that holds them (data-phone-row); the first column is the
// title and takes no place; a column with no place draws "header: value" as before. The layout is in the CSS, read
// from the file because jsdom does not lay out.
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { DataTable, type Column } from '../src/data-table/data-table.tsx'

type Invoice = { id: string; customer: string; total: number; due: string; note: string; status: string }

const rows: Invoice[] = [
  { id: 'HD-001', customer: 'Lan', total: 1_250_000, due: '16/11', note: 'Giao sáng', status: 'Tạm' },
  { id: 'HD-002', customer: 'Minh', total: 980_000, due: '17/11', note: '', status: 'Xong' },
]

const columns: Column<Invoice>[] = [
  { id: 'id', header: 'Số', phone: 'end' }, // the title: a place on the first column does nothing
  { id: 'total', header: 'Tổng', numeric: true, phone: 'end' },
  { id: 'customer', header: 'Khách', phone: 'sub' },
  { id: 'due', header: 'Hạn', priority: 3, phone: 'sub' },
  { id: 'note', header: 'Ghi chú', phone: 'sub', cell: (row) => row.note || null },
  { id: 'status', header: 'Trạng thái' },
]

function render(props: Partial<Parameters<typeof DataTable<Invoice>>[0]> = {}) {
  const host = document.createElement('div')
  host.innerHTML = renderToStaticMarkup(h(DataTable<Invoice>, { rows, columns, rowKey: (row) => row.id, label: 'Hoá đơn', ...props }))
  return host
}

const here = path.dirname(fileURLToPath(import.meta.url))
const css = readFileSync(path.join(here, '../src/data-table/data-table.css'), 'utf8')
/** The body of the phone query (under 480 px). */
const phone = css.match(/@media \(max-width: 479\.98px\) \{([\s\S]*?)\n\}/)?.[1] ?? ''

describe('DataTable phone places', () => {
  it("marks each placed cell with its place, and neither the title nor a column with no place", () => {
    const host = render()
    const [first] = [...host.querySelectorAll('tbody tr.kit-dt-row')]
    const cells = [...first!.querySelectorAll('td.kit-dt-cell')]
    expect(cells.map((cell) => cell.getAttribute('data-phone'))).toEqual([null, 'end', 'sub', 'sub', 'sub', null])
    expect(host.querySelectorAll('td[data-phone="end"]')).toHaveLength(2)
    expect(host.querySelectorAll('td[data-phone="sub"]')).toHaveLength(6)
    expect(cells[0]!.hasAttribute('data-lead')).toBe(true)
  })

  it('draws a placed cell without its header label, and a column with no place as "header: value"', () => {
    const cells = [...render().querySelectorAll('tbody tr.kit-dt-row')[0]!.querySelectorAll('td.kit-dt-cell')]
    for (const cell of cells.filter((cell) => cell.hasAttribute('data-phone'))) expect(cell.querySelector('.kit-dt-label')).toBeNull()
    expect(cells[1]!.textContent).toBe('1250000')
    expect(cells[5]!.querySelector('.kit-dt-label')?.textContent).toBe('Trạng thái')
    expect(cells[5]!.querySelector('.kit-dt-value')?.textContent).toBe('Tạm')
  })

  it('leaves a placed cell with nothing in it empty, so the CSS can give it no room', () => {
    const second = render().querySelectorAll('tbody tr.kit-dt-row')[1]!
    const note = second.querySelectorAll('td.kit-dt-cell')[4]!
    expect(note.getAttribute('data-phone')).toBe('sub')
    expect(note.childNodes).toHaveLength(0)
  })

  it('marks the rows of a table that has places, and only those', () => {
    expect([...render().querySelectorAll('tbody tr.kit-dt-row')].every((row) => row.getAttribute('data-phone-row') === '')).toBe(true)
    const plain = render({ columns: columns.map(({ phone: _phone, ...column }) => column) })
    expect(plain.querySelector('[data-phone], [data-phone-row]')).toBeNull()
    // Only the title has a place: nothing to lay out.
    const titleOnly = render({ columns: [columns[0]!, { id: 'status', header: 'Trạng thái' }] })
    expect(titleOnly.querySelector('[data-phone], [data-phone-row]')).toBeNull()
  })

  it('has the phone rules: the row grid, end on the first line, sub muted, an empty place gone, placed cells shown whatever their priority', () => {
    expect(phone).not.toBe('')
    expect(phone).toMatch(/\.kit-dt-row\[data-phone-row\]\s*\{[^}]*display:\s*grid/)
    expect(phone).toMatch(/\.kit-dt-cell\[data-phone="end"\]\s*\{[^}]*grid-row:\s*1/)
    expect(phone).toMatch(/\.kit-dt-cell\[data-phone="sub"\]\s*\{[^}]*color:\s*var\(--sys-ink-muted\)/)
    expect(phone).toMatch(/\.kit-dt-cell\[data-phone\]:empty\s*\{\s*display:\s*none/)
    expect(phone).toMatch(/\.kit-dt-table \.kit-dt-cell\[data-phone\]\s*\{[^}]*display:\s*block/)
    expect(css).not.toMatch(/:has\([^)]*\[data-phone/)
  })

  it('keeps its headings as chips; asked for a list, it has one choice in their place, and only when it is long', () => {
    const sorts = columns.map((column) => ({ ...column, sortable: column.id === 'customer' || column.id === 'total' })), many = Array.from({ length: 8 }, (_, n) => ({ ...rows[0]!, id: `HD-${n}`, total: 100 - n }))
    expect(render({ columns: sorts, rows: many }).querySelector('.kit-dt-by')).toBeNull()
    expect(phone).toMatch(/\.kit-dt-table thead tr\s*\{\s*display:\s*flex/)
    expect(render({ columns: sorts, phoneSort: 'list' }).querySelector('.kit-dt-by')).toBeNull()
    expect(render({ rows: many, phoneSort: 'list' }).querySelector('.kit-dt-by')).toBeNull()
    const long = render({ columns: sorts, rows: many, phoneSort: 'list' })
    expect([...long.querySelectorAll('.kit-dt-by option')].map((one) => one.getAttribute('value'))).toEqual(['', 'total', 'customer'])
    expect(long.querySelector('.kit-dt-turn')).toBeNull()
    expect(render({ columns: sorts, rows: many, phoneSort: 'list', initialSort: { id: 'total', dir: 'asc' } }).querySelector('.kit-dt-turn')).not.toBeNull()
    expect(css).toMatch(/\.kit-dt\[data-phone-sort="list"\] \.kit-dt-table thead\s*\{\s*display:\s*none/)
    expect(css).toMatch(/\.kit-dt-by\s*\{\s*display:\s*none/)
  })
  it('says how many rows there are only where some do not stand there', () => {
    expect(render().querySelector('.kit-dt-foot[data-whole] .kit-dt-count')?.textContent).toContain('1–2 / 2')
    expect(render({ pageSize: 1 }).querySelector('.kit-dt-count')?.textContent).toContain('1–1 / 2')
    expect(render({ filter: (row) => row.id === 'HD-001' }).querySelector('.kit-dt-count')?.textContent).toContain('lọc từ 2')
  })
  it('gives the row\'s "…" a column of its own beside both lines, without a label', () => {
    const row = render({ columns: [...columns.slice(0, 3), { id: 'more', header: 'Khác', phone: 'menu', cell: () => h('button', null, '…') }] }).querySelector('tbody tr')!
    expect(row.getAttribute('data-phone-row')).toBe('menu')
    expect(row.querySelector('td[data-phone="menu"]')!.textContent).toBe('…')
    expect(css).toMatch(/\[data-phone-row="menu"\]\s*\{[^}]*grid-template-columns:\s*minmax\(0, 1fr\) auto 48px/)
    expect(css).toMatch(/> \.kit-dt-cell\[data-phone="menu"\]\s*\{[^}]*grid-column:\s*3;\s*grid-row:\s*1 \/ span 2/)
  })
  it('puts what shares the muted line into one cell, a name only where asked, and leaves an empty value out', () => {
    const host = render({ columns: [columns[0]!, { id: 'total', header: 'Tổng', numeric: true, phone: 'named' }, { id: 'due', header: 'Hạn', phone: 'line' }, { id: 'note', header: 'Ghi chú', phone: 'line' }, { id: 'who', header: 'Người làm', phone: 'named', cell: (row) => ('note' in row && row.note ? 'Mai' : '—') }] })
    expect([...host.querySelectorAll('tbody td.kit-dt-line')].map((line) => [...line.children].map((one) => one.textContent))).toEqual([['Tổng 1250000', '16/11', 'Giao sáng', 'Người làm Mai'], ['Tổng 980000', '17/11']])
    expect(host.querySelector('tbody td.kit-dt-line')!.getAttribute('data-phone')).toBe('sub')
    expect(render().querySelector('.kit-dt-line')).toBeNull()
    // One of the two is away at any width: the cells on a phone, the line everywhere else.
    expect(css).toMatch(/\.kit-dt-row > \.kit-dt-line\s*\{\s*display:\s*none/)
    expect(css.match(/:is\(\[data-phone="line"\], \[data-phone="named"\]\)\s*\{\s*display:\s*none/g)).toHaveLength(2)
  })
  it('draws a loading row on a phone as a card of two bars', () => {
    const host = render({ state: 'loading' })
    expect(host.querySelector('table.kit-dt-table')?.getAttribute('aria-busy')).toBe('true')
    expect(host.querySelectorAll('tbody tr[aria-hidden]').length).toBeGreaterThan(0)
    expect(phone).toMatch(/\.kit-dt-table\[aria-busy\] tbody tr\s*\{[^}]*display:\s*grid/)
    expect(phone).toMatch(/\.kit-dt-table\[aria-busy\] tbody td:nth-child\(n \+ 3\)\s*\{\s*display:\s*none/)
  })
})
