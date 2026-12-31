// origin: siso build. The starter's own few words. Everything a part says comes from the kit, in the same language.
const en = {
  today: 'Today', inbox: 'Inbox', money: 'Money', numbers: 'Numbers', team: 'Team', wins: 'Wins', helper: 'Helper', settings: 'Settings', work: 'Work', business: 'Business', you: 'You',
  morning: 'Good morning', afternoon: 'Good afternoon', evening: 'Good evening', late: 'late', yes: 'wait for your yes', dueToday: 'due today', soon: 'due this week', clear: 'Nothing is waiting for you.',
  waits: 'Waits for your yes', next: 'Needs you next', all: 'See all', day: 'Your day', list: 'List', board: 'Board', calendar: 'Calendar', customer: 'Customer', stage: 'Stage', due: 'Next date', withWho: 'With', value: 'Worth', code: 'Code', about: 'About',
  paid: 'Paid', owes: 'Owes', search: 'Search', moved: 'Moved to', approved: 'Approved', refused: 'Sent back', added: 'Added', save: 'Add it', cancel: 'Cancel', what: 'What it is', who: 'Who it is for', story: 'What has happened', payment: 'Payment', created: 'Written down', before: 'The two weeks before', now: 'These two weeks',
  inOut: 'Where the money goes', result: 'This month', income: 'Takings', costs: 'Costs', wages: 'Wages', rent: 'Rent and bills', left: 'Left over', board2: 'This month', thanks: 'Say thanks', look: 'Look', lookNote: 'Yours alone. Nobody else sees a change here.', ground: 'Background', plan: 'Plan', roles: 'Who may do what', signOut: 'Sign out', free: 'At my desk',
  bring: 'Who brings it in', year: 'The year', busiest: 'Busiest hours', where: 'Where it comes from', takings: 'Takings', ask: 'Ask about the business', send: 'Send', received: 'Request received', note: 'called and agreed the time', started: 'set this up', people: 'people', alerts: 'Tell me about', byEmail: 'By email', bySound: 'With a sound', newRow: 'New', nothing: 'Nothing here yet', team2: 'Everyone',
}
export type Words = typeof en
const vi: Words = {
  today: 'Hôm nay', inbox: 'Hộp việc', money: 'Tiền', numbers: 'Số liệu', team: 'Mọi người', wins: 'Thành quả', helper: 'Trợ lý', settings: 'Cài đặt', work: 'Công việc', business: 'Cửa hàng', you: 'Bạn',
  morning: 'Chào buổi sáng', afternoon: 'Chào buổi chiều', evening: 'Chào buổi tối', late: 'việc trễ', yes: 'chờ bạn duyệt', dueToday: 'đến hạn hôm nay', soon: 'đến hạn tuần này', clear: 'Không có gì chờ bạn.',
  waits: 'Chờ bạn duyệt', next: 'Việc cần làm tiếp', all: 'Xem tất cả', day: 'Ngày của bạn', list: 'Danh sách', board: 'Bảng', calendar: 'Lịch', customer: 'Khách', stage: 'Trạng thái', due: 'Ngày tới', withWho: 'Phụ trách', value: 'Giá trị', code: 'Mã', about: 'Thông tin',
  paid: 'Đã trả', owes: 'Còn nợ', search: 'Tìm kiếm', moved: 'Đã chuyển sang', approved: 'Đã duyệt', refused: 'Đã trả lại', added: 'Đã thêm', save: 'Thêm', cancel: 'Huỷ', what: 'Nội dung', who: 'Cho ai', story: 'Diễn biến', payment: 'Thanh toán', created: 'Ghi lại', before: 'Hai tuần trước đó', now: 'Hai tuần này',
  inOut: 'Tiền đi đâu', result: 'Tháng này', income: 'Doanh thu', costs: 'Chi phí', wages: 'Lương', rent: 'Mặt bằng, điện nước', left: 'Còn lại', board2: 'Tháng này', thanks: 'Cảm ơn', look: 'Giao diện', lookNote: 'Chỉ riêng bạn thấy.', ground: 'Hình nền', plan: 'Gói dùng', roles: 'Ai được làm gì', signOut: 'Đăng xuất', free: 'Đang ở bàn',
  bring: 'Ai mang về', year: 'Cả năm', busiest: 'Giờ đông khách', where: 'Tiền từ đâu', takings: 'Doanh thu', ask: 'Hỏi về cửa hàng', send: 'Gửi', received: 'Nhận yêu cầu', note: 'đã gọi và chốt giờ', started: 'đã tạo', people: 'người', alerts: 'Báo cho tôi', byEmail: 'Qua email', bySound: 'Có âm thanh', newRow: 'Thêm', nothing: 'Chưa có gì', team2: 'Tất cả',
}
export const WORDS: Record<'en' | 'vi', Words> = { en, vi }
