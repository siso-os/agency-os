// @vitest-environment jsdom
// PickOne: the one way to pick one thing from a list. Up to six choices a plain select; more, a box you type in.
import { createElement as h, useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { $, $$, click, draw, press, redraw, type, ui } from './desk-fixture.ts'

const names = ['Lan', 'Hùng', 'Mai', 'Đức', 'Thảo', 'Bình', 'Khánh', 'Ngọc']
const rows = (n: number) => names.slice(0, n).map((x, i) => ({ value: `u${i}`, label: x, hint: `nv${i}` }))

describe('PickOne', () => {
  it('keeps a short list as a plain select: no search box for six choices', async () => {
    await draw(h(ui.PickOne, { label: 'Người bán', options: rows(6), value: '', onChange: () => {}, empty: 'Chọn' }))
    expect($('select')).toBeTruthy()
    expect($('input[role="combobox"]')).toBeNull()
    expect($$('select option').map((o) => o.textContent)).toEqual(['Chọn', 'Lan (nv0)', 'Hùng (nv1)', 'Mai (nv2)', 'Đức (nv3)', 'Thảo (nv4)', 'Bình (nv5)'])
  })
  it('opens the list of the kit under a short one: the name, and what follows it on a second line', async () => {
    const got = vi.fn()
    await draw(h(ui.PickOne, { label: 'Người bán', options: rows(6), value: 'u1', onChange: got }))
    await press($('select'), 'ArrowDown')
    expect($$('.kit-pick-name').map((o) => o.textContent)).toEqual(['Lan', 'Hùng', 'Mai', 'Đức', 'Thảo', 'Bình'])
    expect($('.kit-pick-row[aria-selected="true"] small').textContent).toBe('nv1')
    await click($$('.kit-pick-row')[2]!)
    expect(got).toHaveBeenCalledWith('u2')
  })
  it('turns a seventh choice into a type-to-search box that finds a name without its accents, and hands back the value', async () => {
    const got = vi.fn()
    await draw(h(ui.PickOne, { label: 'Người bán', options: rows(8), value: '', onChange: got, empty: 'Chọn' }))
    expect($('select')).toBeNull()
    const box = $('input[role="combobox"]')
    expect(box.getAttribute('placeholder')).toBe('Chọn')
    await type(box, 'duc')
    expect($$('[role="option"]').map((o) => o.textContent)).toEqual(['Đứcnv3'])
    await click($('[role="option"]'))
    expect(got).toHaveBeenCalledWith('u3')
  })
  it('finds by the second line too (a code), and clears to the empty value', async () => {
    const got = vi.fn()
    const Host = () => { const [v, set] = useState('u1'); return h(ui.PickOne, { label: 'Người bán', options: rows(8), value: v, onChange: (x: string) => { got(x); set(x) }, empty: 'Chọn' }) }
    await draw(h(Host))
    expect($('input[role="combobox"]').value).toBe('Hùng')
    await type($('input[role="combobox"]'), 'nv5')
    expect($$('[role="option"]').map((o) => o.textContent)).toEqual(['Bìnhnv5'])
    await press($('input[role="combobox"]'), 'Escape') // the words are put down; the pick it held is shown again, with its clear button
    await click($('.kit-ss-clear'))
    expect(got).toHaveBeenCalledWith('')
  })
  it('shows a value the list no longer holds instead of lying, in both forms', async () => {
    await draw(h(ui.PickOne, { label: 'Hãng', options: rows(3), value: 'cu', onChange: () => {} }))
    expect($('select').value).toBe('cu')
    await redraw(h(ui.PickOne, { label: 'Hãng', options: rows(8), value: 'cu', onChange: () => {} }))
    expect($('input[role="combobox"]').value).toBe('cu')
  })
  it('puts a group in the second line of the search and an optgroup in the plain select', async () => {
    const opts = [{ value: 'a', label: 'Tốc độ', group: 'Thông số' }, { value: 'b', label: 'Mã hãng', group: 'Định danh' }]
    await draw(h(ui.PickOne, { label: 'Trường', options: opts, value: '', onChange: () => {} }))
    expect($$('optgroup').map((g) => g.getAttribute('label'))).toEqual(['Thông số', 'Định danh'])
    await redraw(h(ui.PickOne, { label: 'Trường', options: [...opts, ...rows(6)], value: '', onChange: () => {} }))
    await type($('input[role="combobox"]'), 'dinh danh')
    expect($$('[role="option"]').map((o) => o.textContent)).toEqual(['Mã hãngĐịnh danh'])
  })
  it('a list that grows past six turns into a search by itself', async () => {
    await draw(h(ui.PickOne, { label: 'Hãng', options: rows(6), value: '', onChange: () => {} }))
    expect($('select')).toBeTruthy()
    await redraw(h(ui.PickOne, { label: 'Hãng', options: rows(7), value: '', onChange: () => {} }))
    expect($('select')).toBeNull()
    expect($('input[role="combobox"]')).toBeTruthy()
  })
  it('plain keeps the select however long the list', async () => {
    await draw(h(ui.PickOne, { label: 'Trạng thái', options: rows(8), value: '', onChange: () => {}, plain: true }))
    expect($('select')).toBeTruthy()
  })
})
