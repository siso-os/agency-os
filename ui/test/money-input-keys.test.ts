// @vitest-environment jsdom
// The real đồng field, driven key by key the way a browser drives it: "570.000" must not show 557000.
// jsdom does not edit a box on a key, so `key` does what a browser does: fires `beforeinput`, and when the field has not
// stopped it, writes the character at the selection, puts the caret after it and fires `input`. A field that handles the
// key itself (preventDefault) is then judged on its own text and caret. The parent holds the number, as a screen does.
import { act, createElement as h, useState } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { MoneyInput } from '../src/money/money.tsx'

const { document, window } = globalThis as unknown as { document: Document; window: Window & typeof globalThis }
let root: Root | null = null
let host: HTMLElement
let parent: { value: number | null } = { value: null }

beforeAll(() => { (globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true })
afterEach(() => { act(() => root?.unmount()); root = null; host?.remove() })

function Field({ start }: { start: number | null }) {
  const [v, setV] = useState<number | null>(start)
  parent.value = v
  return h(MoneyInput, { label: 'Giá bán', value: v, onValueChange: setV, quickAdd: [10_000, 50_000, 100_000] })
}

function mount(start: number | null = null) {
  parent = { value: start }
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
  act(() => root!.render(h(Field, { start })))
  const input = host.querySelector('input')!
  act(() => input.focus())
  return input
}

const nativeValue = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')!.set!
function write(input: HTMLInputElement, text: string, caret: number) {
  nativeValue.call(input, text)
  input.setSelectionRange(caret, caret)
  input.dispatchEvent(new window.Event('input', { bubbles: true }))
}
/** One key: beforeinput first; the browser's own edit only when the field left it alone. */
function key(input: HTMLInputElement, inputType: string, data: string | null = null) {
  act(() => {
    const before = new window.InputEvent('beforeinput', { inputType, data, bubbles: true, cancelable: true })
    input.dispatchEvent(before)
    if (before.defaultPrevented) return
    const start = input.selectionStart ?? 0, end = input.selectionEnd ?? 0, text = input.value
    if (inputType === 'insertText') write(input, text.slice(0, start) + (data ?? '') + text.slice(end), start + (data ?? '').length)
    else if (inputType === 'deleteContentBackward') start === end ? write(input, text.slice(0, Math.max(0, start - 1)) + text.slice(end), Math.max(0, start - 1)) : write(input, text.slice(0, start) + text.slice(end), start)
    else if (inputType === 'deleteContentForward') write(input, text.slice(0, start) + text.slice(start === end ? end + 1 : end), start)
  })
}
const type = (input: HTMLInputElement, text: string) => { for (const ch of text) key(input, 'insertText', ch) }
const backspace = (input: HTMLInputElement) => key(input, 'deleteContentBackward')
const del = (input: HTMLInputElement) => key(input, 'deleteContentForward')
const caretAt = (input: HTMLInputElement, position: number) => act(() => input.setSelectionRange(position, position))
function paste(input: HTMLInputElement, text: string) {
  act(() => {
    const event = new window.Event('paste', { bubbles: true, cancelable: true }) as Event & { clipboardData?: unknown }
    event.clipboardData = { getData: () => text }
    input.dispatchEvent(event)
  })
}
const caret = (input: HTMLInputElement) => input.selectionStart

describe('typing a price key by key', () => {
  it.each(['570.000', '570000', '570,000', '570 000', '570.000 ₫'])('%j shows 570.000 and the screen holds 570000', (typed) => {
    const input = mount()
    type(input, typed)
    expect(input.value).toBe('570.000')
    expect(parent.value).toBe(570000)
  })

  it('shows each step with its dots and the caret at the end (never a decimal)', () => {
    const input = mount()
    const steps: string[] = []
    for (const ch of '570.000') { key(input, 'insertText', ch); steps.push(`${input.value}@${caret(input)}`) }
    expect(steps).toEqual(['5@1', '57@2', '570@3', '570@3', '5.700@5', '57.000@6', '570.000@7'])
    expect(parent.value).toBe(570000)
  })

  it('typing over a price that was already there (select all) gives the new price only', () => {
    const input = mount(500000)
    act(() => input.setSelectionRange(0, input.value.length))
    type(input, '570.000')
    expect(input.value).toBe('570.000')
    expect(parent.value).toBe(570000)
  })

  it('typing 0 first, or past the limit, does not make a wrong number', () => {
    const input = mount()
    type(input, '0570000')
    expect(parent.value).toBe(570000)
    const full = mount(999_999_999_999)
    type(full, '1') // one digit more than the field holds: refused, the price stays
    expect(parent.value).toBe(999_999_999_999)
    expect(full.value).toBe('999.999.999.999')
  })
})

describe('editing in the middle', () => {
  it('a digit typed at the start goes first, and the caret stays behind it', () => {
    const input = mount(570000)
    caretAt(input, 0)
    key(input, 'insertText', '1')
    expect(input.value).toBe('1.570.000')
    expect(caret(input)).toBe(1)
    key(input, 'insertText', '2')
    expect(input.value).toBe('12.570.000')
    expect(parent.value).toBe(12570000)
  })

  it('a "." typed in the middle changes nothing and the next digit goes where the caret is (not to the end)', () => {
    const input = mount(570000)
    caretAt(input, 3) // 570|.000
    key(input, 'insertText', '.')
    expect(input.value).toBe('570.000')
    expect(caret(input)).toBe(3)
    key(input, 'insertText', '9')
    expect(input.value).toBe('5.709.000')
    expect(parent.value).toBe(5709000)
  })

  it('Backspace right after a dot takes the digit before the dot and keeps the caret there', () => {
    const input = mount(570000)
    caretAt(input, 4) // 570.|000
    backspace(input)
    expect(input.value).toBe('57.000')
    expect(caret(input)).toBe(2)
    expect(parent.value).toBe(57000)
  })

  it('Delete in front of a dot takes the next digit, and the caret stays', () => {
    const input = mount(570000)
    caretAt(input, 3) // 570|.000
    del(input)
    expect(input.value).toBe('57.000')
    expect(caret(input)).toBe(4)
    expect(parent.value).toBe(57000)
  })

  it('Backspace in the middle of a number, again and again, rubs digits out one by one', () => {
    const input = mount(1250000)
    caretAt(input, 3) // 1.2|50.000
    backspace(input)
    expect(input.value).toBe('150.000')
    expect(caret(input)).toBe(1)
    backspace(input)
    expect(input.value).toBe('50.000')
    backspace(input)
    expect(input.value).toBe('50.000')
    expect(parent.value).toBe(50000)
  })

  it('rubbing the old price out from the end, then typing the new one', () => {
    const input = mount(500000)
    caretAt(input, input.value.length)
    for (let i = 0; i < 6; i++) backspace(input)
    expect(input.value).toBe('')
    expect(parent.value).toBeNull()
    type(input, '570.000')
    expect(input.value).toBe('570.000')
    expect(parent.value).toBe(570000)
  })
})

describe('paste', () => {
  it.each(['570.000', '570000', '570,000', '570 000', '570.000 ₫', '570.000 đ', '₫570.000'])('%j reads 570.000', (text) => {
    const input = mount()
    paste(input, text)
    expect(input.value).toBe('570.000')
    expect(parent.value).toBe(570000)
  })

  it('a pasted "1.250.000 ₫" reads a million and a quarter, and a pasted decimal is cut to whole đồng', () => {
    const input = mount()
    paste(input, '1.250.000 ₫')
    expect(parent.value).toBe(1250000)
    const second = mount()
    paste(second, '570,5')
    expect(parent.value).toBe(570)
  })

  it('pasting into the middle puts the digits there and the caret behind them', () => {
    const input = mount(570000)
    caretAt(input, 3) // 570|.000
    paste(input, '12')
    expect(input.value).toBe('57.012.000')
    expect(parent.value).toBe(57012000)
    expect(caret(input)).toBe(6)
  })
})

describe('a keyboard that builds the number as one word (a composition)', () => {
  it('leaves the box alone while it composes, then reads the word and shows the dots', () => {
    const input = mount()
    for (const word of ['5', '57', '570', '5700']) {
      act(() => {
        nativeValue.call(input, word)
        input.setSelectionRange(word.length, word.length)
        input.dispatchEvent(new window.InputEvent('input', { bubbles: true, isComposing: true }))
      })
    }
    expect(input.value).toBe('5700') // not rewritten under the keyboard
    expect(parent.value).toBe(5700)
    act(() => input.dispatchEvent(new window.CompositionEvent('compositionend', { bubbles: true, data: '5700' })))
    expect(input.value).toBe('5.700')
    type(input, '00')
    expect(input.value).toBe('570.000')
    expect(parent.value).toBe(570000)
  })
})
