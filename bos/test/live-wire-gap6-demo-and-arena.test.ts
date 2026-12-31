// @vitest-environment node
// The try-it page as plain files says what the server says, holds nothing a browser lacks, and reaches for nobody unasked. The contests that run the kit's own
// code against simple ways of doing the same hold at their small size, and a planted fault is seen.
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { buildStatic, sandboxFor } from '../bin/try-sandbox.mjs'
import { ensureWcagAaContrast } from '../workspace/src/demo-sandbox/index.ts'
import { BadInput, PRESETS, offerFor, toJson } from '../workspace/src/demo-sandbox/offer.ts'
import { card, h, shell, shown } from '../workspace/src/demo-sandbox/page.ts'
import { readPage } from '../workspace/src/demo-sandbox/browser.ts'

const WORKSPACE = 'https://demo.example/workspace', AT = 1_767_000_000_000, asked = (said: Record<string, string>) => new URLSearchParams(said)
const made = (url: string, said: Record<string, string> = {}, more = {}) => { const one = offerFor(url, asked(said), { workspace: WORKSPACE, nowMs: AT, ...more }); if (!one.ok) throw new Error(one.url.reason); return one }

describe('the page as plain files', () => {
  let dir: string
  beforeAll(() => { dir = mkdtempSync(join(tmpdir(), 'try-static-')); buildStatic(join(dir, 'site')) })
  afterAll(() => rmSync(dir, { recursive: true, force: true }))
  const file = (name: string) => readFileSync(join(dir, 'site', name), 'utf8')

  it('needs nothing but itself: every module is there, and none asks for Node', () => {
    const modules = readdirSync(join(dir, 'site/kit'))
    for (const one of modules) {
      const text = file(`kit/${one}`)
      for (const [, from] of text.matchAll(/from\s+'([^']+)'/g)) expect(modules, `${one} asks for ${from}`).toContain(from!.replace('./', ''))
      expect(text, one).not.toMatch(/\bnode:|\bprocess\.|\bBuffer\b/i)
    }
    const html = file('index.html')
    expect(html).not.toMatch(/https?:\/\/|\bstyle=|<script(?![^>]*src=)|\son[a-z]+=/i)
    expect(file('_headers')).toMatch(/default-src 'none'; script-src 'self'; style-src 'self'/)
    for (const [, name] of html.matchAll(/(?:href|src)="\.\/([^"]+)"/g)) expect(file(name!).length, name).toBeGreaterThan(0)
  })

  it('says the same as the server, from the files it is made of', () => {
    const say = `import { offerFor, toJson } from ${JSON.stringify(pathToFileURL(join(dir, 'site/kit/offer.js')).href)}; process.stdout.write(toJson(offerFor('https://ca-phe-sen.vn', new URLSearchParams(), { nowMs: ${AT} })))`
    writeFileSync(join(dir, 'site/kit/package.json'), '{"type":"module"}')
    const got = spawnSync(process.execPath, ['--input-type=module', '-e', say], { encoding: 'utf8' })
    rmSync(join(dir, 'site/kit/package.json'))
    expect(got.stderr).toBe('')
    expect(got.stdout).toBe(toJson({ ...sandboxFor('https://ca-phe-sen.vn', undefined, AT), open: null }))
  })

  it('writes over itself, and never into a folder that holds something else', () => {
    expect(() => buildStatic(join(dir, 'site'))).not.toThrow()
    writeFileSync(join(dir, 'letter.txt'), 'keep me')
    expect(() => buildStatic(dir)).toThrow(/holds something else/)
    expect(readFileSync(join(dir, 'letter.txt'), 'utf8')).toBe('keep me')
  })
})

describe('what somebody picks goes before what is guessed', () => {
  it('every made-up business has its trade, its money and a colour that can be read by day', () => {
    expect(PRESETS.map((one) => made(one.url, { currency: one.currency, lang: one.lang, look: one.look }).brand.industry)).toEqual(['retail_shop', 'hospitality', 'clinic', 'agency', 'services'])
    for (const one of PRESETS) {
      const { brand, roi, open } = made(one.url, { currency: one.currency, lang: one.lang, look: one.look })
      expect(one.url).toMatch(/\.example$/)
      expect([brand.currency, brand.locale, brand.industryConfidence]).toEqual([one.currency, one.lang, 'matched'])
      expect(brand.contrast.meetsWcagAa && brand.contrast.onPrimaryContrastRatio >= 4.5, one.id).toBe(true)
      expect(Object.values(roi!.conservationCheck).every(Boolean)).toBe(true)
      expect(Object.fromEntries(new URL(open!).searchParams)).toMatchObject({ name: brand.brandName, look: brand.contrast.adjustedHex, currency: one.currency, lang: one.lang })
      const night = ensureWcagAaContrast(brand.contrast.originalHex, '#171717', 5)
      expect(night.adjustedRatio >= 4.5 && night.onPrimaryContrastRatio >= 4.5, `${one.id} at night`).toBe(true)
    }
  })

  it('all four currencies add up, and nonsense is refused by name', () => {
    for (const currency of ['VND', 'USD', 'GBP', 'EUR']) { const { roi } = made('lotus-coffee.example', { currency }); expect(roi!.currency).toBe(currency); expect(roi!.horizonDeltaMinor).toBe(roi!.saasHorizonTotalMinor - roi!.ownedHorizonTotalMinor) }
    for (const said of [{ currency: 'XYZ' }, { look: 'red' }, { look: 'url(//x)' }, { lang: 'fr' }, { seats: '0' }] as Record<string, string>[]) expect(() => made('lotus-coffee.example', said), JSON.stringify(said)).toThrow(BadInput)
  })

  it('their own page is read when there is one, and what stands in it stays text', () => {
    const html = '<html lang="en"><head><title>Lotus &amp; Co | Coffee</title><meta name="theme-color" content="#0a7d8c"><meta property="og:site_name" content="<img src=x onerror=alert(1)>Lotus"></head><body>£4.00 coffee menu</body></html>'
    const one = made('https://lotus.example', {}, { html }), page = `${shown(one)}${card(one)}`
    expect([one.brand.extractionSource, one.brand.currency, one.brand.contrast.originalHex.toLowerCase()]).toEqual(['html_metadata', 'GBP', '#0a7d8c'])
    expect(page).not.toMatch(/<img/i)
    expect(h(`<a b="c" d='e'>&`)).toBe('&lt;a b=&quot;c&quot; d=&#39;e&#39;&gt;&amp;')
    expect(shell({ name: '<b>', home: null, modules: [] })).not.toContain('<b>')
  })

  it('a site that refuses, answers slowly, sends something else or leads inside a network leaves the address to do it', async () => {
    const page = (text: string, type = 'text/html', url = '') => (async () => Object.defineProperty(new Response(text, { headers: { 'content-type': type } }), 'url', { value: url })) as unknown as typeof fetch
    expect(await readPage('https://lotus.example', page('<title>Lotus</title>'))).toBe('<title>Lotus</title>')
    expect(await readPage('https://lotus.example', (async () => { throw new TypeError('Failed to fetch') }) as typeof fetch)).toBeNull()
    expect(await readPage('https://lotus.example', page('{}', 'application/json'))).toBeNull()
    expect(await readPage('https://lotus.example', page('<title>x</title>', 'text/html', 'http://192.168.0.1/'))).toBeNull()
    let calls = 0
    for (const inside of ['http://127.0.0.1', 'https://10.0.0.8', 'https://localhost', 'file:///etc/passwd']) expect(await readPage(inside, (async () => { calls += 1; return new Response('') }) as typeof fetch)).toBeNull()
    expect(calls).toBe(0)
  })
})
