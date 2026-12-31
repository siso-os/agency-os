// @vitest-environment jsdom
// Photos of a place as somebody uses them: an owner turns them on, a colleague looks at what the customer sent, says yes or sends it back, and makes a new link.
import { setLocale } from '@siso-blocks/ui'
import { createElement as h } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import AfterSale from '../workspace/src/after/after.tsx'
import type { SiteCheck } from '../workspace/src/after/kinds.ts'
import { AfterOrder } from '../workspace/src/after/on-order.tsx'
import type { Box } from '../workspace/src/base/box.ts'
import { useOne } from '../workspace/src/base/box.ts'
import type { Held } from '../workspace/src/base/model.ts'
import { fleetShop, type Shop } from './workspace-deliver-fleet-kit.ts'
import { closeAll, screen } from './workspace-screen-kit.ts'

const DAY = 86_400_000
beforeEach(() => { setLocale('en'); window.matchMedia ??= ((query: string) => ({ matches: false, media: query, addEventListener: () => {}, removeEventListener: () => {} })) as never })
afterEach(() => { closeAll(); location.hash = '' })
const order = { id: 'ord', number: 'SO-7', who: 'Ada Moss', place: '4 Mill Lane', lines: [{ id: 'l1', words: 'Oven', count: 1, price: 1200, tax: '0' }], currency: 'GBP', state: 'confirmed', steps: [{ id: 's1', to: 'confirmed', by: 'ann', at: 1 }], by: 'ann', at: 1 }
const check = (part: Partial<SiteCheck> = {}, photos = 2): SiteCheck => ({ id: 'chk', order: 'ord', items: [{ id: 'i1', label: 'Oven', slots: [{ id: 'cut', label: 'Cut-out', ...(photos > 0 ? { photo: 'pic1' } : {}) }, { id: 'power', label: 'Power', ...(photos > 1 ? { photo: 'pic2' } : {}) }] }], gen: 1, linkUntil: Date.now() + DAY, by: 'ann', at: 1, ...part })
const house = (siteCheck: object) => [{ siteCheck }]
const shopWith = (one: SiteCheck | undefined, on = true): Shop => fleetShop({ order: [order], siteCheck: one ? [one] : [], house: house({ on }) } as unknown as Held)
function Page() { const one = useOne('order', 'ord'); return one ? h(AfterOrder, { order: one }) : null }
const linked = (box: Box, link: (id: string, fresh?: boolean) => Promise<{ url: string }>) => { (box.source as { after?: object }).after = { siteCheckLink: link }; return box }
const kept = (shop: Shop) => shop.kept.siteCheck![0] as unknown as SiteCheck

describe('on the order', () => {
  it('shows what the customer sent, each picture under its name', async () => {
    const shop = shopWith(check({}, 1)), page = await screen(shop.as('bob'), Page, 'orders', 'ord'), pictures = [...page.host.querySelectorAll('img')]
    expect(pictures.map((one) => [one.getAttribute('src'), one.alt])).toEqual([['/api/after/site-check-photo?id=chk&file=pic1', 'Cut-out']])
    expect(page.text()).toContain('Waits for photos: 1 still missing'); expect(page.text()).toContain('Not here yet'); expect(page.has('The place is ready')).toBe(false); expect(page.has('Send back')).toBe(false)
  })
  it('is sent back with a reason, never without one', async () => {
    const shop = shopWith(check()), page = await screen(shop.as('bob'), Page, 'orders', 'ord')
    await page.press('Send back'); await page.press('Send back'); expect(page.text()).toContain('Say what has to be photographed again.'); expect(shop.sent).toHaveLength(0)
    await page.type('What has to be photographed again?', 'The socket is not in the picture'); await page.press('Send back')
    expect(kept(shop).rejected).toMatchObject({ by: 'bob', why: 'The socket is not in the picture' }); expect(page.text()).toContain('Sent back: The socket is not in the picture'); expect(page.text()).toContain('The order cannot go out yet.')
  })
  it('is approved, and says so only when the server has it', async () => {
    const shop = shopWith(check()), page = await screen(shop.as('bob'), Page, 'orders', 'ord')
    shop.away = new Error('Not all the photos are in yet.'); await page.press('The place is ready'); expect(page.alerts().join(' ')).toContain('Not all the photos are in yet.'); expect(document.body.textContent).not.toContain('Approved. The order can go out.')
    await page.press('The place is ready'); expect(kept(shop).approved).toMatchObject({ by: 'bob' }); await page.told('Approved. The order can go out.'); expect(page.text()).not.toContain('The order cannot go out yet.')
  })
  it('makes a new link when the old one ran out, and shows it to be copied', async () => {
    const shop = shopWith(check({ linkUntil: Date.now() - DAY }, 0)), link = vi.fn(async (_id: string, fresh?: boolean) => { if (!fresh) throw new Error('The upload link expired.'); return { url: 'https://shop.test/s/new' } }), page = await screen(linked(shop.as('bob'), link), Page, 'orders', 'ord')
    expect(page.text()).toContain('The link ran out on'); expect(page.has('Copy the link')).toBe(false); await page.press('Make a new link')
    expect(link).toHaveBeenCalledWith('chk', true); expect(page.field('Copy this link and send it to the customer').value).toBe('https://shop.test/s/new')
  })
  it('says "copied" only when the link was copied', async () => {
    const page = await screen(linked(shopWith(check({}, 0)).as('bob'), async () => ({ url: 'https://shop.test/s/one' })), Page, 'orders', 'ord'), copy = vi.fn(async () => { throw new Error('not allowed') }); vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText: copy } })
    await page.press('Copy the link'); await page.told('The link is below.'); expect(document.body.textContent).not.toContain('Link copied'); expect(page.field('Copy this link and send it to the customer').value).toBe('https://shop.test/s/one')
    copy.mockImplementation(async () => undefined as never); await page.press('Copy the link'); await page.told('Link copied'); vi.unstubAllGlobals()
  })
  it('says the words of the server when there is no link to be had', async () => {
    const shop = shopWith(check({}, 0)), page = await screen(linked(shop.as('bob'), async () => { throw new Error('This order is cancelled.') }), Page, 'orders', 'ord')
    await page.press('Copy the link'); expect(page.alerts().join(' ')).toContain('This order is cancelled.')
  })
  it('asks for nothing where the house does not', async () => { const page = await screen(shopWith(undefined, false).as('bob'), Page, 'orders', 'ord'); expect(page.text()).not.toContain('Check on site') })
})

describe('where an owner turns it on', () => {
  const site = (shop: Shop, me: string) => screen(shop.as(me), AfterSale, 'after', 'site'), said = (shop: Shop) => (shop.kept.house![0] as unknown as { siteCheck?: object }).siteCheck
  it('is turned on with its numbers, and a number that makes no sense is told', async () => {
    const shop = fleetShop({} as Held), page = await site(shop, 'ann')
    await page.press('Ask for photos of the place'); await page.type('The link works for so many days', '0'); await page.press('Save'); expect(page.text()).toContain('Write 1 to 90.'); expect(shop.sent).toHaveLength(0)
    await page.type('The link works for so many days', '5'); await page.press('Save'); expect(said(shop)).toEqual({ on: true, approvalDays: 14, linkDays: 5, limitPerHour: 60 }); await page.told('Saved')
  })
  it('says which orders go free before it is turned off', async () => {
    const shop = shopWith(check()), page = await site(shop, 'ann')
    expect(page.text()).toContain('Ada Moss'); await page.press('Ask for photos of the place'); expect(page.text()).toContain('Orders waiting for photos or a yes: 1.'); expect(said(shop)).toEqual({ on: true })
    await page.press('Save'); expect(said(shop)).toMatchObject({ on: false })
  })
  it('is read, and not changed, by everybody else', async () => { const page = await site(shopWith(check()), 'bob'); expect(page.has('Save')).toBe(false); expect(page.text()).toContain('Only an owner changes these.'); expect(page.text()).toContain('Look at the photos') })
})
