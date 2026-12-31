// origin: siso build. What somebody may do, in words: one thing to a line, and what a change of roles gives and takes.
import type { Box } from '../base/box.ts'
import type { Lang } from '../base/model.ts'
import { words } from '../base/words.ts'
import type { Also, Right, Turn } from './really.ts'
import { PART_NAMES } from './refused.ts'
import { doingOf, joined } from './say.ts'

export const useW = words(
  { title: 'What {who} may do', mine: 'What you may do', owner: 'An owner sees everything and may change everything. No role takes that away.', none: 'Without a role: everything but what is only for owners and for whoever is above somebody.', by: 'Through {roles}.', line: 'This is what the server lets them do, worked out just now.', not: 'Not for them', notMine: 'Not for you', turn: 'Change the roles', of: 'Roles of {who}', close: 'Close', gains: 'They gain', loses: 'They lose', same: 'Nothing changes: they could do all of that already.', pick: 'Tick a role to see what it would change.', noRole: 'Without any role they see everything a colleague may see.', save: 'Change them', cancel: 'Leave it', saved: 'Changed', undo: 'Undo', first: 'There are no roles yet.', make: 'Make one', free: 'without a role', to: 'before: {was}', guest: 'A guest reads the pages shared with them and joins the talk they were asked into. Nothing else.', gone: 'This is only for the owners and for them.',
    twice: 'Worth a second look', twiceLine: 'Nothing is wrong yet. Each of these is easy to forget about.', money: 'Only “{role}” opens {what}', both: 'Sells, and keeps the money books as well', extra: 'adds nothing', extraOf: '“{roles}” adds nothing to the rest', quiet: 'Not a sign of them since {day}', never: 'Not a sign of them here so far', loose: '{n} have no role and see almost everything' },
  { title: '{who} được làm gì', mine: 'Bạn được làm gì', owner: 'Chủ xem được mọi thứ và được sửa mọi thứ. Không vai trò nào lấy đi quyền đó.', none: 'Không có vai trò: mọi thứ, trừ phần chỉ dành cho chủ và cấp trên của mỗi người.', by: 'Qua vai trò {roles}.', line: 'Đây là những gì máy chủ cho phép, vừa được tính lại.', not: 'Không dành cho họ', notMine: 'Không dành cho bạn', turn: 'Đổi vai trò', of: 'Vai trò của {who}', close: 'Đóng', gains: 'Được thêm', loses: 'Bị bớt', same: 'Không có gì đổi: họ đã làm được tất cả những việc đó.', pick: 'Chọn một vai trò để xem điều gì sẽ đổi.', noRole: 'Không có vai trò nào thì họ xem được mọi thứ như đồng nghiệp.', save: 'Đổi', cancel: 'Giữ nguyên', saved: 'Đã đổi', undo: 'Hoàn tác', first: 'Chưa có vai trò nào.', make: 'Tạo vai trò', free: 'không cần vai trò', to: 'trước đây: {was}', guest: 'Khách đọc các trang được chia sẻ và trò chuyện ở nơi được mời. Ngoài ra không có gì khác.', gone: 'Phần này chỉ dành cho chủ và chính họ.',
    twice: 'Nên xem lại', twiceLine: 'Chưa có gì sai. Đây là những chỗ dễ bị quên.', money: 'Chỉ “{role}” mở {what}', both: 'Vừa bán hàng, vừa giữ sổ tiền', extra: 'không thêm gì', extraOf: '“{roles}” không thêm quyền nào', quiet: 'Không thấy hoạt động từ {day}', never: 'Chưa thấy hoạt động ở đây', loose: '{n} người không có vai trò và xem được gần như mọi thứ' },
)
export const fill = (text: string, some: Record<string, string | number>) => text.replace(/\{(\w+)\}/g, (all, key: string) => String(some[key] ?? all))
const TWO = <T extends string>(all: Record<T, [string, string]>) => all
const ALSO = TWO<Also>({ costs: ['What goods cost', 'Giá vốn hàng hoá'], bank: ['The bank and the money books', 'Ngân hàng và sổ tiền'], cuts: ['Change a price at the till', 'Đổi giá tại quầy'], builds: ['Make tables and change their columns', 'Tạo bảng và sửa cột'], passes: ['Let an order through before the part ahead is paid', 'Cho đơn đi khi chưa nhận phần trả trước'], apps: ['Work here from their own AI app', 'Làm việc từ ứng dụng AI của mình'], gives: ['Give roles to the people under them', 'Giao vai trò cho cấp dưới'] })
const big = (word: string) => word.charAt(0).toUpperCase() + word.slice(1)
/** What the thing is called. A page that is not there any more has no name, and no line. */
export function nameOf(box: Pick<Box, 'one'>, right: Right, lang: Lang, pages: ReadonlyMap<string, string>): string | undefined {
  const n = lang === 'vi' ? 1 : 0
  return right.of === 'part' ? big(PART_NAMES[right.part]![n]) : right.of === 'table' ? box.one('table', right.table)?.name : right.of === 'also' ? ALSO[right.also][n] : pages.get(right.page)
}
const DOES = { read: ['only looks', 'chỉ xem'], add: ['adds', 'thêm'], change: ['adds and changes', 'thêm và sửa'], drop: ['adds, changes and takes away', 'thêm, sửa và xoá'] } as const
/** "Everything: adds and changes. Not: Cost". */
export function rightSays(box: Pick<Box, 'one'>, right: Right, lang: Lang): string {
  const vi = lang === 'vi', n = vi ? 1 : 0, close = right.of === 'part' && (right.part === 'owed' || right.part === 'bills' || right.part === 'wages' || right.part === 'hours')
  if (right.sees === 'none') return vi ? 'Không xem được' : 'Does not see it'
  if (right.of === 'also' || right.of === 'page') return vi ? 'Có' : 'Yes'
  const whose = right.sees === 'all' ? (vi ? 'Tất cả' : 'Everything') : right.of === 'part' && right.part === 'docs' ? (vi ? 'Những gì được chia sẻ' : 'What is shared with them') : close ? (vi ? 'Của mình và của người dưới quyền' : 'Their own, and of the people under them') : vi ? 'Phần của mình' : 'Only their own'
  // Hours are clocked and wages are set by rules of their own, whatever a role says.
  const does = close && right.sees !== 'all' && right.of === 'part' && right.part !== 'bills' ? '' : right.change && !right.add ? (vi ? ', được sửa' : ', and changes') : `, ${DOES[doingOf(right)][n]}`
  const cols = right.of === 'table' ? (box.one('table', right.table)?.fields ?? []) : [], named = (ids: string[]) => joined(ids.flatMap((id) => cols.find((one) => one.id === id)?.name ?? []), vi)
  return `${whose}${does}${right.hidden.length ? (vi ? `. Không xem: ${named(right.hidden)}` : `. Not: ${named(right.hidden)}`) : ''}${right.read.length && right.change ? (vi ? `. Chỉ xem: ${named(right.read)}` : `. Only looks at: ${named(right.read)}`) : ''}`
}
export const turnSays = (box: Pick<Box, 'one'>, { was, now }: Turn, lang: Lang) => ({ now: rightSays(box, now, lang), was: rightSays(box, was, lang) })
export const moneySays = (opens: ('bills' | 'wages' | 'costs')[], lang: Lang) => { const n = lang === 'vi' ? 1 : 0; return joined(opens.map((one) => ({ bills: ['the bills and the bank', 'hoá đơn và ngân hàng'], wages: ['the wages', 'lương'], costs: ['what things cost', 'giá vốn'] })[one][n]!), lang === 'vi') }
