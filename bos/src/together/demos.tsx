// origin: siso build. Every edge case of the together parts, on made-up people and businesses.
import { defineDemo, w, type BankDemo } from '../core/types.ts'
import { HUGE, LONG_NAME, LONG_PERSON, NEGATIVE, RTL_NAME, many } from '../core/fixtures.ts'
import { around } from '../game/demos.tsx'
import { Inbox, type InboxItem, type InboxProps } from './inbox.tsx'
import { CalendarBoard, type CalendarBoardProps, type CalendarEvent, type CalendarResource } from './calendar-board.tsx'
import { TeamChat, type ChatRoom, type TeamChatProps, type TeamMessage } from './team-chat.tsx'
import { Composer, type ComposerCommand, type ComposerMention, type ComposerProps } from './composer.tsx'
import { NotificationsPanel, type NotificationEntry, type NotificationsPanelProps } from './notifications.tsx'
import { FilesManager, type FileEntry, type FilesManagerProps, type UploadProgress } from './files.tsx'
import { TimelineFeed, type TimelineFeedEntry, type TimelineFeedProps } from './timeline-feed.tsx'
import type { TogetherActor } from './shared.tsx'

const retry = () => {}

const ACTORS: TogetherActor[] = [
  { id: 'p1', name: 'Hana Le', role: 'Ops lead', kind: 'person' },
  { id: 'p2', name: 'Marcus Bell', role: 'Purchasing', kind: 'person' },
  { id: 'p3', name: 'Priya Nair', role: 'Support', kind: 'person' },
  { id: 'p4', name: 'Trần Quốc Tuấn', role: 'Warehouse', kind: 'person' },
  { id: 'a1', name: 'Stock Pilot', role: 'Inventory agent', kind: 'agent' },
  { id: 's1', name: 'Dispatch', role: 'System', kind: 'system' },
]

const inboxItems = (): InboxItem[] => [
  {
    id: 'i1',
    subject: 'approval',
    title: w('Duyệt đặt thêm 60 hộp van đồng', 'Approve restock of 60 brass valves'),
    summary: w('Tồn kho dưới mức tối thiểu cho ca sáng mai', 'Stock dipped below floor for tomorrow morning shift'),
    body: w(
      'Nhà cung cấp Minh Anh báo có thể giao 60 hộp van đồng DN25 vào 07:30 sáng mai. Mức giá giữ nguyên như đơn PO-219 tháng trước.\n\nNếu duyệt trước 16:00 hôm nay, đơn sẽ kịp cho chuyến xe bến cảng.',
      'Minh Anh Parts confirmed delivery of 60 brass valve kits (DN25) by 07:30 tomorrow. Unit price matches last month’s PO-219.\n\nApproving before 16:00 today keeps the Harbour route on schedule.',
    ),
    from: ACTORS[4]!,
    at: '2026-12-23T09:18:00Z',
    source: 'Inventory',
    refCode: 'PO-0482',
    amount: 48_600_000,
    unread: true,
    tone: 'warn',
    facts: [
      { label: w('Nhà cung cấp', 'Supplier'), value: 'Minh Anh Parts' },
      { label: w('Giao dự kiến', 'ETA'), value: w('24/12 · 07:30', '24 Dec · 07:30') },
      { label: w('Kho nhận', 'Depot'), value: w('Kho Bến cảng', 'Harbour Depot') },
    ],
  },
  {
    id: 'i2',
    subject: 'exception',
    title: w('Xe tải 04 trễ 45 phút trên tuyến Ga tàu', 'Van 04 delayed 45 minutes on Station route'),
    summary: w('Đang chờ dỡ hàng tại khách Harbour Cafe', 'Waiting for unloading dock at Harbour Cafe'),
    body: w(
      'Bãi đỗ tại Harbour Cafe đang kín do giao hàng sớm. Tài xế đề xuất chuyển điểm tiếp theo là Oakwood Clinic lên trước.',
      'The unloading bay at Harbour Cafe is blocked by an early delivery. Driver recommends visiting Oakwood Clinic first and looping back.',
    ),
    from: ACTORS[3]!,
    at: '2026-12-23T08:52:00Z',
    source: 'Fleet',
    refCode: 'RT-119',
    unread: true,
    tone: 'crit',
    assignee: ACTORS[0]!,
    facts: [
      { label: w('Chuyến dừng kế', 'Next stop'), value: 'Oakwood Clinic' },
      { label: w('Độ trễ', 'Delay'), value: w('45 phút', '45 min') },
    ],
  },
  {
    id: 'i3',
    subject: 'question',
    title: w('Khách hỏi đổi lịch giao sang thứ Năm', 'Customer asks to move delivery to Thursday'),
    summary: w('Oakwood Clinic muốn nhận sau 13:00', 'Oakwood Clinic prefers delivery after 13:00'),
    body: w(
      'Bộ phận lễ tân của phòng khám đóng cửa buổi sáng thứ Tư. Họ xác nhận có người ký nhận lúc 13:30 thứ Năm.',
      'Clinic reception is closed Wednesday morning. They confirmed someone can sign at 13:30 on Thursday.',
    ),
    from: ACTORS[2]!,
    at: '2026-12-23T08:30:00Z',
    source: 'Messages',
    refCode: 'CASE-804',
    unread: false,
    tone: 'info',
  },
  {
    id: 'i4',
    subject: 'order',
    title: w('Đơn mới từ Bến Thành Roasters', 'New order from Ben Thanh Roasters'),
    summary: w('18 bộ lọc cà phê thương mại', '18 commercial espresso filter sets'),
    from: ACTORS[1]!,
    at: '2026-12-23T07:45:00Z',
    source: 'Orders',
    refCode: 'ORD-4821',
    amount: 21_400_000,
    unread: false,
    tone: 'ok',
  },
  {
    id: 'i5',
    subject: 'update',
    title: w('Đối chiếu thanh toán sáng đã xong', 'Morning payment reconciliation completed'),
    summary: w('24/24 giao dịch khớp tự động', '24 of 24 bank transfers matched automatically'),
    from: ACTORS[5]!,
    at: '2026-12-23T06:05:00Z',
    source: 'Ledger',
    refCode: 'REC-1223',
    unread: false,
    tone: 'quiet',
  },
]

const inbox = defineDemo<InboxProps>({
  id: 'inbox',
  page: true,
  Component: Inbox,
  cases: () => around<InboxProps>(
    { items: inboxItems(), people: ACTORS.slice(0, 4), onAction: retry, onUndo: retry },
    {
      empty: { status: 'ready', items: [], sources: [{ id: 'orders', name: 'Orders' }, { id: 'messages', name: 'Messages' }] },
      readOnly: { readOnly: true },
      longText: { items: inboxItems().map((it) => ({ ...it, title: LONG_NAME, from: { ...it.from, name: LONG_PERSON }, summary: LONG_NAME })) },
      huge: { items: inboxItems().map((it) => ({ ...it, amount: HUGE })) },
      negative: { items: inboxItems().map((it, i) => (i === 0 ? { ...it, amount: NEGATIVE } : it)) },
      zero: { items: [], sources: [{ id: 'email', name: 'Email', failed: true, error: w('Mất kết nối IMAP', 'IMAP connection timed out'), onRetry: retry }] },
      manyItems: { items: many(10_000, (i) => ({ ...inboxItems()[i % 5]!, id: `m-${i}`, refCode: `REF-${1000 + i}` })) },
      rtl: { items: inboxItems().map((it) => ({ ...it, title: RTL_NAME })) },
    },
  ),
})

const RESOURCES: CalendarResource[] = [
  { id: 'r1', name: 'Van 04', kind: 'vehicle', role: 'Refrigerated' },
  { id: 'r2', name: 'Bay A', kind: 'room', role: 'Service' },
  { id: 'r3', name: 'Hana Le', kind: 'person', role: 'Lead tech' },
  { id: 'r4', name: 'Marcus Bell', kind: 'person', role: 'Driver' },
]

const calEvents = (): CalendarEvent[] => [
  { id: 'e1', title: w('Giao Harbour Cafe', 'Harbour Cafe drop'), start: '2026-12-23T08:00:00Z', end: '2026-12-23T10:00:00Z', resourceId: 'r1', tone: 'action', location: 'Dock 2' },
  { id: 'e2', title: w('Kiểm tra định kỳ xe 04', 'Van 04 safety check'), start: '2026-12-23T09:30:00Z', end: '2026-12-23T11:30:00Z', resourceId: 'r1', tone: 'warn', location: 'Depot' },
  { id: 'e3', title: w('Lắp máy nén Oakwood', 'Oakwood compressor fit'), start: '2026-12-23T08:30:00Z', end: '2026-12-23T11:00:00Z', resourceId: 'r2', tone: 'ok' },
  { id: 'e4', title: w('Thay van Bến Thành', 'Ben Thanh valve swap'), start: '2026-12-23T13:00:00Z', end: '2026-12-23T15:30:00Z', resourceId: 'r2', tone: 'info' },
  { id: 'e5', title: w('Nghiệm thu sáng', 'Morning site sign-off'), start: '2026-12-23T09:00:00Z', end: '2026-12-23T10:30:00Z', resourceId: 'r3', tone: 'action' },
  { id: 'e6', title: w('Họp điều phối ca chiều', 'Afternoon dispatch sync'), start: '2026-12-23T14:00:00Z', end: '2026-12-23T15:00:00Z', resourceId: 'r3', tone: 'ok' },
  { id: 'e7', title: w('Tuyến Ga tàu', 'Station route'), start: '2026-12-23T11:00:00Z', end: '2026-12-23T14:00:00Z', resourceId: 'r4', tone: 'info' },
  { id: 'e8', title: w('Bảo trì hệ thống lạnh', 'Cold-room service day'), start: '2026-12-23T00:00:00Z', end: '2026-12-23T23:59:00Z', resourceId: 'r2', allDay: true, tone: 'info' },
  { id: 'e9', title: w('Chuyến giao thứ Năm', 'Thursday milk run'), start: '2026-12-24T08:00:00Z', end: '2026-12-24T11:00:00Z', resourceId: 'r1', tone: 'action' },
  { id: 'e10', title: w('Bàn giao lô thiết bị', 'Equipment handover'), start: '2026-12-25T10:00:00Z', end: '2026-12-25T12:00:00Z', resourceId: 'r3', tone: 'ok' },
]

const manyCalEvents = (): CalendarEvent[] =>
  many(400, (i) => {
    const resIdx = i % RESOURCES.length
    const perRes = Math.floor(i / RESOURCES.length) // 0..99
    const slot = perRes % 4 // 4 clean non-overlapping slots per day per resource
    const dayNum = 1 + Math.floor(perRes / 4) // the 1st to the 25th
    const startH = 7 + slot * 3
    const endH = startH + (i % 37 === 0 ? 4 : 2) // rare intentional clash every 37th job
    const day = String(Math.min(28, dayNum)).padStart(2, '0')
    const hh = String(startH).padStart(2, '0')
    const hhEnd = String(Math.min(20, endH)).padStart(2, '0')
    return {
      id: `ce-${i}`,
      title: `Job #${1000 + i}`,
      start: `2026-12-${day}T${hh}:00:00Z`,
      end: `2026-12-${day}T${hhEnd}:00:00Z`,
      resourceId: RESOURCES[resIdx]!.id,
      tone: (['action', 'ok', 'warn', 'info'] as const)[i % 4],
    }
  })

const calendarBoard = defineDemo<CalendarBoardProps>({
  id: 'calendar-board',
  page: true,
  Component: CalendarBoard,
  cases: () => around<CalendarBoardProps>(
    { resources: RESOURCES, events: calEvents(), anchorDay: '2026-12-23', nowIso: '2026-12-23T10:30:00Z', onEventMove: retry },
    {
      empty: { status: 'ready', events: [], initialView: 'agenda' },
      readOnly: { readOnly: true },
      longText: { events: calEvents().map((ev) => ({ ...ev, title: LONG_NAME })), resources: RESOURCES.map((r) => ({ ...r, name: LONG_PERSON })) },
      huge: { events: manyCalEvents() },
      negative: { events: calEvents().map((ev) => ({ ...ev, start: '2026-12-23T10:00:00Z', end: '2026-12-23T11:30:00Z' })) },
      zero: { events: [], initialView: 'day' },
      manyItems: { events: manyCalEvents(), initialView: 'month' },
      rtl: { events: calEvents().map((ev) => ({ ...ev, title: RTL_NAME })) },
    },
  ),
})

const MENTIONS: ComposerMention[] = [
  { id: 'p1', label: 'Hana Le', kind: 'person', detail: 'Ops lead' },
  { id: 'p2', label: 'Marcus Bell', kind: 'person', detail: 'Purchasing' },
  { id: 'a1', label: 'Stock Pilot', kind: 'agent', detail: 'Inventory agent' },
  { id: 'r1', label: 'ORD-4821', kind: 'record', detail: 'Ben Thanh Roasters' },
  { id: 'r2', label: 'CASE-804', kind: 'record', detail: 'Oakwood Clinic' },
]

const COMMANDS: ComposerCommand[] = [
  { id: 'assign', label: 'Assign', description: 'Hand this thread to someone' },
  { id: 'snooze', label: 'Snooze', description: 'Remind me later' },
  { id: 'order', label: 'Share order', description: 'Embed a live order card' },
]

const CHAT_ROOMS = (): ChatRoom[] => [
  { id: 'dispatch', name: w('Điều phối sáng', 'dispatch'), kind: 'channel', unread: 2, preview: w('Stock Pilot chờ duyệt đơn', 'Stock Pilot waiting on PO'), lastAt: '2026-12-23T09:18:00Z' },
  { id: 'service', name: w('Bảo trì', 'service-bay'), kind: 'channel', preview: w('Bay A xong lúc 11:00', 'Bay A clear at 11:00'), lastAt: '2026-12-23T08:40:00Z' },
  { id: 'dm-hana', name: 'Hana Le', kind: 'dm', actor: ACTORS[0], preview: w('Ok anh nhé', 'Sounds good'), lastAt: '2026-12-23T08:12:00Z' },
  { id: 'agent-stock', name: 'Stock Pilot', kind: 'agent', actor: ACTORS[4], unread: 1, preview: w('Đã kiểm tra 14 mã hàng', 'Checked 14 SKUs'), lastAt: '2026-12-23T09:18:00Z' },
]

const CHAT_MESSAGES = (): TeamMessage[] => [
  {
    id: 'm1',
    roomId: 'dispatch',
    author: ACTORS[0]!,
    at: '2026-12-23T08:55:00Z',
    text: w('Xe 04 đang kẹt ở bãi Harbour Cafe. Ai rảnh báo Oakwood đổi giờ giúp mình.', 'Van 04 is blocked at Harbour Cafe bay. Can someone give Oakwood a heads-up?'),
    reactions: [{ key: 'check', count: 2, mine: true }],
  },
  {
    id: 'm2',
    roomId: 'dispatch',
    author: ACTORS[2]!,
    at: '2026-12-23T09:02:00Z',
    text: w('Mình vừa gọi, bên lễ tân đồng ý nhận lúc 13:30 thứ Năm.', 'Just spoke with reception — they can take delivery Thursday at 13:30.'),
    replyTo: { author: 'Hana Le', excerpt: w('Xe 04 đang kẹt ở bãi Harbour Cafe…', 'Van 04 is blocked at Harbour Cafe bay…') },
    recordCard: {
      code: 'ORD-4821',
      title: w('18 bộ lọc cà phê thương mại', '18 commercial espresso filter sets'),
      kind: w('Đơn bán hàng', 'Sales order'),
      status: w('Đang giao', 'In transit'),
      tone: 'info',
      amount: 21_400_000,
    },
    reactions: [{ key: 'like', count: 3 }],
  },
  {
    id: 'm3',
    roomId: 'dispatch',
    author: ACTORS[4]!,
    at: '2026-12-23T09:18:00Z',
    unread: true,
    text: w('Mình đã soạn sẵn đơn nhập bổ sung van đồng DN25 để kịp ca sáng mai. Cần bạn duyệt trước khi gửi cho Minh Anh Parts.', 'I drafted a restock order for brass valves (DN25) to cover tomorrow morning. Review before I send it to Minh Anh Parts.'),
    agentSteps: [
      { id: 's1', label: w('Đọc tồn kho tại 2 kho', 'Read stock across 2 depots'), state: 'done' },
      { id: 's2', label: w('Đối chiếu đơn PO-219 tháng trước', 'Matched unit price to last month’s PO-219'), state: 'done' },
      { id: 's3', label: w('Tạo bản nháp PO-0482', 'Drafted PO-0482 for 60 kits'), state: 'done' },
    ],
    agentAction: {
      id: 'act-po',
      prompt: w('Gửi đơn PO-0482 (48.600.000 ₫)', 'Send PO-0482 (48,600,000 ₫)'),
      detail: w('Nhà cung cấp: Minh Anh Parts · giao 07:30 ngày mai', 'Supplier: Minh Anh Parts · arrives 07:30 tomorrow'),
      state: 'pending',
    },
  },
  {
    id: 'm4',
    roomId: 'service',
    author: ACTORS[3]!,
    at: '2026-12-23T08:40:00Z',
    text: w('Bay A đã lắp xong máy nén Oakwood.', 'Oakwood compressor fit is wrapped in Bay A.'),
  },
]

const teamChat = defineDemo<TeamChatProps>({
  id: 'team-chat',
  page: true,
  Component: TeamChat,
  cases: () => around<TeamChatProps>(
    { rooms: CHAT_ROOMS(), messages: CHAT_MESSAGES(), mentions: MENTIONS, commands: COMMANDS, onSend: retry, onReact: retry, onVoiceNote: retry },
    {
      empty: { status: 'ready', messages: [] },
      readOnly: { readOnly: true },
      longText: { messages: CHAT_MESSAGES().map((m) => ({ ...m, text: LONG_NAME, author: { ...m.author, name: LONG_PERSON } })) },
      huge: { rooms: CHAT_ROOMS().map((r) => ({ ...r, unread: 1234 })) },
      negative: { rooms: CHAT_ROOMS().map((r) => ({ ...r, unread: 0 })) },
      zero: { messages: [] },
      manyItems: { messages: many(10_000, (i) => ({ ...CHAT_MESSAGES()[i % 3]!, id: `cm-${i}`, roomId: 'dispatch', unread: false })) },
      rtl: { messages: CHAT_MESSAGES().map((m) => ({ ...m, text: RTL_NAME })) },
    },
  ),
})

const composerDemo = defineDemo<ComposerProps>({
  id: 'composer',
  Component: Composer,
  cases: () => around<ComposerProps>(
    {
      mentions: MENTIONS,
      commands: COMMANDS,
      onSubmit: retry,
      onVoiceNote: retry,
    },
    {
      empty: { status: 'ready', value: '' },
      readOnly: { readOnly: true, value: w('Chỉ người phụ trách mới trả lời.', 'Only assigned owners can reply.') },
      longText: { value: `${LONG_NAME} ${LONG_NAME}` },
      huge: { attachments: many(4, (i) => ({ id: `f-${i}`, name: `report-2026-${i}.pdf`, size: 4_820_000, kind: 'file' as const })) },
      negative: { recording: true },
      zero: { value: '', mentions: [], commands: [] },
      manyItems: { mentions: many(100, (i) => ({ id: `mp-${i}`, label: `Person ${i}`, kind: 'person' as const })) },
      rtl: { value: RTL_NAME },
    },
  ),
})

const NOTIF_ITEMS = (): NotificationEntry[] => [
  { id: 'n1', kind: 'decision', title: w('Duyệt PO-0482 (60 hộp van đồng)', 'Approve PO-0482 (60 brass valves)'), detail: w('Stock Pilot đã soạn nháp', 'Drafted by Stock Pilot'), actor: ACTORS[4]!, at: '2026-12-23T09:18:00Z', refCode: 'PO-0482', tone: 'warn' },
  { id: 'n2', kind: 'mention', title: w('Hana Le nhắc bạn trong #dispatch', 'Hana Le mentioned you in #dispatch'), detail: w('“Nhờ @bạn gọi lại cho Oakwood”', '“Can @you call Oakwood back?”'), actor: ACTORS[0]!, at: '2026-12-23T08:56:00Z', refCode: 'CASE-804', tone: 'info' },
  { id: 'n3', kind: 'agent', title: w('Stock Pilot hoàn tất đối chiếu ca sáng', 'Stock Pilot finished morning check'), detail: w('14 mã hàng đã kiểm · 1 mã dưới ngưỡng', '14 SKUs checked · 1 below floor'), actor: ACTORS[4]!, at: '2026-12-23T07:30:00Z', read: true, tone: 'ok' },
  { id: 'n4', kind: 'update', title: w('24/24 chuyển khoản đã khớp tự động', '24 of 24 bank transfers matched'), detail: w('Sổ thu chi sáng nay', 'Morning ledger reconciliation'), actor: ACTORS[5]!, at: '2026-12-23T06:05:00Z', read: true, tone: 'quiet' },
]

const notificationsDemo = defineDemo<NotificationsPanelProps>({
  id: 'notifications',
  Component: NotificationsPanel,
  cases: () => around<NotificationsPanelProps>(
    { items: NOTIF_ITEMS(), onOpen: retry },
    {
      empty: { status: 'ready', items: [] },
      readOnly: { readOnly: true },
      longText: { items: NOTIF_ITEMS().map((it) => ({ ...it, title: LONG_NAME, detail: LONG_NAME })) },
      huge: { defaultTab: 'settings' },
      negative: { items: [], sources: [{ id: 'mail', name: 'Email', failed: true, onRetry: retry }] },
      zero: { items: [] },
      manyItems: { items: many(10_000, (i) => ({ ...NOTIF_ITEMS()[i % 4]!, id: `ni-${i}` })) },
      rtl: { items: NOTIF_ITEMS().map((it) => ({ ...it, title: RTL_NAME })) },
    },
  ),
})

const FILE_ITEMS = (): FileEntry[] => [
  { id: 'f-contracts', name: w('Hợp đồng 2026', 'Contracts 2026'), kind: 'folder', parentId: null, updatedAt: '2026-12-20T09:00:00Z', updatedBy: ACTORS[0]! },
  { id: 'f-site', name: w('Ảnh hiện trường', 'Site photos'), kind: 'folder', parentId: null, updatedAt: '2026-12-22T15:30:00Z', updatedBy: ACTORS[3]! },
  {
    id: 'f1', name: 'PO-0482-MinhAnh.pdf', kind: 'pdf', parentId: null, size: 1_420_000, updatedAt: '2026-12-23T09:15:00Z', updatedBy: ACTORS[4]!,
    access: { level: 'team', people: [ACTORS[0]!, ACTORS[1]!, ACTORS[2]!] },
    versions: [
      { id: 'v2', label: 'v2 · Updated ETA', at: '2026-12-23T09:15:00Z', by: ACTORS[4]!, size: 1_420_000, current: true },
      { id: 'v1', label: 'v1 · Initial draft', at: '2026-12-22T16:40:00Z', by: ACTORS[1]!, size: 1_310_000 },
    ],
  },
  {
    id: 'f2', name: 'Q4-Fleet-Schedule.xlsx', kind: 'sheet', parentId: null, size: 684_000, updatedAt: '2026-12-23T08:10:00Z', updatedBy: ACTORS[0]!,
    access: { level: 'everyone', people: [ACTORS[0]!, ACTORS[3]!] },
  },
  {
    id: 'f3', name: 'Harbour-Bay-Check.jpg', kind: 'image', parentId: null, size: 2_910_000, updatedAt: '2026-12-22T17:20:00Z', updatedBy: ACTORS[3]!,
    access: { level: 'restricted', people: [ACTORS[0]!, ACTORS[3]!] },
  },
  {
    id: 'f4', name: 'Safety-Walkthrough.mp4', kind: 'video', parentId: null, size: 18_400_000, updatedAt: '2026-12-21T11:05:00Z', updatedBy: ACTORS[2]!,
    access: { level: 'team', people: [ACTORS[2]!] },
  },
  {
    id: 'f5', name: 'Service-Terms.docx', kind: 'doc', parentId: null, size: 312_000, updatedAt: '2026-12-19T14:00:00Z', updatedBy: ACTORS[1]!,
    access: { level: 'everyone', people: [ACTORS[1]!] },
  },
]

const UPLOADS: UploadProgress[] = [
  { id: 'u1', name: 'Oakwood-Signed.pdf', size: 1_240_000, progress: 68, state: 'uploading' },
  { id: 'u2', name: 'Bay-A-Photo-02.jpg', size: 3_100_000, progress: 100, state: 'done' },
  { id: 'u3', name: 'Invoice-Scan.png', size: 2_400_000, progress: 42, state: 'failed' },
]

const filesDemo = defineDemo<FilesManagerProps>({
  id: 'files',
  page: true,
  Component: FilesManager,
  cases: () => around<FilesManagerProps>(
    { items: FILE_ITEMS(), uploads: UPLOADS, onUpload: retry, onRetryUpload: retry, onRestoreVersion: retry, onDownload: retry },
    {
      empty: { status: 'ready', items: [], uploads: [] },
      readOnly: { readOnly: true, uploads: [] },
      longText: { items: FILE_ITEMS().map((f) => ({ ...f, name: `${LONG_NAME}.pdf` })), uploads: [] },
      huge: { initialPreviewId: 'f1', uploads: [] },
      negative: { initialView: 'list', uploads: [] },
      zero: { items: [], uploads: [] },
      manyItems: { items: many(10_000, (i) => ({ ...FILE_ITEMS()[2]!, id: `mf-${i}`, name: `file-${1000 + i}.pdf` })), uploads: [] },
      rtl: { items: FILE_ITEMS().map((f) => ({ ...f, name: RTL_NAME })), uploads: [] },
    },
  ),
})

const TL_ENTRIES = (): TimelineFeedEntry[] => [
  {
    id: 't1', kind: 'comment', actor: ACTORS[0]!, at: '2026-12-23T09:14:00Z',
    summary: w('đã ghi chú', 'commented'),
    body: w('Khách xác nhận giữ lịch giao sáng mai nếu có xác nhận trước 16:00.', 'Customer confirmed they will keep tomorrow morning delivery if approved before 16:00.'),
  },
  {
    id: 't2', kind: 'agent', actor: ACTORS[4]!, at: '2026-12-23T09:05:00Z',
    summary: w('cập nhật dự thảo đơn nhập', 'updated restock draft'),
    changes: [
      { field: w('Số lượng', 'Quantity'), before: '40 kits', after: '60 kits' },
      { field: w('Tổng tiền', 'Total'), before: '32,400,000 ₫', after: '48,600,000 ₫' },
    ],
  },
  {
    id: 't3', kind: 'change', actor: ACTORS[1]!, at: '2026-12-23T08:40:00Z',
    summary: w('đổi kho nhận', 'changed depot'),
    changes: [
      { field: w('Kho nhận', 'Depot'), before: 'Station Depot', after: 'Harbour Depot' },
    ],
  },
  {
    id: 't4', kind: 'system', actor: ACTORS[5]!, at: '2026-12-23T08:00:00Z',
    summary: w('tạo mã PO-0482 từ cảnh báo tồn kho', 'opened PO-0482 from low-stock trigger'),
  },
]

const timelineFeedDemo = defineDemo<TimelineFeedProps>({
  id: 'timeline-feed',
  Component: TimelineFeed,
  cases: () => around<TimelineFeedProps>(
    { entries: TL_ENTRIES(), mentions: MENTIONS, onComment: retry },
    {
      empty: { status: 'ready', entries: [] },
      readOnly: { readOnly: true },
      longText: { entries: TL_ENTRIES().map((e) => ({ ...e, body: LONG_NAME, summary: LONG_PERSON })) },
      huge: { entries: TL_ENTRIES() },
      negative: { entries: TL_ENTRIES().filter((e) => e.kind === 'change') },
      zero: { entries: [] },
      manyItems: { entries: many(10_000, (i) => ({ ...TL_ENTRIES()[i % 4]!, id: `te-${i}` })) },
      rtl: { entries: TL_ENTRIES().map((e) => ({ ...e, body: RTL_NAME })) },
    },
  ),
})
export const TOGETHER_DEMOS: BankDemo<any>[] = [inbox, calendarBoard, teamChat, composerDemo, notificationsDemo, filesDemo, timelineFeedDemo]
