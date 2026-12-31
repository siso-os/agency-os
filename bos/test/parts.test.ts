// @vitest-environment jsdom
// The parts a screen is put together from (bos/src/parts): what each does under a person's hand. A browser proves
// how they look; this holds what they must never get wrong: which answer Enter takes, that a scanner's early Enter
// takes no wrong product, that a refused value is not lost, that taking back a change says so when it could not.
import { act, createElement as h, useState, type ComponentProps, type ReactElement } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { PickAnswer } from './parts-all.ts'
import { $, $$, POTS, at, clear, click, draw, press, redraw, setWide, type, ui, wait } from './parts-fixture.ts'

describe('the best answer first', () => {
  it('ranks a name that starts with the words over one that only holds them, and an exact code over all', () => {
    expect(ui.rank('noi 24', POTS).map((p) => p.value)).toEqual(['SP-NG24', 'SP-CH28'])
    expect(ui.rank('sp-ng2', POTS)[0]?.value).toBe('SP-NG2')
    expect(ui.rank('8935000012345', POTS).map((p) => p.value)).toEqual(['SP-CH28'])
    expect(ui.rank('zzz', POTS)).toEqual([])
    expect(ui.rank('', POTS)).toEqual(POTS)
  })
  it('finds a phone number however it is spaced', () => {
    const people = [{ value: '1', label: 'Lan 0901234500', codes: [] }, { value: '2', label: 'Hùng', codes: ['0901 234 567'] }]
    expect(ui.score('0901234567', { label: 'Hùng', codes: ['0901 234 567'] })).toBe(0) // one word, spaced in the list: not a word of it
    expect(ui.rank('0901 234 567', people)[0]?.value).toBe('2')
  })
  it('SearchSelect: Enter takes the best row, not the first of the list; and nothing while a word is being composed', async () => {
    const got = vi.fn()
    await draw(h(ui.SearchSelect, { label: 'Hàng', options: POTS.map((p) => ({ value: p.value, label: p.label, hint: p.hint, keywords: p.codes })), onValueChange: got }))
    const input = $('input[role="combobox"]')
    await type(input, 'noi 24')
    expect($$('[role="option"]').map((o) => o.textContent)).toHaveLength(2)
    await press(input, 'Enter', { isComposing: true })
    await press(input, 'Enter', { keyCode: 229 })
    expect(got).not.toHaveBeenCalled()
    await press(input, 'Enter')
    expect(got.mock.calls[0]?.[0]).toBe('SP-NG24')
  })
  it('SearchSelect says which code matched when it is not on the row', async () => {
    await draw(h(ui.SearchSelect, { label: 'Hàng', options: POTS.map((p) => ({ value: p.value, label: p.label, hint: p.hint, keywords: p.codes })) }))
    await type($('input[role="combobox"]'), '89350000999')
    expect($('[role="option"]').textContent).toContain('SP-NG24 · 8935000099999')
  })
  it('SearchSelect has a foot that knows what was typed, is reached by Tab, and shuts the list when something in it is pressed', async () => {
    const made = vi.fn(), foot = (typed: string) => h('button', { type: 'button', onClick: () => made(typed) }, `Tạo "${typed}"`)
    await draw(h(ui.SearchSelect, { label: 'Hàng', options: POTS.map((p) => ({ value: p.value, label: p.label })), footer: foot }))
    const input = $('input[role="combobox"]'), button = () => $$('.kit-ss-foot button')[0] as HTMLElement | undefined
    await type(input, ' nồi đất '); expect(button()?.textContent).toBe('Tạo "nồi đất"')
    await press(input, 'Tab'); expect(document.activeElement).toBe(button()); await press(button()!, 'Escape'); expect(document.activeElement).toBe(input); expect(button()).toBeUndefined()
    await type(input, 'nồi đất'); await click(button()!); expect(made.mock.calls).toEqual([['nồi đất']]); expect($$('[role="listbox"]')).toHaveLength(0)
  })
})

describe('SearchPick', () => {
  const Pick = (props: Partial<ComponentProps<typeof ui.SearchPick>> & { onPick: (a: PickAnswer) => void }) => h(ui.SearchPick, { label: 'Hàng', delay: 5, find: (q: string) => ui.rank(q, POTS), ...props })
  it('arrows walk the answers, Enter takes the marked one and the field empties', async () => {
    const got = vi.fn()
    await draw(Pick({ onPick: got }))
    const input = $('input')
    await type(input, 'noi gang'); await wait(20)
    expect($$('[role="option"]')).toHaveLength(2)
    await press(input, 'ArrowDown')
    expect($('[aria-selected="true"]').dataset.value).toBe('SP-NG2')
    await press(input, 'Enter')
    expect(got.mock.calls[0]?.[0].value).toBe('SP-NG2')
    expect(input.value).toBe('')
    expect($$('[role="option"]')).toHaveLength(0)
  })
  it('a scanner: an Enter that comes before the answers takes the one exact code', async () => {
    const got = vi.fn()
    await draw(Pick({ onPick: got, find: async (q: string) => { await new Promise<void>((r) => { setTimeout(r, 30) }); return ui.rank(q, POTS) } }))
    const input = $('input')
    await type(input, '8935000099999'); await press(input, 'Enter')
    expect(got).not.toHaveBeenCalled()
    await wait(60)
    expect(got.mock.calls.map((c) => c[0].value)).toEqual(['SP-NG24'])
  })
  it('an early Enter takes nothing when several fit: the person chooses', async () => {
    const got = vi.fn()
    await draw(Pick({ onPick: got }))
    await type($('input'), 'noi gang'); await press($('input'), 'Enter'); await wait(20)
    expect(got).not.toHaveBeenCalled()
    expect($$('[role="option"]')).toHaveLength(2)
  })
  it('says nothing fits and hands the words on, says when the search failed, and never offers a disabled row', async () => {
    const none = vi.fn(), got = vi.fn()
    await draw(Pick({ onPick: got, onEnterNone: none }))
    await type($('input'), 'xyz'); await wait(20)
    expect(document.body.textContent).toContain('Không thấy “xyz”')
    await press($('input'), 'Enter')
    expect(none).toHaveBeenCalledWith('xyz')
    await redraw(Pick({ onPick: got, find: async () => { throw new Error('x') } }))
    await type($('input'), 'ab'); await wait(20)
    expect($('[role="alert"]').textContent).toContain('Chưa tìm được')
    await redraw(Pick({ onPick: got, find: () => [{ value: 'a', label: 'Kho cũ', disabled: true }] }))
    await type($('input'), 'kho'); await wait(20); await click($('[role="option"]')); await press($('input'), 'Enter')
    expect(got).not.toHaveBeenCalled()
  })
  it('remembers the last ones taken for this visit, and forgets them when somebody else signs in', async () => {
    await draw(Pick({ onPick: () => {}, remember: 'hang' }))
    await type($('input'), 'sp-ng24'); await wait(20); await press($('input'), 'Enter')
    await click($('input')); await wait(5)
    expect($$('[role="option"]').map((o) => o.dataset.value)).toEqual(['SP-NG24'])
    await press($('input'), 'Escape')
    ui.forgetPicks()
    await click($('input')); await wait(5)
    expect($$('[role="option"]')).toHaveLength(0)
  })
})

describe('Sheet and ListDetail', () => {
  it('a sheet closes on Escape and the backdrop, but not while a list is open over it, and gives its content up after', async () => {
    const close = vi.fn()
    await draw(h(ui.Sheet, { open: true, onClose: close, title: 'Khách mới', children: h('p', null, 'trong') }))
    const dialog = $('dialog')
    expect(dialog.open).toBe(true)
    expect(at().textContent).toBe('Khách mới')
    const over = document.createElement('div'); over.dataset.over = ''; dialog.append(over)
    await act(async () => { dialog.dispatchEvent(new window.Event('cancel', { cancelable: true })) })
    expect(close).not.toHaveBeenCalled()
    over.remove()
    await act(async () => { dialog.dispatchEvent(new window.Event('cancel', { cancelable: true })) })
    expect(close).toHaveBeenCalledTimes(1)
    await redraw(h(ui.Sheet, { open: false, onClose: close, title: 'Khách mới', children: h('p', null, 'trong') }))
    await wait(200)
    expect($('dialog')).toBeNull()
  })
  const List = () => {
    const [id, setId] = useState<string | null>(null)
    return h(ui.ListDetail, { label: 'Đang xem', title: 'Đơn', open: !!id, onClose: () => setId(null), nothing: 'Chọn một đơn', footer: h('button', { id: 'ok' }, 'Duyệt'),
      list: h(ui.PickList, { label: 'Đơn', value: id, onPick: setId, rows: [{ id: 'a', title: 'A' }, { id: 'b', title: 'B' }] }), children: h('p', { id: 'chi-tiet' }, id) })
  }
  it('side by side on a desk: arrows walk the rows, the picked one is marked and its buttons are there', async () => {
    await draw(h(List))
    expect($('.ds-ld-pane').textContent).toBe('Chọn một đơn')
    $('.ds-row').focus()
    await press(at(), 'ArrowDown')
    await click(at())
    expect($('#chi-tiet').textContent).toBe('b')
    expect($('[aria-current]').dataset.id).toBe('b')
    expect($('#ok')).not.toBeNull()
    expect($('dialog')).toBeNull()
  })
  it('on a phone the picked one is a sheet, with the same buttons', async () => {
    setWide(false)
    await draw(h(List))
    expect($('dialog')).toBeNull()
    await click($('.ds-row'))
    expect($('dialog').open).toBe(true)
    expect($('dialog #ok')).not.toBeNull()
    await click($('.ds-sheet-x')); await wait(200)
    expect($('dialog')).toBeNull()
  })
})

describe('where the cursor stands when something opens', () => {
  const sheet = (inside: ReactElement[]) => h(ui.Sheet, { open: true, onClose: () => {}, title: 'Mở ca', children: inside })
  const stands = async (inside: ReactElement[]) => {
    await draw(sheet(inside))
    const on = at(), said = /^[a-z]+$/.test(on.id) ? on.id : on.textContent
    await clear(); document.body.innerHTML = ''
    return said
  }
  const go = () => h(ui.Button, { id: 'chinh', key: 'b' }, 'Mở ca') // `ui` is there once beforeAll has run
  it('the first field, else the one main button, else the title; never "×"', async () => {
    expect(await stands([h('input', { id: 'tien', key: 'a' }), go()])).toBe('tien')
    expect(await stands([h('p', { key: 'a' }, 'x'), go()])).toBe('chinh')
    expect(await stands([go(), h(ui.Button, { id: 'hai', key: 'c' }, 'Khác')])).toBe('Mở ca')
    expect(await stands([h('input', { id: 'a', key: 'a' }), h('input', { id: 'ten', key: 't', 'data-autofocus': '' })])).toBe('ten')
  })
  it('a search that drops its list open is not opened by itself', async () => {
    expect(await stands([h(ui.SearchSelect, { key: 's', label: 'Hàng', options: [] }), go()])).toBe('Mở ca')
  })
  it('an Enter still held down presses nothing', async () => {
    await draw(sheet([go()]))
    const e = new window.KeyboardEvent('keydown', { key: 'Enter', repeat: true, bubbles: true, cancelable: true })
    await act(async () => { $('#chinh').dispatchEvent(e) })
    expect(e.defaultPrevented).toBe(true)
  })
})

describe('InlineEdit', () => {
  it('Enter saves what was typed as whole đồng; a refusal keeps the field open with its words', async () => {
    const save = vi.fn(async (v: number | null) => ((v ?? 0) < 1000 ? 'Thấp hơn giá sàn' : undefined))
    await draw(h(ui.InlineEdit, { kind: 'money', label: 'Giá bán', value: 5000, onSave: save }))
    await click($('.ds-edit-view'))
    await type($('.ds-edit-field'), '500'); await press($('.ds-edit-field'), 'Enter')
    expect(save).toHaveBeenLastCalledWith(500)
    expect($('.ds-edit-field').value).toBe('500')
    expect($('[role="alert"]').textContent).toBe('Thấp hơn giá sàn')
    await type($('.ds-edit-field'), '150.000'); await press($('.ds-edit-field'), 'Enter')
    expect(save).toHaveBeenLastCalledWith(150000)
    expect($('.ds-edit-view').textContent).toContain('150.000 ₫')
  })
  it('Escape puts the old value back and asks nobody; the same value asks nobody; words are no amount', async () => {
    const save = vi.fn()
    await draw(h(ui.InlineEdit, { kind: 'money', label: 'Giá', value: 5000, onSave: save }))
    await click($('.ds-edit-view')); await type($('.ds-edit-field'), '9'); await press($('.ds-edit-field'), 'Escape')
    expect($('.ds-edit-view').textContent).toContain('5.000 ₫')
    await click($('.ds-edit-view')); await press($('.ds-edit-field'), 'Enter')
    await click($('.ds-edit-view')); await type($('.ds-edit-field'), 'abc'); await press($('.ds-edit-field'), 'Enter')
    expect($('[role="alert"]').textContent).toBe('Gõ một con số')
    expect(save).not.toHaveBeenCalled()
  })
})

describe('undo', () => {
  const Ask = ({ back }: { back: () => void | Promise<string | void> }) => { const undo = ui.useUndo(); return h('button', { id: 'an', onClick: () => undo({ done: 'Đã ẩn khách', back }) }, 'Ẩn') }
  const find = (word: string) => {
    const b = $$('button').find((x) => x.textContent === word)
    if (!b) throw new Error(`no button "${word}"`)
    return b
  }
  /** What draws a toast is fetched with the first one. */
  const shows = (words: string) => vi.waitFor(async () => { await wait(20); expect(document.body.textContent).toContain(words) }, 9_000)
  it('offers to take it back, and says so when it could not', async () => {
    const back = vi.fn(async () => 'Khách đã được gộp')
    await draw(h(ui.ToastProvider, null, h(Ask, { back })))
    await click($('#an')); await shows('Đã ẩn khách')
    await click(find('Hoàn tác')); await wait(20)
    expect(back).toHaveBeenCalledTimes(1)
    expect(document.body.textContent).toContain('Chưa hoàn tác được')
    expect(document.body.textContent).toContain('Khách đã được gộp')
  })
  it('a provider inside a provider adds no second stack', async () => {
    await draw(h(ui.ToastProvider, null, h(ui.ToastProvider, null, h(Ask, { back: () => {} })))); await click($('#an')); await shows('Đã ẩn khách')
    const one = $$('[aria-label="Thông báo"], section[aria-label], ol[aria-label]').length
    await clear()
    await draw(h(ui.ToastProvider, null, h(Ask, { back: () => {} }))); await click($('#an')); await shows('Đã ẩn khách')
    expect(one).toBeGreaterThan(0); expect(one).toBe($$('[aria-label="Thông báo"], section[aria-label], ol[aria-label]').length)
  })
})
