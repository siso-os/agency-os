// origin: siso build (kit2-running). Every edge case of the control parts, on made-up people and businesses.
import { defineDemo, w } from '../core/types.ts'
import { HUGE, LONG_NAME, LONG_PERSON, NEGATIVE, NOW, PEOPLE, RTL_NAME, many } from '../core/fixtures.ts'
import { around } from '../game/demos.tsx'
import { HealthPage, type HealthPageProps } from './health-page.tsx'
import { OfflineBanner, type OfflineBannerProps } from './offline-banner.tsx'
import { AlertCard, type AlertCardProps } from './alert-card.tsx'
import { Timesheet, type TimesheetProps } from './timesheet.tsx'
import { Ledger, type LedgerProps } from './ledger.tsx'
import { ChecksPanel, type ChecksPanelProps } from './checks-panel.tsx'
import { SpendMeter, type SpendMeterProps } from './spend-meter.tsx'
import type { HealthPart } from './health-core.ts'
import type { LedgerEntry } from './ledger-core.ts'
import type { PayPeriod } from './timesheet-core.ts'
import type { ChecksResult } from './checks-core.ts'

const noop = () => {}

const HEALTH_PARTS = (): HealthPart[] => [
  { id: 'einvoice', name: w('Hoá đơn điện tử', 'E-invoice issuer'), state: 'down', lastProofAt: '2026-11-09T09:12:00+07:00', detail: w('Nhà cung cấp chưa nhận hoá đơn', 'The provider is not taking invoices'), owner: PEOPLE[0], nextAction: w('Hoá đơn được giữ lại và tự gửi sau', 'Invoices are held and sent when it is back') },
  { id: 'audio', name: w('Ghi âm quầy lễ tân', 'Front-desk recorder'), state: 'blocked', lastProofAt: '2026-11-09T10:25:00+07:00', detail: w('Đang chạy nhưng không có tiếng', 'It runs, but hears nothing'), owner: PEOPLE[2], nextAction: w('Kiểm tra dây mic bàn số 1', 'Check microphone cable at desk 1') },
  { id: 'bank', name: w('Đồng bộ ngân hàng', 'Bank feed'), state: 'unknown', lastProofAt: null, detail: w('Chưa từng thấy số liệu về', 'No figures have ever arrived'), nextAction: w('Kết nối lại ngân hàng', 'Connect the bank again') },
  { id: 'zalo', name: w('Tin nhắn khách hàng', 'Customer messages'), state: 'stale', lastProofAt: '2026-11-09T08:00:00+07:00' },
  { id: 'pos', name: w('Máy bán hàng', 'Point of sale'), state: 'ok', lastProofAt: '2026-11-09T10:29:45+07:00' },
  { id: 'stock', name: w('Kho hàng', 'Inventory sync'), state: 'ok', lastProofAt: '2026-11-09T10:29:50+07:00' },
]
const healthPage = defineDemo<HealthPageProps>({
  id: 'health-page', page: true, Component: HealthPage,
  cases: () => around<HealthPageProps>({ parts: HEALTH_PARTS(), onCheckAgain: noop, onOpenPart: noop }, {
    empty: { parts: [] },
    longText: { parts: [{ ...HEALTH_PARTS()[0]!, name: LONG_NAME, detail: LONG_PRODUCT_NOTE, owner: LONG_PERSON }, ...HEALTH_PARTS().slice(1)] },
    huge: { parts: HEALTH_PARTS(), alertSinkIssues: [w('Cổng bỏ qua (port 9) không gửi được cảnh báo', 'Discard port 9 drops every alert'), w('Chu kỳ kiểm tra 600.000 ms vượt giới hạn 60.000 ms', 'Poll interval 600000 ms exceeds 60000 ms limit')] },
    negative: { parts: HEALTH_PARTS().filter((p) => p.state !== 'ok') },
    zero: { parts: HEALTH_PARTS().filter((p) => p.state === 'ok') },
    manyItems: { parts: many(120, (i) => ({ id: `hp-${i}`, name: `${w('Dịch vụ', 'Service')} ${i + 1}`, state: (i % 10 === 0 ? 'unknown' : 'ok') as HealthPart['state'], lastProofAt: i % 10 === 0 ? null : NOW })) },
    rtl: { parts: [{ ...HEALTH_PARTS()[0]!, name: RTL_NAME }, ...HEALTH_PARTS().slice(1)] },
  }),
})
const LONG_PRODUCT_NOTE = 'Không kết nối được tới máy chủ đồng bộ sau 5 lần thử liên tiếp trong giờ cao điểm buổi sáng'

const offlineBanner = defineDemo<OfflineBannerProps>({
  id: 'offline-banner', Component: OfflineBanner,
  cases: () => around<OfflineBannerProps>({ connection: 'offline', queuedCount: 3, wakeLock: 'refused', onReconnectNow: noop }, {
    readOnly: { connection: 'reconnecting', attempt: 2, retryInSeconds: 4 },
    longText: { connection: 'offline', queuedCount: 12, wakeLock: 'unsupported' },
    huge: { connection: 'offline', queuedCount: 12_345 },
    negative: { connection: 'reconnecting', attempt: 5, retryInSeconds: 30 },
    zero: { connection: 'back', sentCount: 4, onDismiss: noop },
    manyItems: { connection: 'back', sentCount: 999, onDismiss: noop },
    rtl: { connection: 'offline', queuedCount: 3 },
  }),
})

const alertCard = defineDemo<AlertCardProps>({
  id: 'alert-card', Component: AlertCard,
  cases: () => around<AlertCardProps>({
    alert: {
      id: 'a-1',
      owner: 'person',
      title: w('Máy in hoá đơn quầy chính mất kết nối', 'Front-desk receipt printer disconnected'),
      detail: w('Đã thử gửi lại 3 lần. Kiểm tra giấy in và cáp mạng.', 'Retried 3 times. Check paper roll and network cable.'),
      returned: true,
      occurrences: 3,
      lastSeenAt: NOW,
      actionLabel: w('Mở hướng dẫn', 'Open checklist'),
    },
    onAction: noop,
  }, {
    readOnly: { alert: { id: 'a-ro', owner: 'self', title: w('Kết nối kho chập chờn — tự nối lại', 'Warehouse link blip — reconnecting itself'), occurrences: 1, lastSeenAt: NOW } },
    longText: { alert: { id: 'a-long', owner: 'assistant', title: LONG_NAME, detail: LONG_PRODUCT_NOTE, actionLabel: w('Giao cho trợ lý', 'Ask assistant') } },
    huge: { alert: { id: 'a-huge', owner: 'person', title: w('Hàng đợi quá hạn', 'Queue backlog'), occurrences: 12_345, returned: true, lastSeenAt: NOW } },
    negative: { alert: { id: 'a-neg', owner: 'machine', title: w('Chứng chỉ sắp hết hạn', 'Certificate expiring soon'), occurrences: 1, lastSeenAt: NOW } },
    zero: { alert: { id: 'a-zero', owner: 'self', title: w('Đồng bộ chậm nhẹ — tự khắc phục', 'Minor sync delay — self-heals'), occurrences: 1, lastSeenAt: NOW } },
    manyItems: { alert: { id: 'a-many', owner: 'assistant', title: w('24 đơn chưa khớp mã vận đơn', '24 orders missing tracking codes'), occurrences: 2, returned: true } },
    rtl: { alert: { id: 'a-rtl', owner: 'person', title: RTL_NAME, returned: true, occurrences: 2 } },
  }),
})

const WEEK_DAYS = (bad = false) => [
  { id: 'd1', day: '2026-11-09', hours: 8, note: w('Ca sáng', 'Morning') },
  { id: 'd2', day: '2026-11-10', hours: 8 },
  { id: 'd3', day: '2026-11-11', hours: bad ? 25.5 : 8.5 },
  { id: 'd4', day: '2026-11-12', hours: 7.5 },
  { id: 'd5', day: '2026-11-13', hours: 8 },
  { id: 'd6', day: '2026-11-14', hours: 0 },
  { id: 'd7', day: '2026-11-15', hours: 0 },
]
const BASE_PERIOD = (): PayPeriod => ({
  id: 'pp-46', personId: 'p1', personName: PEOPLE[1]!, weekStart: '2026-11-09', state: 'submitted',
  days: WEEK_DAYS(false), salesBase: 25_000_000,
  frozen: { ratePerHour: 95_000, commissionBps: 200, totalHours: 40, salesBase: 25_000_000, totalMinor: 4_300_000, frozenAt: '2026-11-15T18:05:00+07:00' },
})
const timesheet = defineDemo<TimesheetProps>({
  id: 'timesheet', page: true, Component: Timesheet,
  cases: () => around<TimesheetProps>({ period: BASE_PERIOD(), liveRatePerHour: 110_000, liveCommissionBps: 250, onApprove: noop, onReject: noop }, {
    empty: { period: { ...BASE_PERIOD(), days: [] } },
    readOnly: { period: { ...BASE_PERIOD(), state: 'approved' } },
    longText: { period: { ...BASE_PERIOD(), personName: LONG_PERSON, rejectReason: LONG_PRODUCT_NOTE, state: 'draft', frozen: null } },
    huge: { liveRatePerHour: 10_000_000, period: { ...BASE_PERIOD(), frozen: { ...BASE_PERIOD().frozen!, totalMinor: HUGE } } },
    negative: { period: { ...BASE_PERIOD(), state: 'draft', frozen: null, days: WEEK_DAYS(true), rejectReason: w('Ngày 11/11 ghi 25,5 giờ — vượt quá 24 giờ', '11/11 shows 25.5 hours — exceeds 24 hours') }, onSubmit: noop, onChangeHours: noop },
    zero: { period: { ...BASE_PERIOD(), state: 'draft', frozen: null, days: WEEK_DAYS(false).map((d) => ({ ...d, hours: 0 })) }, onSubmit: noop, onChangeHours: noop },
    manyItems: { period: { ...BASE_PERIOD(), state: 'draft', frozen: null, days: many(14, (i) => ({ id: `m${i}`, day: `2026-11-${String(i + 1).padStart(2, '0')}`, hours: 6 })) }, onSubmit: noop },
    rtl: { period: { ...BASE_PERIOD(), personName: RTL_NAME } },
  }),
})

const LEDGER_ENTRIES = (): LedgerEntry[] => [
  {
    id: 'JE-1001', at: '2026-11-09T09:10:00+07:00', actor: PEOPLE[0]!, description: w('Thu tiền mặt đơn bán #408', 'Cash sale #408'),
    lines: [{ account: w('111 · Tiền mặt', '111 · Cash'), side: 'debit', amount: 1_250_000 }, { account: w('511 · Doanh thu', '511 · Revenue'), side: 'credit', amount: 1_250_000 }],
  },
  {
    id: 'JE-1002', at: '2026-11-09T09:45:00+07:00', actor: PEOPLE[2]!, description: w('Hoàn tiền đơn trùng #408', 'Refund duplicate #408'), reversesId: 'JE-1001',
    lines: [{ account: w('111 · Tiền mặt', '111 · Cash'), side: 'credit', amount: 1_250_000 }, { account: w('511 · Doanh thu', '511 · Revenue'), side: 'debit', amount: 1_250_000 }],
  },
  {
    id: 'JE-1003', at: '2026-11-09T10:15:00+07:00', actor: PEOPLE[1]!, description: w('Chuyển khoản đơn #409', 'Bank transfer order #409'),
    lines: [{ account: w('112 · Ngân hàng', '112 · Bank'), side: 'debit', amount: 3_400_000 }, { account: w('511 · Doanh thu', '511 · Revenue'), side: 'credit', amount: 3_400_000 }],
  },
]
const ledger = defineDemo<LedgerProps>({
  id: 'ledger', Component: Ledger,
  cases: () => around<LedgerProps>({
    entries: LEDGER_ENTRIES(),
    chainStatus: { ok: true, count: 3, headHash: 'a93f01c8e2b4d719f8431209876543210123456789abcdef0123456789abcdef' },
    onReverse: noop,
  }, {
    empty: { entries: [] },
    longText: { entries: [{ ...LEDGER_ENTRIES()[2]!, description: LONG_NAME }] },
    huge: { entries: [{ ...LEDGER_ENTRIES()[2]!, lines: [{ account: '112 · Bank', side: 'debit', amount: HUGE }, { account: '511 · Revenue', side: 'credit', amount: HUGE }] }] },
    negative: { chainStatus: { ok: false, brokenAt: 1, reason: 'hash_mismatch' }, entries: LEDGER_ENTRIES() },
    zero: { entries: [], chainStatus: { ok: true, count: 0, headHash: '0'.repeat(64) } },
    manyItems: { entries: many(120, (i) => ({ id: `JE-${2000 + i}`, at: NOW, actor: PEOPLE[i % PEOPLE.length]!, description: `${w('Bút toán', 'Entry')} #${i + 1}`, lines: [{ account: '111 · Cash', side: 'debit', amount: 100_000 }, { account: '511 · Revenue', side: 'credit', amount: 100_000 }] })) },
    rtl: { entries: [{ ...LEDGER_ENTRIES()[2]!, description: RTL_NAME }] },
  }),
})

const CHECKS_BLOCKED = (): ChecksResult => ({
  ok: false,
  blocks: [
    { code: 'STOCK_SHORT', severity: 'block', text: w('Không đủ hàng: còn 3 bao xi măng (cần 5)', 'Not enough stock: 3 bags left (need 5)'), source: w('Tồn kho quầy 1', 'Stock count, shop 1'), fixLabel: w('Giảm về 3', 'Set to 3') },
    { code: 'MISSING_TAX', severity: 'block', text: w('Thiếu mã số thuế khách doanh nghiệp', 'Missing tax ID for business customer'), source: w('Quy định hoá đơn điện tử', 'E-invoice rule'), fixLabel: w('Thêm mã số thuế', 'Add tax ID') },
  ],
  warnings: [
    { code: 'LOW_MARGIN', severity: 'warn', text: w('Giá bán thấp hơn giá vốn 6%', 'Price is 6% below cost'), source: w('Chính sách giá', 'Pricing policy'), fixLabel: w('Xem giá vốn', 'Review cost') },
  ],
})
const checksPanel = defineDemo<ChecksPanelProps>({
  id: 'checks-panel', Component: ChecksPanel,
  cases: () => around<ChecksPanelProps>({ result: CHECKS_BLOCKED(), onFix: noop, onRefuse: noop }, {
    empty: { result: null },
    longText: { result: { ok: false, blocks: [{ code: 'LONG', severity: 'block', text: LONG_NAME, source: LONG_PRODUCT_NOTE, fixLabel: w('Sửa ngay', 'Fix now') }], warnings: [] } },
    huge: { result: { ok: false, blocks: many(12, (i) => ({ code: `B-${i}`, severity: 'block', text: `${w('Lỗi kiểm tra', 'Check failure')} #${i + 1}` })), warnings: [] } },
    negative: { result: CHECKS_BLOCKED() },
    zero: { result: { ok: true, blocks: [], warnings: [] }, goodNote: w('Còn lại sau đơn này: 36 bao', 'Left after this sale: 36 bags') },
    manyItems: { result: { ok: true, blocks: [], warnings: many(10, (i) => ({ code: `W-${i}`, severity: 'warn', text: `${w('Lưu ý', 'Warning')} #${i + 1}` })) } },
    rtl: { result: { ok: false, blocks: [{ code: 'RTL', severity: 'block', text: RTL_NAME }], warnings: [] } },
  }),
})

const spendMeter = defineDemo<SpendMeterProps>({
  id: 'spend-meter', Component: SpendMeter,
  cases: () => around<SpendMeterProps>({
    title: w('Ngân sách trợ lý AI tháng này', 'Assistant budget this month'),
    spent: 1_850_000, cap: 2_000_000,
    atCapAction: w('Dừng ngay trước lượt gọi tiếp theo', 'Stops before the next turn'),
  }, {
    longText: { title: LONG_NAME, atCapAction: LONG_PRODUCT_NOTE },
    huge: { spent: HUGE, cap: HUGE },
    negative: { spent: NEGATIVE, cap: 2_000_000 },
    zero: { spent: 0, cap: 0, atCapAction: w('Chặn mọi lượt gọi', 'Blocks every call') },
    manyItems: { unit: 'credits', spent: 84_500, cap: 100_000 },
    rtl: { title: RTL_NAME },
  }),
})
export const CONTROL_DEMOS: import('../core/types.ts').BankDemo<any>[] = [
  healthPage, offlineBanner, alertCard, timesheet, ledger, checksPanel, spendMeter,
]
