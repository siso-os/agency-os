import { Button } from '@siso-blocks/bos/ui'
import { go, words } from '../base/words.ts'

export const useBatchWords = words({
  title: 'Price batches', goods: 'Products', channel: 'Channel', paste: 'Paste prices', amount: 'Amount', percent: 'Percent',
  how: 'Change by', lines: 'Product code and price, one per line', why: 'Reason', look: 'Preview', apply: 'Apply',
  history: 'Recent batches', undo: 'Undo batch', back: 'Undone', held: 'Held back', same: 'Unchanged', selected: 'Products in view',
  allow: 'Confirm large changes. Floors still apply.', moved: 'Prices changed. Preview again.', many: 'Limit of 2,000 prices',
  unknown: 'Unknown code or channel', twice: 'Duplicate code. Fix before applying.', may: 'No permission', none: 'Missing price',
  unread: 'Unread lines', conflict: 'This batch can no longer be reversed safely.', all: 'All products',
}, {
  title: 'Đổi giá theo đợt', goods: 'Sản phẩm', channel: 'Kênh', paste: 'Dán giá', amount: 'Số tiền', percent: 'Phần trăm',
  how: 'Cách đổi', lines: 'Mã sản phẩm và giá, mỗi dòng một sản phẩm', why: 'Lý do', look: 'Xem trước', apply: 'Áp dụng',
  history: 'Các đợt gần đây', undo: 'Hoàn tác cả đợt', back: 'Đã hoàn tác', held: 'Tạm giữ', same: 'Không đổi', selected: 'Sản phẩm đang xem',
  allow: 'Xác nhận thay đổi lớn. Vẫn áp dụng giá sàn.', moved: 'Giá đã đổi. Xem trước lại.', many: 'Tối đa 2.000 giá',
  unknown: 'Không tìm thấy mã hoặc kênh', twice: 'Mã trùng. Sửa trước khi áp dụng.', may: 'Không có quyền', none: 'Thiếu giá',
  unread: 'Dòng không đọc được', conflict: 'Không thể hoàn tác an toàn đợt này.', all: 'Tất cả sản phẩm',
})
export function BatchLink() {
  const t = useBatchWords()
  return <Button size="sm" variant="outline" onClick={() => go('goods', 'batches')}>{t.title}</Button>
}
