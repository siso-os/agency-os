// uihub: siso:bos-record-grid
// Demos and all 15 edge cases for RecordGrid: parts dealer stock list, law firm time entries, restaurant menu prices,
// 100k rows, locked month, refused save, conflict, empty, loading, error.
import { pause } from '../core/pause.ts'
import { useState } from 'react'
import { Check, Trash2 } from 'lucide-react'
import { defineDemo, w } from '../core/types.ts'
import { HUGE, LONG_NAME, NEGATIVE, RTL_NAME, many } from '../core/fixtures.ts'
import { around } from '../game/demos.tsx'
import { RecordGrid } from './record-grid.tsx'
import type { GridColumn, GridLinkValue, GridPerson, RecordGridProps } from './types.ts'

export interface PartRow {
  id: string
  sku: string
  name: string
  category: string
  tags: string[]
  qty: number
  unitPrice: number
  updated: string
  buyer: GridPerson
  active: boolean
  supplier: GridLinkValue
  notes: string
  lockedMonth?: boolean
}

const BUYERS: GridPerson[] = [
  { id: 'an', name: 'Nguyễn Văn An' },
  { id: 'ha', name: 'Võ Thanh Hà' },
  { id: 'khoa', name: 'Phạm Minh Khoa' },
]

const SUPPLIERS: GridLinkValue[] = [
  { id: 's1', label: 'Harbour Parts Co', href: '#s1' },
  { id: 's2', label: 'Delta Bearings', href: '#s2' },
  { id: 's3', label: 'North Seal Supply', href: '#s3' },
]

const PARTS: PartRow[] = [
  { id: 'p1', sku: 'BRG-6204', name: 'Deep groove bearing 6204', category: 'bearings', tags: ['fast', 'oem'], qty: 42, unitPrice: 145_000, updated: '2026-12-20', buyer: BUYERS[0]!, active: true, supplier: SUPPLIERS[1]!, notes: 'Front axle standard' },
  { id: 'p2', sku: 'BLT-PK6', name: 'Ribbed drive belt 6PK1240', category: 'belts', tags: ['stock'], qty: 18, unitPrice: 280_000, updated: '2026-12-19', buyer: BUYERS[1]!, active: true, supplier: SUPPLIERS[0]!, notes: 'Keep 20 on shelf' },
  { id: 'p3', sku: 'FLT-OIL9', name: 'Spin-on oil filter HD-9', category: 'filters', tags: ['fast'], qty: 120, unitPrice: 95_000, updated: '2026-12-18', buyer: BUYERS[2]!, active: true, supplier: SUPPLIERS[2]!, notes: 'Box of 12' },
  { id: 'p4', sku: 'SL-442', name: 'Shaft seal 44x62x8 NBR', category: 'seals', tags: ['low'], qty: 4, unitPrice: 68_000, updated: '2026-11-30', buyer: BUYERS[0]!, active: true, supplier: SUPPLIERS[2]!, notes: 'Closed month entry', lockedMonth: true },
  { id: 'p5', sku: 'BRG-30206', name: 'Tapered roller bearing 30206', category: 'bearings', tags: ['oem'], qty: 15, unitPrice: 390_000, updated: '2026-12-21', buyer: BUYERS[1]!, active: false, supplier: SUPPLIERS[1]!, notes: 'Replaced next quarter' },
  { id: 'p6', sku: 'BLT-A42', name: 'V-belt classic A42', category: 'belts', tags: ['stock'], qty: 30, unitPrice: 72_000, updated: '2026-12-22', buyer: BUYERS[2]!, active: true, supplier: SUPPLIERS[0]!, notes: 'Compressor line' },
]

export function partsColumns(): GridColumn<PartRow>[] {
  return [
    { id: 'name', header: w('Tên phụ tùng', 'Part name'), type: 'text', width: 240 },
    { id: 'sku', header: w('Mã hàng', 'SKU'), type: 'text', width: 124, edit: false },
    {
      id: 'category',
      header: w('Nhóm', 'Category'),
      type: 'choice',
      width: 136,
      options: [
        { value: 'bearings', label: w('Vòng bi', 'Bearings'), tone: 'info' },
        { value: 'belts', label: w('Dây curoa', 'Belts'), tone: 'action' },
        { value: 'filters', label: w('Lọc', 'Filters'), tone: 'ok' },
        { value: 'seals', label: w('Phớt', 'Seals'), tone: 'warn' },
      ],
    },
    {
      id: 'tags',
      header: w('Nhãn', 'Tags'),
      type: 'multiChoice',
      width: 170,
      options: [
        { value: 'fast', label: w('Bán chạy', 'Fast'), tone: 'ok' },
        { value: 'oem', label: 'OEM', tone: 'info' },
        { value: 'stock', label: w('Dự phòng', 'Stock'), tone: 'neutral' },
        { value: 'low', label: w('Sắp hết', 'Low'), tone: 'crit' },
      ],
    },
    {
      id: 'qty',
      header: w('Tồn kho', 'Qty'),
      type: 'number',
      width: 96,
      total: 'sum',
      edit: (r) => (r.lockedMonth ? w('Đã khóa sổ tháng 11', 'November is closed') : true),
    },
    {
      id: 'unitPrice',
      header: w('Đơn giá', 'Unit price'),
      type: 'money',
      width: 140,
      edit: (r) => (r.lockedMonth ? w('Đã khóa sổ tháng 11', 'November is closed') : true),
    },
    {
      id: 'lineTotal',
      header: w('Thành tiền', 'Stock value'),
      type: 'calculated',
      numeric: true,
      width: 150,
      total: 'sum',
      compute: (r) => r.qty * r.unitPrice,
    },
    { id: 'updated', header: w('Cập nhật', 'Updated'), type: 'date', width: 132 },
    { id: 'buyer', header: w('Người phụ trách', 'Buyer'), type: 'person', width: 180, people: BUYERS },
    { id: 'active', header: w('Đang bán', 'Active'), type: 'boolean', width: 88 },
    { id: 'supplier', header: w('Nhà cung cấp', 'Supplier'), type: 'link', width: 176, links: SUPPLIERS },
    { id: 'notes', header: w('Ghi chú', 'Notes'), type: 'longText', width: 220 },
  ]
}

// Secondary demo: Law firm time entries
export interface TimeEntry {
  id: string
  matter: string
  lawyer: GridPerson
  status: string
  date: string
  hours: number
  rate: number
  billable: boolean
  notes: string
}

export const LAW_ENTRIES: TimeEntry[] = [
  { id: 't1', matter: 'Oakwood lease renewal', lawyer: BUYERS[0]!, status: 'billed', date: '2026-12-01', hours: 3.5, rate: 2_800_000, billable: true, notes: 'Redline schedule B' },
  { id: 't2', matter: 'Harbour vessel charter', lawyer: BUYERS[1]!, status: 'draft', date: '2026-12-18', hours: 2.0, rate: 3_200_000, billable: true, notes: 'Review indemnity clause' },
  { id: 't3', matter: 'Internal compliance audit', lawyer: BUYERS[2]!, status: 'draft', date: '2026-12-19', hours: 1.5, rate: 0, billable: false, notes: 'Quarterly check' },
]

export function lawColumns(): GridColumn<TimeEntry>[] {
  return [
    { id: 'matter', header: w('Vụ việc', 'Matter'), type: 'text', width: 220 },
    { id: 'lawyer', header: w('Luật sư', 'Lawyer'), type: 'person', width: 170, people: BUYERS },
    {
      id: 'status',
      header: w('Trạng thái', 'Status'),
      type: 'choice',
      width: 120,
      options: [
        { value: 'draft', label: w('Nháp', 'Draft'), tone: 'warn' },
        { value: 'billed', label: w('Đã xuất', 'Billed'), tone: 'ok' },
      ],
    },
    { id: 'date', header: w('Ngày', 'Date'), type: 'date', width: 130 },
    { id: 'hours', header: w('Giờ', 'Hours'), type: 'number', width: 90, total: 'sum', edit: (r) => (r.status === 'billed' ? w('Đã xuất hóa đơn', 'Already billed') : true) },
    { id: 'rate', header: w('Đơn giá/giờ', 'Rate'), type: 'money', width: 140 },
    { id: 'fee', header: w('Phí', 'Fee'), type: 'calculated', numeric: true, width: 150, total: 'sum', compute: (r) => (r.billable ? Math.round(r.hours * r.rate) : 0) },
    { id: 'billable', header: w('Tính phí', 'Billable'), type: 'boolean', width: 90 },
  ]
}

// Tertiary demo: Restaurant menu prices
export interface MenuRow {
  id: string
  dish: string
  section: string
  price: number
  cost: number
  available: boolean
}

export const MENU_ROWS: MenuRow[] = [
  { id: 'm1', dish: 'Phở bò tái chín', section: 'mains', price: 85_000, cost: 34_000, available: true },
  { id: 'm2', dish: 'Gỏi cuốn tôm thịt', section: 'starters', price: 55_000, cost: 19_000, available: true },
  { id: 'm3', dish: 'Cà phê sữa đá', section: 'drinks', price: 38_000, cost: 9_000, available: true },
]

export function menuColumns(): GridColumn<MenuRow>[] {
  return [
    { id: 'dish', header: w('Món', 'Dish'), type: 'text', width: 220 },
    {
      id: 'section',
      header: w('Mục', 'Section'),
      type: 'choice',
      width: 130,
      options: [
        { value: 'starters', label: w('Khai vị', 'Starters'), tone: 'info' },
        { value: 'mains', label: w('Món chính', 'Mains'), tone: 'action' },
        { value: 'drinks', label: w('Đồ uống', 'Drinks'), tone: 'ok' },
      ],
    },
    { id: 'price', header: w('Giá bán', 'Price'), type: 'money', width: 130 },
    { id: 'cost', header: w('Giá vốn', 'Cost'), type: 'money', width: 130 },
    { id: 'margin', header: w('Lãi gộp', 'Margin'), type: 'calculated', numeric: true, width: 130, total: 'sum', compute: (r) => r.price - r.cost },
    { id: 'available', header: w('Còn món', 'Available'), type: 'boolean', width: 96 },
  ]
}

function LiveGrid({ base }: { base: RecordGridProps<PartRow> }) {
  const [rows, setRows] = useState<PartRow[]>(base.rows)
  const [widths, setWidths] = useState<Record<string, number>>({})
  return (
    <RecordGrid
      {...base}
      rows={rows}
      columnWidths={widths}
      onColumnWidthsChange={setWidths}
      onChange={async (patch) => {
        await pause(140)
        if (patch.colId === 'qty' && typeof patch.value === 'number' && patch.value < 0) {
          return { ok: false, kind: 'refused', reason: w('Tồn kho không được âm', 'Quantity cannot be negative') }
        }
        if (patch.rowId === 'p2' && patch.colId === 'unitPrice') {
          return {
            ok: false,
            kind: 'conflict',
            serverValue: 295_000,
            serverVersion: 2,
            reason: w('Đã có người đổi giá trước bạn', 'Someone updated this price first'),
          }
        }
        setRows((prev) =>
          prev.map((row) => (row.id === patch.rowId ? { ...row, [patch.colId]: patch.value } : row)),
        )
        return { ok: true, value: patch.value }
      }}
      onCreateRow={async (draft) => {
        const id = `p-${Date.now()}`
        const created: PartRow = {
          id,
          sku: `NEW-${rows.length + 1}`,
          name: String(draft.name ?? w('Mục mới', 'New part')),
          category: String(draft.category ?? 'bearings'),
          tags: [],
          qty: Number(draft.qty ?? 0),
          unitPrice: Number(draft.unitPrice ?? 0),
          updated: '2026-12-23',
          buyer: BUYERS[0]!,
          active: true,
          supplier: SUPPLIERS[0]!,
          notes: String(draft.notes ?? ''),
        }
        setRows((prev) => [...prev, created])
        return { id, row: created }
      }}
    />
  )
}

const BIG_ROWS: PartRow[] = many(10_000, (i) => ({
  ...PARTS[i % PARTS.length]!,
  id: `big-${i}`,
  sku: `SKU-${String(i + 1).padStart(5, '0')}`,
  name: `${PARTS[i % PARTS.length]!.name} #${i + 1}`,
}))

const recordGridDemo = defineDemo<RecordGridProps<PartRow>>({
  id: 'record-grid',
  Component: RecordGrid,
  Live: LiveGrid,
  page: true,
  cases: () =>
    around<RecordGridProps<PartRow>>(
      {
        rows: PARTS,
        columns: partsColumns(),
        rowKey: (r) => r.id,
        label: w('Tồn kho phụ tùng', 'Parts stock list'),
        pinnedCount: 1,
        bulkActions: [
          { id: 'activate', label: w('Mở bán', 'Set active'), icon: <Check />, run: () => {} },
          { id: 'remove', label: w('Xoá', 'Remove'), icon: <Trash2 />, danger: true, run: () => {} },
        ],
        onCreateRow: async () => {},
      },
      {
        longText: {
          rows: PARTS.map((r) => ({ ...r, name: LONG_NAME, notes: LONG_NAME })),
        },
        huge: {
          rows: PARTS.map((r) => ({ ...r, qty: 99_999, unitPrice: HUGE })),
        },
        negative: {
          rows: PARTS.map((r, i) => (i === 0 ? { ...r, qty: -12, unitPrice: NEGATIVE } : r)),
        },
        zero: {
          rows: PARTS.map((r) => ({ ...r, qty: 0, unitPrice: 0 })),
        },
        manyItems: {
          rows: BIG_ROWS,
        },
        rtl: {
          rows: PARTS.map((r) => ({ ...r, name: RTL_NAME })),
        },
        narrow: {
          rows: PARTS,
          compact: true,
        },
      },
    ),
})
export const GRID_DEMOS: import('../core/types.ts').BankDemo<any>[] = [recordGridDemo]
