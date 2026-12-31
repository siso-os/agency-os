// What a purchase really cost to get here: each extra cost shared out its own way, to the last cent, one of them paid in another money at the rate of its day.
// Rates are written once a day and never changed, and nothing is fetched until an owner turns it on.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { BuyLine, BuyTop, Held, House, Person, Rate, Row, Table } from '../workspace/src/base/model.ts'
import { putRight, receive, writeBuy, wrongIn } from '../workspace/src/buying/acts.ts'
import { typedCents } from '../workspace/src/base/money-say.ts'
import { costs, share, sharesOf, sumOf, unshared } from '../workspace/src/buying/sums.ts'
import { readTops, soundTops, topsOf, typedRate, withKg, writtenTops, type Around, type TypedTop } from '../workspace/src/buying/tops.ts'
import { abroad, atHome, freshOn, rateOn, ratesOf } from '../workspace/src/pay/abroad.ts'
import { decimalRate, FX_STALE_MS, inRateBand, moneysOf, oldestRateAge, openRates, rateAge, readSaid, SOURCE } from '../workspace/src/server/rates.ts'
import { shop } from '../workspace/src/sample/shop/open.ts'
import { mayWrite } from '../workspace/src/server/sight.ts'
import { lotsOf } from '../workspace/src/stock/stock.ts'

const NOW = Date.parse('2027-03-03T10:00:00Z')
beforeEach(() => { setLocale('en'); vi.useFakeTimers({ now: NOW }) })
const line = (id: string, count: number, price: number, more: Partial<BuyLine> = {}): BuyLine => ({ id, stock: id, words: id, count, price, ...more })
const top = (id: string, cents: number, by: BuyTop['by'], more: Partial<BuyTop> = {}): BuyTop => ({ id, words: id, cents, by, ...more })
const rate = (currency: string, from: string, said: string, more: Partial<Rate> = {}): Rate => ({ id: `${currency}${from}${said}`, currency, rate: said, per: 'ours', from, by: 'me', at: 1, ...more })
const centsIn = (box: Box) => ['pan', 'pot'].flatMap((id) => lotsOf(box, box.one('table', 't')!, box.one('row', id)!)!.lots.filter((one) => one.left).map((one) => one.cents))
const all = (parts: number[]) => parts.reduce((n, one) => n + one, 0)
const table: Table = { id: 't', name: 'Things', one: 'Thing', icon: 'Table2', order: 1, by: 'me', at: 1, views: [], sell: { price: 'price' }, stock: { field: 'n', cost: 'cost', moves: [] }, fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'price', name: 'Price', type: 'money' }, { id: 'n', name: 'Here', type: 'number' }, { id: 'cost', name: 'Cost', type: 'money' }] } as Table
const row = (id: string): Row => ({ id, table: 't', order: 1, values: { name: id, price: 20, n: 0 }, by: 'me', at: 1, made: 1 })
function open(house: Partial<House> = {}, part: Partial<Held> = {}) {
  const held = bare({}), box = new Box(memorySource(), { ...held, house: [{ ...held.house![0]!, currency: 'EUR', ...house }], table: [table], row: [row('pan'), row('pot')], ...part }); return box
}

describe('a cost shared out', () => {
  it('comes back to the last cent, whichever way it is shared', () => {
    expect(share(100, [1, 1, 1])).toEqual([34, 33, 33]); expect(share(1, [1, 1, 5])).toEqual([0, 0, 1]); expect(share(0, [0, 0])).toEqual([0, 0]); expect(share(-100, [1, 2])).toEqual([-33, -67])
    for (let n = 1; n < 200; n++) { const parts = share(n * 7919, [n, 1.335, n * 0.07, 12])!; expect(all(parts)).toBe(n * 7919) }
  })
  it('is refused where there is nothing to go by, never put on evenly', () => { expect(share(100, [0, 0])).toBeUndefined(); expect(share(100, [])).toBeUndefined(); expect(share(100, [1, Number.NaN])).toBeUndefined(); expect(share(100, [2, -1])).toBeUndefined() })
  it('goes by value, by pieces and by weight, each by itself', () => {
    const buy = { lines: [line('pan', 10, 1000, { kg: 2 }), line('pot', 30, 1000, { kg: 0.5 })], extra: 1000 + 401 + 700, tops: [top('duty', 1000, 'value'), top('boxes', 401, 'count'), top('freight', 700, 'weight')] }, shares = sharesOf(buy)!
    expect(shares.tops.map((one) => one.parts)).toEqual([[250, 750], [100, 301], [400, 300]]); expect(shares.rest).toEqual([0, 0])
    expect(costs(buy)).toEqual([1075, 1045]); expect(sumOf(buy).all).toBe(40_000 + 2101)
  })
  it('leaves what came off the whole where it was, shared by what the goods are worth', () => {
    const buy = { lines: [line('pan', 1, 3000), line('pot', 1, 1000)], off: 400, extra: 200, tops: [top('van', 200, 'count')] }
    expect(sharesOf(buy)).toEqual({ tops: [{ top: buy.tops[0], parts: [100, 100] }], rest: [-300, -100] }); expect(costs(buy)).toEqual([2800, 1000])
  })
})

describe('by weight', () => {
  const lines = [line('pan', 2, 1000, { kg: 3 }), line('pot', 1, 1000)], tops = [top('freight', 500, 'weight')]
  it('asks for a weight that is not there, and says of what', () => { expect(unshared({ lines, tops })?.line?.id).toBe('pot'); expect(wrongIn({ lines, tops })).toMatchObject({ why: 'weight', line: { id: 'pot' } }); expect(costs({ lines, tops, extra: 500 })).toEqual([undefined, undefined]) })
  it('refuses a cost when nothing weighs anything', () => expect(wrongIn({ lines: lines.map((one) => ({ ...one, kg: 0 })), tops })).toEqual({ why: 'spread' }))
  it('keeps the goods out of stock until it is known', () => {
    const box = open(), { id } = writeBuy(box, { who: 'Mill', day: '2027-03-03', lines, extra: 500, tops }); expect(receive(box, id)).toMatchObject({ why: 'weight' }); expect(box.one('buy', id)!.state).toBe('draft'); expect(box.all('batch')).toEqual([])
    box.patch('buy', id, { lines: [lines[0]!, { ...lines[1]!, kg: 4 }] }); expect(receive(box, id)).toBeUndefined(); expect(centsIn(box)).toEqual([1150, 1200])
  })
  it('takes what the product says, or what was typed, and drops it again when no cost asks', () => {
    expect(withKg([lines[1]!], tops, () => 7)[0]!.kg).toBe(7); expect(withKg([lines[0]!], undefined, () => 7)[0]).not.toHaveProperty('kg')
  })
})

describe('in another money', () => {
  const rates = [rate('USD', '2027-02-20', '1.25'), rate('USD', '2027-03-01', '1.20'), rate('USD', '2027-03-01', '1.10', { at: 2 }), rate('VND', '2027-03-01', '27000')]
  const around = (day: string): Around => ({ home: 'EUR', day, rates, lang: 'en', cents: typedCents }), typed = (more: Partial<TypedTop> = {}): TypedTop => ({ id: 'f', words: 'Freight', amount: '110', by: 'count', money: 'USD', ...more })
  it('is counted at the rate of its day, and of two on one day the last one written', () => {
    expect(readTops([typed()], around('2027-03-02')).tops[0]).toEqual({ id: 'f', words: 'Freight', by: 'count', cents: 10_000, of: { currency: 'USD', rate: '1.10', per: 'ours', on: '2027-03-01', cents: 11_000 } })
    expect(readTops([typed({ amount: '125' })], around('2027-02-25')).tops[0]!.cents).toBe(10_000)
  })
  it('never guesses: no rate, or one more than a week old, asks for it', () => {
    expect(readTops([typed()], around('2027-03-09')).noRate?.id).toBe('f'); expect(freshOn(rates, 'USD', '2027-03-08')?.rate).toBe('1.10'); expect(readTops([typed({ money: 'JPY' })], around('2027-03-02'))).toMatchObject({ tops: [], noRate: { money: 'JPY' } })
    expect(readTops([typed({ rate: 'about one' })], around('2027-03-02')).noRate).toBeDefined(); expect(readTops([typed({ money: 'JPY', rate: '160', per: 'ours', amount: '1600' })], around('2027-03-02')).tops[0]).toMatchObject({ cents: 1000, of: { on: '2027-03-02' } })
  })
  it('turns money without cents both ways, exactly', () => { expect(atHome(27_000, 'EUR', rates[3]!)).toBe(100); expect(abroad(100, 'EUR', rates[3]!).cents).toBe(27_000); expect(atHome(1, 'VND', { currency: 'USD', rate: '25450.5', per: 'theirs' })).toBe(255) })
  it('reads a kept rate again as it was, in either language', () => { expect(typedRate('1.083', 'vi')).toBe('1,083'); expect(readTops([typed({ rate: typedRate('1.083', 'vi'), per: 'ours' })], { ...around('2027-03-02'), lang: 'vi' }).tops[0]!.of!.rate).toBe('1.083') })
  it('is kept only as it adds up', () => {
    const [one] = readTops([typed()], around('2027-03-02')).tops, buy = { currency: 'EUR', extra: 10_000, tops: [one!] }
    expect(soundTops(buy, 'EUR')).toBe(true); expect(soundTops({ ...buy, extra: 9999 }, 'EUR')).toBe(false); expect(soundTops({ ...buy, extra: 9999, tops: [{ ...one!, cents: 9999 }] }, 'EUR')).toBe(false); expect(soundTops({ ...buy, currency: 'USD' }, 'EUR')).toBe(false); expect(soundTops({ currency: 'EUR', extra: 10, tops: [top('a', 5, 'value'), top('a', 5, 'value')] }, 'EUR')).toBe(false)
  })
})

describe('one plain cost', () => {
  it('stays the plain sum it always was', () => { expect(writtenTops([top('extra', 500, 'value', { words: '' })])).toEqual({ extra: 500, tops: undefined }); expect(topsOf({ extra: 500 })).toEqual([{ id: 'extra', words: '', cents: 500, by: 'value' }]); expect(writtenTops([])).toEqual({ extra: undefined, tops: undefined }) })
  it('is kept as a list once it says more', () => expect(writtenTops([top('duty', 500, 'value'), top('no', 0, 'count')])).toEqual({ extra: 500, tops: [top('duty', 500, 'value')] }))
})

describe('put right', () => {
  it('shares anew when only the way changed, and says how it stood', () => {
    const box = open(), { id } = writeBuy(box, { who: 'Mill', day: '2027-03-03', lines: [line('pan', 1, 3000), line('pot', 3, 1000)], extra: 400, tops: [top('van', 400, 'value')] }); expect(receive(box, id)).toBeUndefined(); expect(centsIn(box)).toEqual([3200, 1067])
    expect(putRight(box, id, { extra: 400, tops: [top('van', 400, 'count')], lines: box.one('buy', id)!.lines }, 'It went by the piece')).toBeUndefined()
    expect(centsIn(box)).toEqual([3100, 1100]); expect(box.one('buy', id)!.fixes![0]!.was.tops).toEqual([top('van', 400, 'value')])
  })
})

describe('the book of rates', () => {
  const nora: Person = { ...open().all('person')[0]!, id: 'nora', access: 'owner' }, ben: Person = { ...nora, id: 'ben', access: 'member' }, said = rate('USD', '2027-03-03', '1.1', { by: 'nora' })
  it('is written by an owner and never changed', () => {
    const box = open({}, { person: [nora, ben], rate: [said] })
    const asks = (who: string, was: Rate | null, now: Rate | null) => mayWrite(box, who, { of: 'rate', id: said.id, was, now } as never)
    expect(asks('nora', null, { ...said, id: 'x' })).toBe(true); expect(asks('nora', said, { ...said, rate: '1.2' })).not.toBe(true); expect(asks('nora', said, null)).not.toBe(true); expect(asks('ben', null, { ...said, by: 'ben' })).not.toBe(true)
    expect(asks('nora', null, { ...said, by: 'ben' })).not.toBe(true); expect(asks('nora', null, { ...said, source: SOURCE })).not.toBe(true); expect(asks('nora', null, { ...said, currency: 'EUR' })).not.toBe(true); expect(asks('nora', null, { ...said, rate: '0' })).not.toBe(true)
  })
  it('reads the ones written before there was a book beside the new ones', () => { const box = open({ rates: [rate('USD', '2027-01-01', '1.3')] }, { rate: [rate('USD', '2027-03-01', '1.1')] }); expect(rateOn(ratesOf(box), 'USD', '2027-02-01')?.rate).toBe('1.3'); expect(rateOn(ratesOf(box), 'USD', '2027-03-02')?.rate).toBe('1.1') })
})

describe('fetched once a day', () => {
  const at = Date.parse('2027-03-03T00:02:31Z') / 1000, answer = (base: string, rates: Record<string, number>, more = {}) => JSON.stringify({ result: 'success', base_code: base, time_last_update_unix: at, rates, ...more })
  const server = (box: Box, says: Record<string, string>) => { const asked: string[] = []; return { asked, run: openRates({ box, inTurn: (run) => run(), reach: async (address) => { asked.push(address); return { bytes: new TextEncoder().encode(says[address.split('/').at(-1)!] ?? 'no'), type: 'application/json', at: address } } }) } }
  const used = { rate: [rate('USD', '2027-01-01', '1.3')] }
  it('is off until an owner turns it on, and asks nothing while it is off', async () => { const box = open({}, used), { asked, run } = server(box, { EUR: answer('EUR', { USD: 1.1 }) }); expect(await run(NOW)).toBe(0); expect(asked).toEqual([]); expect(box.all('rate')).toHaveLength(1) })
  it('writes one a day for each money in use, and names the source', async () => {
    const box = open({ readsRates: true }, used), { asked, run } = server(box, { EUR: answer('EUR', { USD: 1.0835, GBP: 0.86 }) })
    expect(await run(NOW)).toBe(1); expect(box.all('rate').at(-1)).toMatchObject({ currency: 'USD', rate: '1.0835', per: 'ours', from: '2027-03-03', source: SOURCE })
    expect(asked).toEqual([`https://${SOURCE}/v6/latest/EUR`]); expect(await run(NOW + 60_000)).toBe(0); expect(asked).toHaveLength(1); expect(box.all('rate')).toHaveLength(2)
  })
  it('leaves the one somebody wrote for that day: it holds', async () => {
    const box = open({ readsRates: true }, { rate: [rate('USD', '2027-03-03', '1.2', { at: NOW - 5 })] }), { run } = server(box, { EUR: answer('EUR', { USD: 1.1 }) }); await run(NOW); expect(box.all('rate').map((one) => one.rate)).toEqual(['1.2'])
  })
  it('asks the other way round where the figure would be too small to be exact', async () => {
    const box = open({ currency: 'VND', readsRates: true }, used), { asked, run } = server(box, { VND: answer('VND', { USD: 0.000038 }), USD: answer('USD', { VND: 26_345.12 }) })
    expect(await run(NOW)).toBe(1); expect(box.all('rate').at(-1)).toMatchObject({ rate: '26345.12', per: 'theirs' }); expect(asked).toHaveLength(2)
  })
  it('writes nothing when the answer is not what was asked for', async () => {
    const box = open({ readsRates: true }, used); for (const says of ['<html>', answer('GBP', { USD: 1 }), JSON.stringify({ result: 'error' })]) await expect(server(box, { EUR: says }).run(NOW)).rejects.toThrow(); expect(box.all('rate')).toHaveLength(1)
    expect(readSaid(new TextEncoder().encode(answer('EUR', { USD: 1 }, { time_last_update_unix: at + 1e6 })), 'EUR', NOW)).toBeUndefined()
  })
  it('knows which moneys the house has to do with', () => { const box = open({}, used); writeBuy(box, { who: 'Mill', day: '2027-03-03', lines: [line('pan', 1, 100)], extra: 100, tops: [top('f', 100, 'value', { of: { currency: 'GBP', rate: '0.8', per: 'ours', on: '2027-03-03', cents: 80 } })] }); expect(moneysOf(box)).toEqual(['GBP', 'USD']) })
  it('refuses the whole batch when one wanted currency is outside its believable band or jumped sharply', async () => {
    const box = open({ readsRates: true }, { rate: [rate('USD', '2027-01-01', '1.1', { at: NOW - 10_000 }), rate('GBP', '2027-01-01', '0.85', { at: NOW - 10_000 })] })
    // GBP is absurdly out of band: neither USD nor GBP may be stored.
    await expect(server(box, { EUR: answer('EUR', { USD: 1.09, GBP: 5000 }) }).run(NOW)).rejects.toThrow('FX_RATE_OUT_OF_BOUNDS:GBP')
    expect(box.all('rate')).toHaveLength(2)
    // Even with NO prior GBP rate (GBP is wanted via a buy top-up), the absolute band alone must reject GBP=5000.
    const noPrior = open({ readsRates: true }, { rate: [rate('USD', '2027-01-01', '1.1', { at: NOW - 10_000 })] })
    writeBuy(noPrior, { who: 'Mill', day: '2027-03-03', lines: [line('pan', 1, 100)], extra: 100, tops: [top('f', 100, 'value', { of: { currency: 'GBP', rate: '0.8', per: 'ours', on: '2027-03-03', cents: 80 } })] })
    await expect(server(noPrior, { EUR: answer('EUR', { USD: 1.09, GBP: 5000 }) }).run(NOW)).rejects.toThrow('FX_RATE_OUT_OF_BOUNDS:GBP')
    expect(noPrior.all('rate')).toHaveLength(1)
    // GBP=4.5 is inside EUR/GBP band [0.14, 5.0] but jumped more than 5x from last good 0.85: whole batch rejected.
    await expect(server(box, { EUR: answer('EUR', { USD: 1.09, GBP: 4.5 }) }).run(NOW)).rejects.toThrow('FX_RATE_OUT_OF_BOUNDS:GBP')
    expect(box.all('rate')).toHaveLength(2)
    // GBP is non-positive/invalid: whole batch rejected.
    await expect(server(box, { EUR: answer('EUR', { USD: 1.09, GBP: -1 }) }).run(NOW)).rejects.toThrow('FX_INVALID_RATE:GBP')
    expect(box.all('rate')).toHaveLength(2)
    expect(inRateBand('EUR', 'USD', 1.08)).toBe(true)
    expect(inRateBand('EUR', 'USD', 1000)).toBe(false)
    expect(decimalRate(1e-7)).toBe('0.0000001')
    expect(decimalRate(1.0835)).toBe('1.0835')
  })
  it('reports the age and staleness of the last good rate', () => {
    const old = rate('USD', '2027-03-01', '1.1', { at: NOW - FX_STALE_MS - 1_000 })
    const box = open({}, { rate: [old] })
    expect(rateAge(ratesOf(box), 'USD', '2027-03-03', NOW)).toMatchObject({ ageMs: FX_STALE_MS + 1_000, stale: true })
    expect(oldestRateAge(box, NOW)).toEqual({ ageMs: FX_STALE_MS + 1_000, stale: true })
    const fresh = rate('USD', '2027-03-03', '1.12', { at: NOW - 1_000 })
    expect(rateAge([old, fresh], 'USD', '2027-03-03', NOW)).toMatchObject({ ageMs: 1_000, stale: false })
  })
})

describe('the made-up shop', () => {
  it.each(['USD', 'VND'])('has goods that came with three costs on top, one paid abroad, and their batches cost what they came to (%s)', async (currency) => {
    const { currency: _none, ...house } = open().one('house', 'house')!, start = await shop({ now: NOW, house: { ...house, currency } }), buy = start.buy!.find((one) => one.tops)!
    expect(buy.tops!.map((one) => one.by)).toEqual(['weight', 'value', 'count']); expect(soundTops(buy, currency)).toBe(true)
    const each = costs(buy); buy.lines.forEach((line, n) => expect(start.batch!.find((one) => one.id === line.batch)!.cents).toBe(each[n]));
  })
})
