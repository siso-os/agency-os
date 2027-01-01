// Matches that look wrong: each with its reason, kept or parted in one press, and put back in one more. Synthetic.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Pair, Row, Supply, SupplyLine, Table } from '../workspace/src/base/model.ts'
import { draftOf } from '../workspace/src/roles/ready.ts'
import { applyMatchChanges, hasVariantMismatch, planBulkApprove, planBulkKeep, planBulkRefuse, planBulkUndo, planExactApprove, recentMatches } from '../workspace/src/supply/bulk.ts'
import { keep, pairId, standsAt, take } from '../workspace/src/supply/pairs.ts'
import { maySupply } from '../workspace/src/supply/use.ts'
import { pointsFor, withPrices, workOf } from '../workspace/src/supply/work.ts'
import { AT, came, edit, open as openServer, shutAll } from './workspace-ways-kit.ts'

const NOW = new Date('2027-03-03T10:00:00').getTime(), HOUR = 3_600_000, base = { by: 'me', at: 0, views: [], icon: 'Table2' }
const GOODS = { ...base, id: 'goods', name: 'Goods', one: 'Thing', order: 1, fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'here', name: 'In stock', type: 'number' }, { id: 'price', name: 'Price', type: 'money', currency: 'EUR' }, { id: 'cost', name: 'Cost', type: 'money', currency: 'EUR' }, { id: 'code', name: 'Code', type: 'text' }, { id: 'brand', name: 'Brand', type: 'text' }, { id: 'model', name: 'Model', type: 'text' }, { id: 'from', name: 'From', type: 'link', to: 'sellers' }], stock: { field: 'here', from: 'from', cost: 'cost', moves: [] }, sell: { price: 'price', code: 'code', brand: 'brand' } } as unknown as Table
const SELLERS = { ...base, id: 'sellers', name: 'Suppliers', one: 'Supplier', order: 2, fields: [{ id: 'name', name: 'Name', type: 'text' }] } as unknown as Table
const row = (id: string, table: string, values: Row['values']): Row => ({ id, table, order: 1, values: { name: id, ...values }, by: 'me', at: 1, made: 1 })
const ROWS = [row('pan', 'goods', { name: 'Kelda pan P-24', brand: 'Kelda', model: 'P-24', cost: 9 }), row('jug', 'goods', { name: 'Orrin jug J-15', brand: 'Orrin', model: 'J-15', cost: 8 }), row('Quay', 'sellers', { name: 'Quayside Trading' })]
const LINES: SupplyLine[] = [{ code: 'Q1', name: 'Kelda pan P-24', brand: 'Kelda', model: 'P-24', left: 4, price: 900 }, { code: 'Q2', name: 'Kelda pan P-24 new box', brand: 'Kelda', model: 'P-24', left: 4, price: 900 }, { code: 'Q3', name: 'Kelda pan P-28', brand: 'Kelda', model: 'P-28', left: 4, price: 1500 }]
const list = (more: Partial<Supply> = {}): Supply => ({ id: 'list', name: 'List', seller: 'Quay', way: 'file', currency: 'EUR', lines: LINES, read: Date.now(), reads: [], changes: [], by: 'me', at: 1, ...more })
const held = (code: string, to: string, more: Partial<Pair['steps'][number]> = {}): Pair => ({ id: pairId('Quay', code), seller: 'Quay', code, by: 'me', at: 1, steps: [{ id: `s-${code}`, to: 'held', row: to, how: 'model', by: 'me', at: NOW - 100 * HOUR, ...more }] })
const open = (pair: Pair[], more: Partial<Supply> = {}) => new Box(memorySource(), { ...bare({ name: 'Shop', currency: 'EUR' }), table: [GOODS, SELLERS], row: ROWS, supply: [list(more)], pair })
const at = (box: Box, code: string, money = true) => { const work = workOf(box, Date.now()); return (money ? withPrices(work) : work).byKey.get(`Quay/${code}`)! }, reasons = (box: Box, code: string, money = true) => at(box, code, money).doubts?.map((one) => one.of) ?? []
const press = (box: Box, plan: { changes: Parameters<typeof applyMatchChanges>[1] }) => applyMatchChanges(box, plan.changes)

beforeEach(() => { setLocale('en'); vi.useFakeTimers({ now: NOW, toFake: ['Date'] }) })
afterEach(async () => { vi.useRealTimers(); await shutAll() })

describe('found, with the reason', () => {
  it('two codes of one supplier on one product: both, each naming the other', () => { const box = open([held('Q1', 'pan'), held('Q2', 'pan')]); expect(at(box, 'Q1')).toMatchObject({ heap: 'doubt', doubts: [{ of: 'double', codes: ['Q2'] }] }); expect(at(box, 'Q2').doubts).toEqual([{ of: 'double', codes: ['Q1'] }]) })
  it('one chosen by hand, where both sides say outright they are something else', () => { const box = open([]); take(box, [{ seller: 'Quay', code: 'Q3', row: 'pan' }]); expect(at(box, 'Q3')).toMatchObject({ heap: 'doubt', doubts: [{ of: 'differs', points: [expect.objectContaining({ of: 'model', theirs: ['P28'], ours: ['P24'] })] }] }) })
  it('hand-matched set, unit, pack, box and word-only model mismatches are flagged for review, never auto-unmatched', () => {
    const moreRows: Row[] = [
      ...ROWS,
      row('lamp2', 'goods', { name: 'Bộ 2 đèn tường đồng 30cm đen', brand: 'Kelda' }),
      row('ember', 'goods', { name: 'Kelda Emberton', brand: 'Kelda' }),
      row('unit-a', 'goods', { name: 'Kelda bulb', brand: 'Kelda', unit: 'cái' }),
      row('pack-a', 'goods', { name: 'Kelda bulb pack', brand: 'Kelda', pack: 2 }),
      row('box-a', 'goods', { name: 'Kelda frame 20x30 cm', brand: 'Kelda' }),
    ]
    const moreLines: SupplyLine[] = [
      { code: 'S1', name: 'Bộ 1 đèn tường đồng 30cm đen', brand: 'Kelda', left: 2 },
      { code: 'M1', name: 'Kelda Kilburn', brand: 'Kelda', left: 2 },
      { code: 'U1', name: 'Kelda bulb', brand: 'Kelda', unit: 'bộ', left: 2 },
      { code: 'P1', name: 'Kelda bulb pack', brand: 'Kelda', pack: 6, left: 2 },
      { code: 'B1', name: 'Kelda frame 40x60 cm', brand: 'Kelda', left: 2 },
    ]
    const moreGoods = {
      ...GOODS,
      fields: [...GOODS.fields, { id: 'unit', name: 'Unit', type: 'text' }, { id: 'pack', name: 'Pack', type: 'number' }],
      stock: { ...GOODS.stock!, unit: 'unit', pack: 'pack' },
    } as unknown as Table
    const box = new Box(memorySource(), { ...bare({ name: 'Shop', currency: 'EUR' }), table: [moreGoods, SELLERS], row: moreRows, supply: [list({ lines: moreLines })], pair: [] })
    const picks = [{ seller: 'Quay', code: 'S1', row: 'lamp2' }, { seller: 'Quay', code: 'M1', row: 'ember' }, { seller: 'Quay', code: 'U1', row: 'unit-a' }, { seller: 'Quay', code: 'P1', row: 'pack-a' }, { seller: 'Quay', code: 'B1', row: 'box-a' }]
    take(box, picks)
    const factOf = (code: string) => workOf(box, Date.now()).byKey.get(`Quay/${code}`)!
    expect(factOf('S1')).toMatchObject({ heap: 'doubt', held: { row: 'lamp2' }, doubts: [{ of: 'differs', points: [expect.objectContaining({ of: 'fact', fact: 'set' })] }] })
    expect(factOf('M1')).toMatchObject({ heap: 'doubt', held: { row: 'ember' }, doubts: [{ of: 'differs', points: [expect.objectContaining({ of: 'model' })] }] })
    expect(factOf('U1')).toMatchObject({ heap: 'doubt', held: { row: 'unit-a' }, doubts: [{ of: 'differs', points: [expect.objectContaining({ of: 'fact', fact: 'unit' })] }] })
    expect(factOf('P1')).toMatchObject({ heap: 'doubt', held: { row: 'pack-a' }, doubts: [{ of: 'differs', points: [expect.objectContaining({ of: 'fact', fact: 'pack' })] }] })
    expect(factOf('B1')).toMatchObject({ heap: 'doubt', held: { row: 'box-a' }, doubts: [{ of: 'differs', points: [expect.objectContaining({ of: 'fact', fact: 'box' })] }] })
    const kept = planBulkKeep(box, box.me, { items: picks.slice(0, 1) }); press(box, kept)
    expect(factOf('S1').heap).toBe('held')
    press(box, planBulkUndo(box, box.me, { batch: kept.result.batch }))
    expect(factOf('S1').heap).toBe('doubt')
  })
  it('a buying price that moved a lot since the match, until somebody says it is right', () => {
    const box = open([held('Q1', 'pan')], { changes: [{ id: 'c', at: NOW - 50 * HOUR, code: 'Q1', name: 'pan', what: 'price', was: 600, now: 900 }] }); expect(at(box, 'Q1')).toMatchObject({ heap: 'held', doubts: [{ of: 'price', was: 600, now: 900, by: 5000 }] })
    keep(box, { seller: 'Quay', code: 'Q1' }, 'pan'); expect(at(box, 'Q1').doubts).toBeUndefined()
  })
  it('what is in doubt is one number for everybody: a price that moved stands beside it, for who may see prices', () => {
    const box = open([held('Q1', 'pan'), held('Q3', 'jug')], { changes: [{ id: 'c', at: NOW - 50 * HOUR, code: 'Q1', name: 'pan', what: 'price', was: 600, now: 900 }] }), all = workOf(box, Date.now()), priced = withPrices(all)
    expect(priced.theirs.map((one) => one.heap)).toEqual(all.theirs.map((one) => one.heap)); expect(priced.theirs.filter((one) => one.heap === 'doubt').map((one) => one.code)).toEqual(['Q3']); expect([all, priced].map((work) => work.theirs.filter((one) => one.heap === 'held' && one.doubts).length)).toEqual([0, 1])
  })
  it('cream without its marks is a colour, not something that comes with it; a gift still is', () => {
    const lines = [{ code: 'K1', name: 'KELDA PAN P-24 KEM', brand: 'Kelda', model: 'P-24', left: 1 }, { code: 'K2', name: 'KELDA PAN P-24 TANG KEM VUNG', brand: 'Kelda', model: 'P-24', left: 1 }], box = open([held('K1', 'pan')], { lines }), other = open([held('K2', 'pan')], { lines })
    expect(reasons(box, 'K1')).toEqual([]); expect(at(other, 'K2').doubts).toEqual([{ of: 'differs', points: [expect.objectContaining({ why: 'apart' })] }])
  })
  it('a small move, or one from before the match, is no reason', () => { const change = { id: 'c', code: 'Q1', name: 'pan', what: 'price' as const, now: 900 }; expect(reasons(open([held('Q1', 'pan')], { changes: [{ ...change, at: NOW - 50 * HOUR, was: 800 }] }), 'Q1')).toEqual([]); expect(reasons(open([held('Q1', 'pan')], { changes: [{ ...change, at: NOW - 200 * HOUR, was: 300 }] }), 'Q1')).toEqual([]) })
  it('says nothing of a price to whoever may not see what things cost', () => {
    const box = open([held('Q1', 'pan')], { changes: [{ id: 'c', at: NOW - 50 * HOUR, code: 'Q1', name: 'pan', what: 'price', was: 600, now: 900 }] }); expect(reasons(box, 'Q1', false)).toEqual([])
    box.put('role', { ...draftOf(box, 'warehouse', false), id: 'w', order: 1, by: 'me', at: 1 }); box.put('person', { ...box.one('person', box.me)!, id: 'packer', access: 'member', roles: ['w'] }); expect(maySupply(new Box(memorySource(), { ...bare({ name: 'Shop', currency: 'EUR' }, { id: 'packer', name: 'packer' }), table: box.all('table'), row: box.all('row'), role: box.all('role'), person: box.all('person') })).money).toBe(false)
  })
})

describe('kept or parted, and back', () => {
  const Q = (code: string) => ({ seller: 'Quay', code, row: 'pan' })
  it('neither of two codes is kept while both stand; with one parted the other is clear, and back they are both in doubt', () => {
    const box = open([held('Q1', 'pan'), held('Q2', 'pan')]), no = planBulkKeep(box, box.me, { items: [Q('Q1'), Q('Q2')] }); expect(no.changes).toEqual([]); expect(no.result.items.map((one) => [one.why, one.by])).toEqual([['duplicate_target', 'Q2'], ['duplicate_target', 'Q1']])
    const part = planBulkRefuse(box, box.me, { items: [Q('Q1')], why: [], note: 'Parted' }); press(box, part); expect([standsAt(box.one('pair', pairId('Quay', 'Q1'))).held, at(box, 'Q2').heap]).toEqual([undefined, 'held'])
    press(box, planBulkUndo(box, box.me, { batch: part.result.batch })); expect([reasons(box, 'Q1'), reasons(box, 'Q2')]).toEqual([['double'], ['double']])
  })
  it('a yes is taken back as well, and the doubt is there again', () => { const box = open([held('Q3', 'pan')]); expect(at(box, 'Q3').heap).toBe('doubt'); const yes = planBulkKeep(box, box.me, { items: [Q('Q3')] }); press(box, yes); expect(at(box, 'Q3').heap).toBe('held'); press(box, planBulkUndo(box, box.me, { batch: yes.result.batch })); expect(at(box, 'Q3').heap).toBe('doubt') })
  it('is not put back over a code that was given the product since, and not after a week', () => {
    const box = open([held('Q3', 'pan')]), part = planBulkRefuse(box, box.me, { items: [Q('Q3')], why: [], note: 'Parted' }); press(box, part); vi.setSystemTime(NOW + HOUR); take(box, [Q('Q1')])
    const back = planBulkUndo(box, box.me, { batch: part.result.batch }); expect(back.changes).toEqual([]); expect(back.result.items).toEqual([expect.objectContaining({ why: 'conflict', by: 'Q1' })])
    const old = open([held('Q3', 'pan')]), gone = planBulkRefuse(old, old.me, { items: [Q('Q3')], why: [], note: 'Parted' }); press(old, gone); vi.setSystemTime(NOW + 9 * 24 * HOUR); expect(planBulkUndo(old, old.me, { batch: gone.result.batch }).result.undone).toBe(0)
  })
  it('one that was parted while the page stood open is not kept', () => { const box = open([held('Q3', 'jug')]); expect(planBulkKeep(box, box.me, { items: [Q('Q3')] }).result.items[0]!.why).toBe('not_matched') })
  it('blocks variant/fact mismatches (colour, size, pieces, model, kind, unit, pack) in bulk exact approve and lists bulk keep/part batches for 7-day undo', () => {
    expect(hasVariantMismatch([{ of: 'fact', fact: 'pieces', is: 'differs' }])).toBe(true)
    expect(hasVariantMismatch([{ of: 'fact', fact: 'colour', is: 'differs' }])).toBe(true)
    expect(hasVariantMismatch([{ of: 'fact', fact: 'unit', is: 'differs' }])).toBe(true)
    expect(hasVariantMismatch([{ of: 'fact', fact: 'pack', is: 'differs' }])).toBe(true)
    expect(hasVariantMismatch([{ of: 'brand', is: 'same' }])).toBe(false)
    const colourGoods = {
      ...GOODS,
      fields: [...GOODS.fields, { id: 'colour', name: 'Colour', type: 'text' }, { id: 'barcode', name: 'Barcode', type: 'text' }],
      sell: { ...GOODS.sell!, code: 'code' },
    } as unknown as Table
    const box = new Box(memorySource(), {
      ...bare({ name: 'Shop', currency: 'EUR' }),
      table: [colourGoods, SELLERS],
      row: [
        row('lamp-w', 'goods', { name: 'Bộ 2 đèn bàn Kelda trắng 30cm', code: '8930000000019', brand: 'Kelda', colour: 'trắng' }),
        row('Quay', 'sellers', { name: 'Quayside Trading' }),
      ],
      supply: [list({ lines: [{ code: 'C1', name: 'Bộ 1 đèn bàn Kelda đen 30cm', brand: 'Kelda', colour: 'đen', bars: '8930000000019', left: 5 }] })],
      pair: [],
    })
    const exact = planExactApprove(box, box.me, { seller: 'Quay', dryRun: true })
    expect(exact.result.count).toBe(0)
    const work = workOf(box, Date.now()), cand = work.byKey.get('Quay/C1')!
    const pts = pointsFor(work, cand, 'lamp-w')
    expect(pts.some((p) => p.is === 'differs' && p.of === 'fact' && (p.fact === 'set' || p.fact === 'colour')), JSON.stringify({ heap: cand.heap, found: cand.found, pts })).toBe(true)
    expect(hasVariantMismatch(pts)).toBe(true)
    const bulk = planBulkApprove(box, box.me, { items: [{ seller: 'Quay', code: 'C1', row: 'lamp-w', how: 'barcode' }] })
    expect(bulk.result.approved).toBe(0)
    expect(bulk.result.items[0]!.why).toBe('variant_mismatch')
    // Bulk keep/refuse batches appear in recentMatches for 7 days so undo remains reachable after toast dismissal.
    const dBox = open([held('Q1', 'pan'), held('Q3', 'jug')])
    const kept = planBulkKeep(dBox, dBox.me, { items: [{ seller: 'Quay', code: 'Q3', row: 'jug' }] }); expect(kept.result.kept).toBe(1); press(dBox, kept)
    expect(recentMatches(dBox, dBox.me, { scope: 'mine' }, NOW + HOUR).batches).toEqual(expect.arrayContaining([expect.objectContaining({ batch: kept.result.batch, kind: 'kept', count: 1 })]))
    const parted = planBulkRefuse(dBox, dBox.me, { items: [Q('Q1')], note: 'Wrong' }); expect(parted.result.refused).toBe(1); press(dBox, parted)
    expect(recentMatches(dBox, dBox.me, { scope: 'mine' }, NOW + HOUR).batches).toEqual(expect.arrayContaining([expect.objectContaining({ batch: parted.result.batch, kind: 'refused', count: 1 })]))
    expect(recentMatches(dBox, dBox.me, { scope: 'mine' }, NOW + 8 * 24 * HOUR).batches).toEqual([])
  })
})

describe('the server', () => {
  async function setup() {
    vi.useRealTimers(); const os = await openServer(undefined, { who: (req) => req.headers.get('user') }), { box } = os
    for (const one of [GOODS, SELLERS]) box.put('table', { ...one, by: 'ann' }); for (const one of ROWS) box.put('row', one); box.put('supply', list({ by: 'ann' })); for (const one of [held('Q1', 'pan'), held('Q2', 'pan'), held('Q3', 'jug')]) box.put('pair', { ...one, by: 'ann', at: Date.now(), steps: one.steps.map((step) => ({ ...step, by: 'ann', at: Date.now() - HOUR })) })
    box.put('role', { ...draftOf(box, 'warehouse', false), id: 'matcher', order: 1, by: 'ann', at: 1, tables: { goods: { sees: 'all' as const, change: true }, sellers: { sees: 'all' as const } } })
    box.patch('person', 'bob', { roles: ['matcher'] }); box.patch('person', 'cy', { roles: ['matcher'], exception: { rights: ['suppliers', 'tables.sellers.sees'], deny: ['goods.cost', 'goods.from'] } } as never); await box.settled()
    const post = (who: string, body: object) => os.fetch(new Request(`${AT}/api/modules/supply/matches`, { method: 'POST', headers: { user: who, origin: AT, 'content-type': 'application/json' }, body: JSON.stringify(body) })); return { os, box, post }
  }
  it('keeps, parts and puts back, and does not keep one of two', async () => {
    const { box, post } = await setup(), item = (code: string, to: string) => ({ seller: 'Quay', code, row: to }); expect(await (await post('bob', { action: 'keep', items: [item('Q3', 'jug'), item('Q1', 'pan')] })).json()).toMatchObject({ kept: 1, items: [{ ok: true }, { ok: false, why: 'duplicate_target', by: 'Q2' }] })
    const part = await (await post('bob', { action: 'refuse', items: [item('Q1', 'pan')], note: 'Parted' })).json() as { batch: string }; expect(standsAt(box.one('pair', pairId('Quay', 'Q1'))).held).toBeUndefined(); expect(await (await post('bob', { action: 'undo', batch: part.batch })).json()).toMatchObject({ undone: 1 }); expect(standsAt(box.one('pair', pairId('Quay', 'Q1'))).held?.row).toBe('pan')
  })
  it('does not name a supplier to whoever may not know them, though they change products', async () => {
    const { post } = await setup(); for (const body of [{ action: 'recent' }, { action: 'keep', items: [{ seller: 'Quay', code: 'Q1', row: 'pan' }] }, { action: 'refuse', items: [{ seller: 'Quay', code: 'Q1', row: 'pan' }], note: 'x' }]) { const answer = await post('cy', body); expect(answer.status).toBe(403); expect(await answer.text()).not.toMatch(/Q2|Quayside/) }
    expect((await post('bob', { action: 'recent' })).status).toBe(200)
  })
  it('nor lets a written change keep one of two behind the page', async () => {
    vi.useRealTimers(); const os = await openServer(), { box } = os; for (const one of [GOODS, SELLERS]) box.put('table', { ...one, by: 'ann' }); for (const one of ROWS) box.put('row', one); box.put('supply', list({ by: 'ann' })); for (const one of [held('Q1', 'pan'), held('Q2', 'pan'), held('Q3', 'jug')]) box.put('pair', { ...one, by: 'ann' }); await box.settled()
    const ann = await came(os, 'ann'), say = (code: string, to: string) => { const was = box.one('pair', pairId('Quay', code))!; return ann.put(edit('pair', was, { ...was, steps: [...was.steps, { id: `k-${code}`, to: 'kept', row: to, by: 'ann', at: Date.now() }] })) }
    expect((await say('Q1', 'pan')).status).not.toBe(200); expect((await say('Q3', 'jug')).status).toBe(200)
  })
})
