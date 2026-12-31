// Synthetic. A supplier's cost that moves too far, through the doors people really use: the server's own write path, a list read by itself, and the review page.
import { afterEach, describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Held, Person, Row, Table } from '../workspace/src/base/model.ts'
import { draftOf } from '../workspace/src/roles/ready.ts'
import { openLists } from '../workspace/src/server/lists.ts'
import { costsLetIn } from '../workspace/src/supply/acts.ts'
import type { Supply, SupplyLine } from '../workspace/src/supply/kinds.ts'
import { addList, readInto } from '../workspace/src/supply/lists.ts'
import { makeNew } from '../workspace/src/supply/make.ts'
import { pairId } from '../workspace/src/supply/pairs.ts'
import { accessOf, canRelease, decide } from '../workspace/src/supply/review.ts'
import { offersIn } from '../workspace/src/supply/theirs.ts'
import { workOf } from '../workspace/src/supply/work.ts'
import { letIn, waiting } from './supply-fixture.ts'
import { came, edit, folder, open, shutAll, stop, team, type Os } from './workspace-ways-kit.ts'

afterEach(async () => { await shutAll() })

const COST = 100_000, base = { by: 'ann', at: 1 }
const goods = { ...base, id: 'goods', name: 'Goods', one: 'Thing', icon: 'Box', order: 1, views: [], fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'level', name: 'In stock', type: 'number' }, { id: 'cost', name: 'Cost', type: 'money', currency: 'VND' }, { id: 'price', name: 'Price', type: 'money', currency: 'VND' }], stock: { field: 'level', cost: 'cost', moves: [] }, sell: { price: 'price' } } as unknown as Table
const cup = { ...base, id: 'cup', table: 'goods', order: 1, made: 1, values: { name: 'Cup', cost: 100_000, price: 200_000, level: 4 } } as Row
const lines = (...prices: number[]): SupplyLine[] => prices.map((price, n) => ({ code: `C${n}`, name: `Cup ${n}`, left: 9, price }))
const list: Supply = { ...base, id: 'list', seller: 'maker', name: 'Cups', way: 'file', currency: 'VND', lines: lines(COST, COST, COST), read: 1, reads: [], changes: [] }
const pair = { id: pairId('maker', 'C0'), seller: 'maker', code: 'C0', steps: [{ id: 's', to: 'held' as const, row: 'cup', by: 'ann', at: 1, how: 'hand' as const }], ...base }
const first = (): Held => { const held = team(), house = { ...held.house![0]!, currency: 'VND' }; return { ...held, house: [house], table: [goods], row: [cup], supply: [list], pair: [pair] } }
const now = (os: Os) => os.box.one('supply', 'list')!
const offer = (os: Os) => offersIn(os.box, now(os).read!).get('cup')?.[0]?.cents
/** What the upload page sends: the list with this read in it, as the browser of `who` works it out. */
const brings = (os: Os, who: string, prices: number[], id = 'read-' + prices.join('-') + who) => readInto(now(os), { lines: lines(...prices), map: { code: 'Code' }, odd: [], currency: 'VND', prices: false }, { by: who, at: Date.now(), id })
/** The same with the hold taken out again by a browser that lies. */
const forged = (one: Supply, prices: number[]): Supply => ({ ...one, lines: lines(...prices), heldPrices: [], heldPriceCount: 0 })
const change = (os: Os, next: Supply, was: Supply | null = now(os)) => edit('supply', was, next)
/** An answer as a browser writes it that asks nobody: whatever it says, the server decides. */
const answers = (os: Os, who: string, reason: string): Supply => { const was = now(os), ids = new Set(waiting(was).map((h) => h.id)); return { ...was, lines: was.lines.map((line) => { const hold = waiting(was).find((h) => h.code === line.code); return hold ? { ...line, price: hold.now } : line }), heldPriceCount: 0, heldPrices: was.heldPrices!.map((h) => (ids.has(h.id) ? { ...h, status: 'accepted' as const, decidedBy: who, decidedAt: Date.now(), reason } : h)) } }

describe('a cost that jumps, on the server', () => {
  it('waits at 31% and passes at 30%, whatever the browser says, and nothing of it reaches the goods', async () => {
    const os = await open(folder(), { first }), ann = await came(os, 'ann')
    expect((await ann.put(change(os, forged(brings(os, 'ann', [131_000, 130_000, 69_000]), [131_000, 130_000, 69_000])))).status).toBe(200)
    expect(now(os).lines.map((line) => line.price)).toEqual([COST, 130_000, COST])
    expect(waiting(now(os))).toMatchObject([{ code: 'C0', was: COST, now: 131_000, deltaPct: 31, hold: 'price-swing', by: 'ann' }, { code: 'C2', now: 69_000, deltaPct: -31 }])
    expect(offer(os)).toBe(COST)
    expect(os.box.one('row', 'cup')).toEqual(cup)
  })
  it('is let through by a second person with a reason, never by whoever brought it, an owner or not, and not after a new start either', async () => {
    const data = folder(); let os = await open(data, { first }), ann = await came(os, 'ann')
    await ann.put(change(os, brings(os, 'ann', [131_000, COST, COST])))
    // Ann owns the shop, and still cannot say yes to herself.
    expect((await ann.put(change(os, answers(os, 'ann', 'I am sure of it')))).status).toBeGreaterThanOrEqual(400)
    expect(now(os).lines[0]!.price).toBe(COST)
    await stop(os); os = await open(data, { first }); ann = await came(os, 'ann')
    expect(waiting(now(os))).toMatchObject([{ code: 'C0', now: 131_000, by: 'ann' }])
    // Brought in once more it is held once more, and a second list for the same supplier holds what it says first.
    await ann.put(change(os, forged(brings(os, 'ann', [131_000, COST, COST], 'again'), [131_000, COST, COST])))
    expect(waiting(now(os))).toHaveLength(1); expect(offer(os)).toBe(COST)
    const other = { ...list, id: 'other', reads: [{ id: 'r', at: Date.now(), by: 'ann', many: 1 }], lines: lines(131_000), read: Date.now() + 1 }
    expect((await ann.put(change(os, other, null))).status).toBe(200)
    expect(os.box.one('supply', 'other')!.lines[0]!.price).toBeUndefined(); expect(waiting(os.box.one('supply', 'other')!)).toMatchObject([{ hold: 'no-reference', now: 131_000 }])
    expect(offer(os)).toBe(COST)

    const olga = await came(os, 'olga'), bob = await came(os, 'bob')
    for (const blank of ['', '   ']) expect((await olga.put(change(os, answers(os, 'olga', blank)))).status).toBeGreaterThanOrEqual(400)
    expect((await bob.put(change(os, answers(os, 'bob', 'Asked them')))).status).toBeGreaterThanOrEqual(400)
    expect(now(os).lines[0]!.price).toBe(COST)
    expect((await olga.put(change(os, answers(os, 'olga', 'Glaze costs more')))).status).toBe(200)
    expect(now(os).lines[0]!.price).toBe(131_000); expect(offer(os)).toBe(131_000)
    expect(now(os).heldPrices!.at(-1)).toMatchObject({ status: 'accepted', by: 'ann', decidedBy: 'olga', reason: 'Glaze costs more' })
  })
  it('takes no price by hand, no looser limit, and no code twice', async () => {
    const os = await open(folder(), { first }), ann = await came(os, 'ann'), bad = async (next: Supply, was: Supply | null = now(os)) => { expect((await ann.put(change(os, next, was))).status).toBeGreaterThanOrEqual(400) }
    await bad({ ...now(os), lines: lines(131_000, COST, COST) }); await bad({ ...now(os), priceHoldPct: 31 })
    await bad({ ...brings(os, 'ann', [COST]), lines: [...lines(COST), ...lines(131_000)], reads: [{ id: 'dup', at: 2, by: 'ann', many: 2 }], heldPrices: undefined })
    await bad({ ...list, id: 'new', lines: [...lines(COST), ...lines(131_000)], reads: [{ id: 'dup', at: 2, by: 'ann', many: 2 }] }, null)
    expect((await ann.put(change(os, { ...now(os), priceHoldPct: 5 }))).status).toBe(200)
  })
})

describe('who answers, and what they answer', () => {
  const here = (more: Partial<Held> = {}) => new Box(memorySource(), { ...bare({ name: 'Shop', currency: 'VND' }), table: [goods], ...more })
  const lets = (box: Box, who: string, one = box.one('supply', 'list')!) => decide(one, waiting(one).map((h) => h.id), true, accessOf(box, box.one('person', who)), Date.now(), 'Asked them')
  it('a manager may, a warehouse hand may not', () => {
    const box = here(), roles = (['manager', 'warehouse'] as const).map((id) => ({ ...draftOf(box, id, false), id, order: 1, ...base }))
    box.put('role', roles[0]!); box.put('role', roles[1]!); for (const role of roles) box.put('person', { id: role.id, name: role.id, role: '', team: '', email: '', access: 'member', roles: [role.id] } as Person)
    expect(['me', 'manager', 'warehouse'].map((id) => canRelease(box, box.one('person', id)))).toEqual([true, true, false])
    box.put('supply', readInto(list, { lines: lines(131_000), map: {}, odd: [], currency: 'VND', prices: false }, { by: 'me', at: 2 }))
    expect(lets(box, 'warehouse')).toMatchObject({ done: 0, refused: 'may' }); expect(lets(box, 'me')).toMatchObject({ done: 0, refused: 'self' }); expect(lets(box, 'manager')).toMatchObject({ done: 1 })
  })
  it('a list that comes by itself is not let through by whoever set up its address', async () => {
    const box = here({ supply: [{ ...list, way: 'link', url: 'https://lists.example/a.csv', daily: true, by: 'ann', feedBy: 'me' }] })
    const csv = new TextEncoder().encode('Code,Name,Stock,Price\nC0,Cup 0,9,131000\nC1,Cup 1,9,100000\nC2,Cup 2,9,100000\n')
    await openLists({ box, inTurn: (run) => run(), reach: async (at) => ({ bytes: csv, type: 'text/csv', at }) }).look()
    expect(box.one('supply', 'list')!.lines[0]!.price).toBe(COST); expect(waiting(box.one('supply', 'list')!)).toMatchObject([{ by: 'server', fed: 'me' }])
    expect(lets(box, 'me').refused).toBe('self')
  })
  it('a first cost waits too, and reaches what was made of its line once it is let through', () => {
    const box = here({ row: [{ ...cup, id: 'maker', table: 'goods' }] }); addList(box, { name: 'New', seller: 'maker', way: 'file' }, { head: 1, headings: ['Code'], map: { code: 'Code' }, sure: ['code'], currency: 'VND', lines: lines(5000), odd: [], twice: [], made: false, prices: false })
    const one = box.all('supply')[0]!, { theirs } = workOf(box, Date.now()), [id] = makeNew(box, theirs, theirs); expect(box.one('row', id!)!.values.cost).toBeUndefined()
    const next = letIn(one); box.put('supply', next); costsLetIn(box, next, new Set(['C0'])); expect(box.one('row', id!)!.values.cost).toBe(5000)
  })
  it('a price in another money waits without a price, and one of a line that a short list left out waits on', () => {
    const read = (one: Supply, some: SupplyLine[], currency = 'VND', replaceList = false) => readInto(one, { lines: some, map: {}, odd: [], currency, prices: false }, { by: 'ann', at: (one.read ?? 0) + 1, replaceList })
    const dollars = read(list, lines(4, 4, 4), 'USD', true); expect(dollars.lines.map((line) => line.price)).toEqual([undefined, undefined, undefined]); expect(waiting(dollars)[0]).toMatchObject({ hold: 'currency-changed', was: COST, wasCurrency: 'VND', now: 4, currency: 'USD' }); expect(letIn(dollars, 9).lines[0]!.price).toBe(4)
    const held = read(list, lines(131_000, COST, COST)), short = read(held, lines(COST, COST, COST).slice(1)); expect(waiting(short)).toHaveLength(1); expect(letIn(short, 9).lines.find((line) => line.code === 'C0')!.price).toBe(131_000)
    // Gone for a while and back again: beside the last cost it had.
    const gone = read(list, lines(COST, COST, COST).slice(1), 'VND', true); expect(waiting(read(gone, lines(COST)))).toEqual([]); expect(waiting(read(gone, lines(131_000)))).toMatchObject([{ was: COST, hold: 'price-swing' }])
  })
})
