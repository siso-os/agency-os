// origin: siso build. Every edge case of the loved parts, from made-up work.
import { CalendarDays, Bell, CircleHelp, Landmark, Package, Palette, Plus, Receipt, Settings, Truck, UserRound, Users, Wallet, ArrowDown, ArrowUp, Clock, House, MessageCircle, Target } from 'lucide-react'
import { useState } from 'react'
import { formatMoney } from '@siso-blocks/ui'
import { defineDemo, w, type BankDemo } from '../core/types.ts'
import { HUGE, LONG_NAME, LONG_PERSON, NEGATIVE, RTL_NAME, many } from '../core/fixtures.ts'
import { around } from '../game/demos.tsx'
import { GROUNDS, PEOPLE } from '../pictures/index.ts'
import { AccountMenu, type AccountMenuProps } from './account-menu.tsx'
import { Countdown, type CountdownProps } from './countdown.tsx'
import { RepeatPicker, type RepeatPickerProps } from './repeat-picker.tsx'
import { WeekBars, type WeekBarsProps } from './week-bars.tsx'
import { StandingCard, type StandingCardProps } from './standing-card.tsx'
import { BalanceCard, type BalanceCardProps } from './balance-card.tsx'
import { StartCard, type StartCardProps } from './start-card.tsx'
import { AimList, type AimListProps } from './aim-list.tsx'
import { NewsCard, type NewsCardProps } from './news-card.tsx'
import { FigureCard, type FigureCardProps } from './figure-card.tsx'
import { ListCard, type ListCardProps } from './list-card.tsx'
import { BentoCard, type BentoCardProps } from './bento-card.tsx'
import { Dock, type DockProps } from './dock.tsx'
import { NotchFrame, type NotchFrameProps } from './notch-frame.tsx'
import { ThumbBar, type ThumbBarProps } from './thumb-bar.tsx'

const nothing = () => {}, NOW = new Date('2026-12-23T08:00:00+07:00')
const face = (name: string) => PEOPLE.find((one) => one.name === name)?.url, ground = (name: string) => GROUNDS.find((one) => one.name === name)?.url

const account = defineDemo<AccountMenuProps>({ id: 'account-menu', Component: AccountMenu,
  Live: function Live({ base }) { const [state, setState] = useState(base.availability); return <AccountMenu {...base} availability={state} onAvailability={base.onAvailability && setState} /> },
  cases: () => around<AccountMenuProps>({
    face: 'open', person: { name: 'Hana Le', line: w('Quản lý cửa hàng', 'Shop manager'), photo: face('florist') }, availability: 'free', onAvailability: nothing, onSignOut: nothing, onAccount: nothing, onAddAccount: nothing,
    groups: [[{ id: 'page', label: w('Trang của bạn', 'Your page'), icon: <UserRound />, onPick: nothing }, { id: 'look', label: w('Giao diện', 'Appearance'), icon: <Palette />, value: w('Sáng', 'Light'), stay: true, onPick: nothing }, { id: 'news', label: w('Thông báo', 'Notifications'), icon: <Bell />, tag: '3', onPick: nothing }, { id: 'settings', label: w('Cài đặt', 'Settings'), icon: <Settings />, onPick: nothing }], [{ id: 'help', label: w('Trợ giúp', 'Get help'), icon: <CircleHelp />, href: '#help', external: true }]],
    account: 'a', accounts: [{ id: 'a', name: 'Hana Le' }, { id: 'b', name: w('Tiệm hoa Bến Nghé', 'Quay Street Flowers'), line: w('Chủ tiệm', 'Owner') }, { id: 'c', name: w('Vườn ươm Đồi Thông', 'Pine Hill Nursery'), line: w('Kế toán', 'Accounts') }],
  }, {
    empty: { status: 'ready', groups: [], accounts: [], onAddAccount: undefined, onAvailability: undefined }, longText: { person: { name: LONG_PERSON, line: LONG_NAME }, groups: [[{ id: 'x', label: LONG_NAME, value: LONG_NAME, onPick: nothing }]] }, huge: { groups: [[{ id: 'n', label: w('Thông báo', 'Notifications'), icon: <Bell />, tag: '9,999+', onPick: nothing }]] },
    negative: { availability: 'busy' }, zero: { availability: 'off', accounts: [] }, manyItems: { accounts: many(10_000, (i) => ({ id: `p${i}`, name: `${w('Cửa hàng', 'Shop')} ${i + 1}` })) }, rtl: { person: { name: RTL_NAME, line: RTL_NAME } }, narrow: { face: 'row' },
  }) })

const count = defineDemo<CountdownProps>({ id: 'countdown', Component: Countdown, cases: () => around<CountdownProps>({
  to: '2027-01-12T09:00:00+07:00', now: NOW, look: 'tiles', chip: w('Sắp mở cửa', 'Opening soon'), title: w('Cửa hàng mới ở bến cảng', 'Our new shop by the harbour'), lead: w('Bánh mì ra lò từ sáu giờ sáng. Để lại email, bạn sẽ là người đầu tiên được mời.', 'Bread out of the oven from six in the morning. Leave your email and you will be the first one we invite.'), onNotify: nothing,
}, {
  longText: { title: LONG_NAME, lead: `${LONG_NAME}. ${LONG_NAME}` }, huge: { to: '2999-01-01T00:00:00Z' }, negative: { to: '2020-01-01T00:00:00Z' }, zero: { to: NOW, title: undefined, lead: undefined, chip: undefined, onNotify: undefined, look: 'bare' }, manyItems: { title: undefined, lead: undefined, chip: undefined, onNotify: undefined, look: 'bare' },
  rtl: { title: RTL_NAME }, narrow: { look: 'bare' },
}) })

const repeat = defineDemo<RepeatPickerProps>({ id: 'repeat-picker', Component: RepeatPicker,
  Live: function Live({ base }) { const [value, setValue] = useState(base.value); return <RepeatPicker {...base} value={value} onChange={setValue} /> },
  cases: () => around<RepeatPickerProps>({ value: { every: 'week', days: [1, 3, 5] }, start: '2026-12-23', onChange: nothing, defaultOpen: true }, {
    longText: { label: LONG_NAME }, huge: { value: { every: 'day', step: 30 } }, negative: { value: { every: 'week', until: '2026-12-01' } }, zero: { value: { every: 'never' } }, manyItems: { value: { every: 'month', date: 31 } }, rtl: { label: RTL_NAME }, narrow: { value: { every: 'week', days: [1, 2, 3, 4, 5], step: 2, until: '2027-03-31' } },
  }) })

const days = (values: (number | null)[]) => values.map((value, i) => ({ id: `d${i}`, value, label: w(['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'][i % 7]!, ['M', 'T', 'W', 'T', 'F', 'S', 'S'][i % 7]!), name: w(['Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy', 'Chủ Nhật'][i % 7]!, ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'][i % 7]!) }))
const week = defineDemo<WeekBarsProps>({ id: 'week-bars', Component: WeekBars, cases: () => around<WeekBarsProps>({ title: w('Đơn giao tuần này', 'Orders out this week'), bars: days([48, 62, 57, 81, 74, 39, 22]), current: 'd3', onOpen: nothing }, {
  longText: { title: LONG_NAME }, huge: { bars: days([HUGE, HUGE / 2, HUGE / 3, HUGE / 4, HUGE, HUGE / 2, HUGE / 9]) }, negative: { bars: days([40, -12, 33, null, 18, 27, 9]), current: 'd1' }, zero: { bars: days([0, 0, 0, 0, 0, 0, 0]) }, manyItems: { bars: days(many(31, (i) => 20 + ((i * 37) % 60))), current: undefined }, rtl: { title: RTL_NAME }, narrow: { goal: 60 },
}) })

const standing = defineDemo<StandingCardProps>({ id: 'standing-card', Component: StandingCard, cases: () => around<StandingCardProps>({
  title: 'Marcus Bell', span: w('Tháng này', 'This month'), label: w('Doanh số', 'Sales'), value: formatMoney(486_200_000), change: { by: .124, text: w('so với tháng trước', 'on last month') }, facts: [{ label: w('đơn chốt', 'deals closed'), value: '36' }, { label: w('khách mới', 'new customers'), value: '10' }], place: { rank: 2, of: 18 }, meter: { label: w('Lịch đã kín', 'Booked out'), value: .72 },
}, {
  longText: { title: LONG_PERSON, facts: [{ label: LONG_NAME, value: '36' }] }, huge: { value: formatMoney(HUGE), place: { rank: 98_765, of: 1_234_567 } }, negative: { value: formatMoney(NEGATIVE), change: { by: -.42, text: w('so với tháng trước', 'on last month') } }, zero: { value: '0', change: { by: 0, text: w('như tháng trước', 'same as last month') }, meter: { label: w('Lịch đã kín', 'Booked out'), value: 0 }, facts: [], place: undefined },
  manyItems: { facts: many(12, (i) => ({ label: `${w('mục', 'fact')} ${i + 1}`, value: String(i * 3) })) }, rtl: { title: RTL_NAME },
}) })

const balance = defineDemo<BalanceCardProps>({ id: 'balance-card', Component: BalanceCard, cases: () => around<BalanceCardProps>({
  accounts: [{ id: 'bank', name: w('Ngân hàng', 'Business account'), amount: 243_940_000, note: w('Đuôi 4821', 'Ends in 4821'), icon: <Landmark /> }, { id: 'till', name: w('Quầy trước', 'Front counter'), amount: 18_650_000, note: w('Đếm lúc 18:00', 'Counted at 18:00'), icon: <Receipt /> }, { id: 'petty', name: w('Quỹ lặt vặt', 'Petty cash'), amount: 2_480_000, icon: <Wallet /> }],
  moved: { by: 6_300_000, text: w('hôm nay', 'today') }, actions: [{ id: 'in', label: w('Thu', 'Money in'), icon: <ArrowDown />, onPick: nothing }, { id: 'out', label: w('Chi', 'Money out'), icon: <ArrowUp />, onPick: nothing }, { id: 'when', label: w('Lịch sử', 'History'), icon: <Clock />, onPick: nothing }],
}, {
  empty: { accounts: [] }, longText: { accounts: [{ id: 'x', name: LONG_NAME, note: LONG_NAME, amount: 5_000 }] }, huge: { accounts: [{ id: 'x', name: w('Ngân hàng', 'Business account'), amount: HUGE }] }, negative: { accounts: [{ id: 'x', name: w('Thấu chi', 'Overdraft'), amount: NEGATIVE }], moved: { by: NEGATIVE, text: w('hôm nay', 'today') } }, zero: { accounts: [{ id: 'x', name: w('Quầy trước', 'Front counter'), amount: 0 }], moved: undefined },
  manyItems: { accounts: many(10_000, (i) => ({ id: `t${i}`, name: `${w('Quầy', 'Till')} ${i + 1}`, amount: i * 10_000 })) }, rtl: { accounts: [{ id: 'x', name: RTL_NAME, amount: 5_000_000 }] }, narrow: { covered: true },
}) })

const start = defineDemo<StartCardProps>({ id: 'start-card', Component: StartCard, cases: () => around<StartCardProps>({
  onSearch: nothing, keys: [{ id: 'order', label: w('Đơn mới', 'New order'), icon: <Plus />, onPick: nothing }, { id: 'send', label: w('Giao hàng', 'Send out'), icon: <Truck />, onPick: nothing }, { id: 'stock', label: w('Đếm kho', 'Count stock'), icon: <Package />, onPick: nothing }, { id: 'book', label: w('Đặt lịch', 'Book'), icon: <CalendarDays />, onPick: nothing }],
  recent: [{ id: '1', who: 'Priya Nair', photo: face('lawyer'), title: 'Priya Nair', note: w('Đã trả đơn 1042', 'Paid order 1042'), value: `+${formatMoney(2_450_000)}`, tone: 'ok', onOpen: nothing }, { id: '2', icon: <Package />, title: w('Giấy kraft A3', 'Kraft paper A3'), note: w('Còn 12 ram', '12 reams left'), value: w('Sắp hết', 'Low'), tone: 'warn', onOpen: nothing }, { id: '3', who: 'Tom Ito', photo: face('driver'), title: 'Tom Ito', note: w('Hoàn tiền đơn 1038', 'Refund on order 1038'), value: `−${formatMoney(310_000)}`, tone: 'crit', onOpen: nothing }],
  links: [{ id: 'c', label: w('Khách hàng', 'Customers'), note: w('214 người', '214 people'), icon: <Users />, onOpen: nothing }, { id: 'm', label: w('Tiền', 'Money'), note: w('Thu, chi và sổ quỹ', 'In, out and the cash book'), icon: <Wallet />, tag: w('Mới', 'New'), onOpen: nothing }],
}, {
  empty: { recent: [], links: [] }, longText: { recent: [{ id: 'x', who: LONG_PERSON, title: LONG_PERSON, note: LONG_NAME, value: formatMoney(HUGE) }], keys: [{ id: 'x', label: LONG_NAME, icon: <Plus />, onPick: nothing }] }, huge: { recent: [{ id: 'x', icon: <Wallet />, title: w('Khoản thu', 'Money in'), value: formatMoney(HUGE), tone: 'ok' }] }, negative: { recent: [{ id: 'x', icon: <Wallet />, title: w('Khoản chi', 'Money out'), value: formatMoney(NEGATIVE), tone: 'crit' }] },
  zero: { recent: [], links: [] }, manyItems: { recent: many(10_000, (i) => ({ id: `r${i}`, icon: <Receipt />, title: `${w('Đơn', 'Order')} ${i + 1}` })) }, rtl: { recent: [{ id: 'x', who: RTL_NAME, title: RTL_NAME, note: RTL_NAME }] },
}) })

const aims = defineDemo<AimListProps>({ id: 'aim-list', Component: AimList, cases: () => around<AimListProps>({ aims: [
  { id: 'a', name: w('Mười ngày liền', 'Ten days running'), note: w('Trả lời khách trước buổi trưa', 'Answer customers before noon'), mark: 'flame', tone: 'bronze', have: 6, need: 10 }, { id: 'b', name: w('Năm trăm đơn', 'Five hundred orders'), note: w('Đóng gói không sai món nào', 'Packed without a wrong item'), mark: 'box', tone: 'action', have: 160, need: 500 }, { id: 'c', name: w('Người dẫn đường', 'The guide'), note: w('Kèm một bạn mới hết tuần đầu', 'See a new colleague through week one'), mark: 'crown', have: 1, need: 1 },
], onOpen: nothing }, {
  empty: { aims: [] }, longText: { aims: [{ id: 'x', name: LONG_NAME, note: `${LONG_NAME} ${LONG_NAME}`, have: 1, need: 3 }] }, huge: { aims: [{ id: 'x', name: w('Một nghìn tỷ', 'A long way'), have: HUGE / 3, need: HUGE }] }, negative: { aims: [{ id: 'x', name: w('Chưa bắt đầu', 'Not begun'), have: -4, need: 10 }] }, zero: { aims: [{ id: 'x', name: w('Chưa bắt đầu', 'Not begun'), have: 0, need: 0 }] },
  manyItems: { sorted: true, aims: many(10_000, (i) => ({ id: `a${i}`, name: `${w('Mục tiêu', 'Aim')} ${i + 1}`, have: i % 11, need: 10 })) }, rtl: { aims: [{ id: 'x', name: RTL_NAME, note: RTL_NAME, have: 3, need: 9 }] },
}) })

const news = defineDemo<NewsCardProps>({ id: 'news-card', Component: NewsCard, cases: () => around<NewsCardProps>({ title: w('Xưởng in mới mở vào tháng Giêng', 'The new print room opens in January'), lead: w('Hai máy lớn hơn, một phòng sấy và chỗ để xe cho cả ca tối. Đây là lịch chuyển.', 'Two larger presses, a drying room and parking for the late shift. Here is how the move will go.'), picture: ground('print workshop'), tag: w('Công ty', 'Company'), minutes: 3, by: 'Zoe Okafor', photo: face('designer'), date: w('21 thg 12', '21 Dec'), unread: true, onOpen: nothing }, {
  empty: { picture: undefined }, longText: { title: LONG_NAME, lead: `${LONG_NAME}. ${LONG_NAME}. ${LONG_NAME}`, by: LONG_PERSON }, huge: { minutes: 9_999 }, zero: { minutes: 0, unread: false, picture: undefined, lead: undefined }, manyItems: { picture: undefined, scene: 'plan' }, rtl: { title: RTL_NAME, lead: RTL_NAME, by: RTL_NAME },
}) })

const figure = defineDemo<FigureCardProps>({ id: 'figure-card', Component: FigureCard, cases: () => around<FigureCardProps>({ title: w('Doanh thu', 'Total revenue'), value: formatMoney(48_231_000), icon: <Wallet />, change: { by: .201, text: w('so với tháng trước', 'on last month') }, onOpen: nothing }, {
  longText: { title: LONG_NAME, change: { by: .201, text: LONG_NAME } }, huge: { value: formatMoney(HUGE), change: { by: 48.2, text: w('so với tháng trước', 'on last month') } }, negative: { title: w('Tiền còn lại', 'Money left'), value: formatMoney(NEGATIVE), change: { by: -.42, text: w('so với tháng trước', 'on last month') } }, zero: { value: '0', change: { by: 0, text: w('như tháng trước', 'same as last month') } },
  manyItems: { title: w('Hàng trả lại', 'Returns'), value: '12', icon: <Package />, change: { by: -.18, better: 'down', text: w('so với tháng trước', 'on last month') } }, rtl: { title: RTL_NAME }, narrow: { change: undefined, note: w('Tính đến 14:30', 'As of 14:30') },
}) })

const rows = () => [
  { id: '1', who: 'Priya Nair', photo: face('lawyer'), title: 'Priya Nair', line: 'priya@harbourgoods.example', mark: { text: w('Đang dùng', 'Active'), tone: 'ok' as const }, onOpen: nothing }, { id: '2', who: 'Tom Ito', photo: face('driver'), title: 'Tom Ito', line: 'tom@pinehill.example', mark: { text: w('Đã nghỉ', 'Inactive') }, onOpen: nothing },
  { id: '3', who: 'Lucia Marin', title: 'Lucia Marin', line: 'lucia@northquay.example', mark: { text: w('Đang dùng', 'Active'), tone: 'ok' as const }, onOpen: nothing }, { id: '4', who: 'Sam Osei', title: 'Sam Osei', line: 'sam@quaystreet.example', mark: { text: w('Chờ duyệt', 'Waiting'), tone: 'warn' as const }, onOpen: nothing }, { id: '5', who: 'Zoe Okafor', title: 'Zoe Okafor', line: 'zoe@lanternbooks.example', mark: { text: w('Đang dùng', 'Active'), tone: 'ok' as const }, onOpen: nothing },
]
const list = defineDemo<ListCardProps>({ id: 'list-card', Component: ListCard, cases: () => around<ListCardProps>({ title: w('Khách mới', 'New customers'), rows: rows(), tool: { label: w('Chọn cột', 'Choose what shows'), icon: <Settings />, onPick: nothing }, foot: { label: w('Xem tất cả khách', 'See every customer'), href: '#customers' } }, {
  empty: { rows: [], status: undefined }, longText: { title: LONG_NAME, rows: [{ id: 'x', who: LONG_PERSON, title: LONG_PERSON, line: LONG_NAME, mark: { text: LONG_NAME, tone: 'info' } }] }, huge: { rows: [{ id: 'x', icon: <Receipt />, title: w('Đơn 1042', 'Order 1042'), line: w('Đã trả', 'Paid'), value: formatMoney(HUGE) }] }, negative: { rows: [{ id: 'x', icon: <Receipt />, title: w('Hoàn tiền', 'Refund'), value: formatMoney(NEGATIVE), mark: { text: w('Đã hoàn', 'Refunded'), tone: 'crit' } }] },
  zero: { rows: rows().slice(0, 1), foot: undefined, tool: undefined }, manyItems: { rows: many(10_000, (i) => ({ id: `c${i}`, who: `Khách ${i}`, title: `${w('Khách', 'Customer')} ${i + 1}` })) }, rtl: { rows: [{ id: 'x', who: RTL_NAME, title: RTL_NAME, line: RTL_NAME }] },
}) })

const bento = defineDemo<BentoCardProps>({ id: 'bento-card', Component: BentoCard, cases: () => around<BentoCardProps>({
  about: w('Quản lý đơn hàng', 'Orders'), title: w('Mọi đơn, từ lúc khách đặt đến lúc giao xong, ở một nơi.', 'Every order in one place, from the first call to the last box.'), window: w('Đơn hôm nay', 'Orders today'), peek: <ListCard title={w('Khách mới', 'New customers')} rows={rows()} />, href: '#orders',
}, {
  longText: { title: `${LONG_NAME}. ${LONG_NAME}`, about: LONG_NAME, window: LONG_NAME }, huge: { ground: 'colour', place: 'foot', window: undefined, peek: <FigureCard title={w('Doanh thu', 'Total revenue')} value={formatMoney(HUGE)} change={{ by: .2 }} /> }, negative: { ground: 'plain', peek: undefined }, zero: { ground: 'soft', about: undefined, href: undefined, window: undefined, peek: <WeekBars title={w('Đơn giao tuần này', 'Orders out this week')} bars={days([48, 62, 57, 81, 74, 39, 22])} current="d3" /> },
  manyItems: { peek: <ListCard title={w('Khách', 'Customers')} rows={many(10_000, (i) => ({ id: `c${i}`, title: `${w('Khách', 'Customer')} ${i + 1}` }))} /> }, rtl: { title: RTL_NAME },
}) })

const stops = () => [{ id: 'home', label: w('Hôm nay', 'Today'), icon: <House /> }, { id: 'orders', label: w('Đơn hàng', 'Orders'), icon: <Receipt />, badge: 3 }, { id: 'book', label: w('Đặt lịch', 'Bookings'), icon: <CalendarDays /> }, { id: 'people', label: w('Khách', 'Customers'), icon: <Users /> }, { id: 'stock', label: w('Kho', 'Stock'), icon: <Package /> }, { id: 'money', label: w('Tiền', 'Money'), icon: <Wallet /> }, { id: 'set', label: w('Cài đặt', 'Settings'), icon: <Settings /> }]
const dock = defineDemo<DockProps>({ id: 'dock', Component: Dock,
  Live: function Live({ base }) { const [current, setCurrent] = useState(base.current); return <Dock {...base} current={current} items={base.items.map((item) => ({ ...item, onPick: () => setCurrent(item.id) }))} /> },
  cases: () => around<DockProps>({ items: stops().map((item) => ({ ...item, onPick: nothing })), current: 'home' }, {
    longText: { items: stops().map((item) => ({ ...item, label: LONG_NAME, onPick: nothing })) }, huge: { items: stops().map((item) => ({ ...item, badge: 12_480, onPick: nothing })) }, zero: { items: stops().slice(0, 1).map((item) => ({ ...item, badge: 0, onPick: nothing })) }, negative: { grow: 1, current: null }, manyItems: { items: many(10_000, (i) => ({ id: `i${i}`, label: `${w('Mục', 'Place')} ${i + 1}`, icon: <Package />, onPick: nothing })), current: 'i9000' }, rtl: { items: stops().map((item) => ({ ...item, label: RTL_NAME, onPick: nothing })) },
  }) })

const notch = defineDemo<NotchFrameProps>({ id: 'notch-frame', Component: NotchFrame,
  Live: function Live({ base }) { const [current, setCurrent] = useState(base.current), [shown, setShown] = useState<string[]>(['goal'])
    return <NotchFrame {...base} current={current} places={base.places.map((place) => ({ ...place, onPick: () => setCurrent(place.id) }))} panels={base.panels?.map((panel) => ({ ...panel, open: shown.includes(panel.id), onToggle: () => setShown((now) => (now.includes(panel.id) ? now.filter((id) => id !== panel.id) : [...now, panel.id])) }))}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'flex-start' }}><FigureCard title={w('Doanh thu', 'Total revenue')} value={formatMoney(48_231_000)} icon={<Wallet />} change={{ by: .201, text: w('so với tháng trước', 'on last month') }} />{shown.includes('goal') ? <WeekBars title={w('Đơn giao tuần này', 'Orders out this week')} bars={days([48, 62, 57, 81, 74, 39, 22])} current="d3" /> : null}{shown.includes('chat') ? <ListCard title={w('Trò chuyện', 'Chat')} rows={rows().slice(0, 3)} /> : null}</div>
    </NotchFrame> },
  cases: () => around<NotchFrameProps>({
    size: 'box', brand: { name: w('Tiệm hoa Bến Nghé', 'Quay Street Flowers'), href: '#home' }, current: 'home', places: stops().slice(0, 5).map((place) => ({ ...place, onPick: nothing })), panels: [{ id: 'goal', label: w('Mục tiêu tuần', 'This week\'s goal'), icon: <Target />, open: true, onToggle: nothing }, { id: 'chat', label: w('Trò chuyện', 'Chat'), icon: <MessageCircle />, open: false, onToggle: nothing, badge: 2 }], end: <AccountMenu person={{ name: 'Hana Le', photo: face('florist') }} onSignOut={nothing} />,
    children: <FigureCard title={w('Doanh thu', 'Total revenue')} value={formatMoney(48_231_000)} icon={<Wallet />} change={{ by: .201, text: w('so với tháng trước', 'on last month') }} />,
  }, {
    longText: { brand: { name: LONG_NAME }, places: stops().slice(0, 4).map((place) => ({ ...place, label: LONG_NAME, onPick: nothing })) }, huge: { places: stops().slice(0, 5).map((place) => ({ ...place, badge: 99_999, onPick: nothing })) }, negative: { panels: undefined, end: undefined }, zero: { places: [], current: null, panels: undefined }, manyItems: { places: many(10_000, (i) => ({ id: `n${i}`, label: `${w('Mục', 'Place')} ${i + 1}`, onPick: nothing })), current: 'n3' }, rtl: { brand: { name: RTL_NAME } },
  }) })
const thumb = defineDemo<ThumbBarProps>({ id: 'thumb-bar', Component: ThumbBar,
  Live: function Live({ base }) { const [current, setCurrent] = useState(base.current); return <ThumbBar {...base} current={current} places={base.places.map((place) => ({ ...place, onPick: () => setCurrent(place.id) }))} /> },
  cases: () => around<ThumbBarProps>({
    places: stops().slice(0, 7).map((place, i) => ({ ...place, badge: i === 1 ? 4 : undefined, onPick: nothing })), current: 'home', panels: [{ id: 'chat', label: w('Trò chuyện', 'Chat'), icon: <MessageCircle />, open: false, onToggle: nothing, badge: 2 }],
  }, {
    longText: { places: stops().slice(0, 6).map((place) => ({ ...place, label: LONG_NAME, onPick: nothing })) }, huge: { places: stops().slice(0, 5).map((place) => ({ ...place, badge: 99_999, onPick: nothing })) }, negative: { current: null }, zero: { places: [], current: null, panels: undefined }, manyItems: { places: many(10_000, (i) => ({ id: `n${i}`, label: `${w('Mục', 'Place')} ${i + 1}`, onPick: nothing })), current: 'n3' }, rtl: { places: stops().slice(0, 4).map((place) => ({ ...place, label: RTL_NAME, onPick: nothing })) },
  }) })
export const LOVED_DEMOS: BankDemo<any>[] = [account, count, repeat, week, standing, balance, start, aims, news, figure, list, bento, dock, notch, thumb]
