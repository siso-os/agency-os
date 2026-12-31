// MoneyInput (ui/src/money) is a đồng field: no currency menu, and by default no currency code beside the digits (the ₫
// already names it; say it once). `showCode` brings the code back. A host that still passes `currencies` (outside the
// type) gets the same đồng field, not a menu.
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { MoneyInput } from '../src/money/money.tsx'

const render = (props: Record<string, unknown> = {}) =>
  renderToStaticMarkup(h(MoneyInput, { label: 'Số tiền', value: 150000, ...props } as Parameters<typeof MoneyInput>[0]))

const menu = /aria-haspopup="listbox"/
const code = />VND</

describe('MoneyInput, one currency', () => {
  it('draws no currency menu and no code by default, and still the ₫ and the digits', () => {
    const html = render()
    expect(html).not.toMatch(menu)
    expect(html).not.toMatch(code)
    expect(html).toContain('₫')
    expect(html).toMatch(/value="150[.,]000"/)
  })

  it('shows the code with showCode', () => {
    const html = render({ showCode: true })
    expect(html).not.toMatch(menu)
    expect(html).toMatch(code)
  })

  it('takes an untyped currencies list without breaking, and still draws no menu', () => {
    for (const currencies of [['VND'], ['VND', 'USD', 'EUR']]) {
      let html = ''
      expect(() => { html = render({ currencies }) }).not.toThrow()
      expect(html).not.toMatch(menu)
      expect(html).not.toMatch(/>USD</)
      expect(html).not.toMatch(code)
    }
  })
})
