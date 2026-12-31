import { expect, it } from 'vitest'
import { bare } from '../bare.ts'
import { Box } from '../base/box.ts'
import { memorySource } from '../base/browser.ts'
import type { Account, Bill, Entry, Held } from '../base/model.ts'
import { bookSure, takeBack } from './books.ts'
import { landing } from './feed.ts'
import { automatic, FEED_ACTOR, settleFeed } from './auto.ts'

const now = Date.parse('2026-04-05T12:00Z'), base = { by: 'me', at: 1, currency: 'USD' }
const account: Account = { ...base, id: 'a', name: 'Main', autoFeed: true }
const invoice = (id: string, price: number): Bill => ({ ...base, id, way: 'in', number: 'INV-' + id, who: 'Market', row: 'buyer', lines: [{ id, price, count: 1, words: 'Sale' }], tax: '0', sent: '2026-03-01', due: '2026-04-01', state: 'sent' })
const entry = (id: string, cents: number, words = 'INV-' + id): Entry => ({ ...base, id, n: 1, cents, words, account: 'a', statement: 's', fed: id, mark: id, on: '2026-04-04' })
function open(entries: Entry[], more: Held = {}, reject?: string) {
  const data = { ...bare({ currency: 'USD' }), bill: [invoice('1', 300), invoice('2', 200)], account: [account], entry: entries, ...more }
  const source = memorySource(data)
  return new Box({ ...source, write: async (...args) => {
    if (reject && args[0].some(change => change.of === 'entry' && change.item === reject)) throw Error('refused')
    return source.write(...args)
  } }, data)
}
it('settles a named bundle once and leaves a reversible system audit trail', async () => {
  const lines = [entry('x', 500, 'INV-1 INV-2')], box = open(lines)
  expect(automatic({ ...account, autoFeed: undefined })).toBe(false)
  await settleFeed(box, { ...account, autoFeed: false }, lines, now)
  expect(box.all('payment')).toHaveLength(0)
  await settleFeed(box, account, lines, now)
  await settleFeed(box, account, lines, now)
  expect(box.all('payment')).toHaveLength(2)
  expect(box.one('entry', 'x')?.did).toMatchObject({ by: FEED_ACTOR, alone: true })
  expect(takeBack(box, 'x', 'Wrong transfer')).toBeUndefined()
  await box.settled()
  expect(box.one('entry', 'x')?.was?.[0]?.by).toBe(FEED_ACTOR)
  expect(box.one('bill', '1')?.state).toBe('sent')
})
it('a refused write leaves that line waiting and the next line can settle', async () => {
  const lines = [entry('1', 300), entry('2', 200)], box = open(lines, {}, '1')
  await settleFeed(box, account, lines, now)
  expect(box.one('entry', '1')?.did).toBeUndefined()
  expect(box.one('entry', '2')?.did?.by).toBe(FEED_ACTOR)
  expect(box.all('payment').map(one => one.bill)).toEqual(['2'])
})
it('does not pay on amounts, names, partials, ambiguity, closed invoices or carrier collections', async () => {
  for (const [line, data] of [
    [entry('1', 300, 'Market'), {}], [entry('1', 299), {}], [entry('1', -300), {}],
    [entry('1', 300), { bill: [invoice('1', 300), invoice('2', 300)] }],
    [entry('1', 300), { closing: [{ id: '2026-03', state: 'closed' }] }],
    [entry('1', 300), { transit: [{ ...base, id: 't', bill: '1', cents: 300, how: 'carrier', on: '2026-03-01' }] }],
  ] as [Entry, Held][]) {
    const box = open([line], data)
    await settleFeed(box, account, [line], now)
    expect(box.all('payment')).toHaveLength(0)
  }
})
it('a changed replay of a bank reference cannot create another payment', () => {
  const line = entry('1', 300), changed = { ...line, cents: 200, words: 'INV-2' }
  expect(landing([changed], [line], () => 'feed').fresh).toEqual([])
  expect(landing([{ ...changed, mark: 'new', providerId: '7' }], [{ ...line, providerId: '7' }], () => 'feed').fresh).toEqual([])
  expect(landing([line, changed], [], () => 'feed').fresh).toEqual([])
})
it('retains provider and reference identity when a signed message claims an imported row', () => {
  const message = { ...entry('1', 300), providerId: '77' }
  const imported = { ...message, fed: undefined, providerId: undefined, mark: undefined }
  const { claims } = landing([message], [imported], () => 'csv')
  expect(claims).toEqual([{ id: '1', providerId: '77', fed: '#1 300' }])
  const had = [{ ...imported, ...claims[0] }]
  const changed = { ...message, cents: 200, words: 'INV-2' }
  expect(landing([{ ...changed, mark: 'new' }], had, () => 'csv').fresh).toEqual([])
  expect(landing([{ ...changed, providerId: '78' }], had, () => 'csv').fresh).toEqual([])
  expect(landing([changed], [{ ...imported, mark: '1' }], () => 'csv').fresh).toEqual([])
})

it('automatic file rules cannot book a waiting feed line, but a reviewer can', () => {
  const box = open([entry('1', 300)])
  expect(bookSure(box, 'a', true)).toBe(0)
  expect(bookSure(box, 'a', false)).toBe(1)
})
