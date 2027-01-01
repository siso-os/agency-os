// origin: siso build. The shop inside its owner's page answers its own script: baskets, the checkout and questions, from what stands in the workspace.
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Held, Lang } from '../workspace/src/base/model.ts'
import { shop as sample } from '../workspace/src/sample/shop/open.ts'
import { goodsIn } from '../workspace/src/shop/goods.ts'
import { insideOf, nothingYet, pageOf, partsOf, sent, type Kept, type Look } from '../workspace/src/shop/desk-door.ts'
import { readShop } from '../workspace/src/shop/settings.ts'

let held: Held, box: Box, kept: Kept
beforeAll(async () => { held = await sample({ now: Date.now(), pictures: 'https://pictures.example/shop', house: { lang: 'en' } }) as Held }, 60_000)
beforeEach(() => { box = new Box(memorySource(), structuredClone(held)); kept = nothingYet() })
const look = (lang: Lang = 'en'): Look => { const site = box.one('site', 'shop')!, house = box.one('house', 'house')!, set = readShop(site.shop); return { box, house, site, set, goods: goodsIn(box, set), lang, langs: set.langs?.length ? set.langs : [house.lang], pic: (ref) => ref, kept, area: 0, from: 'https://shop.example' } }
const thing = () => look().goods.products.find((one) => one.state === 'in' && one.variants[0]!.price! > 2000)!, form = (said: Record<string, string>) => new URLSearchParams(said)
const WHO = { name: 'Ava Stone', phone: '020 7946 0188', street: '12 Mill Lane', city: 'Westover', pay: 'delivery' }
/** What a form on a page would send along. */
const hidden = (page: string) => { const at = page.split('<form').find((one) => /value="place"/.test(one))!; return new URLSearchParams([...at.matchAll(/<input type="hidden" name="([^"]+)" value="([^"]*)"/g)].map((one) => [one[1]!, one[2]!.replaceAll('&amp;', '&').replaceAll('&quot;', '"')])) }

describe('the shop in the owner’s page', () => {
  it('takes things into a basket, changes it, and shows the basket with something in it before that', () => {
    expect(pageOf(look(), 'cart').text).toContain('value="more"'); expect(kept.cart).toBeUndefined()
    const one = thing().variants[0]!.id, got = sent(look(), 'cart', form({ add: one, qty: '1' })); expect('page' in got && got.page).toContain('data-went'); expect(kept.cart).toEqual([{ id: one, qty: 1 }])
    expect(sent(look(), 'cart', form({ do: 'more', id: one }))).toHaveProperty('page'); expect(kept.cart).toEqual([{ id: one, qty: 2 }])
    sent(look(), 'cart', form({ do: 'later', id: one })); expect(kept).toMatchObject({ cart: [], later: [{ id: one, qty: 2 }] })
    sent(look(), 'cart', form({ do: 'back', id: one })); expect(kept).toMatchObject({ cart: [{ id: one, qty: 2 }], later: [] })
    sent(look(), 'cart', form({ do: 'drop', id: one })); expect(kept.cart).toEqual([])
    expect(sent(look(), 'cart', form({ add: one, go: 'checkout' }))).toEqual({ to: '/s/checkout' })
  })
  it('takes an order where the workspace is an example: it stands in Orders, and the basket is empty', () => {
    const one = thing().variants[0]!.id, was = box.all('order').length; sent(look(), 'cart', form({ add: one }))
    const wrong = sent(look(), 'checkout', form({ do: 'review', name: 'Ava Stone' })); expect('page' in wrong && wrong.page).toContain('aria-invalid')
    const review = sent(look(), 'checkout', form({ do: 'review', ...WHO })); if (!('page' in review)) throw new Error('no page'); const all = hidden(review.page); all.set('do', 'place')
    const bad = new URLSearchParams(all); bad.set('seen', '1'); expect(sent(look(), 'checkout', bad)).toHaveProperty('page'); expect(box.all('order').length).toBe(was)
    let came = ''; const placed = sent(look(), 'checkout', all, (is) => { came = is.order ?? '' }); expect('to' in placed && placed.to).toMatch(/^\/s\/orders\/[\w-]{16,}#new$/)
    expect(box.all('order').length).toBe(was + 1); expect(box.one('order', came)?.who).toBe('Ava Stone'); expect(kept.cart).toEqual([])
    expect(pageOf(look(), insideOf((placed as { to: string }).to.split('#')[0]!, ['en'])!.to).text).toContain(box.one('order', came)!.number)
  })
  it('takes no order where the workspace has a server: only the open shop does', () => {
    const one = thing().variants[0]!.id; box.source.rules = {} as never; const was = box.all('order').length; sent(look(), 'cart', form({ add: one }))
    const review = sent(look(), 'checkout', form({ do: 'review', ...WHO })); if (!('page' in review)) throw new Error('no page'); const all = hidden(review.page); all.set('do', 'place')
    expect(sent(look(), 'checkout', all)).toEqual({ open: true }); expect(sent(look(), 'ask', form({ q: 'Is it heavy?', reach: 'ava@post.example' }))).toEqual({ open: true }); expect(box.all('order').length).toBe(was)
  })
  it('answers the counter in place, and brings a question for a person into the inbox', () => {
    expect(partsOf(look(), 'ask?q=how+much+is+delivery')).toContain('data-counter-body')
    const was = box.all('turn').length; let thread = ''; const got = sent(look(), 'ask', form({ q: 'Is the sofa heavy?', name: 'Ava Stone', reach: 'ava@post.example' }), (is) => { thread = is.thread ?? '' })
    expect('page' in got && got.page).toContain('data-counter-body'); expect(box.all('turn').length).toBe(was + 1); expect(box.one('thread', thread)?.who.name).toBe('Ava Stone')
    sent(look(), 'ask', form({ q: 'Is the sofa heavy?', reach: 'nobody' })); expect(box.all('turn').length).toBe(was + 1)
  })
  it('remembers what they looked at, finds while they type, and keeps the language of the page', () => {
    const one = thing(); pageOf(look(), `products/${one.slug}/${encodeURIComponent(one.id)}`); expect(kept.seen).toEqual([one.id])
    expect(partsOf(look(), 'search?soon=1&q=sofa')).toContain('data-hit'); expect(pageOf(look('vi'), 'cart').text).toContain('lang="vi"'); expect(insideOf('/s/vi/cart', ['en', 'vi'])).toEqual({ lang: 'vi', to: 'cart' }); expect(insideOf('/elsewhere', ['en'])).toBeNull()
  })
})
