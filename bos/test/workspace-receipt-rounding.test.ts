import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { ReceiptView } from '../src/shop/receipt.tsx'

it.each([[1.005, 100, 0, 101], [1, 5000, 1.15, 5058]])('rounds receipt totals exactly for %s units at %s with %s percent tax', (qty, price, taxRatePct, total) => {
  const html = renderToStaticMarkup(h(ReceiptView, { money: String, doc: { number: '1', kind: 'receipt', issuedAt: '2026-01-01', seller: { name: 'Shop' }, lines: [{ name: 'Item', unit: 'kg', qty, price }], taxRatePct, pricesIncludeTax: false } }))
  expect(html).toContain('class="n">' + total + '</span>')
})
