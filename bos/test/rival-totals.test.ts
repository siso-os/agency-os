// The prices of others: what sells best is read every day and first, every product is counted once, and the assistant gives the same figures as the page.
import { describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { ANSWERS } from '../workspace/src/ask/answers/all.ts'
import { thingsOf } from '../workspace/src/goods/list.ts'
import { countGroups, rivalGroups } from '../workspace/src/goods-stalls/counted.ts'
import { totalsSummary } from '../workspace/src/hands/totals.ts'
import { bestSellers } from '../workspace/src/prices/best.ts'
import { runRivalFetch, type Fetcher } from '../workspace/src/prices/fetch.ts'
import { buildSearchBoard } from '../workspace/src/prices/search-board.ts'
import { chooseSearchProducts } from '../workspace/src/prices/search.ts'

const DAY = 86_400_000, HOUR = 3_600_000, NOW = Date.UTC(2026, 11, 20, 4)
function shop(ids: readonly string[], name = (id: string) => `Fernhill FH-${id.toUpperCase()}900 pan`) {
  const held = bare({ name: 'Made-up shop', currency: 'VND', lang: 'vi' }) as unknown as Record<string, unknown[]>, house = held.house![0] as Record<string, unknown>
  held.house![0] = { ...house, rivalFetch: { on: true, maxPerHost: 200, minDelayMs: 1000 }, rivalSearch: { on: true, ownDomains: ['ours.example'] } }
  held.table = [{ id: 'goods', name: 'Goods', one: 'Good', icon: 'Package', order: 1, views: [], by: 'me', at: 0, fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'price', name: 'Price', type: 'money' }, { id: 'code', name: 'Code', type: 'text' }, { id: 'brand', name: 'Brand', type: 'text' }], sell: { price: 'price', code: 'code', brand: 'brand' } }]
  held.row = ids.map((id, n) => ({ id, table: 'goods', order: n, by: 'me', at: 1, made: 1, values: { name: name(id), price: 1_000_000, code: id, brand: 'Fernhill' } }))
  return new Box(memorySource(), held as never)
}
const sell = (box: Box, id: string, stock: string, count: number, at = NOW - DAY, more: Record<string, unknown> = {}) => box.put('order', { id, number: id, customer: 'x', currency: 'VND', state: 'done', at, by: 'me', lines: [{ id: `${id}-1`, words: 'x', count, price: 1, stock }], ...more } as never)
const link = (box: Box, id: string, row: string, seenAt: number, more: Record<string, unknown> = {}) => box.put('rival', { id, row, shop: 'a.example', url: `https://a.example/${id}`, said: { same: true, by: 'me', at: 1 }, seen: [{ cents: 900_000, currency: 'VND', at: seenAt, by: 'me' }], by: 'me', at: 1, ...more } as never)
/** Reads nothing off the web: it only writes down which pages were asked for, in turn. */
const reader = () => { const asked: string[] = []; const fetcher = { async get(url: string) { asked.push(url.split(/[/=]/).at(-1)!.replace(/\.js(on)?$/, '')); return { status: 404, url, body: '', challenge: false, truncated: false } } } as unknown as Fetcher; return { asked, fetcher, pages: () => [...new Set(asked)] } }

describe('what sells best', () => {
  it('counts what went out lately, and not what came back, was called off, is a draft, is old or is thrown away', () => {
    const box = shop(['a', 'b', 'c', 'd', 'e', 'f'])
    sell(box, 'o1', 'a', 5); sell(box, 'o2', 'b', 9); sell(box, 'o3', 'c', 50, NOW - DAY, { state: 'cancelled' }); sell(box, 'o4', 'd', 50, NOW - 31 * DAY); sell(box, 'o5', 'e', 50, NOW - DAY, { state: 'draft' })
    sell(box, 'o6', 'f', 99); box.patch('row', 'f', { bin: { at: 1, by: 'me' } } as never)
    expect(bestSellers(box, 10, NOW)).toEqual(['b', 'a'])
    expect(bestSellers(box, 1, NOW)).toEqual(['b']); expect(bestSellers(box, 0, NOW)).toEqual([])
  })
  it('a bill of an order is that order, and a bill by itself counts', () => {
    const box = shop(['a', 'b']), bill = (id: string, stock: string, count: number, order?: string) => box.put('bill', { id, way: 'in', number: id, who: 'x', state: 'paid', currency: 'VND', at: NOW - DAY, by: 'me', lines: [{ id: '1', words: 'x', count, price: 1, stock }], ...(order ? { order } : {}) } as never)
    sell(box, 'o1', 'a', 3); bill('b1', 'a', 3, 'o1'); bill('b2', 'b', 4)
    expect(bestSellers(box, 10, NOW)).toEqual(['b', 'a'])
  })
})

describe('best sellers every day, the rest on the slower round', () => {
  it('reads a best seller again after a day whatever its own round is, and leaves the others for theirs', async () => {
    const box = shop(['a', 'b', 'c', 'd']), at = NOW - 25 * HOUR, { fetcher, pages } = reader()
    sell(box, 'o1', 'a', 5)
    link(box, 'best', 'a', at, { tier: 'monthly' }); link(box, 'weekly', 'b', at, { tier: 'weekly' }); link(box, 'unsaid', 'c', at); link(box, 'daily', 'd', at, { tier: 'daily' })
    await runRivalFetch(box, { fetcher, now: () => NOW, sleep: async () => {} })
    expect(pages()).toEqual(['best', 'daily'])
    expect(box.one('rival', 'best')!.tier, 'its own round is not written over').toBe('monthly')
  })
  it('reads the rest once their week is over', async () => {
    const box = shop(['b', 'c']), { fetcher, pages } = reader()
    link(box, 'weekly', 'b', NOW - 7 * DAY, { tier: 'weekly' }); link(box, 'unsaid', 'c', NOW - 8 * DAY)
    await runRivalFetch(box, { fetcher, now: () => NOW, sleep: async () => {} }); expect(pages()).toEqual(['unsaid', 'weekly'])
  })
  it('the limit per shop holds, and never leaves the best seller out', async () => {
    const box = shop(['a', 'b', 'c', 'd']), { fetcher, pages } = reader(), house = box.one('house', 'house')!
    box.patch('house', 'house', { rivalFetch: { ...house.rivalFetch, maxPerHost: 2 } })
    for (const id of ['b', 'c', 'd']) link(box, `old-${id}`, id, NOW - 20 * DAY)
    link(box, 'best', 'a', NOW - 25 * HOUR); sell(box, 'o1', 'a', 1)
    await runRivalFetch(box, { fetcher, now: () => NOW, sleep: async () => {} })
    expect(pages()).toHaveLength(2); expect(pages()[0]).toBe('best')
  })
  it('the search asks for best sellers every day too, beside the ones somebody marked', () => {
    const box = shop(['a', 'b', 'c']), asked = { lastOutcome: 'ok', lastAskedAt: NOW - DAY, lastOkAt: NOW - DAY } as const
    for (const id of ['a', 'b', 'c']) box.patch('row', id, { rivalSearch: { ...asked, ...(id === 'b' ? { key: true } : {}) } })
    sell(box, 'o1', 'a', 5)
    expect(chooseSearchProducts(box, NOW, 6, 20).map((one) => one.rowId).sort()).toEqual(['a', 'b'])
  })
})

describe('how many have a price of somebody else', () => {
  const full = () => {
    const box = shop(['link', 'found', 'old', 'look', 'wrong', 'empty', 'shopless', 'never', 'plain'], (id) => (id === 'plain' ? 'Wooden spoon' : `Fernhill FH-${id.toUpperCase()}900 pan`))
    const hit = (domain: string, counted: boolean) => ({ rank: 1, domain, title: 'x', url: `https://${domain}/x`, counted, reason: counted ? null : 'khac_sp', price: 900_000, engine: 'google', at: NOW })
    link(box, 'l1', 'link', NOW - DAY); link(box, 'l1b', 'link', NOW - DAY, { shop: 'b.example', url: 'https://b.example/1' })
    box.patch('row', 'found', { rivalSearch: { lastOutcome: 'ok', lastOkAt: NOW - DAY, results: [hit('c.example', true)] } } as never)
    link(box, 'l2', 'old', NOW - 40 * DAY); link(box, 'l3', 'look', NOW - DAY, { said: undefined, needsReview: true }); link(box, 'l4', 'wrong', NOW - DAY, { said: { same: false, by: 'me', at: 1 } })
    box.patch('row', 'empty', { rivalSearch: { lastOutcome: 'rong', lastAskedAt: NOW - DAY } } as never)
    box.patch('row', 'shopless', { rivalSearch: { lastOutcome: 'ok', lastOkAt: NOW - DAY, results: [hit('c.example', false), hit('ours.example', true)] } } as never)
    return box
  }
  it('puts every product in exactly one group, and the groups add up', () => {
    const box = full(), groups = rivalGroups(box, thingsOf(box), NOW), counts = countGroups(groups.values())
    expect(Object.fromEntries(groups)).toEqual({ link: 'priced', found: 'priced', old: 'waiting', look: 'waiting', wrong: 'unasked', empty: 'nothing', shopless: 'nothing', never: 'unasked', plain: 'nocode' })
    expect(counts).toEqual({ total: 9, priced: 2, missing: 7, waiting: 2, nothing: 2, unasked: 2, nocode: 1 })
    expect(counts.waiting + counts.nothing + counts.unasked + counts.nocode).toBe(counts.missing); expect(counts.priced + counts.missing).toBe(counts.total)
  })
  it('one that was searched without a find is not called unsearched on the board either, and a refused search is no search', () => {
    const box = full(), state = () => Object.fromEntries(buildSearchBoard(box, thingsOf(box), { ...box.one('person', 'me')!, access: 'owner' }, NOW).items.map((one) => [one.thing.id, one.state]))
    expect(state()).toMatchObject({ empty: 'khong_dem', shopless: 'khong_dem', never: 'chua_tim', plain: 'khong_ma', found: 'co_so' })
    box.patch('row', 'never', { rivalSearch: { lastOutcome: 'tu_choi', lastAskedAt: NOW } } as never); expect(state().never).toBe('chua_tim')
  })
  it('Ask answers it by itself, without a model, and leaves every other question alone', () => {
    const box = full(), is = (words: string, vi = true) => ANSWERS.find((one) => one.is(words, vi))
    for (const words of ['co bao nhieu san pham co gia doi thu bao nhieu chua co', 'bao nhieu san pham chua co gia noi khac', 'how many products have a competitor price how many do not']) expect(is(words)?.id, words).toBe('rivals')
    expect(is('chung ta co bao nhieu san pham')?.id).toBe('many-products'); expect(is('how many products do we have', false)?.id).toBe('many-products')
    for (const words of ['gia doi thu cua noi nay bao nhieu', 'shop khac ban chay mon gi', 'what does a competitor ask for the pan']) expect(is(words)?.id, words).not.toBe('rivals')
    const mine = ANSWERS.find((one) => one.id === 'rivals')!, said = mine.answer({ box, lang: 'vi', at: Date.now() } as never)
    expect(said.say).toMatch(/\*\*\d trên 9 sản phẩm\*\* đã có giá đối thủ/); expect(said.from![0]!.href).toBe('#/goods/others')
  })
  it('a deputy whose role sees everything gets the count, and a role that is not shown those prices gets none', () => {
    const box = full(), role = (id: string, more: Record<string, unknown>) => { box.put('role', { id, name: id, icon: 'User', order: 1, by: 'me', at: 1, opens: ['goods'], parts: {}, tables: {}, ...more } as never); box.put('person', { id, name: id, role: '', team: '', email: '', access: 'member', roles: [id] } as never) }
    role('deputy', { rest: { sees: 'all' } }); role('clerk', { tables: { goods: { sees: 'all' } } }); role('blind', { rest: { sees: 'all' }, tables: { goods: { sees: 'all', columns: { price: 'hidden' } } } })
    const boxOf = (who: string) => new Box({ ...memorySource(), me: who } as never, { ...Object.fromEntries((['person', 'role', 'table', 'row', 'rival', 'order', 'bill'] as const).map((of) => [of, box.all(of)])), house: [{ ...box.one('house', 'house')!, me: who }] } as never)
    const as = (who: string) => JSON.parse(totalsSummary(boxOf(who), { about: 'competitors' }, NOW)).competitors, asks = (who: string) => ANSWERS.find((one) => one.id === 'rivals')!.answer({ box: boxOf(who), lang: 'vi' } as never).say
    expect(asks('deputy')).toContain('trên 9 sản phẩm'); for (const who of ['clerk', 'blind']) expect(asks(who)).not.toMatch(/\d/)
    expect(as('deputy')).toMatchObject({ products: 9, competitorFound: 2 }); expect(as('clerk')).toEqual({ closed: expect.any(String) }); expect(as('blind')).toEqual({ closed: expect.any(String) })
  })
  it('the assistant reads the same figures, with the best sellers apart and no names', () => {
    const box = full(); sell(box, 'o1', 'link', 5); sell(box, 'o2', 'never', 4)
    const said = totalsSummary(box, { about: 'competitors' }, NOW)
    expect(JSON.parse(said).competitors).toEqual({ products: 9, competitorFound: 2, competitorNotFoundYet: 7, whyWithout: { shopFoundButNotUsableYet: 2, searchedNothingFound: 2, notSearchedYet: 2, noCodeToSearchFor: 1 }, bestSellers: { products: 2, competitorFound: 1, competitorNotFoundYet: 1 } })
    expect(said).not.toMatch(/Fernhill|example/); expect(JSON.parse(totalsSummary(box, { about: 'all' }, NOW)).competitors).toBeUndefined()
  })
})
