// origin: siso build (x50-bank). Every edge case of the AI components (made-up data, core/fixtures.ts).
import { useState } from 'react'
import { defineDemo, w } from '../core/types.ts'
import { HUGE, HUGER, LONG_NAME, LONG_PERSON, LONG_PRODUCT, NEGATIVE, NOW, RTL_NAME, many } from '../core/fixtures.ts'
import { ConfidenceMeter, type ConfidenceMeterProps } from './confidence-meter.tsx'
import { ChangeApproval, type ChangeApprovalProps, type FieldChange } from './change-approval.tsx'
import { AgentProposal, type AgentProposalProps } from './agent-proposal.tsx'
import { AssistantAnswer, type AssistantAnswerProps } from './assistant-answer.tsx'
import { ToolCall, type ToolCallProps } from './tool-call.tsx'
import { AgentPlan, type AgentPlanProps } from './agent-plan.tsx'
import { ContextMeter, type ContextMeterProps } from './context-meter.tsx'
import { AssistantState, type AssistantStateProps } from './assistant-state.tsx'

const retry = () => {}

const conf = (): ConfidenceMeterProps => ({ value: 0.82, basis: w('14 đơn giống nhau trong 30 ngày', '14 similar orders in 30 days'), onRetry: retry })
const confidenceMeter = defineDemo<ConfidenceMeterProps>({
  id: 'confidence-meter',
  Component: ConfidenceMeter,
  cases: () => ({
    ready: conf(),
    loading: { ...conf(), status: 'loading' },
    empty: { ...conf(), status: 'empty', why: w('Trợ lý chưa chấm điểm đề xuất này.', 'The assistant has not scored this proposal.') },
    error: { ...conf(), status: 'error' },
    stale: { ...conf(), status: 'stale', why: w('Điểm từ hôm qua.', 'Score from yesterday.') },
    offline: { ...conf(), status: 'offline' },
    forbidden: { ...conf(), status: 'forbidden' },
    readOnly: { ...conf(), readOnly: true, value: 0.64 },
    longText: { ...conf(), basis: LONG_NAME },
    huge: { ...conf(), value: 42 },
    negative: { ...conf(), value: -0.3 },
    zero: { ...conf(), value: 0 },
    manyItems: { ...conf(), value: 0.35 },
    rtl: conf(),
    narrow: { ...conf(), value: 0.5 },
  }),
})

const CHANGES = (): FieldChange[] => [
  { id: 'gia', field: w('Giá bán', 'Selling price'), before: 450_000, after: 429_000, kind: 'money' },
  { id: 'ton', field: w('Tồn tối thiểu', 'Reorder point'), before: 12, after: 20, kind: 'number' },
  { id: 'ncc', field: w('Nhà cung cấp', 'Supplier'), before: 'Công ty Gia dụng Minh Long', after: 'Công ty TNHH Bếp Xanh' },
  { id: 'ghi', field: w('Ghi chú', 'Note'), before: null, after: w('Giảm giá theo đối thủ tuần 45', 'Price match, week 45') },
]
const diff = (): ChangeApprovalProps => ({ changes: CHANGES(), onApply: retry, onRejectAll: retry, onRetry: retry })
const changeApproval = defineDemo<ChangeApprovalProps>({
  id: 'change-approval',
  Component: ChangeApproval,
  Live: function LiveDiff({ base }) {
    const [ids, setIds] = useState<string[]>(() => base.changes.map((change) => change.id))
    return <ChangeApproval {...base} accepted={ids} onAcceptedChange={setIds} />
  },
  cases: () => ({
    ready: diff(),
    loading: { ...diff(), status: 'loading' },
    empty: { ...diff(), changes: [], why: w('Trợ lý chưa đề xuất thay đổi nào.', 'The assistant has proposed no change.') },
    error: { ...diff(), status: 'error' },
    stale: { ...diff(), status: 'stale', why: w('Bản ghi đã đổi sau khi trợ lý đề xuất.', 'The record changed after the assistant proposed this.') },
    offline: { ...diff(), status: 'offline' },
    forbidden: { ...diff(), status: 'forbidden' },
    readOnly: { ...diff(), readOnly: true },
    longText: { ...diff(), changes: [{ id: 'ten', field: w('Tên sản phẩm', 'Product name'), before: LONG_PRODUCT, after: `${LONG_PRODUCT} – ${LONG_NAME}` }, ...CHANGES().slice(1)] },
    huge: { ...diff(), changes: [{ id: 'han', field: w('Hạn mức nợ', 'Credit limit'), before: HUGE, after: HUGER, kind: 'money' }, ...CHANGES().slice(1)] },
    negative: { ...diff(), changes: [{ id: 'cong', field: w('Công nợ', 'Balance'), before: 1_200_000, after: NEGATIVE, kind: 'money' }, ...CHANGES().slice(1)] },
    zero: { ...diff(), changes: [{ id: 'gia', field: w('Giá bán', 'Selling price'), before: 450_000, after: 0, kind: 'money' }, { id: 'ton', field: w('Tồn tối thiểu', 'Reorder point'), before: 0, after: 0, kind: 'number' }] },
    manyItems: { ...diff(), changes: many(10_000, (i) => ({ id: `c${i}`, field: `SKU-${String(i + 1).padStart(5, '0')} ${w('giá bán', 'price')}`, before: 100_000 + i * 100, after: 95_000 + i * 100, kind: 'money' as const })) },
    rtl: { ...diff(), changes: [{ id: 'kh', field: w('Khách hàng', 'Customer'), before: RTL_NAME, after: LONG_PERSON }, ...CHANGES().slice(1)] },
    narrow: diff(),
  }),
})

const prop = (): AgentProposalProps => ({
  agent: w('Trợ lý kho', 'Stock assistant'),
  title: w('Đặt thêm 40 nồi cơm điện 1,8L từ Bếp Xanh', 'Order 40 more 1.8L rice cookers from Bep Xanh'),
  reason: w('Tồn còn 6, bán trung bình 3 cái/ngày; hàng về sau 5 ngày nên sẽ hết trước khi về.', 'Six left, selling three a day; delivery takes five days, so it runs out first.'),
  confidence: 0.86, basis: w('Bán hàng 60 ngày qua', 'The last 60 days of sales'), impact: -18_400_000,
  touches: [w('Kho · Nồi cơm 1,8L', 'Stock · 1.8L cooker'), w('Đơn mua hàng', 'Purchase orders')],
  hiddenValuesCount: 2,
  expiresAt: '2026-12-23T09:22:00+07:00',
  nowMs: new Date('2026-12-23T09:15:00+07:00').getTime(),
  changes: CHANGES().slice(0, 2), createdAt: '2026-11-09T09:12:00+07:00',
  onApprove: retry, onReject: retry, onEdit: retry, onUndo: retry, onRunAgain: retry, onRetry: retry,
})
const agentProposal = defineDemo<AgentProposalProps>({
  id: 'agent-proposal',
  Component: AgentProposal,
  cases: () => ({
    ready: prop(),
    loading: { ...prop(), status: 'loading' },
    empty: { ...prop(), status: 'empty', why: w('Không có đề xuất nào đang chờ. Trợ lý chạy lại lúc 18:00.', 'Nothing is waiting. The assistant runs again at 18:00.') },
    error: { ...prop(), status: 'error' },
    stale: { ...prop(), snapshotVersion: 'v1', liveSnapshotVersion: 'v2' },
    offline: { ...prop(), status: 'offline' },
    forbidden: { ...prop(), status: 'forbidden', why: w('Chỉ quản lý kho được duyệt đề xuất đặt hàng.', 'Only the stock manager can approve purchase proposals.') },
    readOnly: { ...prop(), decision: { verdict: 'approved', by: 'Trần Quốc Tuấn', at: NOW, note: w('Đặt 30 thôi', 'Only 30') } },
    longText: { ...prop(), agent: LONG_PERSON, title: LONG_PRODUCT, reason: LONG_NAME },
    huge: { ...prop(), impact: -HUGE, confidence: 0.99 },
    negative: { ...prop(), decision: { verdict: 'approved_failed', by: 'Lê Thị Hồng', at: NOW, note: w('Mạng gián đoạn khi gửi đơn', 'Connection dropped while sending') }, confidence: 0.31 },
    zero: { ...prop(), impact: 0, confidence: 0, changes: [], touches: [], hiddenValuesCount: 0 },
    manyItems: { ...prop(), changes: many(10_000, (i) => ({ id: `c${i}`, field: `SKU-${String(i + 1).padStart(5, '0')}`, before: 10, after: 10 + (i % 9), kind: 'number' as const })) },
    rtl: { ...prop(), agent: RTL_NAME, title: RTL_NAME },
    narrow: { ...prop(), busy: true },
  }),
})

const ansBase = (): AssistantAnswerProps => ({
  answerState: 'complete',
  author: w('Trợ lý bán hàng', 'Sales assistant'),
  time: '09:14',
  text: w('Tuần này doanh thu đạt **142.500.000 đ**, tăng 12% so với tuần trước. Hai mặt hàng bán chạy nhất là nồi cơm 1,8L và ấm siêu tốc.', 'Revenue reached **$14,250** this week, up 12% over last week. Top sellers were the 1.8L rice cooker and electric kettle.'),
  tools: [{ id: 't1', name: 'sales_summary', detail: '7d', status: 'done' }, { id: 't2', name: 'top_items', detail: 'limit 5', status: 'done' }],
  sources: [
    { id: 's1', label: w('Báo cáo doanh thu tuần 51', 'Week 51 sales summary'), note: '09:12' },
    { id: 's2', label: w('Sổ tồn kho chi nhánh Q1', 'District 1 stock ledger'), note: '09:10' },
  ],
  defaultSourcesOpen: true,
  onStop: retry, onResume: retry, onFeedback: () => {}, onRetry: retry,
})
const assistantAnswer = defineDemo<AssistantAnswerProps>({
  id: 'assistant-answer',
  Component: AssistantAnswer,
  cases: () => ({
    ready: ansBase(),
    loading: { ...ansBase(), status: 'loading' },
    empty: { ...ansBase(), status: 'empty', why: w('Chưa có câu trả lời nào.', 'No answer yet.') },
    error: { ...ansBase(), answerState: 'error', errorKind: 'timeout' },
    stale: { ...ansBase(), status: 'stale', why: w('Dữ liệu từ sáng hôm qua.', 'Data from yesterday morning.') },
    offline: { ...ansBase(), status: 'offline' },
    forbidden: { ...ansBase(), status: 'forbidden' },
    readOnly: { ...ansBase(), readOnly: true },
    longText: { ...ansBase(), text: `${LONG_NAME} ${LONG_PRODUCT}`, sources: [{ id: 's1', label: LONG_NAME }] },
    huge: { ...ansBase(), text: w(`Tổng giá trị: ${HUGE} đ`, `Total value: $${HUGE}`) },
    negative: { ...ansBase(), answerState: 'stopped', text: w('Đang tổng hợp nửa đầu tuần…', 'Summarizing the first half of the week…') },
    zero: { ...ansBase(), text: '', sources: [], tools: [] },
    manyItems: { ...ansBase(), sources: many(10_000, (i) => ({ id: `src-${i}`, label: `${w('Tài liệu', 'Document')} #${i + 1}` })) },
    rtl: { ...ansBase(), author: RTL_NAME, text: RTL_NAME },
    narrow: { ...ansBase(), answerState: 'streaming' },
  }),
})

const toolBase = (): ToolCallProps => ({
  name: 'lookup_stock',
  title: w('Kiểm tra tồn kho', 'Check stock levels'),
  summary: w('Còn 6 chiếc tại kho Q1', '6 units left at D1 warehouse'),
  state: 'done',
  durationMs: 248,
  args: { sku: 'RC-18L', warehouse: 'Q1', includePending: true, note: null },
  result: { onHand: 6, incoming: 40, reorderPoint: 12 },
  defaultOpen: true,
  onRetry: retry,
})
const toolCall = defineDemo<ToolCallProps>({
  id: 'tool-call',
  Component: ToolCall,
  cases: () => ({
    ready: toolBase(),
    loading: { ...toolBase(), status: 'loading' },
    empty: { ...toolBase(), status: 'empty' },
    error: { ...toolBase(), state: 'error', error: w('Không đọc được kho Q1 lúc này.', 'Could not read D1 warehouse right now.'), result: undefined },
    stale: { ...toolBase(), status: 'stale' },
    offline: { ...toolBase(), status: 'offline' },
    forbidden: { ...toolBase(), name: 'confirm_order', readOnlyAssistant: true },
    readOnly: { ...toolBase(), readOnly: true },
    longText: { ...toolBase(), title: LONG_PRODUCT, summary: LONG_NAME },
    huge: { ...toolBase(), durationMs: 185_000, result: { total: HUGE } },
    negative: { ...toolBase(), result: { balance: NEGATIVE } },
    zero: { ...toolBase(), args: undefined, result: undefined, durationMs: 0 },
    manyItems: { ...toolBase(), result: { count: 10_000, sample: ['A1', 'A2', 'A3'] } },
    rtl: { ...toolBase(), title: RTL_NAME, summary: RTL_NAME },
    narrow: { ...toolBase(), state: 'running', result: undefined },
  }),
})

const planBase = (): AgentPlanProps => ({
  title: w('Chuẩn bị đề xuất đặt hàng tuần 51', 'Prepare week 51 restock proposal'),
  description: w('Rà soát hàng sắp hết và tạo bản nháp chờ quản lý duyệt.', 'Review low stock and draft an order for manager approval.'),
  steps: [
    { id: '1', title: w('Đọc tồn kho 3 chi nhánh', 'Read stock across 3 branches'), status: 'done' },
    { id: '2', title: w('So sánh tốc độ bán 60 ngày', 'Compare 60-day sell-through'), status: 'active', detail: w('Đang tính SKU thứ 42/60', 'Checking SKU 42 of 60') },
    { id: '3', title: w('Soạn đề xuất gửi duyệt', 'Draft approval proposal'), status: 'pending' },
  ],
  onStop: retry, onRetry: retry,
})
const agentPlan = defineDemo<AgentPlanProps>({
  id: 'agent-plan',
  Component: AgentPlan,
  cases: () => ({
    ready: planBase(),
    loading: { ...planBase(), status: 'loading' },
    empty: { ...planBase(), steps: [] },
    error: { ...planBase(), status: 'error' },
    stale: { ...planBase(), status: 'stale' },
    offline: { ...planBase(), status: 'offline' },
    forbidden: { ...planBase(), status: 'forbidden' },
    readOnly: { ...planBase(), readOnly: true },
    longText: { ...planBase(), title: LONG_PRODUCT, description: LONG_NAME },
    huge: { ...planBase(), steps: planBase().steps.map((s) => ({ ...s, status: 'done' as const })) },
    negative: { ...planBase(), steps: [{ id: '1', title: w('Đọc kho', 'Read stock'), status: 'done' }, { id: '2', title: w('Tạo đơn nháp', 'Create draft'), status: 'failed', detail: w('Thiếu nhà cung cấp mặc định', 'Default supplier missing') }] },
    zero: { ...planBase(), steps: [{ id: '1', title: w('Đã dừng', 'Stopped'), status: 'stopped' }] },
    manyItems: { ...planBase(), steps: many(10_000, (i) => ({ id: `p-${i}`, title: `${w('Bước', 'Step')} ${i + 1}`, status: i < 2 ? 'done' as const : 'pending' as const })) },
    rtl: { ...planBase(), title: RTL_NAME },
    narrow: planBase(),
  }),
})

const ctxBase = (): ContextMeterProps => ({
  usedTokens: 42_500,
  maxTokens: 200_000,
  breakdown: { system: 4_500, docs: 18_000, chat: 16_000, output: 4_000 },
  onRetry: retry,
})
const contextMeter = defineDemo<ContextMeterProps>({
  id: 'context-meter',
  Component: ContextMeter,
  cases: () => ({
    ready: ctxBase(),
    loading: { ...ctxBase(), status: 'loading' },
    empty: { ...ctxBase(), status: 'empty' },
    error: { ...ctxBase(), status: 'error' },
    stale: { ...ctxBase(), status: 'stale' },
    offline: { ...ctxBase(), status: 'offline' },
    forbidden: { ...ctxBase(), status: 'forbidden' },
    readOnly: { ...ctxBase(), readOnly: true, compact: true },
    longText: { ...ctxBase(), label: LONG_NAME },
    huge: { ...ctxBase(), usedTokens: 192_000, maxTokens: 200_000 },
    negative: { ...ctxBase(), usedTokens: -10 },
    zero: { ...ctxBase(), usedTokens: 0, breakdown: undefined },
    manyItems: { ...ctxBase(), usedTokens: 158_000 },
    rtl: { ...ctxBase(), label: RTL_NAME },
    narrow: { ...ctxBase(), usedTokens: 165_000 },
  }),
})

const stateBase = (): AssistantStateProps => ({
  state: 'thinking',
  onRetry: retry, onResume: retry, onEditPrompt: retry,
})
const assistantState = defineDemo<AssistantStateProps>({
  id: 'assistant-state',
  Component: AssistantState,
  cases: () => ({
    ready: stateBase(),
    loading: { ...stateBase(), status: 'loading' },
    empty: { ...stateBase(), state: 'asleep' },
    error: { ...stateBase(), state: 'problem', errorKind: 'quota' },
    stale: { ...stateBase(), state: 'reconnecting' },
    offline: { ...stateBase(), status: 'offline' },
    forbidden: { ...stateBase(), status: 'forbidden' },
    readOnly: { ...stateBase(), state: 'stopped', readOnly: true },
    longText: { ...stateBase(), title: LONG_PRODUCT, detail: LONG_NAME },
    huge: { ...stateBase(), state: 'talking' },
    negative: { ...stateBase(), state: 'stopped' },
    zero: { ...stateBase(), state: 'tip' },
    manyItems: { ...stateBase(), state: 'reading' },
    rtl: { ...stateBase(), title: RTL_NAME },
    narrow: { ...stateBase(), state: 'stopped', compact: true },
  }),
})

export const AI_DEMOS = [
  confidenceMeter,
  changeApproval,
  agentProposal,
  assistantAnswer,
  toolCall,
  agentPlan,
  contextMeter,
  assistantState,
]
