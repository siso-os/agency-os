// origin: a partner's screen, taken over as code and set on the box.
import { words } from '../base/words.ts'

export const useManyT = words({
  title: 'Fill in many', paste: 'Paste from a spreadsheet', group: 'All groups', guessed: 'Has a suggestion', lacks: 'Something missing', only: 'Which products', missing: 'missing', full: 'full', grid: 'Products and what is known of them', none: 'No product matches.', clear: 'Clear the filters', table: 'Table', lacksOne: 'What is missing', product: 'Product',
  empty: 'empty', needed: 'needed', edit: 'Change', save: 'Save', drop: 'Not this', take: 'Take', column: 'Take', columnTip: 'Take the suggestion in this column for every product you ticked', viewOnly: 'You may not change this.', wrong: 'This does not fit here.', pick: 'Choose', undo: 'Undo',
  reject: 'Turn down', takeRight: 'Take suggestions', rejectTitle: 'Turn down their suggestions?', rejectWhy: 'They are not suggested to you again on this device. The boxes stay empty.', rejectGo: 'Turn them down', cancel: 'Leave it',
  text: 'The cells you copied', from: 'The first cell goes into', row: 'starting at', go: 'Fill in', products: 'product|products', cells: 'box|boxes', lost: 'box hangs over the edge|boxes hang over the edge', nothing: 'Nothing to fill in yet', noColumns: 'There is no column here you may change.',
  filled: 'filled in', unfilled: 'Nothing filled in,', turned: 'turned down', kept: 'left as it was|left as they were', show: 'Show', hide: 'Hide', dismiss: 'Put this away', there: 'There was something already.', gone: 'You may not change this one.', replace: 'Replace', replaceGo: 'Replace', result: 'What was done', named: 'In its name', family: 'Same family', alike: 'Like', next: 'After', usual: 'Usual price', facts: 'From its facts',
}, {
  title: 'Điền hàng loạt', paste: 'Dán từ bảng tính', group: 'Mọi nhóm hàng', guessed: 'Có gợi ý chờ', lacks: 'Thiếu thông tin', only: 'Xem sản phẩm nào', missing: 'Thiếu', full: 'đủ', grid: 'Sản phẩm và thông tin', none: 'Không có sản phẩm nào khớp.', clear: 'Bỏ lọc', table: 'Bảng', lacksOne: 'Thiếu thông tin nào', product: 'Sản phẩm',
  empty: 'trống', needed: 'cần có', edit: 'Sửa', save: 'Lưu', drop: 'Bỏ', take: 'Nhận', column: 'Nhận cột', columnTip: 'Nhận gợi ý của cột này cho mọi sản phẩm đã chọn', viewOnly: 'Bạn không được sửa ô này.', wrong: 'Giá trị này không hợp.', pick: 'Chọn', undo: 'Hoàn tác',
  reject: 'Từ chối', takeRight: 'Nhận gợi ý', rejectTitle: 'Từ chối các gợi ý này?', rejectWhy: 'Máy này sẽ không gợi ý lại cho bạn. Các ô vẫn để trống.', rejectGo: 'Từ chối', cancel: 'Huỷ',
  text: 'Các ô bạn đã chép', from: 'Ô đầu tiên vào cột', row: 'bắt đầu từ', go: 'Điền', products: 'sản phẩm', cells: 'ô', lost: 'ô thừa ra ngoài', nothing: 'Chưa có gì để điền', noColumns: 'Không có cột nào bạn được sửa.',
  filled: 'đã điền', unfilled: 'Chưa điền ô nào,', turned: 'đã từ chối', kept: 'giữ nguyên', show: 'Xem', hide: 'Ẩn', dismiss: 'Đóng', there: 'Ô này đã có giá trị.', gone: 'Bạn không được sửa sản phẩm này.', replace: 'Thay', replaceGo: 'Thay', result: 'Kết quả', named: 'Có trong tên', family: 'Cùng dòng', alike: 'Giống', next: 'Sau mã', usual: 'Giá thường', facts: 'Từ thông số',
})
export type ManySaid = ReturnType<typeof useManyT>
