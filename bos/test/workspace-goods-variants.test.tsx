// @vitest-environment jsdom
// A product with variants on a computer: each value stands under its own heading, as it does for a product without.
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { ToastProvider, setLocale } from '@siso-blocks/ui'
import { bare } from '../workspace/src/bare.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Row, Table } from '../workspace/src/base/model.ts'
import { needsOf, shared, span, standsOf } from '../workspace/src/goods/as-one.ts'
import { columnsOf, thingsOf } from '../workspace/src/goods/list.ts'
import { Rows } from '../workspace/src/goods/sale.tsx'
import { Goods } from '../workspace/src/goods/table.tsx'

globalThis.IS_REACT_ACT_ENVIRONMENT = true
const table: Table = {
  id: 't', name: 'Things', one: 'Thing', icon: 'Table2', order: 1, by: 'me', at: 1, views: [],
  fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'price', name: 'Price', type: 'money', currency: 'GBP' }, { id: 'web', name: 'Web', type: 'money', currency: 'GBP' }, { id: 'kind', name: 'Kind', type: 'choice', options: [{ id: 'k1', label: 'Rugs', tone: 'info' }, { id: 'k2', label: 'Lamps', tone: 'info' }] }, { id: 'maker', name: 'Maker', type: 'text' }, { id: 'code', name: 'Code', type: 'text' }, { id: 'n', name: 'Left', type: 'number' }, { id: 'low', name: 'Low', type: 'number' }, { id: 'fam', name: 'Family', type: 'text' }, { id: 'colour', name: 'Colour', type: 'text' }, { id: 'stuff', name: 'Made of', type: 'text' }],
  sell: { price: 'price', group: 'kind', code: 'code', brand: 'maker', family: 'fam', options: ['colour'], facts: ['stuff'], channels: [{ id: 'web', name: 'Web', field: 'web', less: 10 }] }, stock: { field: 'n', low: 'low', moves: [] },
}
const rug = { fam: 'rug', kind: 'k1', maker: 'Orrin', stuff: 'Wool', low: 1 }
const ROWS: Row['values'][] = [
  { ...rug, name: 'Wool rug, sand', colour: 'Sand', price: 100, code: 'A1', n: 0 },
  { ...rug, name: 'Wool rug, blue', colour: 'Blue', price: 150, code: 'A2', n: 4 },
  { ...rug, name: 'Wool rug, red', colour: 'Red', price: 150, code: 'A3', n: 5, stuff: 'Wool and cotton' },
  { name: 'Clip lamp', kind: 'k2', maker: 'Orrin', price: 20, code: 'B1', n: 7, low: 1, stuff: 'Tin' },
]
const open = (rows = ROWS) => { const held = bare({}); return new Box(memorySource(), { ...held, house: [{ ...held.house![0]!, currency: 'GBP' }], table: [table], row: rows.map((values, n) => ({ id: `r${n + 1}`, table: 't', order: n, values, by: 'me', at: 1, made: 1 })) }) }
const NAMES: Record<string, string> = { name: 'Name', group: 'Group', level: 'In stock', price: 'Price', state: 'Stand', code: 'Code', brand: 'Brand', full: 'Still missing' }
const wanted = ['name', 'code', 'brand', 'group', 'state', 'level', 'price', 'channel:web', 'field:stuff']
let root: Root | undefined, opened: unknown[], ticked: Set<string>
beforeEach(() => { setLocale('en'); document.body.innerHTML = ''; opened = []; ticked = new Set() })
afterEach(() => { act(() => root?.unmount()); root = undefined })
function show(box = open(), as: 'computer' | 'phone' = 'computer') {
  const things = thingsOf(box), all = columnsOf([table], (id) => NAMES[id] ?? id), columns = wanted.map((id) => all.find((one) => one.id === id)!)
  root ??= createRoot(document.body.appendChild(document.createElement('div')))
  act(() => root!.render(<ToastProvider><BoxContext value={box}>{as === 'phone' ? <Rows things={things} onOpen={(id) => opened.push(id)} /> : <Goods things={things} columns={columns} fixed sort={null} onSort={() => {}} onOpen={(...what) => opened.push(what)} ticked={ticked} onTick={(next) => { ticked = next; show(box) }} />}</BoxContext></ToastProvider>))
}
const lines = () => [...document.querySelectorAll('.gd-table tbody tr')]
const under = (line: Element, id: string) => line.querySelector(`[data-col="${id}"]`)!.textContent
const press = (at: Element) => act(() => { at.dispatchEvent(new MouseEvent('click', { bubbles: true })) })

describe('a product with variants', () => {
  it('has a cell for every heading, and each value in its own', () => {
    show(); const [rugs, lamp] = lines(), heads = [...document.querySelectorAll('.gd-table thead th')].map((one) => one.getAttribute('data-col'))
    for (const line of [rugs!, lamp!]) expect([...line.children].map((one) => one.getAttribute('data-col'))).toEqual(heads)
    expect(under(rugs!, 'group')).toBe('Rugs'); expect(under(rugs!, 'brand')).toBe('Orrin'); expect(under(rugs!, 'level')).toBe('91 sold out')
    expect(under(rugs!, 'price')).toBe('£100.00 – £150.00'); expect(under(rugs!, 'channel:web')).toBe('£90.00 – £135.00'); expect(under(rugs!, 'state')).toBe('1 sold out')
    expect(under(rugs!, 'code')).toBe('Varies'); expect(under(rugs!, 'field:stuff')).toBe('Varies'); expect(under(rugs!, 'name')).toBe('Wool rugVariants (3) · Sand · Blue · Red')
    expect(under(lamp!, 'price')).toBe('£20.00'); expect(under(lamp!, 'level')).toBe('7')
  })
  it('opens on a press, and each variant says what sets it apart', () => {
    show(); const name = document.querySelector('.gd-open')!; expect(name.getAttribute('aria-expanded')).toBe('false')
    press(name); expect(name.getAttribute('aria-expanded')).toBe('true'); expect(opened).toEqual([])
    expect(lines().slice(1, 4).map((one) => one.querySelector('.gd-name')!.textContent)).toEqual(['Sand', 'Blue', 'Red'])
    press(lines()[2]!.querySelector('.gd-name')!); expect(opened).toEqual([['r2']])
  })
  it('is ticked with all its variants, and shows when only some are', () => {
    show(); const box = () => lines()[0]!.querySelector('input')!
    press(box()); expect([...ticked]).toEqual(['r1', 'r2', 'r3']); expect(box().checked).toBe(true)
    press(document.querySelector('.gd-open')!); press(lines()[2]!.querySelector('input')!); expect([...ticked]).toEqual(['r1', 'r3']); expect(box().checked).toBe(false); expect(box().indeterminate).toBe(true)
  })
  it('says on a phone how many are left, and that one of them is sold out', () => {
    show(open(), 'phone'); const row = document.querySelector('.gd-group')!
    expect(row.textContent).toContain('9 left, 1 sold out'); expect(row.textContent!.replace(/\s/g, ' ')).toContain('£100.00 – £150.00')
    press(row); expect([...document.querySelectorAll('.gd-variant b')].slice(0, 1).map((one) => one.textContent)).toEqual(['Sand'])
  })
})

it('decides what several say as one', () => {
  expect(shared(['a', 'a'])).toBe('a'); expect(shared(['a', undefined])).toBeNull(); expect(shared([undefined, ''])).toBeUndefined()
  expect(span([undefined, 5, 3])).toEqual({ low: 3, high: 5 }); expect(span([undefined])).toBeUndefined()
  expect(standsOf([{ state: 'out' }, { state: 'out' }])).toEqual({ all: 'out' }); expect(standsOf([{ state: 'fine' }, { state: 'low' }, { state: 'low' }])).toEqual({ some: 'low', n: 2 })
  expect(needsOf([{ id: 'a', missing: [] }, { id: 'b', missing: ['price'] }, { id: 'c', missing: ['price', 'picture'] }])).toEqual([{ need: 'price', id: 'b' }, { need: 'picture', id: 'c' }])
})
