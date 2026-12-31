// origin: siso build. A change somebody made without a connection, in words they know: what it was made to, what they wrote and how it stands now.
import type { Box } from '../base/box.ts'
import { hrefOf, itemName, type On } from '../base/href.ts'
import { sum } from '../base/money-say.ts'
import type { Bill, Change, Order, Payment, Row } from '../base/model.ts'
import { sumOf } from '../base/order-sum.ts'
import { resolveWords } from '../base/words.ts'
import { made } from './kept.ts'

/** What they left of each thing, once, however often they changed it. */
export const latest = (step: Change[], most = 8): Change[] => [...new Map(step.map((one) => [`${one.of}/${one.item}`, one])).values()].slice(0, most)
export type Said = { title: string; /** It is not there any more. */ gone?: true; parts: { name: string; yours: string; now: string }[]; href?: string }
/** What the parts of a thing that is no row are called: those that people change by hand. A part that is not here is said to be another part, never by its name in the code. */
const NAMES = {
  en: { yes: 'Yes', no: 'No', other: 'Another part', name: 'Name', title: 'Title', line: 'Line under the name', head: 'Lines on papers', foot: 'Line at the foot', phone: 'Phone', email: 'Email', address: 'Address', note: 'Note', about: 'About', role: 'Work', words: 'Text', text: 'Text', body: 'Text', state: 'State', due: 'Due', from: 'From', until: 'Until', amount: 'Amount', price: 'Price', tax: 'Tax', lines: 'Lines', currency: 'Currency', payto: 'Account to pay into', holder: 'Account holder', number: 'Number', bank: 'Bank', board: 'Weekly board', places: 'Pages', fields: 'Columns', views: 'Views' },
  vi: { yes: 'Có', no: 'Không', other: 'Phần khác', name: 'Tên', title: 'Tiêu đề', line: 'Dòng dưới tên', head: 'Dòng trên giấy tờ', foot: 'Dòng cuối trang', phone: 'Điện thoại', email: 'Email', address: 'Địa chỉ', note: 'Ghi chú', about: 'Giới thiệu', role: 'Công việc', words: 'Nội dung', text: 'Nội dung', body: 'Nội dung', state: 'Tình trạng', due: 'Hạn', from: 'Từ', until: 'Đến', amount: 'Số tiền', price: 'Giá', tax: 'Thuế', lines: 'Các dòng', currency: 'Tiền tệ', payto: 'Tài khoản nhận tiền', holder: 'Chủ tài khoản', number: 'Số', bank: 'Ngân hàng', board: 'Bảng tuần', places: 'Các trang', fields: 'Các cột', views: 'Các cách xem' },
}
type Names = Record<string, string>
const plain = (one: unknown, t: Names): string => (one === undefined || one === null || one === '' ? '–' : typeof one === 'boolean' ? t[one ? 'yes' : 'no']! : Array.isArray(one) ? String(one.length) : typeof one === 'object' ? '…' : String(one)).slice(0, 140)
const thing = (one: unknown): one is Record<string, unknown> => !!one && typeof one === 'object' && !Array.isArray(one)
/** When and by whom follows every change: it is not one of theirs. */
const TOLD = ['at', 'by', 'edited']
/** The parts that differ, however deep they stand in a thing, each by the names on the way to it that people know. */
function leaves(t: Names, was: unknown, mine: unknown, here: unknown, way: string[] = [], out: Said['parts'] = []): typeof out {
  const at = (one: unknown, key: string) => (thing(one) ? one[key] : undefined)
  if (thing(mine)) { for (const key of new Set([...Object.keys(mine), ...(thing(was) ? Object.keys(was) : [])])) if (out.length < 6 && !TOLD.includes(key) && JSON.stringify(at(was, key)) !== JSON.stringify(mine[key])) leaves(t, at(was, key), mine[key], at(here, key), t[key] ? [...way, t[key]] : way, out) }
  else out.push({ name: way.join(': ') || t.other!, yours: plain(mine, t), now: plain(here, t) })
  return out
}
/** What they changed, by the names people know: the columns of a table, or what the thing is called. */
export function saidOf(box: Box, { of, item, was, now }: Change, thing: string): Said {
  const here = box.one(of, item), any = (now ?? was ?? {}) as { title?: string; name?: string; number?: string }, title = itemName(box)(of, item) || any.title || any.name || any.number || thing, href = here ? hrefOf(box, { of, id: item } as On) : '', more = { ...(href ? { href } : {}), ...(here ? {} : { gone: true as const }) }
  const t: Names = resolveWords(NAMES, box.one('house', 'house')?.lang ?? 'en')
  if (of !== 'row') return { title, parts: leaves(t, was, now, here), ...more }
  const mine = now as Row | null, before = was as Row | null, there = here as Row | undefined, fields = box.one('table', (mine ?? before)?.table)?.fields ?? []
  return { title, ...more, parts: fields.filter((one) => JSON.stringify(before?.values?.[one.id]) !== JSON.stringify(mine?.values?.[one.id])).slice(0, 6).map((one) => ({ name: one.name, yours: plain(mine?.values?.[one.id], t), now: plain(there?.values[one.id], t) })) }
}

/** What follows from a paper by itself: nobody typed it. */
const FOLLOWS = ['trip', 'notice']
const all = (order: Order) => { try { return sum(sumOf(order).all, order.currency) } catch { return '' } }
/** What somebody typed in a step that was refused, as they would know it again: a paper by its customer, its lines and its sum. `fresh`: it was new, so nothing of it stands anywhere else. */
export function typedIn(box: Box, { step }: { step: Change[] }, thing: string): { things: (Said & { fresh?: true })[]; /** Where what it was typed on can be opened. */ href?: string; /** Where its new order will be. */ paper: string; /** What it was typed on is gone: it cannot be tried again. */ lost: boolean } {
  const vi = (box.one('house', 'house')?.lang ?? 'en') === 'vi', fresh = new Map(made(step).map((one) => [`${one.of}/${one.item}`, one])), some = latest(step, 50).map((one) => fresh.get(`${one.of}/${one.item}`) ?? one), typed = some.filter((one) => !FOLLOWS.includes(one.of)), told = (typed.length ? typed : some).slice(0, 8)
  const things = told.map((one) => {
    const said = saidOf(box, one, thing), now = one.now
    // Changed more than once in the step: every part of it that they touched, as they left it.
    if (one.was) return { ...said, parts: [...new Map(step.filter((each) => each.of === one.of && each.item === one.item).flatMap((each) => saidOf(box, each, thing).parts).map((each) => [each.name, each])).values()] }
    const { gone: _, ...rest } = said, part = (name: string, yours: string | undefined) => (yours ? [{ name, yours: yours.slice(0, 200), now: '' }] : [])
    if (one.of === 'payment') { const paid = now as Payment, on = box.one('order', paid.order) ?? box.one('bill', paid.bill); return { ...rest, fresh: true as const, title: on ? `${on.number} · ${on.who}` : vi ? 'Khoản đã trả' : 'Payment', parts: part(vi ? 'Số tiền' : 'Amount', sum(paid.amount, paid.currency)) } }
    if (one.of === 'order' || one.of === 'bill') { const paper = now as Order | Bill; return { ...rest, fresh: true as const, title: paper.number || thing, parts: [...part(vi ? 'Khách hàng' : 'Customer', paper.who), ...part(vi ? 'Các dòng' : 'Lines', paper.lines.map((line) => `${line.count} × ${line.words}`).join(', ')), ...(one.of === 'order' ? part(vi ? 'Tổng cộng' : 'Total', all(paper as Order)) : [])] } }
    return { ...rest, fresh: true as const, parts: said.parts.filter((each) => each.yours !== '–' && each.name !== NAMES[vi ? 'vi' : 'en'].other) }
  })
  const on = told.map((one) => { const paid = one.of === 'payment' ? one.now as Payment | null : null; return hrefFor(box, paid?.order ? { of: 'order', id: paid.order } : paid?.bill ? { of: 'bill', id: paid.bill } : { of: one.of, id: one.item }) }).find(Boolean), order = told.find((one) => one.of === 'order')
  // What nobody would know by a name (a note of the app to itself) is not worth a line beside what they typed.
  const known = things.filter((one) => one.title !== thing || one.parts.length)
  return { things: known.length ? known : things, ...(on ? { href: on } : {}), paper: order ? hrefOf(box, { of: 'order', id: order.item } as On) : '', lost: step.every((one) => !!one.was && !box.one(one.of, one.item)) }
}
const hrefFor = (box: Box, on: { of: Change['of']; id: string }) => (box.one(on.of, on.id) ? hrefOf(box, on as On) : '')
