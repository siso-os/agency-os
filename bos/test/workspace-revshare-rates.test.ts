// Revenue share converts with the day's fetched rate. A rate somebody typed still wins; with no rate for the day there is no invoice, never a guess.
import { expect, it } from 'vitest'
import { memorySource } from '../workspace/src/base/browser.ts'
import { Box } from '../workspace/src/base/box.ts'
import type { Rate } from '../workspace/src/base/model.ts'
import { addRate, addSale, makeInvoice, tried } from '../workspace/src/revshare/acts.ts'
import { billId } from '../workspace/src/revshare/kept.ts'
import { agencyOps } from '../workspace/src/sample/agency-ops.ts'
import { moneysOf } from '../workspace/src/server/rates.ts'
import { judge } from '../workspace/src/server/sight.ts'

const DAY = 86_400_000
const dayOf = (at: number) => new Date(at).toISOString().slice(0, 10)
/** One CHF sale of Kit's nobody has billed, and no CHF rate anywhere. */
const ready = () => {
  const box = new Box(memorySource(), agencyOps({ lang: 'en', currency: 'GBP' }, { examples: true })), now = Date.now()
  expect(addSale(box, { client: 'cl-kit', on: now - 1000, currency: 'CHF', net: 100_000, words: 'A private set', state: 'settled' })).toBeUndefined()
  return { box, said: { id: 'inv-new', client: 'cl-kit', from: now - 2000, until: now, currency: 'GBP', bps: 2000 } }
}
const fetched = (box: Box, id: string, from: string, over: Partial<Rate> = {}) => box.put('rate', { id, currency: 'CHF', rate: '1.25', per: 'ours', from, source: 'open.er-api.com', by: box.me, at: Date.now() - 1000, ...over })

it('bills with the rate fetched for the day and says whose and which day it is', () => {
  const { box, said } = ready()
  fetched(box, 'r-day', dayOf(Date.now()))
  expect(makeInvoice(box, said)).toBeUndefined()
  const one = box.one('shareinvoice', 'inv-new')!
  // 1 GBP = 1.25 CHF, so 1 000.00 CHF is 800.00 GBP and our fifth of it 160.00.
  expect([one.gross, one.share]).toEqual([80_000, 16_000])
  expect(one.rates).toEqual([{ id: 'r-day', from: 'CHF', into: 'GBP', rate: '0.8', asOf: Date.parse(dayOf(Date.now())), source: 'open.er-api.com', auto: true }])
  // The server works the same invoice out for itself and takes it.
  const alone = new Box(memorySource(), agencyOps({ lang: 'en', currency: 'GBP' }, { examples: true }))
  for (const sale of box.all('sharesale').filter((each) => each.client === 'cl-kit')) alone.put('sharesale', sale)
  alone.put('rate', box.one('rate', 'r-day')!)
  alone.put('bill', box.one('bill', billId(one))!)
  expect(judge(alone, alone.me, { of: 'shareinvoice', was: null, now: one })).toBe(true)
})

it('keeps a typed rate over the fetched one', () => {
  const { box, said } = ready()
  fetched(box, 'r-day', dayOf(Date.now()))
  expect(addRate(box, { from: 'CHF', into: 'GBP', rate: '0.9', source: 'Our bank', asOf: Date.now() - 20 * 3_600_000 })).toBeUndefined()
  const would = tried(box, said)
  expect(typeof would === 'object' && [would.gross, would.rates.map((each) => [each.source, each.auto])]).toEqual([90_000, [['Our bank', undefined]]])
})

it('makes no invoice without a rate for that day', () => {
  const { box, said } = ready()
  const none = /^FX_(RATE_MISSING|CURRENCY_MISMATCH)$/
  expect(tried(box, said)).toMatch(none)
  fetched(box, 'r-old', dayOf(Date.now() - DAY))
  // A rate somebody wrote down by hand on the buying page has no source and is not a fetched one.
  fetched(box, 'r-hand', dayOf(Date.now()), { source: undefined })
  expect(tried(box, said)).toMatch(none)
  expect(box.one('shareinvoice', 'inv-new')).toBeUndefined()
})

it('asks the source for the moneys the sales are in', () => {
  const { box } = ready()
  expect(moneysOf(box)).toContain('CHF')
})
