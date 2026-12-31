// @vitest-environment jsdom
// The table's row press, the honest count when only part of a list is loaded, and the first column that stays.
import { createElement as h, act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DataTable, MoneyInput, QuantityStepper, setLocale } from '../src/index.ts'

;(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true
type Row = { id: string; name: string; price: number }
const rows: Row[] = [{ id: 'a', name: 'Beans', price: 3 }, { id: 'b', name: 'Mug', price: 1 }]
const columns = [{ id: 'name', header: 'Name' }, { id: 'price', header: 'Price', numeric: true, sortable: true, cell: (r: Row) => h('b', null, `${r.price} each`) }, { id: 'do', header: '', value: () => null, cell: () => h('button', { type: 'button', className: 'inner' }, 'Edit') }]
let box: HTMLDivElement, root: Root
beforeEach(() => { setLocale('en'); box = document.createElement('div'); document.body.append(box); root = createRoot(box) })
afterEach(() => { act(() => root.unmount()); box.remove(); setLocale('vi') })
const show = (props: Record<string, unknown>) => act(() => root.render(h(DataTable as never, { rows, columns, rowKey: (r: Row) => r.id, label: 'Things', ...props } as never)))
const press = (el: Element | null | undefined) => act(() => { el?.dispatchEvent(new MouseEvent('click', { bubbles: true })) })

describe('data table', () => {
  it('opens from anywhere on the row, once, and not from a control inside it', () => {
    const onOpen = vi.fn()
    show({ onOpen })
    const row = box.querySelector('tbody tr')
    press(row?.querySelectorAll('td')[1])
    expect(onOpen).toHaveBeenCalledTimes(1)
    press(row?.querySelector('.inner'))
    expect(onOpen).toHaveBeenCalledTimes(1)
    press(row?.querySelector('.kit-dt-open'))
    expect(onOpen).toHaveBeenCalledTimes(2)
  })
  it('puts the link of a row on its name, never on the ticks before it, also where the name is a small line on a phone', () => {
    const onOpen = vi.fn(), tick = { id: 'pick', header: '', cell: () => h('input', { type: 'checkbox', 'aria-label': 'Tick' }) }
    for (const name of [{ id: 'name', header: 'Name' }, { id: 'name', header: 'Name', phone: 'sub' }, { id: 'called', header: 'Name', value: (r: Row) => r.name }]) {
      show({ onOpen, rowHref: (r: Row) => `#/things/${r.id}`, columns: [tick, name, columns[1]] })
      const links = [...box.querySelectorAll('tbody a')]
      expect(links.map((one) => [one.textContent, one.getAttribute('href')])).toEqual([['Beans', '#/things/a'], ['Mug', '#/things/b']])
      expect(links.some((one) => one.querySelector('input'))).toBe(false)
    }
    press(box.querySelector('tbody a')); expect(onOpen).toHaveBeenCalledTimes(1)
    show({ onOpen, rowHref: () => '#/', columns })
    expect(box.querySelector('tbody td a')?.textContent).toBe('Beans')
  })
  it('leaves a row alone when there is nowhere to open', () => {
    show({})
    expect(box.querySelector('[data-opens]')).toBeNull()
  })
  it('says how much of a long list is loaded, also when nothing matches', () => {
    show({ total: 3482 })
    expect(box.querySelector('.kit-dt-count')?.textContent).toContain('2 of 3,482 rows loaded')
    show({ total: 3482, query: 'zzz' })
    expect(box.textContent).toContain('No results for “zzz”. 2 of 3,482 rows loaded.')
    show({ total: 2 })
    expect(box.textContent).not.toContain('loaded')
  })
  it('sorts by the plain number under a drawn cell', () => {
    show({ initialSort: { id: 'price', dir: 'asc' } })
    expect([...box.querySelectorAll('.kit-dt-open, [data-lead] .kit-dt-value')].map((c) => c.textContent).slice(0, 2)).toEqual(['Mug', 'Beans'])
  })
  it('keeps the number header and every formatted value aligned after sorting', () => {
    show({})
    const heading = box.querySelector('th[data-numeric]')!
    expect(heading.textContent).toBe('Price')
    press(heading.querySelector('button'))
    expect(heading.getAttribute('aria-sort')).toBe('ascending')
    expect([...box.querySelectorAll('tbody td[data-numeric] b')].map(cell => cell.textContent)).toEqual(['1 each', '3 each'])
  })
  it('keeps the first column when asked', () => {
    show({ stickyStart: true, select: { keys: new Set(), onChange: () => {} } })
    expect(box.querySelector('.kit-dt')?.getAttribute('data-sticky')).toBe('true')
    expect(box.querySelector('.kit-dt')?.getAttribute('data-before')).toBe('1')
  })
})

describe('number boxes', () => {
  it('adds a tenth three times and gets 0.3', () => {
    const seen: number[] = []
    let value = 0
    const draw = () => act(() => root.render(h(QuantityStepper, { label: 'Kilos', step: 0.1, value, onValueChange: (v: number) => { value = v; seen.push(v) } })))
    draw()
    for (let i = 0; i < 3; i++) {
      act(() => { box.querySelector('input')?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true })); box.querySelector('input')?.dispatchEvent(new KeyboardEvent('keyup', { key: 'ArrowUp', bubbles: true })) })
      draw()
    }
    expect(seen).toEqual([0.1, 0.2, 0.3])
  })
  it('offers no "+10" chips unless a screen asks for them', () => {
    act(() => root.render(h(MoneyInput, { label: 'Cash', value: 1000 })))
    expect(box.querySelectorAll('button')).toHaveLength(0)
  })
})
