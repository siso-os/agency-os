// Historical source recorded in partner.jsonl. Reference for the statutory parents (Circular 99, Appendix II):
// https://amis.misa.vn/24791/tai-khoan-ke-toan/
// Existing books can have more detail than the public chart. In particular 711 and 632 have no
// mandated suffixes here. A house can replace any posting number or caption in ledger.own.
import type { Listed } from './accounts.ts'

const incomeDetails: Listed = {
  till: ['7111', 'Drawers and rounding', 'Chênh lệch quỹ và làm tròn'],
  parted: ['7112', 'Assets sold, gain or loss', 'Lãi lỗ thanh lý tài sản'],
  more: ['7118', 'Other income', 'Thu nhập khác'],
}

export const ACCOUNTS_VN: Listed = {
  cash: ['1111', 'Cash', 'Tiền mặt'],
  bank: ['1121', 'Bank', 'Tiền gửi ngân hàng'],
  customers: ['131', 'Receivable from customers', 'Phải thu của khách hàng'],
  taxIn: ['1331', 'Input VAT', 'Thuế GTGT được khấu trừ'],
  receivable: ['1388', 'Other receivables', 'Phải thu khác'],
  unshelved: ['151', 'Goods on their way', 'Hàng mua đang đi đường'],
  stock: ['1561', 'Goods', 'Hàng hoá'],
  things: ['2111', 'Fixed assets', 'Tài sản cố định hữu hình'],
  worn: ['2141', 'Depreciation', 'Hao mòn tài sản cố định'],
  prepaid: ['242', 'Prepaid expenses', 'Chi phí trả trước'],
  suppliers: ['331', 'Payable to suppliers', 'Phải trả cho người bán'],
  tax: ['33311', 'Output VAT', 'Thuế GTGT đầu ra'],
  payOwed: ['3341', 'Payable to employees', 'Phải trả người lao động'],
  suspense: ['3388', 'Other payables', 'Phải trả, phải nộp khác'],
  loan: ['3411', 'Loans', 'Các khoản đi vay'],
  capital: ['4111', 'Owner’s capital', 'Vốn góp của chủ sở hữu'],
  owner: ['4118', 'Owner, in and out', 'Vốn khác của chủ sở hữu'],
  sales: ['5111', 'Sales of goods', 'Doanh thu bán hàng hoá'],
  back: ['5212', 'Sales returns', 'Hàng bán bị trả lại'],
  goods: ['632', 'Cost of goods sold', 'Giá vốn hàng bán'],
  lost: ['6328', 'Missing, broken or used', 'Hao hụt, mất mát hàng tồn kho'],
  't:selling': ['6417', 'Selling', 'Chi phí bán hàng'],
  't:people': ['6421', 'Staff', 'Chi phí nhân viên quản lý'],
  't:running': ['6423', 'Office', 'Chi phí đồ dùng văn phòng'],
  wear: ['6424', 'Depreciation', 'Chi phí khấu hao tài sản cố định'],
  't:place': ['6427', 'Premises and services', 'Chi phí dịch vụ mua ngoài'],
  't:road': ['6428', 'Travel and other cash costs', 'Chi phí bằng tiền khác'],
  ...incomeDetails,
  't:loose': ['811', 'Other costs', 'Chi phí khác'],
}
