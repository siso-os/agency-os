// origin: workspace. The bell's News controls.
import { words } from '../base/words.ts'

export const useNewsWords = words({
  news: 'News', urgent: 'Urgent', unread: 'Unread', all: 'All', later: 'Later', select: 'Select', clear: 'Cancel', choose: 'Select {what}',
  mark: 'Mark {n} as read', read: 'Mark as read', restore: 'Mark as unread', done: '{n} marked as read', back: 'Marked as unread',
  open: 'Open', seen: 'I’ve seen this', undo: 'Undo', undone: 'Undone', wait: 'Saving…', failed: 'Couldn’t save. Try again.', retry: 'Retry', changed: 'Changed on another device. Left as it is.',
  remind: 'Remind me', stop: 'Cancel reminder', due: 'Reminder', scheduled: 'Reminder set', cancelled: 'Reminder cancelled', hour: 'In an hour', evening: 'This evening', tomorrow: 'Tomorrow', monday: 'Monday',
  empty: 'No news yet.', emptyUnread: 'No unread news.', emptyLater: 'No reminders set.', offline: 'Offline', waiting: 'Waiting for a connection', partial: 'Some updates are unavailable.',
}, {
  news: 'Tin mới', urgent: 'Khẩn cấp', unread: 'Chưa đọc', all: 'Tất cả', later: 'Để sau', select: 'Chọn', clear: 'Huỷ', choose: 'Chọn {what}',
  mark: 'Đánh dấu đã đọc {n} tin', read: 'Đánh dấu đã đọc', restore: 'Đánh dấu chưa đọc', done: 'Đã đọc {n} tin', back: 'Đã đánh dấu chưa đọc',
  open: 'Mở', seen: 'Tôi đã xem', undo: 'Hoàn tác', undone: 'Đã hoàn tác', wait: 'Đang lưu…', failed: 'Không lưu được. Hãy thử lại.', retry: 'Thử lại', changed: 'Đã thay đổi trên thiết bị khác. Giữ nguyên.',
  remind: 'Nhắc tôi', stop: 'Huỷ lời nhắc', due: 'Lời nhắc', scheduled: 'Đã đặt lời nhắc', cancelled: 'Đã huỷ lời nhắc', hour: 'Một giờ nữa', evening: 'Tối nay', tomorrow: 'Ngày mai', monday: 'Thứ hai',
  empty: 'Chưa có tin nào.', emptyUnread: 'Không còn tin chưa đọc.', emptyLater: 'Chưa đặt lời nhắc.', offline: 'Ngoại tuyến', waiting: 'Đang chờ kết nối', partial: 'Chưa tải được một số tin.',
})
