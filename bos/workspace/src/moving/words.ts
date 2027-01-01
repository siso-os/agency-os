// origin: siso build. Why a line stays out, in words for whoever has to put it right in the old system.
import type { Area } from './format.ts'

export type Why = 'unread' | 'unknown' | 'id' | 'twice' | 'name' | 'money' | 'number' | 'day' | 'missing' | 'left' | 'code' | 'taken' | 'total' | 'returned' | 'back' | 'lines' | 'state' | 'pays' | 'turns' | 'both' | 'yes' | 'days' | 'book' | 'mail' | 'where' | 'rights' | 'marked'
const AREA: Record<Area, [en: string, vi: string]> = { role: ['role', 'vai trò'], staff: ['staff member', 'nhân viên'], supplier: ['supplier', 'nhà cung cấp'], file: ['file', 'tệp'], product: ['product', 'sản phẩm'], offer: ['supplier price line', 'dòng giá nhà cung cấp'], batch: ['batch', 'lô hàng'], customer: ['customer', 'khách hàng'], order: ['order', 'đơn hàng'], invoice: ['invoice', 'hoá đơn'], payment: ['payment', 'khoản thanh toán'], debt: ['old debt', 'nợ cũ'], account: ['cash or bank account', 'quỹ hoặc tài khoản'], doc: ['knowledge page', 'trang kiến thức'], productNote: ['product note', 'ghi chú sản phẩm'], gone: ['removed record', 'bản ghi đã xoá'] }
export const areaWord = (area: Area, vi: boolean): string => AREA[area][vi ? 1 : 0]
/** `what` names the part it is about, `a` and `b` are the two sides where two things do not agree. */
export interface About { what?: string; a?: number | string; b?: number | string; area?: Area }
const WORDS: Record<Why, (o: Required<Omit<About, 'area'>> & { area: string }) => [en: string, vi: string]> = {
  unread: () => ['This line could not be read.', 'Không đọc được dòng này.'],
  unknown: () => ['This line does not say what kind of record it is.', 'Dòng này không cho biết là loại bản ghi nào.'],
  id: () => ['It has no usable id.', 'Bản ghi không có mã nhận dạng dùng được.'],
  twice: ({ what }) => [`The same ${what || 'id'} is in the file twice.`, `Trong tệp có hai dòng cùng ${what || 'mã nhận dạng'}.`],
  name: () => ['It has no name.', 'Bản ghi không có tên.'],
  money: ({ what }) => [`The amount in “${what}” is not a whole number of the smallest coin, or it is below zero.`, `Số tiền ở “${what}” không phải số nguyên hoặc nhỏ hơn 0.`],
  number: ({ what }) => [`The number in “${what}” cannot be right.`, `Con số ở “${what}” không hợp lệ.`],
  day: ({ what }) => [`The date in “${what}” is missing or is not a real date.`, `Ngày ở “${what}” bị thiếu hoặc không có thật.`],
  missing: ({ area, a }) => [`It names the ${area} ${a}, which is not in the file.`, `Dòng này nhắc đến ${area} ${a}, nhưng tệp không có.`],
  left: ({ area, a }) => [`It belongs to the ${area} ${a}, which stays out itself.`, `Dòng này thuộc về ${area} ${a}, mà bản ghi đó cũng không được chuyển.`],
  code: ({ a, b }) => [`Its code ${a} is also the code of ${b}.`, `Mã ${a} đã được dùng cho ${b}.`],
  taken: ({ a }) => [`A product with the code ${a} is already here, and it did not come from this system.`, `Ở đây đã có sản phẩm mã ${a}, không phải từ hệ thống này.`],
  total: ({ a, b }) => [`The old system says it came to ${a}, and its lines add up to ${b}.`, `Hệ thống cũ ghi tổng là ${a}, nhưng các dòng cộng lại là ${b}.`],
  returned: ({ a, b }) => [`The old system says ${a} came back, and the returned lines are worth ${b}.`, `Hệ thống cũ ghi hoàn lại ${a}, nhưng hàng trả lại trị giá ${b}.`],
  back: () => ['More came back than was sold.', 'Số hàng trả lại nhiều hơn số đã bán.'],
  lines: () => ['It has no lines, or a line without words, a count or a price.', 'Không có dòng hàng, hoặc có dòng thiếu tên, số lượng hay giá.'],
  state: ({ a }) => [`Its state “${a}” is not one this app knows.`, `Ứng dụng không biết trạng thái “${a}”.`],
  pays: () => ['It does not say which order or invoice it pays for.', 'Không cho biết thanh toán cho đơn hàng hay hoá đơn nào.'],
  turns: ({ a }) => [`It turns back the payment ${a}, and the two are not the same amount in the same way, or that one was turned back already.`, `Dòng này hoàn lại khoản ${a}, nhưng hai khoản không khớp hoặc khoản đó đã được hoàn lại.`],
  both: () => ['It was changed here and in the old system since the last run. What is here stays as it is.', 'Từ lần chuyển trước, bản ghi đã được sửa cả ở đây lẫn ở hệ thống cũ. Nội dung ở đây được giữ nguyên.'],
  yes: ({ a }) => [`The contact ${a} has no date on which they agreed to be kept.`, `Người liên hệ ${a} chưa có ngày đồng ý lưu thông tin.`],
  days: () => ['The cash and bank figures are not all from the same day.', 'Số dư quỹ và ngân hàng không cùng một ngày.'],
  book: () => ['The cash book here has already begun with other figures.', 'Sổ quỹ ở đây đã mở với số dư khác.'],
  marked: ({ a }) => [`${a} works here already and sees suppliers or buying prices. The old system hides both from them. Hide them here first.`, `${a} đã làm việc ở đây và đang thấy nhà cung cấp hoặc giá nhập. Hệ thống cũ ẩn cả hai với người này. Hãy ẩn ở đây trước.`],
  mail: ({ a }) => [`The email address of ${a} does not look right.`, `Địa chỉ email của ${a} không hợp lệ.`],
  where: () => ['It does not say where the file lies.', 'Không cho biết tệp nằm ở đâu.'],
  rights: () => ['What this role may do is not written in a way this app knows.', 'Quyền của vai trò này không được ghi theo cách ứng dụng hiểu.'],
}
export function sayWhy(why: Why, { what = '', a = '', b = '', area }: About, vi: boolean): string { const said = WORDS[why]({ what, a, b, area: area ? areaWord(area, vi) : '' }); return said[vi ? 1 : 0] }
const WORD: Partial<Record<string, [en: string, vi: string]>> = { row: ['records in lists', 'bản ghi trong danh sách'], order: ['orders', 'đơn hàng'], bill: ['invoices', 'hoá đơn'], payment: ['payments', 'khoản thanh toán'], trip: ['stock movements', 'lần xuất nhập kho'], batch: ['deliveries in stock', 'lô hàng'], buy: ['purchases', 'phiếu mua'], person: ['people', 'người'], table: ['lists', 'danh sách'], buyer: ['customer details', 'thông tin khách'], supply: ['supplier lists', 'bảng giá nhà cung cấp'] }
/** "12 orders, 3 payments". */
export const kindsSaid = (all: Record<string, number>, vi: boolean): string => Object.entries(all).map(([kind, n]) => `${n} ${WORD[kind]?.[vi ? 1 : 0] ?? kind}`).join(', ')
/** As the head of a row, in the order they come in. */
export const AREA_NAMES: Record<Area, [en: string, vi: string]> = { role: ['Roles', 'Vai trò'], staff: ['Staff', 'Nhân viên'], supplier: ['Suppliers', 'Nhà cung cấp'], file: ['Files', 'Tệp'], product: ['Products', 'Sản phẩm'], offer: ['Supplier prices', 'Giá nhà cung cấp'], batch: ['Stock', 'Hàng trong kho'], customer: ['Customers', 'Khách hàng'], order: ['Orders', 'Đơn hàng'], invoice: ['Invoices', 'Hoá đơn'], payment: ['Payments', 'Thanh toán'], debt: ['Opening debts', 'Công nợ đầu kỳ'], account: ['Cash and bank', 'Tiền mặt và ngân hàng'], doc: ['Knowledge pages', 'Trang kiến thức'], productNote: ['Product notes', 'Ghi chú sản phẩm'], gone: ['Gone from the old system', 'Đã xoá ở hệ thống cũ'] }
