// Made-up Vietnamese home goods shop ("Nhà Gốm Mộc") for fresh-app real-browser journeys.
// Copied into the fresh generated app's `src/first.ts` so the app boots with completely invented data.
import { bare } from '../../workspace/src/bare.ts'
import type {
  Account,
  Batch,
  Bill,
  Buy,
  Drawer,
  Field,
  Held,
  House,
  Order,
  Pair,
  Payment,
  Person,
  Role,
  Row,
  Site,
  Supply,
  Table,
  Thread,
  Trip,
  Turn,
} from '../../workspace/src/base/model.ts'
import type { Entry } from '../../workspace/src/bank/kind.ts'
import { newKey } from '../../workspace/src/doors/keys.ts'
import { pairId } from '../../workspace/src/supply/pairs.ts'
import { FULL, OWNLY, READ } from '../../workspace/src/roles/things.ts'

export const SHOP_NAME = 'Nhà Gốm Mộc'
export const WAREHOUSE_ID = 'kho-td'
export const WAREHOUSE_NAME = 'Kho Thủ Đức'
export const SHOWROOM_ID = 'ch-q3'
export const SHOWROOM_NAME = 'Cửa hàng Quận 3'

const WORK = { sees: 'all' as const, add: true, change: true }
const field = (id: string, name: string, type: Field['type'], more: Partial<Field> = {}): Field => ({ id, name, type, ...more })

const ICT_OFFSET_MS = 7 * 3_600_000
const ictDayKey = (ms: number) => new Date(ms + ICT_OFFSET_MS).toISOString().slice(0, 10)

export function first(now = Date.now()): Held {
  const ictDayStart = Math.floor((now + ICT_OFFSET_MS) / 86_400_000) * 86_400_000 - ICT_OFFSET_MS
  const elapsedToday = Math.max(0, now - ictDayStart)
  // Keep same-day shop timestamps inside today's Asia/Ho_Chi_Minh calendar day even during 00:00–05:00 ICT.
  const todayAt = (hoursAgo: number) => {
    const desired = now - hoursAgo * 3_600_000
    if (desired >= ictDayStart) return desired
    const fraction = Math.max(0, Math.min(1, 1 - hoursAgo / 6))
    return ictDayStart + Math.floor(elapsedToday * fraction)
  }
  const today = ictDayKey(now)
  const yesterday = ictDayKey(now - 86_400_000)
  const weekAgo = ictDayKey(now - 7 * 86_400_000)
  const nextWeek = ictDayKey(now + 7 * 86_400_000)
  const empty = bare({ name: SHOP_NAME, lang: 'vi', currency: 'VND', zone: 'Asia/Ho_Chi_Minh' }, { id: 'linh', name: 'Linh Phạm' })

  const roles: Role[] = [
    {
      id: 'r-seller',
      name: 'Bán hàng',
      icon: 'Handshake',
      order: 1,
      by: 'linh',
      at: now,
      opens: ['orders', 'till', 'inbox', 'customers', 'goods', 'buying', 'supply', 'tables', 'talk', 'docs', 'files', 'calendar', 'daily', 'ways', 'deliver', 'profit'],
      parts: { orders: WORK, customers: WORK, docs: READ, files: WORK, days: WORK, checks: OWNLY, hours: OWNLY, outside: READ },
      tables: {
        products: { sees: 'all', add: true, change: true, columns: { cost: 'hidden' } },
        customers: WORK,
        suppliers: READ,
      },
      rest: { ...READ, money: 'hidden' },
      cuts: true,
    },
    {
      id: 'r-accountant',
      name: 'Kế toán',
      icon: 'Calculator',
      order: 2,
      by: 'linh',
      at: now,
      opens: ['orders', 'buying', 'supply', 'money', 'debts', 'cash', 'bank', 'profit', 'time', 'pay', 'tables', 'docs', 'files', 'numbers', 'daily', 'ways', 'customers', 'goods', 'till'],
      parts: { orders: WORK, bills: FULL, wages: FULL, hours: FULL, docs: READ, files: WORK, numbers: FULL, days: WORK, customers: READ, checks: OWNLY },
      tables: {
        products: READ,
        customers: READ,
        suppliers: READ,
      },
      rest: FULL,
    },
    {
      id: 'r-warehouse',
      name: 'Thủ kho',
      icon: 'Warehouse',
      order: 3,
      by: 'linh',
      at: now,
      opens: ['orders', 'buying', 'supply', 'stock', 'goods', 'deliver', 'tables', 'files', 'docs', 'daily', 'ways'],
      parts: { orders: { sees: 'all', change: true }, docs: READ, files: WORK, checks: OWNLY, hours: OWNLY, days: OWNLY },
      tables: {
        products: { ...WORK, columns: { cost: 'hidden' } },
        suppliers: READ,
        customers: READ,
      },
      rest: { ...READ, money: 'hidden' },
    },
    {
      id: 'r-product',
      name: 'Sản phẩm',
      icon: 'Package',
      order: 4,
      by: 'linh',
      at: now,
      opens: ['goods', 'supply', 'words', 'stock', 'buying', 'shop', 'tables', 'files', 'docs', 'daily', 'ways'],
      parts: { docs: READ, files: WORK, checks: OWNLY, hours: OWNLY, days: OWNLY },
      tables: {
        products: WORK,
        suppliers: WORK,
        customers: { sees: 'none' },
      },
      rest: { ...READ, money: 'hidden' },
    },
    {
      id: 'r-deputy',
      name: 'Phó cửa hàng',
      icon: 'Shield',
      order: 5,
      by: 'linh',
      at: now,
      deputy: true,
      opens: ['orders', 'till', 'goods', 'buying', 'supply', 'yes', 'stock', 'tables', 'docs', 'files', 'daily', 'ways'],
      parts: { orders: WORK, docs: READ, files: WORK, checks: OWNLY, hours: OWNLY, days: OWNLY },
      tables: { products: WORK, suppliers: WORK, customers: READ },
      rest: { ...READ, money: 'hidden' },
    },
    {
      id: 'r-till',
      name: 'Thu ngân',
      icon: 'Handshake',
      order: 6,
      by: 'linh',
      at: now,
      opens: ['orders', 'till', 'customers', 'docs', 'daily', 'ways'],
      parts: { orders: WORK, customers: WORK, docs: READ, checks: OWNLY, hours: OWNLY, days: OWNLY },
      tables: { products: { sees: 'all', columns: { cost: 'hidden' } }, customers: WORK },
      rest: { ...READ, money: 'hidden' },
    },
  ]

  const people: Person[] = [
    { id: 'linh', name: 'Linh Phạm', role: 'Chủ cửa hàng', team: 'Quản lý', email: 'linh@nhagommoc.example', access: 'owner', presence: 'here', toured: 1 },
    { id: 'khoa', name: 'Khoa Trần', role: 'Kế toán', team: 'Văn phòng', email: 'khoa@nhagommoc.example', access: 'member', boss: 'linh', roles: ['r-accountant'], presence: 'here', toured: 1 },
    { id: 'my', name: 'My Nguyễn', role: 'Nhân viên bán hàng', team: 'Bán hàng', email: 'my@nhagommoc.example', access: 'member', boss: 'linh', roles: ['r-seller'], presence: 'here', toured: 1 },
    { id: 'nam', name: 'Nam Lê', role: 'Nhân viên bán hàng', team: 'Bán hàng', email: 'nam@nhagommoc.example', access: 'member', boss: 'linh', roles: ['r-seller'], presence: 'here', toured: 1 },
    { id: 'hung', name: 'Hùng Võ', role: 'Thủ kho', team: 'Kho', email: 'hung@nhagommoc.example', access: 'member', boss: 'linh', roles: ['r-warehouse'], presence: 'here', toured: 1 },
    { id: 'thu', name: 'Thu Đặng', role: 'Sản phẩm', team: 'Sản phẩm', email: 'thu@nhagommoc.example', access: 'member', boss: 'linh', roles: ['r-product'], presence: 'here', toured: 1 },
    { id: 'phu', name: 'Phú Hoàng', role: 'Phó cửa hàng', team: 'Quản lý', email: 'phu@nhagommoc.example', access: 'member', boss: 'linh', roles: ['r-deputy'], presence: 'here', toured: 1 },
    { id: 'cai', name: 'Cải Bùi', role: 'Thu ngân', team: 'Bán hàng', email: 'cai@nhagommoc.example', access: 'member', boss: 'linh', roles: ['r-till'], presence: 'here', toured: 1 },
  ]

  const productsTable: Table = {
    id: 'products',
    name: 'Sản phẩm',
    one: 'Sản phẩm',
    icon: 'Package:action',
    order: 1,
    star: true,
    by: 'linh',
    at: now,
    fields: [
      field('name', 'Sản phẩm', 'text'),
      field('picture', 'Hình', 'picture'),
      field('group', 'Nhóm', 'choice', {
        options: [
          { id: 'light', label: 'Đèn trang trí', tone: 'action' },
          { id: 'decor', label: 'Gốm sứ', tone: 'info' },
          { id: 'kitchen', label: 'Nhà bếp', tone: 'warn' },
          { id: 'table', label: 'Bàn trà', tone: 'ok' },
        ],
      }),
      field('price', 'Giá bán', 'money', { currency: 'VND' }),
      field('was', 'Giá cũ', 'money', { currency: 'VND' }),
      field('cost', 'Giá vốn', 'money', { currency: 'VND' }),
      field('here', 'Tồn kho', 'number'),
      field('low', 'Đặt khi còn', 'number'),
      field('pack', 'Số trong thùng', 'number'),
      field('code', 'Mã vạch', 'text'),
      field('size', 'Kích thước', 'text'),
      field('made', 'Chất liệu', 'text'),
      field('from', 'Nhà cung cấp', 'link', { to: 'suppliers' }),
      field('place', 'Để ở', 'text'),
      field('about', 'Mô tả', 'long'),
      field('online', 'Bán trên web', 'check'),
    ],
    views: [
      { id: 'all', name: 'Tất cả', kind: 'grid', tests: [], sort: [], hidden: ['picture', 'about', 'place', 'pack', 'size', 'made'], frozen: 1 },
      { id: 'order', name: 'Cần đặt', kind: 'shelf', tests: [{ field: 'here', is: 'short' }], sort: [], hidden: [] },
    ],
    stock: { field: 'here', low: 'low', pack: 'pack', place: 'place', from: 'from', cost: 'cost', moves: [] },
    sell: { price: 'price', was: 'was', group: 'group', picture: 'picture', code: 'code', words: 'about', facts: ['size', 'made'], online: 'online', needs: ['words', 'field:size'] },
  }

  const customersTable: Table = {
    id: 'customers',
    name: 'Khách hàng',
    one: 'Khách hàng',
    icon: 'Users:info',
    order: 2,
    star: true,
    by: 'linh',
    at: now,
    fields: [
      field('name', 'Tên', 'text'),
      field('kind', 'Loại khách', 'choice', {
        options: [
          { id: 'home', label: 'Khách lẻ', tone: 'neutral' },
          { id: 'hotel', label: 'Khách sạn', tone: 'action' },
          { id: 'interiors', label: 'Thiết kế nội thất', tone: 'info' },
        ],
      }),
      field('phone', 'Điện thoại', 'phone'),
      field('email', 'Email', 'email'),
      field('address', 'Địa chỉ', 'text'),
      field('days', 'Số ngày trả tiền', 'number'),
      field('limit', 'Hạn mức nợ', 'money', { currency: 'VND' }),
      field('who', 'Người phụ trách', 'person'),
      field('note', 'Ghi chú', 'long'),
    ],
    views: [{ id: 'all', name: 'Tất cả', kind: 'grid', tests: [], sort: [], hidden: [] }],
  }

  const suppliersTable: Table = {
    id: 'suppliers',
    name: 'Nhà cung cấp',
    one: 'Nhà cung cấp',
    icon: 'Truck:warn',
    order: 3,
    by: 'linh',
    at: now,
    fields: [
      field('name', 'Tên', 'text'),
      field('phone', 'Điện thoại', 'phone'),
      field('email', 'Email', 'email'),
      field('lead', 'Số ngày giao', 'number'),
      field('days', 'Số ngày trả tiền', 'number'),
      field('who', 'Người liên hệ', 'person'),
      field('about', 'Ghi chú', 'long'),
    ],
    views: [{ id: 'all', name: 'Tất cả', kind: 'grid', tests: [], sort: [], hidden: [] }],
  }

  const rows: Row[] = [
    {
      id: 'p-lamp',
      table: 'products',
      order: 1,
      by: 'linh',
      at: now - 86_400_000,
      made: now - 10 * 86_400_000,
      lots: { by: 'first', on: weekAgo, at: now - 7 * 86_400_000 },
      values: {
        name: 'Đèn bàn gốm Bát Tràng',
        group: 'light',
        price: 1_200_000,
        cost: 720_000,
        here: { n: 10, on: weekAgo, at: now - 7 * 86_400_000, by: 'linh' },
        low: 3,
        pack: 4,
        code: '8936001000010',
        size: '28 × 28 × 42 cm',
        made: 'Gốm men rạn, chao vải lanh',
        from: ['sup-gom'],
        place: WAREHOUSE_NAME,
        about: 'Đèn bàn thân gốm nung thủ công, ánh sáng vàng ấm phù hợp phòng ngủ và phòng khách.',
        online: true,
      },
    },
    {
      id: 'p-vase',
      table: 'products',
      order: 2,
      by: 'linh',
      at: now - 86_400_000,
      made: now - 10 * 86_400_000,
      lots: { by: 'first', on: weekAgo, at: now - 7 * 86_400_000 },
      values: {
        name: 'Bình hoa sứ trắng 30cm',
        group: 'decor',
        price: 650_000,
        cost: 380_000,
        here: { n: 8, on: weekAgo, at: now - 7 * 86_400_000, by: 'linh' },
        low: 3,
        pack: 6,
        code: '8936001000027',
        size: '16 × 16 × 30 cm',
        made: 'Sứ tráng men mờ',
        from: ['sup-gom'],
        place: WAREHOUSE_NAME,
        about: 'Bình cắm hoa dáng trụ tối giản, miệng loe nhẹ dễ cắm hoa cành dài.',
        online: true,
      },
    },
    {
      id: 'p-pot',
      table: 'products',
      order: 3,
      by: 'linh',
      at: now - 86_400_000,
      made: now - 10 * 86_400_000,
      lots: { by: 'first', on: weekAgo, at: now - 7 * 86_400_000 },
      values: {
        name: 'Nồi gang tráng men 24cm',
        group: 'kitchen',
        price: 2_400_000,
        cost: 1_550_000,
        here: { n: 0, on: weekAgo, at: now - 7 * 86_400_000, by: 'linh' },
        low: 2,
        pack: 2,
        code: 'GD-NOI-03',
        size: '24 × 24 × 12 cm',
        made: 'Gang đúc nguyên khối phủ men gốm',
        from: ['sup-gd'],
        place: WAREHOUSE_NAME,
        about: 'Nồi gang giữ nhiệt lâu, dùng được trên bếp từ và lò nướng.',
        online: true,
      },
    },
    {
      id: 'p-tray',
      table: 'products',
      order: 4,
      by: 'linh',
      at: now - 86_400_000,
      made: now - 10 * 86_400_000,
      lots: { by: 'first', on: weekAgo, at: now - 7 * 86_400_000 },
      values: {
        name: 'Khay trà tre ép thủ công',
        group: 'table',
        price: 450_000,
        cost: 260_000,
        here: { n: 15, on: weekAgo, at: now - 7 * 86_400_000, by: 'linh' },
        low: 5,
        pack: 10,
        code: '8936001000041',
        size: '38 × 24 × 4 cm',
        made: 'Tre già ép nhiệt phủ dầu tự nhiên',
        from: ['sup-gom'],
        place: WAREHOUSE_NAME,
        about: 'Khay trà mặt phẳng chống cong vênh, viền bo tròn dễ cầm nắm.',
        online: true,
      },
    },
    // Customers
    {
      id: 'c-hoa',
      table: 'customers',
      order: 1,
      by: 'my',
      at: now - 86_400_000,
      made: now - 5 * 86_400_000,
      values: {
        name: 'Chị Hoa Đặng',
        kind: 'home',
        phone: '0901234501',
        email: 'hoa.dang@example.test',
        address: '45 Lê Văn Sỹ, Quận 3, TP.HCM',
        days: 7,
        limit: 15_000_000,
        who: ['my'],
      },
    },
    {
      id: 'c-tuan',
      table: 'customers',
      order: 2,
      by: 'nam',
      at: now - 86_400_000,
      made: now - 5 * 86_400_000,
      values: {
        name: 'Anh Tuấn Bùi',
        kind: 'home',
        phone: '0901234502',
        email: 'tuan.bui@example.test',
        address: '120 Nguyễn Đình Chiểu, Quận 3, TP.HCM',
        days: 14,
        limit: 20_000_000,
        who: ['nam'],
      },
    },
    {
      id: 'c-hotel',
      table: 'customers',
      order: 3,
      by: 'linh',
      at: now - 86_400_000,
      made: now - 15 * 86_400_000,
      values: {
        name: 'Khách sạn Mây Trắng',
        kind: 'hotel',
        phone: '02839112233',
        email: 'muahang@maytrang.example.test',
        address: '88 Đồng Khởi, Quận 1, TP.HCM',
        days: 15,
        limit: 50_000_000,
        who: ['my'],
      },
    },
    // Suppliers
    {
      id: 'sup-gom',
      table: 'suppliers',
      order: 1,
      by: 'linh',
      at: now - 10 * 86_400_000,
      made: now - 10 * 86_400_000,
      values: {
        name: 'Xưởng Gốm Sông Hồng',
        phone: '02438741100',
        email: 'donhang@gomsonghong.example.test',
        lead: 5,
        days: 15,
        who: ['linh'],
        about: 'Cung cấp đèn gốm, bình sứ, khay trà.',
      },
    },
    {
      id: 'sup-gd',
      table: 'suppliers',
      order: 2,
      by: 'linh',
      at: now - 10 * 86_400_000,
      made: now - 10 * 86_400_000,
      values: {
        name: 'Công ty Gia Dụng Phương Nam',
        phone: '02837209988',
        email: 'banhang@phuongnamgd.example.test',
        lead: 4,
        days: 30,
        who: ['linh'],
        about: 'Nồi gang, dụng cụ nhà bếp cao cấp.',
      },
    },
    {
      id: 'sup-bep',
      table: 'suppliers',
      order: 3,
      by: 'linh',
      at: now - 10 * 86_400_000,
      made: now - 10 * 86_400_000,
      values: {
        name: 'Nhà Phân Phối Bếp Việt',
        phone: '02838445566',
        email: 'sale@bepviet.example.test',
        lead: 3,
        days: 15,
        who: ['linh'],
        about: 'Nhà cung cấp dự phòng cho nồi gang và đồ bếp.',
      },
    },
  ]

  const batches: Batch[] = [
    { id: 'lot-lamp', row: 'p-lamp', code: 'LO-DEN-01', came: weekAgo, cents: 720_000, from: 'sup-gom', by: 'linh', at: now - 7 * 86_400_000 },
    { id: 'lot-vase', row: 'p-vase', code: 'LO-BINH-01', came: weekAgo, cents: 380_000, from: 'sup-gom', by: 'linh', at: now - 7 * 86_400_000 },
    { id: 'lot-tray', row: 'p-tray', code: 'LO-KHAY-01', came: weekAgo, cents: 260_000, from: 'sup-gom', by: 'linh', at: now - 7 * 86_400_000 },
  ]

  const trips: Trip[] = [
    { id: 'tr-lamp-in', row: 'p-lamp', batch: 'lot-lamp', do: 'in', n: 12, on: weekAgo, place: WAREHOUSE_NAME, by: 'linh', at: now - 7 * 86_400_000 },
    { id: 'tr-vase-in', row: 'p-vase', batch: 'lot-vase', do: 'in', n: 10, on: weekAgo, place: WAREHOUSE_NAME, by: 'linh', at: now - 7 * 86_400_000 },
    { id: 'tr-tray-in', row: 'p-tray', batch: 'lot-tray', do: 'in', n: 25, on: weekAgo, place: WAREHOUSE_NAME, by: 'linh', at: now - 7 * 86_400_000 },
    { id: 'tr-tuan-lamp', row: 'p-lamp', batch: 'lot-lamp', do: 'out', n: 2, on: today, place: WAREHOUSE_NAME, order: 'ord-tuan-1', by: 'hung', at: todayAt(2) },
    { id: 'tr-tuan-vase', row: 'p-vase', batch: 'lot-vase', do: 'out', n: 2, on: today, place: WAREHOUSE_NAME, order: 'ord-tuan-1', by: 'hung', at: todayAt(2) },
    { id: 'tr-hotel-tray', row: 'p-tray', batch: 'lot-tray', do: 'out', n: 10, on: today, place: WAREHOUSE_NAME, order: 'ord-hotel-1', by: 'hung', at: todayAt(3) },
  ]

  const supplies: Supply[] = [
    {
      id: 'list-sup-gd',
      name: 'Bảng giá Phương Nam',
      seller: 'sup-gd',
      currency: 'VND',
      days: 30,
      way: 'file',
      read: now - 3_600_000,
      reads: [{ id: 'r-gd-1', at: now - 3_600_000, by: 'linh', many: 2, file: 'phuongnam-gia.csv' }],
      lines: [
        { code: 'PN-NOI24', name: 'Nồi gang tráng men 24cm', bars: 'GD-NOI-03', has: true, left: 12, price: 1_500_000, sell: 2_400_000 },
        { code: 'PN-CHAO26', name: 'Chảo gang chống dính 26cm', has: true, left: 20, price: 850_000 },
      ],
      changes: [],
      by: 'linh',
      at: now - 3_600_000,
    },
    {
      id: 'list-sup-bep',
      name: 'Bảng giá Bếp Việt',
      seller: 'sup-bep',
      currency: 'VND',
      days: 30,
      way: 'file',
      read: now - 3_600_000,
      reads: [{ id: 'r-bep-1', at: now - 3_600_000, by: 'linh', many: 1, file: 'bepviet-gia.csv' }],
      lines: [
        { code: 'BV-NOI24', name: 'Nồi gang tráng men 24cm', bars: 'GD-NOI-03', has: true, left: 6, price: 1_580_000, sell: 2_400_000 },
      ],
      changes: [],
      by: 'linh',
      at: now - 3_600_000,
    },
  ]

  const pairs: Pair[] = [
    {
      id: pairId('sup-gd', 'PN-NOI24'),
      seller: 'sup-gd',
      code: 'PN-NOI24',
      by: 'linh',
      at: now - 3_600_000,
      steps: [{ id: 'pair-gd-1', to: 'held', row: 'p-pot', by: 'linh', at: now - 3_600_000, how: 'barcode', score: 100 }],
    },
    {
      id: pairId('sup-bep', 'BV-NOI24'),
      seller: 'sup-bep',
      code: 'BV-NOI24',
      by: 'linh',
      at: now - 3_600_000,
      steps: [{ id: 'pair-bep-1', to: 'held', row: 'p-pot', by: 'linh', at: now - 3_600_000, how: 'barcode', score: 100 }],
    },
  ]

  const threads: Thread[] = [
    {
      id: 'th-hoa-1',
      wire: 'web',
      state: 'open',
      subject: 'Hỏi mua nồi gang và đèn bàn',
      who: { name: 'Chị Hoa Đặng', phone: '0901234501' },
      row: 'c-hoa',
      whose: 'my',
      at: now - 600_000,
      made: now - 600_000,
      since: now - 600_000,
      heard: now - 600_000,
      read: {},
    },
  ]

  const turns: Turn[] = [
    {
      id: 'turn-hoa-1',
      thread: 'th-hoa-1',
      way: 'in',
      by: '',
      words: 'Chào shop, mình muốn đặt 1 Nồi gang tráng men 24cm và 1 Đèn bàn gốm Bát Tràng giao về 45 Lê Văn Sỹ, Quận 3 nhé.',
      at: now - 600_000,
    },
  ]

  const orders: Order[] = [
    {
      id: 'ord-tuan-1',
      number: 'DH-1001',
      who: 'Anh Tuấn Bùi',
      row: 'c-tuan',
      from: 'chat',
      state: 'over',
      currency: 'VND',
      taxIn: true,
      place: '120 Nguyễn Đình Chiểu, Quận 3, TP.HCM',
      lines: [
        { id: 'ol-1', stock: 'p-lamp', words: 'Đèn bàn gốm Bát Tràng', count: 2, price: 1_200_000, tax: '0' },
        { id: 'ol-2', stock: 'p-vase', words: 'Bình hoa sứ trắng 30cm', count: 2, price: 650_000, tax: '0' },
      ],
      steps: [
        { id: 'st-1', to: 'draft', by: 'nam', at: todayAt(4) },
        { id: 'st-2', to: 'confirmed', by: 'nam', at: todayAt(3) },
        { id: 'st-3', to: 'ready', by: 'hung', at: todayAt(2 + 10 / 60) },
        { id: 'st-4', to: 'over', by: 'nam', at: todayAt(2) },
      ],
      whose: 'nam',
      by: 'nam',
      at: todayAt(4),
    },
    {
      id: 'ord-hotel-1',
      number: 'DH-1002',
      who: 'Khách sạn Mây Trắng',
      row: 'c-hotel',
      state: 'over',
      currency: 'VND',
      taxIn: true,
      lines: [
        { id: 'ol-h1', stock: 'p-tray', words: 'Khay trà tre ép thủ công', count: 10, price: 450_000, tax: '0' },
      ],
      steps: [
        { id: 'sth-1', to: 'draft', by: 'my', at: todayAt(5) },
        { id: 'sth-2', to: 'confirmed', by: 'my', at: todayAt(4) },
        { id: 'sth-3', to: 'over', by: 'my', at: todayAt(3) },
      ],
      whose: 'my',
      by: 'my',
      at: todayAt(5),
    },
  ]

  const bills: Bill[] = [
    {
      id: 'bill-tuan-1',
      number: 'HD-1001',
      way: 'in',
      state: 'sent',
      order: 'ord-tuan-1',
      who: 'Anh Tuấn Bùi',
      row: 'c-tuan',
      currency: 'VND',
      tax: '0',
      taxIn: true,
      sent: yesterday,
      due: nextWeek,
      lines: [
        { id: 'bl-1', words: 'Đèn bàn gốm Bát Tràng', count: 2, price: 1_200_000 },
        { id: 'bl-2', words: 'Bình hoa sứ trắng 30cm', count: 2, price: 650_000 },
      ],
      by: 'nam',
      at: now - 86_400_000,
    },
    {
      id: 'bill-hotel-1',
      number: 'HD-1002',
      way: 'in',
      state: 'sent',
      order: 'ord-hotel-1',
      who: 'Khách sạn Mây Trắng',
      row: 'c-hotel',
      currency: 'VND',
      tax: '0',
      taxIn: true,
      sent: weekAgo,
      due: yesterday,
      lines: [
        { id: 'bl-h1', words: 'Khay trà tre ép thủ công', count: 10, price: 450_000 },
      ],
      by: 'my',
      at: now - 7 * 86_400_000,
    },
  ]

  const buys: Buy[] = [
    {
      id: 'buy-gom-1',
      number: 'PO-1001',
      from: 'sup-gom',
      who: 'Xưởng Gốm Sông Hồng',
      state: 'in',
      currency: 'VND',
      day: weekAgo,
      due: nextWeek,
      placed: { at: now - 8 * 86_400_000, by: 'linh' },
      steps: [
        { to: 'draft', by: 'linh', at: now - 8 * 86_400_000 },
        { to: 'in', by: 'hung', at: now - 7 * 86_400_000 },
      ],
      lines: [
        { id: 'byl-1', stock: 'p-lamp', words: 'Đèn bàn gốm Bát Tràng', count: 10, price: 720_000, batch: 'lot-lamp' },
      ],
      by: 'linh',
      at: now - 8 * 86_400_000,
    },
  ]

  const accounts: Account[] = [
    { id: 'acc-vcb', name: 'Vietcombank Kinh Doanh', number: '0011008899', bankBin: '970436', currency: 'VND', at: now - 10 * 86_400_000, by: 'linh' },
  ]

  const entries: Entry[] = [
    {
      id: 'be-hotel-1',
      account: 'acc-vcb',
      statement: '',
      n: 1,
      on: today,
      cents: 2_000_000,
      words: 'KHACH SAN MAY TRANG CHUYEN KHOAN HD-1002',
      who: 'Khách sạn Mây Trắng',
      by: 'khoa',
      at: todayAt(0.5),
    },
  ]

  const drawers: Drawer[] = [
    {
      id: 'dr-q3',
      till: SHOWROOM_NAME,
      currency: 'VND',
      at: todayAt(4),
      by: 'my',
      float: 2_000_000,
      moves: [],
    },
  ]

  const site: Site = {
    id: 'shop',
    kind: 'shop',
    key: newKey(),
    on: true,
    by: 'linh',
    at: now - 10 * 86_400_000,
    shop: {
      tagline: { en: 'Handcrafted Vietnamese home goods', vi: 'Đồ gia dụng & gốm sứ thủ công' },
      title: { en: SHOP_NAME, vi: SHOP_NAME },
      line: { en: 'Ceramics, lamps and kitchenware for warm homes.', vi: 'Gốm sứ, đèn bàn và đồ bếp cho ngôi nhà ấm áp.' },
      langs: ['vi', 'en'],
      hours: '08:30–20:30',
      places: [
        { id: SHOWROOM_ID, name: { en: SHOWROOM_NAME, vi: SHOWROOM_NAME }, address: '18 Võ Văn Tần, Quận 3, TP.HCM' },
        { id: WAREHOUSE_ID, name: { en: WAREHOUSE_NAME, vi: WAREHOUSE_NAME }, address: '92 Xa lộ Hà Nội, TP. Thủ Đức', store: true },
      ],
      ways: [
        { id: 'door', name: { en: 'Home delivery', vi: 'Giao tận nhà' }, price: 35_000, free: 2_000_000, days: [1, 3] },
        { id: 'express', name: { en: 'Same-day courier', vi: 'Giao nhanh trong ngày' }, price: 65_000, days: [0, 1] },
        { id: 'fetch', name: { en: 'Store pickup', vi: 'Nhận tại cửa hàng' }, pickup: true, days: [0, 1] },
      ],
      closes: 17,
      pays: ['delivery', 'transfer'],
      bank: `${SHOP_NAME}\nVietcombank · 0071 0012 38899`,
      seller: `${SHOP_NAME}, 18 Võ Văn Tần, Quận 3, TP.HCM`,
    },
  }

  const house: House = {
    ...empty.house![0]!,
    name: SHOP_NAME,
    line: 'Đồ gia dụng & gốm sứ thủ công',
    look: 'moss',
    frame: 'side',
    lang: 'vi',
    currency: 'VND',
    zone: 'Asia/Ho_Chi_Minh',
    me: 'linh',
    sellsTheirs: true,
    stores: [
      { id: WAREHOUSE_NAME, name: WAREHOUSE_NAME, main: true, line: '92 Xa lộ Hà Nội, TP. Thủ Đức' },
      { id: SHOWROOM_NAME, name: SHOWROOM_NAME, line: '18 Võ Văn Tần, Quận 3, TP.HCM' },
    ],
    till: {
      names: [SHOWROOM_NAME],
      tax: '0',
      taxIn: true,
      foot: 'Cảm ơn quý khách đã mua sắm tại Nhà Gốm Mộc',
      selling: {
        caps: { 'r-seller': 5000 },
        band: 1000,
        sellZero: true,
      },
    },
  }

  const shop: Held = {
    ...empty,
    house: [house],
    role: roles,
    person: people,
    table: [productsTable, customersTable, suppliersTable, ...(empty.table ?? []).map((one, n) => ({ ...one, order: 4 + n }))],
    row: rows,
    batch: batches,
    trip: trips,
    supply: supplies,
    pair: pairs,
    thread: threads,
    turn: turns,
    order: orders,
    bill: bills,
    buy: buys,
    account: accounts,
    entry: entries,
    drawer: drawers,
    site: [site],
  }
  return process.env.JOURNEY_BIG ? monthOld(shop, now) : shop
}

const PIECES = ['Bình hoa men', 'Chén trà sứ', 'Tô canh men', 'Đĩa sứ vẽ tay', 'Lọ gốm', 'Ấm chén', 'Tượng gốm', 'Chậu cây sứ', 'Hũ gạo gốm', 'Cốc sứ'], GLAZES = ['ngọc', 'rạn', 'lam', 'nâu', 'trắng', 'hoả biến', 'tro']
/** The same shop after a month: 500 products, 150 more customers, and 50 orders on each of the last 30 days, half of them at the counter. All of
 *  them are paid and gone before today, so what a journey counts for today stays the same. `JOURNEY_BIG=1` in front of a journey switches it on. */
function monthOld(shop: Held, now: number): Held {
  const DAY = 86_400_000, like = shop.row!.find((one) => one.id === 'p-vase')!, buyer = shop.row!.find((one) => one.id === 'c-hoa')!, had = shop.row!.filter((one) => one.table === 'products').length
  const morning = Math.floor((now + ICT_OFFSET_MS) / DAY) * DAY - ICT_OFFSET_MS
  const since = morning - 40 * DAY, goods = Array.from({ length: 500 - had }, (_, n): Row => ({ ...like, lots: { by: 'first', on: ictDayKey(since), at: since }, id: `m-${n}`, order: 100 + n, at: now - 40 * DAY, made: now - 60 * DAY, values: {
    name: `${PIECES[n % 10]} ${GLAZES[n % 7]} ${10 + (n % 41)}cm`, group: like.values.group, price: 90_000 + (n % 60) * 15_000, cost: 50_000 + (n % 60) * 9_000, low: 2, code: `NGM-${1000 + n}`, place: WAREHOUSE_NAME,
    here: { n: 5 + (n % 30), on: ictDayKey(since), at: since, by: 'linh' } } }))
  const people = Array.from({ length: 150 }, (_, n): Row => ({ ...buyer, id: `mc-${n}`, order: 100 + n, values: { ...buyer.values, name: `Khách ${String(n + 1).padStart(3, '0')}`, phone: `09${String(10_000_000 + n * 7919).slice(0, 8)}`, email: '' } }))
  const order: Order[] = [], payment: Payment[] = [], drawer: Drawer[] = [], trip: Trip[] = [], gone = new Map<string, number>()
  for (let day = 30; day > 0; day--) {
    const start = morning - day * DAY + 9 * 3_600_000, counter: Drawer = { id: `m-dr-${day}`, till: SHOWROOM_NAME, currency: 'VND', at: start, by: 'my', float: 2_000_000, moves: [] }
    let cash = 0
    for (let n = 0; n < 50; n++) {
      const key = (30 - day) * 50 + n, at = start + n * 600_000, here = n % 2 === 0, who = people[(key * 7) % 150]!, by = here ? 'my' : 'nam'
      const lines = Array.from({ length: 1 + (key % 3) }, (_, k) => { const one = goods[(key * 13 + k * 37) % goods.length]!; return { id: `l${k}`, stock: one.id, words: String(one.values.name), count: 1 + ((key + k) % 2), price: one.values.price as number, tax: '0' } })
      const amount = lines.reduce((sum, one) => sum + one.count * one.price, 0), id = `m-o-${key}`
      order.push({ id, number: here ? `BH-${10_000 + key}` : `DH-${20_000 + key}`, who: here ? '' : String(who.values.name), ...(here ? { drawer: counter.id } : { row: who.id }), state: 'over', currency: 'VND', taxIn: true, lines, steps: [{ id: 's1', to: 'over', by, at }], whose: by, by, at })
      payment.push({ id: `m-p-${key}`, dir: 'in', way: here ? 'cash' : 'transfer', for: 'rest', amount, currency: 'VND', order: id, by, at, ...(here ? { drawer: counter.id } : {}) })
      if (here) cash += amount
      // What was sold leaves the shelf it lay on, and takes its cost along.
      for (const one of lines) { gone.set(one.stock, (gone.get(one.stock) ?? 0) + one.count); trip.push({ id: `m-t-${key}-${one.id}`, row: one.stock, batch: `b-${one.stock}`, do: 'out', n: one.count, on: ictDayKey(at), place: WAREHOUSE_NAME, order: id, by, at }) }
    }
    drawer.push({ ...counter, closed: { at: start + 10 * 3_600_000, by: 'my', count: 2_000_000 + cash, expected: 2_000_000 + cash } })
  }
  // Enough came in for all of that, and for what still lies there.
  const batch = goods.map((one): Batch => ({ id: `b-${one.id}`, row: one.id, code: `LO-${one.id}`, came: ictDayKey(since), cents: one.values.cost as number, from: 'sup-gom', by: 'linh', at: since }))
  const came = goods.map((one, n): Trip => ({ id: `m-in-${n}`, row: one.id, batch: `b-${one.id}`, do: 'in', n: 5 + (n % 30) + (gone.get(one.id) ?? 0), on: ictDayKey(since), place: WAREHOUSE_NAME, by: 'linh', at: since }))
  return { ...shop, batch: [...shop.batch!, ...batch], trip: [...came, ...trip, ...shop.trip!], row: [...shop.row!, ...goods, ...people], order: [...shop.order!, ...order], payment: [...(shop.payment ?? []), ...payment], drawer: [...drawer, ...shop.drawer!] }
}
