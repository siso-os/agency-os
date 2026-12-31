// One part of the bank's contract (bank.test.ts holds the rest), shared by bank-1.test.ts to bank-3.test.ts so they run
// side by side: every component in docs/bank.json is exported, marked `// uihub: siso:bos-<id>`, ships a demo
// for EVERY edge case (bos/src/core/types.ts EDGE_CASES), and draws each one in Vietnamese and English with no
// missing word (no raw key, no {placeholder}), and the two languages really differ.
import { act, createElement as h } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { setLocale, type Locale } from '@siso-blocks/ui'
import { BANK, DEMOS } from '../src/bank.ts'
import { BOS_MESSAGES } from '../src/core/i18n.ts'
import { EDGE_CASES, type BankDemo, type EdgeCase } from '../src/core/types.ts'

const KEYS = Object.keys(BOS_MESSAGES.vi)
// A word missing from the catalog renders as its key (t() falls back to the key): any `<namespace>.<word>` is one.
const RAW_KEY = new RegExp(`(^|[^\\w./@-])(${[...new Set(KEYS.map((key) => key.split('.')[0]))].join('|')})\\.[a-zA-Z][\\w.]*`)

/** Every text node, space-separated (textContent would glue "…lines." to a "Try again" button). */
function textOf(root: HTMLElement): string {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  const parts: string[] = []
  for (let node = walker.nextNode(); node; node = walker.nextNode()) parts.push(node.textContent ?? '')
  return parts.join(' ')
}
function draw(demo: BankDemo<any>, edge: EdgeCase, locale: Locale): HTMLElement {
  setLocale(locale)
  const host = document.createElement('div')
  if (edge === 'rtl') host.dir = 'rtl'
  document.body.append(host)
  let root!: Root
  act(() => { root = createRoot(host); root.render(h(demo.Component, demo.cases()[edge])) })
  const html = host.cloneNode(true) as HTMLElement
  act(() => root.unmount())
  host.remove()
  return html
}

/** Draws every `of`-th entry of the bank, starting at `part`. */
export function bankCases(part: number, of: number) {
beforeAll(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() })))
  vi.stubGlobal('IntersectionObserver', class { observe() {} unobserve() {} disconnect() {} })
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  Element.prototype.scrollIntoView = vi.fn()
})
afterAll(() => setLocale('vi'))

describe.each(BANK.filter((_, i) => i % of === part).map((entry) => [entry.id, entry] as const))('%s', (id) => {
  const demo = DEMOS[id]!
  it('exports every edge-case state in both languages', () => {
    for (const locale of ['vi', 'en'] as const) {
      setLocale(locale)
      expect(Object.keys(demo.cases()).sort(), locale).toEqual([...EDGE_CASES].sort())
    }
  })

  it('draws every edge case in Vietnamese and English with no missing word', () => {
    const texts: Record<Locale, string> = { vi: '', en: '' }
    for (const edge of EDGE_CASES) {
      for (const locale of ['vi', 'en'] as const) {
        const html = draw(demo, edge, locale)
        const text = `${textOf(html)} ${[...html.querySelectorAll('[aria-label],[title]')].map((el) => `${el.getAttribute('aria-label') ?? ''} ${el.getAttribute('title') ?? ''}`).join(' ')}`
        expect(text.trim().length, `${id} ${edge} ${locale} is blank`).toBeGreaterThan(0)
        expect(text, `${id} ${edge} ${locale} has a {placeholder}`).not.toMatch(/\{[a-zA-Z]+\}/)
        expect(text.match(RAW_KEY)?.[0], `${id} ${edge} ${locale} shows a raw key`).toBeUndefined()
        if (edge === 'loading') expect(html.querySelector('[role="status"]'), `${id} loading has no status`).not.toBeNull()
        if (edge === 'manyItems') expect(html.querySelectorAll('*').length, `${id} draws 10k items at once`).toBeLessThan(4000)
        texts[locale] += text
      }
    }
    expect(texts.en, `${id} reads the same in both languages`).not.toBe(texts.vi)
  })
})
}
