// @vitest-environment jsdom
// A share is written the way its reader writes numbers: "2,6%" in Vietnamese, like every sum beside it, and "2.6%" in English.
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { setLocale, ToastProvider } from '@siso-blocks/ui'
import { act, createElement as h, Suspense, type ComponentType } from 'react'
import { createRoot } from 'react-dom/client'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { modulesFor } from '../workspace/src/all.tsx'
import { memorySource } from '../workspace/src/base/browser.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { formatShare } from '../workspace/src/base/words.ts'
import { EveryModule, ModulesContext } from '../workspace/src/modules.tsx'
import { percent } from '../workspace/src/revshare/words.ts'
import { shop } from '../workspace/src/sample/shop/open.ts'
import { Ninety } from '../workspace/src/watch/ninety.tsx'
import type { Saw } from '../workspace/src/watch/saw.ts'

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: Date.parse('2026-12-30T09:30:00Z') })
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }); vi.stubGlobal('IntersectionObserver', class { observe() {} unobserve() {} disconnect() {} })
  vi.stubGlobal('matchMedia', (media: string) => ({ matches: false, media, addEventListener() {}, removeEventListener() {} }))
})
afterAll(() => { setLocale('vi'); vi.useRealTimers(); vi.unstubAllGlobals() })

/** The page as its owner reads it. */
async function read(lang: 'en' | 'vi', id: string, path: string[], change?: (box: Box) => void): Promise<string> {
  const box = await Box.open(memorySource(), () => shop({ house: { lang } })), modules = modulesFor(lang), el = document.body.appendChild(document.createElement('div')), root = createRoot(el)
  setLocale(lang); box.quietly(() => change?.(box))
  const page = modules.find((one) => one.id === id)!.page as unknown as ComponentType<{ path: string[] }>
  const settle = () => act(async () => { await vi.dynamicImportSettled(); await new Promise((go) => setTimeout(go, 20)) })
  await act(async () => { root.render(h(BoxContext, { value: box }, h(EveryModule, { value: modules }, h(ModulesContext, { value: modules }, h(ToastProvider, null, h(Suspense, { fallback: null }, h(page, { path }))))))) })
  for (let n = 0; n < 5; n++) await settle()
  const said = [...el.querySelectorAll('*')].filter((one) => !one.children.length).map((one) => one.textContent).join(' '); await act(async () => { root.unmount() }); el.remove(); return said
}
const shares = (said: string) => said.match(/\d+(?:[.,]\d+)?%/g) ?? []

const SRC = join(import.meta.dirname, '..', 'workspace', 'src')
describe('a share', () => {
  it('is said by one function, to the hundredth, without a nought too many', () => {
    expect([12.5, 2.6, 5, 0, 0.25, -3.5, 1234.5].map((one) => formatShare(one, 'vi'))).toEqual(['12,5%', '2,6%', '5%', '0%', '0,25%', '-3,5%', '1.234,5%'])
    expect([12.5, 2.6, 5, 0, 0.25, -3.5, 1234.5].map((one) => formatShare(one, 'en'))).toEqual(['12.5%', '2.6%', '5%', '0%', '0.25%', '-3.5%', '1,234.5%'])
  })
  it('is said so on an invoice for a part of what somebody sold', () => {
    setLocale('vi'); expect(percent(1250)).toBe('12,5%'); setLocale('en'); expect(percent(1250)).toBe('12.5%')
  })
  it('is written by hand nowhere else than in the word that is kept on a partner', () => {
    const files = readdirSync(SRC, { recursive: true, encoding: 'utf8' }).filter((one) => /\.tsx?$/.test(one))
    expect(files.length).toBeGreaterThan(1000); expect(files.filter((one) => /bps \/ 100\}%/.test(readFileSync(join(SRC, one), 'utf8')))).toEqual(['partners/acts.ts'])
  })
  it('has a comma in the Vietnamese sales report and a point in the English one', async () => {
    for (const [lang, ours, theirs] of [['vi', ',', '.'], ['en', '.', ',']] as const) {
      const said = shares(await read(lang, 'profit', ['sales']))
      expect(said.some((one) => one.includes(ours)), lang).toBe(true); expect(said.filter((one) => one.includes(theirs)), lang).toEqual([])
    }
  }, 60_000)
  it('is written so where the business is seen from outside, for the eye and for whoever has it read out', async () => {
    const saw = { looked: 1, parts: [{ id: 'web', name: ['Website', 'Trang web'], state: 'open', since: 1, bars: '1'.repeat(90), share: 99.98 }] } as unknown as Saw
    for (const [lang, says] of [['vi', '99,98%'], ['en', '99.98%']] as const) {
      const box = await Box.open(memorySource(), () => shop({ house: { lang } })), el = document.body.appendChild(document.createElement('div')), root = createRoot(el); setLocale(lang)
      await act(async () => { root.render(h(BoxContext, { value: box }, h(Ninety, { saw }))) })
      expect(shares(el.textContent!)).toEqual([says]); expect(shares(el.querySelector('[role=img]')!.getAttribute('aria-label')!)).toEqual([says]); await act(async () => { root.unmount() }); el.remove()
    }
  })
  it('is written so for a partner paid twelve and a half of a hundred', async () => {
    const half = (box: Box) => { for (const one of box.all('buyer')) if (one.partner) box.patch('buyer', one.id, { partner: { ...one.partner, bps: 1250 } }) }
    expect(shares(await read('vi', 'partners', [], half))).toContain('12,5%'); expect(shares(await read('en', 'partners', [], half))).toContain('12.5%')
  }, 60_000)
})
