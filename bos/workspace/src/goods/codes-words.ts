// origin: siso build. The words of the codes a scanner reads.
import { words } from '../base/words.ts'

export const useCodesT = words({
  title: 'Codes to scan', says: 'product has no code to scan|products have no code to scan', good: 'Every product has a code of its own.', none: 'no code', shared: 'share a code', wrong: 'cannot be read', fine: 'have a code of their own',
  give: 'Give it a code', giveAll: 'Give all {n} a code', gave: '{n} product has a code now|{n} products have a code now', print: 'Print labels', undo: 'Undo', noneTitle: 'Without a code', noneLine: 'A code of ours begins with 200, so it never meets one a maker printed.', sharedTitle: 'One code on several', sharedLine: 'A scanner cannot tell these apart. Give all but one of them another code.', wrongTitle: 'The last digit is not right', wrongLine: 'Read it off the package again.', other: 'Another code', put: 'Put it right', more: 'and {n} more',
}, {
  title: 'Mã để quét', says: 'sản phẩm chưa có mã để quét', good: 'Sản phẩm nào cũng có mã riêng.', none: 'chưa có mã', shared: 'dùng chung mã', wrong: 'mã sai', fine: 'có mã riêng',
  give: 'Cấp mã', giveAll: 'Cấp mã cho {n} sản phẩm', gave: 'Đã cấp mã cho {n} sản phẩm', print: 'In tem', undo: 'Hoàn tác', noneTitle: 'Chưa có mã', noneLine: 'Mã của mình bắt đầu bằng 200 nên không trùng mã của nhà sản xuất.', sharedTitle: 'Nhiều sản phẩm một mã', sharedLine: 'Máy quét không phân biệt được. Chỉ một sản phẩm giữ mã này, các sản phẩm khác cần mã mới.', wrongTitle: 'Số cuối chưa đúng', wrongLine: 'Hãy đọc lại mã trên bao bì.', other: 'Đổi mã', put: 'Sửa lại', more: 'và {n} nữa',
})
