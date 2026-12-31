// origin: workspace. The names of the choices, shared between the queue and Home.
import { words } from '../base/words.ts'
import type { Question } from './choices.ts'

export const useWords = words({
  list: 'List', rows: 'Rows', tiles: 'Cards', expand: 'Open', tickets: 'Tickets', timeline: 'Timeline', view: 'View', orders: 'Orders', pin: 'Pin to Home', keep: 'Keep on Home', remove: 'Unpin',
  only: 'Only you see this. It updates with Orders.', pickups: 'Open pickups today before', queue: 'Current filters', due: 'Due', missing: 'Missing a day or time',
  todo: 'To do', owe: 'Owed', all: 'All orders', off: 'Cancelled', search: 'Search', web: 'Web', confirm: 'Confirm', make: 'Make', hand: 'Hand over', spare: 'Refund',
  arrange: 'Arrange', cards: 'Cards of Home', menu: 'Menu', besides: 'Pins, order and defaults', needs: 'Needs you', day: 'My day', pages: 'Recent pages', done: 'Done', up: 'Move up', down: 'Move down',
  today: 'Today', now: 'Now', select: 'Select orders', before: 'Pickups before', noPickups: 'None before {time} today', phone: 'Phone', desk: 'Desktop', reset: 'Reset', resetAll: 'Reset all my choices',
  personal: 'Your changes', defaults: 'Set a default', everyone: 'Everybody', apply: 'Use this for', shared: 'Default saved', private: 'Personal changes still win. This shares your filters and search words.',
  mode: 'Appearance', spacing: 'Spacing',
  fallback: 'A saved choice is unavailable. Using the plain view.', safe: 'Safe view. Your choices are paused.', choose: 'Select order', untimed: 'No time yet',
  blocked: 'You can’t see this queue.', none: 'No orders match yet.', more: 'Show more',
}, {
  list: 'Danh sách', rows: 'Dòng', tiles: 'Thẻ', expand: 'Mở', tickets: 'Phiếu', timeline: 'Theo giờ', view: 'Kiểu xem', orders: 'Đơn hàng', pin: 'Ghim vào trang chủ', keep: 'Giữ ở trang chủ', remove: 'Bỏ ghim',
  only: 'Chỉ bạn thấy. Tự cập nhật theo đơn hàng.', pickups: 'Đơn chưa xong, lấy hôm nay trước', queue: 'Bộ lọc hiện tại', due: 'Đến hạn', missing: 'Thiếu ngày hoặc giờ',
  todo: 'Cần làm', owe: 'Còn nợ', all: 'Tất cả đơn', off: 'Đã huỷ', search: 'Tìm kiếm', web: 'Trên mạng', confirm: 'Xác nhận', make: 'Chuẩn bị', hand: 'Giao', spare: 'Hoàn tiền',
  arrange: 'Sắp xếp', cards: 'Thẻ trên Trang chủ', menu: 'Các mục', besides: 'Mục ghim, thứ tự và mặc định', needs: 'Cần bạn', day: 'Ngày của tôi', pages: 'Trang gần đây', done: 'Xong', up: 'Đưa lên', down: 'Đưa xuống',
  today: 'Hôm nay', now: 'Bây giờ', select: 'Chọn đơn hàng', before: 'Đơn lấy trước', noPickups: 'Hôm nay không có đơn trước {time}', phone: 'Điện thoại', desk: 'Máy tính', reset: 'Đặt lại', resetAll: 'Đặt lại mọi tùy chọn của tôi',
  personal: 'Thay đổi của bạn', defaults: 'Đặt mặc định', everyone: 'Mọi người', apply: 'Áp dụng cho', shared: 'Đã lưu mặc định', private: 'Tùy chọn cá nhân vẫn được ưu tiên. Bộ lọc và từ tìm kiếm của bạn sẽ được chia sẻ.',
  mode: 'Giao diện', spacing: 'Độ thoáng',
  fallback: 'Một tùy chọn đã lưu không còn dùng được. Đang dùng dạng cơ bản.', safe: 'Chế độ an toàn. Tùy chọn của bạn tạm dừng.', choose: 'Chọn đơn', untimed: 'Chưa có giờ',
  blocked: 'Bạn không có quyền xem danh sách này.', none: 'Chưa có đơn phù hợp.', more: 'Xem thêm',
})
export function title(t: ReturnType<typeof useWords>, rule: Question) {
  return [rule.before && `${t.before} ${rule.before}`, rule.heap ? t[rule.heap] : rule.before && (rule.show === 'all' || rule.show === 'todo') ? '' : t[rule.show], rule.q].filter(Boolean).join(' · ')
}
