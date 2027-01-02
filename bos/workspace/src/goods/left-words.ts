// origin: a partner's screen, taken over as code and set on the box.
import type { Table } from '../base/model.ts'
import { words } from '../base/words.ts'
import { askField, type Halt } from './ready.ts'

export const useLeftT = words({
  title: 'What is left', search: 'Name, code, brand or group', only: 'Only what is here', here: 'In stock', ask: 'Ask', hereShort: 'in stock', outShort: 'out', askShort: 'ask', pickColour: 'Choose colour', inStock: 'in stock', from: 'from', kinds: 'kind|kinds', noPrice: 'No price yet', copy: 'Copy', copied: 'Copied', pictures: 'Pictures', savePicture: 'Save', list: 'Copy the whole list', none: 'Nothing matches.', noneYet: 'No products yet.', clear: 'Clear the filters', more: 'Show more',
  shelf: 'In the online shop', which: 'What is there, or what is not yet', on: 'There now', off: 'Not there yet', takeOff: 'Take it off', takeMany: 'Take off', putOn: 'Put it there', putMany: 'Put there', pickAll: 'Tick all of them', pick: 'Tick', undo: 'Undo', taken: 'taken off', put: 'now there', out: 'None left', nothingOn: 'Nothing is in the online shop yet.', nothingWhy: 'A product goes there once it has a price and a picture and somebody puts it there.', allOn: 'Everything is there.',
  needs: 'What a product needs', needsLine: 'It stands in the online shop once it has all of this. A name and a price it always needs, and a price above what it cost.', n_picture: 'Picture', n_words: 'Words', n_group: 'Group', n_brand: 'Brand', n_code: 'Code', n_name: 'a name', n_price: 'a price', n_under: 'a price above what it cost',
  self: 'Goes there by itself once it has all of this', selfWhy: 'Only the first time. What somebody takes off stays off.', wouldGo: '{n} that stand there now lack something and go out.', selfNow: '{n} ready now stay for you to put there.', keep: 'Save', kept: 'Saved', waits: '{n} waiting', sells: '{n} a month', lies: '{n} here',
  isUnder: 'The price is below what it cost', isNo: 'Missing: {what}', isOff: 'Ready, and nobody has put it there', isName: 'It has no name', isPrice: 'It has no price', isPicture: 'It has no picture', always: 'always there',
  canOffer: 'of {n} products can be offered now', canOfferGroups: 'of {n} SKUs ({g} groups) can be offered now', others: 'the rest', inShop: 'of {n} products stand in the online shop', isThere: 'there',
  pictured: '{p}/{t} colours pictured', inStockOf: '{n}/{t} in stock', fallbackLead: 'Family photo (fallback)',
}, {
  title: 'Bảng còn hàng', search: 'Tìm theo tên, mã, hãng hoặc nhóm', only: 'Chỉ hàng sẵn', here: 'Sẵn hàng', ask: 'Liên hệ', hereShort: 'sẵn', outShort: 'hết', askShort: 'liên hệ', pickColour: 'Chọn màu', inStock: 'sẵn hàng', from: 'từ', kinds: 'loại', noPrice: 'Chưa có giá', copy: 'Sao chép', copied: 'Đã chép', pictures: 'Ảnh', savePicture: 'Tải ảnh', list: 'Sao chép cả bảng', none: 'Không có sản phẩm nào khớp.', noneYet: 'Chưa có sản phẩm nào.', clear: 'Bỏ lọc', more: 'Xem thêm',
  shelf: 'Kệ hàng online', which: 'Đang trên kệ hay chưa', on: 'Trên kệ', off: 'Chưa lên kệ', takeOff: 'Rút khỏi kệ', takeMany: 'Rút khỏi kệ', putOn: 'Đưa lên kệ', putMany: 'Đưa lên kệ', pickAll: 'Chọn tất cả', pick: 'Chọn', undo: 'Hoàn tác', taken: 'đã rút khỏi kệ', put: 'đã lên kệ', out: 'Hết hàng', nothingOn: 'Chưa có gì trên kệ online.', nothingWhy: 'Sản phẩm có giá, có ảnh và được đưa lên thì sẽ nằm ở đây.', allOn: 'Tất cả đã lên kệ.',
  needs: 'Sản phẩm cần có gì', needsLine: 'Đủ những mục này thì sản phẩm mới lên kệ online. Tên và giá thì luôn cần, và giá phải cao hơn giá vốn.', n_picture: 'Ảnh', n_words: 'Mô tả', n_group: 'Nhóm', n_brand: 'Thương hiệu', n_code: 'Mã', n_name: 'tên', n_price: 'giá', n_under: 'giá cao hơn giá vốn',
  self: 'Tự lên kệ khi đã đủ', selfWhy: 'Chỉ lần đầu. Hàng đã rút xuống thì không tự lên lại.', wouldGo: '{n} sản phẩm đang trên kệ còn thiếu và sẽ xuống kệ.', selfNow: '{n} sản phẩm đủ sẵn vẫn chờ bạn đưa lên.', keep: 'Lưu', kept: 'Đã lưu', waits: '{n} khách chờ', sells: '{n} mỗi tháng', lies: 'còn {n}',
  isUnder: 'Giá thấp hơn giá vốn', isNo: 'Thiếu: {what}', isOff: 'Đủ thông tin, chưa ai đưa lên', isName: 'Chưa có tên', isPrice: 'Chưa có giá', isPicture: 'Chưa có ảnh', always: 'luôn trên kệ',
  canOffer: 'trên {n} sản phẩm mời khách được ngay', canOfferGroups: 'trên {n} mã ({g} nhóm) mời khách được ngay', others: 'còn lại', inShop: 'trên {n} sản phẩm đang trên kệ online', isThere: 'trên kệ',
  pictured: '{p}/{t} màu có ảnh riêng', inStockOf: '{n}/{t} còn hàng', fallbackLead: 'Ảnh chung của dòng (tạm)',
})
export type LeftSaid = ReturnType<typeof useLeftT>
/** What it needs, in the words of the house: a column is called what its table calls it. */
export const haltSays = (l: LeftSaid, table: Table, halt: Halt): string => (halt.startsWith('field:') ? askField(table, halt) ?? halt : l[`n_${halt as Exclude<Halt, `field:${string}`>}`])
