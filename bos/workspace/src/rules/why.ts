// origin: siso build. A step and why it did not work, in words anybody reads: for the page of a rule, and for whoever is told when one fails.
import type { Doing, Lang } from '../base/model.ts'

export const DOES: Record<Doing, [en: string, vi: string]> = {
  tell: ['Tell somebody', 'Báo cho ai đó'], say: ['Write in a room', 'Viết vào phòng chat'], set: ['Change the row', 'Đổi dòng này'], add: ['Add a row', 'Thêm một dòng'],
  job: ['Give an agent a job', 'Giao việc cho trợ lý'], list: ['Start a checklist', 'Bắt đầu một danh sách'], write: ['Write to the customer', 'Nhắn cho khách'], page: ['Make a page', 'Tạo một trang'],
  give: ['Give the customer to somebody', 'Giao khách cho ai đó'], send: ['Send to a web address', 'Gửi tới địa chỉ web'], wait: ['Wait', 'Chờ'], if: ['Only if, otherwise', 'Chỉ khi, nếu không thì'], each: ['For each', 'Với mỗi dòng'],
}

const WHY: Record<string, [en: string, vi: string]> = {
  rule_off: ['the automation was switched off', 'tự động hoá đã tắt'], row_gone: ['the record is gone', 'dòng không còn nữa'], bill_paid: ['the bill was paid', 'hoá đơn đã trả'],
  stopped: ['the customer asked not to be written to', 'khách đã yêu cầu không nhắn nữa'], manual: ['somebody stopped it', 'có người đã dừng'], quiet: ['quiet hours, it goes on in the morning', 'giờ yên tĩnh, sáng mai chạy tiếp'],
  job: ['an agent is still at work on it', 'trợ lý vẫn đang làm'],
  room_gone: ['the room is gone', 'phòng chat không còn'], table_gone: ['the table is gone', 'bảng không còn'], agent_gone: ['the agent is gone', 'trợ lý không còn'], list_gone: ['the checklist is gone', 'danh sách không còn'],
  field_gone: ['the field is gone', 'cột không còn'], nobody: ['there is nobody to tell', 'không có ai để báo'], no_contact: ['there is no number or address for them', 'chưa có số hay địa chỉ của khách'],
  address: ['that is not a web address', 'địa chỉ web không đúng'], missing_date: ['the date is empty', 'ngày đang trống'], order_gone: ['the order is gone', 'đơn hàng không còn'], thread_gone: ['the conversation is gone', 'hội thoại không còn'],
  wait_zero: ['there is no time to wait set', 'chưa chọn chờ bao lâu'], missing: ['what it needs is gone', 'thứ cần dùng không còn'], error: ['something went wrong', 'đã có lỗi'],
}
export const whySaid = (why: string, lang: Lang): string => { const words = WHY[why] ?? WHY.error!; return lang === 'vi' ? words[1] : words[0] }
