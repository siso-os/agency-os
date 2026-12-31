import { words } from '../base/words.ts'
import type { Preview } from './region.ts'

export const useLayoutWords = words({
  layout: 'Statement layout', other: 'Detect columns', file: 'Choose a single CSV, XLS or XLSX statement.',
  header: 'Check the layout and column names.', size: 'The file is too large.', rows: 'Check the number of transactions.',
  reference: 'Missing or invalid transaction ID.', amount: 'Use one whole amount in either debit or credit.',
  duplicate: 'This transaction ID is repeated or has changed.', date: 'Check the date.', row: 'Row',
  refused: 'The statement could not be saved. Check the account and try again.',
}, {
  layout: 'Mẫu sao kê', other: 'Tự nhận diện cột', file: 'Chọn một tệp sao kê CSV, XLS hoặc XLSX.',
  header: 'Kiểm tra mẫu sao kê và tên các cột.', size: 'Tệp quá lớn.', rows: 'Kiểm tra số lượng giao dịch.',
  reference: 'Thiếu mã giao dịch hoặc mã không hợp lệ.', amount: 'Chỉ nhập một số tiền nguyên ở cột ghi nợ hoặc ghi có.',
  duplicate: 'Mã giao dịch lặp lại hoặc đã thay đổi.', date: 'Kiểm tra ngày giao dịch.', row: 'Dòng',
  refused: 'Không lưu được sao kê. Hãy kiểm tra tài khoản và thử lại.',
})

export function LayoutErrors({ errors }: Pick<Preview, 'errors'>) {
  const t = useLayoutWords()
  return <div role="alert" className="ws-bank-warn max-h-48 overflow-auto">
    {errors.map(({ row, reason }, i) => <p key={i}>{row > 0 ? <b>{t.row} {row} · </b> : null}{t[reason]}</p>)}
  </div>
}
