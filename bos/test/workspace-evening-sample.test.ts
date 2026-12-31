// The evening of the made-up shop, and the page behind the link a buyer gets: open while it waits, thankful once it is paid, and asking for nothing once it is off.
import { beforeAll, describe, expect, it } from 'vitest'
import type { Held } from '../workspace/src/base/model.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { messageFor } from '../workspace/src/evening/message.ts'
import { claimPage, isClaim } from '../workspace/src/evening/pay-page.ts'
import { buyersOf, lapse } from '../workspace/src/evening/take.ts'
import { tillOf } from '../workspace/src/order-rules/pay.ts'
import { shop } from '../workspace/src/sample/shop/open.ts'

// The last is a day on which the made-up year has nearly sold out of a thing the evening wants to show.
describe.each([['en', Date.now()], ['vi', Date.now()], ['en', Date.UTC(2026, 11, 25, 10, 38)]] as const)('the evening in %s at %s', (lang, now) => {
  let held: Held, box: Box
  beforeAll(async () => { held = (await shop({ now, house: { lang, currency: lang === 'vi' ? 'VND' : 'USD' } })) as Held; box = new Box(memorySource(), held) }, 60_000)
  it('has somebody in each state, and comments of each kind', () => {
    const one = box.one('evening', 'live')!; expect(one.shows.length).toBe(6); expect(new Set(one.said.map((each) => each.is))).toEqual(new Set(['claim', 'other', 'asks', 'cancel', 'much']))
    expect(new Set(buyersOf(box.all('order'), tillOf(box), 'live', now).map((each) => each.is))).toEqual(new Set(['paid', 'waits', 'late', 'back'])); expect(one.said.some((each) => each.got?.some((got) => got.no === 'most'))).toBe(true)
  })
  it('says to each buyer what is theirs, and the page behind it the same', () => {
    const rows = buyersOf(box.all('order'), tillOf(box), 'live', now), house = box.one('house', 'house')!, of = (is: string) => rows.find((each) => each.is === is)!, page = (is: string, at = now) => claimPage(house, of(is).order, tillOf(box).order(of(is).order), { bank: 'Bank 12 <b>' }, at)
    expect(messageFor(house, of('waits').order, 'LINK', box.one('evening', 'live'))).toMatch(/A1 .+ × 2 = .+LINK$/s); expect(rows.every((each) => isClaim(each.order))).toBe(true)
    expect(page('waits').more).toContain('Bank 12 &lt;b&gt;'); expect(page('paid').more).not.toContain('Bank 12'); expect(page('back').more).not.toContain('Bank 12'); expect(page('back').slip.rows).toEqual([]); expect(page('late').more).not.toContain('Bank 12'); expect(page('waits').more).not.toContain('<svg')
    const vnd = claimPage({ ...house }, { ...of('waits').order, currency: 'VND' }, { entries: [], owes: 125_000 }, { scan: { bin: '970436', account: '0011000' } }, now).more; expect(vnd).toContain('<svg'); expect(vnd).toContain('0011000')
  })
  it('puts back only what was late', () => { const was = buyersOf(box.all('order'), tillOf(box), 'live', now).filter((each) => each.is === 'late').length; expect(was).toBeGreaterThan(0); expect(lapse(box, now)).toBe(was) })
})
