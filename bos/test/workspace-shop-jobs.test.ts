// Focused tests for daily shop agent jobs (1, 2, 6 now; expanded after 3, 4, 5).
// All people, products, and suppliers are 100% synthetic. Zero partner/client names.
import { configureRegion, setLocale } from '@siso-blocks/ui'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Bill, Deed, Held, Order, Payment, Person, Role, Row, Supply, Table } from '../workspace/src/base/model.ts'
import { fromWall, wallOf } from '../workspace/src/calendar/times.ts'
import { dayAfter } from '../workspace/src/calendar/times.ts'
import { agree, deedWaits, mayAnswer, takeBack } from '../workspace/src/hands/answer.ts'
import { SHOP_JOB_HANDLERS } from '../workspace/src/shop-jobs/handlers.ts'
import { buildOwnerMorning } from '../workspace/src/shop-jobs/owner-morning.ts'
import { runShopJobs, SHOP_JOB_TOOL_PREFIX } from '../workspace/src/shop-jobs/runner.ts'
import { patchShopJob, resolveShopJobs } from '../workspace/src/shop-jobs/spec.ts'
import { asSeen, sees } from '../workspace/src/server/sight.ts'

const ZONE = 'Asia/Ho_Chi_Minh'
const DAY1 = '2027-01-04'
const at = (day: string, hour: number, minute = 0) => fromWall(wallOf(day), ZONE) + (hour * 60 + minute) * 60_000

const GOODS_TABLE: Table = {
  id: 'goods',
  name: 'Sản phẩm',
  one: 'Sản phẩm',
  icon: 'Package',
  order: 1,
  by: 'owner',
  at: 1,
  views: [],
  fields: [
    { id: 'name', name: 'Tên', type: 'text' },
    { id: 'qty', name: 'Tồn', type: 'number' },
    { id: 'price', name: 'Giá bán', type: 'money', currency: 'VND' },
    { id: 'cost', name: 'Giá vốn', type: 'money', currency: 'VND' },
    { id: 'pic', name: 'Ảnh', type: 'picture' },
    { id: 'group', name: 'Danh mục', type: 'text' },
    { id: 'code', name: 'Mã hàng', type: 'text' },
    { id: 'brand', name: 'Thương hiệu', type: 'text' },
    { id: 'model', name: 'Model', type: 'text' },
    { id: 'from', name: 'NCC', type: 'link', to: 'sellers' },
  ],
  stock: { field: 'qty', cost: 'cost', from: 'from', moves: [] },
  sell: { price: 'price', picture: 'pic', group: 'group', code: 'code', brand: 'brand' },
}

const SELLERS_TABLE: Table = {
  id: 'sellers',
  name: 'Nhà cung cấp',
  one: 'NCC',
  icon: 'Truck',
  order: 2,
  by: 'owner',
  at: 1,
  views: [],
  fields: [{ id: 'name', name: 'Tên', type: 'text' }],
}

const ROLES: Role[] = [
  {
    id: 'r_sales',
    name: 'Bán hàng',
    icon: 'ShoppingBag',
    order: 1,
    opens: ['goods', 'orders'],
    parts: { orders: { sees: 'all', add: true, change: true }, bills: { sees: 'none' } },
    tables: {
      goods: { sees: 'all', change: true, money: 'hidden', columns: { cost: 'hidden' } },
      sellers: { sees: 'none' },
    },
    hideSuppliers: true,
    by: 'owner',
    at: 1,
  },
  {
    id: 'r_deputy',
    name: 'Phó quản lý',
    icon: 'ShieldCheck',
    order: 2,
    opens: ['goods', 'orders', 'supply'],
    parts: { orders: { sees: 'all', add: true, change: true }, bills: { sees: 'all', change: true } },
    tables: {
      goods: { sees: 'all', add: true, change: true },
      sellers: { sees: 'all', change: true },
    },
    by: 'owner',
    at: 1,
  },
  {
    id: 'r_accountant',
    name: 'Kế toán',
    icon: 'Wallet',
    order: 3,
    opens: ['money', 'debts'],
    parts: { bills: { sees: 'all', add: true, change: true }, owed: { sees: 'all' } },
    tables: {
      goods: { sees: 'all' },
      sellers: { sees: 'all' },
    },
    by: 'owner',
    at: 1,
  },
  {
    id: 'r_marketing',
    name: 'Nội dung',
    icon: 'PenLine',
    order: 4,
    opens: ['words', 'goods'],
    parts: { marketing: { sees: 'all', add: true, change: true } },
    tables: {
      goods: { sees: 'all', money: 'hidden', columns: { cost: 'hidden' } },
      sellers: { sees: 'none' },
    },
    hideSuppliers: true,
    by: 'owner',
    at: 1,
  },
]

const STAFF: Person[] = [
  { id: 'owner', name: 'Nguyễn Minh', role: 'Chủ shop', team: 'Quản lý', email: 'owner@shop.test', access: 'owner' },
  { id: 'deputy', name: 'Trần Lan', role: 'Phó quản lý', team: 'Vận hành', email: 'deputy@shop.test', access: 'member', roles: ['r_deputy'], boss: 'owner' },
  { id: 'acct', name: 'Lê Hùng', role: 'Kế toán', team: 'Tài chính', email: 'acct@shop.test', access: 'member', roles: ['r_accountant'], boss: 'owner' },
  { id: 'sales', name: 'Phạm Hoa', role: 'Bán hàng', team: 'Bán hàng', email: 'sales@shop.test', access: 'member', roles: ['r_sales'], boss: 'deputy' },
  { id: 'mkt', name: 'Võ Trang', role: 'Nội dung', team: 'Nội dung', email: 'mkt@shop.test', access: 'member', roles: ['r_marketing'], boss: 'owner' },
  { id: 'bot', name: 'Trợ lý shop', role: 'Trợ lý', team: 'Hệ thống', email: '', access: 'member', agent: true, boss: 'owner' },
]

function makeShop(extra: { rows?: Row[]; supplies?: Supply[]; orders?: Order[]; bills?: Bill[]; payments?: Payment[]; deeds?: Deed[] } = {}): Box {
  const start = bare({ name: 'Cửa hàng gia dụng mẫu', currency: 'VND' }, { id: 'owner', name: 'Nguyễn Minh' })
  const held: Held = {
    ...start,
    house: [{ ...start.house![0]!, lang: 'vi', zone: ZONE, currency: 'VND' }],
    role: ROLES,
    person: STAFF,
    table: [GOODS_TABLE, SELLERS_TABLE],
    row: [
      { id: 'sup1', table: 'sellers', order: 1, values: { name: 'Nhà cung cấp A' }, by: 'owner', at: 1, made: 1 },
      ...(extra.rows ?? []),
    ],
    supply: extra.supplies ?? [],
    order: extra.orders ?? [],
    bill: extra.bills ?? [],
    payment: extra.payments ?? [],
    deed: extra.deeds ?? [],
  }
  const box = new Box(memorySource(), held)
  box.me = 'owner'
  return box
}

const productRow = (id: string, name: string, values: Row['values'] = {}): Row => ({
  id,
  table: 'goods',
  order: 1,
  values: {
    name,
    qty: 5,
    price: 500_000,
    cost: 300_000,
    pic: ['https://img.shop.test/a.jpg'],
    group: 'Đồ bếp',
    code: id.toUpperCase(),
    brand: 'Gốm Việt',
    ...values,
  },
  by: 'owner',
  at: at(DAY1, 1),
  made: at(DAY1, 1),
})

beforeEach(() => {
  setLocale('vi')
  configureRegion({ currency: 'VND', timeZone: ZONE })
})

afterEach(() => {
  setLocale('en')
})

describe('shop daily jobs 1, 2, and 6', () => {
  it('defaults ALL 6 shop jobs that run to look-only on the first morning (zero proposals, zero AI calls), and the one that writes to off', async () => {
    const defaults = resolveShopJobs(undefined)
    expect(defaults.filter((job) => job.enabled)).toHaveLength(6)
    for (const job of defaults) {
      expect(job.enabled ? job.mode : 'off').toBe(job.id === 'product_facts' ? 'off' : 'look')
      expect(job.useAi).toBe(false)
    }
    const supply: Supply = {
      id: 'sup_first_morning',
      name: 'Bảng giá ngày đầu',
      seller: 'sup1',
      way: 'file',
      currency: 'VND',
      lines: [{ code: 'FM-1', name: 'Nồi đất FM-1', brand: 'Gốm Việt', model: 'FM-1', left: 5, price: 210_000 }],
      heldPrices: [],
      reads: [],
      changes: [],
      by: 'owner',
      at: at(DAY1, 4),
    }
    const box = makeShop({
      rows: [productRow('p_fm1', 'Nồi đất FM-1', { model: 'FM-1', code: 'FM-1', price: 400_000, cost: 200_000 })],
      supplies: [supply],
    })
    let aiCalls = 0
    await runShopJobs(box, SHOP_JOB_HANDLERS, {
      now: at(DAY1, 9, 10),
      force: ['supplier_files', 'marketing_draft'],
      ai: { hasKey: true, complete: async () => { aiCalls += 1; return 'should not run' } },
    })
    expect(aiCalls).toBe(0)
    expect(box.all('deed').filter((d) => d.tool.startsWith(SHOP_JOB_TOOL_PREFIX))).toHaveLength(0)
    expect(box.all('copy')).toHaveLength(0)
  })

  it('Job 1 flags missing photo, category, cost, under-cost, and duplicates with rights fence + silence', async () => {
    const box = makeShop({
      rows: [
        productRow('p1', 'Nồi inox 24cm', { pic: [], group: '' }),
        productRow('p2', 'Chảo chống dính 26cm', { cost: undefined }),
        productRow('p3', 'Ấm đun siêu tốc 1.8L', { price: 200_000, cost: 350_000 }),
        productRow('p4', 'Ly sứ trắng 300ml', { code: 'DUP-1' }),
        productRow('p5', 'Ly sứ trắng 300ml', { code: 'DUP-1' }),
      ],
    })
    const pricesBefore = box.all('row').map((r) => r.values.price)

    const run1 = await runShopJobs(box, SHOP_JOB_HANDLERS, { now: at(DAY1, 5, 35) })
    expect(run1.ran).toContain('product_data')
    const notices = box.all('notice').filter((n) => n.via === 'shop-job:product_data')
    expect(notices).toHaveLength(2)

    const salesNotice = notices.find((n) => n.to === 'sales')!
    expect(salesNotice.words).toContain('thiếu ảnh')
    expect(salesNotice.words).toContain('thiếu danh mục')
    expect(salesNotice.words).toContain('trùng')
    expect(salesNotice.words).not.toMatch(/giá vốn|thấp hơn/i)
    expect(salesNotice.href).toBe('#/goods?miss=picture')

    const ownerNotice = notices.find((n) => n.to === 'owner')!
    expect(ownerNotice.words).toContain('thiếu giá vốn')
    expect(ownerNotice.words).toContain('thấp hơn giá vốn')
    expect(ownerNotice.href).toBe('#/goods?check=under_cost')

    // Never changes prices.
    expect(box.all('row').map((r) => r.values.price)).toEqual(pricesBefore)

    // Non-owner cannot read house.shopJobs config via server sight.
    const seenBySales = asSeen(box, 'sales', 'house', box.one('house', 'house')!)
    expect(seenBySales.shopJobs).toBeUndefined()

    // Silence: next morning with same state emits 0 new cards.
    const run2 = await runShopJobs(box, SHOP_JOB_HANDLERS, { now: at('2027-01-05', 5, 35) })
    expect(run2.cardsSent).toBe(0)

    // Worsening: adding one more missing-photo item alerts ONCE again.
    box.put('row', productRow('p6', 'Bình giữ nhiệt 500ml', { pic: [] }))
    const run3 = await runShopJobs(box, SHOP_JOB_HANDLERS, { now: at('2027-01-06', 5, 35) })
    expect(run3.cardsSent).toBe(1)
  })

  it('Job 2 exact-match proposal is answerable by deputies who may manage matches, and stays owner-only without them', async () => {
    const supply: Supply = {
      id: 'sup_list_dep',
      name: 'Bảng giá mẫu',
      seller: 'sup1',
      way: 'file',
      currency: 'VND',
      lines: [{ code: 'NC-10', name: 'Nồi đất Bát Tràng NT-10', brand: 'Gốm Việt', model: 'NT-10', left: 10, price: 210_000 }],
      heldPrices: [],
      reads: [],
      changes: [],
      by: 'owner',
      at: at(DAY1, 4),
    }
    const withDeputy = makeShop({
      rows: [productRow('p_nt10', 'Nồi đất Bát Tràng NT-10', { model: 'NT-10', code: 'NT-10', price: 400_000, cost: 200_000 })],
      supplies: [supply],
    })
    withDeputy.patch('house', 'house', { shopJobs: patchShopJob(withDeputy.one('house', 'house')?.shopJobs, 'supplier_files', { mode: 'propose' }) })
    await runShopJobs(withDeputy, SHOP_JOB_HANDLERS, { now: at(DAY1, 5, 50) })
    const depDeed = withDeputy.all('deed').find((d) => d.tool === `${SHOP_JOB_TOOL_PREFIX}supplier_files`)!
    expect(depDeed.approveBy).toEqual(['r_deputy'])
    expect(deedWaits(withDeputy, depDeed)).toEqual(['deputy', 'owner'])
    expect(mayAnswer(withDeputy, 'deputy', depDeed)).toBe(true)
    expect(mayAnswer(withDeputy, 'owner', depDeed)).toBe(true)
    expect(mayAnswer(withDeputy, 'sales', depDeed)).toBe(false)
    expect(mayAnswer(withDeputy, 'acct', depDeed)).toBe(false)
    expect(mayAnswer(withDeputy, 'mkt', depDeed)).toBe(false)
    expect(sees(withDeputy, 'deputy', 'deed', depDeed)).toBe(true)
    withDeputy.me = 'deputy'
    expect(agree(withDeputy, depDeed)).toBe('done')
    expect(withDeputy.one('deed', depDeed.id)!.state).toBe('done')

    // A house without a deputy role able to manage matches stays owner-only.
    const noDeputy = makeShop({
      rows: [productRow('p_nt10', 'Nồi đất Bát Tràng NT-10', { model: 'NT-10', code: 'NT-10', price: 400_000, cost: 200_000 })],
      supplies: [supply],
    })
    noDeputy.patch('person', 'deputy', { left: at(DAY1, 0) })
    noDeputy.patch('house', 'house', { shopJobs: patchShopJob(noDeputy.one('house', 'house')?.shopJobs, 'supplier_files', { mode: 'propose' }) })
    await runShopJobs(noDeputy, SHOP_JOB_HANDLERS, { now: at(DAY1, 5, 50) })
    const ownerDeed = noDeputy.all('deed').find((d) => d.tool === `${SHOP_JOB_TOOL_PREFIX}supplier_files`)!
    expect(ownerDeed.approveBy).toBeUndefined()
    expect(deedWaits(noDeputy, ownerDeed)).toEqual(['owner'])
    expect(mayAnswer(noDeputy, 'owner', ownerDeed)).toBe(true)
    expect(mayAnswer(noDeputy, 'sales', ownerDeed)).toBe(false)
  })

  it('Job 2 routes supplier changes to deputy and creates bulk exact-match proposal without price changes', async () => {
    const supply: Supply = {
      id: 'sup_list_1',
      name: 'Bảng giá A',
      seller: 'sup1',
      way: 'file',
      currency: 'VND',
      lines: [
        { code: 'NC-01', name: 'Nồi đất Bát Tràng NT-20', brand: 'Gốm Việt', model: 'NT-20', left: 10, price: 250_000 },
        { code: 'NC-02', name: 'Món hoàn toàn mới', brand: 'Khác', model: 'NEW-9', left: 5, price: 100_000 },
      ],
      heldPrices: [
        { id: 'hp1', readId: 'r1', code: 'NC-01', name: 'Nồi đất Bát Tràng NT-20', was: 200_000, now: 250_000, currency: 'VND', deltaPct: 25, status: 'pending' },
      ],
      stopped: [{ code: 'NC-OLD', name: 'Bát cũ ngừng bán', currency: 'VND', stoppedSince: at(DAY1, 1) }],
      reads: [],
      changes: [],
      by: 'owner',
      at: at(DAY1, 4),
    }
    const box = makeShop({
      rows: [productRow('p_nt', 'Nồi đất Bát Tràng NT-20', { model: 'NT-20', code: 'NT-20', price: 400_000, cost: 200_000 })],
      supplies: [supply],
    })
    box.patch('house', 'house', { shopJobs: patchShopJob(box.one('house', 'house')?.shopJobs, 'supplier_files', { mode: 'propose' }) })

    const res = await runShopJobs(box, SHOP_JOB_HANDLERS, { now: at(DAY1, 5, 50) })
    expect(res.ran).toContain('supplier_files')
    const deputyNotices = box.all('notice').filter((n) => n.via === 'shop-job:supplier_files' && n.to === 'deputy')
    expect(deputyNotices).toHaveLength(1)
    expect(deputyNotices[0]!.words).toContain('biến động')
    expect(deputyNotices[0]!.words).toContain('khớp hàng loạt')
    expect(deputyNotices[0]!.words).toContain('hàng mới')
    expect(deputyNotices[0]!.words).toContain('hết bên NCC')

    // Zero price or pair mutations before approval.
    expect(box.all('pair')).toHaveLength(0)
    expect(box.one('row', 'p_nt')!.values.price).toBe(400_000)

    const proposals = box.all('deed').filter((d) => d.tool === `${SHOP_JOB_TOOL_PREFIX}supplier_files` && d.state === 'asks')
    expect(proposals).toHaveLength(1)
    expect(proposals[0]!.changes.length).toBe(1)

    // Paused job does not run even when due.
    box.patch('house', 'house', { shopJobs: patchShopJob(box.one('house', 'house')?.shopJobs, 'supplier_files', { enabled: false }) })
    const resPaused = await runShopJobs(box, SHOP_JOB_HANDLERS, { now: at('2027-01-05', 5, 50) })
    expect(resPaused.ran).not.toContain('supplier_files')
  })

  it('Job 6 owner morning stays <= 5 lines, renders nothing when quiet, and undoes yesterday auto deeds', async () => {
    const quietBox = makeShop()
    expect(buildOwnerMorning(quietBox, at(DAY1, 7, 30))).toBeNull()

    const box = makeShop({
      rows: [productRow('p_u', 'Đèn bàn gỗ', { group: 'Đèn' })],
    })
    // Record an autonomous deed done yesterday by shop-job and verify one-tap undo restores the previous value.
    const rowBefore = box.one('row', 'p_u')!
    const rowAfter: Row = { ...rowBefore, values: { ...rowBefore.values, group: 'Đèn trang trí' } }
    box.put('row', rowAfter)
    const autoDeed: Deed = {
      id: 'd_auto_1',
      by: 'bot',
      at: at('2027-01-03', 18, 0),
      tool: `${SHOP_JOB_TOOL_PREFIX}product_data`,
      state: 'done',
      told: 'Gắn danh mục "Đèn trang trí" cho Đèn bàn gỗ',
      changes: [{ id: 'c1', of: 'row', item: 'p_u', was: rowBefore, now: rowAfter, by: 'bot', at: at('2027-01-03', 18, 0) }],
    }
    box.put('deed', autoDeed)

    // Seed 7 unread notices across jobs — morning brief must cap strictly at 5 lines.
    for (let i = 0; i < 6; i++) {
      box.put('notice', {
        id: `n_${i}`,
        to: 'owner',
        by: 'bot',
        at: at(DAY1, 6, i),
        via: `${SHOP_JOB_TOOL_PREFIX}product_data`,
        words: `Thẻ mẫu ${i}`,
      })
    }
    const brief = buildOwnerMorning(box, at(DAY1, 7, 30))
    expect(brief).not.toBeNull()
    expect(brief!.lines.length).toBeLessThanOrEqual(5)
    expect(brief!.yesterdayAuto).toHaveLength(1)

    // One-tap undo reverts the row cleanly.
    const undone = takeBack(box, brief!.yesterdayAuto[0]!.deed)
    expect(undone).toBe('back')
    expect(box.one('row', 'p_u')!.values.group).toBe('Đèn')
  })

  it('Job 3 flags unanswered web orders, late deliveries, unpaid delivered, and missing cost (owner only)', async () => {
    const orders: Order[] = [
      { id: 'o_web', number: 'DH-1', who: 'Khách A', lines: [{ id: 'l1', words: 'Nồi', stock: 'p_ok', count: 1, price: 500_000 }], tax: '0', currency: 'VND', state: 'draft', from: 'web', by: 'sales', at: at(DAY1, 2), steps: [] } as unknown as Order,
      { id: 'o_late', number: 'DH-2', who: 'Khách B', lines: [{ id: 'l1', words: 'Chảo', stock: 'p_ok', count: 1, price: 500_000 }], tax: '0', currency: 'VND', state: 'confirmed', day: '2027-01-02', by: 'sales', at: at('2027-01-01', 9), steps: [{ to: 'confirmed', at: at('2027-01-01', 9), by: 'sales' }] } as unknown as Order,
      { id: 'o_unpaid', number: 'DH-3', who: 'Khách C', lines: [{ id: 'l1', words: 'Ấm', stock: 'p_nocost', count: 1, price: 300_000 }], tax: '0', currency: 'VND', state: 'over', by: 'sales', at: at('2027-01-02', 9), steps: [{ to: 'over', at: at('2027-01-02', 9), by: 'sales' }] } as unknown as Order,
    ]
    const box = makeShop({
      rows: [
        productRow('p_ok', 'Nồi inox chuẩn', { cost: 250_000 }),
        productRow('p_nocost', 'Ấm chưa có giá vốn', { cost: undefined }),
      ],
      orders,
    })

    await runShopJobs(box, SHOP_JOB_HANDLERS, { now: at(DAY1, 8, 10) })
    const salesCard = box.all('notice').find((n) => n.via === 'shop-job:orders_watch' && n.to === 'sales')!
    expect(salesCard.words).toContain('1 đơn web chưa trả lời')
    expect(salesCard.words).toContain('1 đơn giao trễ')
    expect(salesCard.words).toContain('1 đơn đã giao chưa thu tiền')
    expect(salesCard.words).not.toMatch(/giá vốn/i)

    const ownerCard = box.all('notice').find((n) => n.via === 'shop-job:orders_watch' && n.to === 'owner')!
    expect(ownerCard.words).toContain('1 đơn có sản phẩm chưa ghi giá vốn')
  })

  it('Job 4 sends money alerts ONLY to owner/accountant and NEVER calls outside AI', async () => {
    const bills: Bill[] = [
      { id: 'b_in_late', way: 'in', number: 'HD-1', who: 'Khách nợ', lines: [{ id: 'l1', words: 'Hàng', count: 1, price: 2_000_000 }], tax: '0', currency: 'VND', sent: '2026-12-01', due: '2026-12-20', state: 'sent', by: 'acct', at: at('2026-12-01', 9) },
      { id: 'b_out_week', way: 'out', number: 'PC-1', who: 'NCC A', lines: [{ id: 'l1', words: 'Nhập hàng', count: 1, price: 5_000_000 }], tax: '0', currency: 'VND', sent: '2026-12-28', due: '2027-01-08', state: 'sent', by: 'acct', at: at('2026-12-28', 9) },
    ]
    const payments: Payment[] = [
      { id: 'pay_loose', dir: 'in', way: 'transfer', for: 'part', amount: 1_000_000, currency: 'VND', bill: 'b_in_late', on: '2026-12-25', by: 'acct', at: at('2026-12-25', 10) },
    ]
    const box = makeShop({ bills, payments })
    // Even if someone tries to turn on AI for money_watch, forbidOutsideAi forces useAi=false.
    box.patch('house', 'house', { shopJobs: patchShopJob(box.one('house', 'house')?.shopJobs, 'money_watch', { useAi: true }) })
    expect(resolveShopJobs(box.one('house', 'house')?.shopJobs).find((j) => j.id === 'money_watch')!.useAi).toBe(false)

    let aiCalls = 0
    await runShopJobs(box, SHOP_JOB_HANDLERS, {
      now: at(DAY1, 7, 5),
      ai: { hasKey: true, complete: async () => { aiCalls += 1; throw new Error('money must never call AI') } },
    })
    expect(aiCalls).toBe(0)

    const moneyNotices = box.all('notice').filter((n) => n.via === 'shop-job:money_watch')
    expect(moneyNotices).toHaveLength(1)
    expect(moneyNotices[0]!.to).toBe('acct')
    expect(moneyNotices[0]!.words).toContain('khách nợ quá hạn')
    expect(moneyNotices[0]!.words).toContain('khoản thu chưa khớp')
    expect(moneyNotices[0]!.words).toContain('khoản phải trả tuần này')
    expect(moneyNotices.some((n) => n.to === 'sales' || n.to === 'mkt' || n.to === 'deputy')).toBe(false)
  })

  it('Job 5 drafts at most 1 marketing post per day, never publishes, and explains no-key / purse limit', async () => {
    const box = makeShop({
      rows: [
        productRow('p_m1', 'Chén sứ men lam', { qty: 10, group: 'Chén bát' }),
        productRow('p_m2', 'Đĩa gốm tròn 22cm', { qty: 8, group: 'Chén bát' }),
      ],
    })
    box.patch('house', 'house', { shopJobs: patchShopJob(box.one('house', 'house')?.shopJobs, 'marketing_draft', { mode: 'propose', useAi: true }) })
    // No AI key -> deterministic draft proposal with explicit Vietnamese status note.
    const r1 = await runShopJobs(box, SHOP_JOB_HANDLERS, { now: at(DAY1, 9, 5), ai: { hasKey: false } })
    expect(r1.proposals).toBe(1)
    const mktRun = box.one('house', 'house')!.shopJobs!.runs!.marketing_draft!
    expect(mktRun.status).toBe('no_key')
    expect(mktRun.note).toContain('Chưa gắn khoá AI')

    const draftDeeds = box.all('deed').filter((d) => d.tool === `${SHOP_JOB_TOOL_PREFIX}marketing_draft`)
    expect(draftDeeds).toHaveLength(1)
    expect(draftDeeds[0]!.state).toBe('asks')
    expect(box.all('copy')).toHaveLength(0)

    // Running again same day with force still caps at 1 draft per day.
    await runShopJobs(box, SHOP_JOB_HANDLERS, { now: at(DAY1, 10, 0), force: ['marketing_draft'], ai: { hasKey: false } })
    expect(box.all('deed').filter((d) => d.tool === `${SHOP_JOB_TOOL_PREFIX}marketing_draft`)).toHaveLength(1)

    // Exhausted purse limit next day skips AI call cleanly and logs over_budget.
    let called = 0
    box.patch('house', 'house', { ai: { most: 0 } })
    await runShopJobs(box, SHOP_JOB_HANDLERS, {
      now: at('2027-01-05', 9, 5),
      ai: { hasKey: true, complete: async () => { called += 1; return 'AI polished' } },
    })
    expect(called).toBe(0)
    expect(box.one('house', 'house')!.shopJobs!.runs!.marketing_draft!.status).toBe('over_budget')
    expect(box.one('house', 'house')!.shopJobs!.runs!.marketing_draft!.note).toContain('Đã chạm mức chi AI')
  })

  it('7-day simulated week on ~2,200 products & 5 staff stays strictly under 10 cards/day', async () => {
    const rows: Row[] = []
    for (let i = 0; i < 2200; i++) {
      rows.push(
        productRow(`sp_${i}`, `Vật dụng gia đình mẫu ${i} size ${i % 5 + 1}`, {
          code: `SP-${String(i).padStart(4, '0')}`,
          pic: i < 45 ? [] : ['https://img.shop.test/ok.jpg'],
          group: i >= 45 && i < 70 ? '' : 'Gia dụng',
          cost: i >= 70 && i < 90 ? undefined : i === 91 ? 650_000 : 250_000,
          price: 500_000,
          qty: i % 3 === 0 ? 0 : 12,
        }),
      )
    }
    const orders: Order[] = [
      { id: 'sim_o1', number: 'DH-101', who: 'Khách mẫu 1', lines: [{ id: 'l1', words: 'SP', stock: 'sp_75', count: 1, price: 500_000 }], tax: '0', currency: 'VND', state: 'over', by: 'sales', at: at(DAY1, 1), steps: [{ to: 'over', at: at(DAY1, 1), by: 'sales' }] } as unknown as Order,
      { id: 'sim_o2', number: 'DH-102', who: 'Khách mẫu 2', lines: [{ id: 'l1', words: 'SP', stock: 'sp_5', count: 1, price: 500_000 }], tax: '0', currency: 'VND', state: 'draft', from: 'web', by: 'sales', at: at(DAY1, 1), steps: [] } as unknown as Order,
    ]
    const bills: Bill[] = [
      { id: 'sim_b1', way: 'in', number: 'HD-101', who: 'Khách sỉ A', lines: [{ id: 'l1', words: 'Hàng', count: 1, price: 3_000_000 }], tax: '0', currency: 'VND', sent: '2026-12-01', due: '2026-12-25', state: 'sent', by: 'acct', at: at('2026-12-01', 9) },
      { id: 'sim_b2', way: 'out', number: 'PC-101', who: 'NCC A', lines: [{ id: 'l1', words: 'Hàng', count: 1, price: 4_000_000 }], tax: '0', currency: 'VND', sent: '2027-01-01', due: '2027-01-07', state: 'sent', by: 'acct', at: at('2027-01-01', 9) },
    ]
    const supply: Supply = {
      id: 'sim_sup',
      name: 'Bảng giá NCC A',
      seller: 'sup1',
      way: 'file',
      currency: 'VND',
      lines: [{ code: 'NCC-999', name: 'Món mới hoàn toàn', brand: 'Khác', model: 'X99', left: 3, price: 200_000 }],
      heldPrices: [{ id: 'hp_s1', readId: 'r1', code: 'NCC-1', name: 'SP cũ', was: 100_000, now: 130_000, currency: 'VND', deltaPct: 30, status: 'pending' }],
      reads: [],
      changes: [],
      by: 'owner',
      at: at(DAY1, 4),
    }

    const box = makeShop({ rows, orders, bills, supplies: [supply] })
    const dailyTotals: Record<string, number> = {}
    const ticks: [number, number][] = [[5, 35], [5, 50], [7, 5], [7, 35], [8, 5], [9, 5]]

    for (let d = 0; d < 7; d++) {
      const day = dayAfter(DAY1, d)
      let dayCards = 0
      for (const [h, m] of ticks) {
        const res = await runShopJobs(box, SHOP_JOB_HANDLERS, { now: at(day, h, m), ai: { hasKey: false } })
        dayCards += res.cardsSent
      }
      dailyTotals[day] = dayCards
      expect(dayCards).toBeLessThan(10)
    }

    console.info('SIM_7DAY_CARDS', JSON.stringify(dailyTotals))
    // Days 2..7 should stay extremely quiet because unchanged issues are silenced.
    for (let d = 1; d < 7; d++) {
      expect(dailyTotals[dayAfter(DAY1, d)]!).toBeLessThanOrEqual(1)
    }
  })
})
