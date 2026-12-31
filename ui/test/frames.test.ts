// The drawer's one-frame rules (src/drawer/drawer.css) reach two Arc copies through kit hooks, not their hashed class
// names: SegmentedControl's root is `.kit-segmented`, and MoneyInput's shell is `.kit-money-input > div > label + div`.
// A re-port of either Arc part that moves those nodes turns this red before a drawer grows a box again.
import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { MoneyInput } from '../src/money/money.tsx'
import { SegmentedControl } from '../src/segmented-control/segmented-control.tsx'

const css = readFileSync(new URL('../src/drawer/drawer.css', import.meta.url), 'utf8')

describe('drawer one-frame hooks', () => {
  it('SegmentedControl roots carry kit-segmented beside the caller class, and the drawer drops their wall', () => {
    const html = renderToStaticMarkup(createElement(SegmentedControl, {
      options: [{ value: 'a', label: 'Tất cả' }, { value: 'b', label: 'Tạm' }], value: 'a', onValueChange: () => {}, label: 'Lọc', className: 'mine',
    }))
    expect(html).toMatch(/^<div class="[^"]*\bkit-segmented mine\b[^"]*" role="group" aria-label="Lọc">/)
    expect(css).toContain('.dw .kit-segmented { border: 0; }')
  })

  for (const hideLabel of [false, true]) {
    it(`MoneyInput's shell is the div right after its label (hideLabel ${hideLabel})`, () => {
      const html = renderToStaticMarkup(createElement(MoneyInput, { label: 'Số tiền', hideLabel, value: 150000 }))
      const m = html.match(/^<div class="kit-money-input"(?: data-row="true")?><div class="([^"]*)"[^>]*><label [^>]*>Số tiền<\/label><div class="([^"]*)"/)
      expect(m, html.slice(0, 300)).not.toBeNull()
      expect(m![1]).toMatch(/field/)
      expect(m![2]).toMatch(/control/)
      expect(css).toContain('.dw .kit-money-input > div > label + div {')
    })
  }
})
