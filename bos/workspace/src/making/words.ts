// origin: siso build. Making, what a thing is made of, and its sizes and colours, in both languages.
import { words } from '../base/words.ts'

export const useMakeT = words(
  {
    title: 'Making', makeSome: 'Make some', tabRuns: 'Runs', tabGoods: 'Products',
    all: 'All', wait: 'Waiting', on: 'Being made', done: 'Done', off: 'Called off',
    openRuns: 'runs are open', oneOpenRun: 'run is open', lacking: '{n} cannot be finished yet: parts are missing.',
    emptyTitle: 'Nothing is being made', emptyLine: 'Plan a run for anything that is made of parts. They leave the shelf when it is done.',
    noRecipes: 'No product says what it is made of', noRecipesLine: 'Open a product and add its parts. Then this page says what it costs and what it earns.',
    noMatch: 'Nothing in this state', runs: 'Runs', products: 'Products made of parts',
    thing: 'Product', many: 'How many', when: 'Wanted by', who: 'Who', state: 'State', of: '{done} of {n}', short: 'Short of {list}', and: '{list} and {n} more',
    ahead: 'Made ahead', set: 'A set', parts1: '1 part', partsN: '{n} parts', min: '{n} min',
    left: 'Left', shelf: '{n} on the shelf', sellable: '{n} can be sold', costs: 'Costs', price: 'Price', earns: 'Leaves', noCost: 'Cost not known', noCostOf: 'Nothing says what {list} costs', noPrice: 'No price',
    wage1: 'An hour of work costs', wageLabel: 'What an hour of work costs', wageNot: 'nothing yet', taxLine: 'What is left is counted without the tax in the price.',

    make: 'Make', at: 'at', by: 'by', anyDay: 'any day', makes: 'makes them', anybody: 'Anybody', pickThing: 'What is made', pickStore: 'Where', pickDay: 'Wanted by', pickWho: 'Who makes them', mainStore: 'the main store',
    needs: 'What it takes', have: '{n} there', haveNone: 'none there', plan: 'Plan it', orderMissing: 'Order what is missing', makeFirst: 'Make the missing ones first', noProduct: 'No product is made ahead of parts yet. Open one and say what it is made of.',
    ordered1: 'One order is written, not sent yet', orderedN: '{n} orders are written, not sent yet', openBuying: 'See them', planned1: 'One run is planned to come first', plannedN: '{n} runs are planned to come first',

    start: 'Start', finish: 'It is done', back: 'Call it off', takeBack: 'Take it back', anyway: 'Finish anyway', used: 'What was used',
    word1: 'done,', word2: 'broke, in', word3: 'minutes', nDone: 'How many are done', nBroke: 'How many broke', nMinutes: 'Minutes it took', keeps: 'Best before', keepsNot: 'no date', keepsPick: 'Best before', keepsClear: 'No date',
    note: 'Note', noteHint: 'If fewer were done, or some broke', below: 'The shelf says there is not enough: {list}. Finish anyway and it goes below nought until somebody counts.', need: '{name} {have} of {need}',
    started: 'Started', finished: '{n} put on the shelf', finishedNone: 'Written down', undone: 'Taken back: the parts are on the shelf again', calledOff: 'Called off', sold: 'It cannot be taken back: some of them are sold already.', gone: 'This run is not here', toMaking: 'To Making', undo: 'Undo',
    costWork: 'Work', costAll: 'Together', costEach: 'Each', story: 'What happened', steps_wait: 'Planned', steps_on: 'Started', steps_done: 'Done', steps_off: 'Called off', broke: '{n} broke',

    madeOf: 'What goes into it', notMade: 'Nothing says what it is made of.', addParts: 'Add parts', clear: 'Take the list away', cleared: 'The list is gone',
    one1: 'One', one2: 'is', isAhead: 'made ahead', isSet: 'sold as a set', takes: 'and takes', minutes: 'minutes', takesNo: 'some', how: 'How it is made',
    addPart: 'Add a part', pickPart: 'Which part', drop: 'Take {name} out', qty: 'How much {name}', waste: '{n}% goes to waste', wasteOf: 'How much {name} goes to waste, in percent', wasteWord: '% waste',
    setNone: 'None can be sold: a part is missing.', setFree: 'Its parts are not counted, so it can always be sold.', usedIn: 'Goes into', loop: 'A thing cannot be made of itself, and only five steps deep.',
    sums: 'It costs {cost}. Sold for {price}, it leaves {left}.', sumsWork: 'It costs {cost}, {work} of it work. Sold for {price}, it leaves {left}.', sumsNoPrice: 'It costs {cost}.', loses: 'Sold for {price}, it costs {cost}: every one loses {left}.', noTax: 'Without tax.',

    comes: '{name} comes in', familyAdd: 'Add sizes and colours', familyEmpty: 'It comes in one kind only', addAxis: 'something else', axisName: 'What differs', addValue: 'Add', valuesHint: 'Red, Green, Blue', colour: 'Colour', size: 'Size', material: 'Finish', dropValue: 'Take {name} out', dropAxis: 'Take this line out',
    create1: 'Add 1 kind', createN: 'Add {n} kinds', created1: '1 kind is added', createdN: '{n} kinds are added', here: 'There already', tooMany: 'That makes more than 50 kinds of one product.', take: 'With {name}',
    name: 'Name', kind: 'Kind', code: 'Code', stock: 'On the shelf', online: 'In the shop',
    raise: 'Raise', lower: 'Lower', prices: 'all prices by', percent: 'percent', bulkGo: 'Do it', bulkHow: 'Raise or lower', bulkIn: 'Percent or an amount', bulkBy: 'By how much',
    codes: 'Codes start with', codesGo: 'Fill in', allOn: 'Show all in the shop', allOff: 'Take all out of the shop', changed1: '1 kind is changed', changedN: '{n} kinds are changed', batched: 'It lies in batches. Open the shelf to count it.', toProduct: 'Back to the product', kinds: '{n} kinds', kinds1: '1 kind',
  },
  {
    title: 'Sản xuất', makeSome: 'Làm thêm', tabRuns: 'Đợt làm', tabGoods: 'Sản phẩm',
    all: 'Tất cả', wait: 'Chờ làm', on: 'Đang làm', done: 'Xong', off: 'Đã huỷ',
    openRuns: 'đợt đang mở', oneOpenRun: 'đợt đang mở', lacking: '{n} đợt chưa làm xong được vì thiếu nguyên liệu.',
    emptyTitle: 'Chưa làm gì', emptyLine: 'Lên một đợt cho món nào ghép từ nhiều phần. Làm xong thì nguyên liệu mới rời kệ.',
    noRecipes: 'Chưa sản phẩm nào ghi làm từ gì', noRecipesLine: 'Mở một sản phẩm và thêm các phần của nó. Trang này sẽ cho biết giá vốn và tiền lời.',
    noMatch: 'Không có đợt nào như vậy', runs: 'Các đợt làm', products: 'Sản phẩm ghép từ nhiều phần',
    thing: 'Sản phẩm', many: 'Số lượng', when: 'Cần trước', who: 'Người làm', state: 'Tình trạng', of: '{done} trên {n}', short: 'Thiếu {list}', and: '{list} và {n} món nữa',
    ahead: 'Làm sẵn', set: 'Bộ', parts1: '1 phần', partsN: '{n} phần', min: '{n} phút',
    left: 'Còn', shelf: '{n} trên kệ', sellable: 'bán được {n}', costs: 'Giá vốn', price: 'Giá bán', earns: 'Còn lời', noCost: 'Chưa rõ giá vốn', noCostOf: 'Chưa ghi {list} giá bao nhiêu', noPrice: 'Chưa có giá',
    wage1: 'Một giờ công tốn', wageLabel: 'Một giờ công tốn bao nhiêu', wageNot: 'chưa ghi', taxLine: 'Tiền lời tính sau khi bỏ thuế trong giá bán.',

    make: 'Làm', at: 'tại', by: 'trước', anyDay: 'ngày nào cũng được', makes: 'làm', anybody: 'Ai cũng được', pickThing: 'Làm món nào', pickStore: 'Ở đâu', pickDay: 'Cần trước ngày', pickWho: 'Ai làm', mainStore: 'kho chính',
    needs: 'Cần những gì', have: 'có {n}', haveNone: 'không có', plan: 'Lên đợt', orderMissing: 'Đặt phần thiếu', makeFirst: 'Làm phần thiếu trước', noProduct: 'Chưa có sản phẩm nào làm sẵn từ nhiều phần. Mở một món và ghi nó làm từ gì.',
    ordered1: 'Đã soạn 1 đơn mua, chưa gửi', orderedN: 'Đã soạn {n} đơn mua, chưa gửi', openBuying: 'Xem', planned1: 'Đã lên 1 đợt làm trước', plannedN: 'Đã lên {n} đợt làm trước',

    start: 'Bắt đầu', finish: 'Đã làm xong', back: 'Huỷ đợt này', takeBack: 'Hoàn lại', anyway: 'Vẫn hoàn thành', used: 'Đã dùng',
    word1: 'xong,', word2: 'hỏng, hết', word3: 'phút', nDone: 'Xong bao nhiêu', nBroke: 'Hỏng bao nhiêu', nMinutes: 'Hết bao nhiêu phút', keeps: 'Hạn dùng', keepsNot: 'không ghi', keepsPick: 'Hạn dùng', keepsClear: 'Không ghi',
    note: 'Ghi chú', noteHint: 'Nếu làm ít hơn hoặc có cái hỏng', below: 'Trên kệ không đủ: {list}. Nếu vẫn hoàn thành, kệ sẽ âm cho đến khi có người đếm lại.', need: '{name} có {have} trên {need}',
    started: 'Đã bắt đầu', finished: '{n} đã lên kệ', finishedNone: 'Đã ghi lại', undone: 'Đã hoàn lại, nguyên liệu về kệ', calledOff: 'Đã huỷ', sold: 'Không hoàn lại được vì đã bán bớt.', gone: 'Không có đợt này', toMaking: 'Về Sản xuất', undo: 'Hoàn tác',
    costWork: 'Công', costAll: 'Tổng', costEach: 'Mỗi cái', story: 'Đã diễn ra', steps_wait: 'Lên đợt', steps_on: 'Bắt đầu', steps_done: 'Làm xong', steps_off: 'Huỷ', broke: '{n} hỏng',

    madeOf: 'Gồm những gì', notMade: 'Chưa ghi món này làm từ gì.', addParts: 'Thêm các phần', clear: 'Bỏ danh sách', cleared: 'Đã bỏ danh sách',
    one1: 'Mỗi', one2: 'được', isAhead: 'làm sẵn', isSet: 'bán theo bộ', takes: 'và mất', minutes: 'phút', takesNo: 'vài', how: 'Làm thế nào',
    addPart: 'Thêm một phần', pickPart: 'Phần nào', drop: 'Bỏ {name}', qty: 'Bao nhiêu {name}', waste: 'hao {n}%', wasteOf: '{name} hao bao nhiêu phần trăm', wasteWord: '% hao',
    setNone: 'Chưa bán được bộ nào vì thiếu một phần.', setFree: 'Các phần không đếm kho nên lúc nào cũng bán được.', usedIn: 'Dùng trong', loop: 'Một món không thể làm từ chính nó, và chỉ lồng tối đa năm bước.',
    sums: 'Giá vốn {cost}. Bán {price}, còn lời {left}.', sumsWork: 'Giá vốn {cost}, trong đó {work} là công. Bán {price}, còn lời {left}.', sumsNoPrice: 'Giá vốn {cost}.', loses: 'Bán {price} mà giá vốn {cost}: mỗi cái lỗ {left}.', noTax: 'Chưa tính thuế.',

    comes: '{name} có các loại', familyAdd: 'Thêm cỡ và màu', familyEmpty: 'Món này chỉ có một loại', addAxis: 'điểm khác nữa', axisName: 'Khác nhau ở', addValue: 'Thêm', valuesHint: 'Đỏ, Xanh, Vàng', colour: 'Màu', size: 'Cỡ', material: 'Chất liệu', dropValue: 'Bỏ {name}', dropAxis: 'Bỏ dòng này',
    create1: 'Thêm 1 loại', createN: 'Thêm {n} loại', created1: 'Đã thêm 1 loại', createdN: 'Đã thêm {n} loại', here: 'Đã có', tooMany: 'Như vậy là hơn 50 loại cho một sản phẩm.', take: 'Có {name}',
    name: 'Tên', kind: 'Loại', code: 'Mã', stock: 'Trên kệ', online: 'Trên web',
    raise: 'Tăng', lower: 'Giảm', prices: 'tất cả giá', percent: 'phần trăm', bulkGo: 'Áp dụng', bulkHow: 'Tăng hay giảm', bulkIn: 'Phần trăm hay số tiền', bulkBy: 'Bao nhiêu',
    codes: 'Mã bắt đầu bằng', codesGo: 'Điền', allOn: 'Bày hết lên web', allOff: 'Gỡ hết khỏi web', changed1: 'Đã đổi 1 loại', changedN: 'Đã đổi {n} loại', batched: 'Món này nằm theo lô. Mở kệ hàng để đếm.', toProduct: 'Về sản phẩm', kinds: '{n} loại', kinds1: '1 loại',
  },
)
