// origin: siso build. The places of a workspace in groups, each with what it is for in a line: the wall of blocks in Settings and the round through every page say the same.
import { GATHERED_GROUPS, gatheredLine } from './gather-said.ts'
import type { Lang, MenuGroup } from './kind.ts'

const NAMES = {
  en: { day: 'Every day', keep: 'What you keep', sell: 'Customers', shelf: 'Goods', purse: 'Money', push: 'Getting known', team: 'The team', self: 'Runs by itself', more: 'More' },
  vi: { day: 'Hằng ngày', keep: 'Những gì bạn lưu', sell: 'Khách hàng', shelf: 'Hàng hoá', purse: 'Tiền', push: 'Quảng bá', team: 'Cả nhóm', self: 'Tự chạy', more: 'Khác' },
} satisfies Record<Lang, Record<MenuGroup | 'more', string>>
const LINES: Record<Lang, Record<string, string>> = {
  en: { cash: 'Every bit of money, in and out', home: 'What matters today', day: 'What to do, in order', tables: 'All you keep count of', calls: 'Whom to ring today', xin: 'Lines to ask to sell', shop: 'Your goods, for sale on the web', posts: 'Write posts and see the week', adverts: 'What to change today, and why', words: 'Words for what you sell, in batches', yes: 'What waits for a yes', people: 'Who works here, who leads', talk: 'Rooms and messages', company: 'Every department at a glance', agents: 'Helpers that do jobs', paper: 'The news of yesterday', story: 'Your day as a short film', dept: 'One department: its people, work and numbers', problems: 'What people reported, and where it stands', begin: 'Set the app up for a kind of business', print: 'Orders, invoices and quotes, ready for the printer', settings: 'Name, look, pages, roles and connections' },
  vi: { cash: 'Mọi khoản thu và chi', home: 'Việc quan trọng hôm nay', day: 'Việc cần làm, theo thứ tự', tables: 'Mọi thứ cần theo dõi', calls: 'Hôm nay gọi cho ai', xin: 'Các dòng để xin bán', shop: 'Bán hàng của bạn trên web', posts: 'Viết bài và xem cả tuần', adverts: 'Hôm nay nên sửa gì, vì sao', words: 'Mô tả sản phẩm, viết theo đợt', yes: 'Việc chờ bạn duyệt', people: 'Ai làm ở đây, ai phụ trách', talk: 'Phòng và tin nhắn', company: 'Xem toàn bộ các phòng ban', agents: 'Trợ lý làm việc thay bạn', paper: 'Tin của hôm qua', story: 'Một ngày thành phim ngắn', dept: 'Một phòng ban: người, việc và con số', problems: 'Mọi người báo gì, đã xử lý đến đâu', begin: 'Cài ứng dụng theo loại hình kinh doanh', print: 'Đơn hàng, hoá đơn, báo giá, sẵn sàng để in', settings: 'Tên, giao diện, các trang, vai trò và kết nối' },
}
export const groupName = (group: MenuGroup | 'more', lang: Lang) => NAMES[lang][group]
/** What a place is for, in a line. */
export const placeLine = (id: string, lang: Lang): string => LINES[lang][id] ?? gatheredLine(id, lang) ?? ''
export const WALL: [group: MenuGroup, places: string[]][] = ([
  ['day', ['home', 'day']],
  ['keep', ['tables']],
  ['sell', ['shop', 'calls', 'xin']],
  ['shelf', ['words']],
  ['purse', ['cash', 'yes']],
  ['push', ['posts', 'adverts']],
  ['team', ['company', 'people', 'talk']],
  ['self', ['agents', 'paper', 'story']],
] as const).map(([group, ids]) => [group, [...ids, ...GATHERED_GROUPS[group]]])
