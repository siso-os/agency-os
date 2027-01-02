// origin: siso build. The words of the shared logins and of the second look at the door.
import { words } from '../base/words.ts'
export { fill } from '../base/money-say.ts'

export const useT = words(
  {
    session: 'Use in Accounts', reveal: 'Password access', changed: 'People you share with now open a session. Previously they could also see and copy this password. Only restore that access if they need it.', oldAccess: 'Let shared users see and copy this password', keepPrivate: 'Keep session access only',
    title: 'Logins', tab: 'Logins', add: 'New login', name: 'What it is for', namePlace: 'Supplier, site or account', kind: 'Kind', supplier: 'Supplier', social: 'Social account', bank: 'Bank', other: 'Something else', site: 'Website', user: 'Sign-in name', word: 'Password', note: 'Good to know', make: 'Go on',
    none: 'No logins yet', noneLine: 'The sites and accounts more than one of you signs in to. Everybody finds the ones that are for them.', noServer: 'Passwords are kept on your own server, and this page has none.', openSettings: 'Open Settings', find: 'Search logins', noFind: 'Nothing is called that',
    copy: 'Copy the password', copied: 'Copied', copyUser: 'Copy', show: 'Show', hide: 'Hide', open: 'Open the site', back: 'Logins', gone: 'That login is not here, or it is not for you',
    set: 'New password {d}', unset: 'No password yet', left: 'Change it: {who} left', knew: 'Change it: {who} still knows it', leftLine: '{who} has left and knew this password. Change it on their site, then write the new one here.', knewLine: '{who} may not use this any more and still knows the password. Change it on their site, then write the new one here.',
    change: 'Change the password', first: 'Write down the password', changeLine: 'Change it on their site first. The old one is gone from here then.', save: 'Keep it', cancel: 'Not now',
    tell: 'Tell them', tellLine: '{who} used the old one.', told: 'They know now', toldWords: 'The password of {name} is a new one.',
    who: 'Who may use it', whoLine: '{who} keeps it. Owners can always open it.', give: 'Add', person: 'Person', team: 'Team', role: 'Role', people: 'People', teams: 'Teams', roles: 'Roles', take: 'Take away', everybodyOf: 'Everybody in it',
    log: 'Who looked', saw: 'looked at it', did: 'copied it', wrote: 'wrote down a new one', more: 'All of them', noLog: 'Nobody yet.', keeper: 'Give it to somebody to keep', drop: 'Throw it away', dropLine: 'Its password goes for good in an hour.', dropYes: 'Throw away', undo: 'Undo',
    prove: 'Show that it is you', proveLine: 'Your own password, once. It is good for ten minutes on this screen.', go: 'Go on', byCode: 'Use the code from my app', byWord: 'Use my password', noWord: 'Choose a password of your own first', noWordLine: 'You came in by a link. With a password, nobody who finds this screen open gets further.', choose: 'Choose one', plays: 'This is a made-up shop: anything will do.',
    pay: 'What people are paid', payLine: 'It is shown for ten minutes once you have shown that it is you.', accountShow: 'Show the account', payTo: 'Where it is paid', bring: 'Bring in a statement', bringLine: 'Which account it is of is told by its number, so that is shown first.', wages: 'Wages are left out here', held: 'What is about pay or an account is left out here',
  },
  {
    session: 'Mở trong Tài khoản', reveal: 'Quyền xem mật khẩu', changed: 'Người được chia sẻ giờ chỉ mở phiên. Trước đây họ có thể xem và sao chép mật khẩu. Chỉ khôi phục quyền này khi cần.', oldAccess: 'Cho phép người được chia sẻ xem và sao chép mật khẩu', keepPrivate: 'Chỉ cho phép mở phiên',
    title: 'Tài khoản chung', tab: 'Tài khoản', add: 'Thêm tài khoản', name: 'Dùng cho', namePlace: 'Nhà cung cấp, trang web hoặc tài khoản', kind: 'Loại', supplier: 'Nhà cung cấp', social: 'Mạng xã hội', bank: 'Ngân hàng', other: 'Loại khác', site: 'Trang web', user: 'Tên đăng nhập', word: 'Mật khẩu', note: 'Cần biết', make: 'Tiếp tục',
    none: 'Chưa có tài khoản nào', noneLine: 'Những trang và tài khoản nhiều người cùng dùng. Mỗi người thấy những cái dành cho mình.', noServer: 'Mật khẩu được giữ trên máy chủ của bạn, trang này chưa có máy chủ.', openSettings: 'Mở Cài đặt', find: 'Tìm tài khoản', noFind: 'Không có tài khoản nào tên như vậy',
    copy: 'Sao chép mật khẩu', copied: 'Đã sao chép', copyUser: 'Sao chép', show: 'Hiện', hide: 'Ẩn', open: 'Mở trang', back: 'Tài khoản chung', gone: 'Tài khoản này không có, hoặc không dành cho bạn',
    set: 'Mật khẩu mới từ {d}', unset: 'Chưa có mật khẩu', left: 'Cần đổi: {who} đã nghỉ', knew: 'Cần đổi: {who} vẫn còn biết', leftLine: '{who} đã nghỉ việc và biết mật khẩu này. Hãy đổi trên trang của họ rồi ghi mật khẩu mới vào đây.', knewLine: '{who} không còn được dùng nhưng vẫn biết mật khẩu. Hãy đổi trên trang của họ rồi ghi mật khẩu mới vào đây.',
    change: 'Đổi mật khẩu', first: 'Ghi mật khẩu', changeLine: 'Hãy đổi trên trang của họ trước. Mật khẩu cũ sẽ không còn ở đây.', save: 'Lưu', cancel: 'Để sau',
    tell: 'Báo cho họ', tellLine: '{who} đã dùng mật khẩu cũ.', told: 'Đã báo', toldWords: 'Mật khẩu của {name} đã đổi.',
    who: 'Ai được dùng', whoLine: '{who} giữ tài khoản này. Chủ luôn mở được.', give: 'Thêm', person: 'Người', team: 'Nhóm', role: 'Vai trò', people: 'Người', teams: 'Nhóm', roles: 'Vai trò', take: 'Bỏ', everybodyOf: 'Mọi người trong đó',
    log: 'Ai đã xem', saw: 'đã xem', did: 'đã sao chép', wrote: 'đã ghi mật khẩu mới', more: 'Xem tất cả', noLog: 'Chưa có ai.', keeper: 'Giao cho người khác giữ', drop: 'Bỏ tài khoản', dropLine: 'Mật khẩu sẽ mất hẳn sau một giờ.', dropYes: 'Bỏ', undo: 'Hoàn tác',
    prove: 'Xác nhận đúng là bạn', proveLine: 'Nhập mật khẩu của chính bạn một lần. Có hiệu lực mười phút trên màn hình này.', go: 'Tiếp tục', byCode: 'Dùng mã trong ứng dụng', byWord: 'Dùng mật khẩu', noWord: 'Trước tiên hãy đặt mật khẩu cho bạn', noWordLine: 'Bạn vào bằng liên kết. Khi có mật khẩu, người thấy màn hình này đang mở cũng không xem được gì thêm.', choose: 'Đặt mật khẩu', plays: 'Đây là cửa hàng mẫu: nhập gì cũng được.',
    pay: 'Lương của mọi người', payLine: 'Hiện trong mười phút sau khi bạn xác nhận đúng là bạn.', accountShow: 'Hiện tài khoản', payTo: 'Trả vào đâu', bring: 'Đưa sao kê vào', bringLine: 'Sao kê thuộc tài khoản nào được nhận ra theo số tài khoản, nên cần mở số trước.', wages: 'Chưa tính tiền lương ở đây', held: 'Việc về lương và tài khoản chưa hiện ở đây',
  },
)
export type T = ReturnType<typeof useT>
