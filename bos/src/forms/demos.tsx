// origin: siso build. Every edge case of the forms parts, on made-up businesses and people.
import { useState } from 'react'
import { PictureCompare, type PictureCompareProps } from './picture-compare.tsx'
import { RecordPreview, type RecordPreviewProps } from './record-preview.tsx'
import { SwipeRow, type SwipeRowProps } from './swipe-row.tsx'
import { FileText, Home, Plus } from 'lucide-react'
import { formatMoney } from '@siso-blocks/ui'
import { defineDemo, w, type BankDemo } from '../core/types.ts'
import { HUGE, LONG_NAME, LONG_PRODUCT, NEGATIVE, RTL_NAME, many } from '../core/fixtures.ts'
import { around } from '../game/demos.tsx'
import { ImportWizard, type ImportWizardProps } from './import-wizard.tsx'
import { ExportMenu, type ExportMenuProps } from './export-menu.tsx'
import { TimePicker, type TimePickerProps } from './time-picker.tsx'
import { SlotPicker, type SlotPickerProps, type TimeSlot } from './slot-picker.tsx'
import { AddressField, type AddressFieldProps } from './address-field.tsx'
import { TagInput, type TagInputProps } from './tag-input.tsx'
import { TreeView, type TreeViewProps } from './tree-view.tsx'
import { TreePicker, type TreePickerProps } from './tree-picker.tsx'
import { SignaturePad, type SignaturePadProps } from './signature-pad.tsx'
import { Rating, type RatingProps } from './rating.tsx'
import { ColourPicker, type ColourPickerProps } from './colour-picker.tsx'
import { RichText, type RichTextProps } from './rich-text.tsx'
import { CustomFields, type CustomFieldsProps } from './custom-fields.tsx'
import { FormSteps, type FormStepsProps } from './form-steps.tsx'
import { HelpPanel, type HelpPanelProps } from './help-panel.tsx'
import { CommandSearch, type CommandSearchProps } from './command-search.tsx'
import { NewVersion, type NewVersionProps } from './new-version.tsx'
import { Controls, type ControlsProps } from './controls.tsx'
import type { ImportFieldSpec } from './import-engine.ts'
import type { TreeItem } from './tree-engine.ts'
import type { CustomFieldDef } from './custom-fields-engine.ts'

const noop = () => {}

const impFields = (): ImportFieldSpec[] => [
  { key: 'sku', label: w('Mã hàng', 'SKU'), type: 'id', required: true, unique: true, aliases: ['sku', 'code', 'ma'] },
  { key: 'name', label: w('Tên hàng', 'Product'), required: true, aliases: ['product', 'ten', 'item'] },
  { key: 'price', label: w('Đơn giá', 'Price'), type: 'money', min: 0, aliases: ['price', 'gia'] },
  { key: 'date', label: w('Ngày nhập', 'Received'), type: 'date', aliases: ['received', 'ngay'] },
]
const SAMPLE_CSV = 'SKU,Product,Price,Received\nHB-101,Sourdough loaf,45.000,46331\nHB-102,Butter croissant,abc,31/02/2026\n1.23E+15,Cinnamon roll,30.000,2026-12-23\n'
const impDemo = defineDemo<ImportWizardProps>({
  id: 'import-wizard',
  Component: ImportWizard,
  page: true,
  cases: () => around<ImportWizardProps>({
    fields: impFields(),
    initialText: SAMPLE_CSV,
    initialStep: 2,
    onImport: noop,
  }, {
    longText: { initialText: `SKU,Product,Price,Received\nHB-1,${LONG_PRODUCT},95.000,2026-12-23\n` },
    huge: { initialText: `SKU,Product,Price,Received\nHB-1,Oven,${HUGE},2026-12-23\n` },
    negative: { initialText: `SKU,Product,Price,Received\nHB-1,Refund,${NEGATIVE},2026-12-23\n` },
    zero: { initialStep: 0, initialText: '' },
    manyItems: { initialText: 'SKU,Product,Price,Received\n' + many(120, (i) => `HB-${i},Item ${i},10000,2026-12-23`).join('\n'), previewRows: 15 },
    rtl: { initialText: `SKU,Product,Price,Received\nHB-1,${RTL_NAME},45000,2026-12-23\n` },
  }),
})

interface ExpRow { id: string; customer: string; total: number; note: string }
const expRows = (n = 8): ExpRow[] => many(n, (i) => ({ id: `INV-${100 + i}`, customer: ['Harbour Bakery', 'Oakwood Clinic', 'Cedar Studio'][i % 3]!, total: (i + 1) * 150_000, note: i === 0 ? '=SUM(A1)' : 'Standard' }))
const expDemo = defineDemo<ExportMenuProps<ExpRow>>({
  id: 'export-menu',
  Component: ExportMenu,
  cases: () => {
    const base = expRows()
    const cols = [
      { id: 'id', label: w('Mã', 'Code'), value: (r: ExpRow) => r.id },
      { id: 'customer', label: w('Khách hàng', 'Customer'), value: (r: ExpRow) => r.customer },
      { id: 'total', label: w('Tổng tiền', 'Total'), value: (r: ExpRow) => r.total },
      { id: 'note', label: w('Ghi chú', 'Note'), value: (r: ExpRow) => r.note, defaultOn: false },
    ]
    return around<ExportMenuProps<ExpRow>>({
      rows: base,
      selectedRows: base.slice(0, 3),
      columns: cols,
      sumOf: (rs) => formatMoney(rs.reduce((s, r) => s + r.total, 0)),
      onExport: noop,
    }, {
      longText: { rows: [{ ...base[0]!, customer: LONG_NAME }] },
      huge: { rows: [{ ...base[0]!, total: HUGE }] },
      negative: { rows: [{ ...base[0]!, total: NEGATIVE }] },
      zero: { rows: [], selectedRows: [] },
      manyItems: { rows: expRows(10_000), selectedRows: [] },
      rtl: { rows: [{ ...base[0]!, customer: RTL_NAME }] },
    })
  },
})

const timeDemo = defineDemo<TimePickerProps>({
  id: 'time-picker',
  Component: TimePicker,
  cases: () => around<TimePickerProps>({ value: '14:30', onChange: noop, use12Hour: false }, {
    longText: { label: LONG_NAME },
    huge: { value: '23:59' },
    negative: { value: '00:00' },
    zero: { value: '' },
    manyItems: { use12Hour: true, value: '09:15' },
    rtl: { label: RTL_NAME },
  }),
})

const baseSlots = (): TimeSlot[] => [
  { start: '2026-12-23T02:00:00Z', minutes: 30, state: 'past' },
  { start: '2026-12-23T03:00:00Z', minutes: 30, state: 'free' },
  { start: '2026-12-23T03:30:00Z', minutes: 30, state: 'busy' },
  { start: '2026-12-23T04:00:00Z', minutes: 45, state: 'free' },
  { start: '2026-12-23T06:00:00Z', minutes: 30, state: 'free' },
]
const slotDemo = defineDemo<SlotPickerProps>({
  id: 'slot-picker',
  Component: SlotPicker,
  cases: () => around<SlotPickerProps>({
    dayLabel: w('Thứ Tư, 23 tháng 12', 'Wednesday 23 December'),
    slots: baseSlots(),
    value: '2026-12-23T03:00:00Z',
    onChange: noop,
    timeZone: 'Asia/Ho_Chi_Minh',
    timeZones: ['Asia/Ho_Chi_Minh', 'Europe/London', 'America/New_York', 'UTC'],
    onTimeZoneChange: noop,
  }, {
    longText: { dayLabel: LONG_NAME },
    huge: { many: undefined, slots: many(24, (i) => ({ start: new Date(Date.UTC(2026, 11, 23, i, 0)).toISOString(), minutes: 30, state: 'free' as const })) } as Partial<SlotPickerProps>,
    negative: { slots: baseSlots().map((s) => ({ ...s, state: 'busy' as const })), value: null },
    zero: { slots: [], value: null },
    manyItems: { slots: many(48, (i) => ({ start: new Date(Date.UTC(2026, 11, 23, Math.floor(i / 2), (i % 2) * 30)).toISOString(), minutes: 30, state: i % 3 === 0 ? 'busy' as const : 'free' as const })) },
    rtl: { dayLabel: RTL_NAME },
  }),
})

const adrDemo = defineDemo<AddressFieldProps>({
  id: 'address-field',
  Component: AddressField,
  cases: () => around<AddressFieldProps>({
    value: { country: 'VN', street: '18 Nguyen Hue', province: 'TP. Hồ Chí Minh', ward: 'Phường Bến Nghé' },
    onChange: noop,
  }, {
    longText: { value: { country: 'VN', street: LONG_NAME, province: 'TP. Hồ Chí Minh', ward: 'Phường Bến Nghé' } },
    huge: { value: { country: 'US', street: '100 Main St', city: 'Portland', state: 'OR', postcode: '97201' } },
    negative: { value: { country: 'VN', street: '' } },
    zero: { value: { country: '' } },
    manyItems: { value: { country: 'GB', street: '14 Harbour Rd', city: 'Bristol', postcode: 'BS1 5UH' } },
    rtl: { value: { country: 'GB', street: RTL_NAME, city: 'London', postcode: 'SW1A 1AA' } },
  }),
})

const tagDemo = defineDemo<TagInputProps>({
  id: 'tag-input',
  Component: TagInput,
  cases: () => around<TagInputProps>({
    value: [w('Khách thân thiết', 'VIP'), w('Giao sáng', 'Morning delivery')],
    onChange: noop,
    suggestions: [w('Gọi trước', 'Call ahead'), w('Hoá đơn đỏ', 'Tax invoice'), w('Ưu tiên', 'Priority')],
  }, {
    longText: { value: [LONG_PRODUCT] },
    huge: { maxTags: 2 },
    negative: { value: [] },
    zero: { value: [], suggestions: [] },
    manyItems: { value: many(40, (i) => `tag-${i}`) },
    rtl: { value: [RTL_NAME] },
  }),
})

const treeData = (): TreeItem[] => [
  { id: 'bakery', label: w('Bánh nướng', 'Bakery'), count: 14 },
  { id: 'bread', parentId: 'bakery', label: w('Bánh mì men tự nhiên', 'Sourdough'), count: 6 },
  { id: 'pastry', parentId: 'bakery', label: w('Bánh ngọt', 'Pastry'), count: 8 },
  { id: 'drinks', label: w('Đồ uống', 'Drinks'), count: 9 },
  { id: 'tea', parentId: 'drinks', label: w('Trà', 'Tea'), count: 5 },
  { id: 'orphan', parentId: 'missing-parent', label: w('Mục lẻ', 'Orphan item'), count: 1 },
]
const trvDemo = defineDemo<TreeViewProps>({
  id: 'tree-view',
  Component: TreeView,
  cases: () => around<TreeViewProps>({
    items: treeData(),
    selectedId: 'bread',
    onSelect: noop,
  }, {
    longText: { items: [{ id: 'a', label: LONG_PRODUCT, count: 1 }] },
    huge: { items: [{ id: 'a', label: 'Warehouse', count: HUGE }] },
    negative: { items: [{ id: 'a', parentId: 'b', label: 'Loop A' }, { id: 'b', parentId: 'a', label: 'Loop B' }] },
    zero: { items: [] },
    manyItems: { items: many(150, (i) => ({ id: `n${i}`, parentId: i % 10 === 0 ? null : `n${Math.floor(i / 10) * 10}`, label: `Item ${i}` })), defaultExpanded: [] },
    rtl: { items: [{ id: 'rtl', label: RTL_NAME, count: 3 }] },
  }),
})

const trpDemo = defineDemo<TreePickerProps>({
  id: 'tree-picker',
  Component: TreePicker,
  cases: () => around<TreePickerProps>({
    items: treeData(),
    value: ['bread'],
    onChange: noop,
  }, {
    longText: { items: [{ id: 'a', label: LONG_PRODUCT }], value: ['a'] },
    huge: { items: [{ id: 'a', label: 'Category', count: HUGE }], value: [] },
    negative: { items: [{ id: 'a', parentId: 'b', label: 'Loop A' }, { id: 'b', parentId: 'a', label: 'Loop B' }], value: [] },
    zero: { items: [], value: [] },
    manyItems: { items: many(150, (i) => ({ id: `n${i}`, parentId: i % 10 === 0 ? null : `n${Math.floor(i / 10) * 10}`, label: `Item ${i}` })), defaultExpanded: [], value: ['n0'] },
    rtl: { items: [{ id: 'rtl', label: RTL_NAME }], value: ['rtl'] },
  }),
})

const sigStroke = [[{ x: 40, y: 95 }, { x: 75, y: 55 }, { x: 110, y: 92 }, { x: 155, y: 65 }, { x: 205, y: 88 }, { x: 250, y: 70 }]]
const sigDemo = defineDemo<SignaturePadProps>({
  id: 'signature-pad',
  Component: SignaturePad,
  cases: () => around<SignaturePadProps>({
    strokes: sigStroke,
    signer: 'Maya Patel',
    onChange: noop,
  }, {
    longText: { signer: LONG_NAME },
    huge: { strokes: many(10, (i) => [{ x: 20 + i * 35, y: 50 }, { x: 45 + i * 35, y: 100 }]) },
    negative: { strokes: [] },
    zero: { strokes: [] },
    manyItems: { strokes: many(20, (i) => [{ x: 15 + i * 18, y: 60 }, { x: 25 + i * 18, y: 95 }]) },
    rtl: { signer: RTL_NAME },
  }),
})

const ratDemo = defineDemo<RatingProps>({
  id: 'rating',
  Component: Rating,
  cases: () => around<RatingProps>({ value: 4, count: 128, onChange: noop }, {
    longText: { label: LONG_NAME },
    huge: { count: 1_234_567 },
    negative: { value: -2 },
    zero: { value: 0, count: 0 },
    manyItems: { max: 10, value: 8 },
    rtl: { label: RTL_NAME },
  }),
})

const colDemo = defineDemo<ColourPickerProps>({
  id: 'colour-picker',
  Component: ColourPicker,
  cases: () => around<ColourPickerProps>({ value: '#2F5BD3', onChange: noop }, {
    longText: { label: LONG_NAME },
    huge: { value: '#1C2128' },
    negative: { value: '#B3261E' },
    zero: { value: '#FFFFFF' },
    manyItems: { swatches: many(14, (i) => `#${((i * 37) % 256).toString(16).padStart(2, '0')}5B99`) },
    rtl: { label: RTL_NAME },
  }),
})

const rchDemo = defineDemo<RichTextProps>({
  id: 'rich-text',
  Component: RichText,
  cases: () => around<RichTextProps>({
    value: `<p>${w('Giao bánh lúc <strong>7:30 sáng</strong> tại cổng sau.', 'Deliver loaves at <strong>7:30 AM</strong> to the rear gate.')}</p>`,
    onChange: noop,
  }, {
    longText: { value: `<p>${LONG_PRODUCT}</p>` },
    huge: { value: `<p>${many(12, () => 'Harbour Bakery').join(' ')}</p>` },
    negative: { value: '<p>—</p>' },
    zero: { value: '' },
    manyItems: { value: `<ul>${many(25, (i) => `<li>Note ${i}</li>`).join('')}</ul>` },
    rtl: { value: `<p>${RTL_NAME}</p>` },
  }),
})

const cfDefs = (): CustomFieldDef[] => [
  { id: 'tax_id', label: w('Mã số thuế', 'Tax ID'), type: 'text' },
  { id: 'contact', label: w('Email liên hệ', 'Contact email'), type: 'email' },
  { id: 'credit', label: w('Hạn mức nợ', 'Credit limit'), type: 'money' },
]
const cfdDemo = defineDemo<CustomFieldsProps>({
  id: 'custom-fields',
  Component: CustomFields,
  cases: () => around<CustomFieldsProps>({
    fields: cfDefs(),
    valuesByField: { contact: ['maya@harbour.test', 'not-an-email', 'owen@cedar.test'], credit: [500000, 1200000] },
    onAdd: noop,
    onRemove: noop,
    onTypeChange: noop,
  }, {
    longText: { fields: [{ id: 'long', label: LONG_NAME, type: 'text' }] },
    huge: { valuesByField: { credit: [HUGE] } },
    negative: { valuesByField: { credit: [NEGATIVE] } },
    zero: { fields: [] },
    manyItems: { fields: many(24, (i) => ({ id: `f${i}`, label: `Field ${i}`, type: 'text' as const })) },
    rtl: { fields: [{ id: 'rtl', label: RTL_NAME, type: 'text' }] },
  }),
})

const fstSteps = () => [
  { id: 'shop', label: w('Cửa hàng', 'Business'), fields: [{ key: 'name', label: w('Tên cửa hàng', 'Business name'), required: true }, { key: 'phone', label: w('Số điện thoại', 'Phone') }] },
  { id: 'hours', label: w('Ghi chú', 'Notes'), fields: [{ key: 'notes', label: w('Hướng dẫn giao hàng', 'Delivery notes'), kind: 'textarea' as const }] },
]
const fstDemo = defineDemo<FormStepsProps>({
  id: 'form-steps',
  Component: FormSteps,
  cases: () => around<FormStepsProps>({
    steps: fstSteps(),
    values: { name: 'Harbour Bakery', phone: '+1-555-0101', notes: '' },
    onChange: noop,
    onSaveDraft: noop,
    onSubmit: noop,
    saveState: 'saved',
    savedAt: '08:42',
  }, {
    longText: { values: { name: LONG_NAME } },
    huge: { values: { name: String(HUGE) } },
    negative: { saveState: 'error' },
    zero: { values: {} },
    manyItems: { steps: many(8, (i) => ({ id: `s${i}`, label: `Step ${i + 1}`, fields: [{ key: `k${i}`, label: `Field ${i + 1}` }] })) },
    rtl: { values: { name: RTL_NAME } },
  }),
})

const hlpDemo = defineDemo<HelpPanelProps>({
  id: 'help-panel',
  Component: HelpPanel,
  cases: () => around<HelpPanelProps>({
    topics: [
      { id: 'import', title: w('Nhập tệp CSV', 'Importing a CSV'), body: w('Ghép cột tự động và sửa từng ô lỗi trực tiếp trước khi lưu.', 'Match columns automatically and fix any bad cell inline before committing.'), selector: '#demo-import' },
      { id: 'export', title: w('Xuất báo cáo an toàn', 'Safe exports'), body: w('Tệp có BOM UTF-8 và chặn công thức bảng tính.', 'Files include a UTF-8 BOM and neutralize spreadsheet formulas.') },
    ],
    shortcuts: [{ keys: '⌘K', label: w('Tìm kiếm nhanh', 'Quick search') }, { keys: 'Esc', label: w('Đóng hộp thoại', 'Close panel') }],
  }, {
    longText: { topics: [{ id: 'a', title: LONG_NAME, body: LONG_PRODUCT }] },
    huge: { topics: many(6, (i) => ({ id: `t${i}`, title: `Topic ${i + 1}`, body: `Guide item ${i + 1}` })) },
    negative: { topics: [{ id: 'a', title: w('Mục đang ẩn', 'Hidden target'), body: w('Không tìm thấy mục.', 'Target missing.'), selector: '#does-not-exist' }] },
    zero: { topics: [] },
    manyItems: { topics: many(20, (i) => ({ id: `t${i}`, title: `Topic ${i + 1}`, body: `Detail ${i + 1}` })) },
    rtl: { topics: [{ id: 'r', title: RTL_NAME, body: RTL_NAME }] },
  }),
})

const cmdEntries = () => [
  { id: 'home', kind: 'place' as const, label: w('Trang chủ', 'Home'), icon: <Home size={16} /> },
  { id: 'new-order', kind: 'action' as const, label: w('Tạo đơn mới', 'New order'), icon: <Plus size={16} />, shortcut: 'N' },
  { id: 'inv-1024', kind: 'record' as const, label: 'INV-1024 · Harbour Bakery', codes: ['1024', '5550101'], icon: <FileText size={16} />, module: 'invoices' },
  { id: 'secret', kind: 'record' as const, label: 'PAYROLL-999', codes: ['999'], module: 'payroll' },
]
const cmdDemo = defineDemo<CommandSearchProps>({
  id: 'command-search',
  Component: CommandSearch,
  cases: () => around<CommandSearchProps>({
    entries: cmdEntries(),
    allowedModules: new Set(['invoices']),
    recordModules: ['invoices'],
    onSelect: noop,
  }, {
    longText: { entries: [{ id: 'l', kind: 'place', label: LONG_NAME }] },
    huge: { entries: [{ id: 'h', kind: 'record', label: `INV-${HUGE}`, codes: [String(HUGE)] }] },
    negative: { allowedModules: new Set() },
    zero: { entries: [] },
    manyItems: { entries: many(150, (i) => ({ id: `e${i}`, kind: 'place' as const, label: `Place ${i}` })) },
    rtl: { entries: [{ id: 'r', kind: 'place', label: RTL_NAME }] },
  }),
})

const verDemo = defineDemo<NewVersionProps>({
  id: 'new-version',
  Component: NewVersion,
  cases: () => around<NewVersionProps>({
    available: true,
    currentVersion: '2.4.1',
    nextVersion: '2.5.0',
    dirty: false,
    onReload: noop,
  }, {
    longText: { currentVersion: '2026.12.23-long-build', nextVersion: '2026.12.24-next-build' },
    huge: { currentVersion: '999.999.999', nextVersion: '1000.0.0' },
    negative: { dirty: true },
    zero: { available: true, currentVersion: undefined, nextVersion: undefined },
    manyItems: { dirty: true, available: true },
    rtl: { currentVersion: RTL_NAME, nextVersion: '2.5.0' },
  }),
})
const ctlDemo = defineDemo<ControlsProps>({
  id: 'controls',
  Component: Controls,
  cases: () => around<ControlsProps>({ clients: ['Bến Thành Coffee', 'Đà Lạt Garden', 'Harbour Dental', 'Lan Anh Studio', 'Mekong Boats', 'Northside Bakery', 'Phố Cổ Books', 'Quang Minh Print', 'Riverside Yoga'].map((name, n) => ({ id: `c${n}`, name })), client: 'c3', state: 'hold', day: '2026-12-31', from: '09:30', until: '11:00' }, {
    zero: { clients: [], client: '', day: '', from: '', until: '' },
    longText: { clients: [{ id: 'c0', name: LONG_NAME, hint: LONG_NAME }], client: 'c0', note: LONG_NAME },
    manyItems: { clients: many(400, (i) => ({ id: `c${i}`, name: `Khách ${i + 1}`, hint: `KH-${1000 + i}` })), client: 'c250' },
    rtl: { clients: [{ id: 'c0', name: RTL_NAME }], client: 'c0' },
  }),
})

const swipe = defineDemo<SwipeRowProps>({
  id: 'swipe-row', Component: SwipeRow,
  cases: () => around<SwipeRowProps>({
    label: w('Nhóm thiết kế', 'Design team'), children: <b>{w('Nhóm thiết kế', 'Design team')}</b>,
    action: w('Tắt báo', 'Mute'), onAction: noop,
  }, { longText: { children: LONG_NAME, label: LONG_NAME }, rtl: { children: RTL_NAME, label: RTL_NAME } }),
  Live: function Live({ base }) {
    const [muted, mute] = useState(false), [undo, offer] = useState(false)
    return <><SwipeRow {...base} commitOnPull action={muted ? w('Bật báo', 'Unmute') : base.action} onAction={() => { mute(!muted); offer(true) }}>
      <span>{base.children}{muted ? w(' · Đã tắt báo', ' · Muted') : ''}</span>
    </SwipeRow>
    {undo && <button type="button" onClick={() => { mute(!muted); offer(false) }}>{w('Hoàn tác', 'Undo')}</button>}</>
  },
})
const sketch = (changed: boolean) => <svg viewBox="0 0 300 180" aria-hidden="true">
  <rect width="300" height="180" fill="var(--sys-surface-sunken)" />
  <path d="M0 160L94 46L140 100L184 70L300 175V180H0Z" fill="var(--sys-action-tint)" />
  <circle cx={changed ? 198 : 130} cy="62" r="23" fill="var(--sys-warn)" />
  <path d="M0 156L70 103L120 130L180 99L300 148V180H0Z" fill={changed ? 'var(--sys-action)' : 'var(--sys-ink-muted)'} />
</svg>
const comparison = defineDemo<PictureCompareProps>({
  id: 'picture-compare', Component: PictureCompare,
  cases: () => around<PictureCompareProps>({ before: sketch(false), after: sketch(true) }, {
    longText: { beforeLabel: LONG_NAME }, huge: { initial: HUGE }, zero: { initial: 0 }, negative: { initial: -5 }, rtl: { afterLabel: RTL_NAME },
  }),
})
const preview = defineDemo<RecordPreviewProps>({
  id: 'record-preview', Component: RecordPreview,
  cases: () => around<RecordPreviewProps>({
    title: w('Ảnh bìa', 'Cover photo'), view: w('Việc tuần này', 'This week'), index: 0, count: 3,
    children: <p>{w('Ảnh bìa · Bản nháp · Lịch đăng', 'Cover photo · Draft · Schedule')}</p>,
    detail: w('Chờ phản hồi', 'Waiting for feedback'), href: '#/parts/forms', onPick: noop, onClose: noop,
  }, { longText: { title: LONG_NAME }, manyItems: { count: 10000, index: 9998 }, zero: { count: 0 }, rtl: { title: RTL_NAME } }),
  Live: function Live({ base }) {
    const [at, set] = useState(0)
    const items = [base.title, w('Bản nháp', 'Draft'), w('Lịch đăng', 'Schedule')]
    return <div style={{ height: 260 }}><RecordPreview {...base} title={items[at] ?? ''} index={at} onPick={set} onClose={() => set(-1)}>
      {items.map((text, i) => <p key={i}><button type="button" onClick={() => set(i)}>{text}</button></p>)}
    </RecordPreview></div>
  },
})
export const FORMS_DEMOS: BankDemo<any>[] = [
  swipe, preview, comparison,
  impDemo,
  expDemo,
  timeDemo,
  slotDemo,
  adrDemo,
  tagDemo,
  trvDemo,
  trpDemo,
  sigDemo,
  ratDemo,
  colDemo,
  rchDemo,
  cfdDemo,
  fstDemo,
  hlpDemo,
  cmdDemo,
  verDemo,
  ctlDemo,
]
