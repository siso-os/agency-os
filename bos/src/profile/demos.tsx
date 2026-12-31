// origin: siso build. Every edge case of the profile parts, on made-up people and businesses.
import { defineDemo, w } from '../core/types.ts'
import { LONG_NAME, LONG_PERSON, RTL_NAME, many } from '../core/fixtures.ts'
import { around } from '../game/demos.tsx'
import { ProfilePage, type ProfilePageProps } from './profile-page.tsx'
import { Directory, type DirectoryProps } from './directory.tsx'
import { OrgChart, type OrgChartProps, type OrgNode } from './org-chart.tsx'
import { MemberCard, type MemberCardProps } from './member-card.tsx'
import { EditProfile, type EditProfileProps } from './edit-profile.tsx'
import { PhotoEditor, type PhotoEditorProps } from './photo-editor.tsx'
import { TeamCard, type TeamCardProps } from './team-card.tsx'
import type { PersonRef, ProfilePerson } from './model.ts'

const REF_NOW = new Date('2026-12-23T07:30:00Z')
const noop = () => {}

const samplePerson = (): ProfilePerson => ({
  id: 'hana-le',
  name: w('Lê Thanh Hà', 'Hana Le'),
  spokenName: w('chị Hà', 'hah-nah leh'),
  pronouns: w('chị', 'she/her'),
  role: w('Trưởng vận hành khu vực', 'Regional Operations Lead'),
  team: w('Vận hành miền Nam', 'South Operations'),
  place: w('TP. Hồ Chí Minh', 'Ho Chi Minh City'),
  timeZone: 'Asia/Ho_Chi_Minh',
  hours: { start: 8, end: 17 },
  presence: 'online',
  coverScene: 'calm',
  email: 'hana.le@harbourworks.example',
  phone: '+1-555-0192',
  handle: 'hanale',
  joinedAt: '2023-04-12',
  about: w(
    'Phụ trách điều phối đội giao hàng, kiểm soát SLA giữa 4 chi nhánh và đào tạo trưởng ca mới. Ưu tiên quy trình rõ ràng, phản hồi nhanh và giữ nhịp làm việc bền vững.',
    'Runs dispatch coordination and branch SLAs across four hubs, plus onboarding new shift leads. Cares about plain processes, quick handovers, and steady pacing.',
  ),
  now: {
    title: w('Chốt lịch trực Tết cho kho cảng và ga tàu', 'Finalising holiday shift roster for Harbour and Station hubs'),
    progress: 0.72,
    note: w('Còn 2 ca tối chờ xác nhận', '2 evening shifts left to confirm'),
  },
  metrics: [
    { id: 'done', label: w('Đầu việc hoàn tất tháng này', 'Tasks closed this month'), value: 42, max: 50, display: '42 / 50', tone: 'action' },
    { id: 'sla', label: w('Tỷ lệ giao đúng hẹn', 'On-time handover rate'), value: 96, max: 100, display: '96%', tone: 'ok' },
    { id: 'reply', label: w('Phản hồi yêu cầu nội bộ', 'Internal request response'), value: 18, max: 30, display: w('18 phút', '18 min'), tone: 'info' },
  ],
  badges: [
    { id: 'b1', name: w('100 tuần liền', '100-week streak'), shape: 'hex', mark: '100', tone: 'gold', tier: 4 },
    { id: 'b2', name: w('Cố vấn ca', 'Shift mentor'), shape: 'shield', mark: 'star', tone: 'ok', tier: 3 },
    { id: 'b3', name: w('Giao đúng hẹn', 'Zero slip'), shape: 'gem', mark: 'check', tone: 'action', tier: 2 },
    { id: 'b4', name: w('Mở 5 chi nhánh', 'Five-hub launch'), shape: 'crest', mark: '5', tone: 'bronze', locked: true, progress: 0.6 },
  ],
  skills: [
    w('Điều phối kho', 'Dispatch planning'),
    w('Quản lý ca', 'Shift leadership'),
    w('Đào tạo', 'Onboarding'),
    w('Phân tích SLA', 'SLA reviews'),
    w('Thương lượng', 'Vendor negotiation'),
  ],
  links: [
    { id: 'l1', label: w('Sổ tay ca trực', 'Shift handbook'), href: 'https://example.com/handbook' },
    { id: 'l2', label: w('Lịch trực tuần', 'Weekly roster'), href: 'https://example.com/roster' },
  ],
  manager: { id: 'm1', name: w('Trần Quốc Tuấn', 'Marcus Bell'), role: w('Giám đốc vận hành', 'Head of Operations'), presence: 'online', onOpen: noop },
  reports: [
    { id: 'r1', name: w('Phạm Minh Khoa', 'Sam Osei'), role: w('Trưởng ca cảng', 'Harbour Shift Lead'), presence: 'online', onOpen: noop },
    { id: 'r2', name: w('Võ Thanh Mai', 'Priya Nair'), role: w('Điều phối tuyến', 'Route Coordinator'), presence: 'away', onOpen: noop },
    { id: 'r3', name: w('Đặng Gia Bảo', 'Tom Ito'), role: w('Phụ trách kho', 'Stock Lead'), presence: 'off', onOpen: noop },
  ],
  activity: [
    { id: 'a1', title: w('Đã duyệt lịch trực tuần 52', 'Approved week 52 shift roster'), detail: w('Kho cảng · 14 người', 'Harbour hub · 14 people'), at: w('10 phút trước', '10m ago'), tone: 'ok' },
    { id: 'a2', title: w('Cập nhật quy trình bàn giao ca tối', 'Updated evening handover checklist'), detail: w('Giảm 12 phút chờ giữa ca', 'Cut 12 min handover wait'), at: w('2 giờ trước', '2h ago'), tone: 'info' },
    { id: 'a3', title: w('Xử lý trễ chuyến HT-204', 'Resolved delayed run HT-204'), detail: w('Điều xe dự phòng kịp trước 16:00', 'Backup van dispatched before 16:00'), at: w('Hôm qua', 'Yesterday'), tone: 'warn' },
  ],
})

const profilePage = defineDemo<ProfilePageProps>({
  id: 'profile-page',
  page: true,
  Component: ProfilePage,
  cases: () => around<ProfilePageProps>(
    { person: samplePerson(), now: REF_NOW, onMessage: noop, onEmail: noop, onCall: noop, onEdit: noop },
    {
      longText: {
        person: {
          ...samplePerson(),
          name: LONG_PERSON,
          role: LONG_NAME,
          about: `${LONG_NAME}. ${LONG_NAME}.`,
          skills: [LONG_NAME, ...samplePerson().skills!.slice(0, 2)],
        },
      },
      huge: {
        person: {
          ...samplePerson(),
          metrics: [{ id: 'big', label: w('Đơn xử lý', 'Orders handled'), value: 1_234_567, max: 1_500_000, display: '1,234,567', tone: 'action' }],
        },
      },
      zero: {
        person: {
          ...samplePerson(),
          metrics: [{ id: 'z', label: w('Đầu việc', 'Tasks closed'), value: null, display: '—' }],
          badges: [],
          skills: [],
          activity: [],
          reports: [],
        },
      },
      manyItems: {
        person: {
          ...samplePerson(),
          reports: many(10_000, (i) => ({ id: `rep-${i}`, name: `${w('Thành viên', 'Member')} ${i + 1}`, role: w('Nhân viên', 'Associate'), presence: (['online', 'away', 'off'] as const)[i % 3] })),
          activity: many(10_000, (i) => ({ id: `act-${i}`, title: `${w('Cập nhật việc', 'Updated item')} #${i + 1}`, at: `${i + 1}m` })),
        },
      },
      rtl: { person: { ...samplePerson(), name: RTL_NAME, role: RTL_NAME } },
    },
  ),
})

const directoryPeople = (): PersonRef[] => [
  { id: 'p1', name: w('Lê Thanh Hà', 'Hana Le'), role: w('Trưởng vận hành', 'Regional Operations Lead'), team: w('Vận hành', 'Operations'), place: w('TP. HCM', 'Ho Chi Minh City'), timeZone: 'Asia/Ho_Chi_Minh', presence: 'online', now: w('Chốt lịch trực Tết', 'Finalising holiday roster'), onOpen: noop, onMessage: noop },
  { id: 'p2', name: w('Trần Quốc Tuấn', 'Marcus Bell'), role: w('Giám đốc vận hành', 'Head of Operations'), team: w('Vận hành', 'Operations'), place: w('Hà Nội', 'Hanoi'), timeZone: 'Asia/Ho_Chi_Minh', presence: 'online', now: w('Duyệt kế hoạch Q1', 'Reviewing Q1 capacity'), onOpen: noop, onMessage: noop },
  { id: 'p3', name: w('Võ Thanh Mai', 'Priya Nair'), role: w('Điều phối tuyến', 'Route Coordinator'), team: w('Giao nhận', 'Dispatch'), place: w('Đà Nẵng', 'Da Nang'), timeZone: 'Asia/Ho_Chi_Minh', presence: 'away', now: w('Làm việc với nhà xe', 'Vendor call until 15:00'), onOpen: noop, onMessage: noop },
  { id: 'p4', name: w('Phạm Minh Khoa', 'Sam Osei'), role: w('Trưởng ca cảng', 'Harbour Shift Lead'), team: w('Giao nhận', 'Dispatch'), place: w('TP. HCM', 'Ho Chi Minh City'), timeZone: 'Asia/Ho_Chi_Minh', presence: 'online', now: w('Bàn giao ca chiều', 'Afternoon dock handover'), onOpen: noop, onMessage: noop },
  { id: 'p5', name: w('Nguyễn Bảo An', 'Lucia Marin'), role: w('Kế toán trưởng', 'Finance Lead'), team: w('Tài chính', 'Finance'), place: 'London', timeZone: 'Europe/London', presence: 'off', now: w('Chốt sổ tháng 12', 'December close'), onOpen: noop, onMessage: noop },
  { id: 'p6', name: w('Đặng Gia Bảo', 'Tom Ito'), role: w('Phụ trách kho', 'Stock Lead'), team: w('Kho vận', 'Warehouse'), place: 'Tokyo', timeZone: 'Asia/Tokyo', presence: 'online', now: w('Kiểm kê kệ B', 'Cycle count aisle B'), onOpen: noop, onMessage: noop },
  { id: 'p7', name: w('Huỳnh Thu Thảo', 'Zoe Okafor'), role: w('Chăm sóc khách', 'Customer Support'), team: w('Hỗ trợ', 'Support'), place: w('Hà Nội', 'Hanoi'), timeZone: 'Asia/Ho_Chi_Minh', presence: 'online', now: w('Xử lý 4 yêu cầu ưu tiên', 'Clearing 4 priority tickets'), onOpen: noop, onMessage: noop },
  { id: 'p8', name: w('Bùi Quang Huy', 'Ivan Petrov'), role: w('Kỹ sư hệ thống', 'Systems Engineer'), team: w('Kỹ thuật', 'Engineering'), place: 'Berlin', timeZone: 'Europe/Berlin', presence: 'away', now: w('Kiểm thử bản phát hành', 'Release check'), onOpen: noop, onMessage: noop },
  { id: 'p9', name: w('Ngô Lan Anh', 'Chloe Park'), role: w('Tuyển dụng', 'People Partner'), team: w('Nhân sự', 'People'), place: w('TP. HCM', 'Ho Chi Minh City'), timeZone: 'Asia/Ho_Chi_Minh', presence: 'online', now: w('Phỏng vấn trưởng ca', 'Shift lead interviews'), onOpen: noop, onMessage: noop },
]

const directory = defineDemo<DirectoryProps>({
  id: 'directory',
  page: true,
  Component: Directory,
  cases: () => around<DirectoryProps>(
    { people: directoryPeople(), now: REF_NOW, onOpen: noop, onMessage: noop },
    {
      longText: { people: directoryPeople().map((p, i) => (i === 0 ? { ...p, name: LONG_PERSON, role: LONG_NAME, now: LONG_NAME } : p)) },
      zero: { people: [] },
      manyItems: { people: many(10_000, (i) => ({ ...directoryPeople()[i % directoryPeople().length]!, id: `d-${i}`, name: `${w('Thành viên', 'Member')} ${i + 1}` })) },
      rtl: { people: directoryPeople().map((p, i) => (i === 0 ? { ...p, name: RTL_NAME, role: RTL_NAME } : p)) },
    },
  ),
})

const orgNodes = (): OrgNode[] => [
  { id: 'n1', name: w('Nguyễn Minh Quân', 'Claire Vance'), role: w('Giám đốc điều hành', 'Chief Executive'), team: w('Ban điều hành', 'Executive'), presence: 'online' },
  { id: 'n2', managerId: 'n1', name: w('Trần Quốc Tuấn', 'Marcus Bell'), role: w('Giám đốc vận hành', 'Head of Operations'), team: w('Vận hành', 'Operations'), presence: 'online' },
  { id: 'n3', managerId: 'n1', name: w('Nguyễn Bảo An', 'Lucia Marin'), role: w('Kế toán trưởng', 'Finance Lead'), team: w('Tài chính', 'Finance'), presence: 'off' },
  { id: 'n4', managerId: 'n1', name: w('Bùi Quang Huy', 'Ivan Petrov'), role: w('Trưởng kỹ thuật', 'Engineering Lead'), team: w('Kỹ thuật', 'Engineering'), presence: 'away' },
  { id: 'n5', managerId: 'n2', name: w('Lê Thanh Hà', 'Hana Le'), role: w('Trưởng vận hành MN', 'Regional Ops Lead'), team: w('Vận hành', 'Operations'), presence: 'online' },
  { id: 'n6', managerId: 'n2', name: w('Võ Thanh Mai', 'Priya Nair'), role: w('Điều phối tuyến', 'Route Coordinator'), team: w('Giao nhận', 'Dispatch'), presence: 'away' },
  { id: 'n7', managerId: 'n5', name: w('Phạm Minh Khoa', 'Sam Osei'), role: w('Trưởng ca cảng', 'Harbour Shift Lead'), team: w('Giao nhận', 'Dispatch'), presence: 'online' },
  { id: 'n8', managerId: 'n5', name: w('Đặng Gia Bảo', 'Tom Ito'), role: w('Phụ trách kho', 'Stock Lead'), team: w('Kho vận', 'Warehouse'), presence: 'online' },
  { id: 'n9', managerId: 'n4', name: w('Huỳnh Thu Thảo', 'Zoe Okafor'), role: w('Kỹ sư hỗ trợ', 'Support Engineer'), team: w('Kỹ thuật', 'Engineering'), presence: 'online' },
]

const orgChart = defineDemo<OrgChartProps>({
  id: 'org-chart',
  page: true,
  Component: OrgChart,
  cases: () => around<OrgChartProps>(
    { nodes: orgNodes(), onOpen: noop },
    {
      longText: { nodes: orgNodes().map((n, i) => (i === 0 ? { ...n, name: LONG_PERSON, role: LONG_NAME } : n)) },
      zero: { nodes: [] },
      manyItems: {
        nodes: [
          ...orgNodes(),
          ...many(40, (i) => ({ id: `x-${i}`, managerId: i % 2 === 0 ? 'n7' : 'n8', name: `${w('Thành viên', 'Member')} ${i + 1}`, role: w('Nhân viên', 'Associate'), presence: (['online', 'away', 'off'] as const)[i % 3] })),
        ],
      },
      rtl: { nodes: orgNodes().map((n, i) => (i === 0 ? { ...n, name: RTL_NAME, role: RTL_NAME } : n)) },
    },
  ),
})

const memberCard = defineDemo<MemberCardProps>({
  id: 'member-card',
  Component: MemberCard,
  cases: () => around<MemberCardProps>(
    { person: directoryPeople()[0]!, now: REF_NOW, onMessage: noop, onOpen: noop },
    {
      longText: { person: { ...directoryPeople()[0]!, name: LONG_PERSON, role: LONG_NAME, now: LONG_NAME } },
      zero: { person: { ...directoryPeople()[0]!, now: undefined, team: undefined, place: undefined, timeZone: undefined } },
      rtl: { person: { ...directoryPeople()[0]!, name: RTL_NAME, role: RTL_NAME } },
    },
  ),
})

const SAMPLE_PHOTO = 'data:image/svg+xml;utf8,' + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400">' +
  '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#c7d7f5"/><stop offset="100%" stop-color="#7c9cf0"/></linearGradient></defs>' +
  '<rect width="400" height="400" fill="url(#g)"/>' +
  '<circle cx="310" cy="86" r="46" fill="#f7e2a8" opacity=".8"/>' +
  '<circle cx="200" cy="158" r="64" fill="#2c3e66"/>' +
  '<path d="M84 366c0-74 52-116 116-116s116 42 116 116z" fill="#2c3e66"/>' +
  '</svg>',
)

const editProfile = defineDemo<EditProfileProps>({
  id: 'edit-profile',
  Component: EditProfile,
  cases: () => around<EditProfileProps>(
    { person: samplePerson(), now: REF_NOW, onSave: noop, onCancel: noop },
    {
      longText: { person: { ...samplePerson(), name: LONG_PERSON, about: LONG_NAME } },
      zero: { person: { ...samplePerson(), about: undefined, spokenName: undefined, pronouns: undefined, links: [] } },
      rtl: { person: { ...samplePerson(), name: RTL_NAME, about: RTL_NAME } },
    },
  ),
})

const photoEditor = defineDemo<PhotoEditorProps>({
  id: 'photo-editor',
  Component: PhotoEditor,
  cases: () => around<PhotoEditorProps>(
    { src: SAMPLE_PHOTO, onSave: noop, onCancel: noop },
    {
      zero: { src: undefined },
      readOnly: { src: SAMPLE_PHOTO, readOnly: true },
      rtl: { src: SAMPLE_PHOTO },
    },
  ),
})

const teamCard = defineDemo<TeamCardProps>({
  id: 'team-card',
  Component: TeamCard,
  cases: () => around<TeamCardProps>(
    {
      name: w('Vận hành miền Nam', 'South Operations'),
      owns: [w('Kho cảng', 'Harbour hub'), w('Lịch ca trực', 'Shift rosters'), w('SLA giao hàng', 'Delivery SLAs')],
      tone: 'action',
      mark: 'truck',
      onOpenTeam: noop,
      members: [
        { id: 't1', name: w('Lê Thanh Hà', 'Hana Le'), role: w('Trưởng nhóm', 'Team Lead'), presence: 'online', load: 0.86, onOpen: noop },
        { id: 't2', name: w('Phạm Minh Khoa', 'Sam Osei'), role: w('Trưởng ca cảng', 'Shift Lead'), presence: 'online', load: 0.64, onOpen: noop },
        { id: 't3', name: w('Võ Thanh Mai', 'Priya Nair'), role: w('Điều phối tuyến', 'Coordinator'), presence: 'away', load: 1.08, onOpen: noop },
        { id: 't4', name: w('Đặng Gia Bảo', 'Tom Ito'), role: w('Phụ trách kho', 'Stock Lead'), presence: 'off', load: null, onOpen: noop },
      ],
      openPlaces: [
        { id: 'o1', role: w('Điều phối viên ca đêm', 'Night shift coordinator'), note: w('Bắt đầu tháng 1', 'Starts January'), onOpen: noop },
      ],
    },
    {
      longText: {
        name: LONG_NAME,
        owns: [LONG_NAME],
        members: [{ id: 'lt', name: LONG_PERSON, role: LONG_NAME, presence: 'online', load: 0.9 }],
      },
      zero: { name: w('Nhóm mới', 'New team'), owns: [], members: [], openPlaces: [] },
      manyItems: {
        name: w('Vận hành khu vực', 'Regional Ops'),
        owns: [w('Tất cả kho', 'All hubs')],
        members: many(500, (i) => ({ id: `tm-${i}`, name: `${w('Thành viên', 'Member')} ${i + 1}`, role: w('Nhân viên', 'Associate'), presence: (['online', 'away', 'off'] as const)[i % 3], load: (i % 13) / 10 })),
      },
      rtl: {
        name: RTL_NAME,
        owns: [RTL_NAME],
        members: [{ id: 'r1', name: RTL_NAME, role: RTL_NAME, load: 0.5 }],
      },
    },
  ),
})
export const PROFILE_DEMOS: import('../core/types.ts').BankDemo<any>[] = [profilePage, directory, orgChart, memberCard, editProfile, photoEditor, teamCard]
