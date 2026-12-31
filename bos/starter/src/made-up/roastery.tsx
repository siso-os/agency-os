// origin: siso build. A made-up coffee roaster in the hills, in Vietnamese and in đồng.
import { Coffee, Coins, Flame, Package, Wallet } from 'lucide-react'
import { ListCard } from '@siso-blocks/bos'
import { major, run, type Shelved } from '../business.ts'
import { flow, parts, person, rec } from './rows.ts'

export const roastery: Shelved = {
  id: 'roastery', name: 'Rang Mây', line: 'Nhà rang cà phê', look: 'brass', trade: 'cafe', ground: 'fields and river', lang: 'vi', currency: 'VND', zone: 'Asia/Ho_Chi_Minh', mark: <Coffee style={{ padding: 7 }} />,
  fill: () => ({
    thing: { one: 'Đơn', many: 'Đơn hàng', add: 'Thêm đơn', icon: <Package /> }, buyer: { one: 'Khách', many: 'Khách' },
    stages: [{ id: 'new', label: 'Mới', tone: 'info', share: 0 }, { id: 'roast', label: 'Đang rang', tone: 'warn', limit: 4, share: .35 }, { id: 'pack', label: 'Đóng gói', share: .65 }, { id: 'sent', label: 'Đang giao', share: .85 }, { id: 'done', label: 'Đã nhận', tone: 'ok', share: 1, kind: 'done', folded: true }],
    people: [
      person('ha', 'Trần Thu Hà', 'Chủ xưởng', 'Xưởng', 'designer', { about: 'Nếm từng mẻ trước khi đóng gói.', skills: ['Nếm thử', 'Mua hạt'], hours: [7, 17], place: 'Xưởng rang' }),
      person('khoa', 'Lê Đăng Khoa', 'Thợ rang', 'Xưởng', 'warehouse lead', { skills: ['Rang đậm', 'Bảo trì máy'], hours: [6, 15] }),
      person('vy', 'Phạm Khánh Vy', 'Bán hàng', 'Văn phòng', 'florist', { skills: ['Quán cà phê', 'Đơn sỉ'], hours: [8, 17] }),
      person('son', 'Võ Hoàng Sơn', 'Giao hàng', 'Kho', 'driver', { hours: [8, 17] }),
    ],
    recs: [
      rec('DH-0612', '40 kg Arabica Cầu Đất', 'Quán Hiên Gió', 'khoa', 'roast', 14_800_000, 0, { time: '10:00', paid: .5, tag: 'Sỉ' }),
      rec('DH-0613', '12 kg pha máy', 'Nhà Bên Đồi', 'khoa', 'roast', 4_320_000, 0, { time: '14:00' }),
      rec('DH-0609', '25 kg Robusta mật ong', 'Khách sạn Thông Xanh', 'vy', 'pack', 7_250_000, -1, { paid: 1, tag: 'Sỉ' }),
      rec('DH-0614', '6 hộp quà Tết', 'Công ty Hạt Nắng', 'vy', 'new', 3_900_000, 2, { tag: 'Quà tặng' }),
      rec('DH-0615', '60 kg cho ba quán', 'Chuỗi Góc Phố', 'ha', 'new', 21_600_000, 3, { paid: .3, tag: 'Sỉ' }),
      rec('DH-0608', '5 kg phin truyền thống', 'Cô Ba Tạp Hoá', 'son', 'sent', 1_350_000, 0, { time: '15:30', paid: 1 }),
      rec('DH-0607', '18 kg Arabica', 'Tiệm Sách Mưa', 'son', 'sent', 6_480_000, 0, { time: '16:30', paid: .5 }),
      rec('DH-0601', '30 kg pha máy', 'Quán Hiên Gió', 'son', 'done', 10_800_000, -4, { paid: 1 }),
      rec('DH-0598', '8 kg nếm thử', 'Lớp Barista Đồi Mây', 'ha', 'done', 2_880_000, -6, { paid: 1 }),
    ],
    figures: (desk) => [
      { id: 'roast', label: 'Rang hôm nay', value: '52 kg', icon: <Flame />, part: { have: 52, of: 80 }, note: 'trên 80 kg' },
      { id: 'taken', label: 'Thu hôm nay', value: desk.short(major(18_600_000)), icon: <Wallet />, part: { have: 71, of: 100 }, note: '71% một ngày thường' },
      { id: 'green', label: 'Hạt xanh còn', value: '640 kg', icon: <Coffee />, part: { have: 640, of: 1200 }, note: 'đủ 11 ngày', tone: 'ok' },
      { id: 'owed', label: 'Khách còn nợ', value: desk.short(major(33_800_000)), icon: <Coins />, part: { have: 5, of: 9 }, note: 'trên 5 đơn', tone: 'warn' },
    ],
    asks: [{ id: 'a1', title: 'Giảm 8% cho Chuỗi Góc Phố', kind: 'Giảm giá', amount: major(1_728_000), by: 'vy', reason: 'Họ lấy 60 kg và muốn ký cả năm.', hoursAgo: 2 }, { id: 'a2', title: 'Mua 300 kg hạt xanh Cầu Đất', kind: 'Mua hàng', amount: major(42_000_000), by: 'khoa', reason: 'Nhà vườn giữ giá đến hết hôm nay.', hoursAgo: 6 }],
    agenda: [{ id: 'e1', start: '06:30', end: '09:00', title: 'Mẻ sáng: Arabica', who: 'Khoa', place: 'Lò 1' }, { id: 'e2', start: '10:30', end: '11:15', title: 'Nếm thử mẻ mới', who: 'Hà, Khoa' }, { id: 'e3', start: '15:30', end: '17:00', title: 'Giao trong phố', who: 'Sơn' }],
    takings: { title: 'Doanh thu mỗi ngày', now: run(33, 14, major(8_000_000), major(26_000_000), major(280_000)), before: run(81, 14, major(7_000_000), major(23_000_000), major(90_000)) },
    split: { title: 'Bán gì nhiều nhất', parts: parts([['Arabica', 142_000_000], ['Pha máy', 98_000_000], ['Robusta', 64_000_000], ['Phin', 41_000_000], ['Quà tặng', 28_000_000]]) },
    money: flow('Rang Mây', [['Quán cà phê', 186_000_000], ['Khách sạn', 74_000_000], ['Khách lẻ', 69_000_000], ['Quà tặng', 28_000_000]], [['Hạt xanh', 148_000_000], ['Lương', 82_000_000], ['Gas, điện', 21_000_000], ['Giao hàng', 16_000_000], ['Còn lại', 90_000_000]]),
    accounts: [{ id: 'bank', name: 'Tài khoản', amount: major(212_400_000), note: 'Đuôi 6630' }, { id: 'cash', name: 'Tiền mặt', amount: major(9_850_000), note: 'Đếm lúc 17:00' }],
    goal: { title: 'Doanh thu tháng 12', need: major(520_000_000) },
    helper: {
      name: 'Trợ lý xưởng', hello: 'Chị Hà muốn xem gì hôm nay?', asks: ['Hạt xanh còn đủ mấy ngày?', 'Ai chưa trả tiền?', 'Xếp mẻ rang ngày mai'],
      answer: 'Hạt xanh còn **640 kg**, đủ khoảng 11 ngày nếu rang như tuần này.\n\nArabica Cầu Đất hết trước, vào thứ Sáu tuần sau. Nhà vườn đang giữ giá đến hết hôm nay, và yêu cầu mua của Khoa đang chờ chị duyệt.',
      plan: { title: 'Xếp mẻ rang ngày mai', steps: ['Đọc 5 đơn cần rang', 'Gộp các đơn cùng loại hạt', 'Chia vào 2 lò', 'Đưa chị xem'], at: 2 },
      act: { sentence: 'Nhắn 3 khách rằng đơn sẽ giao trong chiều nay.', facts: { customers: 3 }, reaches: '3 khách qua tin nhắn', reversible: false, field: 'Tin nhắn', before: 'Chưa gửi', after: 'Gửi lúc 13:00' },
    },
    inbox: [
      { id: 'i1', subject: 'approval', title: 'Mua 300 kg hạt xanh', summary: 'Nhà vườn giữ giá đến hết hôm nay.', from: { id: 'khoa', name: 'Lê Đăng Khoa' }, amount: major(42_000_000), tone: 'warn', unread: true },
      { id: 'i2', subject: 'question', title: 'Rang nhạt hơn được không?', summary: 'Nhà Bên Đồi muốn thử một mẻ nhỏ.', from: { id: 'vy', name: 'Phạm Khánh Vy' }, refCode: 'DH-0613', unread: true },
      { id: 'i3', subject: 'update', title: 'Lò 2 đã chạy lại', summary: 'Thay cảm biến nhiệt, rang thử một mẻ tốt.', from: { id: 'khoa', name: 'Lê Đăng Khoa' } },
    ],
    own: () => <ListCard title="Đang trong lò" show={3} rows={[{ id: 'l1', title: 'Arabica Cầu Đất', line: 'Lò 1, 15 kg', icon: <Flame />, mark: { text: 'Còn 4 phút', tone: 'warn' } }, { id: 'l2', title: 'Pha máy', line: 'Lò 2, 12 kg', icon: <Flame />, mark: { text: 'Còn 9 phút', tone: 'info' } }, { id: 'l3', title: 'Robusta mật ong', line: 'Để nguội', icon: <Flame />, mark: { text: 'Xong', tone: 'ok' } }]} />,
  }),
}
