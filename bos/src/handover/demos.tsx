// origin: siso build (handover). Demos in three trades (parts dealer, law firm, rental agency) and all 15 edge cases.
import { defineDemo, w, type BankDemo } from '../core/types.ts'
import { HUGE, LONG_NAME, NEGATIVE, RTL_NAME, many } from '../core/fixtures.ts'
import { around } from '../game/demos.tsx'
import { OwnerQueue, type OwnerQueueProps } from './owner-queue.tsx'
import { DryRun, type DryRunProps } from './dry-run.tsx'
import { AiLimits, type AiLimitsProps } from './ai-limits.tsx'
import { ActionCard, type ActionCardProps } from './action-card.tsx'
import { HelperLog, type HelperLogProps } from './helper-log.tsx'
import type { DryRunJudgement, DryRunLimits, DryRunRow, HelperLogEntry, LimitRule, QueueItem } from './engine.ts'

const NOW = new Date('2026-12-23T10:00:00Z').getTime()
const nothing = () => {}

// Trade 1: Harbour Auto Parts (parts dealer)
// Trade 2: Alder & Reid (law firm)
// Trade 3: Bayside Rentals (rental agency)

const refundJudge = (row: DryRunRow, limits: DryRunLimits): DryRunJudgement => {
  if (row.detail === 'warranty-expired') return { outcome: 'inactive', reason: w('Hết bảo hành', 'Warranty expired'), actual: row.actual }
  const amt = row.amountMinor ?? 0
  if (amt <= limits.perActionMinor) return { outcome: 'done', actual: row.actual }
  if (row.detail === 'no-receipt') return { outcome: 'ask', reason: w('Thiếu hóa đơn gốc', 'Missing original receipt'), actual: row.actual }
  return { outcome: 'ask', reason: w('Vượt hạn mức', 'Over per-action limit'), actual: row.actual }
}

const sampleQueue = (): QueueItem[] => [
  {
    id: 'q1',
    title: w('Hoàn tiền má phanh #4812', 'Brake pad refund #4812'),
    kind: w('Phụ tùng', 'Parts'),
    blocks: w('Khách chờ hoàn tiền 3 ngày', 'Customer refund waiting 3 days'),
    daysWaiting: 3,
    overdue: true,
    amountMinor: 420_000,
    version: 'v2',
  },
  {
    id: 'q2',
    title: w('Điều khoản bồi thường hợp đồng thuê Alder & Reid', 'Indemnity clause — Alder & Reid'),
    kind: w('Pháp lý', 'Legal'),
    blocks: w('Trình ký với đối tác', 'Partner signature'),
    daysWaiting: 2,
    amountMinor: 15_000_000,
    version: 'v1',
  },
  {
    id: 'q3',
    title: w('Giảm 1 tháng tiền thuê căn 14B', 'Waive 1 month rent — Unit 14B'),
    kind: w('Cho thuê', 'Rental'),
    blocks: w('Kỳ thu tiền tháng 1', 'January billing run'),
    daysWaiting: 1,
    amountMinor: 8_500_000,
    version: 'v3',
  },
]

const sampleDryRows = (): DryRunRow[] => [
  { id: 'd1', label: w('Lọc dầu #102 — Harbour Auto Parts', 'Oil filter #102 — Harbour Auto Parts'), amountMinor: 120_000, actual: 'done' },
  { id: 'd2', label: w('Bugi #119 — Harbour Auto Parts', 'Spark plug #119 — Harbour Auto Parts'), amountMinor: 180_000, actual: 'done' },
  { id: 'd3', label: w('Má phanh #204 — Harbour Auto Parts', 'Brake pad #204 — Harbour Auto Parts'), amountMinor: 420_000, actual: 'ask' },
  { id: 'd4', label: w('Cụm đèn #308 — Harbour Auto Parts', 'Headlamp #308 — Harbour Auto Parts'), amountMinor: 890_000, detail: 'no-receipt', actual: 'ask' },
  { id: 'd5', label: w('Phí hồ sơ #A7 — Alder & Reid', 'Filing fee #A7 — Alder & Reid'), amountMinor: 350_000, actual: 'done' },
  { id: 'd6', label: w('Cọc chìa khóa 9C — Bayside Rentals', 'Key deposit 9C — Bayside Rentals'), amountMinor: 250_000, detail: 'warranty-expired', actual: 'inactive' },
]

const sampleRules = (): LimitRule[] => [
  { id: 'r1', name: w('Hoàn tiền phụ tùng nhỏ', 'Small parts refunds'), unit: w('khoản hoàn', 'refunds'), tier: 'auto', isMoney: true, perActionMinor: 300_000, dailyMinor: 1_500_000, priceDriftPct: 10 },
  { id: 'r2', name: w('Nhắc nợ thuê nhà quá hạn', 'Overdue rent reminders'), unit: w('tin nhắc', 'reminders'), tier: 'manager' },
  { id: 'r3', name: w('Ký miễn trừ trách nhiệm pháp lý', 'Sign legal liability waivers'), unit: w('văn bản', 'waivers'), tier: 'owner', lockedReason: w('Luôn cần luật sư chủ quản ký', 'Always requires partner sign-off') },
]

const sampleLog = (): HelperLogEntry[] => [
  { id: 'l1', helper: w('Trợ lý hoàn tiền', 'Returns helper'), day: '2026-12-23', time: '09:42', summary: w('Hoàn tiền lọc dầu #102', 'Refunded oil filter #102'), outcome: 'done', costMinor: 450, confidence: 0.94, allowedBy: w('Tự động', 'Auto rule'), undoUntilMs: NOW + 12 * 60_000 },
  { id: 'l2', helper: w('Trợ lý hồ sơ', 'Docket helper'), day: '2026-12-23', time: '08:15', summary: w('Soạn thư nhắc ký hợp đồng Alder & Reid', 'Drafted Alder & Reid sign reminder'), outcome: 'partial', costMinor: 320, confidence: 0.78, allowedBy: 'Hana Le' },
  { id: 'l3', helper: w('Trợ lý cho thuê', 'Leasing helper'), day: '2026-12-22', time: '16:50', summary: w('Gửi bảng kê cọc căn 14B', 'Sent deposit statement for Unit 14B'), outcome: 'undone', costMinor: 210, confidence: 0.66, allowedBy: w('Chủ sở hữu', 'Owner') },
  { id: 'l4', helper: w('Trợ lý hoàn tiền', 'Returns helper'), day: '2026-12-22', time: '14:10', summary: w('Thử hoàn cụm đèn #308 thiếu hóa đơn', 'Blocked headlamp #308 refund (no receipt)'), outcome: 'refused', costMinor: 180, confidence: 0.41, allowedBy: w('Chủ sở hữu', 'Owner') },
]

const ownerQueue = defineDemo<OwnerQueueProps>({
  id: 'owner-queue',
  Component: OwnerQueue,
  cases: () =>
    around<OwnerQueueProps>(
      {
        items: sampleQueue(),
        onDecide: () => 'ok',
        onUndo: nothing,
        meter: { manualCount: 19, helperCount: 44, prevManualCount: 27, prevHelperCount: 36, nextCandidate: { id: 'c1', name: w('Duyệt nhắc phí trễ', 'Late-fee reminders'), weeklyCount: 14 } },
      },
      {
        empty: { items: [], unreadableSources: [] },
        longText: { items: [{ id: 'lt', title: LONG_NAME, kind: LONG_NAME, blocks: LONG_NAME, daysWaiting: 12, amountMinor: HUGE, overdue: true }] },
        huge: { items: [{ id: 'h1', title: w('Hợp đồng lớn', 'Large settlement'), kind: w('Pháp lý', 'Legal'), blocks: w('Tài khoản ký quỹ', 'Escrow release'), daysWaiting: 99, amountMinor: HUGE, overdue: true }] },
        negative: { items: [{ id: 'n1', title: w('Điều chỉnh âm', 'Credit note'), kind: w('Kế toán', 'Credit'), blocks: w('Khóa sổ', 'Month close'), daysWaiting: 0, amountMinor: NEGATIVE }] },
        zero: { items: [{ id: 'z1', title: w('Xác nhận không thu phí', 'Zero-fee confirmation'), kind: w('Cho thuê', 'Rental'), blocks: w('Bàn giao chìa', 'Key handover'), daysWaiting: 0, amountMinor: 0 }] },
        manyItems: { items: many(24, (i) => ({ id: `m${i}`, title: `${w('Quyết định', 'Decision')} #${i + 1}`, kind: w('Chung', 'Ops'), blocks: w('Ca chiều', 'Afternoon shift'), daysWaiting: i % 9, amountMinor: (i + 1) * 100_000, overdue: i % 5 === 0 })) },
        rtl: { items: [{ id: 'rtl1', title: RTL_NAME, kind: w('Pháp lý', 'Legal'), blocks: RTL_NAME, daysWaiting: 2, amountMinor: 500_000 }] },
      },
    ),
})

const dryRun = defineDemo<DryRunProps>({
  id: 'dry-run',
  Component: DryRun,
  cases: () =>
    around<DryRunProps>(
      {
        title: w('Tự duyệt hoàn tiền phụ tùng', 'Auto-approve small part returns'),
        rows: sampleDryRows(),
        judge: refundJudge,
        initialLimits: { perActionMinor: 300_000 },
        minMinor: 0,
        maxMinor: 1_000_000,
        stepMinor: 50_000,
        onToggle: () => 'ok',
      },
      {
        empty: { rows: [] },
        longText: { title: LONG_NAME, rows: [{ id: 'lt', label: LONG_NAME, amountMinor: 200_000, actual: 'done' }] },
        huge: { rows: [{ id: 'h1', label: w('Đơn lô lớn', 'Fleet batch'), amountMinor: HUGE, actual: 'ask' }], maxMinor: HUGE },
        negative: { rows: [{ id: 'n1', label: w('Hoàn vượt mức', 'Over credit'), amountMinor: NEGATIVE, actual: 'ask' }] },
        zero: { rows: [{ id: 'z1', label: w('Phiếu 0đ', 'Zero ticket'), amountMinor: 0, actual: 'done' }], initialLimits: { perActionMinor: 0 } },
        manyItems: { rows: many(40, (i) => ({ id: `d${i}`, label: `${w('Đơn', 'Return')} #${i + 1}`, amountMinor: ((i % 10) + 1) * 100_000, actual: i % 2 === 0 ? 'done' : 'ask' })) },
        rtl: { title: RTL_NAME },
      },
    ),
})

const aiLimits = defineDemo<AiLimitsProps>({
  id: 'ai-limits',
  Component: AiLimits,
  cases: () =>
    around<AiLimitsProps>(
      {
        rules: sampleRules(),
        samplesByRule: { r1: sampleDryRows() },
        judge: refundJudge,
        onSaveRule: () => 'ok',
      },
      {
        empty: { rules: [] },
        longText: { rules: [{ id: 'lt', name: LONG_NAME, unit: LONG_NAME, tier: 'auto', isMoney: true, perActionMinor: 100_000 }] },
        huge: { rules: [{ id: 'h1', name: w('Hạn mức lớn', 'Wholesale limit'), unit: w('đơn', 'orders'), tier: 'auto', isMoney: true, perActionMinor: HUGE, dailyMinor: HUGE, priceDriftPct: 100 }] },
        negative: { rules: [{ id: 'n1', name: w('Khóa hoàn toàn', 'Blocked rule'), unit: w('đơn', 'orders'), tier: 'owner', lockedReason: w('Không được phép', 'Policy lock') }] },
        zero: { rules: [{ id: 'z1', name: w('Mức 0', 'Zero bound'), unit: w('đơn', 'orders'), tier: 'auto', isMoney: true, perActionMinor: 0, dailyMinor: 0, priceDriftPct: 0 }] },
        manyItems: { rules: many(12, (i) => ({ id: `r${i}`, name: `${w('Loại việc', 'Work kind')} ${i + 1}`, unit: w('việc', 'items'), tier: i % 3 === 0 ? 'auto' : i % 3 === 1 ? 'manager' : 'owner' })) },
        rtl: { rules: [{ id: 'rtl1', name: RTL_NAME, unit: w('đơn', 'orders'), tier: 'manager' }] },
      },
    ),
})

const actionCard = defineDemo<ActionCardProps>({
  id: 'action-card',
  Component: ActionCard,
  cases: () =>
    around<ActionCardProps>(
      {
        helper: w('Trợ lý hoàn tiền', 'Returns helper'),
        sentence: w(
          'Hoàn 420.000đ cho 2 khách hàng ở Harbour Auto Parts. (Thử nghiệm sai số: 999.000đ)',
          'Refund 420,000 for 2 customers at Harbour Auto Parts. (Flagged number: 999,000)',
        ),
        facts: { amountMinor: 420_000, count: 2 },
        changes: [
          { id: 'c1', field: w('Trạng thái đơn', 'Order status'), before: w('Chờ duyệt', 'Pending'), after: w('Đã hoàn tiền', 'Refunded') },
          { id: 'c2', field: w('Số tiền hoàn', 'Refund amount'), before: 0, after: 420_000, kind: 'money' },
        ],
        reaches: w('2 khách hàng qua email', '2 customers by email'),
        reversible: true,
        phase: 'proposed',
        expiresAtMs: NOW + 8 * 60_000 + 25_000,
        undoUntilMs: NOW + 25 * 60_000,
        nowMs: NOW,
        items: [
          { id: 'i1', label: '#4812' },
          { id: 'i2', label: '#4813', movedReason: w('Nhân viên kho đã đóng đơn', 'Warehouse already closed order') },
        ],
        onApprove: () => 'ok',
        onRefuse: nothing,
        onUndo: () => [
          { id: 'i1', label: '#4812' },
          { id: 'i2', label: '#4813', movedReason: w('Nhân viên kho đã đóng đơn', 'Warehouse already closed order') },
        ],
      },
      {
        empty: { changes: [], items: [] },
        longText: { helper: LONG_NAME, sentence: LONG_NAME, reaches: LONG_NAME },
        huge: { sentence: 'Refund 999,000,000,000 for 1 account.', facts: { amountMinor: HUGE, count: 1 } },
        negative: { phase: 'refused' },
        zero: { expiresAtMs: NOW - 1000, phase: 'proposed' },
        manyItems: { changes: many(10, (i) => ({ id: `c${i}`, field: `${w('Trường', 'Field')} ${i + 1}`, before: 'a', after: 'b' })) },
        rtl: { sentence: RTL_NAME, reaches: RTL_NAME },
      },
    ),
})

const helperLog = defineDemo<HelperLogProps>({
  id: 'helper-log',
  Component: HelperLog,
  cases: () =>
    around<HelperLogProps>(
      {
        entries: sampleLog(),
        staleProposals: [
          { id: 'st1', title: w('Hồ sơ cũ #88', 'Old docket #88'), helper: w('Trợ lý hồ sơ', 'Docket helper'), reason: w('Hồ sơ gốc đã đổi', 'Source changed'), canClose: true },
          { id: 'st2', title: w('Cọc nhà 4A', 'Unit 4A deposit'), helper: w('Trợ lý cho thuê', 'Leasing helper'), reason: w('Đang chờ đối soát', 'Awaiting bank match'), canClose: false, cannotCloseReason: w('Cần kế toán xác nhận', 'Needs accountant sign-off') },
        ],
        nowMs: NOW,
        onUndo: nothing,
      },
      {
        empty: { entries: [], staleProposals: [] },
        longText: { entries: [{ id: 'lt', helper: LONG_NAME, day: '2026-12-23', time: '09:00', summary: LONG_NAME, outcome: 'done', costMinor: 500, allowedBy: LONG_NAME }] },
        huge: { entries: [{ id: 'h1', helper: w('Trợ lý', 'Helper'), day: '2026-12-23', time: '10:00', summary: w('Lô lớn', 'Big run'), outcome: 'done', costMinor: HUGE, allowedBy: w('Chủ sở hữu', 'Owner') }] },
        negative: { entries: [{ id: 'n1', helper: w('Trợ lý', 'Helper'), day: '2026-12-23', time: '10:00', summary: w('Thất bại', 'Failed run'), outcome: 'failed', costMinor: NEGATIVE, allowedBy: w('Tự động', 'Auto rule') }] },
        zero: { entries: [{ id: 'z1', helper: w('Trợ lý', 'Helper'), day: '2026-12-23', time: '10:00', summary: w('Miễn phí', 'Zero cost'), outcome: 'done', costMinor: 0, allowedBy: w('Tự động', 'Auto rule') }], staleProposals: [] },
        manyItems: { entries: many(30, (i) => ({ id: `m${i}`, helper: i % 2 === 0 ? w('Trợ lý A', 'Helper A') : w('Trợ lý B', 'Helper B'), day: i < 15 ? '2026-12-23' : '2026-12-22', time: `${String(8 + (i % 10)).padStart(2, '0')}:15`, summary: `${w('Tác vụ', 'Action')} #${i + 1}`, outcome: i % 4 === 0 ? 'undone' : 'done', costMinor: (i + 1) * 100, allowedBy: w('Tự động', 'Auto rule') })) },
        rtl: { entries: [{ id: 'rtl1', helper: RTL_NAME, day: '2026-12-23', time: '09:00', summary: RTL_NAME, outcome: 'done', costMinor: 100, allowedBy: RTL_NAME }] },
      },
    ),
})
export const HANDOVER_DEMOS: BankDemo<any>[] = [ownerQueue, dryRun, aiLimits, actionCard, helperLog]
