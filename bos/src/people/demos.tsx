// origin: siso build (x50-bank). Every edge case of the people components (made-up data, core/fixtures.ts).
import { useState } from 'react'
import { defineDemo, w } from '../core/types.ts'
import { HUGE, HUGER, LONG_NAME, LONG_PERSON, NEGATIVE, NOW, PEOPLE, RTL_NAME, many } from '../core/fixtures.ts'
import { StaffChip, type StaffChipProps } from './staff-chip.tsx'
import { PermissionDenied, type PermissionDeniedProps } from './permission-denied.tsx'
import { ApprovalCard, type ApprovalCardProps } from './approval-card.tsx'

const retry = () => {}

const staffChip = defineDemo<StaffChipProps>({
  id: 'staff-chip',
  Component: StaffChip,
  cases: () => {
    const base: StaffChipProps = { name: PEOPLE[1]!, role: w('Thu ngân', 'Cashier'), presence: 'online', onRetry: retry }
    return {
      ready: base,
      loading: { ...base, status: 'loading' },
      empty: { ...base, role: undefined, presence: undefined },
      error: { ...base, status: 'error' },
      stale: { ...base, status: 'stale', why: w('Trạng thái ca lúc 08:00.', 'Shift status from 08:00.') },
      offline: { ...base, status: 'offline' },
      forbidden: { ...base, status: 'forbidden' },
      readOnly: { ...base, readOnly: true, presence: 'away' },
      longText: { ...base, name: LONG_PERSON, role: w('Trưởng nhóm kho tổng và điều phối giao hàng liên tỉnh', 'Head of the main warehouse and inter-province delivery') },
      huge: { ...base, name: PEOPLE[0]!, role: w('Giám đốc', 'CEO'), presence: 'online' },
      negative: { ...base, presence: 'off' },
      zero: { ...base, name: '', role: undefined, presence: undefined },
      manyItems: { ...base, compact: true },
      rtl: { ...base, name: RTL_NAME },
      narrow: { ...base, name: LONG_PERSON },
    }
  },
})

const permissionDenied = defineDemo<PermissionDeniedProps>({
  id: 'permission-denied',
  Component: PermissionDenied,
  Live: function LivePermission({ base }) {
    const [sent, setSent] = useState(base.requested ?? false)
    return <PermissionDenied {...base} requested={sent} onRequest={() => setSent(true)} />
  },
  cases: () => {
    const base: PermissionDeniedProps = { what: w('xem giá vốn', 'see cost prices'), right: w('Xem giá vốn', 'View cost'), owner: PEOPLE[0]!, onRequest: retry, onRetry: retry }
    return {
      ready: base,
      loading: { ...base, status: 'loading' },
      empty: { ...base, right: undefined, owner: undefined },
      error: { ...base, status: 'error', why: w('Không đọc được danh sách quyền.', 'Could not read the list of rights.') },
      stale: { ...base, status: 'stale', why: w('Quyền đọc lúc đăng nhập.', 'Rights read at sign-in.') },
      offline: { ...base, status: 'offline' },
      forbidden: { ...base, what: w('duyệt phiếu chi trên 50 triệu', 'approve payments over 50 million') },
      readOnly: { ...base, readOnly: true },
      longText: { ...base, what: w(`sửa hồ sơ ${LONG_NAME}`, `edit the record of ${LONG_NAME}`), owner: LONG_PERSON },
      huge: { ...base, what: w('duyệt chi 987 tỷ', 'approve a 987 billion payment'), right: w('Duyệt chi không giới hạn', 'Unlimited payment approval') },
      negative: { ...base, what: w('ghi âm quỹ', 'take the till below zero'), requested: true },
      zero: { ...base, onRequest: undefined, owner: undefined },
      manyItems: { ...base, requested: true },
      rtl: { ...base, owner: RTL_NAME },
      narrow: base,
    }
  },
})

const approvalCard = defineDemo<ApprovalCardProps>({
  id: 'approval-card',
  Component: ApprovalCard,
  Live: function LiveApproval({ base }) {
    const [decision, setDecision] = useState(base.decision)
    return (
      <ApprovalCard {...base} decision={decision}
        onApprove={base.onApprove ? () => setDecision({ verdict: 'approved', by: base.me, at: NOW }) : undefined}
        onReject={base.onReject ? (note) => setDecision({ verdict: 'rejected', by: base.me, at: NOW, note }) : undefined} />
    )
  },
  cases: () => {
    const base: ApprovalCardProps = {
      title: w('Chi 12.500.000 ₫ tiền vận chuyển lô hàng Bình Dương', 'Pay 12,500,000 ₫ freight for the Bình Dương lot'),
      kind: w('Phiếu chi', 'Payment'), amount: 12_500_000, requestedBy: PEOPLE[1]!, requestedAt: '2026-11-09T08:12:00+07:00',
      reason: w('Nhà xe yêu cầu trả trước khi dỡ hàng.', 'The carrier wants payment before unloading.'),
      me: PEOPLE[0]!, onApprove: retry, onReject: retry, onRetry: retry,
    }
    return {
      ready: base,
      loading: { ...base, status: 'loading' },
      empty: { ...base, status: 'empty', why: w('Không còn yêu cầu nào chờ bạn duyệt.', 'No requests are waiting for you.') },
      error: { ...base, status: 'error' },
      stale: { ...base, status: 'stale', why: w('Sổ duyệt đọc lúc 08:30.', 'Approval book read at 08:30.') },
      offline: { ...base, status: 'offline' },
      forbidden: { ...base, me: PEOPLE[1]! },
      readOnly: { ...base, readOnly: true },
      longText: { ...base, title: w(`Đổi giá sỉ cho ${LONG_NAME}`, `Change the wholesale price for ${LONG_NAME}`), requestedBy: LONG_PERSON, reason: LONG_NAME },
      huge: { ...base, amount: HUGE, decision: { verdict: 'approved', by: PEOPLE[0]!, at: NOW } },
      negative: { ...base, title: w('Hoàn tiền hoá đơn HD-2026-11-0042', 'Refund invoice HD-2026-11-0042'), kind: w('Hoàn tiền', 'Refund'), amount: NEGATIVE,
        decision: { verdict: 'rejected', by: PEOPLE[0]!, at: NOW, note: w('Thiếu biên bản trả hàng.', 'The return note is missing.') } },
      zero: { ...base, amount: 0, kind: w('Đổi thông tin', 'Edit details'), reason: undefined },
      manyItems: { ...base, title: w('Đổi giá 10.000 mã hàng', 'Reprice 10,000 SKUs'), kind: w('Đổi giá', 'Price change'), amount: HUGER,
        lines: many(10_000, (i) => ({ id: `l${i}`, label: `SKU-${String(i + 1).padStart(5, '0')} ${PEOPLE[i % PEOPLE.length]!}`, amount: (i % 7) * 1_000 - 3_000 })) },
      rtl: { ...base, requestedBy: RTL_NAME },
      narrow: base,
    }
  },
})

export const PEOPLE_DEMOS = [staffChip, permissionDenied, approvalCard]
