// origin: siso build. One task per stop.
import { words } from '../base/words.ts'

export const TOLD = {
  en: {
    home: 'See what needs your attention today.', day: 'Check off your tasks as you finish them.',
    yes: 'Review requests waiting for your approval.', numbers: 'See how the business is doing.', people: 'Find a teammate and their contact details.',
    till: 'Ring up a sale and take payment.', money: 'See what is on its way to you.', buying: 'Track deliveries from suppliers.',
    inbox: 'Read and reply to customer messages.', orders: 'Open an order to see what happens next.', customers: 'Open a customer’s order history.',
    calls: 'See who to call today and why.', flow: 'Move work to its next stage.', files: 'Find a file someone shared.',
    calendar: 'See what today holds.', talk: 'Send a message to your team.', ways: 'Read the guides assigned to you.', daily: 'Send your end-of-day report.',
    goods: 'Look up a product and its price.', stock: 'Check how many are left in stock.', cash: 'See what came in and what went out.',
    debts: 'Check which payments are overdue.', shop: 'See what customers can buy online.', paper: 'Catch up on what changed overnight.',
    docs: 'Find a team document.', tables: 'Look up a record in a table.', training: 'Continue your next lesson.', agents: 'See what your assistants are working on.',
  },
  vi: {
    home: 'Xem việc cần xử lý hôm nay.', day: 'Đánh dấu từng việc đã làm xong.',
    yes: 'Xem các yêu cầu đang chờ bạn duyệt.', numbers: 'Xem tình hình kinh doanh.', people: 'Tìm thông tin liên hệ của đồng nghiệp.',
    till: 'Tính tiền và thu tiền của khách.', money: 'Xem số tiền sắp thu về.', buying: 'Theo dõi hàng về từ nhà cung cấp.',
    inbox: 'Đọc và trả lời tin nhắn của khách.', orders: 'Mở đơn hàng để xem bước tiếp theo.', customers: 'Xem các đơn hàng của khách.',
    calls: 'Xem hôm nay cần gọi ai và vì sao.', flow: 'Chuyển việc sang bước tiếp theo.', files: 'Tìm tệp đồng nghiệp đã chia sẻ.',
    calendar: 'Xem lịch hôm nay.', talk: 'Nhắn tin cho đồng nghiệp.', ways: 'Đọc hướng dẫn được giao.', daily: 'Gửi báo cáo cuối ngày.',
    goods: 'Tra tên và giá sản phẩm.', stock: 'Kiểm tra số lượng còn trong kho.', cash: 'Xem các khoản thu chi.',
    debts: 'Xem các khoản đã quá hạn.', shop: 'Xem các mặt hàng đang bán trên mạng.', paper: 'Đọc tin mới từ hôm qua.',
    docs: 'Tìm tài liệu của nhóm.', tables: 'Tra cứu dữ liệu trong bảng.', training: 'Học tiếp bài đang dở.', agents: 'Xem trợ lý đang làm gì.',
  },
}
export const useTold = words(TOLD.en, TOLD.vi)
export const useT = words({ back: 'Back', next: 'Next', done: 'Done', skip: 'Skip', start: 'Take a tour', again: 'Start over', resume: 'Resume tour', every: 'Walk through every page' }, { back: 'Quay lại', next: 'Tiếp', done: 'Xong', skip: 'Bỏ qua', start: 'Xem hướng dẫn', again: 'Xem từ đầu', resume: 'Xem tiếp', every: 'Xem lần lượt từng trang' })

export const useEmpty = words(
  { money: 'Create your first invoice here.', orders: 'Start your first order here.', inbox: 'Try a customer conversation on your phone.', goods: 'Choose the table that holds your products.', people: 'Invite a teammate to join you.', yes: 'Requests that need your approval appear here.' },
  { money: 'Tạo hoá đơn đầu tiên ở đây.', orders: 'Tạo đơn hàng đầu tiên ở đây.', inbox: 'Thử nhắn tin như khách trên điện thoại.', goods: 'Chọn bảng chứa sản phẩm của bạn.', people: 'Mời đồng nghiệp tham gia.', yes: 'Yêu cầu cần bạn duyệt sẽ hiện ở đây.' },
)
