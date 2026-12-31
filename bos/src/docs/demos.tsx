// origin: siso build (x50-bank). Every edge case of the documents components (made-up data, core/fixtures.ts).
import { useState } from 'react'
import { defineDemo, w } from '../core/types.ts'
import { HUGE, HUGER, LONG_NAME, LONG_PERSON, LONG_PRODUCT, NEGATIVE, NOW, PEOPLE, PRODUCTS, RTL_NAME, many } from '../core/fixtures.ts'
import { LineEditor, type DocLine, type LineEditorProps } from './line-editor.tsx'
import { DocTimeline, type DocStep, type DocTimelineProps } from './doc-timeline.tsx'
import { VersionDiff, type FieldChange, type VersionDiffProps } from './version-diff.tsx'
import { DocTotals, type DocTotalsProps } from './doc-totals.tsx'

const retry = () => {}

const LINES: DocLine[] = PRODUCTS.slice(0, 3).map((name, i) => ({ id: `l${i}`, sku: `SP-00${i + 1}`, name, qty: i + 1, unit: 'cái', price: [1_250_000, 385_000, 210_000][i]!, discount: i === 1 ? 35_000 : 0 }))
const lines: LineEditorProps = { lines: LINES, onRetry: retry }
const lineEditor = defineDemo<LineEditorProps>({
  id: 'line-editor',
  Component: LineEditor,
  Live: function LiveLines({ base }) {
    const [rows, setRows] = useState(base.lines)
    return <LineEditor {...base} lines={rows} onChange={setRows} />
  },
  cases: () => ({
    ready: lines,
    loading: { ...lines, status: 'loading' },
    empty: { ...lines, lines: [] },
    error: { ...lines, status: 'error', why: w('Không mở được báo giá BG-2611 (mã 500).', 'Could not open quote BG-2611 (500).') },
    stale: { ...lines, status: 'stale', why: w('Giá đã đổi từ khi mở báo giá.', 'Prices changed since the quote was opened.') },
    offline: { ...lines, status: 'offline' },
    forbidden: { ...lines, status: 'forbidden', why: w('Chỉ người tạo và quản lý được sửa báo giá.', 'Only the creator and managers can edit quotes.') },
    readOnly: { ...lines, readOnly: true },
    longText: { ...lines, lines: [{ ...LINES[0]!, name: LONG_PRODUCT, sku: 'SP-NOI-INOX-304-BA-LOP-2026-CAO-CAP' }, ...LINES.slice(1)] },
    huge: { ...lines, lines: [{ ...LINES[0]!, qty: 9_999, price: 98_765_432 }, { ...LINES[1]!, price: HUGE, qty: 1 }] },
    negative: { ...lines, lines: [{ ...LINES[0]!, name: w('Trả hàng: ', 'Return: ') + LINES[0]!.name, qty: -2 }, { ...LINES[1]!, discount: 400_000 }] },
    zero: { ...lines, lines: [{ ...LINES[0]!, price: 0, name: w('Quà tặng kèm', 'Free gift') }, { ...LINES[1]!, qty: 0 }] },
    manyItems: { ...lines, lines: many(10_000, (i) => ({ id: `m${i}`, sku: `SP-${String(i + 1).padStart(5, '0')}`, name: PRODUCTS[i % PRODUCTS.length]!, qty: (i % 9) + 1, unit: 'cái', price: 100_000 + (i % 50) * 5_000, discount: 0 })), readOnly: true },
    rtl: { ...lines, lines: [{ ...LINES[0]!, name: RTL_NAME }, ...LINES.slice(1)] },
    narrow: lines,
  }),
})

const STEPS = (): DocStep[] => [
  { key: 'draft', label: w('Nháp', 'Draft'), state: 'done', at: '2026-11-07T09:12:00+07:00', by: PEOPLE[1] },
  { key: 'sent', label: w('Đã gửi khách', 'Sent'), state: 'done', at: '2026-11-07T14:40:00+07:00', by: PEOPLE[1] },
  { key: 'approved', label: w('Đã duyệt', 'Approved'), state: 'current', at: NOW, by: PEOPLE[0] },
  { key: 'paid', label: w('Đã thu tiền', 'Paid'), state: 'todo' },
]
const timeline = defineDemo<DocTimelineProps>({
  id: 'doc-timeline',
  Component: DocTimeline,
  cases: () => {
    const steps = STEPS()
    const base: DocTimelineProps = { steps, onRetry: retry }
    return {
      ready: base,
      loading: { ...base, status: 'loading' },
      empty: { ...base, steps: [], why: w('Chứng từ chưa lưu lần nào.', 'The document has never been saved.') },
      error: { ...base, status: 'error' },
      stale: { ...base, status: 'stale', why: w('Cập nhật 10 phút trước.', 'Updated 10 minutes ago.') },
      offline: { ...base, status: 'offline' },
      forbidden: { ...base, status: 'forbidden' },
      readOnly: { ...base, readOnly: true },
      longText: { ...base, steps: steps.map((step, i) => (i === 1 ? { ...step, label: w('Đã gửi khách qua Zalo và email để xác nhận lần cuối', 'Sent to the customer by Zalo and email for final confirmation'), by: LONG_PERSON } : step)) },
      huge: { ...base, steps: many(9, (i) => ({ key: `s${i}`, label: `${w('Bước', 'Step')} ${i + 1}`, state: i < 6 ? 'done' : i === 6 ? 'current' : 'todo', by: PEOPLE[i % PEOPLE.length] })) },
      negative: { ...base, steps: [steps[0]!, steps[1]!, { key: 'cancel', label: w('Đã huỷ', 'Cancelled'), state: 'failed', at: NOW, by: PEOPLE[0], note: w('Khách đổi ý, hoàn cọc 2.000.000 ₫.', 'Customer changed their mind; deposit of 2,000,000 ₫ refunded.') }] },
      zero: { ...base, steps: steps.map((step) => ({ ...step, state: 'todo' as const, at: undefined, by: undefined })) },
      manyItems: { ...base, steps: [steps[0]!, { ...steps[1]!, state: 'skipped' }, steps[2]!, steps[3]!] },
      rtl: { ...base, steps: steps.map((step, i) => (i === 0 ? { ...step, by: RTL_NAME } : step)) },
      narrow: base,
    }
  },
})

const CHANGES = (): FieldChange[] => [
  { field: 'price', label: w('Đơn giá', 'Unit price'), before: 450_000, after: 405_000, kind: 'money' },
  { field: 'qty', label: w('Số lượng', 'Quantity'), before: 10, after: 12, kind: 'number' },
  { field: 'ship', label: w('Ngày giao', 'Delivery day'), before: '2026-11-12', after: '2026-11-14', kind: 'date' },
  { field: 'note', label: w('Ghi chú', 'Note'), before: null, after: w('Giao giờ hành chính', 'Deliver in office hours') },
]
const diff = defineDemo<VersionDiffProps>({
  id: 'version-diff',
  Component: VersionDiff,
  cases: () => {
    const changes = CHANGES()
    const base: VersionDiffProps = { changes, beforeLabel: w('Bản 3 · 08/11', 'Version 3 · 8 Nov'), afterLabel: w('Bản 4 · hôm nay', 'Version 4 · today'), onRetry: retry }
    return {
      ready: base,
      loading: { ...base, status: 'loading' },
      empty: { ...base, changes: [], why: w('Hai phiên bản giống nhau.', 'The two versions are the same.') },
      error: { ...base, status: 'error' },
      stale: { ...base, status: 'stale', why: w('Có bản 5 mới hơn.', 'A newer version 5 exists.') },
      offline: { ...base, status: 'offline' },
      forbidden: { ...base, status: 'forbidden' },
      readOnly: { ...base, readOnly: true },
      longText: { ...base, changes: [{ field: 'name', label: w('Tên khách', 'Customer'), before: 'Công ty TNHH Nguyễn Hoàng', after: LONG_NAME }, ...changes] },
      huge: { ...base, changes: [{ field: 'total', label: w('Tổng cộng', 'Total'), before: HUGE, after: HUGER, kind: 'money' }] },
      negative: { ...base, changes: [{ field: 'total', label: w('Tổng cộng', 'Total'), before: 12_500_000, after: NEGATIVE, kind: 'money' }, { ...changes[3]!, before: changes[3]!.after, after: null }] },
      zero: { ...base, changes: [{ field: 'discount', label: w('Chiết khấu', 'Discount'), before: 250_000, after: 0, kind: 'money' }] },
      manyItems: { ...base, changes: many(10_000, (i) => ({ field: `f${i}`, label: `${w('Dòng', 'Line')} ${i + 1}`, before: 100_000 + i, after: 100_500 + i, kind: 'money' })) },
      rtl: { ...base, changes: [{ field: 'name', label: w('Tên khách', 'Customer'), before: 'An Phát', after: RTL_NAME }, ...changes] },
      narrow: base,
    }
  },
})

const totals: DocTotalsProps = { subtotal: 25_600_000, discount: 600_000, taxRate: 0.08, shipping: 150_000, paid: 10_000_000, onRetry: retry }
const docTotalsDemo = defineDemo<DocTotalsProps>({
  id: 'doc-totals',
  Component: DocTotals,
  cases: () => ({
    ready: totals,
    loading: { ...totals, status: 'loading' },
    empty: { ...totals, status: 'empty', why: w('Thêm dòng hàng để tính tổng.', 'Add lines to work out the total.') },
    error: { ...totals, status: 'error' },
    stale: { ...totals, status: 'stale', why: w('Thuế suất đổi ngày 01/11.', 'The tax rate changed on 1 Nov.') },
    offline: { ...totals, status: 'offline' },
    forbidden: { ...totals, status: 'forbidden' },
    readOnly: { ...totals, readOnly: true },
    longText: { ...totals, subtotal: 999_999_999_999, discount: 0, paid: 0 },
    huge: { ...totals, subtotal: HUGER, discount: HUGE, paid: HUGE },
    negative: { ...totals, subtotal: NEGATIVE, discount: 0, shipping: 0, paid: 0 },
    zero: { subtotal: 0, taxRate: 0, onRetry: retry },
    manyItems: { ...totals, paid: 40_000_000 },
    rtl: totals,
    narrow: totals,
  }),
})

export const DOCUMENTS_DEMOS = [lineEditor, timeline, diff, docTotalsDemo]
