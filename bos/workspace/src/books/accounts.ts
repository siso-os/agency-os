// origin: a partner's rules, taken over and set on the box. The accounts a business keeps, as a list it can change. What the books write is written to a word
// ("bank", "sales", "c:rent"), and the number and the name are looked up when somebody reads it: another number changes no entry. Pure.
import type { House, Lang } from '../base/model.ts'
import type { World } from '../base/line.ts'
import { costsOf } from '../profit/costs.ts'
import { ACCOUNTS_VN } from './accounts-vn.ts'

/** What it is: something we have, something we owe, what is the owner's, what came in as earned, what was spent. */
export type Sort = 'has' | 'owes' | 'own' | 'earns' | 'costs'
export interface Account { key: string; no: string; name: string; sort: Sort; /** The house changed it. */ changed?: true }
export type Listed = Record<string, readonly [no: string, en: string, vi: string]>
/** The words the books write to. `t:` is one of the large costs (`profit/costs.ts`). */
export const SORTS: Record<string, Sort> = {
  cash: 'has', bank: 'has', customers: 'has', receivable: 'has', stock: 'has', unshelved: 'has', taxIn: 'has', prepaid: 'has', things: 'has', worn: 'has', suppliers: 'owes', tax: 'owes', payOwed: 'owes', loan: 'owes', suspense: 'owes', capital: 'own', owner: 'own',
  sales: 'earns', back: 'earns', more: 'earns', till: 'earns', parted: 'earns', goods: 'costs', lost: 'costs', wear: 'costs', 't:people': 'costs', 't:place': 'costs', 't:selling': 'costs', 't:running': 'costs', 't:road': 'costs', 't:loose': 'costs',
}
export const GENERAL: Listed = {
  cash: ['1000', 'Cash', 'Tiền mặt'], bank: ['1100', 'Bank', 'Tiền gửi ngân hàng'], customers: ['1200', 'Customers', 'Khách hàng'], receivable: ['1250', 'Other receivables', 'Phải thu khác'], stock: ['1300', 'Stock', 'Hàng trong kho'], unshelved: ['1350', 'Bought, not on a shelf', 'Đã mua, chưa nhập kho'], taxIn: ['1400', 'Tax to get back', 'Thuế được khấu trừ'], prepaid: ['1450', 'Costs paid ahead', 'Chi phí trả trước'],
  things: ['1500', 'Things owned', 'Tài sản cố định'], worn: ['1590', 'Worn off', 'Hao mòn tài sản'], suppliers: ['2000', 'Suppliers', 'Nhà cung cấp'], tax: ['2100', 'Tax on sales', 'Thuế trong tiền bán'], payOwed: ['2200', 'Pay owed', 'Lương phải trả'], loan: ['2300', 'Loans', 'Vay'], suspense: ['2900', 'Not sorted yet', 'Chưa xếp loại'],
  capital: ['3000', 'There at the start', 'Vốn ban đầu'], owner: ['3100', 'Owner, in and out', 'Chủ góp và rút'], sales: ['4000', 'Sales', 'Doanh thu bán hàng'], back: ['4100', 'Came back', 'Hàng bán bị trả lại'], more: ['4800', 'Other income', 'Thu nhập khác'], till: ['4900', 'Drawers and rounding', 'Lệch két và làm tròn'], parted: ['4950', 'Things sold, gain or loss', 'Lãi lỗ bán tài sản'],
  goods: ['5000', 'What the goods cost', 'Giá vốn hàng bán'], lost: ['5100', 'Missing, broken or used', 'Thiếu, hỏng hoặc đã dùng'], 't:people': ['6000', 'People', 'Con người'], 't:place': ['6100', 'Premises', 'Mặt bằng'], 't:selling': ['6200', 'Selling', 'Bán hàng và quảng cáo'], 't:running': ['6300', 'Running the office', 'Điều hành'], 't:road': ['6400', 'Travel and food', 'Đi lại và ăn uống'], wear: ['6500', 'Wear of things owned', 'Khấu hao'], 't:loose': ['6900', 'Other costs', 'Chi phí khác'],
}
export const LISTS = { general: GENERAL, vn: ACCOUNTS_VN } as const
/** One the house added itself begins with this. */
export const OWN = 'x:'
/** What somebody typed in is no name to keep in an entry: every cost that is not sorted is one. */
export const costKey = (id: string) => (id.startsWith('~') ? 'c:~' : `c:${id}`)

export interface Accounts { all: Account[]; of: (key: string) => Account; /** By its number: two words with one number are one account to whoever reads. */ no: (no: string) => Account | undefined }
export function accountsOf(here: Pick<World, 'all' | 'one'>): Accounts {
  const house = here.one('house', 'house'), lang: Lang = house?.lang ?? 'en', said = house?.ledger ?? ({} as NonNullable<House['ledger']>), list: Listed = LISTS[said.list ?? 'general'], costs = costsOf(here), own = said.own ?? {}, by = new Map<string, Account>()
  for (const [key, sort] of Object.entries(SORTS)) { const [no, en, vi] = list[key]!, mine = own[key]; by.set(key, { key, no: mine?.no?.trim() || no, name: mine?.name?.trim() || (lang === 'vi' ? vi : en), sort, ...(mine ? { changed: true as const } : {}) }) }
  for (const [key, one] of Object.entries(own)) if (key.startsWith(OWN) && one.no) by.set(key, { key, no: one.no, name: one.name?.trim() || one.no, sort: 'costs', changed: true })
  const seen = new Map<string, Account>(), of = (key: string): Account => {
    const there = by.get(key) ?? seen.get(key); if (there) return there
    // A cost stands where the house sorts it today; `~` is one nobody sorted.
    const id = key.slice(2), top = id === '~' ? 'loose' : costs.of(costs.name(id), '9999-12-31').top, found = by.get(said.costs?.[id] ?? '') ?? by.get(`t:${top}`) ?? by.get('t:loose')!
    seen.set(key, found); return found
  }
  const all = [...by.values()].sort((a, z) => (a.no < z.no ? -1 : a.no > z.no ? 1 : a.key < z.key ? -1 : 1))
  return { all, of, no: (no) => all.find((one) => one.no === no) }
}
export type Wrong = 'no' | 'name' | 'twice'
/** A number is letters and digits, and stands for one thing. */
export function wrongAccount(accounts: Accounts, said: { key: string; no: string; name: string }): Wrong | undefined { const no = said.no.trim(); return !/^[\w.-]{1,16}$/.test(no) ? 'no' : !said.name.trim() ? 'name' : accounts.all.some((one) => one.key !== said.key && one.no === no) ? 'twice' : undefined }
