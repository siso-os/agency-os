// origin: a partner's screen, taken over as code and set on the box.
import { words } from '../base/words.ts'

export const usePriceT = words({
  title: 'Prices', views: 'Price list or margin', list: 'Price list', margin: 'Margin by channel', codes: 'Codes', product: 'Product', search: 'Name, code or barcode', more: 'Other prices', was: 'was', under: 'under cost', edit: 'Every place it is sold at', none: 'No products yet.',
  paste: 'Paste prices', pasteLine: 'Copy two columns out of a spreadsheet: the code and the new price. Nothing changes before you have seen it.', many: 'Change these', manyTitle: 'Change many prices', manyLine: 'all products in the list, as you filtered it',
  place: 'Which price', lines: 'Code and price, one product a line', linesHelp: 'With a tab between them, as a spreadsheet copies it, or a space.', read: 'line read|lines read', unread: 'line has no code or no price|lines have no code or no price', atLine: 'line',
  how: 'Change by', percent: 'Percent', amount: 'Amount', percentOf: 'How many percent', amountOf: 'How much', less: 'A minus makes it cheaper: -5.', odd: 'What stands out', hold: 'Hold it back', free: 'Let it through', oddHelp: 'More than 30% up or down, or under what it cost.',
  look: 'Look first', plan: 'This will change', newPrice: 'New price', oldPrice: 'Now', apply: 'Change', prices: 'price|prices', changed: 'changed', undo: 'Undo', same: 'cost that already', nothing: 'Nothing would change.', held: 'held back', unknown: 'No product has this code, or two have it.', twice: 'It is in the list twice.', big: 'More than 30% off what it costs now.', cost: 'Less than it cost to buy.', noPrice: 'It has no price there to start from.', may: 'You may not change this price.', blank: 'no price',
  bought: 'Bought at', mean: 'On average', keeps: 'left', noCost: 'not known', unset: 'No price', all: 'All', fUnset: 'No price', fUnder: 'Under cost', fNoCost: 'No cost', find: 'Find a product', theirs: 'Supplier stock',
  staysSays: 'of a price is left after what the thing cost, on average', well: 'leave something', pricedSays: 'products have a price', byHand: 'prices set by hand', byRule: 'worked out by a rule',
}, {
  title: 'Giá theo kênh', views: 'Bảng giá hay lãi', list: 'Bảng giá', margin: 'Lãi theo kênh', codes: 'Mã giảm giá', product: 'Sản phẩm', search: 'Tên, mã, mã vạch', more: 'Giá khác', was: 'trước', under: 'dưới giá nhập', edit: 'Giá từng kênh', none: 'Chưa có sản phẩm nào.',
  paste: 'Dán giá', pasteLine: 'Chép hai cột từ bảng tính: mã và giá mới. Chưa có gì thay đổi khi bạn chưa xem trước.', many: 'Đổi giá hàng loạt', manyTitle: 'Đổi giá hàng loạt', manyLine: 'mọi sản phẩm trong danh sách đang lọc',
  place: 'Loại giá', lines: 'Mã và giá, mỗi dòng một sản phẩm', linesHelp: 'Cách nhau bằng Tab như bảng tính, hoặc dấu cách.', read: 'dòng đọc được', unread: 'dòng thiếu mã hoặc giá', atLine: 'dòng',
  how: 'Đổi theo', percent: 'Phần trăm', amount: 'Số tiền', percentOf: 'Bao nhiêu phần trăm', amountOf: 'Bao nhiêu tiền', less: 'Dấu trừ để giảm: -5.', odd: 'Giá bất thường', hold: 'Giữ lại', free: 'Cho qua', oddHelp: 'Lệch quá 30%, hoặc thấp hơn giá nhập.',
  look: 'Xem trước', plan: 'Sẽ thay đổi', newPrice: 'Giá mới', oldPrice: 'Hiện tại', apply: 'Đổi', prices: 'giá', changed: 'đã đổi', undo: 'Hoàn tác', same: 'giá không đổi', nothing: 'Không có gì thay đổi.', held: 'bị giữ lại', unknown: 'Không có sản phẩm nào mang mã này, hoặc có hai.', twice: 'Mã này có hai lần.', big: 'Lệch quá 30% so với giá hiện tại.', cost: 'Thấp hơn giá nhập.', noPrice: 'Chưa có giá ở kênh này để tính.', may: 'Bạn không được đổi giá này.', blank: 'chưa có giá',
  bought: 'Giá nhập', mean: 'Trung bình', keeps: 'lãi', noCost: 'chưa biết', unset: 'Chưa đặt giá', all: 'Tất cả', fUnset: 'Chưa đặt giá', fUnder: 'Dưới giá nhập', fNoCost: 'Chưa có giá nhập', find: 'Tìm sản phẩm', theirs: 'NCC còn',
  staysSays: 'giá bán còn lại sau giá nhập, tính trung bình', well: 'có lãi', pricedSays: 'sản phẩm đã có giá', byHand: 'giá đặt tay', byRule: 'giá theo quy tắc',
})
export type PriceSaid = ReturnType<typeof usePriceT>
