// origin: siso build. Every section, in every look, light and dark, in both languages, drawn the way a server draws it: whole without a script, and with no way round the server.
import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { BrandShop } from '../workspace/src/shop-brand/brand.tsx'
import { KINDS, SHAPES, type Front, type Section } from '../workspace/src/shop-brand/front.ts'
import { LOOK_IDS } from '../workspace/src/shop-brand/looks.ts'
import { MONEY, sampleShop } from '../workspace/src/shop-brand/sample/shops.ts'
import type { Shop } from '../workspace/src/shop-brand/shop.ts'

const page = (front: Front, goods: Shop['goods'], lang: 'en' | 'vi', item?: string, more: Partial<Shop> = {}) => renderToString(createElement(BrandShop, { ...(item ? { item } : {}), shop: { front, goods, lang, currency: MONEY[lang], inside: 0, to: { home: '/', good: (one) => `/thing/${one.id}`, basket: '/basket', all: '/all' }, post: { basket: '/basket', letter: '/letter' }, ...more } }))
const clean = (html: string) => { expect(html).not.toMatch(/undefined|NaN|\[object|\{\w+\}/); expect(html).not.toMatch(/\*[^*<>"]{1,40}\*/) }

describe('a brand\'s shop on a server', () => {
  for (const look of LOOK_IDS) for (const lang of ['en', 'vi'] as const) it(`${look} in ${lang}: the front and every thing`, () => {
    const { front, goods } = sampleShop(look, lang)
    for (const mode of ['light', 'dark'] as const) { const html = page({ ...front, mode, gate: { age: 18 } }, goods, lang); clean(html); expect(html).toContain('<h1'); expect(html.match(/<h1/g)).toHaveLength(1); expect(html).toContain('<dialog') }
    for (const one of goods) { const html = page(front, goods, lang, one.id); clean(html); expect(html.match(/<h1/g)).toHaveLength(1); expect(html).toContain('action="/basket"') }
  })
  for (const look of LOOK_IDS) it(`${look}: every kind in every shape`, () => {
    const all = LOOK_IDS.map((id) => sampleShop(id, 'en')), { front, goods } = sampleShop(look, 'en'), whole = Object.assign({}, ...all.map((one) => one.front), front) as Front
    for (const kind of KINDS) { const like = all.flatMap((one) => one.front.home).find((one) => one.kind === kind) ?? { id: 'x', kind, on: true, title: 'Title', say: 'Say', shot: { src: '/a.webp' }, items: [{ title: 'A', say: 'B' }] } as Section
      for (const way of SHAPES[kind] ?? [undefined]) { const { goods: _, ...rest } = like, html = page({ ...whole, deal: all[1]!.front.deal!, home: [{ ...rest, id: 'one', on: true, ...(way ? { way } : {}) }] }, goods, 'en', undefined, { play: async () => undefined, post: { basket: '/basket', letter: '/letter', play: '/play' } }); clean(html); expect([kind, way, html.includes('id="one"')]).toEqual([kind, way, true]) } }
  })
  it('shows no game when nobody draws, and no box for a letter that goes nowhere', () => { const { front, goods } = sampleShop('neon', 'en'), html = page(front, goods, 'en'); expect(html).not.toContain('br-ticket'); const bare = renderToString(createElement(BrandShop, { shop: { front: { ...front, home: [{ id: 'l', kind: 'letter', on: true, title: 'x' }] }, goods, lang: 'en', currency: 'USD', inside: 0, to: { home: '/', good: () => '/', basket: '/', all: '/' }, post: { basket: '/' } } })); expect(bare).not.toContain('type="email"') })
  it('never sends a price', () => { for (const look of LOOK_IDS) { const { front, goods } = sampleShop(look, 'en'); for (const [name] of page(front, goods, 'en').matchAll(/(?<=<input[^>]* name=")[^"]+/g)) expect(name).toMatch(/^(add|qty|weeks|.+-weeks|of|mail|old|choice:.+|again)$|^:|^_/) } })
  it('holds up with nothing in it', () => { const empty: Front = { look: 'loud', name: 'New', menu: [], home: [], item: [], foot: { columns: [] } }; clean(page(empty, [], 'en')); clean(page({ ...empty, home: KINDS.map((kind) => ({ id: kind, kind, on: true })) }, [], 'vi')); clean(page(empty, [], 'en', 'gone-long-ago')) })
  it('writes what somebody typed as words, never as code', () => { const { front, goods } = sampleShop('loud', 'en'), html = page({ ...front, name: '<img src=x onerror=alert(1)>', home: [{ id: 'b', kind: 'banner', on: true, title: '<script>x</script>', links: [{ say: 'go', to: 'javascript:alert(1)' }] }] }, goods, 'en'); expect(html).not.toContain('<script>x'); expect(html).not.toContain('<img src=x'); expect(html).not.toContain('javascript:') })
})
