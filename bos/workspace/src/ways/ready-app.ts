// origin: siso build. How to do things in this app, to start from: each says it in a few steps, how else somebody may ask, and where it is pressed.
import type { Guide } from './ready.ts'

export const IN_APP: Guide[] = [
  { id: 'app-order', icon: 'ShoppingBag:action', shows: { at: 'orders', press: ['New order', 'Lên đơn'] }, asked: { en: ['Write an order for a customer', 'Somebody orders by phone', 'Add an order'], vi: ['Tạo đơn hàng cho khách', 'Khách đặt qua điện thoại', 'Thêm đơn mới'] },
    en: ['Write down an order', `1. Go to Orders and press New order.
2. Pick the customer, or type a new name.
3. Add what they take. The price comes by itself.
4. Say how it goes to them, and keep it.`], vi: ['Lên đơn hàng', `1. Vào Đơn hàng và bấm Lên đơn.
2. Chọn khách, hoặc gõ tên khách mới.
3. Thêm món khách lấy. Giá tự hiện ra.
4. Chọn cách giao rồi lưu lại.`] },
  { id: 'app-return', icon: 'Undo2:warn', shows: { at: 'orders', press: ['Search', 'Tìm'] }, asked: { en: ['Give a customer their money back', 'Refund an order', 'Return goods'], vi: ['Hoàn tiền cho khách', 'Trả lại hàng', 'Đổi trả đơn hàng'] },
    en: ['Take goods back and refund', `1. Open the order it was sold on.
2. Press the three dots, then Something came back.
3. Say which pieces, and whether they can be sold again.
4. Pay the money back the way it was paid.`], vi: ['Nhận hàng trả và hoàn tiền', `1. Mở đơn đã bán món đó.
2. Bấm dấu ba chấm, rồi Có hàng trả lại.
3. Chọn món nào, và còn bán lại được không.
4. Hoàn tiền theo đúng cách khách đã trả.`] },
  { id: 'app-broken', icon: 'Wrench:crit', shows: { at: 'after', press: ['Something is wrong', 'Báo hỏng'] }, asked: { en: ['Something broke at the customer', 'Warranty', 'Ask for a repair'], vi: ['Hàng của khách bị hỏng', 'Bảo hành', 'Yêu cầu sửa chữa'] },
    en: ['Report something broken', `1. Go to After the sale and press Something is wrong.
2. Find the order or the customer.
3. Say what is wrong, with a photo if there is one.
4. It shows whether it is still under warranty.`], vi: ['Báo hàng bị hỏng', `1. Vào Sau bán hàng và bấm Báo hỏng.
2. Tìm đơn hoặc tên khách.
3. Ghi hỏng gì, kèm ảnh nếu có.
4. Trang sẽ cho biết còn bảo hành không.`] },
  { id: 'app-product', icon: 'Package:info', shows: { at: 'goods', press: ['New product', 'Thêm sản phẩm'] }, asked: { en: ['Add a product', 'Put something new in the shop'], vi: ['Tạo sản phẩm mới', 'Thêm mặt hàng'] },
    en: ['Add a new product', `1. Go to Products and press New product.
2. Give it a name, a price and a photo.
3. Add its sizes or colours if it has any.`], vi: ['Thêm sản phẩm mới', `1. Vào Sản phẩm và bấm Thêm sản phẩm.
2. Đặt tên, giá và thêm ảnh.
3. Thêm kích cỡ hoặc màu nếu có.`] },
  { id: 'app-buy', icon: 'Truck:info', shows: { at: 'buying', press: ['New purchase', 'Tạo phiếu nhập'] }, asked: { en: ['Order from a supplier', 'Buy more stock'], vi: ['Đặt hàng nhà cung cấp', 'Mua thêm hàng', 'Nhập hàng'] },
    en: ['Order more from a supplier', `1. Go to Buying and press New purchase.
2. Pick the supplier.
3. Add what you need, and how many.
4. Send it. When it arrives, count it in here as well.`], vi: ['Đặt thêm hàng từ nhà cung cấp', `1. Vào Mua hàng và bấm Tạo phiếu nhập.
2. Chọn nhà cung cấp.
3. Thêm món cần mua và số lượng.
4. Gửi đi. Khi hàng về thì cũng đếm nhập ở đây.`] },
  { id: 'app-count', icon: 'Warehouse:warn', shows: { at: 'stock/count', press: ['New count', 'Tạo phiếu kiểm'] }, asked: { en: ['Count what is on the shelf', 'Stocktake', 'The stock is wrong'], vi: ['Đếm hàng trên kệ', 'Kiểm kê', 'Số tồn bị sai'] },
    en: ['Count the stock', `1. Go to Stock, then Counts, and press New count.
2. Type what is really on the shelf.
3. Look at what differs, and finish the count. Whoever is no owner hands it in, and an owner says yes.`], vi: ['Kiểm kho', `1. Vào Tồn kho, mở Kiểm kho và bấm Tạo phiếu kiểm.
2. Nhập số thật có trên kệ.
3. Xem chỗ chênh lệch rồi hoàn tất. Nhân viên thì gửi duyệt, chủ duyệt xong tồn mới được sửa.`] },
  { id: 'app-bill', icon: 'Receipt:warn', shows: { at: 'money', press: ['Add a bill', 'Thêm khoản phải trả'] }, asked: { en: ['A supplier sent a bill', 'Pay the rent', 'Enter an expense'], vi: ['Nhà cung cấp gửi hoá đơn', 'Trả tiền thuê nhà', 'Ghi chi phí'] },
    en: ['Add a bill we have to pay', `1. Go to Money and press Add a bill.
2. Say who it is from, how much, and by when.
3. When it is paid, mark it as paid.`], vi: ['Thêm khoản phải trả', `1. Vào Tiền và bấm Thêm khoản phải trả.
2. Ghi của ai, bao nhiêu và hạn trả.
3. Trả xong thì đánh dấu đã trả.`] },
  { id: 'app-invoice', icon: 'FileText:ok', shows: { at: 'money', press: ['New invoice', 'Hoá đơn mới'] }, asked: { en: ['Send an invoice to a customer', 'Write an invoice'], vi: ['Gửi hoá đơn cho khách', 'Xuất hoá đơn'] },
    en: ['Send a customer an invoice', `1. Go to Money and press New invoice.
2. Pick the customer, and what it is for.
3. Look at it once, then send it.`], vi: ['Gửi hoá đơn cho khách', `1. Vào Tiền và bấm Hoá đơn mới.
2. Chọn khách và nội dung.
3. Xem lại một lần rồi gửi.`] },
  { id: 'app-off', icon: 'Sun:ok', shows: { at: 'time/off', press: ['Ask for days off', 'Xin nghỉ'] }, asked: { en: ['Take a holiday', 'Request time off', 'Book leave'], vi: ['Nghỉ phép', 'Đăng ký ngày nghỉ'] },
    en: ['Ask for days off', `1. Go to Time, then Days off.
2. Press Ask for days off, and pick the first and the last day.
3. Whoever leads you says yes or no, and you are told.`], vi: ['Xin nghỉ phép', `1. Vào Giờ làm, mở Ngày nghỉ.
2. Bấm Xin nghỉ, chọn ngày đầu và ngày cuối.
3. Người phụ trách trả lời và bạn sẽ được báo.`] },
  { id: 'app-right', icon: 'Clock:warn', shows: { at: 'time/everyone' }, asked: { en: ['Somebody forgot to stop the clock', 'Fix the hours of somebody', 'Correct a shift'], vi: ['Nhân viên quên dừng đồng hồ', 'Sửa giờ làm của nhân viên', 'Chấm công sai'] },
    en: ['Put somebody’s hours right', `1. Go to Time, then Everyone, and press their name.
2. Press the day that is wrong.
3. Type the right hours, and why.
4. What stood before stays beside it. Your own day somebody else puts right.`], vi: ['Sửa giờ làm cho đúng', `1. Vào Giờ làm, mở Mọi người và bấm vào tên họ.
2. Bấm vào ngày bị sai.
3. Nhập giờ đúng và lý do.
4. Giờ cũ vẫn được giữ bên cạnh. Giờ của bạn thì người khác sửa.`] },
  { id: 'app-shift', icon: 'CalendarDays:action', shows: { at: 'rota', press: ['New shift', 'Thêm ca'] }, asked: { en: ['Plan who works when', 'Make the rota', 'Schedule a shift'], vi: ['Xếp lịch làm việc', 'Phân ca cho nhân viên'] },
    en: ['Plan a shift', `1. Go to Rota and find the week.
2. Press New shift, and say who, when and where.
3. Tell everybody when the week is ready. Until then nobody sees it.`], vi: ['Xếp ca làm', `1. Vào Xếp ca và chọn tuần.
2. Bấm Thêm ca, chọn ai, khi nào và ở đâu.
3. Xong tuần thì báo cho mọi người. Trước đó chưa ai thấy.`] },
  { id: 'app-invite', icon: 'UserPlus:ok', shows: { at: 'people', press: ['Invite', 'Mời'] }, asked: { en: ['Add a colleague', 'A new employee starts', 'Give somebody a login'], vi: ['Thêm nhân viên', 'Nhân viên mới vào làm', 'Tạo tài khoản cho người mới'] },
    en: ['Invite somebody to the team', `1. Go to People and press Invite.
2. Write their name, and what they do here.
3. Pick a role, so that they see what they need and no more.
4. Send them the link.`], vi: ['Mời người vào nhóm', `1. Vào Mọi người và bấm Mời.
2. Ghi tên và công việc của họ.
3. Chọn vai trò để họ chỉ thấy những gì cần.
4. Gửi đường dẫn cho họ.`] },
]
