import { words } from '../base/words.ts'
import type { Entry } from '../base/model.ts'
import { useSum } from './use-bank.ts'

const useReasons = words({
  unknown_code: 'Invoice missing, incomplete or in another currency', already_paid: 'An invoice is already paid',
  supplier_collected: 'The supplier collects this payment', mixed_customers: 'Invoices need the same customer',
  short: 'Short by', over: 'Over by', multiple_groups: 'More than one group of invoices',
}, {
  unknown_code: 'Thiếu hoá đơn, chưa hoàn tất hoặc khác loại tiền', already_paid: 'Có hoá đơn đã thanh toán',
  supplier_collected: 'Nhà cung cấp thu khoản này', mixed_customers: 'Các hoá đơn phải cùng khách hàng',
  short: 'Thiếu', over: 'Thừa', multiple_groups: 'Có nhiều nhóm hoá đơn',
})

export function RefReason({ entry }: { entry: Entry }) {
  const t = useReasons(), money = useSum()
  return entry.refIssue ? <p className="text-warn">{entry.namedRefs?.join(' + ')} · {t[entry.refIssue]}{entry.difference ? ' ' + money.plain(entry.difference, entry.account) : ''}</p> : null
}
