// origin: siso build. The words of sizes and colours.
import { words } from '../base/words.ts'

export const useKindT = words({
  title: 'Sizes and colours', more: 'Add sizes or colours', editTable: 'Edit all in one table', other: 'The other kinds', all: 'All {n}', from: 'It begins as “{n}” does: the same price, words and facts, with a code, pictures and a count of its own.', addTo: 'Add to {n}', typeOwn: 'Type one or more, with a comma between them', ownIs: '{n} of this one',
  makes: 'This makes {n}', there: '{n} is there already|{n} are there already', make: 'Make {n}', made: '{n} new kind|{n} new kinds', undo: 'Undo',
  differ: 'What do the kinds differ in?', differLine: 'Up to three things, such as size and colour. Each becomes a column of the table.', keep: 'Go on', size: 'Size', colour: 'Colour', family: 'Family', another: 'Something else',
  sAxes: 'Say first what they differ in.', sOwn: 'Say the {n} of this one first.', sNone: 'Choose or type at least one that is not there yet.', sMany: 'At most 50 kinds of one product.', sChoice: 'Only somebody who may change the table can add a new {n}.', noStock: 'none left', left: '{n} left',
  gather: 'Make them one product', gatherLine: 'Each keeps its code, price and stock. Say what differs.', gatherBy: 'They differ in', gathered: '{n} products are kinds of one now',
  gFew: 'Tick at least two products.', gTables: 'They stand in different tables.', gAxes: 'Say what they differ in.', gFamily: '“{n}” is a kind of another product already.', gBlank: 'Say what tells “{n}” from the others.', gSame: '“{n}” says the same as another one.',
  pictured: '{p}/{t} colours pictured', inStockCount: '{n}/{t} in stock', askCount: '{n} check availability', matchedCount: '{n}/{t} matched',
  fallbackPhoto: 'Family photo', noPhoto: 'Needs photo', supplierLeft: 'Supplier {n}', supplierIn: 'Supplier in stock', supplierAsk: 'Ask supplier (shared)',
}, {
  title: 'Kích cỡ và màu', more: 'Thêm size hoặc màu', editTable: 'Sửa cả dòng trong một bảng', other: 'Các loại khác', all: 'Tất cả {n}', from: 'Loại mới lấy theo “{n}”: cùng giá, mô tả và thông số; mã, ảnh và số tồn thì riêng.', addTo: 'Thêm {n}', typeOwn: 'Gõ một hoặc nhiều, cách nhau bằng dấu phẩy', ownIs: '{n} của sản phẩm này',
  makes: 'Sẽ tạo {n}', there: '{n} loại đã có', make: 'Tạo {n}', made: '{n} loại mới', undo: 'Hoàn tác',
  differ: 'Các loại khác nhau ở điểm nào?', differLine: 'Tối đa ba điểm, ví dụ size và màu. Mỗi điểm thành một cột của bảng.', keep: 'Tiếp tục', size: 'Kích cỡ', colour: 'Màu', family: 'Cùng loại', another: 'Điểm khác',
  sAxes: 'Hãy chọn trước các loại khác nhau ở điểm nào.', sOwn: 'Nhập {n} của sản phẩm này trước.', sNone: 'Chọn hoặc gõ ít nhất một loại chưa có.', sMany: 'Mỗi sản phẩm tối đa 50 loại.', sChoice: 'Chỉ người được sửa bảng mới thêm được {n} mới.', noStock: 'hết hàng', left: 'còn {n}',
  gather: 'Gộp thành một sản phẩm', gatherLine: 'Giữ nguyên mã, giá và tồn. Hãy ghi điểm khác nhau.', gatherBy: 'Khác nhau ở', gathered: '{n} sản phẩm giờ là các loại của một sản phẩm',
  gFew: 'Chọn ít nhất hai sản phẩm.', gTables: 'Chúng nằm ở các bảng khác nhau.', gAxes: 'Hãy chọn điểm khác nhau.', gFamily: '“{n}” đã là một loại của sản phẩm khác.', gBlank: 'Ghi điểm khác của “{n}”.', gSame: '“{n}” trùng với một loại khác.',
  pictured: '{p}/{t} màu có ảnh riêng', inStockCount: '{n}/{t} còn hàng', askCount: '{n} cần hỏi tồn', matchedCount: '{n}/{t} đã ghép NCC',
  fallbackPhoto: 'Ảnh chung', noPhoto: 'Thiếu ảnh', supplierLeft: 'NCC còn {n}', supplierIn: 'NCC còn hàng', supplierAsk: 'Hỏi NCC (tồn chung)',
})
export type KindSaid = ReturnType<typeof useKindT>
