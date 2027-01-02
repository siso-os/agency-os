// @vitest-environment jsdom
// Wave 7C Bucket A3 — Star-Flag (⭐) Doubtful Supplier-Line Auto-Classification Learning Queue.
// Synthetic generic fixtures only (North Supply, East Wholesale, Desk Lamp, Cotton Shirt, Đèn bàn, Áo thun).
import { act, createElement as h, type ReactElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { ToastProvider, setLocale } from '@siso-blocks/ui'
import { bare } from '../workspace/src/bare.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Person, Role, Row, Supply, Table } from '../workspace/src/base/model.ts'
import { draftOf } from '../workspace/src/roles/ready.ts'
import { cellsOf } from '../workspace/src/sheets-in/bring.ts'
import { addList, renewList } from '../workspace/src/supply/lists.ts'
import { readList, readSheet, type List } from '../workspace/src/supply/read.ts'
import { plainly, writes } from '../workspace/src/supply/server.ts'
import {
  canManageStarQueue,
  canSeeStarCosts,
  classifySupplierLines,
  classifySupply,
  createStarRule,
  detectLineFlags,
  evaluatePriceOutlier,
  formatBps,
  isValidDecision,
  normalizePattern,
  redactSupplyStar,
  resolveStarItem,
  revokeStarRule,
  revokeStarRuleInBox,
  starQueueOf,
  toMinorBigInt,
  undoStarResolutionInBox,
} from '../workspace/src/supply/star-queue.ts'
import { StarQueueView } from '../workspace/src/supply/star-queue-view.tsx'
import SupplyPage from '../workspace/src/supply/supply.tsx'
import { letIn } from './supply-fixture.ts'

Object.assign(globalThis, {
  IS_REACT_ACT_ENVIRONMENT: true,
  matchMedia: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  }),
  ResizeObserver: class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
})

const BASE_TABLE = { by: 'me', at: 0, views: [], icon: 'Table2' }
const GOODS = {
  ...BASE_TABLE,
  id: 'goods',
  name: 'Goods',
  one: 'Item',
  order: 1,
  fields: [
    { id: 'name', name: 'Name', type: 'text' },
    { id: 'here', name: 'In stock', type: 'number' },
    { id: 'price', name: 'Price', type: 'money', currency: 'VND' },
    { id: 'cost', name: 'Cost', type: 'money', currency: 'VND' },
    { id: 'code', name: 'Code', type: 'text' },
    { id: 'from', name: 'From', type: 'link', to: 'sellers' },
  ],
  sell: { price: 'price', code: 'code' },
  stock: { field: 'here', from: 'from', cost: 'cost', moves: [] },
} as unknown as Table
const SELLERS = {
  ...BASE_TABLE,
  id: 'sellers',
  name: 'Suppliers',
  one: 'Supplier',
  order: 2,
  fields: [{ id: 'name', name: 'Name', type: 'text' }],
} as unknown as Table

const row = (id: string, table: string, values: Row['values']): Row => ({
  id,
  table,
  order: 1,
  values: { name: id, ...values },
  by: 'me',
  at: 1,
  made: 1,
})

function makeBox(lang: 'en' | 'vi' = 'en', currency = 'VND'): Box {
  setLocale(lang)
  const held = bare({ name: 'Demo Store', currency })
  return new Box(memorySource(), {
    ...held,
    house: [{ ...held.house![0]!, lang }],
    table: [GOODS, SELLERS],
    row: [
      row('north', 'sellers', { name: 'North Supply' }),
      row('east', 'sellers', { name: 'East Wholesale' }),
    ],
  })
}

function addPerson(box: Box, id: string, part: Partial<Person> = {}): Person {
  const base = box.one('person', 'me')!
  return box.put('person', {
    ...base,
    id,
    name: id,
    access: 'member',
    roles: [],
    ...part,
  } as Person)
}

function parseTsv(head: string, lines: string[], currency = 'VND'): List {
  return readList([{ name: 'Sheet', cells: cellsOf([head, ...lines].join('\n')) }], { currency }) as List
}

function bringList(box: Box, seller: string, name: string, head: string, lines: string[], currency = 'VND'): Supply {
  const added = addList(box, { name, seller, way: 'file' }, parseTsv(head, lines, currency))
  return box.put('supply', letIn(added))
}

let root: Root | undefined
beforeEach(() => { setLocale('en') })
afterEach(async () => {
  if (root) {
    await act(async () => root!.unmount())
    root = undefined
  }
  document.body.replaceChildren()
  setLocale('en')
})

async function renderView(box: Box, el: ReactElement) {
  const host = document.body.appendChild(document.createElement('div'))
  root = createRoot(host)
  await act(async () => {
    root!.render(h(BoxContext, { value: box }, h(ToastProvider, null, el)))
  })
  return host
}

describe('Bucket A3: all 5 deterministic doubt reason codes', () => {
  it('flags unreadable_colour on unrecognized or ambiguous colour tokens, passes clean colours', () => {
    const res = classifySupplierLines({
      supplier: 'north',
      currency: 'VND',
      lines: [
        { code: 'DL-01', name: 'Desk Lamp', colour: 'Màu mã 07B', price: 150_000 },
        { code: 'DL-02', name: 'Desk Lamp', colour: 'Đen + trắng', price: 150_000 },
        { code: 'DL-03', name: 'Desk Lamp', colour: 'Đen / C09', price: 150_000 },
        { code: 'DL-04', name: 'Desk Lamp', colour: 'Đen', price: 150_000 },
        { code: 'DL-05', name: 'Cotton Shirt', colour: 'Blue', price: 120_000 },
      ],
    })
    expect(res.items[0]!.starred).toBe(true)
    expect(res.items[0]!.flags.map((f) => f.reason)).toEqual(['unreadable_colour'])
    expect(res.items[1]!.flags.map((f) => f.reason)).toEqual(['unreadable_colour'])
    expect(res.items[2]!.flags.map((f) => f.reason)).toEqual(['unreadable_colour'])
    expect(res.items[3]!.starred).toBe(false)
    expect(res.items[4]!.starred).toBe(false)
  })

  it('flags ambiguous_bundle on combos, multi-item kits, multi-model rows, and multi-SKU codes', () => {
    const res = classifySupplierLines({
      supplier: 'north',
      currency: 'VND',
      lines: [
        { code: 'B-01', name: 'Combo Desk Lamp + LED Bulb', price: 250_000 },
        { code: 'B-02', name: 'Bộ 3 áo thun + túi vải', price: 320_000 },
        { code: 'B-03', name: 'Desk Lamp', model: 'DL-100 / DL-200', price: 180_000 },
        { code: 'DL100+DL200', name: 'Desk Lamp', price: 180_000 },
        { code: 'B-04', name: 'Set 2 Đèn bàn (đen/trắng)', price: 300_000 },
        { code: 'S-01', name: 'Desk Lamp', model: 'DL-100', price: 150_000 },
      ],
    })
    expect(res.items.slice(0, 5).map((one) => one.flags.map((f) => f.reason))).toEqual([
      ['ambiguous_bundle'],
      ['ambiguous_bundle'],
      ['ambiguous_bundle'],
      ['ambiguous_bundle'],
      ['ambiguous_bundle'],
    ])
    expect(res.items[5]!.starred).toBe(false)
  })

  it('flags unit_mismatch on bulk-without-pack, single-with-pack, name-contradiction, and unknown units', () => {
    const res = classifySupplierLines({
      supplier: 'north',
      currency: 'VND',
      lines: [
        { code: 'U-01', name: 'Desk Lamp', unit: 'Thùng', price: 1_200_000 },
        { code: 'U-02', name: 'Cotton Shirt', unit: 'Carton', pack: 1, price: 800_000 },
        { code: 'U-03', name: 'Desk Lamp', unit: 'Cái', pack: 12, price: 150_000 },
        { code: 'U-04', name: 'Cotton Shirt (box of 12)', unit: 'piece', price: 900_000 },
        { code: 'U-05', name: 'Desk Lamp', unit: 'UOM-X9', price: 150_000 },
        { code: 'U-06', name: 'Desk Lamp', unit: 'Thùng', pack: 12, price: 1_200_000 },
        { code: 'U-07', name: 'Cotton Shirt', unit: 'Cái', pack: 1, price: 90_000 },
      ],
    })
    expect(res.items.slice(0, 5).every((one) => one.flags.some((f) => f.reason === 'unit_mismatch'))).toBe(true)
    expect(res.items[5]!.starred).toBe(false)
    expect(res.items[6]!.starred).toBe(false)
  })

  it('flags price_outlier using strict BigInt integer basis-point arithmetic with zero float drift', () => {
    // Exact boundary: 3000 bps (30.00%) is NOT strictly over limit; 1 minor unit above IS an outlier!
    expect(evaluatePriceOutlier(100_000n, 130_000n, 3000n)).toEqual({
      isOutlier: false,
      priorMinor: 100_000n,
      incomingMinor: 130_000n,
      deltaBps: 3000n,
      thresholdBps: 3000n,
    })
    expect(evaluatePriceOutlier(100_000n, 130_001n, 3000n)).toEqual({
      isOutlier: true,
      priorMinor: 100_000n,
      incomingMinor: 130_001n,
      deltaBps: 3001n,
      thresholdBps: 3000n,
    })
    // Downward plunge
    expect(evaluatePriceOutlier(100_000n, 50_000n, 3000n)).toMatchObject({
      isOutlier: true,
      deltaBps: -5000n,
    })
    // Huge VND numbers with 1 VND precision
    expect(evaluatePriceOutlier(500_000_000n, 650_000_001n, 3000n)).toMatchObject({
      isOutlier: true,
      deltaBps: 3001n,
    })
    expect(formatBps(3500n)).toBe('+35%')
    expect(formatBps(-5000n)).toBe('−50%')
    expect(formatBps(3001n)).toBe('+30.01%')

    // End-to-end line classification vs prior supplier lines
    const res = classifySupplierLines({
      supplier: 'north',
      currency: 'VND',
      priorLines: [
        { code: 'DL-10', price: 100_000, currency: 'VND' },
        { code: 'CS-20', price: 200_000, currency: 'VND' },
        { code: 'FX-30', price: 100_000, currency: 'USD' },
      ],
      lines: [
        { code: 'DL-10', name: 'Desk Lamp', price: 150_000, currency: 'VND' },
        { code: 'CS-20', name: 'Cotton Shirt', price: 220_000, currency: 'VND' },
        { code: 'FX-30', name: 'Desk Lamp', price: 999_000, currency: 'VND' },
      ],
    })
    expect(res.items[0]!.starred).toBe(true)
    expect(res.items[0]!.flags[0]).toMatchObject({
      reason: 'price_outlier',
      detail: {
        priorMinor: '100000',
        incomingMinor: '150000',
        deltaBps: '5000',
        thresholdBps: '3000',
        currency: 'VND',
      },
    })
    expect(res.items[1]!.starred).toBe(false)
    // Different currency does not falsely compute same-currency bps jump
    expect(res.items[2]!.starred).toBe(false)
  })

  it('flags missing_code_or_name and NEVER silently drops malformed rows (planted-fault proof)', () => {
    // Direct classifier planted-fault check
    const direct = classifySupplierLines({
      supplier: 'north',
      currency: 'VND',
      lines: [
        { code: '', name: 'Desk Lamp', price: 150_000, row: 2 },
        { code: '---', name: 'Cotton Shirt', price: 120_000, row: 3 },
        { code: 'DL-99', name: '', price: 150_000, row: 4 },
        { code: 'DL-98', name: '12345', price: 150_000, row: 5 },
        { code: 'N/A', name: '???', price: 90_000, row: 6, raw: 'N/A · ??? · 90000' },
        { code: 'DL-OK', name: 'Desk Lamp', price: 150_000, row: 7 },
      ],
    })
    // Every single non-blank row is preserved (6 in -> 6 out), and all 5 malformed rows carry ⭐ + missing_code_or_name
    expect(direct.items).toHaveLength(6)
    expect(direct.starred).toHaveLength(5)
    expect(direct.starred.every((one) => one.flags.some((f) => f.reason === 'missing_code_or_name'))).toBe(true)
    expect(direct.countsByReason.missing_code_or_name).toBe(5)

    // Planted float money fails closed (never silently rounded into integer minor units)
    expect(toMinorBigInt(123.45)).toBeNull()
    expect(toMinorBigInt(-100)).toBeNull()
    expect(toMinorBigInt(Number.NaN)).toBeNull()
    expect(isValidDecision('price_outlier', { kind: 'accept_price', acceptedPrice: 123.45 })).toBe(false)
    expect(isValidDecision('price_outlier', { kind: 'accept_price', acceptedPrice: 150_000 })).toBe(true)

    // Sheet ingestion planted-fault check: readSheet -> addList -> starQueueOf NEVER drops malformed rows!
    const parsed = readSheet(
      {
        cells: [
          ['Code', 'Name', 'Colour', 'Trade price'],
          ['DL-01', 'Đèn bàn', 'Đen', '150000'],
          ['', 'Áo thun cổ tròn', 'Trắng', '120000'], // missing code!
          ['DL-02', '', 'Đen', '180000'], // missing name!
        ],
      },
      { currency: 'VND' },
    ) as List
    expect(parsed.lines).toHaveLength(2) // existing readSheet contract preserved
    expect(parsed.malformed).toHaveLength(2) // both missing-code and missing-name preserved!

    const box = makeBox('vi')
    const added = addList(box, { name: 'Bảng giá tháng 1', seller: 'north', way: 'file' }, parsed)
    box.put('supply', letIn(added))
    const queue = starQueueOf(box)
    expect(queue.starred).toHaveLength(2)
    expect(queue.starred.map((one) => one.flags[0]!.reason)).toEqual(['missing_code_or_name', 'missing_code_or_name'])
    expect(queue.starred.some((one) => one.name === 'Áo thun cổ tròn')).toBe(true)
    expect(queue.starred.some((one) => one.code === 'DL-02')).toBe(true)
  })
})

describe('Bucket A3: canonical folding, rule learning, auto-clearing, revocation, and cross-supplier isolation', () => {
  it('normalizes Vietnamese diacritics & NFC/NFD identically via base/fold.ts and auto-clears next imports', () => {
    const nfc = 'Màu Cổ Điển 07'
    const nfd = nfc.normalize('NFD')
    expect(normalizePattern(nfc)).toBe('mau co dien 07')
    expect(normalizePattern(nfd)).toBe('mau co dien 07')
    expect(normalizePattern('  MAU   CO   DIEN   07  ')).toBe('mau co dien 07')

    const rule = createStarRule({
      id: 'rule-colour-1',
      supplier: 'north',
      reason: 'unreadable_colour',
      pattern: nfd,
      raw: nfc,
      decision: { kind: 'map_colour', colour: 'Đỏ' },
      who: 'me',
      at: 1_700_000_000_000,
    })
    expect(rule.pattern.folded).toBe('mau co dien 07')

    // Next import from SAME supplier with unaccented / differently cased colour auto-clears ⭐ and records resolvedByRuleId!
    const nextImport = classifySupplierLines({
      supplier: 'north',
      currency: 'VND',
      rules: [rule],
      lines: [
        { code: 'DL-10', name: 'Đèn bàn', colour: 'mau co dien 07', price: 150_000 },
        { code: 'CS-11', name: 'Áo thun', colour: nfc, price: 120_000 },
      ],
    })
    expect(nextImport.starred).toHaveLength(0)
    expect(nextImport.resolved).toHaveLength(2)
    expect(nextImport.items[0]).toMatchObject({
      starred: false,
      resolvedByRuleId: 'rule-colour-1',
      effective: { colour: 'Đỏ' },
    })
    expect(nextImport.items[1]).toMatchObject({
      starred: false,
      resolvedByRuleId: 'rule-colour-1',
      effective: { colour: 'Đỏ' },
    })

    // Revoking the rule immediately brings ⭐ back while preserving audit metadata!
    const revokedRules = revokeStarRule([rule], 'rule-colour-1', { by: 'me', at: 1_700_000_005_000, note: 'Supplier changed colour code' })
    expect(revokedRules[0]!.undo).toEqual({ by: 'me', at: 1_700_000_005_000, note: 'Supplier changed colour code' })
    const afterRevoke = classifySupplierLines({
      supplier: 'north',
      currency: 'VND',
      rules: revokedRules,
      lines: [{ code: 'DL-10', name: 'Đèn bàn', colour: 'mau co dien 07', price: 150_000 }],
    })
    expect(afterRevoke.starred).toHaveLength(1)
    expect(afterRevoke.items[0]!.resolvedByRuleId).toBeUndefined()
  })

  it('enforces strict cross-supplier isolation (North Supply rule NEVER rewrites East Wholesale)', () => {
    const northRule = createStarRule({
      id: 'rule-north-only',
      supplier: 'north',
      reason: 'unreadable_colour',
      pattern: 'Màu mã 07B',
      decision: { kind: 'map_colour', colour: 'Xanh dương' },
      who: 'me',
      at: 100,
    })
    const eastResult = classifySupplierLines({
      supplier: 'east',
      currency: 'VND',
      rules: [northRule],
      lines: [{ code: 'DL-01', name: 'Desk Lamp', colour: 'Màu mã 07B', price: 150_000 }],
    })
    expect(eastResult.starred).toHaveLength(1)
    expect(eastResult.items[0]!.resolvedByRuleId).toBeUndefined()
    expect(eastResult.items[0]!.flags[0]!.reason).toBe('unreadable_colour')
  })

  it('end-to-end Box lifecycle: resolve with remember -> renewList & new list auto-clear -> revoke restores ⭐', () => {
    const box = makeBox('en')
    const head = 'Code\tName\tColour\tUnit\tPack\tTrade price'
    const listA = bringList(box, 'north', 'North Jan', head, [
      'DL-10\tDesk Lamp\tMàu mã 07B\tCái\t1\t100000',
      'DL-11\tCombo Desk Lamp + Bulb\tĐen\tCái\t1\t200000',
      'CS-12\tCotton Shirt\tTrắng\tThùng\t\t1200000',
      '\tShipping surcharge\t\t\t\t50000',
    ])
    // Also bring identical lines for East Wholesale to verify Box-level cross-supplier isolation
    bringList(box, 'east', 'East Jan', head, [
      'DL-10\tDesk Lamp\tMàu mã 07B\tCái\t1\t100000',
    ])

    const initial = starQueueOf(box)
    expect(initial.starred.filter((one) => one.supplier === 'north')).toHaveLength(4)
    expect(initial.starred.filter((one) => one.supplier === 'east')).toHaveLength(1)

    // 1. Resolve all 4 North Supply flags with remember=true
    const northItems = initial.starred.filter((one) => one.supplier === 'north')
    const byCode = (code: string) => northItems.find((one) => one.code === code)!
    const r1 = resolveStarItem(box, {
      supplyId: listA.id,
      item: byCode('DL-10'),
      flag: byCode('DL-10').flags[0]!,
      decision: { kind: 'map_colour', colour: 'Blue' },
      remember: true,
      at: 1000,
    })
    const r2 = resolveStarItem(box, {
      supplyId: listA.id,
      item: byCode('DL-11'),
      flag: byCode('DL-11').flags[0]!,
      decision: { kind: 'bundle_kit', pack: 2 },
      remember: true,
      at: 1001,
    })
    const r3 = resolveStarItem(box, {
      supplyId: listA.id,
      item: byCode('CS-12'),
      flag: byCode('CS-12').flags[0]!,
      decision: { kind: 'unit_factor', unit: 'carton', pack: 12 },
      remember: true,
      at: 1002,
    })
    const malformedItem = northItems.find((one) => !one.code)!
    const r4 = resolveStarItem(box, {
      supplyId: listA.id,
      item: malformedItem,
      flag: malformedItem.flags[0]!,
      decision: { kind: 'ignore_non_product' },
      remember: true,
      at: 1003,
    })
    expect([r1.ok, r2.ok, r3.ok, r4.ok]).toEqual([true, true, true, true])

    // North Supply queue is now 0 ⭐, East Wholesale STILL has 1 ⭐!
    const afterResolve = starQueueOf(box)
    expect(afterResolve.starred.filter((one) => one.supplier === 'north')).toHaveLength(0)
    expect(afterResolve.starred.filter((one) => one.supplier === 'east')).toHaveLength(1)
    expect(afterResolve.activeRules).toHaveLength(4)

    // 2. Subsequent import (renewList) on North Supply with the same patterns auto-clears ALL 4!
    renewList(box, listA.id, parseTsv(head, [
      'DL-10\tDesk Lamp\tmau ma 07b\tCái\t1\t100000',
      'DL-11\tCombo Desk Lamp + Bulb\tĐen\tCái\t1\t200000',
      'CS-12\tCotton Shirt\tTrắng\tThùng\t\t1200000',
      '\tShipping surcharge\t\t\t\t50000',
    ]), 'north-feb.csv', true)
    const afterRenew = starQueueOf(box)
    expect(afterRenew.starred.filter((one) => one.supplier === 'north')).toHaveLength(0)
    const northResolved = afterRenew.resolved.filter((one) => one.supplier === 'north')
    expect(northResolved).toHaveLength(4)
    expect(northResolved.every((one) => Boolean(one.resolvedByRuleId))).toBe(true)

    // 3. Even a BRAND NEW second list for North Supply inherits all supplier-scoped learned rules!
    bringList(box, 'north', 'North Promo List', head, [
      'DL-99\tDesk Lamp Mini\tMàu mã 07B\tCái\t1\t95000',
    ])
    expect(starQueueOf(box).starred.filter((one) => one.supplier === 'north')).toHaveLength(0)

    // 4. Price outlier rule only clears exact accepted price, NOT a new higher jump!
    const priceRule = createStarRule({
      id: 'rule-price-150',
      supplier: 'north',
      reason: 'price_outlier',
      pattern: 'DL-10|150000|VND',
      code: 'DL-10',
      decision: { kind: 'accept_price', acceptedPrice: 150_000, currency: 'VND' },
      who: 'me',
      at: 2000,
    })
    const sameJump = classifySupplierLines({
      supplier: 'north',
      currency: 'VND',
      rules: [priceRule],
      priorLines: [{ code: 'DL-10', price: 100_000 }],
      lines: [{ code: 'DL-10', name: 'Desk Lamp', price: 150_000 }],
    })
    expect(sameJump.starred).toHaveLength(0)
    expect(sameJump.items[0]!.resolvedByRuleId).toBe('rule-price-150')

    const newerJump = classifySupplierLines({
      supplier: 'north',
      currency: 'VND',
      rules: [priceRule],
      priorLines: [{ code: 'DL-10', price: 100_000 }],
      lines: [{ code: 'DL-10', name: 'Desk Lamp', price: 240_000 }],
    })
    expect(newerJump.starred).toHaveLength(1)
    expect(newerJump.items[0]!.flags[0]!.reason).toBe('price_outlier')

    // 5. Revoking colour rule restores ⭐ on North Supply immediately!
    const rev = revokeStarRuleInBox(box, { ruleId: r1.ok ? r1.rule!.id : '' })
    expect(rev.ok).toBe(true)
    expect(starQueueOf(box).starred.filter((one) => one.supplier === 'north')).toHaveLength(2) // DL-10 + DL-99!

    // 6. One-off resolution (remember=false) clears and can be undone cleanly!
    const oneOffTarget = starQueueOf(box).starred.find((one) => one.code === 'DL-10' && one.supplier === 'north')!
    const once = resolveStarItem(box, {
      supplyId: oneOffTarget.supplyId!,
      item: oneOffTarget,
      flag: oneOffTarget.flags[0]!,
      decision: { kind: 'map_colour', colour: 'Blue' },
      remember: false,
      at: 3000,
    })
    expect(once.ok).toBe(true)
    expect(starQueueOf(box).starred.filter((one) => one.supplier === 'north')).toHaveLength(1) // DL-99 still flagged!
    const undone = undoStarResolutionInBox(box, {
      supplyId: oneOffTarget.supplyId!,
      resolutionId: once.ok ? once.resolution!.id : '',
      at: 3001,
    })
    expect(undone.ok).toBe(true)
    expect(starQueueOf(box).starred.filter((one) => one.supplier === 'north')).toHaveLength(2)
  })
})

describe('Bucket A3: RBAC & supplier-cost visibility wall (client + server)', () => {
  it('blocks unauthorized roles, agents, and cost-blind deputies from mutating rules or reading hidden costs', () => {
    const box = makeBox('en')
    const head = 'Code\tName\tColour\tTrade price'
    const s = bringList(box, 'north', 'North Price List', head, [
      'DL-10\tDesk Lamp\tMàu mã 07B\t100000',
    ])
    // Second import triggers a held price swing (+50% jump on DL-10)
    renewList(box, s.id, parseTsv(head, [
      'DL-10\tDesk Lamp\tMàu mã 07B\t150000',
    ]), 'v2.csv', true)

    // Roles: deputy with cost access, deputy WITHOUT cost access (warehouse/hidden prices), plain staff, AI agent
    const deputyRole = {
      id: 'deputy-ok',
      name: 'Deputy',
      order: 1,
      by: 'me',
      at: 1,
      deputy: true,
      opens: ['supply'],
      parts: {},
      tables: { goods: { see: true, money: 'all' } },
    } as unknown as Role
    const warehouseRole = { ...draftOf(box, 'warehouse', false), id: 'warehouse-role', order: 2, by: 'me', at: 1 } as unknown as Role
    const blindDeputyRole = { ...warehouseRole, id: 'deputy-blind', name: 'Blind Deputy', deputy: true } as unknown as Role
    box.put('role', deputyRole)
    box.put('role', warehouseRole)
    box.put('role', blindDeputyRole)

    const owner = box.one('person', 'me')!
    const deputyOk = addPerson(box, 'deputy-a', { roles: ['deputy-ok'] })
    const deputyBlind = addPerson(box, 'deputy-b', { roles: ['deputy-blind'] })
    const packer = addPerson(box, 'packer', { roles: ['warehouse-role'] })
    const staff = addPerson(box, 'staff', { roles: [] })
    const guest = addPerson(box, 'guest', { access: 'guest', roles: [] })
    const agent = addPerson(box, 'bot', { agent: true, roles: ['deputy-ok'] })

    expect(canManageStarQueue(box, owner)).toBe(true)
    expect(canManageStarQueue(box, deputyOk)).toBe(true)
    expect(canManageStarQueue(box, deputyBlind)).toBe(false)
    expect(canManageStarQueue(box, packer)).toBe(false)
    expect(canManageStarQueue(box, staff)).toBe(false)
    expect(canManageStarQueue(box, guest)).toBe(false)
    expect(canManageStarQueue(box, agent)).toBe(false)

    expect(canSeeStarCosts(box, owner)).toBe(true)
    expect(canSeeStarCosts(box, deputyOk)).toBe(true)
    expect(canSeeStarCosts(box, deputyBlind)).toBe(false)
    expect(canSeeStarCosts(box, packer)).toBe(false)
    expect(canSeeStarCosts(box, agent)).toBe(false)

    // Owner sees BOTH unreadable_colour and price_outlier with BigInt delta
    const ownerQueue = starQueueOf(box)
    expect(ownerQueue.showCosts).toBe(true)
    expect(ownerQueue.starred[0]!.flags.map((f) => f.reason).sort()).toEqual(['price_outlier', 'unreadable_colour'])
    expect(ownerQueue.starred[0]!.price).toBe(150_000)

    // Cost-blind warehouse staff sees ONLY unreadable_colour — ZERO price_outlier, ZERO prices!
    box.me = 'packer'
    const packerQueue = starQueueOf(box)
    expect(packerQueue.showCosts).toBe(false)
    expect(packerQueue.canManage).toBe(false)
    expect(packerQueue.starred[0]!.flags.map((f) => f.reason)).toEqual(['unreadable_colour'])
    expect(packerQueue.starred[0]!.price).toBeUndefined()

    // Unauthorized mutation is refused and mutates nothing
    const denied = resolveStarItem(box, {
      supplyId: s.id,
      item: packerQueue.starred[0]!,
      flag: packerQueue.starred[0]!.flags[0]!,
      decision: { kind: 'map_colour', colour: 'Black' },
      remember: true,
    })
    expect(denied).toEqual({ ok: false, error: 'forbidden' })
    expect(box.one('supply', s.id)!.starRules ?? []).toHaveLength(0)

    // Deputy with cost access succeeds
    box.me = 'deputy-a'
    const depQueue = starQueueOf(box)
    const priceFlag = depQueue.starred[0]!.flags.find((f) => f.reason === 'price_outlier')!
    const allowed = resolveStarItem(box, {
      supplyId: s.id,
      item: depQueue.starred[0]!,
      flag: priceFlag,
      decision: { kind: 'accept_price', acceptedPrice: 150_000, currency: 'VND' },
      remember: true,
      at: 5000,
    })
    expect(allowed.ok).toBe(true)

    // Cost-blind user cannot revoke that rule
    box.me = 'packer'
    expect(revokeStarRuleInBox(box, { ruleId: allowed.ok ? allowed.rule!.id : '' })).toEqual({ ok: false, error: 'forbidden' })

    // Server `plainly.supply` strips price_outlier rules, acceptedPrice, and malformed prices from cost-blind viewers
    const liveSupply = box.one('supply', s.id)!
    const withMalformed: Supply = { ...liveSupply, starMalformed: [{ row: 9, name: 'Desk Lamp', price: 150_000 }] }
    const forPacker = plainly.supply!(withMalformed, withMalformed, { here: box as never, who: packer.id, me: packer, paysFor: () => false }) as Supply
    expect(forPacker.starRules ?? []).toHaveLength(0)
    expect(forPacker.starMalformed![0]!.price).toBeUndefined()
    const forOwner = plainly.supply!(withMalformed, withMalformed, { here: box as never, who: owner.id, me: owner, paysFor: () => true }) as Supply
    expect(forOwner.starRules).toHaveLength(1)
    expect(forOwner.starMalformed![0]!.price).toBe(150_000)

    // Redaction helper directly strips price_outlier and acceptedPrice
    const redacted = redactSupplyStar(withMalformed, false)
    expect(redacted.starRules).toEqual([])
    expect(redacted.starMalformed![0]!.price).toBeUndefined()

    // Server `writes.supply` enforces RBAC, supplier isolation, actor attribution, and append-only auditability
    const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
    const checkWrite = (me: Person, was: Supply, now: Supply) =>
      writes.supply!({ here: box as never, me, was, now, same } as never)

    const validRule = createStarRule({
      id: 'srv-rule-1',
      supplier: 'north',
      reason: 'unreadable_colour',
      pattern: 'Màu mã 07B',
      decision: { kind: 'map_colour', colour: 'Blue' },
      who: 'deputy-a',
      at: 6000,
    })
    const nextWithRule: Supply = { ...liveSupply, starRules: [...(liveSupply.starRules ?? []), validRule] }
    expect(checkWrite(deputyOk, liveSupply, nextWithRule)).toBe(true)
    expect(checkWrite(packer, liveSupply, nextWithRule)).toBe('role')
    expect(checkWrite(deputyBlind, liveSupply, nextWithRule)).toBe('role')
    expect(checkWrite(agent, liveSupply, nextWithRule)).toBe('role')

    // Actor spoofing rejected
    expect(checkWrite(owner, liveSupply, nextWithRule)).toBe('name')

    // Cross-supplier rule spoofing rejected
    const spoofedSupplier = { ...liveSupply, starRules: [...(liveSupply.starRules ?? []), { ...validRule, id: 'spoof', supplier: 'east', who: 'me' }] }
    expect(checkWrite(owner, liveSupply, spoofedSupplier)).toBe('fixed')

    // Deleting existing audit rule rejected
    expect(checkWrite(owner, nextWithRule, { ...nextWithRule, starRules: [] })).toBe('fixed')

    // Valid append-only revocation accepted
    const revoked = { ...nextWithRule, starRules: revokeStarRule(nextWithRule.starRules!, 'srv-rule-1', { by: 'me', at: 7000 }) }
    expect(checkWrite(owner, nextWithRule, revoked)).toBe(true)
  })
})

describe('Bucket A3: Bilingual EN / VI Star-Flag Review UI', () => {
  it.each([
    ['en', 'Needs review', 'Unreadable colour', 'Confirm colour', 'Learned rules', 'Revoke rule', 'Remember for this supplier'],
    ['vi', 'Cần rà soát', 'Màu chưa đọc được', 'Xác nhận màu', 'Quy tắc đã học', 'Thu hồi quy tắc', 'Nhớ cho nhà cung cấp này'],
  ] as const)('renders %s queue, resolves with Remember, shows learned rule, and revokes cleanly', async (lang, tabText, reasonText, confirmText, rulesTabText, revokeText, rememberText) => {
    const box = makeBox(lang)
    const head = 'Code\tName\tColour\tTrade price'
    const s = bringList(box, 'north', 'North List', head, [
      'DL-10\tDesk Lamp\tMàu mã 07B\t100000',
    ])
    // Add price outlier on renewal
    renewList(box, s.id, parseTsv(head, [
      'DL-10\tDesk Lamp\tMàu mã 07B\t160000',
    ]), 'v2.csv', true)

    const host = await renderView(box, h(StarQueueView))
    expect(host.textContent).toContain(tabText)
    expect(host.textContent).toContain(reasonText)
    expect(host.textContent).toContain(rememberText)
    expect(host.textContent).toContain('⭐')
    // MoneyBox renders for price_outlier for owner
    expect(host.querySelector('.ws-buy-money')).not.toBeNull()

    // Click Confirm colour
    const confirmBtn = [...host.querySelectorAll('button')].find((b) => b.textContent?.includes(confirmText))!
    expect(confirmBtn).toBeDefined()
    await act(async () => { confirmBtn.click() })

    // Rule saved in box
    expect(box.one('supply', s.id)!.starRules).toHaveLength(1)

    // Switch to Learned rules tab and revoke
    const rulesBtn = [...host.querySelectorAll('button')].find((b) => b.textContent?.includes(rulesTabText))!
    await act(async () => { rulesBtn.click() })
    expect(host.textContent).toContain('Màu mã 07B')

    const revokeBtn = [...host.querySelectorAll('button')].find((b) => b.textContent?.includes(revokeText))!
    expect(revokeBtn).toBeDefined()
    await act(async () => { revokeBtn.click() })
    expect(box.one('supply', s.id)!.starRules![0]!.undo).toBeDefined()
  })

  it('hides hidden cost inputs and mutation controls from cost-blind staff and wires into Supply page tab', async () => {
    const box = makeBox('en')
    const head = 'Code\tName\tColour\tTrade price'
    const s = bringList(box, 'north', 'North List', head, [
      'DL-10\tDesk Lamp\tMàu mã 07B\t100000',
    ])
    renewList(box, s.id, parseTsv(head, [
      'DL-10\tDesk Lamp\tMàu mã 07B\t160000',
    ]), 'v2.csv', true)

    const warehouseRole = { ...draftOf(box, 'warehouse', false), id: 'w-role', order: 1, by: 'me', at: 1 } as unknown as Role
    box.put('role', warehouseRole)
    addPerson(box, 'packer', { roles: ['w-role'] })
    box.me = 'packer'

    const host = await renderView(box, h(SupplyPage, { path: ['star'] }))
    expect(host.textContent).toContain('⭐ Needs review')
    expect(host.textContent).toContain('Unreadable colour')
    expect(host.textContent).not.toContain('Price outlier')
    expect(host.textContent).not.toContain('160,000')
    expect(host.querySelector('.ws-buy-money')).toBeNull()
    expect(host.textContent).toContain('Only owners and deputies with cost access')
    // Cost-blind roles never see a partial numeric count on the tab or segmented controls (headline-sums invariant)
    const starTab = [...host.querySelectorAll('[role="tab"]')].find((el) => el.textContent?.includes('Needs review'))!
    expect(starTab.textContent?.trim()).toBe('⭐ Needs review')
    const segTexts = [...host.querySelectorAll('.kit-segmented button, .kit-segmented [role="radio"]')].map((el) => el.textContent?.trim())
    expect(segTexts).toEqual(['⭐ Needs review', 'Learned rules'])
  })
})
