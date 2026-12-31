// origin: siso build (x50-bank). Every edge case of the customer components (made-up data, core/fixtures.ts).
import { useState } from 'react'
import { defineDemo, w } from '../core/types.ts'
import { DAY, HUGE, HUGER, LONG_NAME, NEGATIVE, RTL_NAME, many } from '../core/fixtures.ts'
import { CustomerCard, type CustomerCardProps } from './customer-card.tsx'
import { MergePreview, type MergeField, type MergePreviewProps, type MergeSide } from './merge-preview.tsx'
import { AgeingBar, type AgeingBarProps } from './ageing-bar.tsx'

const retry = () => {}

const customerCard = defineDemo<CustomerCardProps>({
  id: 'customer-card',
  Component: CustomerCard,
  cases: () => {
    const base: CustomerCardProps = { code: 'KH-00042', name: 'Cửa hàng Gia dụng Minh Phát', phone: '0903 123 456', tier: w('Đại lý cấp 1', 'Dealer tier 1'), debt: 18_450_000, lastOrderAt: '2026-11-02', orders: 128, onOpen: retry, onRetry: retry }
    return {
      ready: base,
      loading: { ...base, status: 'loading' },
      empty: { ...base, status: 'empty', why: w('Không tìm thấy khách với số điện thoại này.', 'No customer has this phone number.') },
      error: { ...base, status: 'error' },
      stale: { ...base, status: 'stale', why: w('Công nợ tính lúc 07:00.', 'Debt worked out at 07:00.') },
      offline: { ...base, status: 'offline' },
      forbidden: { ...base, status: 'forbidden', why: w('Chỉ nhân viên bán hàng của khu này xem được.', 'Only this area\'s sales staff can see it.') },
      readOnly: { ...base, readOnly: true },
      longText: { ...base, name: LONG_NAME, tier: w('Đại lý cấp 1 khu vực miền Nam và Tây Nguyên', 'Dealer tier 1, South and Central Highlands') },
      huge: { ...base, debt: HUGE, orders: 98_765 },
      negative: { ...base, debt: NEGATIVE },
      zero: { ...base, debt: 0, orders: 0, lastOrderAt: undefined, phone: undefined, tier: undefined },
      manyItems: { ...base, orders: 10_000 },
      rtl: { ...base, name: RTL_NAME },
      narrow: { ...base, name: LONG_NAME },
    }
  },
})

const mergeFields = (): MergeField[] => [
  { key: 'ten', label: w('Tên', 'Name'), a: 'Nguyễn Văn An', b: 'Nguyen Van An' },
  { key: 'sdt', label: w('Số điện thoại', 'Phone'), a: '0903 123 456', b: '0903 123 456' },
  { key: 'email', label: 'Email', a: null, b: 'an.nguyen@example.com' },
  { key: 'dia_chi', label: w('Địa chỉ', 'Address'), a: '12 Lê Lợi, Q.1, TP.HCM', b: '12 Le Loi, Quận 1' },
  { key: 'hang', label: w('Hạng', 'Tier'), a: w('Khách lẻ', 'Retail'), b: 'VIP' },
]

const mergePreview = defineDemo<MergePreviewProps>({
  id: 'merge-preview',
  Component: MergePreview,
  Live: function LiveMerge({ base }) {
    const [pick, setPick] = useState<Record<string, MergeSide>>(base.pick ?? {})
    return <MergePreview {...base} pick={pick} onPick={(key, side) => setPick((now) => ({ ...now, [key]: side }))} />
  },
  cases: () => {
    const base: MergePreviewProps = { aLabel: w('KH-00042 (cửa hàng)', 'KH-00042 (shop)'), bLabel: w('KH-01877 (Zalo)', 'KH-01877 (Zalo)'), fields: mergeFields(), pick: { hang: 'b' }, onMerge: retry, onPick: retry, onRetry: retry }
    return {
      ready: base,
      loading: { ...base, status: 'loading' },
      empty: { ...base, fields: [], why: w('Chọn hai hồ sơ để so sánh.', 'Pick two records to compare.') },
      error: { ...base, status: 'error' },
      stale: { ...base, status: 'stale', why: w('Hồ sơ B vừa được sửa, tải lại để xem bản mới.', 'Record B was just edited; reload for the new version.') },
      offline: { ...base, status: 'offline' },
      forbidden: { ...base, status: 'forbidden', why: w('Chỉ quản lý được gộp hồ sơ khách.', 'Only a manager can merge customers.') },
      readOnly: { ...base, readOnly: true },
      longText: { ...base, aLabel: LONG_NAME, fields: [{ key: 'ten', label: w('Tên', 'Name'), a: LONG_NAME, b: `${LONG_NAME} (cũ)` }, ...mergeFields().slice(1)] },
      huge: { ...base, fields: [...mergeFields(), { key: 'han_muc', label: w('Hạn mức nợ', 'Credit limit'), a: '987.654.321.987 ₫', b: '12.345.678.901.234 ₫' }] },
      negative: { ...base, fields: [...mergeFields(), { key: 'cong_no', label: w('Công nợ', 'Debt'), a: '−45.600.000 ₫', b: '0 ₫' }] },
      zero: { ...base, fields: mergeFields().map((field) => ({ ...field, b: field.a })) },
      manyItems: { ...base, fields: many(10_000, (i) => ({ key: `f${i}`, label: `${w('Trường', 'Field')} ${i + 1}`, a: `A${i}`, b: i % 3 ? `A${i}` : `B${i}` })) },
      rtl: { ...base, bLabel: RTL_NAME, fields: [{ key: 'ten', label: w('Tên', 'Name'), a: 'Nguyễn Văn An', b: RTL_NAME }, ...mergeFields().slice(1)] },
      narrow: base,
    }
  },
})

const ageingBar = defineDemo<AgeingBarProps>({
  id: 'ageing-bar',
  Component: AgeingBar,
  cases: () => {
    const base: AgeingBarProps = { buckets: [12_500_000, 4_200_000, 1_750_000, 3_900_000], onRetry: retry }
    return {
      ready: base,
      loading: { ...base, status: 'loading' },
      empty: { ...base, status: 'empty', why: w('Khách chưa có hoá đơn ghi nợ.', 'The customer has no invoice on credit.') },
      error: { ...base, status: 'error' },
      stale: { ...base, status: 'stale', why: w(`Tuổi nợ tính đến ${DAY}.`, `Ageing worked out to ${DAY}.`) },
      offline: { ...base, status: 'offline' },
      forbidden: { ...base, status: 'forbidden' },
      readOnly: { ...base, readOnly: true },
      longText: { ...base, names: [w('Trong hạn thanh toán theo hợp đồng đại lý', 'Within the dealer contract terms'), w('Quá hạn dưới một tháng', 'Under a month late'), w('Quá hạn một đến hai tháng', 'One to two months late'), w('Nợ khó đòi cần chuyển pháp lý', 'Bad debt for legal follow-up')] },
      huge: { ...base, buckets: [HUGE, HUGER, 0, 1] },
      negative: { ...base, buckets: [NEGATIVE, 0, 0, 0] },
      zero: { ...base, buckets: [0, 0, 0, 0] },
      manyItems: { ...base, buckets: [5_000_000, -1_000_000, 0, 250_000_000] },
      rtl: base,
      narrow: base,
    }
  },
})

export const CUSTOMERS_DEMOS = [customerCard, mergePreview, ageingBar]
