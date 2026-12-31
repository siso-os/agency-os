// origin: siso build. What the server does by itself and goes through every order for: the lists are made ready in bites while others go on saving, and
// the work then runs in one piece. Shown on the timer that buys from suppliers, since what it gets wrong costs money.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { slim } from '../workspace/src/base/merge.ts'
import type { Buy, Held, Order, Pair, Row, Source, Supply, Table } from '../workspace/src/base/model.ts'
import { markWay, moveIn } from '../workspace/src/goods-way/way.ts'
import { bring } from '../workspace/src/order-rules/acts.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import type { Written } from '../workspace/src/server/sql.ts'
import { wholeLists } from '../workspace/src/server/whole-lists.ts'
import { pairId } from '../workspace/src/supply/pairs.ts'
import { buyTheirs } from '../workspace/src/supply/sells.ts'

const folders: string[] = [], open: (() => Promise<unknown>)[] = []
afterAll(async () => { for (const shut of open) await shut(); for (const one of folders) rmSync(one, { recursive: true, force: true }) })
type Any = Record<string, unknown> & { id: string }
const base = { by: 'me', at: 0, views: [], icon: 'Table2' }
const GOODS = { ...base, id: 'goods', name: 'Goods', one: 'Thing', order: 1, fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'here', name: 'In stock', type: 'number' }, { id: 'price', name: 'Price', type: 'money' }, { id: 'code', name: 'Code', type: 'text' }, { id: 'from', name: 'From', type: 'link', to: 'sellers' }], stock: { field: 'here', from: 'from', moves: [] }, sell: { price: 'price', code: 'code' } } as unknown as Table
const SELLERS = { ...base, id: 'sellers', name: 'Suppliers', one: 'Supplier', order: 2, fields: [{ id: 'name', name: 'Name', type: 'text' }] } as unknown as Table
const row = (id: string, table = 'goods'): Row => ({ id, table, order: 1, values: { name: id, price: 20, code: `C-${id}` }, by: 'me', at: 0, made: 0, ...(table === 'goods' ? { lots: { by: 'first', at: 0, on: '2027-01-01' } } : {}) }) as Row
const paper = (id: string, state: string, at: number): Order => ({ id, number: `S-${id}`, who: 'Ada', state, lines: [{ id: `${id}-0`, stock: 'pan', words: 'pan', count: 1, price: 2000 }], currency: 'EUR', steps: [{ to: state, by: 'me', at }], by: 'me', at }) as unknown as Order
const many = <T,>(n: number, make: (at: number) => T) => Array.from({ length: n }, (_, at) => make(at))

/** A shop with 1,500 old orders and 600 rows on the disk, that sells from a supplier. `again`: the same disk, opened anew as after a crash. */
async function shop(again?: string) {
  const folder = again ?? mkdtempSync(join(tmpdir(), 'big-whole-')), keep = sqliteKeep(folder), big = keep.big!
  if (!again) folders.push(folder)
  open.push(async () => keep.close?.())
  const start = bare({ name: 'Shop', currency: 'EUR' })
  let n = 0, at = 0
  const put = (of: string, was: unknown, now: unknown, item: string) => ({ n: ++n, id: `c${n}-${folders.length}`, of, item, by: 'me', at: 1, ...slim(was as null, now as null), whole: now })
  if (!again) {
    const now = Date.now(), held = {
      ...start, house: [{ ...start.house![0]!, sellsTheirs: true }], table: [GOODS, SELLERS], row: [row('pan'), row('Quay', 'sellers'), ...many(600, (one) => row(`thing-${one}`))],
      supply: [{ id: 'list-Quay', name: 'Quay list', seller: 'Quay', way: 'file', currency: 'EUR', map: {}, lines: [{ code: 'Q1', name: 'x', left: 5_000, price: 700 }], read: now, reads: [], changes: [], by: 'me', at: 1 } as unknown as Supply],
      pair: [{ id: pairId('Quay', 'Q1'), seller: 'Quay', code: 'Q1', steps: [{ id: 's', to: 'held', row: 'pan', how: 'hand', by: 'me', at: 1 }] } as unknown as Pair],
      order: [...many(1_500, (one) => paper(`old-${String(one).padStart(5, '0')}`, 'cancelled', one)), paper('m-stays', 'confirmed', 5_000), paper('m-goes', 'confirmed', 5_001)],
    }
    await keep.write(Object.entries(held).flatMap(([of, all]) => (all as unknown as Any[]).map((one) => put(of, null, one, one.id))) as unknown as Written[])
  }
  const { held: small } = await big.allSmall(); big.startBackground(); await big.ready()
  n = at = big.logN()
  const source = { rules: true, read: async () => ({}), write: async (changes: { of: string; item: string; was: unknown; now: unknown }[]) => { const step = changes.map((one) => put(one.of, one.was, one.now, one.item)); await keep.write(step as unknown as Written[]); at += step.length } } as unknown as Source
  const box = new Box(source, small as Held)
  box.whole = true
  let asks = 0, onAsk: ((n: number) => void) | undefined, last: Promise<unknown> = Promise.resolve()
  const whole = wholeLists(box, big, () => { onAsk?.(++asks); return at === big.logN() }, () => false)
  box.attachBacking(whole.backing)
  const turn = <T,>(work: () => Promise<T>): Promise<T> => { const next = last.then(work); last = next.catch(() => {}); return next }
  return {
    folder, big, box, whole, turn,
    buy: (signal?: AbortSignal) => whole.run('theirs', turn, () => buyTheirs(box), signal),
    /** While the timer gets its lists ready, at its n-th look whether it may go on. */
    whileReady: (at: number, does: () => void) => { asks = 0; let done = false; onAsk = (now) => { if (now >= at && !done) { done = true; onAsk = undefined; does() } }; return () => done },
    bought: () => box.all('buy').filter((one) => one.sells && one.state === 'draft').map((one) => (one as Buy).order).sort(),
  }
}

describe('a timer that goes through every order', () => {
  it('counts an order placed or cancelled halfway fully or not at all, wherever halfway is', async () => {
    const seen = { before: 0, after: 0 }
    // How often it looks depends on the machine: a slow one still looks at the fifteenth time, and everything came before. The last one always comes after.
    for (const when of [1, 2, 3, 4, 5, 6, 8, 11, 15, Infinity]) {
      const one = await shop(), change = () => one.box.together(() => { one.box.put('order', paper('a-new', 'confirmed', 6_000)); expect(bring(one.box, 'm-goes', 'cancelled')).toBeUndefined() })
      // Both in one step, as one person's save: the timer sees both or none, never one of them.
      const happened = one.whileReady(when, () => { void one.turn(async () => { change(); await one.box.settled() }) })
      let there = false
      await one.whole.run('theirs', one.turn, () => { there = !!one.box.one('order', 'a-new'); return buyTheirs(one.box) })
      // Right for the moment it bought: what was saved by then counts in full, and what came later not at all.
      expect(one.bought(), `at ${when}`).toEqual(there ? ['a-new', 'm-stays'] : ['m-goes', 'm-stays'])
      seen[there ? 'after' : 'before'] += 1
      if (!happened()) change()
      await one.turn(() => one.box.settled())
      // The next round puts right what came too late for this one, and no more than that.
      await one.buy()
      expect(one.bought(), `at ${when}`).toEqual(['a-new', 'm-stays'])
      expect(one.whole.readAtOnce('theirs')).toBe(0)
    }
    expect(Math.min(seen.before, seen.after), JSON.stringify(seen)).toBeGreaterThan(0)
  }, 60_000)

  it('buys nothing when it is cut off halfway, and once when it begins again', async () => {
    const one = await shop(), stop = new AbortController(), happened = one.whileReady(2, () => stop.abort())
    expect(await one.buy(stop.signal)).toBeUndefined()
    expect(happened()).toBe(true); expect(one.bought()).toEqual([])
    // Begun again twice, while the first of them still runs.
    await Promise.all([one.buy(), one.buy()])
    expect(one.bought()).toEqual(['m-goes', 'm-stays'])
    await one.buy(); expect(one.bought()).toEqual(['m-goes', 'm-stays'])
    // The server stops and starts: what it bought is on the disk.
    const next = await shop(one.folder)
    expect(next.bought()).toEqual(['m-goes', 'm-stays'])
    await next.buy(); expect(next.bought()).toEqual(['m-goes', 'm-stays'])
  }, 60_000)

  it('reads no whole list while others wait, and does what it did before', async () => {
    const one = await shop(), old = await shop(), all = one.big.allOf.bind(one.big)
    let reads = 0; one.big.allOf = ((kind) => { reads += 1; return all(kind) }) as typeof one.big.allOf
    expect(await one.buy()).toBe(buyTheirs(old.box))
    expect(reads).toBe(0)
    expect(one.bought()).toEqual(['m-goes', 'm-stays']); expect(old.bought()).toEqual(one.bought())
    for (const kind of ['order', 'row'] as const) expect(one.box.all(kind)).toEqual(all(kind))
  }, 60_000)

  it('learns what another timer goes through, and has it ready the next time', async () => {
    const one = await shop(), count = () => one.box.all('payment').length + one.box.all('bill').length
    await one.whole.run('new', one.turn, count); expect(one.whole.readAtOnce('new')).toBe(2)
    await one.whole.run('new', one.turn, count); expect(one.whole.readAtOnce('new')).toBe(2)
  }, 60_000)

  it('looks for the products that came to another step in bites, and writes the same as in one go', async () => {
    const one = await shop(), old = await shop(), now = Date.now(), selling = { ...GOODS, sell: { price: 'price', picture: 'photo', online: 'web' }, fields: [...GOODS.fields, { id: 'web', name: 'In the shop', type: 'check' }, { id: 'photo', name: 'Photo', type: 'files' }] } as unknown as Table
    for (const each of [one, old]) { each.box.patch('table', 'goods', selling); each.box.patch('row', 'thing-7', { values: { name: 'x', price: 20, photo: ['p'] } }); await each.box.settled() }
    const all = one.big.allOf.bind(one.big), sift = () => one.whole.sift('row', () => { const moves = moveIn(one.box, now); return (row) => { const until = performance.now() + 0.1; while (performance.now() < until); return !!moves(row) } })
    let reads = 0, breaths = 0; one.big.allOf = ((kind) => { reads += 1; return all(kind) }) as typeof one.big.allOf
    const clock = setInterval(() => { breaths += 1 }, 0), found = (await sift())!; clearInterval(clock)
    expect(reads).toBe(0); expect(breaths).toBeGreaterThan(3); expect(found.length).toBeGreaterThan(500)
    // One is thrown away between the looking and the writing: then nothing is said of it.
    for (const each of [one, old]) { each.box.patch('row', 'thing-9', { bin: 1 }); await each.box.settled() }
    expect(markWay(one.box, now, found)).toBe(markWay(old.box, now)); await one.box.settled(); await old.box.settled()
    const ways = (each: typeof one) => each.box.all('row').map((row) => [row.id, row.way])
    expect(ways(one)).toEqual(ways(old)); expect(one.box.one('row', 'thing-9')?.way).toBeUndefined()
    expect(await sift()).toEqual([])
  }, 60_000)
})
