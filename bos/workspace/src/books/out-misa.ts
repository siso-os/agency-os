// origin: a partner's export, taken over and set on the box. The files a Vietnamese accounting package takes in, built from the journal: one for each sort of paper,
// since it takes one sort at a time, with the names of the columns that its help pages give (looked up 2026-11-07; its own empty files are only for whoever has an
// account there, and it asks which column is which when it takes one in). What was put right later goes in as a general entry: its other papers know no minus. Pure.
import type { Accounts } from './accounts.ts'
import { whatOf, type Line } from './papers.ts'
import { xlsxOf, type Cell } from './xlsx.ts'
import type { Ask, Made } from './out.ts'

/** What goes from the one side to the other, line by line: a paper with more than two sides as several pairs. */
export function pairsOf(lines: readonly Line[]): { debit: string; credit: string; cents: number }[] {
  const debit = lines.filter(([, cents]) => cents > 0).map(([to, cents]) => ({ to, left: cents })), credit = lines.filter(([, cents]) => cents < 0).map(([to, cents]) => ({ to, left: -cents })), out: { debit: string; credit: string; cents: number }[] = []
  for (let n = 0, m = 0; n < debit.length && m < credit.length; ) { const one = debit[n]!, two = credit[m]!, cents = Math.min(one.left, two.left); out.push({ debit: one.to, credit: two.to, cents }); one.left -= cents; two.left -= cents; if (!one.left) n += 1; if (!two.left) m += 1 }
  return out
}
const DAYS = ['Ngày hạch toán (*)', 'Ngày chứng từ (*)', 'Số chứng từ (*)'], SIDES = ['TK Nợ (*)', 'TK Có (*)']
const FILES = {
  sales: { name: 'Bán hàng', head: [...DAYS, 'Diễn giải', 'Hình thức thanh toán', 'Kiêm phiếu xuất kho', 'Lập kèm hóa đơn', 'Mã hàng (*)', 'Tên hàng', ...SIDES, 'Số lượng', 'Đơn giá', 'Thành tiền', 'Tiền thuế GTGT', 'TK thuế GTGT'] },
  cashIn: { name: 'Phiếu thu', head: [...DAYS, 'Diễn giải', ...SIDES, 'Số tiền'] }, cashOut: { name: 'Phiếu chi', head: [...DAYS, 'Diễn giải', ...SIDES, 'Số tiền'] },
  bankIn: { name: 'Thu tiền gửi', head: [...DAYS, 'Diễn giải', ...SIDES, 'Số tiền'] }, bankOut: { name: 'Chi tiền gửi', head: [...DAYS, 'Diễn giải', ...SIDES, 'Số tiền'] },
  buys: { name: 'Mua hàng', head: [...DAYS, 'Diễn giải', 'Phương thức thanh toán', 'Kiêm phiếu nhập kho', 'Mã hàng (*)', 'Tên hàng', ...SIDES, 'Số lượng', 'Đơn giá', 'Thành tiền', 'Tiền thuế GTGT', 'TK thuế GTGT'] },
  rest: { name: 'Nghiệp vụ khác', head: [...DAYS, 'Diễn giải', 'Diễn giải (hạch toán)', ...SIDES, 'Số tiền'] },
} as const
type Sort = keyof typeof FILES
// MISA's Excel mapping and purchase receipt options:
// https://helpact.misa.vn/kb/lam-the-nao-khi-nhap-khau-chung-tu-mua-hang-tu-file-excel-vao-phan-mem-bao-loi-khong-hop-le/
// https://helpact.misa.vn/kb/lam-the-nao-khi-nhap-khau-chung-tu-ban-hang-tu-file-excel-vao-phan-mem-bao-loi-khong-hop-le/
// A journal has totals, not a product catalogue. Configure a summary item that exists in the destination.
// The legacy item and document switches below are workbook conventions, not MISA requirements.
interface SummaryItem { code: string; name: string }
declare module '../base/kind.ts' { interface HouseFields { misaItem?: SummaryItem } }
const trade = {
  sales: { debit: 'customers', credit: 'sales', vat: 'tax', direction: -1, switches: ['Không', 'Không'] },
  buys: { debit: 'stock', credit: 'suppliers', vat: 'taxIn', direction: 1, switches: ['Có'] },
}
const balance = (lines: readonly Line[], key: string) => lines.find(([account]) => account === key)?.[1] ?? 0

export function sortOf(paper: string, lines: readonly Line[], first: boolean): Sort {
  if (!first) return 'rest'
  const kind = whatOf(paper)
  const type = kind === 'bought' ? 'buys' : kind === 'sale' || kind === 'sold' ? 'sales' : undefined
  if (type) {
    const { debit, credit, vat, direction } = trade[type]
    if (lines.some(([key]) => key !== debit && key !== credit && key !== vat)) return 'rest'
    return balance(lines, debit) > 0 && balance(lines, credit) < 0 && direction * balance(lines, vat) >= 0 ? type : 'rest'
  }
  const cash = balance(lines, 'cash'), bank = balance(lines, 'bank')
  if (kind === 'open' && !(cash && bank)) return 'rest'
  if (cash) return cash > 0 ? 'cashIn' : 'cashOut'
  if (bank) return bank > 0 ? 'bankIn' : 'bankOut'
  return 'rest'
}
const dateCell = (iso: string) => iso.split('-').reverse().join('/')
export function misa({ entries, before, amount, about, at }: Ask, accounts: Accounts,
  item: SummaryItem = { code: 'HANGHOA', name: 'Hàng hoá, gộp theo chứng từ' }): Made[] {
  const rows = new Map<Sort, Cell[][]>(), posted = new Set(before)
  const numberOf = (key: string) => accounts.of(key).no
  entries.forEach(({ paper, day, own, lines, no }, index) => {
    const type = sortOf(paper, lines, !posted.has(paper))
    posted.add(paper)
    const target = rows.get(type) ?? []
    rows.set(type, target)
    const { words, name } = about(paper), serial = no ?? `${day}-${index + 1}`
    const dates = [dateCell(day), dateCell(own ?? day)]
    if (type === 'sales' || type === 'buys') {
      const { direction, switches, debit, credit, vat } = trade[type]
      const net = amount(direction * balance(lines, direction > 0 ? debit : credit))
      const tax = direction * balance(lines, vat)
      target.push([...dates, name || serial, words, 'Chưa thanh toán', ...switches, item.code, item.name,
        numberOf(debit), numberOf(credit), 1, net, net, tax ? amount(tax) : undefined, tax ? numberOf(vat) : undefined])
      return
    }
    for (const pair of pairsOf(lines)) {
      const left = accounts.of(pair.debit), right = accounts.of(pair.credit)
      const detail = type === 'rest' ? [left.name + ' / ' + right.name] : []
      target.push([...dates, serial, words, ...detail, left.no, right.no, amount(pair.cents)])
    }
  })
  const files: Made[] = []
  for (const key of Object.keys(FILES) as Sort[]) {
    const data = rows.get(key), { name, head } = FILES[key]
    if (data?.length) files.push({ name: name + '.xlsx', bytes: xlsxOf(name, head, data, at), rows: data })
  }
  return files
}
