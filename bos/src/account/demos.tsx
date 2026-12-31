// origin: siso build. Every edge case of the account parts, on made-up businesses, people, masked keys and cards.
import { useState } from 'react'
import { Building2, KeyRound, Palette, Plug, ShieldCheck, Trash2, Users } from 'lucide-react'
import { defineDemo, w } from '../core/types.ts'
import { HUGE, LONG_NAME, LONG_PERSON, LONG_PRODUCT, NEGATIVE, RTL_NAME, many } from '../core/fixtures.ts'
import { Appearance } from '../frame/appearance.tsx'
import type { Look, Mode, Shut, Side } from '../frame/looks.ts'
import { around } from '../game/demos.tsx'
import { SettingsPage, type SettingsPageProps, type SettingsSection } from './settings-page.tsx'
import { PlanPage, type PlanFeatureRow, type PlanOption, type PlanPageProps, type PlanUsageMeter } from './plan-page.tsx'
import { BillingPage, type BillingInvoice, type BillingPageProps, type PaymentCard } from './billing-page.tsx'
import type { AiFundingView } from '../core/ai-funding.ts'
import { SecurityPage, type ActiveSession, type SecurityPageProps, type SignInEvent } from './security-page.tsx'
import { Connections, type ConnectionsProps, type ServiceConnection } from './connections.tsx'
import { RolesMatrix, type AbilityItem, type MatrixPerson, type RoleColumn, type RoleGrants, type RolesMatrixProps } from './roles-matrix.tsx'
import { ApiKeys, type ApiKeyRecord, type ApiKeyScope, type ApiKeysProps } from './api-keys.tsx'
import { InvitePeople, type InvitePeopleProps, type PendingInvite } from './invite-people.tsx'
import { DangerZone, type DangerZoneProps } from './danger-zone.tsx'
import { BusinessProfile, type BusinessProfileProps, type BusinessProfileValue } from './business-profile.tsx'

const noop = () => {}

/** Simple SVG QR placeholder node (clearly demo-only, monochrome, passed as a prop). */
const DemoQr = () => (
  <svg viewBox="0 0 28 28" width="96" height="96" aria-hidden="true" style={{ color: 'var(--sys-ink)' }}>
    <rect x="2" y="2" width="8" height="8" rx="1" fill="none" stroke="currentColor" strokeWidth="2" />
    <rect x="4.5" y="4.5" width="3" height="3" fill="currentColor" />
    <rect x="18" y="2" width="8" height="8" rx="1" fill="none" stroke="currentColor" strokeWidth="2" />
    <rect x="20.5" y="4.5" width="3" height="3" fill="currentColor" />
    <rect x="2" y="18" width="8" height="8" rx="1" fill="none" stroke="currentColor" strokeWidth="2" />
    <rect x="4.5" y="20.5" width="3" height="3" fill="currentColor" />
    <rect x="12" y="4" width="2" height="2" fill="currentColor" />
    <rect x="12" y="9" width="4" height="2" fill="currentColor" />
    <rect x="4" y="13" width="4" height="2" fill="currentColor" />
    <rect x="11" y="13" width="6" height="2" fill="currentColor" />
    <rect x="20" y="13" width="4" height="2" fill="currentColor" />
    <rect x="14" y="18" width="2" height="4" fill="currentColor" />
    <rect x="18" y="18" width="4" height="2" fill="currentColor" />
    <rect x="24" y="19" width="2" height="5" fill="currentColor" />
    <rect x="18" y="23" width="4" height="3" fill="currentColor" />
    <rect x="12" y="24" width="3" height="2" fill="currentColor" />
  </svg>
)

// ── 1. settings-page ──────────────────────────────────────────────────────────
const settingsSections = (): SettingsSection[] => [
  {
    id: 'general', group: w('Doanh nghiệp', 'Business'), title: w('Chung', 'General'),
    note: w('Tên gọi, giờ mở cửa và mặc định chứng từ', 'Naming, hours, and document defaults'),
    icon: <Building2 />,
    items: [
      { id: 'name', label: w('Tên hiển thị', 'Display name'), control: { kind: 'text', value: 'Harbour Roasters', onChange: noop }, saveState: 'saved' },
      { id: 'auto-num', label: w('Tự động đánh số hoá đơn', 'Auto-number invoices'), note: w('Dùng chuỗi liên tiếp cho mỗi năm tài chính.', 'Sequential numbering per fiscal year.'), control: { kind: 'toggle', value: true, onChange: noop }, saveState: 'idle' },
      { id: 'due-days', label: w('Hạn thanh toán mặc định', 'Default payment terms'), control: { kind: 'number', value: 14, min: 0, max: 90, unit: w('ngày', 'days'), onChange: noop }, saveState: 'saving' },
      { id: 'tax-region', label: w('Cấu hình thuế quốc gia', 'Tax jurisdiction'), note: w('Áp dụng cho toàn bộ chi nhánh.', 'Applies across every branch.'), lockedBy: w('Kế toán trưởng', 'Head of Finance'), control: { kind: 'select', value: 'vn', options: [{ value: 'vn', label: 'Việt Nam' }, { value: 'uk', label: 'United Kingdom' }], onChange: noop } },
      { id: 'webhook-retry', label: w('Tự động gửi lại hoá đơn lỗi', 'Retry failed invoice emails'), control: { kind: 'toggle', value: false, onChange: noop }, saveState: 'error', saveError: w('Mất kết nối máy chủ', 'Connection lost'), onRetrySave: noop },
    ],
  },
  {
    id: 'appearance', group: w('Doanh nghiệp', 'Business'), title: w('Giao diện', 'Appearance'),
    note: w('Sáng, tối, thanh bên và màu sắc', 'Light, dark, side bar, and look'),
    icon: <Palette />,
    keywords: ['theme', 'dark', 'light', 'look', 'màu', 'tối'],
    node: <Appearance mode="light" onMode={noop} side="soft" onSide={noop} shut="icons" onShut={noop} look="harbour" onLook={noop} />,
  },
  {
    id: 'team', group: w('Quản trị', 'Workspace'), title: w('Thành viên', 'Team'),
    note: w('Mời người và gán vai trò', 'Invites and role defaults'),
    icon: <Users />,
    items: [
      { id: 'join-domain', label: w('Cho phép tự gia nhập theo tên miền', 'Allow joining by email domain'), lockedBy: w('Chủ sở hữu', 'Owner'), control: { kind: 'toggle', value: false, onChange: noop } },
      { id: 'seat-cap', label: w('Cảnh báo khi gần hết chỗ', 'Warn when seats run low'), control: { kind: 'number', value: 2, min: 1, max: 20, unit: w('chỗ', 'seats'), onChange: noop } },
    ],
  },
  {
    id: 'security', group: w('Quản trị', 'Workspace'), title: w('Bảo mật', 'Security'),
    icon: <ShieldCheck />,
    items: [
      { id: 'mfa-all', label: w('Bắt buộc xác thực hai bước', 'Require two-step verification'), note: w('Áp dụng ở lần đăng nhập kế tiếp.', 'Applies on the next sign-in.'), control: { kind: 'toggle', value: true, onChange: noop }, saveState: 'saved' },
      { id: 'idle-lock', label: w('Tự khoá phiên khi vắng mặt', 'Auto-lock idle sessions'), control: { kind: 'number', value: 30, min: 5, max: 240, unit: w('phút', 'min'), onChange: noop } },
    ],
  },
  {
    id: 'keys', group: w('Tích hợp', 'Developers'), title: w('Khoá API', 'API keys'),
    icon: <KeyRound />,
    items: [
      { id: 'ip-allow', label: w('Giới hạn dải IP gọi API', 'Restrict API IP range'), lockedBy: w('Quản trị viên', 'Admin'), control: { kind: 'toggle', value: true, onChange: noop } },
    ],
  },
  {
    id: 'integrations', group: w('Tích hợp', 'Developers'), title: w('Kết nối ngoài', 'Integrations'),
    icon: <Plug />,
    items: [
      { id: 'sync-pause', label: w('Tạm dừng đồng bộ ban đêm', 'Pause sync overnight'), control: { kind: 'toggle', value: false, onChange: noop } },
    ],
  },
  {
    id: 'danger', group: w('Tích hợp', 'Developers'), title: w('Vùng nguy hiểm', 'Danger zone'),
    icon: <Trash2 />,
    node: <DangerZone businessName="Harbour Roasters" isOwner candidates={[{ id: 'u1', name: 'Hana Le', email: 'hana@harbour.test' }]} />,
  },
]

function SettingsLive({ base }: { base: SettingsPageProps }) {
  const [name, setName] = useState('Harbour Roasters')
  const [autoNum, setAutoNum] = useState(true)
  const [dueDays, setDueDays] = useState<number | null>(14)
  const [mfaAll, setMfaAll] = useState(true)
  const [mode, setMode] = useState<Mode>('light')
  const [side, setSide] = useState<Side>('soft')
  const [look, setLook] = useState<Look>('harbour')
  const [shut, setShut] = useState<Shut>('icons')
  const sections: SettingsSection[] = base.sections.map((s) => {
    if (s.id === 'general') {
      return {
        ...s,
        items: s.items?.map((item) => {
          if (item.id === 'name') return { ...item, control: { kind: 'text', value: name, onChange: setName }, saveState: 'saved' }
          if (item.id === 'auto-num') return { ...item, control: { kind: 'toggle', value: autoNum, onChange: setAutoNum }, saveState: 'saved' }
          if (item.id === 'due-days') return { ...item, control: { kind: 'number', value: dueDays, min: 0, max: 90, unit: w('ngày', 'days'), onChange: setDueDays }, saveState: 'saved' }
          return item
        }),
      }
    }
    if (s.id === 'appearance') {
      return { ...s, node: <Appearance mode={mode} onMode={setMode} side={side} onSide={setSide} shut={shut} onShut={setShut} look={look} onLook={setLook} /> }
    }
    if (s.id === 'security') {
      return {
        ...s,
        items: s.items?.map((item) => item.id === 'mfa-all' ? { ...item, control: { kind: 'toggle', value: mfaAll, onChange: setMfaAll }, saveState: 'saved' } : item),
      }
    }
    return s
  })
  return <SettingsPage {...base} sections={sections} />
}

const settingsDemo = defineDemo<SettingsPageProps>({
  id: 'settings-page', Component: SettingsPage, Live: SettingsLive, page: true,
  cases: () => around<SettingsPageProps>({ sections: settingsSections() }, {
    empty: { sections: [] },
    longText: { sections: settingsSections().map((s, i) => i === 0 ? { ...s, title: LONG_NAME, note: LONG_PERSON } : s) },
    manyItems: { sections: many(30, (i) => ({ ...settingsSections()[0]!, id: `sec-${i}`, title: `${w('Mục', 'Section')} ${i + 1}`, group: undefined })) },
    rtl: { title: RTL_NAME },
  }),
})

// ── 2. plan-page ──────────────────────────────────────────────────────────────
const plans = (): PlanOption[] => [
  { id: 'starter', name: w('Khởi đầu', 'Starter'), monthlyPrice: 190_000, yearlyMonthlyPrice: 150_000, perSeat: true },
  { id: 'growth', name: w('Tăng trưởng', 'Growth'), monthlyPrice: 350_000, yearlyMonthlyPrice: 280_000, perSeat: true, recommended: true },
  { id: 'scale', name: w('Mở rộng', 'Scale'), monthlyPrice: 690_000, yearlyMonthlyPrice: 550_000, perSeat: true },
]
const planFeatures = (): PlanFeatureRow[] => [
  { id: 'inv', label: w('Hoá đơn mỗi tháng', 'Monthly invoices'), values: { starter: '200', growth: w('2.000', '2,000'), scale: w('Không giới hạn', 'Unlimited') } },
  { id: 'branches', label: w('Chi nhánh', 'Branches'), values: { starter: '1', growth: '5', scale: w('Không giới hạn', 'Unlimited') } },
  { id: 'roles', label: w('Vai trò tuỳ chỉnh', 'Custom roles'), values: { starter: false, growth: true, scale: true } },
  { id: 'api', label: w('Khoá API & webhook', 'API keys & webhooks'), values: { starter: false, growth: true, scale: true } },
  { id: 'export', label: w('Xuất dữ liệu đầy đủ', 'Full data export'), values: { starter: true, growth: true, scale: true } },
  { id: 'audit', label: w('Nhật ký thao tác', 'Audit history'), values: { starter: w('30 ngày', '30 days'), growth: w('1 năm', '1 year'), scale: w('7 năm', '7 years') } },
  { id: 'sso', label: w('Đăng nhập một lần (SSO)', 'Single sign-on'), values: { starter: false, growth: false, scale: true } },
]
const planUsage = (): PlanUsageMeter[] => [
  { id: 'invoices', label: w('Hoá đơn đã phát hành', 'Invoices issued'), used: 1640, limit: 2000, daysToLimit: 6, cycleShare: 0.56 },
  { id: 'storage', label: w('Dung lượng tệp', 'File storage'), used: 18, limit: 50, unit: 'GB', daysToLimit: 42, cycleShare: 0.56 },
  { id: 'api', label: w('Lượt gọi API', 'API calls'), used: 84_000, limit: 100_000, daysToLimit: 11, cycleShare: 0.56 },
  { id: 'seats', label: w('Thành viên hoạt động', 'Active members'), used: 9, limit: 10, cycleShare: 0.56 },
]

function PlanLive({ base }: { base: PlanPageProps }) {
  const [cycle, setCycle] = useState(base.cycle)
  const [seats, setSeats] = useState(base.seats)
  const [currentPlanId, setCurrentPlanId] = useState(base.currentPlanId)
  return (
    <PlanPage
      {...base}
      cycle={cycle}
      seats={seats}
      currentPlanId={currentPlanId}
      onCycleChange={setCycle}
      onSeatsChange={setSeats}
      onChangePlan={(id, nextCycle, nextSeats) => {
        setCurrentPlanId(id)
        setCycle(nextCycle)
        setSeats(nextSeats)
      }}
    />
  )
}

const planDemo = defineDemo<PlanPageProps>({
  id: 'plan-page', Component: PlanPage, Live: PlanLive, page: true,
  cases: () => around<PlanPageProps>({
    plans: plans(), features: planFeatures(), usage: planUsage(),
    currentPlanId: 'growth', cycle: 'monthly', seats: 10, seatsUsed: 9,
    prorationCredit: 1_540_000, daysLeftInCycle: 13, daysInCycle: 30, renewsOn: '2027-01-05',
    currency: 'VND', currencyDigits: 0, tax: { rate: 0.08, label: w('GTGT', 'VAT') },
  }, {
    empty: { plans: [] },
    zero: { seats: 1, seatsUsed: 1, prorationCredit: 0, usage: planUsage().map((u) => ({ ...u, used: 0, daysToLimit: null })) },
    huge: { prorationCredit: HUGE, plans: plans().map((p) => ({ ...p, monthlyPrice: 15_900_000, yearlyMonthlyPrice: 12_900_000 })) },
    negative: { usage: planUsage().map((u) => ({ ...u, used: (u.limit ?? 10) + 120, daysToLimit: -3 })) },
    longText: { features: planFeatures().map((f, i) => i === 0 ? { ...f, label: LONG_NAME } : f) },
    manyItems: { features: many(40, (i) => ({ id: `f${i}`, label: `${w('Hạng mục', 'Feature')} ${i + 1}`, values: { starter: i % 2 === 0, growth: true, scale: true } })) },
    rtl: { plans: plans().map((p, i) => i === 1 ? { ...p, name: RTL_NAME } : p) },
  }),
})

// ── 3. billing-page ───────────────────────────────────────────────────────────
const billingCards = (): PaymentCard[] => [
  { id: 'c1', brand: 'VISA', last4: '4242', expiry: '09/28', holder: 'HARBOUR ROASTERS', isDefault: true },
]
const billingInvoices = (n = 8): BillingInvoice[] => many(n, (i) => ({
  id: `inv-${i}`,
  number: `INV-2026-${String(120 - i).padStart(3, '0')}`,
  date: `2026-${String(Math.max(1, 12 - (i % 12))).padStart(2, '0')}-05`,
  amount: 3_780_000,
  state: i === 0 ? 'failed' : i === 2 ? 'refunded' : i === 1 ? 'open' : 'paid',
}))

const aiCredit = (left: bigint): AiFundingView => ({
  mode: 'prepaid_wallet', httpStatus: left ? 200 : 402, refusal: left ? null : 'PAYMENT_REQUIRED_INSUFFICIENT_FUNDS', near: left > 0n && left <= 4_000_000n,
  usedMicroUsd: 20_000_000n - left, keptMicroUsd: 0n, capMicroUsd: 20_000_000n, remainingMicroUsd: left, usedBps: Number(((20_000_000n - left) * 10_000n) / 20_000_000n),
  topUpMicroUsd: left <= 4_000_000n ? 20_000_000n : null, credential: null, costUnknown: false,
})
const billingDemo = defineDemo<BillingPageProps>({
  id: 'billing-page', Component: BillingPage, page: true,
  cases: () => around<BillingPageProps>({
    nextPayment: { amount: 3_780_000, date: '2027-01-05', autoPay: true },
    failedPayment: { amount: 3_780_000, whatToDo: w('Thẻ •••• 4242 bị ngân hàng từ chối. Cập nhật thẻ khác hoặc chuyển khoản.', 'Card •••• 4242 was declined. Update your card or pay by bank transfer.'), fixBy: '2026-12-30' },
    cards: billingCards(),
    bankTransfer: { bankName: 'Demo National Bank', accountNumber: '0000 1234 5678', accountHolder: 'PLATFORM DEMO', reference: 'HRB-2026-120', qr: <DemoQr /> },
    recipients: ['billing@harbour.test', 'hana@harbour.test'],
    invoices: billingInvoices(),
    currency: 'VND', currencyDigits: 0,
    aiFunding: aiCredit(3_250_000n), aiReceipt: { costMicroUsd: 16_750_000n, hours: 21.5, worthMicroUsd: 172_000_000n, foundMicroUsd: 40_000_000n, netMicroUsd: 195_250_000n }, onFixAi: noop,
    onRetryPayment: noop, onUpdateMethod: noop, onMakeDefaultCard: noop, onAddRecipient: noop, onRemoveRecipient: noop, onDownloadInvoice: noop,
  }, {
    empty: { nextPayment: null, failedPayment: null, cards: [], bankTransfer: null, recipients: [], invoices: [] },
    zero: { nextPayment: { amount: 0, date: '2027-01-05' }, failedPayment: null, invoices: [], aiFunding: aiCredit(0n), aiReceipt: { costMicroUsd: 20_000_000n, hours: null, worthMicroUsd: null, foundMicroUsd: 0n, netMicroUsd: null } },
    huge: { nextPayment: { amount: HUGE, date: '2027-01-05', autoPay: true }, failedPayment: null },
    negative: { invoices: [{ id: 'n1', number: 'CR-001', date: '2026-12-10', amount: NEGATIVE, state: 'refunded' }] },
    longText: { cards: [{ ...billingCards()[0]!, holder: LONG_NAME }], recipients: [LONG_NAME] },
    manyItems: { invoices: billingInvoices(500) },
    rtl: { bankTransfer: { bankName: RTL_NAME, accountNumber: '0000 1234 5678', accountHolder: RTL_NAME, reference: 'DEMO-REF' } },
  }),
})

// ── 4. security-page ──────────────────────────────────────────────────────────
const demoSessions = (n = 4): ActiveSession[] => many(n, (i) => ({
  id: `s${i}`,
  deviceName: [w('MacBook Pro · Chrome', 'MacBook Pro · Chrome'), w('iPhone 15 · Safari', 'iPhone 15 · Safari'), w('Văn phòng PC · Edge', 'Office Desktop · Edge'), w('iPad Air · App', 'iPad Air · App')][i % 4]!,
  kind: (['laptop', 'phone', 'desktop', 'phone'] as const)[i % 4]!,
  location: ['Ho Chi Minh City, VN', 'Da Nang, VN', 'Singapore, SG', 'Hanoi, VN'][i % 4]!,
  ipMasked: `203.0.113.${10 + (i % 90)}`,
  lastUsed: i === 0 ? w('Đang hoạt động', 'Active now') : w(`${i * 2} giờ trước`, `${i * 2}h ago`),
  current: i === 0,
}))
const demoSignIns = (n = 5): SignInEvent[] => many(n, (i) => ({
  id: `e${i}`,
  when: i === 0 ? w('Hôm nay 09:12', 'Today 09:12') : w(`2${Math.max(0, 2 - (i % 3))}/12 18:40`, `2${Math.max(0, 2 - (i % 3))} Dec 18:40`),
  location: i === 1 ? 'Warsaw, PL' : 'Ho Chi Minh City, VN',
  device: i === 1 ? 'Linux · Firefox' : 'MacBook Pro · Chrome',
  ipMasked: i === 1 ? '198.51.100.44' : '203.0.113.10',
  kind: i === 1 ? 'unusual' : i === 2 ? 'failed' : 'ok',
}))

const securityDemo = defineDemo<SecurityPageProps>({
  id: 'security-page', Component: SecurityPage, page: true,
  cases: () => around<SecurityPageProps>({
    passkeys: [
      { id: 'pk1', name: 'MacBook Pro Touch ID', addedOn: '2026-08-14', lastUsedOn: '2026-12-23' },
      { id: 'pk2', name: 'Security key (backup)', addedOn: '2026-09-02', lastUsedOn: null },
    ],
    twoStepEnabled: true,
    sessions: demoSessions(),
    signIns: demoSignIns(),
    recoveryCodesLeft: 8, recoveryCodesTotal: 10,
    onToggleTwoStep: noop, onAddPasskey: noop, onRemovePasskey: noop, onSignOutSession: noop, onSignOutAllOthers: noop, onFlagSignIn: noop,
    onGenerateRecoveryCodes: () => ['DEMO-1111-AAAA', 'DEMO-2222-BBBB', 'DEMO-3333-CCCC', 'DEMO-4444-DDDD', 'DEMO-5555-EEEE', 'DEMO-6666-FFFF'],
  }, {
    empty: { passkeys: [], sessions: [], signIns: [], recoveryCodesLeft: 0, recoveryCodesTotal: 0 },
    zero: { passkeys: [], twoStepEnabled: false, recoveryCodesLeft: 0, recoveryCodesTotal: 0 },
    longText: { sessions: [{ ...demoSessions(1)[0]!, deviceName: LONG_NAME, location: LONG_PERSON }] },
    manyItems: { sessions: demoSessions(600), signIns: demoSignIns(600) },
    rtl: { sessions: [{ ...demoSessions(1)[0]!, deviceName: RTL_NAME }] },
  }),
})

// ── 5. connections ────────────────────────────────────────────────────────────
const demoConnections = (n = 6): ServiceConnection[] => {
  const base: ServiceConnection[] = [
    { id: 'bank', name: 'VietLedger Sync', state: 'working', since: '2026-04-12', reads: [w('số dư', 'balances'), w('giao dịch đến', 'incoming transfers')], changes: [w('đánh dấu hoá đơn đã trả', 'marks invoices paid')] },
    { id: 'mail', name: 'Postbox Mail', state: 'broken', brokenSince: '2026-12-19', brokenReason: w('Mã uỷ quyền đã hết hạn. Kết nối lại để tiếp tục gửi hoá đơn.', 'Authorization expired. Reconnect to resume invoice delivery.'), reads: [w('trạng thái gửi', 'delivery status')], changes: [w('gửi email hoá đơn', 'sends invoice emails')] },
    { id: 'ship', name: 'SwiftPost Delivery', state: 'working', since: '2026-07-03', reads: [w('địa chỉ giao hàng', 'delivery addresses')], changes: [w('tạo vận đơn', 'creates waybills'), w('cập nhật mã theo dõi', 'updates tracking numbers')] },
    { id: 'chat', name: 'Harbour Chat Bot', state: 'available', reads: [w('nhắc việc hôm nay', 'today’s queue')], changes: [w('gửi thông báo nhóm', 'posts channel alerts')] },
    { id: 'cal', name: 'Field Calendar', state: 'available', reads: [w('lịch giao việc', 'shift schedule')], changes: [w('tạo sự kiện lịch', 'creates calendar events')] },
    { id: 'tax', name: 'CivicTax Bridge', state: 'available', reads: [w('hoá đơn đã chốt', 'finalized invoices')], changes: [w('nộp tờ khai nháp', 'prepares draft filings')] },
  ]
  return n <= 6 ? base.slice(0, n) : many(n, (i) => ({ ...base[i % base.length]!, id: `c-${i}`, name: `${base[i % base.length]!.name} ${i + 1}` }))
}

const connectionsDemo = defineDemo<ConnectionsProps>({
  id: 'connections', Component: Connections, page: true,
  cases: () => around<ConnectionsProps>({ services: demoConnections(), onConnect: noop, onRepair: noop, onRemove: noop }, {
    empty: { services: [] },
    longText: { services: [{ ...demoConnections(1)[0]!, name: LONG_NAME, reads: [LONG_PRODUCT], changes: [LONG_NAME] }] },
    manyItems: { services: demoConnections(400) },
    rtl: { services: [{ ...demoConnections(1)[0]!, name: RTL_NAME }] },
  }),
})

// ── 6. roles-matrix ───────────────────────────────────────────────────────────
const matrixRoles = (): RoleColumn[] => [
  { id: 'owner', name: w('Chủ sở hữu', 'Owner'), locked: true },
  { id: 'admin', name: w('Quản trị', 'Admin') },
  { id: 'manager', name: w('Quản lý', 'Manager') },
  { id: 'staff', name: w('Nhân viên', 'Staff') },
]
const matrixAbilities = (): AbilityItem[] => [
  { id: 'inv.view', group: w('Hoá đơn', 'Invoices'), label: w('Xem hoá đơn', 'View invoices') },
  { id: 'inv.create', group: w('Hoá đơn', 'Invoices'), label: w('Tạo hoá đơn', 'Create invoices') },
  { id: 'inv.delete', group: w('Hoá đơn', 'Invoices'), label: w('Xoá hoá đơn', 'Delete invoices') },
  { id: 'pay.export', group: w('Tiền bạc', 'Money'), label: w('Xuất bảng lương', 'Export payroll') },
  { id: 'pay.refund', group: w('Tiền bạc', 'Money'), label: w('Hoàn tiền khách', 'Issue refunds') },
  { id: 'sec.audit', group: w('Quản trị', 'Security'), label: w('Xem nhật ký bảo mật', 'View audit log'), locked: true },
  { id: 'sec.roles', group: w('Quản trị', 'Security'), label: w('Sửa vai trò', 'Edit roles') },
]
const matrixGrants = (): RoleGrants => ({
  owner: { 'inv.view': true, 'inv.create': true, 'inv.delete': true, 'pay.export': true, 'pay.refund': true, 'sec.audit': true, 'sec.roles': true },
  admin: { 'inv.view': true, 'inv.create': true, 'inv.delete': true, 'pay.export': true, 'pay.refund': true, 'sec.audit': true, 'sec.roles': true },
  manager: { 'inv.view': true, 'inv.create': true, 'inv.delete': false, 'pay.export': false, 'pay.refund': true, 'sec.audit': false, 'sec.roles': false },
  staff: { 'inv.view': true, 'inv.create': true, 'inv.delete': false, 'pay.export': false, 'pay.refund': false, 'sec.audit': false, 'sec.roles': false },
})
const matrixPeople = (): MatrixPerson[] => [
  { id: 'p1', name: 'Hana Le', roleIds: ['admin'] },
  { id: 'p2', name: 'Marcus Bell', roleIds: ['manager', 'staff'] },
  { id: 'p3', name: 'Priya Nair', roleIds: ['staff'] },
]

const rolesDemo = defineDemo<RolesMatrixProps>({
  id: 'roles-matrix', Component: RolesMatrix, page: true,
  cases: () => around<RolesMatrixProps>({ roles: matrixRoles(), abilities: matrixAbilities(), grants: matrixGrants(), people: matrixPeople(), onSave: noop }, {
    empty: { roles: [], abilities: [], grants: {} },
    longText: { abilities: [{ id: 'a1', group: LONG_NAME, label: LONG_PRODUCT }] },
    manyItems: { abilities: many(60, (i) => ({ id: `a${i}`, group: `${w('Nhóm', 'Group')} ${Math.floor(i / 6) + 1}`, label: `${w('Quyền', 'Ability')} ${i + 1}` })) },
    rtl: { roles: [{ id: 'r1', name: RTL_NAME }], abilities: [{ id: 'a1', group: RTL_NAME, label: RTL_NAME }] },
  }),
})

// ── 7a. api-keys ──────────────────────────────────────────────────────────────
const keyScopes = (): ApiKeyScope[] => [
  { id: 'read:inv', label: w('Đọc hoá đơn', 'Read invoices') },
  { id: 'write:inv', label: w('Tạo hoá đơn', 'Create invoices') },
  { id: 'read:stock', label: w('Đọc tồn kho', 'Read stock') },
]
const keyRows = (n = 3): ApiKeyRecord[] => many(n, (i) => ({
  id: `k${i}`,
  name: [w('Máy chủ kho', 'Warehouse sync'), w('Cổng kế toán', 'Accounting feed'), w('Script cũ', 'Legacy script')][i % 3]!,
  prefix: `sk_demo_••••${String(9100 + i).slice(-4)}`,
  scopes: i === 0 ? ['read:inv', 'read:stock'] : i === 1 ? ['read:inv', 'write:inv'] : ['read:stock'],
  lastUsed: i === 2 ? null : '2026-12-22',
  state: i === 1 ? 'rotating' : i === 2 ? 'revoked' : 'active',
  retiresOn: i === 1 ? '2026-12-30' : undefined,
}))

const apiKeysDemo = defineDemo<ApiKeysProps>({
  id: 'api-keys', Component: ApiKeys,
  cases: () => around<ApiKeysProps>({
    keys: keyRows(), scopes: keyScopes(),
    onCreate: () => 'sk_demo_NEW_0000_MASKED_9f2a',
    onReplace: () => 'sk_demo_ROT_0000_MASKED_4c8b',
    onRevoke: noop,
  }, {
    empty: { keys: [] },
    zero: { keys: [] },
    longText: { keys: [{ ...keyRows(1)[0]!, name: LONG_NAME }] },
    manyItems: { keys: keyRows(300) },
    rtl: { keys: [{ ...keyRows(1)[0]!, name: RTL_NAME }] },
  }),
})

// ── 7b. invite-people ─────────────────────────────────────────────────────────
const invRoles = () => [
  { id: 'manager', label: w('Quản lý', 'Manager') },
  { id: 'staff', label: w('Nhân viên', 'Staff') },
  { id: 'accountant', label: w('Kế toán', 'Accountant') },
]
const invPending = (n = 3): PendingInvite[] => many(n, (i) => ({
  id: `pi-${i}`,
  email: ['tuan@harbour.test', 'clara@harbour.test', 'dev@harbour.test'][i % 3]!.replace('@', `${i > 2 ? i : ''}@`),
  roleId: ['manager', 'staff', 'accountant'][i % 3]!,
  daysWaiting: i === 0 ? 0 : i * 3 + 1,
}))

const inviteDemo = defineDemo<InvitePeopleProps>({
  id: 'invite-people', Component: InvitePeople,
  cases: () => around<InvitePeopleProps>({
    roles: invRoles(), pending: invPending(),
    defaultText: 'linh@harbour.test, bad-email, mark@harbour.test',
    onSend: noop, onResend: noop, onRevoke: noop,
  }, {
    empty: { pending: [], defaultText: '' },
    zero: { pending: [], defaultText: '' },
    longText: { pending: [{ id: 'l1', email: `${LONG_PERSON.replace(/\s+/g, '.').toLowerCase()}@harbour.test`, roleId: 'staff', daysWaiting: 5 }] },
    manyItems: { pending: invPending(300) },
    rtl: { pending: [{ id: 'r1', email: 'team@harbour.test', roleId: 'staff', daysWaiting: 2 }], defaultText: RTL_NAME },
  }),
})

// ── 7c. danger-zone ───────────────────────────────────────────────────────────
const dangerDemo = defineDemo<DangerZoneProps>({
  id: 'danger-zone', Component: DangerZone,
  cases: () => around<DangerZoneProps>({
    businessName: 'Harbour Roasters', retentionDays: 30, isOwner: true,
    candidates: [{ id: 'u1', name: 'Hana Le', email: 'hana@harbour.test' }, { id: 'u2', name: 'Marcus Bell', email: 'marcus@harbour.test' }],
    onLeave: noop, onHandover: noop, onClose: noop,
  }, {
    longText: { businessName: LONG_NAME },
    zero: { isOwner: false, candidates: [] },
    rtl: { businessName: RTL_NAME },
  }),
})

// ── 8. business-profile ───────────────────────────────────────────────────────
const bizDefault: BusinessProfileValue = {
  name: 'Harbour Roasters',
  look: 'harbour',
  address: '48 Ben Thanh Street, District 1, Ho Chi Minh City',
  taxNumber: '0312 345 678',
  workDays: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat'],
  currency: 'VND',
  currencyDigits: 0,
  language: 'vi',
}

const bizDemo = defineDemo<BusinessProfileProps>({
  id: 'business-profile', Component: BusinessProfile,
  cases: () => around<BusinessProfileProps>({
    value: bizDefault, previewTaxRate: 8, previewSubtotal: 2_400_000, onSave: noop, onUploadMark: noop,
  }, {
    longText: { value: { ...bizDefault, name: LONG_NAME, address: LONG_PRODUCT } },
    huge: { previewSubtotal: HUGE },
    zero: { previewSubtotal: 0, previewTaxRate: 0 },
    rtl: { value: { ...bizDefault, name: RTL_NAME, address: RTL_NAME } },
  }),
})
export const ACCOUNT_DEMOS: import('../core/types.ts').BankDemo<any>[] = [
  settingsDemo, planDemo, billingDemo, securityDemo, connectionsDemo, rolesDemo, apiKeysDemo, inviteDemo, dangerDemo, bizDemo,
]
