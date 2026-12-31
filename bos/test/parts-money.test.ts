// @vitest-environment jsdom
// The parts for people, days, money and scanners (bos/src/parts), under a person's hand; the rest: parts.test.ts.
import { act, createElement as h } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { $, $$, at, click, draw, host, press, redraw, type, ui, type Nut } from './parts-fixture.ts'

describe('who, when, how much', () => {
  it('says how long ago in the words people use, on the shop\'s own days', () => {
    const now = Date.parse('2026-12-22T03:00:00Z') // 10:00 in Hà Nội
    expect(ui.ago('2026-12-22T02:59:40Z', now)).toBe('vừa xong')
    expect(ui.ago('2026-12-22T02:55:00Z', now)).toBe('5 phút')
    expect(ui.ago('2026-12-21T18:00:00Z', now)).toBe('9 giờ') // 01:00 today there, yesterday in London
    expect(ui.ago('2026-12-21T07:20:00Z', now)).toBe('hôm qua 14:20')
    expect(ui.ago('2026-12-12T07:20:00Z', now)).toBe('12/12/2026')
    expect(ui.ago('2026-12-22', now)).toBe('Hôm nay')
    expect(ui.ago('hỏng', now)).toBe('—')
  })
  it('initials are the last two words of a name, without what stands in brackets', () => {
    expect(ui.initials('Phạm Minh Tâm (demo)')).toBe('MT')
    expect(ui.initials('Đức')).toBe('Đ')
  })
  it('an amount the viewer may not see draws neither it nor the old price', async () => {
    await draw(h(ui.Amount, { value: 100000, was: 200000, hidden: true }))
    expect(host.textContent).not.toMatch(/\d/)
  })
})

describe('days', () => {
  it('names the usual periods as date keys, both days counted', () => {
    expect(ui.periodDays('month', '2026-12-22')).toEqual({ from: '2026-12-01', to: '2026-12-22' })
    expect(ui.periodDays('lastMonth', '2026-01-05')).toEqual({ from: '2025-12-01', to: '2025-12-31' })
    expect(ui.periodDays('7', '2026-03-03')).toEqual({ from: '2026-02-25', to: '2026-03-03' })
    expect(ui.periodDays('quarter', '2026-12-22')).toEqual({ from: '2026-10-01', to: '2026-12-22' })
  })
  it('reads a day as people write it, and refuses one that is not a day', () => {
    expect(ui.typedDay('3/12', '2026-12-22')).toBe('2026-12-03')
    expect(ui.typedDay('03/12/25', '2026-12-22')).toBe('2025-12-03')
    expect(ui.typedDay('31/2', '2026-12-22')).toBeNull()
  })
  it('refuses a last day before the first, and hands over the typed ones', async () => {
    const set = vi.fn()
    await draw(h(ui.Period, { value: { from: '2026-11-03', to: '2026-11-15' }, onValueChange: set }))
    await click($('button'))
    const [a, b] = $$('input') as [Nut, Nut]
    await type(a, '12/11/2026'); await type(b, '3/11/2026'); await click($('button[type="submit"]'))
    expect($('[role="alert"]').textContent).toBe('Ngày cuối phải sau ngày đầu')
    expect(set).not.toHaveBeenCalled()
    await type(b, '20/11/2026'); await click($('button[type="submit"]'))
    expect(set).toHaveBeenCalledWith({ from: '2026-11-12', to: '2026-11-20' }, null)
  })
})

describe('cash and the number pad', () => {
  it('offers the notes people hand over, never less than the bill', () => {
    expect(ui.likelyCash(618_000)).toEqual([620_000, 650_000, 700_000, 1_000_000])
    expect(ui.likelyCash(500_000).every((n: number) => n > 500_000)).toBe(true)
    expect(ui.likelyCash(0)).toEqual([])
  })
  it('shows the change, and what is short', async () => {
    const words = { label: 'Khách đưa', changeLabel: 'Thối lại', shortLabel: 'Còn thiếu', onGivenChange: () => {} }
    await draw(h(ui.Tender, { bill: 618_000, given: 700_000, ...words }))
    expect($('.ds-tender > p').textContent).toBe('Thối lại82.000 ₫')
    await redraw(h(ui.Tender, { bill: 618_000, given: 600_000, ...words }))
    expect($('.ds-tender > p').textContent).toBe('Còn thiếu18.000 ₫')
  })
})

describe('a scanner anywhere', () => {
  let at = 0
  const Heard = ({ on }: { on: (code: string) => void }) => { ui.useScanAnywhere(on); return h('div', null, h('input', { id: 'note', defaultValue: 'giao sau 17 giờ ' }), h('input', { id: 'ma', role: 'combobox', 'aria-expanded': false })) }
  /** Keys as a scanner sends them: the letter a typing tool made of it lands in the field, `code` says which key it was. */
  const keys = async (el: HTMLInputElement, text: string, gap: number, garble = (c: string) => c) => {
    el.focus()
    for (const c of text) {
      at += gap
      const e = new window.KeyboardEvent('keydown', { key: c, code: /\d/.test(c) ? `Digit${c}` : c === '-' ? 'Minus' : `Key${c.toUpperCase()}`, bubbles: true, cancelable: true })
      Object.defineProperty(e, 'timeStamp', { value: at })
      el.dispatchEvent(e); el.value += garble(c)
    }
    at += gap
    const end = new window.KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true, cancelable: true })
    Object.defineProperty(end, 'timeStamp', { value: at })
    await act(async () => { el.dispatchEvent(end) })
    at += 1000
    return end
  }
  it('takes a code out of the note it was typed into, and its Enter presses nothing', async () => {
    const on = vi.fn()
    await draw(h(Heard, { on }))
    const end = await keys($('#note'), 'DAADD-24', 8, (c) => (c === 'A' ? 'â' : c))
    expect(on).toHaveBeenCalledWith('daadd-24')
    expect($('#note').value).toBe('giao sau 17 giờ ')
    expect(end.defaultPrevented).toBe(true)
  })
  it('leaves a person typing alone, however long the word', async () => {
    const on = vi.fn()
    await draw(h(Heard, { on }))
    const end = await keys($('#note'), 'khachquen', 90)
    expect(on).not.toHaveBeenCalled()
    expect(end.defaultPrevented).toBe(false)
    expect($('#note').value).toContain('khachquen')
  })
  it('a field that wants codes keeps it, put right, and gets its Enter', async () => {
    const on = vi.fn()
    await draw(h(Heard, { on }))
    const end = await keys($('#ma'), 'ddow1234', 8, (c) => (c === 'o' ? 'ơ' : c))
    expect(on).not.toHaveBeenCalled()
    expect($('#ma').value).toBe('ddow1234')
    expect(end.defaultPrevented).toBe(false)
  })
})

describe('a column of fields', () => {
  it('reads what a spreadsheet copies: tabs, line ends, quoted cells', () => {
    expect(ui.readCells('150.000\t2\r\n20.000\t\r\n')).toEqual([['150.000', '2'], ['20.000', '']])
    expect(ui.readCells('"hai\ndòng"\t"nói ""a"""\n1')).toEqual([['hai\ndòng', 'nói "a"'], ['1']])
  })
  it('Enter goes down one, and a pasted block fills the cells below, saying what had no place', async () => {
    const fill = vi.fn()
    const Table = () => h('div', ui.useCellKeys(fill), [0, 1, 2].map((r) => h('input', { key: r, 'data-cell': `${r}:0` })))
    await draw(h(Table))
    const [a, b] = $$('input') as [Nut, Nut]
    a.focus(); await press(a, 'Enter')
    expect(at()).toBe(b)
    await press(b, 'ArrowUp')
    expect(at()).toBe(a)
    const paste = Object.assign(new window.Event('paste', { bubbles: true, cancelable: true }), { clipboardData: { getData: () => '1\n2\n3\n4\n' } })
    await act(async () => { b.dispatchEvent(paste) })
    expect(paste.defaultPrevented).toBe(true)
    expect(fill).toHaveBeenCalledWith([{ row: 1, col: 0, text: '1' }, { row: 2, col: 0, text: '2' }], 2)
  })
})

describe('small things that must hold', () => {
  it('NoticeList shows the most serious and opens the rest; nothing to say draws nothing', async () => {
    await draw(h(ui.NoticeList, { items: [{ id: 'a', text: 'nháp' }, false, { id: 'b', tone: 'crit', text: 'máy in hỏng' }] }))
    expect($$('.ds-notice').map((n) => n.textContent)).toEqual(['máy in hỏng'])
    await click($('.ds-notices-more'))
    expect($$('.ds-notice')).toHaveLength(2)
    await redraw(h(ui.NoticeList, { items: [false, null] }))
    expect(host.innerHTML).toBe('')
  })
  it('a press in a row\'s menu never opens the row', async () => {
    const row = vi.fn()
    await draw(h('div', { onClick: row }, h(ui.RowMenu, { items: [{ id: 'in', label: 'In lại' }] })))
    await click($('[data-more-menu]'))
    expect(row).not.toHaveBeenCalled()
  })
  it('PickBar is there only while something is ticked', async () => {
    await draw(h(ui.PickBar, { count: 0, onNone: () => {}, children: 'x' }))
    expect(host.innerHTML).toBe('')
  })
  it('Chips: one at a time lets go on a second press, several add up', async () => {
    const one = vi.fn(), many = vi.fn()
    await draw(h('div', null, h(ui.Chips, { label: 'a', options: [{ value: 'no', label: 'Nợ' }], value: 'no', onValueChange: one }), h(ui.Chips, { multi: true, label: 'b', options: [{ value: 'x', label: 'X' }, { value: 'y', label: 'Y' }], value: ['x'], onValueChange: many })))
    await click($$('button')[0]!); expect(one).toHaveBeenCalledWith('')
    await click($$('button')[2]!); expect(many).toHaveBeenCalledWith(['x', 'y'])
  })
})
