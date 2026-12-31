// What Home says of an order that waits: what comes of it when nobody does it, counted from the shelf, and nothing where the shelf cannot tell.
import { describe, expect, it } from 'vitest'
import { runsOutSays } from '../workspace/src/asks-unless.ts'
import { bare } from '../workspace/src/bare.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { Box } from '../workspace/src/base/box.ts'
import { whyFirst } from '../workspace/src/home/sentence.ts'
import type { Need } from '../workspace/src/needs.ts'

/** A Wednesday. */
const TODAY = '2026-12-30'
const gone = { stand: 'none' as const }, low = (out?: string) => ({ stand: 'low' as const, ...(out ? { out } : {}) })
const both = (short: Parameters<typeof runsOutSays>[0]) => [runsOutSays(short, 'en', TODAY), runsOutSays(short, 'vi', TODAY)?.toLowerCase()]

describe('what happens when nobody orders', () => {
  it('counts what is out and what goes within the week, by the last day of it', () => {
    expect(both([gone, gone, gone, low('2026-12-31'), low('2027-01-01'), low('2027-02-01'), low()])).toEqual(['3 have run out, and 2 more will by Friday.', '3 món đã hết, thêm 2 món sẽ hết muộn nhất là thứ sáu.'])
    expect(both([gone, low(TODAY), low()])).toEqual(['1 has run out, and 1 more will today.', '1 món đã hết, thêm 1 món sẽ hết trong hôm nay.'])
    expect(both([gone, gone, low()])).toEqual(['2 of them have run out.', '2 món trong số đó đã hết.']); expect(both([gone, gone])).toEqual(['All of them have run out.', 'tất cả đã hết hàng.'])
    expect(both([low('2026-12-31'), low('2027-01-03'), low()])).toEqual(['2 of them run out by Sunday.', '2 món sẽ hết muộn nhất là chủ nhật.'])
  })
  it('names the day of a single thing', () => {
    expect([both([gone]), both([low(TODAY)]), both([low('2026-12-31')]), both([low('2027-01-02')])]).toEqual([['It has run out.', 'đã hết hàng.'], ['It runs out today.', 'sẽ hết hôm nay.'], ['It runs out tomorrow.', 'sẽ hết ngày mai.'], ['It runs out on Saturday.', 'sẽ hết thứ bảy.']])
  })
  it('says nothing where nobody can know, or where it is not this week', () => { expect([both([low()]), both([low(), low('2027-01-06')]), both([])]).toEqual([[undefined, undefined], [undefined, undefined], [undefined, undefined]]) })
})

it('stands on Home as the reason, and a reason that is not known is left out', () => {
  const box = new Box(memorySource(), bare({ name: 'Test' }, { id: 'ann', name: 'Ann' })), order = (part: Partial<Need> = {}): Need => ({ id: 'order things', icon: null, of: 'tables', rank: 'money', title: 'Order 24 things', at: 1, href: '#/tables/things/order', ...part }), why = (one: Need) => whyFirst(box, one, undefined, 'en')
  expect(why(order({ unless: '3 have run out, and 2 more will by Friday.' }))).toBe('3 have run out, and 2 more will by Friday.'); expect(why(order({ unless: '' }))).toBe('')
  expect(why(order({ rank: 'rest', unless: '2 of them run out by Sunday.' }))).toBe('2 of them run out by Sunday.'); expect(why(order())).toMatch(/costs money/)
})
