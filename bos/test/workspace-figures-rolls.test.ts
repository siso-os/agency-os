// @vitest-environment jsdom
// A sum that rolls to its new value reads as the page writes it, before and after: "73.227,50 $" does not turn into "73.227,50 US$" when a button is pressed. The
// size of the big sum on Today is worked out for those words, so two letters more ran off the edge of a phone.
import { act, createElement as h } from 'react'
import { createRoot } from 'react-dom/client'
import { setLocale } from '@siso-blocks/ui'
import { afterEach, expect, it, vi } from 'vitest'
import { Rolling } from '../workspace/src/base/art.tsx'
import { full } from '../workspace/src/today/say.ts'
import { ChangedMoney } from '../workspace/src/today/today.tsx'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
const undo: (() => unknown)[] = []
afterEach(async () => { for (const one of undo.splice(0).reverse()) await one(); setLocale('en') })
const plainly = (words: string | null | undefined) => (words ?? '').replace(/\s/g, ' ')
async function page() {
  const el = document.body.appendChild(document.createElement('div')), root = createRoot(el); undo.push(async () => { await act(async () => root.unmount()); el.remove() })
  const had = [Element.prototype.animate, Element.prototype.getBoundingClientRect] as const
  Element.prototype.animate = () => ({ cancel() {} }) as unknown as Animation
  Element.prototype.getBoundingClientRect = () => new DOMRect(0, 0, 80, 20)
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
  undo.push(() => { [Element.prototype.animate, Element.prototype.getBoundingClientRect] = had; vi.unstubAllGlobals() })
  const shows = async (node: ReturnType<typeof h>, rolls: boolean) => {
    await act(async () => { root.render(node) })
    const live = el.querySelector('[data-live]')!
    expect(!!live.querySelector('[data-touch-roll]')).toBe(rolls)
    return plainly([...live.childNodes].filter((one) => one instanceof Text).map((one) => one.textContent).join(''))
  }
  return { el, shows }
}

it.each([['vi', 'USD', '73.227,50 $'], ['en', 'USD', '$73,227.50'], ['vi', 'VND', '7.322.750 ₫'], ['en', 'EUR', '€73,227.50']] as const)('the sum on Today, in %s and %s, is the same words once it rolled', async (lang, currency, words) => {
  setLocale(lang); const { el, shows } = await page(), one = (cents: number) => h(ChangedMoney, { cents, currency, plain: full(cents, currency) })
  expect(await shows(one(7_322_750), false)).toBe(words); await shows(one(100), true); expect(await shows(one(7_322_750), true)).toBe(words)
  // Each character, including the currency sign, occupies one slot while the digits roll.
  expect(el.querySelectorAll('[data-touch-roll] > *')).toHaveLength(words.length)
})
it('keeps the supplied currency sign and accepts a number as plain text', async () => {
  const { shows } = await page(); expect(await shows(h(Rolling, { value: 12, format: 'currency', currency: 'USD', locale: 'vi-VN', plain: '12 $' }), false)).toBe('12 $')
  expect(await shows(h(Rolling, { value: 12, plain: 12 }), true)).toBe('12')
})
