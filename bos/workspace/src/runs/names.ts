// origin: siso build. What runs by itself on the server, by name, and how a page is told of it.
import type { Two } from '../keys/services.ts'

export type JobState = 'well' | 'failed' | 'again' | 'quiet' | 'going' | 'never'
/** One of them as it stands. `did`: how much the last run that found something did, `when` that was. `again`: it went wrong once, and that does not count before it did so twice. `why`: `time` when it was cut off. */
export interface Run { id: string; name?: Two; every: number; state: JobState; last?: number; next?: number; took?: number; did?: number; when?: number; why?: string }
/** One run, or several in a row that found nothing to do (`many`, since `from`). */
export interface Line { at: number; ok: boolean; took: number; did?: number; many?: number; from?: number; why?: string }

/** `[what it is called, what it does]`. */
export const NAMES: Record<string, [name: Two, line: Two]> = {
  rules: [['Automations', 'Tự động'], ['Does what your rules say when their time comes', 'Làm theo quy tắc của bạn khi đến giờ']],
  later: [['Messages for later', 'Tin hẹn giờ'], ['Sends in the chat what you set for a time', 'Gửi trong trò chuyện khi đến giờ bạn hẹn']],
  way: [['New products on their way', 'Hàng mới đang làm'], ['Writes down when a new product came to its next step', 'Ghi lại lúc hàng mới sang bước kế tiếp']],
  theirs: [['Bought for an order', 'Mua cho đơn hàng'], ['Writes a draft for what a confirmed order needs and only a supplier has', 'Soạn phiếu mua cho món khách đặt mà chỉ nhà cung cấp còn']],
  night: [['Orders written overnight', 'Phiếu đặt hàng ban đêm'], ['Writes a draft for each supplier with things running low, and waits for a yes', 'Soạn phiếu nháp cho từng nhà cung cấp có hàng sắp hết, rồi chờ duyệt']],
  again: [['Orders that come again', 'Đơn lặp lại'], ['Makes the next order when its day is there', 'Tạo đơn tiếp theo khi đến ngày']],
  repeats: [['Bills that repeat', 'Hoá đơn định kỳ'], ['Writes the next bill when its day is there, and sends it to whoever gets it by itself', 'Lập hoá đơn kỳ tiếp theo khi đến ngày và gửi cho khách nhận tự động']],
  evening: [['Evenings live', 'Buổi live'], ['Puts back what was claimed and not paid in time', 'Trả lại kho hàng đã chốt mà chưa thanh toán đúng hẹn']],
  stalls: [['Goods for other shops', 'Hàng cho nơi bán khác'], ['Tells other shops how many there are and what they cost', 'Báo nơi bán khác còn bao nhiêu và giá bao nhiêu']],
  shelf: [['Goods that are ready', 'Hàng đã đủ điều kiện'], ['Puts a product in the shop on the web once it has all it needs, the first time only', 'Đưa sản phẩm lên web khi đã đủ thông tin, chỉ lần đầu']],
  back: [['Goods that are back', 'Hàng đã có lại'], ['Tells whoever waits for a thing that it is back, first come first served', 'Báo khách đang chờ khi có hàng lại, ai hỏi trước báo trước']],
  holds: [['Goods kept for web orders', 'Hàng giữ cho đơn web'], ['Lets go of goods an order from the web has waited for too long', 'Thả hàng giữ cho đơn web chờ quá lâu']],
  visits: [['Waiting list', 'Danh sách chờ'], ['Gives a free hour to whoever waits for one', 'Báo giờ trống cho khách đang chờ']],
  hooks: [['Web hooks', 'Web hook'], ['Carries what your rules send to other programs, and tries again when one does not answer', 'Chuyển dữ liệu từ quy tắc của bạn sang chương trình khác, và thử lại khi bên kia không trả lời']],
  remind: [['Reminders to customers', 'Nhắc khách'], ['Tells customers of their appointment', 'Nhắc khách về lịch hẹn']],
  ask: [['How it was', 'Hỏi thăm khách'], ['Asks a customer some days after a sale how it was', 'Vài ngày sau khi mua, hỏi khách thấy thế nào']],
  paper: [['Morning paper', 'Bản tin sáng'], ['Brings each of you the day at the hour you chose', 'Mang bản tin đến vào giờ mỗi người chọn']],
  morning: [['Morning line', 'Tin buổi sáng'], ['Sends the sums of yesterday to the room or address you chose', 'Gửi số liệu hôm qua đến nhóm hoặc địa chỉ bạn chọn']],
  'shop-jobs': [['Daily shop jobs', 'Công việc tự động hằng ngày'], ['Runs daily shop checks and proposals under each person’s rights', 'Chạy kiểm tra và đề xuất hằng ngày theo quyền từng người']],
  'product-facts': [['Empty product facts', 'Thông tin sản phẩm còn trống'], ['Fills them at night from matched supplier lists and your web shop, once you switch it on', 'Tự điền trong đêm từ bảng của nhà cung cấp đã khớp và cửa hàng web, khi bạn bật']],
  reports: [['Scheduled reports & alerts', 'Báo cáo định kỳ & cảnh báo'], ['Emails scheduled reports and checks threshold alerts', 'Gửi email báo cáo định kỳ và kiểm tra cảnh báo ngưỡng']],
  stays: [['Who comes and who goes', 'Người vào, người nghỉ'], ['Ticks off what somebody new has done, and ends the access of whoever had their last day', 'Đánh dấu việc người mới đã làm, và khép quyền vào của người đã hết ngày làm']],
  budgets: [['Budgets', 'Ngân sách'], ['Says it when a budget is nearly spent, also the one of your agents', 'Báo khi ngân sách sắp hết, cả ngân sách của trợ lý']],
  books: [['The books', 'Sổ sách'], ['Writes the journal of yesterday, once a night', 'Mỗi đêm ghi sổ nhật ký của hôm trước']],
  held: [['Jobs of your agents', 'Việc của trợ lý'], ['Frees a job when whoever took it went quiet, and takes an agent one step back after a mistake', 'Trả lại việc khi trợ lý nhận rồi im lặng, và lùi trợ lý một bước sau khi làm sai']],
  phones: [['Your phones', 'Điện thoại'], ['Tells a phone what waits for you', 'Báo lên điện thoại việc đang chờ']],
  feeds: [['Other calendars', 'Lịch khác'], ['Reads when you are busy elsewhere', 'Đọc giờ bận của bạn ở lịch khác']],
  outnews: [['News from outside', 'Tin bên ngoài'], ['Fetches the stories of the subjects an owner picked', 'Lấy tin theo chủ đề chủ đã chọn']],
  rates: [['What other moneys are worth', 'Tỷ giá'], ['Writes down the rates of the day once an owner has turned it on', 'Ghi tỷ giá trong ngày khi chủ đã bật']],
  lists: [['Price lists of suppliers', 'Bảng giá nhà cung cấp'], ['Fetches the lists that stand on the web', 'Lấy các bảng giá trên mạng']],
  copy: [['Trying the backup', 'Thử bản sao lưu'], ['Once a week it makes a copy, opens it and compares', 'Mỗi tuần tạo một bản sao, mở ra và so lại']],
  thrown: [['Files we did not want', 'Tệp không nhận'], ['Deletes for good what somebody outside sent and we turned down', 'Xoá hẳn tệp bên ngoài gửi mà ta không nhận']],
  watch: [['Looking whether all is well', 'Xem mọi thứ có ổn không'], ['Says it when something is late or wrong', 'Báo khi có gì trễ hoặc hỏng']],
  mend: [['Mending by itself', 'Tự khắc phục'], ['Tries again what went wrong, step by step, and then tells a person', 'Thử lại từng bước khi có lỗi, rồi mới báo cho người phụ trách']],
  copies: [['Looking at the backups', 'Xem các bản sao lưu'], ['How old and how large they are, and whether they open', 'Cũ hay mới, lớn hay nhỏ, và có mở được không']],
  offsite: [['Looking at the copy in another place', 'Xem bản sao ngoài máy chủ'], ['Checks whether the newest copy arrived there', 'Kiểm tra bản sao mới nhất đã đến máy chủ khác chưa']],
  beat: [['The word to a watcher outside', 'Báo cho nơi canh bên ngoài'], ['Says every five minutes that this server is there', 'Cứ năm phút báo rằng máy chủ vẫn chạy']],
  send: [['Sending', 'Gửi đi'], ['Sends what waits to go outside', 'Gửi những gì đang chờ ra ngoài']],
  news: [['Newsletters', 'Thư gửi khách'], ['Sends letters to everybody who asked for them, as many a day as the mail limit leaves room for', 'Gửi thư cho người đã đăng ký, mỗi ngày trong mức email còn lại']],
  hiring: [['People who applied', 'Hồ sơ ứng tuyển'], ['Sends what was written to somebody who applied, and deletes papers when their time here is over', 'Gửi thư cho người ứng tuyển, và xoá hồ sơ khi hết hạn lưu']],
  desk: [['Agents on the shift desk', 'Trợ lý trực bàn trả lời'], ['Asks an agent to answer whoever waits on an account it has now', 'Nhờ trợ lý trả lời khách đang chờ ở tài khoản nó đang trực']],
  atwork: [['Agents at work', 'Trợ lý tự làm việc'], ['Runs waiting jobs for agents set to work here by themselves', 'Tự chạy các việc đang chờ của trợ lý làm việc tại đây']],
  'know-read': [['Knowledge reading', 'Đọc ghi chú nhanh'], ['Reads words from photos, voice notes, links, and files saved to Knowledge', 'Đọc chữ từ ảnh, ghi âm, liên kết và tệp đã lưu trong Kiến thức']],
}
