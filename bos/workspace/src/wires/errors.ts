// origin: siso build, after ArnasDon/wacrm src/lib/whatsapp/meta-error-explain.ts (MIT, LICENSE-wacrm.txt). Why something did not go out,
// in words that say what to do. The codes are Meta's own (its page "Error codes" of the Cloud API), the words are ours.
const SAID: [codes: string, en: string, vi: string][] = [
  ['131026', 'This number is not on WhatsApp, or its app is too old.', 'Số này không dùng WhatsApp, hoặc ứng dụng đã quá cũ.'],
  ['131047 2018278', 'More than 24 hours since they wrote. Wait for them to write again or use a ready message.', 'Đã quá 24 giờ từ khi khách nhắn. Cần chờ khách nhắn lại hoặc gửi tin mẫu.'],
  ['130403 551', 'They have blocked us or cannot be reached.', 'Khách đã chặn mình hoặc không thể nhận tin lúc này.'],
  ['131050', 'They asked for no more offers.', 'Khách đã từ chối nhận tin quảng cáo.'],
  ['131049 130472', 'WhatsApp held it back: they get too many offers. Try in a day or two.', 'WhatsApp giữ lại vì khách nhận quá nhiều quảng cáo. Thử lại sau một hai ngày.'],
  ['4 80007 613 130429 131056 131048', 'Too many at once. Wait a few minutes.', 'Gửi quá nhiều một lúc. Đợi vài phút nhé.'],
  ['190 0', 'This channel no longer takes our key. Connect it again in the settings.', 'Kênh không nhận khoá nữa. Hãy kết nối lại trong phần cài đặt.'],
  ['3 10 200 131005', 'Our key does not have permission to send here. Check permissions at Meta.', 'Khoá này chưa được cấp quyền gửi. Hãy kiểm tra quyền ở Meta.'],
  ['131042', 'WhatsApp could not charge us. Look at the payment at Meta.', 'WhatsApp không thu được tiền. Hãy xem lại phần thanh toán ở Meta.'],
  ['368 131031', 'Meta has locked our account. Meta says why.', 'Meta đã khoá tài khoản của mình. Xem lý do ở trang Meta.'],
  ['130497', 'We may not write to that country.', 'Mình không được nhắn tới quốc gia này.'],
  ['131030', 'This is a test number, and theirs is not on its list.', 'Đây là số thử, và số của khách chưa có trong danh sách.'],
  ['131051 131053 131052', 'WhatsApp does not take this file.', 'WhatsApp không nhận tệp này.'],
  ['132000 132012 132018 131008 131009 100', 'A blank was not filled the way WhatsApp wants it.', 'Có chỗ trống điền chưa đúng ý WhatsApp.'],
  ['132001 132015 132016 132007 132005', 'WhatsApp does not take this ready message now. Choose another.', 'WhatsApp hiện không nhận tin mẫu này. Hãy chọn tin khác.'],
  ['1 2 131000 131016 131057 133004', 'WhatsApp is down at the moment. Try again.', 'WhatsApp đang trục trặc. Hãy thử lại.'],
  ['unsure', 'It may have gone out. Ask before you send it again.', 'Có thể tin đã đi rồi. Hãy hỏi lại trước khi gửi lần nữa.'],
  ['switched', 'WhatsApp is switched off for now. An owner can switch it on under Sending.', 'WhatsApp đang tắt. Chủ có thể bật lại ở mục Gửi ra ngoài.'],
  ['still', 'Every agent has been told to stand still, so this did not go.', 'Mọi trợ lý đang được yêu cầu dừng, nên tin này chưa gửi.'],
  ['off', 'This wire is not connected.', 'Kênh này chưa được kết nối.'],
  ['private', 'It holds a private thing, or may do. It stays here until somebody has changed it.', 'Có hoặc có thể có một điều riêng, nên tin này ở lại đây tới khi được sửa.'],
  ['nobody', 'There is no number to send to.', 'Không có số để gửi.'],
  ['big', 'The file is too big for WhatsApp.', 'Tệp quá lớn với WhatsApp.'],
]
export function errorSays(code: string | undefined, lang: 'en' | 'vi'): string {
  const found = SAID.find(([codes]) => codes.split(' ').includes(code ?? ''))
  return found ? found[lang === 'vi' ? 2 : 1] : lang === 'vi' ? `Không gửi được${code ? ` (${code})` : ''}.` : `It did not go out${code ? ` (${code})` : ''}.`
}
