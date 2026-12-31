// origin: siso build. The words of where each product stands.
import { words } from '../base/words.ts'

export const usePlacesT = words({
  title: 'Where each product stands', stalls: 'Other shops', web: 'Our web shop', says: 'of {n} products stand everywhere they can be sold', everywhere: 'everywhere', all: 'All', care: 'There, and not well', ready: 'Could be there', lacks: 'Something first', which: 'Which products', at: 'Place', any: 'Every place', on: 'there', in: '{n} in {p}',
  there: 'There', put: 'Put it there', notKept: 'Not kept', name: 'no name', price: 'no price', photos: '{n} picture short|{n} pictures short', words: 'no words', stock: 'none left', take: 'Take it off', open: 'Open the product', off: 'Not there',
  putMany: 'Put them in', takeMany: 'Take them off', done: '{n} put in {p}', took: '{n} taken off {p}', undo: 'Undo', none: 'Nothing here.', noneLine: 'Every product is as it should be.', noWhere: 'There is one place only so far.', noWhereLine: 'Give the table of products a second price, and the place it is for stands here.',
  ask: 'What each place asks', askLine: 'A product with fewer pictures than this cannot be put there.', least: 'Pictures at least', keep: 'Keep what stands there', keepLine: 'Nobody has said yet what stands there. A column with a tick is added to the table.', from: '1 to 20', more: 'and {n} more',
}, {
  title: 'Sản phẩm đang ở đâu', stalls: 'Nơi bán khác', web: 'Web của mình', says: 'trên {n} sản phẩm có mặt ở mọi nơi bán được', everywhere: 'có ở mọi nơi', all: 'Tất cả', care: 'Có mặt, chưa ổn', ready: 'Lên được ngay', lacks: 'Còn thiếu', which: 'Sản phẩm nào', at: 'Nơi bán', any: 'Mọi nơi', on: 'có mặt', in: '{n} ở {p}',
  there: 'Có mặt', put: 'Đưa lên', notKept: 'Chưa ghi', name: 'chưa có tên', price: 'chưa có giá', photos: 'thiếu {n} ảnh', words: 'chưa có mô tả', stock: 'hết hàng', take: 'Gỡ xuống', open: 'Mở sản phẩm', off: 'Chưa lên',
  putMany: 'Đưa lên', takeMany: 'Gỡ xuống', done: 'Đã đưa {n} lên {p}', took: 'Đã gỡ {n} khỏi {p}', undo: 'Hoàn tác', none: 'Không có gì ở đây.', noneLine: 'Sản phẩm nào cũng ổn.', noWhere: 'Hiện chỉ có một nơi bán.', noWhereLine: 'Thêm một cột giá thứ hai cho bảng sản phẩm, nơi bán đó sẽ hiện ở đây.',
  ask: 'Mỗi nơi cần gì', askLine: 'Sản phẩm có ít ảnh hơn số này thì chưa đưa lên được.', least: 'Số ảnh tối thiểu', keep: 'Ghi lại sản phẩm có mặt', keepLine: 'Chưa ai ghi sản phẩm nào đang ở đó. Bảng sẽ có thêm một cột đánh dấu.', from: 'từ 1 đến 20', more: 'và {n} nữa',
})
export type PlaceSaid = ReturnType<typeof usePlacesT>
