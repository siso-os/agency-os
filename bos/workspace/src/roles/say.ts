// origin: siso build. A role in a few sentences, for somebody who never set one up: what it sees, what of that is only its own, what it does not see.
import type { Box } from '../base/box.ts'
import type { Lot, Role, Table } from '../base/model.ts'
import { PART_NAMES } from './refused.ts'
import { columnIn, isAmount } from './rights.ts'
import { lotOf, PARTS, tableLot } from './things.ts'

const MOST = 5
export const joined = (some: string[], vi: boolean, word = vi ? 'và' : 'and') => { const all = some.length > MOST ? [...some.slice(0, MOST - 1), vi ? `${some.length - MOST + 1} mục khác` : `${some.length - MOST + 1} more`] : some; return all.length > 1 ? `${all.slice(0, -1).join(', ')} ${word} ${all.at(-1)}` : (all[0] ?? '') }
/** How much of a thing may be done: nothing, put in, changed, or taken away as well. */
export const DOING = ['read', 'add', 'change', 'drop'] as const
export type Doing_ = (typeof DOING)[number]
export const doingOf = (lot: Lot): Doing_ => (lot.drop ? 'drop' : lot.change ? 'change' : lot.add ? 'add' : 'read')
export const withDoing = <T extends Lot>(lot: T, doing: Doing_): T => { const { add: _add, change: _change, drop: _drop, ...left } = lot; return { ...left, ...(doing === 'read' ? {} : { add: true }), ...(doing === 'change' || doing === 'drop' ? { change: true } : {}), ...(doing === 'drop' ? { drop: true } : {}) } as T }
/** The columns of a table this role does not see, by what it says itself. */
export const hiddenOf = (role: Role, table: Table) => table.fields.filter((one) => columnIn(tableLot(role, table.id), one) === 'hidden')

export function roleSays(box: Pick<Box, 'all'>, role: Role, lang: 'en' | 'vi'): string[] {
  const vi = lang === 'vi', n = vi ? 1 : 0, tables = [...box.all('table')].sort((a, z) => a.order - z.order), of = (sees: Lot['sees']) => [...tables.filter((one) => tableLot(role, one.id).sees === sees).map((one) => one.name), ...PARTS.filter((part) => part !== 'hours' && !((part === 'wages' || part === 'docs') && sees === 'own') && lotOf(role, part).sees === sees).map((part) => PART_NAMES[part]![n])]
  const all = of('all'), own = of('own'), shown = tables.filter((one) => tableLot(role, one.id).sees !== 'none'), amounts = shown.filter((one) => one.fields.some(isAmount)), blind = shown.flatMap((one) => { const hidden = hiddenOf(role, one); return hidden.length ? [{ table: one, hidden }] : [] }), noMoney = amounts.length > 0 && amounts.every((one) => one.fields.filter(isAmount).every((field) => hiddenOf(role, one).includes(field)))
  const others = blind.map(({ table, hidden }) => ({ table, names: hidden.filter((one) => !noMoney || !isAmount(one)).map((one) => one.name) })).filter((one) => one.names.length), out: string[] = []
  out.push(all.length ? (vi ? `${role.name} xem được ${joined(all, vi)}.` : `${role.name} sees ${joined(all, vi)}.`) : own.length || lotOf(role, 'docs').sees === 'own' ? '' : vi ? `${role.name} chưa xem được gì.` : `${role.name} sees nothing yet.`)
  // Whoever makes the role is told what it leaves out: a table nothing is said about is never opened by a guess.
  const left = role.rest && role.rest.sees !== 'none' ? [] : tables.filter((one) => !shown.includes(one)).map((one) => one.name)
  if (left.length && role.opens.includes('tables')) out.push(vi ? `Không mở được bảng ${joined(left, vi, 'hoặc')}.` : `It does not open the ${left.length > 1 ? 'tables' : 'table'} ${joined(left, vi, 'or')}.`)
  if (own.length) out.push(vi ? `Với ${joined(own, vi)}, chỉ xem được phần của mình.` : `Of ${joined(own, vi)} it sees only its own.`)
  if (lotOf(role, 'docs').sees === 'own') out.push(vi ? 'Về tài liệu, chỉ xem được những gì được chia sẻ.' : 'Of the docs it sees only those shared with it.')
  if (noMoney) out.push(vi ? 'Không xem được các khoản tiền trong bảng.' : 'It does not see what things cost.')
  if (others.length) { const names = [...new Set(others.flatMap((one) => one.names))]; out.push(vi ? `Không xem được cột ${joined(names, vi, 'hoặc')}.` : `It does not see the ${names.length > 1 ? 'columns' : 'column'} ${joined(names, vi, 'or')}.`) }
  if (lotOf(role, 'wages').sees === 'none') out.push(vi ? 'Không xem được lương của ai.' : 'It sees nobody’s wages.')
  if (lotOf(role, 'wages').sees === 'own') out.push(vi ? 'Chỉ xem được lương của cấp dưới.' : 'It sees the wages of the people under it.')
  if (lotOf(role, 'orders').change && role.onOrders === 'hands') out.push(vi ? 'Với đơn hàng, chỉ được giao hàng.' : 'Of an order it may only say that it is ready and hand it over.')
  if (lotOf(role, 'orders').change && role.onOrders === 'keeps') out.push(vi ? 'Không được huỷ đơn.' : 'It does not call an order off.')
  if (lotOf(role, 'bills').change && role.keepsAccounts) out.push(vi ? 'Không sửa được số và số dư đầu của tài khoản ngân hàng.' : 'It does not change the number or opening sum of a bank account.')
  if (role.noSaleBuys) out.push(vi ? 'Không xác nhận phiếu mua viết cho một đơn đã bán.' : 'It does not confirm what is bought for a sale.')
  if (role.cuts) out.push(vi ? 'Được đổi giá và giảm giá tại quầy.' : 'It may change prices and take something off at the counter.')
  if (role.gives) out.push(vi ? 'Được giao vai trò cho cấp dưới của mình.' : 'It may give roles to the people under it.')
  if (role.apps) out.push(vi ? 'Được làm việc từ ứng dụng AI của mình.' : 'It may work here from an AI app of its own.')
  return out.filter(Boolean)
}
