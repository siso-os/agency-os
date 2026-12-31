// origin: a partner's screen, taken over as code and set on the box. The words of the cash book and of paying suppliers, and how an amount is written.
import { useHouse } from '../base/box.ts'
import { words } from '../base/words.ts'
import { sum } from '../base/money-say.ts'
import type { Row } from './book.ts'
import type { Cant } from './acts.ts'
export { fill, typedCents } from '../base/money-say.ts'
export { day, shortDay, toDay, useMoney } from '../debts/say.ts'

export const useT = words({
  title: 'Cash book', inCash: 'in cash', atTheBank: 'at the bank', cameIn: 'Came in', wentOut: 'Went out', book: 'Cash book', pay: 'Pay suppliers', more: 'More', close: 'Close', write: 'Write in or out', opening: 'Opening balance', bank: 'Bank', drawers: 'Tills',
  have: 'Money we have', haveNow: 'Money now', haveOn: 'Money on {d}', cash: 'Cash', all: 'All', find: 'Search and filter the cash book', search: 'Search by what it was for, who or number', searchHint: 'For, who or number', where: 'Where', when: 'Days',
  sums: 'in {in} · out {out}', what: 'What for', date: 'Day', amount: 'Amount', left: 'Balance', toBank: 'Cash → Bank',
  none: 'No money moved in these days', noMatch: 'No row matches.', clear: 'Clear filters', noOpening: 'Without an opening balance the book cannot say how much there is now.', setOpening: 'Write the opening balance', others: '{n} rows in other money are not in this book.',
  sale: 'Paid by a customer', oldDebt: 'Paid on an old debt', openDebt: 'Open who owes us', deposit: 'Deposit', back: 'Given back to a customer', marked: 'Invoice marked as paid', bill: 'Bill paid', supplier: 'Supplier paid', buy: 'Bought and paid at once', put: 'Put into the till', took: 'Taken from the till', carried: 'Brought to the bank', over: 'Till counted: too much', short: 'Till counted: too little', hand: 'Written by hand', fromBank: 'From the bank', saleOf: 'Sale {n}',
  taken: 'Taken back', takes: 'Takes one back', by: 'Written by', after: 'Balance then', kind: 'Kind', who: 'Who', why: 'Why', heap: 'Goes under', note: 'What for', openOrder: 'Open order {n}', openBill: 'Open {n}', openPaper: 'Open the paper', openTill: 'Open the till', openBuy: 'Open purchase {n}', openRow: 'Open what takes it back', openWas: 'Open the one it takes back',
  take: 'Take it back', takeWhy: 'Why is it wrong?', takeSays: 'The row stays. Another one of today takes it back.', keep: 'Leave it', tookBack: 'Taken back',
  out: 'Out', in: 'In', way: 'In or out', much: 'Amount', pickHeap: 'Choose one', noHeap: 'Nothing with that name', addHeap: 'New: {v}', wasIn: 'Where the money was', writeIn: 'Write {v} in', writeOut: 'Write {v} out', written: 'Written down', writeAnother: 'Write another', needs: 'It needs an amount and what it goes under.',
  openSays: 'The book counts on from the evening of this day.', openDay: 'At the end of', openCash: 'Cash in the tills and the safe', openBank: 'Money at the bank', save: 'Save', saved: 'Saved', openNeeds: 'Write both. Nothing is 0.',
  cantAmount: 'Write an amount.', cantHeap: 'Say what it goes under.', cantDay: 'That day is still to come.', cantGone: 'It is not here any more.', cantTurned: 'It was taken back already.', cantWhy: 'Say why.', cantBank: 'It stands beside a line of the bank. Take it back there.', atBank: 'Open the line of the bank',
  places: 'Where it is', place: 'Place', openedWith: 'Opened with', nowIn: 'By our books', saidIs: 'Counted or on the statement', offBy: 'Difference', safe: 'Safe', onWay: 'On its way, on no account yet', wayHow: 'Card money, mostly', isOpen: 'Till, open since {d}', isShut: 'Till, closed', allTills: '{n} closed tills', noTill: 'No till was closed yet', inSafe: 'Cash that is in no till', atBank2: 'Bank account', never: 'Not counted yet', isCounted: 'Counted', onPaper: 'Statement', noStatement: 'No statement yet', right: 'It is right', nToSee: '{n} to look at', countSafe: 'Count the safe', countIt: 'In the safe now', booksHave: 'Our books have {v}.', wasCounted: 'Counted on {d}: {v}. The books had {b}.', keepCount: 'Keep the count', offStays: 'The difference stays until something explains it. A receipt that turns up late stands on the next day and makes it smaller.', giveUp: 'Nobody finds it', giveWhy: 'What do you think it was?', giveDo: 'Write {v} down as a difference', madeRight: 'Written down. The safe is right again.', counted: 'Counted',
}, {
  title: 'Sổ quỹ', inCash: 'tiền mặt', atTheBank: 'ở ngân hàng', cameIn: 'Tiền vào', wentOut: 'Tiền ra', book: 'Sổ thu chi', pay: 'Trả nhà cung cấp', more: 'Thêm', close: 'Đóng', write: 'Ghi thu chi', opening: 'Số dư đầu', bank: 'Ngân hàng', drawers: 'Két quầy',
  have: 'Tiền đang có', haveNow: 'Tiền hiện có', haveOn: 'Tiền cuối ngày {d}', cash: 'Tiền mặt', all: 'Tất cả', find: 'Tìm và lọc sổ thu chi', search: 'Tìm theo nội dung, tên hoặc số chứng từ', searchHint: 'Nội dung, tên, số', where: 'Quỹ', when: 'Thời gian',
  sums: 'thu {in} · chi {out}', what: 'Nội dung', date: 'Ngày', amount: 'Số tiền', left: 'Số dư', toBank: 'Tiền mặt → Ngân hàng',
  none: 'Chưa có khoản thu chi nào trong thời gian này', noMatch: 'Không có dòng nào khớp.', clear: 'Xoá lọc', noOpening: 'Chưa có số dư đầu nên chưa tính được tiền hiện có.', setOpening: 'Nhập số dư đầu', others: '{n} dòng bằng tiền khác không nằm trong sổ này.',
  sale: 'Khách trả tiền', oldDebt: 'Trả nợ cũ', openDebt: 'Mở sổ khách nợ', deposit: 'Tiền cọc', back: 'Hoàn tiền cho khách', marked: 'Hoá đơn ghi là đã trả', bill: 'Trả hoá đơn', supplier: 'Trả nhà cung cấp', buy: 'Mua và trả ngay', put: 'Bỏ thêm vào két', took: 'Lấy ra khỏi két', carried: 'Nộp vào ngân hàng', over: 'Đếm két thừa', short: 'Đếm két thiếu', hand: 'Ghi tay', fromBank: 'Ghi từ ngân hàng', saleOf: 'Đơn {n}',
  taken: 'Đã huỷ', takes: 'Dòng huỷ', by: 'Người ghi', after: 'Số dư sau đó', kind: 'Loại', who: 'Ai', why: 'Lý do', heap: 'Mục', note: 'Nội dung', openOrder: 'Mở đơn {n}', openBill: 'Mở {n}', openPaper: 'Mở chứng từ', openTill: 'Mở két', openBuy: 'Mở phiếu mua {n}', openRow: 'Mở dòng đã huỷ nó', openWas: 'Mở dòng bị huỷ',
  take: 'Huỷ dòng này', takeWhy: 'Sai ở đâu?', takeSays: 'Dòng này vẫn ở lại. Một dòng khác ghi hôm nay sẽ bù lại.', keep: 'Giữ lại', tookBack: 'Đã huỷ',
  out: 'Chi', in: 'Thu', way: 'Thu hay chi', much: 'Số tiền', pickHeap: 'Chọn mục', noHeap: 'Không có mục nào tên đó', addHeap: 'Mục mới: {v}', wasIn: 'Quỹ', writeIn: 'Ghi thu {v}', writeOut: 'Ghi chi {v}', written: 'Đã ghi', writeAnother: 'Ghi thêm', needs: 'Cần số tiền và mục.',
  openSays: 'Sổ tính tiếp từ tối ngày này.', openDay: 'Tính đến hết ngày', openCash: 'Tiền mặt trong két và tủ lúc đó', openBank: 'Tiền trong ngân hàng lúc đó', save: 'Lưu', saved: 'Đã lưu', openNeeds: 'Ghi cả hai. Không có thì ghi 0.',
  cantAmount: 'Hãy ghi số tiền.', cantHeap: 'Hãy chọn mục.', cantDay: 'Ngày đó chưa tới.', cantGone: 'Dòng này không còn nữa.', cantTurned: 'Dòng này đã huỷ rồi.', cantWhy: 'Hãy ghi lý do.', cantBank: 'Dòng này đã khớp với ngân hàng. Hãy gỡ ở đó.', atBank: 'Mở dòng ngân hàng',
  places: 'Tiền nằm ở đâu', place: 'Nơi giữ', openedWith: 'Đầu kỳ', nowIn: 'Theo sổ', saidIs: 'Đếm được hoặc theo sao kê', offBy: 'Chênh lệch', safe: 'Két sắt', onWay: 'Đang về, chưa vào tài khoản nào', wayHow: 'Chủ yếu là tiền quẹt thẻ', isOpen: 'Két quầy, mở từ {d}', isShut: 'Két quầy, đã đóng', allTills: '{n} ca đã kết', noTill: 'Chưa có ca nào được kết', inSafe: 'Tiền mặt không nằm ở quầy', atBank2: 'Tài khoản ngân hàng', never: 'Chưa đếm', isCounted: 'Đếm được', onPaper: 'Sao kê', noStatement: 'Chưa có sao kê', right: 'Khớp', nToSee: '{n} khoản cần xem', countSafe: 'Đếm két sắt', countIt: 'Trong két sắt có', booksHave: 'Theo sổ là {v}.', wasCounted: 'Đếm ngày {d}: {v}. Theo sổ khi đó là {b}.', keepCount: 'Lưu số đếm', offStays: 'Chênh lệch còn đó cho đến khi tìm ra lý do. Chứng từ đến muộn được ghi vào ngày sau và làm chênh lệch nhỏ lại.', giveUp: 'Không tìm ra', giveWhy: 'Bạn nghĩ là do đâu?', giveDo: 'Ghi {v} là chênh lệch', madeRight: 'Đã ghi. Két sắt đã khớp.', counted: 'Đã lưu số đếm',
})
export type T = ReturnType<typeof useT>
/** "+ 12" and "− 12", with nothing before what only changes its place. */
export function useSigned() { const { currency } = useHouse(); return (cents: number, plain?: boolean) => `${plain || !cents ? '' : cents < 0 ? '−' : '+'}${sum(Math.abs(cents), currency, true)}` }
/** Which kind of paper a row was read from. */
export function kindSays(t: T, row: Row): string {
  if (row.of === 'payment') return row.cents < 0 ? t.back : row.deposit ? t.deposit : t.sale
  if (row.of === 'opening') return t.oldDebt
  if (row.of === 'bill') return row.bank ? t.fromBank : row.hand ? t.hand : row.cents > 0 ? t.marked : row.supplier ? t.supplier : t.bill
  return row.of === 'buy' ? t.buy : row.of === 'count' ? (row.cents > 0 ? t.over : t.short) : row.to ? t.carried : row.cents > 0 ? t.put : t.took
}
export const whereSays = (t: T, row: Pick<Row, 'where' | 'to'>) => (row.to ? t.toBank : t[row.where])
/** What a row is called: what somebody wrote, else who it was with, else what kind of thing it is. */
export const nameOf = (t: T, row: Row) => (row.of === 'bill' && row.hand ? row.words || row.heap : row.of === 'drawer' ? row.words : row.who || (row.of === 'payment' && row.number ? t.saleOf.replace('{n}', row.number) : '')) || kindSays(t, row)
export const cantSays = (t: T, why: Cant) => ({ amount: t.cantAmount, heap: t.cantHeap, day: t.cantDay, gone: t.cantGone, turned: t.cantTurned, why: t.cantWhy, bank: t.cantBank })[why]
