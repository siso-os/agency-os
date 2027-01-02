import { words } from '../base/words.ts'

const en = {
  title: 'Buy for this sale', search: 'Find a product', choose: 'Choose a supplier line', order: 'Record supplier order',
  recent: 'Just now', per: 'Price per {unit}', total: 'Sale total', arrival: 'Expected', outstanding: 'Awaiting delivery',
  open: 'Open sale for payment or delivery', another: 'Buy for another sale', review: 'Send to owner for approval',
  pending: 'Waiting for owner approval', approved: 'Approved by owner', declined: 'Declined by owner',
  reviewChanged: 'The supplier price or item changed. Ask the owner again.', compare: 'Agreed price · Supplier cost · Profit',
  empty: 'No current supplier stock. Try another product.',
  changed: 'This choice has expired or changed. Choose again from the updated list.',
  denied: 'You cannot buy for this sale.', missing: 'Check the customer, quantity and agreed price.',
  duplicate: 'Already ordered for this sale.', waiting: 'Waiting for approval.',
  recorded: 'Supplier order recorded', check: 'Check price', valid: 'Price accepted',
  checked: 'Updated {n} min ago', left: '{n} available', ask: 'Ask again', fresh: 'Propose a product',
  ordered: 'Ordered from the supplier for order', isOrdered: 'Ordered from the supplier', isHere: 'The goods are here',
  arrived: 'Goods received for order', part: 'Part received for order', cancelled: 'Order cancelled. Still due from the supplier',
  short: 'Only {n} left. Enter a smaller quantity or choose another line.', soldOut: 'None left at this supplier. Choose another line.',
  pendingAsk: 'The owner has not answered yet. You can order once they approve.', declinedAsk: 'The owner said no to this price. Change it on the quote, then send it again.',
  ahead: 'The quote changed after it was sent. Send the new version first.', customerChanged: 'The customer changed. Ask the owner again.', toQuote: 'Open quote',
  calledOff: 'The shop called off the supplier purchase for order', productRefused: 'The owner said no to the new product for order', newSale: 'New sale',
  refused: 'Sale refused', loading: 'Checking supplier stock…', failed: 'Could not load supplier stock.',
  pickManual: 'Pick a supplier manually', pickOffer: 'Pick from supplier stock', manualSupplier: 'Supplier', manualHint: 'Find any supplier', manualNone: 'No supplier matches', manualProduct: 'Product', manualProductHint: 'Find any product', manualProductNone: 'No product matches', noBuyPrice: 'No buying price yet',
}
const vi: typeof en = {
  title: 'Mua để bán', search: 'Tìm sản phẩm', choose: 'Chọn dòng hàng của nhà cung cấp', order: 'Ghi nhận đã đặt hàng',
  recent: 'Vừa xong', per: 'Giá một {unit}', total: 'Tổng đơn hàng', arrival: 'Dự kiến', outstanding: 'Chờ giao hàng',
  open: 'Mở đơn để thu tiền hoặc giao hàng', another: 'Mua cho đơn khác', review: 'Gửi chủ duyệt',
  pending: 'Chờ chủ duyệt', approved: 'Chủ đã duyệt', declined: 'Chủ đã từ chối',
  reviewChanged: 'Giá hoặc mặt hàng của nhà cung cấp đã thay đổi. Hãy gửi chủ duyệt lại.', compare: 'Giá chốt · Giá vốn · Lãi',
  empty: 'Nhà cung cấp hiện không có hàng. Hãy chọn sản phẩm khác.',
  changed: 'Lựa chọn đã hết hạn hoặc có thay đổi. Hãy chọn lại từ danh sách đã cập nhật.',
  denied: 'Bạn không thể đặt hàng cho đơn này.', missing: 'Kiểm tra khách hàng, số lượng và giá chốt.',
  duplicate: 'Đã đặt hàng cho đơn này.', waiting: 'Đang chờ duyệt.',
  recorded: 'Đã ghi nhận đơn đặt hàng', check: 'Kiểm tra giá', valid: 'Giá hợp lệ',
  checked: 'Cập nhật {n} phút trước', left: 'Còn {n}', ask: 'Hỏi lại', fresh: 'Đề xuất sản phẩm mới',
  ordered: 'Đã đặt nhà cung cấp cho đơn', isOrdered: 'Đã đặt nhà cung cấp', isHere: 'Hàng đã về',
  arrived: 'Đã nhận hàng cho đơn', part: 'Đã nhận một phần hàng cho đơn', cancelled: 'Đơn đã huỷ. Hàng vẫn đang chờ nhà cung cấp giao',
  short: 'Chỉ còn {n}. Hãy giảm số lượng hoặc chọn dòng khác.', soldOut: 'Nhà cung cấp này đã hết hàng. Hãy chọn dòng khác.',
  pendingAsk: 'Chủ chưa trả lời. Bạn đặt hàng được khi chủ duyệt.', declinedAsk: 'Chủ đã từ chối giá này. Hãy sửa giá trong báo giá rồi gửi lại.',
  ahead: 'Báo giá đã sửa sau khi gửi. Hãy gửi phiên bản mới trước.', customerChanged: 'Khách hàng đã thay đổi. Hãy gửi chủ duyệt lại.', toQuote: 'Mở báo giá',
  calledOff: 'Cửa hàng đã huỷ đơn mua cho đơn', productRefused: 'Chủ không duyệt sản phẩm mới cho đơn', newSale: 'Đơn mới',
  refused: 'Từ chối bán', loading: 'Đang kiểm tra hàng…', failed: 'Không tải được hàng của nhà cung cấp.',
  pickManual: 'Chọn nhà cung cấp bằng tay', pickOffer: 'Chọn từ bảng nhà cung cấp', manualSupplier: 'Nhà cung cấp', manualHint: 'Tìm bất kỳ nhà cung cấp nào', manualNone: 'Không có nhà cung cấp khớp', manualProduct: 'Sản phẩm', manualProductHint: 'Tìm bất kỳ sản phẩm nào', manualProductNone: 'Không có sản phẩm khớp', noBuyPrice: 'Chưa có giá nhập',
}
export const supplierWords = (lang: string) => lang === 'vi' ? vi : en
export const useSupplierWords = words(en, vi)
export type SupplierTerms = { id: string; source: string; cost: number; price: number; profit: number }[]
export interface OfferChoice {
  colour?: string
  id: string
  manual?: true
  row?: string
  name: string
  unit?: string
  due?: string
  left?: number
  /** They have it in one of its colours: ask whether it is this one. */
  ask?: true
  read: number
  supplier?: string
  costCents?: number
}
