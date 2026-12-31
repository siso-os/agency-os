// origin: siso build. Short three-step screen guides shown in the "How to use" / "Cách dùng" sheet.
// Pages stay free of prose; whoever wants a reminder opens the sheet from the top bar.

export interface ScreenGuide {
  summary: string
  steps: readonly [string, string, string]
}

const EN: Record<string, ScreenGuide> = {
  home: {
    summary: 'Everything that needs attention right now, in one place.',
    steps: [
      'Check the waiting items at the top first and clear anything overdue.',
      'Open any headline figure or card to jump straight to that list.',
      'Use Search (Ctrl/⌘K) or the sidebar to move directly to a job.',
    ],
  },
  day: {
    summary: 'Your work for today, ordered by what is due first.',
    steps: [
      'Start from the top row: late and due-today jobs sit ahead of later ones.',
      'Click a row to open its detail sheet without losing your place.',
      'Use the top-right action button to record new work in one step.',
    ],
  },
  yes: {
    summary: 'Requests waiting for a decision from you.',
    steps: [
      'Pick a waiting request from the list to read who asked and what changes.',
      'Check the total and any warning badges before deciding.',
      'Approve or decline with a short reason so the requester knows what happened.',
    ],
  },
  till: {
    summary: 'Counter selling: scan or pick items, take payment, print or share the receipt.',
    steps: [
      'Scan a barcode or type a name/code in the search box to add items.',
      'Pick the customer if needed, then press Pay to choose cash, transfer, or card.',
      'Finish the sale to print or hand over the receipt and start the next customer.',
    ],
  },
  orders: {
    summary: 'Customer orders, next actions first.',
    steps: [
      'Filter by status or search by customer name, phone, or order number.',
      'Use the action button on a row to run its next step, or open the row for full details.',
      'Create a new order from chat, blank form, or supplier stock using the top-right buttons.',
    ],
  },
  chatorder: {
    summary: 'Turn a customer chat into a ready order without retyping.',
    steps: [
      'Paste the customer message or pick their name and products from the search box.',
      'Set how they pay and where it goes in the right-hand panel.',
      'Place the order or make a quote, then copy the summary straight back to the chat.',
    ],
  },
  customers: {
    summary: 'Every buyer, what they owe, and who needs a follow-up.',
    steps: [
      'Search by name, phone, or email, or press Owe now for open balances.',
      'Open a customer to see past orders, notes, and collect payment against oldest bills.',
      'Record calls and follow-ups so nobody slips through the cracks.',
    ],
  },
  goods: {
    summary: 'Your full catalogue: prices, codes, photos, and channel readiness.',
    steps: [
      'Search by product name or code, or filter by brand, category, and stock state.',
      'Click any product to edit details, prices, photos, or supplier links.',
      'Review waiting supplier prices before they ever change a live selling price.',
    ],
  },
  stock: {
    summary: 'What sits on your shelves, how long it has stayed, and what is running low.',
    steps: [
      'Switch tabs between In stock, Low, Dead stock, and All to focus the list.',
      'Click any item to inspect batches, shelf counts, or post a receipt correction.',
      'Use the aging bar at the top to spot slow or standing stock early.',
    ],
  },
  buying: {
    summary: 'Purchase orders to suppliers, receiving goods, and supplier balances.',
    steps: [
      'Open a draft or create a purchase order to order stock from a supplier.',
      'Receive delivered goods against the purchase to update shelf stock and costs.',
      'Track what is still owed or request a payment run from the cash book.',
    ],
  },
  debts: {
    summary: 'Open balances customers owe you, grouped by due date.',
    steps: [
      'Focus on overdue balances first using the status filter and search box.',
      'Open a debtor to collect payment or log a follow-up promise.',
      'Check receipts after recording so both sides stay reconciled.',
    ],
  },
  cash: {
    summary: 'Every movement of cash and bank money, with a running balance.',
    steps: [
      'Filter by Cash, Bank, or date range to trace money in and money out.',
      'Use Write in or out in the top bar for expenses or receipts without an invoice.',
      'Open any row to view its proof or post a reversing entry if something was wrong.',
    ],
  },
  bank: {
    summary: 'Match bank statement lines against sales, bills, and transfers.',
    steps: [
      'Import a statement or connect a bank feed to bring lines in automatically.',
      'Confirm suggested matches or assign unmatched lines to bills and orders.',
      'Review flagged exceptions before closing the month.',
    ],
  },
  marketing: {
    summary: 'Product descriptions, channel copy, and campaign links backed by real facts.',
    steps: [
      'Pick a product to inspect its recorded facts and channel drafts.',
      'Edit or generate channel copy, then verify every check passes before proposing.',
      'Approve clean drafts so web and marketplace pages stay accurate.',
    ],
  },
  people: {
    summary: 'Your team, roles, permissions, and work schedules.',
    steps: [
      'Open a teammate to review their role, access level, and active sessions.',
      'Invite new staff or adjust permissions from the top-right actions.',
      'Check offboarding checklists whenever someone leaves.',
    ],
  },
  inbox: {
    summary: 'Customer messages from every channel in one queue.',
    steps: [
      'Pick an unread conversation on the left to read the full thread.',
      'Reply directly or click Create order from chat to pull items into an order.',
      'Mark handled threads done so the queue only shows live work.',
    ],
  },
  calendar: {
    summary: 'Upcoming deliveries, callbacks, and scheduled team work.',
    steps: [
      'Switch between day, week, or list view to see what is booked.',
      'Click an event to inspect its linked order, customer, or task.',
      'Add a new booking or reminder from the top bar.',
    ],
  },
}

const VI: Record<string, ScreenGuide> = {
  home: {
    summary: 'Mọi việc cần xử lý ngay hôm nay, gom gọn trong một nơi.',
    steps: [
      'Xem trước các mục đang chờ ở trên cùng và xử lý việc quá hạn trước.',
      'Bấm vào số liệu hoặc thẻ bất kỳ để đi thẳng tới danh sách tương ứng.',
      'Dùng ô Tìm (Ctrl/⌘K) hoặc thanh bên để mở nhanh màn hình cần làm.',
    ],
  },
  day: {
    summary: 'Công việc trong ngày của bạn, xếp theo thứ tự cần làm trước.',
    steps: [
      'Bắt đầu từ dòng trên cùng: việc trễ hạn và đến hạn hôm nay luôn ở trước.',
      'Bấm vào một dòng để mở bảng chi tiết mà không rời khỏi danh sách.',
      'Dùng nút thao tác góc trên bên phải để ghi nhận việc mới ngay.',
    ],
  },
  yes: {
    summary: 'Các yêu cầu đang chờ bạn duyệt.',
    steps: [
      'Chọn một yêu cầu trong danh sách để xem ai gửi và thay đổi những gì.',
      'Kiểm tra số tiền và các nhãn cảnh báo trước khi quyết định.',
      'Bấm Duyệt hoặc Từ chối kèm lý do ngắn để người gửi biết kết quả.',
    ],
  },
  till: {
    summary: 'Bán tại quầy: quét món, thu tiền, ra phiếu.',
    steps: [
      'Quét mã vạch hoặc gõ tên/mã hàng vào ô tìm để thêm vào giỏ.',
      'Chọn khách nếu cần, rồi bấm Thanh toán để thu tiền mặt, chuyển khoản hoặc thẻ.',
      'Hoàn tất đơn để in hoặc gửi biên nhận và bán ngay cho khách tiếp theo.',
    ],
  },
  orders: {
    summary: 'Đơn khách đặt, việc cần làm lên đầu.',
    steps: [
      'Lọc theo trạng thái hoặc tìm theo tên khách, số điện thoại hay mã đơn.',
      'Bấm nút bên phải mỗi dòng để làm bước tiếp theo, hoặc bấm vào dòng để xem đủ chi tiết.',
      'Tạo đơn mới từ chat, đơn trống hoặc đặt từ nhà cung cấp bằng nút góc trên phải.',
    ],
  },
  chatorder: {
    summary: 'Lên đơn từ tin nhắn không cần gõ lại.',
    steps: [
      'Dán đoạn chat của khách hoặc chọn khách và sản phẩm từ ô tìm kiếm.',
      'Chọn cách khách thanh toán và địa chỉ giao hàng ở cột bên phải.',
      'Bấm Lên đơn hoặc Tạo báo giá, rồi chép tóm tắt gửi lại ngay cho khách.',
    ],
  },
  customers: {
    summary: 'Danh sách khách hàng, công nợ và lịch chăm sóc.',
    steps: [
      'Tìm theo tên, SĐT, email hoặc bấm Đang nợ để xem khoản chưa thu.',
      'Mở một khách để xem lịch sử mua, ghi chú và thu nợ trừ từ đơn cũ nhất.',
      'Ghi lại cuộc gọi và lịch hẹn để không bỏ sót khách nào.',
    ],
  },
  goods: {
    summary: 'Sản phẩm: giá bán, mã hàng và ảnh.',
    steps: [
      'Tìm theo tên, mã hãng hoặc lọc theo danh mục, thương hiệu và tồn kho.',
      'Bấm vào sản phẩm để sửa thông tin, giá bán, ảnh hoặc liên kết nhà cung cấp.',
      'Duyệt giá lẻ nhà cung cấp gợi ý trước khi áp dụng ra giá bán thực tế.',
    ],
  },
  stock: {
    summary: 'Hàng tồn kho, tuổi hàng và mã sắp hết.',
    steps: [
      'Chuyển nhanh giữa Có hàng, Sắp hết, Hàng đọng và Tất cả để tập trung kiểm tra.',
      'Bấm vào một sản phẩm để xem lô nhập, kiểm kê hoặc ghi điều chỉnh phiếu nhập.',
      'Nhìn thanh tuổi hàng ở trên cùng để xử lý sớm các mã bán chậm.',
    ],
  },
  buying: {
    summary: 'Đặt hàng nhà cung cấp, nhập kho và theo dõi tiền còn nợ NCC.',
    steps: [
      'Mở phiếu nháp hoặc tạo phiếu mua mới để đặt hàng từ nhà cung cấp.',
      'Xác nhận Nhập kho khi hàng về để tự động cộng tồn và cập nhật giá vốn.',
      'Theo dõi số tiền còn phải trả hoặc gửi đề nghị thanh toán qua sổ quỹ.',
    ],
  },
  debts: {
    summary: 'Các khoản khách còn nợ, gom theo hạn thanh toán.',
    steps: [
      'Ưu tiên xử lý các khoản quá hạn trước bằng bộ lọc và ô tìm kiếm.',
      'Mở từng khách nợ để thu tiền hoặc ghi hẹn ngày thanh toán.',
      'Kiểm tra biên nhận sau khi ghi để hai bên khớp số liệu.',
    ],
  },
  cash: {
    summary: 'Thu chi tiền mặt, ngân hàng và số dư.',
    steps: [
      'Lọc theo Tiền mặt, Ngân hàng hoặc khoảng ngày để kiểm tra dòng tiền.',
      'Dùng nút Ghi thu chi ở thanh trên cho khoản không gắn hoá đơn.',
      'Bấm vào dòng bất kỳ để xem chứng từ hoặc tạo dòng huỷ bù nếu ghi nhầm.',
    ],
  },
  bank: {
    summary: 'Đối chiếu sao kê với đơn bán và hoá đơn.',
    steps: [
      'Nạp tệp sao kê hoặc bật kênh báo giao dịch tự động cho tài khoản.',
      'Xác nhận các cặp khớp gợi ý hoặc gắn dòng chưa khớp vào đơn/hoá đơn.',
      'Xem hết các khoản ngoại lệ trước khi chốt sổ tháng.',
    ],
  },
  marketing: {
    summary: 'Mô tả sản phẩm và bài đăng có nguồn.',
    steps: [
      'Chọn sản phẩm để xem nguồn thông số và bản nháp theo từng kênh.',
      'Chỉnh sửa hoặc tạo bản nháp, kiểm tra tất cả điều kiện đạt trước khi gửi duyệt.',
      'Duyệt bản nháp sạch để nội dung web và sàn luôn nhất quán.',
    ],
  },
  people: {
    summary: 'Đội ngũ nhân sự, vai trò, quyền truy cập và lịch làm việc.',
    steps: [
      'Mở hồ sơ một thành viên để xem vai trò, quyền hạn và phiên đăng nhập.',
      'Mời nhân sự mới hoặc điều chỉnh quyền từ thanh thao tác phía trên.',
      'Kiểm tra danh sách bàn giao khi có người nghỉ việc.',
    ],
  },
  inbox: {
    summary: 'Tin nhắn khách từ mọi kênh gom về một hộp thư chung.',
    steps: [
      'Chọn cuộc trò chuyện chưa đọc bên trái để xem toàn bộ lịch sử.',
      'Trả lời trực tiếp hoặc bấm Tạo đơn từ chat để lấy món khách hỏi sang đơn hàng.',
      'Đánh dấu xong khi đã xử lý để hộp thư chỉ giữ việc đang mở.',
    ],
  },
  calendar: {
    summary: 'Lịch giao hàng, lịch gọi lại và công việc đã hẹn của nhóm.',
    steps: [
      'Đổi giữa chế độ ngày, tuần hoặc danh sách để xem lịch sắp tới.',
      'Bấm vào một lịch hẹn để mở đơn hàng, khách hoặc công việc liên quan.',
      'Thêm lịch hẹn mới trực tiếp từ thanh phía trên.',
    ],
  },
}

const FALLBACK: Record<'en' | 'vi', ScreenGuide> = {
  en: {
    summary: 'Quick steps for working on this screen.',
    steps: [
      'Use search and filters at the top to narrow the list before acting.',
      'Open any item to read details or make changes in place.',
      'Use the primary action button in the top bar to add or finish work.',
    ],
  },
  vi: {
    summary: 'Các bước nhanh khi làm việc trên màn hình này.',
    steps: [
      'Dùng ô tìm kiếm và bộ lọc phía trên để thu gọn danh sách trước khi xử lý.',
      'Bấm vào từng mục để xem chi tiết hoặc chỉnh sửa ngay tại chỗ.',
      'Dùng nút thao tác chính ở thanh trên cùng để thêm mới hoặc hoàn tất.',
    ],
  },
}

/** Normalize sub-paths or aliases (e.g. `money/bank` -> `bank`, `orders/chat` -> `chatorder`). */
export function guideFor(placeId: string, lang: 'en' | 'vi'): ScreenGuide {
  const key = placeId.trim().toLowerCase()
  const dict = lang === 'vi' ? VI : EN
  return dict[key] ?? FALLBACK[lang]
}
