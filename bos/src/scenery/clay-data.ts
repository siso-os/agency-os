// origin: siso build
// Metadata and URL builder for the brand-tinted soft-3D clay spot illustrations hosted outside the app bundle.

export type ClaySpotName =
  | 'filing-cabinet'
  | 'headset-calendar'
  | 'org-chart'
  | 'vault-shield'
  | 'mic-bubble'
  | 'recorder'
  | 'server-stack'
  | 'ledger-coins'
  | 'memory-orb'
  | 'control-desk'
  | 'recap-phone'
  | 'globe-coins'
  | 'trophy-ladder'
  | 'toolkit-box'
  | 'window-stack'
  | 'check-lab'
  | 'voice-mic'
  | 'calendar-hourglass'
  | 'castle-moat'
  | 'speech-bubbles'
  | 'checklist-board'
  | 'megaphone'
  | 'star-folder'
  | 'wallet-coins'
  | 'desk-calendar'
  | 'alarm-clock'
  | 'order-bag'
  | 'shopfront'
  | 'message-phone'
  | 'parcel'
  | 'report-bars'
  | 'location-pin'
  | 'first-key'
  | 'invitation'
  | 'gift'
  | 'star-medal'
  | 'coffee-break'
  | 'home'
  | 'magnifier'
  | 'life-ring'
  | 'gear'
  | 'product-tag'
  | 'empty-tray'
  | 'team'
  | 'flag'
  | 'trophy-cup'
  | 'flame'
  | 'rising-sun'
  | 'rest-moon'
  | 'rocket'
  | 'handshake'
  | 'five-stars'
  | 'target'
  | 'headset'
  | 'stacked-books'
  | 'laurel'

export interface ClaySpotMeta {
  readonly name: ClaySpotName
  readonly family: 'brand' | 'gold'
  readonly label: { readonly en: string; readonly vi: string }
  readonly place: string
}

/** Names that have no picture of their own: each is drawn with the nearest one, so an app that uses it does not break.
 * They are not in CLAY_SPOTS, so a gallery shows every picture once. */
export const CLAY_ALIASES = {
  'castle-moat': 'vault-shield',
  'check-lab': 'magnifier',
  'globe-coins': 'report-bars',
  'memory-orb': 'control-desk',
  'mic-bubble': 'voice-mic',
  'org-chart': 'team',
  'recorder': 'checklist-board',
  'trophy-ladder': 'trophy-cup',
} as const satisfies Partial<Record<ClaySpotName, ClaySpotName>>

export const CLAY_SPOTS: readonly ClaySpotMeta[] = [
  { name: 'filing-cabinet', family: 'brand', label: { en: 'Filing cabinet with folders', vi: 'Tủ hồ sơ có tệp' }, place: 'customers / records' },
  { name: 'headset-calendar', family: 'brand', label: { en: 'Headset and desk calendar', vi: 'Tai nghe và lịch để bàn' }, place: 'calls / bookings' },
  { name: 'vault-shield', family: 'brand', label: { en: 'Locked folder with shield', vi: 'Thư mục khóa kèm khiên' }, place: 'access / security' },
  { name: 'server-stack', family: 'brand', label: { en: 'Stacked server units', vi: 'Tháp máy chủ' }, place: 'apps / systems' },
  { name: 'ledger-coins', family: 'brand', label: { en: 'Open ledger with coins', vi: 'Sổ cái mở kèm đồng xu' }, place: 'books / accounting' },
  { name: 'control-desk', family: 'brand', label: { en: 'Tile control desk', vi: 'Bàn điều khiển ô lưới' }, place: 'home / dispatch' },
  { name: 'recap-phone', family: 'brand', label: { en: 'Phone with summary card', vi: 'Điện thoại kèm thẻ tóm tắt' }, place: 'today / daily recap' },
  { name: 'toolkit-box', family: 'brand', label: { en: 'Open toolbox of blocks', vi: 'Hộp công cụ chứa khối' }, place: 'settings / modules' },
  { name: 'window-stack', family: 'brand', label: { en: 'Stacked workspace windows', vi: 'Cửa sổ làm việc xếp lớp' }, place: 'boards / team' },
  { name: 'voice-mic', family: 'brand', label: { en: 'Studio microphone with wave', vi: 'Micrô phòng thu kèm sóng âm' }, place: 'inbox / voice notes' },
  { name: 'calendar-hourglass', family: 'brand', label: { en: 'Calendar and hourglass', vi: 'Lịch và đồng hồ cát' }, place: 'rota / weekly report' },
  { name: 'speech-bubbles', family: 'gold', label: { en: 'Two speech bubbles', vi: 'Hai bong bóng trò chuyện' }, place: 'talk / messages' },
  { name: 'checklist-board', family: 'gold', label: { en: 'Clipboard with checkmarks', vi: 'Bảng kẹp có dấu tích' }, place: 'day / tasks' },
  { name: 'megaphone', family: 'gold', label: { en: 'Megaphone with sparkles', vi: 'Loa cầm tay kèm tia sáng' }, place: 'marketing / outreach' },
  { name: 'star-folder', family: 'gold', label: { en: 'Folder with star seal', vi: 'Thư mục gắn sao' }, place: 'files / starred' },
  { name: 'wallet-coins', family: 'gold', label: { en: 'Wallet with coins', vi: 'Ví kèm đồng xu' }, place: 'money / pay' },
  { name: 'desk-calendar', family: 'brand', label: { en: 'Standing desk calendar', vi: 'Lịch để bàn' }, place: 'calendar / first date' },
  { name: 'alarm-clock', family: 'brand', label: { en: 'Twin bell alarm clock', vi: 'Đồng hồ báo thức' }, place: 'bookings / reminders' },
  { name: 'order-bag', family: 'brand', label: { en: 'Sealed order bag', vi: 'Túi hàng đã niêm phong' }, place: 'orders / first sale' },
  { name: 'shopfront', family: 'brand', label: { en: 'Shop with striped awning', vi: 'Cửa hàng có mái hiên sọc' }, place: 'shop / open for business' },
  { name: 'message-phone', family: 'brand', label: { en: 'Phone with a message', vi: 'Điện thoại có tin nhắn' }, place: 'customers / first contact' },
  { name: 'parcel', family: 'brand', label: { en: 'Taped parcel', vi: 'Kiện hàng dán băng keo' }, place: 'products / shipping' },
  { name: 'report-bars', family: 'brand', label: { en: 'Three rising columns', vi: 'Ba cột tăng dần' }, place: 'reports / no data' },
  { name: 'location-pin', family: 'brand', label: { en: 'Location marker', vi: 'Ghim vị trí' }, place: 'locations / set up a branch' },
  { name: 'first-key', family: 'brand', label: { en: 'Key with a round handle', vi: 'Chìa khóa có tay cầm tròn' }, place: 'first run / sign in' },
  { name: 'invitation', family: 'brand', label: { en: 'Invitation in an envelope', vi: 'Thiệp mời trong phong bì' }, place: 'invite a teammate / no invitations' },
  { name: 'gift', family: 'brand', label: { en: 'Present with a bow', vi: 'Hộp quà thắt nơ' }, place: 'rewards / welcome' },
  { name: 'star-medal', family: 'brand', label: { en: 'Medal with a raised star', vi: 'Huy chương ngôi sao nổi' }, place: 'wins / first milestone' },
  { name: 'coffee-break', family: 'brand', label: { en: 'Cup with a sleeve', vi: 'Cốc có đai bọc' }, place: 'all caught up / break' },
  { name: 'home', family: 'brand', label: { en: 'House with a pitched roof', vi: 'Nhà mái dốc' }, place: 'home / welcome' },
  { name: 'magnifier', family: 'brand', label: { en: 'Magnifying glass', vi: 'Kính lúp' }, place: 'search / no matches' },
  { name: 'life-ring', family: 'brand', label: { en: 'Life ring', vi: 'Phao cứu sinh' }, place: 'help / support' },
  { name: 'gear', family: 'brand', label: { en: 'Rounded gear', vi: 'Bánh răng bo tròn' }, place: 'settings / set up' },
  { name: 'product-tag', family: 'brand', label: { en: 'Product tag', vi: 'Thẻ sản phẩm' }, place: 'products / no inventory' },
  { name: 'empty-tray', family: 'brand', label: { en: 'Empty mail tray', vi: 'Khay thư trống' }, place: 'inbox / nothing waiting' },
  { name: 'team', family: 'brand', label: { en: 'Two people', vi: 'Hai người' }, place: 'people / add a teammate' },
  { name: 'flag', family: 'brand', label: { en: 'Flag on a pole', vi: 'Cờ trên cột' }, place: 'goals / finish' },
  { name: 'trophy-cup', family: 'brand', label: { en: 'Trophy cup', vi: 'Cúp chiến thắng' }, place: 'wins / personal best' },
  { name: 'flame', family: 'brand', label: { en: 'Streak flame', vi: 'Ngọn lửa chuỗi thành tích' }, place: 'wins / streak' },
  { name: 'rising-sun', family: 'brand', label: { en: 'Rising sun', vi: 'Mặt trời mọc' }, place: 'first in / morning' },
  { name: 'rest-moon', family: 'brand', label: { en: 'Crescent and stars', vi: 'Trăng khuyết và sao' }, place: 'rest / day complete' },
  { name: 'rocket', family: 'brand', label: { en: 'Rocket lifting off', vi: 'Tên lửa cất cánh' }, place: 'first run / launch' },
  { name: 'handshake', family: 'brand', label: { en: 'Handshake', vi: 'Bắt tay' }, place: 'wins / first deal' },
  { name: 'five-stars', family: 'brand', label: { en: 'Five stars', vi: 'Năm ngôi sao' }, place: 'wins / top review' },
  { name: 'target', family: 'brand', label: { en: 'Arrow in a target', vi: 'Mũi tên trúng đích' }, place: 'wins / goal met' },
  { name: 'headset', family: 'brand', label: { en: 'Support headset', vi: 'Tai nghe hỗ trợ' }, place: 'help / no calls' },
  { name: 'stacked-books', family: 'brand', label: { en: 'Stack of books', vi: 'Chồng sách' }, place: 'guides / empty library' },
  { name: 'laurel', family: 'brand', label: { en: 'Laurel wreath', vi: 'Vòng nguyệt quế' }, place: 'wins / recognition' },
] as const

export const CLAY_NAMES: readonly ClaySpotName[] = CLAY_SPOTS.map((s) => s.name)
const drawn = Object.fromEntries(CLAY_SPOTS.map((s) => [s.name, s])) as Record<ClaySpotName, ClaySpotMeta>
export const CLAY_BY_NAME: Readonly<Record<ClaySpotName, ClaySpotMeta>> = {
  ...drawn,
  ...Object.fromEntries(Object.entries(CLAY_ALIASES).map(([name, of]) => [name, { ...drawn[of], name }])),
}

export const isClaySpot = (value: string): value is ClaySpotName =>
  Object.hasOwn(CLAY_BY_NAME, value)
