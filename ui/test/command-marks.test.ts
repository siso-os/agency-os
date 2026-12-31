// Which letters of a found name are marked (ui/src/command/marks.ts): accents folded, the start of a word before the middle of one.
import { describe, expect, it } from 'vitest'
import { marked } from '../src/command/marks.ts'

const show = (name: string, asked: string) => marked(name, asked).map((one) => (one.hit ? `[${one.text}]` : one.text)).join('')

describe('the letters that were asked for', () => {
  it.each([
    ['Nguyễn Thị Lan', 'ngu', '[Ngu]yễn Thị Lan'],
    ['Nguyễn Thị Lan', 'nguyen lan', '[Nguyễn] Thị [Lan]'],
    ['Đông Á', 'dong', '[Đông] Á'],
    ['New order', 'order', 'New [order]'],
    ['Reorder an order', 'order', 'Reorder an [order]'],
    ['Preorders', 'order', 'Pre[order]s'],
    ['Lena Hoff · 1033', '1033', 'Lena Hoff · [1033]'],
    ['Orders', 'orders?', '[Orders]'],
    ['Money', 'xyz', 'Money'],
    ['Money', '', 'Money'],
    ['', 'a', ''],
    // One letter marks the start of a word and never every "a" in the row.
    ['Amara takes over', 'a', '[A]mara takes over'],
    ['Banana', 'n', 'Banana'],
  ])('%s, asked %s', (name, asked, want) => { expect(show(name, asked)).toBe(want) })

  it('keeps every letter of the name, loose accents too', () => {
    for (const name of ['Nguyễn'.normalize('NFD'), 'Ưu đãi Tết', '☕ Cà phê', 'İstanbul']) for (const asked of ['ng', 'uu', 'ca phe', 'i'])
      expect(marked(name, asked).map((one) => one.text).join('')).toBe(name)
  })
})
