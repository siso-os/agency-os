// origin: siso build. The words the shop itself says, in the shop's language. What the brand says stands in its sections.
import type { Lang } from '../base/model.ts'

const en = {
  skip: 'To the content', menu: 'Menu', close: 'Close', bag: 'Bag', home: 'Home', add: 'Add to bag', short: 'Add', added: 'Added', gone: 'Sold out', soon: 'Coming soon', ask: 'Ask for the price', choose: 'Choose', went: 'In your bag', toBag: 'To the bag', onward: 'Keep looking', langs: 'Language', from: 'from', see: 'See {name}', all: 'See all', inside: 'Look inside',
  pick: 'Choose first', pictures: 'Pictures of {name}', bigger: 'Look closer: {name}', was: 'before', goes: 'Goes with it', of: '{n} out of 5 stars', nothing: 'Nothing here yet.',
  once: 'Once', every: 'Every {n} weeks', month: 'Every month', less: '{n}% less', save: 'You save {sum}', each: 'Each', fill: 'Put {n} together', single: 'Just one', more: '{n} more and it is {off}% less', best: 'This is the best price', take: 'Take one out', bundle: 'Add {n} for {sum}', stop: 'Stop or skip whenever you like.', empty: 'Empty place',
  points: 'points', yours: 'Your card', stamps: '{n} of {all} stamps', stamp: 'Every order is a stamp. {n} of them bring {points} points.', stampDay: 'Every day you come is a stamp. {n} of them bring {points} points.', per: 'One point for every {sum} you spend.', togo: '{n} to go', swap: 'Swap', swapLater: 'You swap them once something is in your bag.', got: 'Your code', tiers: 'The more you buy, the more a point is worth', now: 'You are here', start: 'From the start', at: 'From {n} points', times: '{n}× points', reached: 'Reached', left: '{n} points to {name}', off: '{sum} off', signin: 'See my card', noCard: 'You get a card with your first order.', failed: 'That did not work. Try again in a moment.', last: 'What happened',
  why: { order: 'An order', back: 'Something came back', visit: 'You came by', game: 'A game', gift: 'A gift', given: 'A full card' },
  here: 'I am here today', wasHere: 'You were here today', weeks: '{n} weeks in a row', week: '1 week in a row', noWeeks: 'Come by this week to begin a row', grace: 'You may miss one week this month.', noGrace: 'The week you may miss is used up.',
  scratch: 'Rub it free', scratchHow: 'With your finger or the mouse', open: 'Open it for me', won: 'You won {n} points', again: 'Come back tomorrow for the next one.', nothingWon: 'Nothing this time', ready: 'Start', stopIt: 'Stop', goAgain: 'Go again', dark: 'The numbers go dark after three seconds.', count: 'The numbers are dark. Keep counting.', dead: 'Right on ten.', long: '{n} seconds too long.', shortBy: '{n} seconds too short.', forIt: 'Your points for today: {n}',
  jar: 'Jar {n}', jarGot: '{n} points. They are on your card.', jarNone: 'Nothing in it this time.', jarBack: 'Come back tomorrow for another one.', jarOnce: 'Open one a day.', jarFirst: 'You can open one a day as soon as your first order has reached you.',
  odds: 'Out of 100 jars', odd: '{n} hold {points} points', oddNone: '{n} hold nothing', fair: 'The shop draws. Which jar you take makes no difference.',
  askUs: 'Ask us something else', askThis: 'Ask about this', allOf: 'See all {n}',
  next: 'Next', back: 'Back', step: 'Question {n} of {all}', fits: 'These fit', because: 'Fits', misses: 'Misses', anew: 'Start again',
  mail: 'Your email', join: 'Join', thanks: 'Thank you. You will hear from us.', badMail: 'That is not an email address.',
  ageTitle: 'Are you {n} or older?', ageSay: 'This shop is only for people who are {n} or older.', yes: 'Yes, I am', no: 'No', young: 'Then this is not for you yet', youngSay: 'Come back when you are {n}.', leave: 'Leave the shop',
  rights: 'All rights reserved.', together: 'Add all {n} for {sum}', chooseAll: 'Choose for each one first', size: 'Choice for {name}', not: 'not in it', noFree: 'Nothing to win today.',
}
export type Words = typeof en
const vi: Words = {
  skip: 'Tới nội dung', menu: 'Danh mục', close: 'Đóng', bag: 'Giỏ', home: 'Trang chủ', add: 'Thêm vào giỏ', short: 'Thêm', added: 'Đã thêm', gone: 'Hết hàng', soon: 'Sắp có', ask: 'Hỏi giá', choose: 'Chọn', went: 'Đã vào giỏ', toBag: 'Tới giỏ hàng', onward: 'Xem tiếp', langs: 'Ngôn ngữ', from: 'từ', see: 'Xem {name}', all: 'Xem tất cả', inside: 'Xem bên trong',
  pick: 'Hãy chọn trước', pictures: 'Hình {name}', bigger: 'Nhìn gần: {name}', was: 'trước đây', goes: 'Hợp với món này', of: '{n} trên 5 sao', nothing: 'Chưa có gì ở đây.',
  once: 'Một lần', every: 'Mỗi {n} tuần', month: 'Mỗi tháng', less: 'Rẻ hơn {n}%', save: 'Bạn bớt được {sum}', each: 'Mỗi món', fill: 'Ghép {n} món', single: 'Một món', more: 'Thêm {n} món nữa sẽ rẻ hơn {off}%', best: 'Đây là giá tốt nhất', take: 'Bỏ một món', bundle: 'Thêm {n} món, {sum}', stop: 'Ngừng hoặc bỏ một kỳ lúc nào cũng được.', empty: 'Chỗ trống',
  points: 'điểm', yours: 'Thẻ của bạn', stamps: '{n} trên {all} dấu', stamp: 'Mỗi đơn là một dấu. Đủ {n} dấu được {points} điểm.', stampDay: 'Mỗi ngày ghé là một dấu. Đủ {n} dấu được {points} điểm.', per: 'Cứ {sum} được một điểm.', togo: 'Còn {n}', swap: 'Đổi', swapLater: 'Khi có món trong giỏ, bạn đổi điểm ở đó.', got: 'Mã của bạn', tiers: 'Mua càng nhiều, điểm càng đáng giá', now: 'Bạn ở đây', start: 'Ngay từ đầu', at: 'Từ {n} điểm', times: '{n}× điểm', reached: 'Đã đạt', left: 'Còn {n} điểm tới {name}', off: 'Giảm {sum}', signin: 'Xem thẻ của tôi', noCard: 'Đơn đầu tiên sẽ có thẻ.', failed: 'Chưa được. Thử lại sau giây lát nhé.', last: 'Đã có gì',
  why: { order: 'Một đơn hàng', back: 'Có món trả lại', visit: 'Bạn ghé qua', game: 'Trò chơi', gift: 'Quà', given: 'Một thẻ đầy' },
  here: 'Hôm nay tôi ghé', wasHere: 'Hôm nay bạn đã ghé', weeks: '{n} tuần liền', week: '1 tuần liền', noWeeks: 'Ghé tuần này để bắt đầu chuỗi', grace: 'Tháng này bạn được nghỉ một tuần.', noGrace: 'Tuần nghỉ của tháng này đã dùng.',
  scratch: 'Cào để mở', scratchHow: 'Bằng ngón tay hoặc chuột', open: 'Mở giúp tôi', won: 'Bạn được {n} điểm', again: 'Mai quay lại chơi tiếp nhé.', nothingWon: 'Lần này chưa có gì', ready: 'Bắt đầu', stopIt: 'Dừng', goAgain: 'Chơi lại', dark: 'Sau ba giây con số sẽ tắt.', count: 'Số đã tắt. Cứ đếm tiếp nhé.', dead: 'Đúng mười giây.', long: 'Quá {n} giây.', shortBy: 'Thiếu {n} giây.', forIt: 'Điểm hôm nay của bạn: {n}',
  jar: 'Hũ {n}', jarGot: '{n} điểm. Đã ghi vào thẻ của bạn.', jarNone: 'Lần này hũ trống.', jarBack: 'Mai quay lại mở hũ khác nhé.', jarOnce: 'Mỗi ngày mở một hũ.', jarFirst: 'Khi đơn đầu tiên tới tay, bạn được mở mỗi ngày một hũ.',
  odds: 'Trong 100 hũ', odd: '{n} hũ có {points} điểm', oddNone: '{n} hũ trống', fair: 'Cửa hàng bốc thăm. Chọn hũ nào cũng như nhau.',
  askUs: 'Hỏi chúng tôi điều khác', askThis: 'Hỏi về món này', allOf: 'Xem cả {n} món',
  next: 'Tiếp', back: 'Quay lại', step: 'Câu {n} trên {all}', fits: 'Những món hợp', because: 'Hợp', misses: 'Chưa khớp', anew: 'Làm lại',
  mail: 'Email của bạn', join: 'Đăng ký', thanks: 'Cảm ơn bạn. Chúng tôi sẽ báo tin.', badMail: 'Đây không phải địa chỉ email.',
  ageTitle: 'Bạn đã đủ {n} tuổi chưa?', ageSay: 'Cửa hàng này chỉ dành cho người từ {n} tuổi.', yes: 'Đã đủ', no: 'Chưa', young: 'Vậy bạn chưa vào được', youngSay: 'Hẹn bạn khi đủ {n} tuổi.', leave: 'Rời cửa hàng',
  rights: 'Giữ mọi quyền.', together: 'Thêm cả {n} món, {sum}', chooseAll: 'Hãy chọn cho từng món trước', size: 'Lựa chọn cho {name}', not: 'không có', noFree: 'Hôm nay không có gì để thắng.',
}
export const WORDS: Record<Lang, Words> = { en, vi }
/** "{n} of {all}" with what is meant in it. */
export const fill = (text: string, given: Record<string, string | number>) => text.replace(/\{(\w+)\}/g, (all, name: string) => String(given[name] ?? all))
