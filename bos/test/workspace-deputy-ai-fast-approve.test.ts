// Synthetic only: made-up lighting & furniture shop, no real names, numbers, or client/partner names.
// Verifies: (1) deputy direct create & match with duplicate/unfit lines set aside alone,
// (2) mixed edit of name + group/category + unique barcode (SKU never changes, closed fields named back),
// 7-day deputy undo (content staff keeps 24h, price lock keeps 24h), seller denied on all paths,
// and (3) fast async bulk approve (HTTP 202 <= 1.5s, persistent done/total progress, no N*M row scans).
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { performance } from 'node:perf_hooks'
import { afterEach, describe, expect, it } from 'vitest'
import type { App } from '../workspace/src/apps/names.ts'
import { Box } from '../workspace/src/base/box.ts'
import {
  newId,
  type Change,
  type Deed,
  type Held,
  type House,
  type Person,
  type Role,
  type Row,
  type Supply,
  type Table,
} from '../workspace/src/base/model.ts'
import { act } from '../workspace/src/hands/deeds.ts'
import { DEPUTY_AI_UNDO_MS, OWN_AI_UNDO_MS, PRICE_LOCK_MS } from '../workspace/src/hands/own-ai-policy.ts'
import { speakOwnAi } from '../workspace/src/hands/own-ai-tools.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'
import { planMake, runMake } from '../workspace/src/supply/make.ts'
import { workOf } from '../workspace/src/supply/work.ts'

const NOW = Date.now()
const DAY_MS = 86_400_000
const folders: string[] = []
const opened: Served[] = []

afterEach(async () => {
  for (const os of opened.splice(0)) await os.close().catch(() => {})
  for (const dir of folders.splice(0)) rmSync(dir, { recursive: true, force: true })
})

function makeHeld(productCount = 6, supplyLines?: Supply['lines']): Held {
  const house: House = {
    id: 'house',
    name: 'Cửa hàng Mẫu',
    look: 'amber',
    mode: 'light',
    currency: 'VND',
    zone: 'Asia/Ho_Chi_Minh',
    lang: 'vi',
    ground: 'sand',
    places: ['goods', 'supply', 'yes', 'agents', 'tables'],
    me: 'owner',
    ownAi: {
      on: true,
      deputyRoles: ['role-deputy'],
      contentRoles: ['role-content'],
      productCap: 100,
      priceBandPct: 10,
    },
  }
  const deputyRole: Role = { id: 'role-deputy', name: 'Phó GĐ', icon: 'Shield', at: NOW, by: 'owner', order: 1, deputy: true, opens: ['goods', 'supply', 'yes', 'agents', 'tables'], parts: {}, tables: { 'tbl-goods': { sees: 'all', add: true, change: true } } }
  const contentRole: Role = { id: 'role-content', name: 'Nội dung', icon: 'FileText', at: NOW, by: 'owner', order: 2, opens: ['goods'], parts: {}, tables: { 'tbl-goods': { sees: 'all', change: true } } }
  const sellerRole: Role = { id: 'role-seller', name: 'Bán hàng', icon: 'ShoppingBag', at: NOW, by: 'owner', order: 3, opens: ['goods'], parts: {}, tables: { 'tbl-goods': { sees: 'all' } } }
  const owner: Person = { id: 'owner', name: 'An', email: 'an@example.test', role: 'Chủ shop', team: '', access: 'owner', color: 'amber', order: 0 } as unknown as Person
  const deputy: Person = { id: 'deputy', name: 'Bình', email: 'binh@example.test', role: 'Phó GĐ', team: '', access: 'member', roles: ['role-deputy'], color: 'blue', order: 1 } as unknown as Person
  const content: Person = { id: 'content', name: 'Chi', email: 'chi@example.test', role: 'Nội dung', team: '', access: 'member', roles: ['role-content'], color: 'green', order: 2 } as unknown as Person
  const seller: Person = { id: 'seller', name: 'Dũng', email: 'dung@example.test', role: 'Bán hàng', team: '', access: 'member', roles: ['role-seller'], color: 'purple', order: 3 } as unknown as Person
  const deputyBot: Person = { id: 'bot-deputy', name: 'Trợ lý Phó GĐ', email: 'bot-deputy@example.test', role: 'Trợ lý', team: '', access: 'member', agent: true, boss: 'deputy', may: { rows: 'asks', pages: 'alone', talk: 'asks', customers: 'never', days: 'never', money: 'never', setup: 'never', people: 'never', delete: 'never' }, color: 'blue', order: 4 } as unknown as Person
  const sellerBot: Person = { id: 'bot-seller', name: 'Trợ lý Bán hàng', email: 'bot-seller@example.test', role: 'Trợ lý', team: '', access: 'member', agent: true, boss: 'seller', may: { rows: 'asks', pages: 'alone', talk: 'asks', customers: 'never', days: 'never', money: 'never', setup: 'never', people: 'never', delete: 'never' }, color: 'purple', order: 5 } as unknown as Person

  const goodsTable: Table = {
    id: 'tbl-goods',
    name: 'Sản phẩm',
    icon: 'Lamp',
    one: 'Sản phẩm',
    order: 0,
    by: 'owner',
    at: NOW,
    fields: [
      { id: 'f-name', name: 'Tên sản phẩm', type: 'text' },
      { id: 'f-code', name: 'SKU', type: 'text' },
      { id: 'f-bar', name: 'Mã vạch', type: 'text' },
      { id: 'f-group', name: 'Nhóm hàng', type: 'text' },
      { id: 'f-kind', name: 'Danh mục chi tiết', type: 'text' },
      { id: 'f-brand', name: 'Thương hiệu', type: 'text' },
      { id: 'f-model', name: 'Model', type: 'text' },
      { id: 'f-unit', name: 'Đơn vị', type: 'text' },
      { id: 'f-price', name: 'Giá bán', type: 'money', currency: 'VND' },
      { id: 'f-cost', name: 'Giá vốn', type: 'money', currency: 'VND' },
      { id: 'f-qty', name: 'Tồn kho', type: 'number' },
      { id: 'f-from', name: 'NCC', type: 'link', to: 'tbl-sellers' },
      { id: 'f-desc', name: 'Mô tả', type: 'long' },
    ],
    views: [],
    sell: {
      price: 'f-price',
      code: 'f-code',
      group: 'f-group',
      brand: 'f-brand',
      model: 'f-model',
      words: 'f-desc',
      facts: ['f-kind', 'f-bar'],
      specs: {
        kind: 'f-kind',
        kindGroups: { 'Đèn trần': 'Đèn', 'Đèn bàn': 'Đèn', 'Bàn ăn': 'Nội thất', 'Ghế gỗ': 'Nội thất' },
        rules: [],
      },
    },
    stock: { field: 'f-qty', cost: 'f-cost', from: 'f-from', unit: 'f-unit', moves: [] },
  }
  const sellersTable: Table = {
    id: 'tbl-sellers',
    name: 'Nhà cung cấp',
    icon: 'Truck',
    one: 'NCC',
    order: 1,
    by: 'owner',
    at: NOW,
    fields: [{ id: 's-name', name: 'Tên NCC', type: 'text' }],
    views: [],
  }
  const supplierRow: Row = { id: 'sup-1', table: 'tbl-sellers', order: 0, values: { 's-name': 'NCC Alpha' }, by: 'owner', at: NOW, made: NOW }
  const productRows: Row[] = Array.from({ length: productCount }, (_, i) => ({
    id: `p-${i}`,
    table: 'tbl-goods',
    order: i,
    by: 'owner',
    at: NOW,
    made: NOW,
    values: {
      'f-name': i === 0 ? 'Đèn trần pha lê tròn' : `Đèn mẫu số ${i} loại tròn`,
      'f-code': `SKU-${String(i).padStart(5, '0')}`,
      'f-bar': `89300000${String(i).padStart(5, '0')}`,
      'f-group': i % 2 === 0 ? 'Đèn' : 'Nội thất',
      'f-kind': i % 2 === 0 ? 'Đèn trần' : 'Bàn ăn',
      'f-brand': 'BrandX',
      'f-model': `MOD-${i}`,
      'f-unit': 'Cái',
      'f-price': 500000 + i * 1000,
      'f-cost': 300000,
      'f-qty': 5,
      'f-from': 'sup-1',
    },
  }))
  const defaultLines: Supply['lines'] = [
    {
      code: 'CLEAR-01',
      name: 'Ghế gỗ sồi tựa cao Bắc Âu',
      brand: 'BrandY',
      group: 'Nội thất',
      left: 8,
      price: 420000,
      sell: 850000,
      has: true,
    },
    {
      code: 'CLEAR-02',
      name: 'Bàn trà tròn mặt đá hiện đại',
      brand: 'BrandY',
      group: 'Nội thất',
      left: 4,
      price: 610000,
      sell: 1200000,
      has: true,
    },
    {
      code: 'DUP-01',
      name: 'Đèn trần pha lê tròn',
      brand: 'BrandX',
      bars: '8930000000000',
      group: 'Đèn',
      left: 3,
      price: 310000,
      sell: 520000,
      has: true,
    },
    {
      code: 'OUT-01',
      name: 'Đèn ngủ gốm sứ hết hàng',
      brand: 'BrandY',
      group: 'Đèn',
      left: 0,
      price: 200000,
      has: false,
    },
  ]
  const supplyDoc: Supply = {
    id: 'list-1',
    seller: 'sup-1',
    name: 'Bảng giá Alpha',
    currency: 'VND',
    prices: false,
    lines: supplyLines ?? defaultLines,
    changes: [],
    stopped: [],
    reads: [{ id: 'r1', by: 'deputy', at: NOW, many: (supplyLines ?? defaultLines).length }],
    by: 'deputy',
    at: NOW,
    read: NOW,
  } as unknown as Supply

  return {
    house: [house],
    role: [deputyRole, contentRole, sellerRole],
    person: [owner, deputy, content, seller, deputyBot, sellerBot],
    table: [goodsTable, sellersTable],
    row: [supplierRow, ...productRows],
    supply: [supplyDoc],
    pair: [],
    deed: [],
  }
}

function makeBox(held: Held, me: string): Box {
  const box = new Box({ write: async () => {} } as never, held)
  box.me = me
  return box
}

const fullApp = (id = 'app-deputy', name = 'Deputy AI'): App => ({
  id,
  name,
  reads: false,
  may: { rows: 'alone', pages: 'alone', talk: 'asks', customers: 'asks', days: 'alone', money: 'asks', setup: 'asks', people: 'never', delete: 'asks' },
})

const callMcp = (box: Box, who: string, app: App, name: string, args: Record<string, unknown>) => {
  const res = speakOwnAi(
    { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } },
    box,
    who,
    app,
    () => true,
  )
  const result = (res.body as { result?: { isError?: boolean; structuredContent?: Record<string, unknown>; content?: { text: string }[] } })?.result
  return { status: res.status, isError: !!result?.isError, data: result?.structuredContent, text: result?.content?.[0]?.text ?? '' }
}

describe('deputy AI direct create/match, mixed edit, 7d undo, and async bulk approve', () => {
  it('Point 1: creates clear products and matches supplier codes directly, setting duplicates/unfit lines aside alone for deputy', () => {
    const box = makeBox(makeHeld(), 'deputy')
    const app = fullApp()

    const waitingDeed: Deed = {
      id: 'existing-wait',
      by: 'deputy',
      at: NOW - 1000,
      tool: 'put_rows',
      state: 'asks',
      changes: [],
      told: 'Existing waiting card',
    }
    box.put('deed', waitingDeed)

    // Connected AI (/mcp): 2 clear lines + 1 duplicate + 1 out-of-stock
    const createRes = callMcp(box, 'deputy', app, 'product.create_proposal', {
      items: [
        { seller: 'sup-1', code: 'CLEAR-01' },
        { seller: 'sup-1', code: 'CLEAR-02' },
        { seller: 'sup-1', code: 'DUP-01' },
        { seller: 'sup-1', code: 'OUT-01' },
      ],
    })
    expect(createRes.isError).toBe(false)
    expect(createRes.data?.state).toBe('done')
    const created = createRes.data?.created as { id: string; code: string; href: string }[]
    const setAside = createRes.data?.setAside as { code: string; reason: string; why: string; href: string; for: string }[]
    expect(created).toHaveLength(2)
    expect(setAside.map((s) => s.code).sort()).toEqual(['DUP-01', 'OUT-01'])
    const dup = setAside.find((s) => s.code === 'DUP-01')!
    expect(dup.reason).toBe('possible_duplicate')
    expect(dup.for).toBe('deputy')
    expect(dup.href).toBe('#/goods/p-0')
    expect(dup.why).toContain('Đèn trần pha lê tròn')

    // Never sets a selling price or priceWait on created products.
    for (const item of created) {
      const row = box.one('row', item.id)!
      expect(row.values['f-price']).toBeUndefined()
      expect(row.priceWait).toBeUndefined()
    }

    // Deed is logged as done, marked with app (AI), and NO card was routed to owner.
    const createDeed = box.one('deed', String(createRes.data?.deedId))!
    expect(createDeed.state).toBe('done')
    expect(createDeed.to).toBeUndefined()
    expect(createDeed.app?.id).toBe(app.id)

    // Pre-existing waiting card stayed untouched.
    expect(box.one('deed', 'existing-wait')?.state).toBe('asks')

    // Direct match approval for certain pair (DUP-01 matches p-0 by barcode).
    const approveRes = callMcp(box, 'deputy', app, 'supplier_match.approve', {
      items: [{ seller: 'sup-1', code: 'DUP-01', sku: 'SKU-00000' }],
    })
    expect(approveRes.isError).toBe(false)
    expect(approveRes.data?.state).toBe('done')
    expect((approveRes.data?.approved as unknown[]).length).toBe(1)

    // Built-in deputy assistant also executes directly without creating a waiting card.
    const botBox = makeBox(makeHeld(), 'bot-deputy')
    const botRes = act(botBox, 'bot-deputy', 'deputy_supply', {
      do: 'create',
      items: [{ seller: 'sup-1', code: 'CLEAR-01' }, { seller: 'sup-1', code: 'DUP-01' }],
    })
    expect(botRes.wrong).toBeFalsy()
    const botParsed = JSON.parse(botRes.text.split('\n(')[0]!) as { created: { id: string }[]; setAside: { code: string; href: string; for: string }[] }
    expect(botParsed.created).toHaveLength(1)
    expect(botParsed.setAside).toMatchObject([{ code: 'DUP-01', href: '#/goods/p-0', for: 'deputy' }])
    expect(botBox.one('row', botParsed.created[0]!.id)!.values['f-price']).toBeUndefined()
    expect(botBox.one('deed', botRes.deed!)?.state).toBe('done')

    // Seller is denied on both connected AI and built-in assistant.
    const sellerMcp = callMcp(box, 'seller', fullApp('app-seller', 'Seller AI'), 'product.create_proposal', {
      items: [{ seller: 'sup-1', code: 'CLEAR-01' }],
    })
    expect(sellerMcp.isError).toBe(true)
    const sellerBot = act(botBox, 'bot-seller', 'deputy_supply', {
      do: 'create',
      items: [{ seller: 'sup-1', code: 'CLEAR-01' }],
    })
    expect(sellerBot.wrong).toBe(true)
  })

  it('Point 2: mixed edits apply open fields (name, paired group+category, unique barcode), name back closed fields and barcode holder, and never change SKU', () => {
    const box = makeBox(makeHeld(), 'deputy')
    const app = fullApp()

    const mixedRes = callMcp(box, 'deputy', app, 'product.edit', {
      sku: 'SKU-00000',
      fields: {
        name: 'Đèn trần pha lê mới',
        group: 'Nội thất',
        category: 'Bàn ăn',
        barcode: '8939999999991',
        sku: 'SKU-HACK',
        brandCode: 'BC-1',
        model: 'MOD-HACK',
        brand: 'BrandHack',
        unit: 'Bộ',
        price: 1000,
        cost: 500,
      },
    })
    expect(mixedRes.isError).toBe(false)
    expect((mixedRes.data?.updated as string[]).sort()).toEqual(['barcode', 'category', 'group', 'model', 'name'])
    const closedFields = (mixedRes.data?.closed as { field: string }[]).map((c) => c.field)
    expect(closedFields).toEqual(expect.arrayContaining(['sku', 'brandCode', 'brand', 'unit', 'price', 'cost']))

    const row = box.one('row', 'p-0')!
    expect(row.values['f-name']).toBe('Đèn trần pha lê mới')
    expect(row.values['f-group']).toBe('Nội thất')
    expect(row.values['f-kind']).toBe('Bàn ăn')
    expect(row.values['f-bar']).toBe('8939999999991')
    expect(row.values['f-code']).toBe('SKU-00000')
    expect(row.values['f-model']).toBe('MOD-HACK')
    expect(row.values['f-brand']).toBe('BrandX')
    expect(row.values['f-unit']).toBe('Cái')
    expect(row.values['f-price']).toBe(500000)
    expect(row.values['f-cost']).toBe(300000)

    // Audit deed holds old and new values.
    const editDeed = box.one('deed', String(mixedRes.data?.deedId))!
    expect((editDeed.changes[0]!.was as Row).values['f-name']).toBe('Đèn trần pha lê tròn')
    expect((editDeed.changes[0]!.now as Row).values['f-name']).toBe('Đèn trần pha lê mới')

    // Duplicate barcode refused naming holder, mismatched group/category refused, valid name still saved.
    const dupRes = callMcp(box, 'deputy', app, 'product.edit', {
      sku: 'SKU-00000',
      fields: {
        name: 'Đèn đổi tên lần 2',
        barcode: '8930000000001',
        group: 'Đèn',
        category: 'Bàn ăn',
      },
    })
    expect(dupRes.isError).toBe(false)
    expect(dupRes.data?.updated).toEqual(['name'])
    const conflicts = dupRes.data?.conflicts as { field: string; why: string; holder: { id: string; code: string; name: string } }[]
    expect(conflicts).toHaveLength(1)
    expect(conflicts[0]!.holder.id).toBe('p-1')
    expect(conflicts[0]!.holder.code).toBe('SKU-00001')
    expect(conflicts[0]!.why).toContain('SKU-00001')
    expect(box.one('row', 'p-0')!.values['f-bar']).toBe('8939999999991')
    expect(box.one('row', 'p-0')!.values['f-group']).toBe('Nội thất')

    // Built-in deputy assistant supports the same mixed edit.
    const botBox = makeBox(makeHeld(), 'bot-deputy')
    const botEdit = act(botBox, 'bot-deputy', 'deputy_product_edit', {
      sku: 'SKU-00001',
      fields: { name: 'Ghế mẫu mới', group: 'Nội thất', category: 'Ghế gỗ', barcode: '8930000000000', sku: 'NOPE' },
    })
    expect(botEdit.wrong).toBeFalsy()
    const botEditData = JSON.parse(botEdit.text.split('\n(')[0]!) as { updated: string[]; closed: { field: string }[]; conflicts: { holder: { id: string } }[] }
    expect(botEditData.updated.sort()).toEqual(['category', 'group', 'name'])
    expect(botEditData.closed.map((c) => c.field)).toEqual(expect.arrayContaining(['barcode', 'sku']))
    expect(botEditData.conflicts[0]!.holder.id).toBe('p-0')
    expect(botBox.one('row', 'p-1')!.values['f-code']).toBe('SKU-00001')

    // Content staff can edit identity fields (#1661), while sku/brand/unit/price/cost stay closed; seller is refused.
    const contentRes = callMcp(box, 'content', fullApp('app-content', 'Content AI'), 'product.edit', {
      sku: 'SKU-00000',
      fields: { name: 'Đèn nội dung cập nhật', group: 'Đèn', category: 'Đèn trần', barcode: '8931234567890', sku: 'NOPE', brand: 'BrandHack', unit: 'Hộp', price: 1000, cost: 500 },
    })
    expect(contentRes.isError).toBe(false)
    expect((contentRes.data?.updated as string[]).sort()).toEqual(['barcode', 'category', 'group', 'name'])
    expect((contentRes.data?.closed as { field: string }[]).map((c) => c.field)).toEqual(expect.arrayContaining(['sku', 'brand', 'unit', 'price', 'cost']))
    const sellerRes = callMcp(box, 'seller', fullApp('app-seller', 'Seller AI'), 'product.edit', {
      sku: 'SKU-00000',
      fields: { name: 'Không được sửa' },
    })
    expect(sellerRes.isError).toBe(true)
    const sellerBotRes = act(botBox, 'bot-seller', 'deputy_product_edit', {
      sku: 'SKU-00000',
      fields: { name: 'Không được sửa' },
    })
    expect(sellerBotRes.wrong).toBe(true)
  })

  it('#1661: product and marketing own AI edit existing identity fields directly, refuse duplicates naming holder, keep locked fields closed, log who/at/was/now/app, and refuse seller', () => {
    const held = makeHeld()
    const house = held.house![0]!
    house.ownAi = { ...house.ownAi!, contentRoles: ['r-product', 'r-marketing'] }
    const goods = held.table!.find((t) => t.id === 'tbl-goods')!
    goods.fields.push(
      { id: 'f-mpn', name: 'Mã NSX', type: 'text' },
      { id: 'f-family', name: 'Nhóm biến thể', type: 'text' },
      { id: 'f-color', name: 'Màu sắc', type: 'text' },
    )
    goods.sell = { ...goods.sell!, family: 'f-family', options: ['f-color'] }
    held.row!.find((r) => r.id === 'p-0')!.values = {
      ...held.row!.find((r) => r.id === 'p-0')!.values,
      'f-mpn': 'MPN-0',
      'f-family': 'FAM-OLD',
      'f-color': 'Trắng',
    }
    held.row!.find((r) => r.id === 'p-1')!.values = {
      ...held.row!.find((r) => r.id === 'p-1')!.values,
      'f-mpn': 'MPN-1',
    }
    held.role!.push(
      { id: 'r-product', name: 'Sản phẩm', icon: 'Package', at: NOW, by: 'owner', order: 4, opens: ['goods'], parts: {}, tables: { 'tbl-goods': { sees: 'all', change: true } } },
      { id: 'r-marketing', name: 'Marketing', icon: 'Megaphone', at: NOW, by: 'owner', order: 5, opens: ['goods'], parts: {}, tables: { 'tbl-goods': { sees: 'all', change: true } } },
    )
    held.person!.push(
      { id: 'prod', name: 'Lan', email: 'lan@example.test', role: 'Sản phẩm', team: '', access: 'member', roles: ['r-product'], color: 'teal', order: 6 } as unknown as Person,
      { id: 'mkt', name: 'Minh', email: 'minh@example.test', role: 'Marketing', team: '', access: 'member', roles: ['r-marketing'], color: 'pink', order: 7 } as unknown as Person,
    )
    const box = makeBox(held, 'mkt')
    const mktApp = fullApp('app-mkt', 'Marketing AI')
    const prodApp = fullApp('app-prod', 'Product AI')

    // Marketing AI edits already-filled name, group+category, barcode, mpn, model, family, variants directly.
    const mktEdit = callMcp(box, 'mkt', mktApp, 'product.edit', {
      sku: 'SKU-00000',
      fields: {
        name: 'Đèn trần pha lê thế hệ mới',
        group: 'Nội thất',
        category: 'Ghế gỗ',
        barcode: '8938888888888',
        mpn: 'MPN-NEW',
        model: 'MOD-NEW',
        family: 'FAM-NEW',
        variants: { 'Màu sắc': 'Vàng đồng' },
        sku: 'SKU-HACK',
        brand: 'BrandHack',
        unit: 'Bộ',
        conversion: 12,
        supplier: 'sup-2',
        price: 999,
        cost: 111,
        stock: 99,
      },
    })
    expect(mktEdit.isError).toBe(false)
    expect((mktEdit.data?.updated as string[]).sort()).toEqual([
      'barcode', 'category', 'family', 'group', 'model', 'mpn', 'name', 'variants.Màu sắc',
    ])
    const closedKeys = (mktEdit.data?.closed as { field: string }[]).map((c) => c.field)
    expect(closedKeys).toEqual(expect.arrayContaining(['sku', 'brand', 'unit', 'conversion', 'supplier', 'price', 'cost', 'stock']))

    const after = box.one('row', 'p-0')!
    expect(after.values['f-name']).toBe('Đèn trần pha lê thế hệ mới')
    expect(after.values['f-group']).toBe('Nội thất')
    expect(after.values['f-kind']).toBe('Ghế gỗ')
    expect(after.values['f-bar']).toBe('8938888888888')
    expect(after.values['f-mpn']).toBe('MPN-NEW')
    expect(after.values['f-model']).toBe('MOD-NEW')
    expect(after.values['f-family']).toBe('FAM-NEW')
    expect(after.values['f-color']).toBe('Vàng đồng')
    expect(after.values['f-code']).toBe('SKU-00000')
    expect(after.values['f-brand']).toBe('BrandX')
    expect(after.values['f-unit']).toBe('Cái')
    expect(after.values['f-price']).toBe(500000)
    expect(after.values['f-cost']).toBe(300000)
    expect(after.values['f-qty']).toBe(5)
    expect(after.values['f-from']).toBe('sup-1')

    const deed = box.one('deed', String(mktEdit.data?.deedId))!
    expect(deed.by).toBe('mkt')
    expect(deed.at).toBeGreaterThan(0)
    expect(deed.app?.id).toBe('app-mkt')
    expect((deed.changes[0]!.was as Row).values['f-mpn']).toBe('MPN-0')
    expect((deed.changes[0]!.now as Row).values['f-mpn']).toBe('MPN-NEW')

    // Product AI hits duplicate barcode, mpn, and model: all refused naming holder (name + code), nothing overwritten.
    const dupRes = callMcp(box, 'prod', prodApp, 'product.edit', {
      sku: 'SKU-00000',
      fields: {
        name: 'Đèn sau kiểm tra trùng',
        barcode: '8930000000001',
        brandCode: 'MPN-1',
        model: 'MOD-1',
      },
    })
    expect(dupRes.isError).toBe(false)
    expect(dupRes.data?.updated).toEqual(['name'])
    const conflicts = dupRes.data?.conflicts as { field: string; why: string; holder: { id: string; code: string; name: string } }[]
    expect(conflicts.map((c) => c.field).sort()).toEqual(['barcode', 'brandCode', 'model'])
    for (const c of conflicts) {
      expect(c.holder.id).toBe('p-1')
      expect(c.why).toContain(`${c.holder.name} (${c.holder.code})`)
    }
    expect(box.one('row', 'p-0')!.values['f-bar']).toBe('8938888888888')
    expect(box.one('row', 'p-0')!.values['f-mpn']).toBe('MPN-NEW')
    expect(box.one('row', 'p-0')!.values['f-model']).toBe('MOD-NEW')

    // Marketing-only AI still cannot touch price or supplier tools.
    expect(callMcp(box, 'mkt', mktApp, 'price.change', { sku: 'SKU-00000', price: 600000 }).isError).toBe(true)
    expect(callMcp(box, 'mkt', mktApp, 'supplier_match.queue', {}).isError).toBe(true)

    // Seller is refused.
    expect(callMcp(box, 'seller', fullApp('app-seller2', 'Seller AI'), 'product.edit', { sku: 'SKU-00000', fields: { model: 'MOD-X' } }).isError).toBe(true)
  })

  it('keeps 7-day undo for deputy AI on both paths while content staff undo and price lock stay 24h', () => {
    expect(DEPUTY_AI_UNDO_MS).toBe(7 * DAY_MS)
    expect(OWN_AI_UNDO_MS).toBe(DAY_MS)
    expect(PRICE_LOCK_MS).toBe(DAY_MS)

    // Connected AI deputy undo at +6 days succeeds, at +8 days fails.
    const box = makeBox(makeHeld(), 'deputy')
    const app = fullApp()
    const edit = callMcp(box, 'deputy', app, 'product.edit', { sku: 'SKU-00000', fields: { name: 'Tên mới 6 ngày' } })
    const deedId = String(edit.data?.deedId)
    box.patch('deed', deedId, { at: Date.now() - 6 * DAY_MS })
    const undoOk = callMcp(box, 'deputy', app, 'undo', { deed: deedId })
    expect(undoOk.isError).toBe(false)
    expect(box.one('row', 'p-0')!.values['f-name']).toBe('Đèn trần pha lê tròn')

    const edit2 = callMcp(box, 'deputy', app, 'product.edit', { sku: 'SKU-00000', fields: { name: 'Tên mới 8 ngày' } })
    const deedId2 = String(edit2.data?.deedId)
    box.patch('deed', deedId2, { at: Date.now() - 8 * DAY_MS })
    const undoLate = callMcp(box, 'deputy', app, 'undo', { deed: deedId2 })
    expect(undoLate.isError).toBe(true)
    expect(undoLate.text).toContain('7 ngày')

    // Content staff undo still expires after 24h.
    const contentApp = fullApp('app-content', 'Content AI')
    const cEdit = callMcp(box, 'content', contentApp, 'product.edit', { sku: 'SKU-00000', fields: { description: 'Mô tả AI' } })
    const cDeedId = String(cEdit.data?.deedId)
    box.patch('deed', cDeedId, { at: Date.now() - 25 * 3_600_000 })
    const cUndoLate = callMcp(box, 'content', contentApp, 'undo', { deed: cDeedId })
    expect(cUndoLate.isError).toBe(true)
    expect(cUndoLate.text).toContain('24 giờ')

    // Built-in deputy assistant undo at +6 days succeeds, at +8 days fails.
    const botBox = makeBox(makeHeld(), 'bot-deputy')
    const bEdit = act(botBox, 'bot-deputy', 'deputy_product_edit', { sku: 'SKU-00000', fields: { name: 'Bot đổi tên' } })
    botBox.patch('deed', bEdit.deed!, { at: Date.now() - 6 * DAY_MS })
    const bUndoOk = act(botBox, 'bot-deputy', 'undo', { deed: `deed/${bEdit.deed!}` })
    expect(bUndoOk.wrong).toBeFalsy()
    expect(botBox.one('row', 'p-0')!.values['f-name']).toBe('Đèn trần pha lê tròn')

    const bEdit2 = act(botBox, 'bot-deputy', 'deputy_product_edit', { sku: 'SKU-00000', fields: { name: 'Bot đổi tên 8 ngày' } })
    botBox.patch('deed', bEdit2.deed!, { at: Date.now() - 8 * DAY_MS })
    const bUndoLate = act(botBox, 'bot-deputy', 'undo', { deed: `deed/${bEdit2.deed!}` })
    expect(bUndoLate.text).toContain('7 ngày')
  })

  it('Point 3: approves 50 lines on 5,000 products quickly without per-line full scans, and /api/deeds/approve replies 202 <= 1.5s with live progress', async () => {
    const PRODUCT_COUNT = 5000
    const BATCH = 50
    const clearLines: Supply['lines'] = Array.from({ length: BATCH }, (_, i) => ({
      code: `NEW-${String(i).padStart(3, '0')}`,
      name: `Bàn trà gỗ sồi mới số ${i} kiểu Bắc Âu`,
      brand: 'BrandY',
      group: 'Nội thất',
      left: 10,
      price: 400000,
      sell: 700000,
      has: true,
    }))
    const box = makeBox(makeHeld(PRODUCT_COUNT, clearLines), 'deputy')
    const app = fullApp()

    const countRowScans = <T>(target: Box, fn: () => T): { out: T; scans: number; ms: number } => {
      let scans = 0
      const orig = target.all.bind(target)
      target.all = ((kind: Parameters<Box['all']>[0]) => {
        if (kind === 'row') scans += 1
        return orig(kind)
      }) as Box['all']
      const t0 = performance.now()
      try {
        const out = fn()
        return { out, scans, ms: Math.round(performance.now() - t0) }
      } finally {
        target.all = orig
      }
    }

    const workRun = countRowScans(box, () => workOf(box, NOW))
    const createRun = countRowScans(box, () =>
      callMcp(box, 'deputy', app, 'product.create_proposal', {
        items: Array.from({ length: BATCH }, (_, i) => ({ seller: 'sup-1', code: `NEW-${String(i).padStart(3, '0')}` })),
      }),
    )

    // Direct runMake scan count on fresh 5,000-row box (baseline was 2,886 ms / 76 scans).
    const boxMake = makeBox(makeHeld(PRODUCT_COUNT, clearLines), 'deputy')
    const wMake = workOf(boxMake, NOW)
    const planRun = countRowScans(boxMake, () => planMake(boxMake, wMake.theirs, wMake.theirs))
    const makeRun = countRowScans(boxMake, () => runMake(boxMake, planRun.out, wMake.theirs, { colour: 'Màu', family: 'Nhóm' }))

    // Verify real HTTP /api/deeds/approve on real SQLite-backed serve() with 5,000 products.
    const data = mkdtempSync(join(tmpdir(), 'os-deputy-fast-'))
    folders.push(data)
    const held = makeHeld(PRODUCT_COUNT, clearLines)
    const tServe0 = performance.now()
    const os = await serve({ keep: sqliteKeep(data), first: () => held })
    const startupMs = Math.round(performance.now() - tServe0)
    opened.push(os)

    const changes50: Change[] = Array.from({ length: BATCH }, (_, i) => {
      const row = os.box.one('row', `p-${i}`)!
      return {
        id: newId(),
        of: 'row',
        item: row.id,
        by: 'bot-deputy',
        at: NOW,
        was: row,
        now: { ...row, values: { ...row.values, 'f-desc': `Mô tả mới hàng loạt ${i}` }, at: NOW, by: 'bot-deputy' },
      }
    })
    const deed50: Deed = { id: 'deed-bulk-50', by: 'bot-deputy', at: NOW, tool: 'put_rows', state: 'asks', changes: changes50, told: 'Cập nhật 50 sản phẩm' }
    const deedStay: Deed = { id: 'deed-untouched', by: 'bot-deputy', at: NOW, tool: 'put_rows', state: 'asks', changes: [], told: 'Thẻ chờ cũ' }
    os.box.quietly(() => {
      os.box.put('deed', deed50)
      os.box.put('deed', deedStay)
    })
    await os.write('owner', [
      { id: newId(), of: 'deed', item: deed50.id, by: 'owner', at: NOW, was: null, now: deed50 },
      { id: newId(), of: 'deed', item: deedStay.id, by: 'owner', at: NOW, was: null, now: deedStay },
    ])

    const cookieFor = async (who: string): Promise<string> => {
      const link = (await os.link(who)).split('/').at(-1)!
      const door = await os.fetch(new Request('http://local/api/door', {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin: 'http://local' },
        body: JSON.stringify({ link }),
      }))
      const setCookie = door.headers.get('set-cookie') ?? ''
      return setCookie.split(';')[0]!
    }
    const sellerCookie = await cookieFor('seller')
    const sellerApprove = await os.fetch(new Request('http://local/api/deeds/approve', {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: 'http://local', cookie: sellerCookie },
      body: JSON.stringify({ deed: deed50.id }),
    }))
    expect(sellerApprove.status).toBe(403)

    const ownerCookie = await cookieFor('owner')
    const tAck0 = performance.now()
    const ackRes = await os.fetch(new Request('http://local/api/deeds/approve', {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: 'http://local', cookie: ownerCookie },
      body: JSON.stringify({ deed: deed50.id }),
    }))
    const ackMs = Math.round(performance.now() - tAck0)
    expect(ackRes.status).toBe(202)
    expect(ackMs).toBeLessThanOrEqual(1500)
    const ackBody = await ackRes.json() as { progress: { done: number; total: number; state: string } }
    expect(ackBody.progress).toMatchObject({ done: 0, total: BATCH, state: 'running' })

    const tDone0 = Date.now()
    let seenIntermediate = false
    while (Date.now() - tDone0 < 15_000) {
      const live = os.box.one('deed', deed50.id)!
      if (live.progress && live.progress.done > 0 && live.progress.done < BATCH && live.progress.state === 'running') seenIntermediate = true
      if (live.state === 'done' && live.progress?.state === 'done') break
      await new Promise((r) => setTimeout(r, 10))
    }
    const totalDoneMs = Math.round(Date.now() - tDone0)

    const finished = os.box.one('deed', deed50.id)!
    expect(finished.state).toBe('done')
    expect(finished.progress).toMatchObject({ done: BATCH, total: BATCH, state: 'done' })
    expect(os.box.one('row', 'p-0')?.values['f-desc']).toBe('Mô tả mới hàng loạt 0')
    expect(os.box.one('row', 'p-49')?.values['f-desc']).toBe('Mô tả mới hàng loạt 49')
    // Untouched card stayed untouched.
    expect(os.box.one('deed', deedStay.id)?.state).toBe('asks')
    expect(os.box.one('deed', deedStay.id)?.progress).toBeUndefined()

    console.log('BENCH_AFTER', JSON.stringify({
      products: PRODUCT_COUNT,
      batch: BATCH,
      workOf_ms: workRun.ms,
      workOf_scans: workRun.scans,
      create_isError: createRun.out.isError,
      create_text: createRun.out.isError ? createRun.out.text : undefined,
      create_count: Array.isArray(createRun.out.data?.created) ? createRun.out.data!.created.length : 0,
      create_ms: createRun.ms,
      create_scans: createRun.scans,
      plan_ms: planRun.ms,
      plan_scans: planRun.scans,
      runMake_ms: makeRun.ms,
      runMake_scans: makeRun.scans,
      made_count: makeRun.out.length,
      serve_startup_ms: startupMs,
      http_202_ack_ms: ackMs,
      http_bg_done_ms: totalDoneMs,
      seen_intermediate: seenIntermediate,
    }))

    expect(makeRun.out).toHaveLength(BATCH)
    expect(makeRun.scans).toBeLessThanOrEqual(5)
    expect(createRun.out.isError).toBe(false)
    expect((createRun.out.data?.created as unknown[]).length).toBe(BATCH)
  }, 30_000)
})
