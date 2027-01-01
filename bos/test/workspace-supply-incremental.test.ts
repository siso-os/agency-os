// @vitest-environment jsdom
// Incremental supplier matching must stay strictly equivalent to a full re-run (same heaps, rows, how, scores, reasons, points, doubts)
// across single approve, bulk 50 approve, undo, refuse with taught chips, keep, and product creation — while cutting warm/incremental latency.
import { describe, expect, it } from 'vitest'
import { performance } from 'node:perf_hooks'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Held, Pair, Row, Supply, SupplyLine, Table } from '../workspace/src/base/model.ts'
import { applyMatchChanges, planBulkApprove, planBulkKeep, planBulkRefuse, planBulkUndo } from '../workspace/src/supply/bulk.ts'
import { planMake, runMake } from '../workspace/src/supply/make.ts'
import { indexOf, knownOf } from '../workspace/src/supply/match/search.ts'
import { oursOf, sortOut, workOf, type Their, type Work } from '../workspace/src/supply/work.ts'
import { supplierWorkFor } from '../workspace/src/server/requests.ts'
import type { ServerHere } from '../workspace/src/base/server-kind.ts'
import { draftOf } from '../workspace/src/roles/ready.ts'

const NOW = new Date('2027-01-01T10:00:00Z').getTime()

function ean13(i: number): string {
  const body = `893000${String(i).padStart(6, '0')}`
  let sum = 0
  for (let k = 0; k < 12; k++) sum += Number(body[k]) * (k % 2 === 0 ? 1 : 3)
  return body + String((10 - (sum % 10)) % 10)
}

function makeShop(productCount = 2000, brandCount = 183): Held {
  const empty = bare({ name: 'Test Lighting', lang: 'vi', currency: 'VND', zone: 'Asia/Ho_Chi_Minh' }, { id: 'owner', name: 'Owner' })
  const goodsTable: Table = {
    id: 'goods', name: 'Sản phẩm', one: 'Sản phẩm', icon: 'Package', order: 0,
    fields: [
      { id: 'f-name', name: 'Tên sản phẩm', type: 'text' },
      { id: 'f-code', name: 'SKU', type: 'text' },
      { id: 'f-bar', name: 'Mã vạch', type: 'text' },
      { id: 'f-model', name: 'Mã model', type: 'text' },
      { id: 'f-group', name: 'Nhóm hàng', type: 'text' },
      { id: 'f-kind', name: 'Danh mục chi tiết', type: 'text' },
      { id: 'f-brand', name: 'Thương hiệu', type: 'text' },
      { id: 'f-unit', name: 'Đơn vị', type: 'text' },
      { id: 'f-price', name: 'Giá bán', type: 'money', currency: 'VND' },
      { id: 'f-cost', name: 'Giá vốn', type: 'money', currency: 'VND' },
      { id: 'f-qty', name: 'Tồn kho', type: 'number' },
    ],
    stock: { field: 'f-qty', cost: 'f-cost', moves: [] },
    sell: { price: 'f-price', code: 'f-code', group: 'f-group', brand: 'f-brand', facts: ['f-kind', 'f-bar', 'f-model', 'f-unit'] },
    views: [], by: 'owner', at: NOW,
  }
  const suppliersTable: Table = {
    id: 'suppliers', name: 'Nhà cung cấp', one: 'Nhà cung cấp', icon: 'Truck', order: 1,
    fields: [{ id: 's-name', name: 'Tên nhà cung cấp', type: 'text' }],
    views: [], by: 'owner', at: NOW,
  }
  const groups: Array<[string, string]> = [['Đèn', 'Đèn trần'], ['Đèn', 'Đèn bàn'], ['Đèn', 'Đèn tường'], ['Đèn', 'Đèn thả'], ['Nội thất', 'Bàn gỗ'], ['Phụ kiện', 'Phụ kiện LED']]
  const brands = Array.from({ length: brandCount }, (_, i) => `Hãng ${String(i + 1).padStart(3, '0')}`)
  const goodsRows: Row[] = Array.from({ length: productCount }, (_, i) => {
    const [grp, kind] = groups[i % groups.length]!
    const brand = brands[i % brands.length]!
    const price = 250_000 + (i % 80) * 50_000
    return {
      id: `p-${String(i).padStart(4, '0')}`, table: 'goods', order: i,
      values: {
        'f-name': `${kind} ${brand} mẫu ${String(i).padStart(4, '0')}`,
        'f-code': `SKU-${String(i).padStart(4, '0')}`,
        'f-bar': ean13(i),
        'f-model': `MD-${String(i).padStart(4, '0')}`,
        'f-group': grp, 'f-kind': kind, 'f-brand': brand, 'f-unit': 'Cái',
        'f-price': price, 'f-cost': Math.round(price * 0.55), 'f-qty': (i % 12) + 1,
      },
      by: 'owner', at: NOW, made: NOW,
    }
  })
  const supplierRows: Row[] = Array.from({ length: 5 }, (_, i) => ({
    id: `sup-${i}`, table: 'suppliers', order: i, values: { 's-name': `NCC ${i}` }, by: 'owner', at: NOW, made: NOW,
  }))
  const buckets: SupplyLine[][] = [[], [], [], [], []]
  const pairs: Pair[] = []
  const sureCount = Math.min(1150, productCount)
  const lookCount = productCount >= 2000 ? 1000 : Math.floor(productCount / 2)
  const noneCount = productCount >= 2000 ? 1650 : productCount
  const doubtCount = productCount >= 2000 ? 200 : 0
  // 1150 sure (put ~700 on sup-0 to mimic the shop's biggest file of ~3,975 lines!)
  for (let i = 0; i < sureCount; i++) {
    const p = goodsRows[i]!
    buckets[i < 700 ? 0 : i % 5]!.push({
      code: `NCC-S-${String(i).padStart(4, '0')}`, name: String(p.values['f-name']), bars: String(p.values['f-bar']),
      model: String(p.values['f-model']), brand: String(p.values['f-brand']), group: String(p.values['f-group']),
      left: 5 + (i % 10), price: Number(p.values['f-cost']), sell: Number(p.values['f-price']), has: true,
    })
  }
  for (let i = 0; i < lookCount; i++) {
    const p = goodsRows[(productCount >= 2000 ? 1000 : 0) + i]!
    buckets[0]!.push({
      code: `NCC-L-${String(i).padStart(4, '0')}`, name: `${String(p.values['f-name'])} v2`,
      brand: String(p.values['f-brand']), group: String(p.values['f-group']), left: 4, price: Number(p.values['f-cost']), has: true,
    })
  }
  for (let i = 0; i < noneCount; i++) {
    const [grp, kind] = groups[i % groups.length]!
    const brand = brands[i % brands.length]!
    buckets[i < 1200 ? 0 : i % 5]!.push({
      code: `NCC-N-${String(i).padStart(4, '0')}`, name: `${kind} Mới ${brand} #${i}`,
      brand, group: grp, left: 3, price: 300_000, has: true,
    })
  }
  for (let i = 0; i < doubtCount; i++) {
    const p = goodsRows[(productCount >= 2000 ? 500 : 0) + i]!
    const sIdx = i < 100 ? 0 : i % 5
    const code = `NCC-D-${String(i).padStart(4, '0')}`
    buckets[sIdx]!.push({
      code, name: `${String(p.values['f-name'])} màu khác`, brand: String(p.values['f-brand']),
      group: String(p.values['f-group']), colour: 'Vàng đậm', left: 2, price: Math.round(Number(p.values['f-cost']) * 1.4), has: true,
    })
    pairs.push({ id: `pair-d-${i}`, seller: `sup-${sIdx}`, code, steps: [{ id: `ps-d-${i}`, to: 'held', row: p.id, by: 'owner', at: NOW - 86_400_000, how: 'hand' }], by: 'owner', at: NOW - 86_400_000 })
  }
  const supplies: Supply[] = buckets.map((lines, s) => ({
    id: `list-${s}`, seller: `sup-${s}`, name: `Sheet ${s}`, way: 'link', currency: 'VND', prices: false,
    lines, read: NOW - 1800_000, reads: [{ id: `r-${s}`, at: NOW - 1800_000, by: 'owner', many: lines.length }],
    changes: [], by: 'owner', at: NOW - 1800_000,
  }))
  return { ...empty, table: [goodsTable, suppliersTable], row: [...goodsRows, ...supplierRows], supply: supplies, pair: pairs } as unknown as Held
}

function snap(work: Work): string[] {
  return [...work.theirs]
    .sort((a, z) => a.key.localeCompare(z.key))
    .map((one: Their) => JSON.stringify([one.key, one.heap, one.held?.row ?? null, one.held?.kept ?? false, one.found?.row ?? null, one.found?.how ?? null, one.found?.score ?? null, one.found?.reason ?? null, one.doubts ?? null, one.gone ?? false]))
}

function fullRecompute(box: Box, now: number): string[] {
  const ours = oursOf(box), lists = box.all('supply')
  const brands = [...new Set(lists.flatMap((one) => (one.off ? [] : one.lines.flatMap((l) => l.brand ?? []))))].sort()
  const viet = box.one('house', 'house')?.lang === 'vi'
  const index = indexOf(ours, knownOf(ours, brands, { groups: [...new Set(ours.map((one) => one.group ?? '').filter(Boolean))], viet }))
  const bySeller = new Map<string, { lists: Supply[]; pairs: Pair[] }>()
  for (const one of lists) { const s = bySeller.get(one.seller) ?? { lists: [], pairs: [] }; s.lists.push(one); bySeller.set(one.seller, s) }
  for (const one of box.all('pair')) bySeller.get(one.seller)?.pairs.push(one)
  const theirs: Their[] = []
  for (const [seller, one] of bySeller) theirs.push(...sortOut(index, seller, `NCC ${seller.slice(4)}`, one.lists, one.pairs, now))
  return snap({ theirs, byKey: new Map(), byRow: new Map(), sellers: [], index })
}

describe('supply incremental matching equivalence & speed', () => {
  it('matches full re-run exactly after approve, bulk 50, undo, refuse (with taught chip), keep, and product create', () => {
    const box = new Box(memorySource(), makeShop())
    let t = performance.now()
    const w0 = workOf(box, NOW)
    const coldMs = performance.now() - t

    t = performance.now()
    const wWarm = workOf(box, NOW)
    const warmMs = performance.now() - t

    // 1. Single approve on the big supplier (sup-0)
    const one = wWarm.theirs.find((x) => x.seller === 'sup-0' && x.heap === 'sure')!
    t = performance.now()
    const a1 = planBulkApprove(box, 'owner', { items: [{ seller: one.seller, code: one.code, row: one.found!.row, how: one.found!.how, score: one.found!.score }] }, NOW)
    applyMatchChanges(box, a1.changes)
    const w1 = workOf(box, NOW)
    const oneApproveMs = performance.now() - t
    expect(snap(w1)).toEqual(fullRecompute(box, NOW))

    // 2. Bulk approve 50 on sup-0
    const fifty = w1.theirs.filter((x) => x.seller === 'sup-0' && x.heap === 'sure').slice(0, 50)
    t = performance.now()
    const a50 = planBulkApprove(box, 'owner', { items: fifty.map((x) => ({ seller: x.seller, code: x.code, row: x.found!.row, how: x.found!.how, score: x.found!.score })) }, NOW)
    applyMatchChanges(box, a50.changes)
    const w2 = workOf(box, NOW)
    const bulk50Ms = performance.now() - t
    expect(snap(w2)).toEqual(fullRecompute(box, NOW))

    // 3. Undo the batch of 50 (frees 50 taken rows!)
    t = performance.now()
    const u50 = planBulkUndo(box, 'owner', { batch: a50.result.batch }, NOW)
    applyMatchChanges(box, u50.changes)
    const w3 = workOf(box, NOW)
    const undo50Ms = performance.now() - t
    expect(snap(w3)).toEqual(fullRecompute(box, NOW))

    // 4. Refuse with taught chip on sup-0 (changes taught families!)
    const look = w3.theirs.find((x) => x.seller === 'sup-0' && x.heap === 'look')!
    t = performance.now()
    const r1 = planBulkRefuse(box, 'owner', { items: [{ seller: look.seller, code: look.code, row: look.found!.row }], why: ['colour'] }, NOW)
    applyMatchChanges(box, r1.changes)
    const w4 = workOf(box, NOW)
    const refuseMs = performance.now() - t
    expect(snap(w4)).toEqual(fullRecompute(box, NOW))

    // 5. Keep on a doubt match
    const doubt = w4.theirs.find((x) => x.seller === 'sup-0' && x.heap === 'doubt' && !x.gone)!
    if (doubt) {
      const k1 = planBulkKeep(box, 'owner', { items: [{ seller: doubt.seller, code: doubt.code, row: doubt.held!.row }] }, NOW)
      applyMatchChanges(box, k1.changes)
      expect(snap(workOf(box, NOW))).toEqual(fullRecompute(box, NOW))
    }

    // 6. Create 1 product from sup-0 none line
    const none = w4.theirs.find((x) => x.seller === 'sup-0' && x.heap === 'none')!
    t = performance.now()
    const pm = planMake(box, [none], w4.theirs)
    const planMs = performance.now() - t
    const tRun = performance.now()
    const made = runMake(box, pm, w4.theirs, { colour: 'Màu', family: 'Dòng' })
    const runMs = performance.now() - tRun
    const tWork = performance.now()
    const w5 = workOf(box, NOW)
    const workMs = performance.now() - tWork
    const makeMs = performance.now() - t
    expect(made.length).toBe(1)
    expect(snap(w5)).toEqual(fullRecompute(box, NOW))

    console.log(JSON.stringify({ coldMs: Math.round(coldMs), warmMs: Math.round(warmMs), oneApproveMs: Math.round(oneApproveMs), bulk50Ms: Math.round(bulk50Ms), undo50Ms: Math.round(undo50Ms), refuseMs: Math.round(refuseMs), makeMs: Math.round(makeMs), planMs: Math.round(planMs), runMs: Math.round(runMs), workMs: Math.round(workMs), sup0Lines: w0.theirs.filter((x) => x.seller === 'sup-0').length }))
    expect(oneApproveMs).toBeLessThan(500)
    expect(bulk50Ms).toBeLessThan(500)
    expect(refuseMs).toBeLessThan(500)
    expect(undo50Ms).toBeLessThan(500)
    expect(makeMs).toBeLessThan(500)
  })

  it('keeps equivalence through forty approvals, refusals and undos in any order, over names that are nearly alike', () => {
    let seed = 20270101
    const any = (n: number) => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return (seed >>> 8) % n }
    const box = new Box(memorySource(), makeShop(80, 5)), batches: string[] = []
    let work = workOf(box, NOW)
    for (let step = 0; step < 40; step++) {
      const free = work.theirs.filter((x) => !x.held && x.found), some = Array.from({ length: 1 + any(6) }, () => free[any(free.length)]!).filter((x, i, all) => all.indexOf(x) === i), act = any(3)
      if (act === 0 || !batches.length) {
        const rows = new Set<string>(), items = some.filter((x) => !rows.has(x.found!.row) && rows.add(x.found!.row)).map((x) => ({ seller: x.seller, code: x.code, row: x.found!.row, how: x.found!.how, score: x.found!.score }))
        const plan = planBulkApprove(box, 'owner', { items }, NOW + step); applyMatchChanges(box, plan.changes); if (plan.changes.length) batches.push(plan.result.batch)
      } else if (act === 1) {
        applyMatchChanges(box, planBulkRefuse(box, 'owner', { items: some.map((x) => ({ seller: x.seller, code: x.code, row: x.found!.row })), ...(any(2) ? { why: ['colour', 'size', 'model'].slice(any(3)).slice(0, 1) as never } : {}) }, NOW + step).changes)
      } else applyMatchChanges(box, planBulkUndo(box, 'owner', { batch: batches.splice(any(batches.length), 1)[0]! }, NOW + step).changes)
      work = workOf(box, NOW)
      expect(snap(work), `step ${step}, action ${act}`).toEqual(fullRecompute(box, NOW))
    }
  })

  it('keeps equivalence when adding a product with an existing brand or a brand-new brand', () => {
    const held = makeShop(60, 10)
    const box = new Box(memorySource(), held)
    const w0 = workOf(box, NOW)
    // Add a product with a known brand and no pair yet — must match candidate lines immediately.
    const existingLine = w0.theirs.find((x) => x.seller === 'sup-0' && x.heap === 'none')!
    const pm1 = planMake(box, [existingLine], w0.theirs)
    runMake(box, pm1, w0.theirs, { colour: 'Màu', family: 'Dòng' })
    const w1 = workOf(box, NOW)
    expect(snap(w1)).toEqual(fullRecompute(box, NOW))
    // Add a product with a brand not seen before — must fall back to full rebuild cleanly.
    const row = box.all('row').find((r) => r.table === 'goods')!
    box.put('row', { ...row, id: 'p-new-brand', order: 9999, values: { ...row.values, 'f-name': 'Đèn thả Hãng Lạ 9999', 'f-code': 'SKU-NEWB', 'f-bar': ean13(9999), 'f-model': 'MD-NEWB', 'f-brand': 'Hãng Lạ Mới' } })
    const w2 = workOf(box, NOW)
    expect(snap(w2)).toEqual(fullRecompute(box, NOW))
  })

  it('keeps equivalence when taking one of two rows sharing a supplier code', () => {
    const held = makeShop(40, 10)
    // Duplicate SKU-0005 onto a second row so only(...) shrinks when one row is taken.
    const rows = held.row ?? []
    const dup = { ...rows.find((r) => r.id === 'p-0005')!, id: 'p-0005-b', order: 999 }
    const box = new Box(memorySource(), { ...held, row: [...rows, dup] } as Held)
    const w0 = workOf(box, NOW)
    const list0 = box.one('supply', 'list-0')!
    box.put('supply', { ...list0, lines: [...list0.lines, { code: 'SKU-0005', name: 'Đèn trùng mã SKU', left: 3, price: 100_000, has: true }] })
    const w1 = workOf(box, NOW)
    expect(snap(w1)).toEqual(fullRecompute(box, NOW))
    const take = planBulkApprove(box, 'owner', { items: [{ seller: 'sup-0', code: 'NCC-S-0005', row: 'p-0005', how: 'hand' }] }, NOW)
    applyMatchChanges(box, take.changes)
    const w2 = workOf(box, NOW)
    expect(snap(w2)).toEqual(fullRecompute(box, NOW))
    expect(w0.theirs.length).toBeGreaterThan(0)
  })

  it('isolates cached supplierWorkFor across owner and restricted callers', () => {
    const held = makeShop(20, 5)
    const box = new Box(memorySource(), held)
    const role = { ...draftOf(box, 'warehouse', false), id: 'r-sales', order: 0, by: 'owner', at: NOW }
    const seller = { id: 'seller-1', name: 'Seller', role: 'Seller', team: '', email: 'seller@shop.test', access: 'member' as const, roles: ['r-sales'], at: NOW, by: 'owner' }
    box.put('role', role)
    box.put('person', seller)
    const here: ServerHere = { one: box.one.bind(box), all: box.all.bind(box) }
    const ownerW = supplierWorkFor(box, 'owner', false, NOW)
    const sellerW = supplierWorkFor(box, 'seller-1', false, NOW)
    expect(ownerW.theirs.some((t) => t.line.price !== undefined)).toBe(true)
    expect(sellerW.theirs.some((t) => t.line.price !== undefined)).toBe(false)
    const one = ownerW.theirs.find((t) => t.seller === 'sup-0' && t.heap === 'sure')!
    const a1 = planBulkApprove(here, 'owner', { items: [{ seller: one.seller, code: one.code, row: one.found!.row, how: one.found!.how, score: one.found!.score }] }, NOW, ownerW)
    applyMatchChanges(box, a1.changes)
    const ownerW2 = supplierWorkFor(box, 'owner', false, NOW)
    const freshW2 = workOf(box, NOW)
    const afterOne = ownerW2.byKey.get(one.key)!
    expect(afterOne.held?.row).toBe(one.found!.row)
    expect(afterOne.heap).toBe(freshW2.byKey.get(one.key)!.heap)
    expect(sellerW.byKey.get(one.key)?.line.price).toBeUndefined()
  })
})
