// origin: siso build. Every edge case of the access parts, on made-up people and businesses.
import { Globe } from 'lucide-react'
import { defineDemo, w, type BankDemo } from '../core/types.ts'
import { LONG_NAME, RTL_NAME, many } from '../core/fixtures.ts'
import { around } from '../game/demos.tsx'
import { SignIn, type SignInProps } from './sign-in.tsx'
import { SignUp, type SignUpProps } from './sign-up.tsx'
import { CodeEntry, type CodeEntryProps } from './code-entry.tsx'
import { CheckEmail, type CheckEmailProps } from './check-email.tsx'
import { InviteWelcome, type InviteWelcomeProps } from './invite-welcome.tsx'
import { WorkspacePicker, type WorkspacePickerProps } from './workspace-picker.tsx'
import { FirstSteps, type FirstStepsProps } from './first-steps.tsx'
import { LockedScreen, type LockedScreenProps } from './locked-screen.tsx'
import { NoAccess, type NoAccessProps } from './no-access.tsx'

const noop = async () => {}

const signIn = defineDemo<SignInProps>({
  id: 'sign-in',
  page: true,
  Component: SignIn,
  cases: () => {
    const base: SignInProps = {
      brand: { name: 'Harbour Parts', note: w('Kho vật tư cảng', 'Marine & industrial supply') },
      layout: 'split',
      lastMethod: 'passkey',
      providers: [
        {
          id: 'google',
          label: w('Tiếp tục với Google', 'Continue with Google'),
          mark: (
            <svg viewBox="0 0 24 24" fill="none">
              <path d="M21.8 12.2c0-.7-.1-1.4-.2-2H12v3.9h5.5a4.7 4.7 0 0 1-2 3.1v2.6h3.3c1.9-1.8 3-4.4 3-7.6Z" fill="#4285F4" />
              <path d="M12 22c2.8 0 5.1-.9 6.8-2.4l-3.3-2.6c-.9.6-2.1 1-3.5 1-2.7 0-5-1.8-5.8-4.3H2.8v2.7A10 10 0 0 0 12 22Z" fill="#34A853" />
              <path d="M6.2 13.7A6 6 0 0 1 5.9 12c0-.6.1-1.2.3-1.7V7.6H2.8A10 10 0 0 0 2 12c0 1.6.4 3.1 1.1 4.4l3.1-2.7Z" fill="#FBBC05" />
              <path d="M12 6c1.5 0 2.9.5 3.9 1.5l2.9-2.9A10 10 0 0 0 12 2 10 10 0 0 0 2.8 7.6l3.4 2.7C7 7.8 9.3 6 12 6Z" fill="#EA4335" />
            </svg>
          ),
          note: 'SSO',
        },
        {
          id: 'microsoft',
          label: w('Tài khoản công ty', 'Company account'),
          mark: (
            <svg viewBox="0 0 24 24" fill="none">
              <rect x="2" y="2" width="9.5" height="9.5" fill="#F25022" />
              <rect x="12.5" y="2" width="9.5" height="9.5" fill="#7FBA00" />
              <rect x="2" y="12.5" width="9.5" height="9.5" fill="#00A4EF" />
              <rect x="12.5" y="12.5" width="9.5" height="9.5" fill="#FFB900" />
            </svg>
          ),
        },
      ],
      onPasskey: noop,
      onSendCode: noop,
      onPassword: noop,
      onProvider: noop,
      onForgot: () => {},
      onCreateAccount: () => {},
    }
    return around<SignInProps>(base, {
      readOnly: { defaultEmail: 'hana@harbourparts.example' },
      longText: { brand: { name: LONG_NAME, note: LONG_NAME } },
      huge: { layout: 'centre' },
      negative: { layout: 'picture' },
      zero: { providers: [], passkey: false },
      manyItems: { providers: many(8, (i) => ({ id: `p${i}`, label: w(`Nhà cung cấp ${i + 1}`, `Provider ${i + 1}`) })) },
      rtl: { brand: { name: RTL_NAME }, title: RTL_NAME },
      narrow: { layout: 'split' },
    })
  },
})

const signUp = defineDemo<SignUpProps>({
  id: 'sign-up',
  page: true,
  Component: SignUp,
  cases: () => {
    const base: SignUpProps = {
      brand: { name: 'Harbour Parts' },
      providers: [
        { id: 'google', label: w('Tiếp tục với Google', 'Continue with Google'), icon: <Globe aria-hidden="true" /> },
      ],
      checkPasswordLeaked: async () => false,
      onProvider: noop,
      onComplete: noop,
      onSignIn: () => {},
    }
    return around<SignUpProps>(base, {
      readOnly: { defaultEmail: 'hana@harbourparts.example' },
      longText: { brand: { name: LONG_NAME } },
      huge: { initialStep: 3 },
      negative: { initialStep: 3, error: { kind: 'too_many_tries', retryAfterSeconds: 45 } },
      zero: { providers: [], askBusiness: false },
      manyItems: { providers: many(8, (i) => ({ id: `p${i}`, label: w(`Nhà cung cấp ${i + 1}`, `Provider ${i + 1}`) })) },
      rtl: { brand: { name: RTL_NAME } },
    })
  },
})

const codeEntry = defineDemo<CodeEntryProps>({
  id: 'code-entry',
  Component: CodeEntry,
  cases: () => {
    const base: CodeEntryProps = {
      sentTo: 'hana@harbourparts.example',
      resendSeconds: 42,
      onSubmit: noop,
      onResend: noop,
      onChangeAddress: () => {},
    }
    return around<CodeEntryProps>(base, {
      longText: { sentTo: `${LONG_NAME.toLowerCase().slice(0, 32)}@example.com`, title: LONG_NAME },
      huge: { resendSeconds: 999 },
      negative: { error: { kind: 'wrong_code' } },
      zero: { resendSeconds: 0 },
      manyItems: { sentTo: '+1-555-0147' },
      rtl: { title: RTL_NAME, sentTo: 'name@example.com' },
    })
  },
})

const checkEmail = defineDemo<CheckEmailProps>({
  id: 'check-email',
  page: true,
  Component: CheckEmail,
  cases: () => {
    const base: CheckEmailProps = {
      brand: { name: 'Harbour Parts' },
      mode: 'sent',
      email: 'hana@harbourparts.example',
      resendSeconds: 38,
      checkPasswordLeaked: async () => false,
      onResend: noop,
      onRequestReset: noop,
      onResetPassword: noop,
      onChangeEmail: () => {},
      onBackToSignIn: () => {},
    }
    return around<CheckEmailProps>(base, {
      longText: { email: `${LONG_NAME.toLowerCase().slice(0, 32)}@example.com` },
      huge: { mode: 'forgot' },
      negative: { mode: 'new-password', expired: true },
      zero: { mode: 'new-password', person: 'Hana', minLength: 10 },
      manyItems: { mailApps: many(6, (i) => ({ id: `m${i}`, label: `Mail ${i + 1}`, href: 'https://example.com' })) },
      rtl: { brand: { name: RTL_NAME } },
    })
  },
})

const inviteWelcome = defineDemo<InviteWelcomeProps>({
  id: 'invite-welcome',
  page: true,
  Component: InviteWelcome,
  cases: () => {
    const base: InviteWelcomeProps = {
      brand: { name: 'Harbour Parts' },
      invitedBy: { name: 'Marcus Bell', role: w('Quản lý vận hành', 'Operations lead') },
      businessName: 'Harbour Parts · Quay 4',
      role: w('Điều phối kho', 'Yard coordinator'),
      email: 'priya@harbourparts.example',
      note: w('Bạn sẽ phụ trách giao nhận ca sáng cùng nhóm Bến cảng.', 'You will help run morning dispatch with the Harbour team.'),
      members: [
        { name: 'Marcus Bell' },
        { name: 'Hana Le' },
        { name: 'Tom Ito' },
        { name: 'Lucia Marin' },
        { name: 'Sam Osei' },
        { name: 'Zoe Okafor' },
      ],
      onAccept: noop,
      onDecline: noop,
      onBackToSignIn: () => {},
    }
    return around<InviteWelcomeProps>(base, {
      longText: { businessName: LONG_NAME, role: LONG_NAME, invitedBy: { name: LONG_NAME } },
      huge: { members: many(48, (i) => ({ name: `Member ${i + 1}` })) },
      negative: { expired: true },
      zero: { members: [], note: undefined },
      manyItems: { members: many(24, (i) => ({ name: `Person ${i + 1}` })) },
      rtl: { businessName: RTL_NAME, role: RTL_NAME },
    })
  },
})

const workspacePicker = defineDemo<WorkspacePickerProps>({
  id: 'workspace-picker',
  page: true,
  Component: WorkspacePicker,
  cases: () => {
    const base: WorkspacePickerProps = {
      brand: { name: 'Harbour Group' },
      accountEmail: 'hana@harbourparts.example',
      workspaces: [
        { id: 'w1', name: 'Harbour Parts · Quay 4', note: w('Quản lý vận hành', 'Operations lead'), tone: 'action', unread: 4, lastUsedMs: 300 },
        { id: 'w2', name: 'Station Depot', note: w('Điều phối kho', 'Yard coordinator'), tone: 'ok', unread: 1, lastUsedMs: 200 },
        { id: 'w3', name: 'North Pier Showroom', note: w('Xem báo cáo', 'Viewer'), tone: 'info', unread: 0, lastUsedMs: 100 },
      ],
      onSelect: noop,
      onCreate: () => {},
      onSignOut: () => {},
    }
    return around<WorkspacePickerProps>(base, {
      longText: { workspaces: [{ id: 'l1', name: LONG_NAME, note: LONG_NAME, unread: 12, lastUsedMs: 1 }] },
      huge: { workspaces: [{ id: 'h1', name: 'Harbour Parts', unread: 12_345, lastUsedMs: 1 }] },
      zero: { workspaces: [] },
      manyItems: { workspaces: many(10_000, (i) => ({ id: `w${i}`, name: `Branch ${i + 1}`, note: i % 2 ? 'Quay' : 'Depot', unread: i % 5, lastUsedMs: 10_000 - i })) },
      rtl: { workspaces: [{ id: 'r1', name: RTL_NAME, note: RTL_NAME, unread: 3 }] },
    })
  },
})

const firstSteps = defineDemo<FirstStepsProps>({
  id: 'first-steps',
  Component: FirstSteps,
  cases: () => {
    const base: FirstStepsProps = {
      steps: [
        { id: 's1', title: w('Thêm thông tin cửa hàng', 'Add your business details'), note: w('Logo, địa chỉ và giờ mở cửa', 'Name, address and opening hours'), state: 'done', actionLabel: w('Cập nhật', 'Update') },
        { id: 's2', title: w('Nhập mặt hàng đầu tiên', 'Add your first product'), note: w('Chỉ cần tên, giá và số lượng đang có', 'Just a name, price and count on hand'), state: 'todo', actionLabel: w('Thêm mặt hàng', 'Add product'), skippable: true },
        { id: 's3', title: w('Mời một đồng nghiệp', 'Invite a teammate'), note: w('Họ nhận email và vào làm ngay', 'They get an invite link and join in a minute'), state: 'todo', actionLabel: w('Gửi lời mời', 'Send invite'), skippable: true },
        { id: 's4', title: w('Tạo đơn hàng thử', 'Record your first sale'), note: w('Xem tiền, tồn kho và hoá đơn chạy cùng lúc', 'See totals, stock and receipts move together'), state: 'todo', actionLabel: w('Tạo đơn đầu tiên', 'Create first order'), skippable: true },
      ],
      onRunStep: noop,
      onSkipStep: noop,
      onLater: () => {},
      onFinish: () => {},
    }
    return around<FirstStepsProps>(base, {
      longText: { title: LONG_NAME, steps: base.steps.map((s) => ({ ...s, title: LONG_NAME, note: LONG_NAME })) },
      negative: { steps: base.steps.map((s) => ({ ...s, state: 'done' as const })) },
      zero: { steps: [] },
      manyItems: { steps: many(10_000, (i) => ({ id: `st${i}`, title: `Step ${i + 1}`, note: `Action ${i + 1}`, state: i < 2 ? 'done' as const : 'todo' as const })) },
      rtl: { title: RTL_NAME, steps: base.steps.map((s) => ({ ...s, title: RTL_NAME })) },
    })
  },
})

const lockedScreen = defineDemo<LockedScreenProps>({
  id: 'locked-screen',
  page: true,
  Component: LockedScreen,
  cases: () => {
    const base: LockedScreenProps = {
      brand: { name: 'Harbour Parts' },
      time: '08:42',
      date: w('Thứ Tư, 23 tháng 12', 'Wed 23 Dec'),
      people: [
        { id: 'u1', name: 'Hana Le', role: w('Quản lý ca', 'Shift lead') },
        { id: 'u2', name: 'Marcus Bell', role: w('Thu ngân', 'Counter') },
        { id: 'u3', name: 'Priya Nair', role: w('Kho', 'Warehouse') },
        { id: 'u4', name: 'Tom Ito', role: w('Giao nhận', 'Dispatch') },
      ],
      onUnlock: noop,
      onUsePassword: () => {},
    }
    return around<LockedScreenProps>(base, {
      longText: { people: base.people.map((p) => ({ ...p, name: LONG_NAME, role: LONG_NAME })) },
      huge: { defaultSelectedId: 'u1', pinLength: 6 },
      negative: { defaultSelectedId: 'u2', error: { kind: 'wrong_pin' } },
      zero: { people: [] },
      manyItems: { people: many(10_000, (i) => ({ id: `u${i}`, name: `Staff ${i + 1}`, role: i % 2 ? 'Counter' : 'Yard' })) },
      rtl: { people: base.people.map((p) => ({ ...p, name: RTL_NAME })) },
    })
  },
})

const noAccess = defineDemo<NoAccessProps>({
  id: 'no-access',
  page: true,
  Component: NoAccess,
  cases: () => {
    const base: NoAccessProps = {
      brand: { name: 'Harbour Parts' },
      resource: w('Sổ lương tháng 12', 'December payroll'),
      reason: w('Chỉ chủ doanh nghiệp và kế toán trưởng mới mở được mục này.', 'Only owners and payroll leads can open this ledger.'),
      approvers: [
        { id: 'a1', name: 'Marcus Bell', role: w('Chủ doanh nghiệp', 'Owner') },
        { id: 'a2', name: 'Hana Le', role: w('Kế toán trưởng', 'Finance lead') },
      ],
      onRequestAccess: noop,
      onBack: () => {},
      onSwitchAccount: () => {},
    }
    return around<NoAccessProps>(base, {
      longText: { resource: LONG_NAME, reason: LONG_NAME },
      negative: { requested: true },
      zero: { approvers: [] },
      manyItems: { approvers: many(24, (i) => ({ id: `a${i}`, name: `Manager ${i + 1}`, role: 'Admin' })) },
      rtl: { resource: RTL_NAME, reason: RTL_NAME },
    })
  },
})
export const ACCESS_DEMOS: BankDemo<any>[] = [signIn, signUp, codeEntry, checkEmail, inviteWelcome, workspacePicker, firstSteps, lockedScreen, noAccess]
