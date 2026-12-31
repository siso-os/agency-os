// origin: own build. The twelve helpers. Preview the steps available here, including optional jobs and checklists.
import type { Act, Lang, Rule } from '../base/model.ts'
import { count } from '../base/words.ts'

type Has = (action: Act['do']) => boolean
interface Said { name: string; when: string; does: string | ((has: Has) => string); why?: string; did: string }
const helpers: Record<string, Record<Lang, Said>> = {
  closed: {
    en: { name: 'Night Porter', when: 'A customer writes after hours', does: 'Replies that you’re closed and will answer in the morning', why: 'message came in after hours|messages came in after hours', did: 'reply|replies' },
    vi: { name: 'Trực Đêm', when: 'Khách nhắn ngoài giờ', does: 'Báo đã đóng cửa và hẹn trả lời vào sáng mai', why: 'tin nhắn đến ngoài giờ', did: 'lần trả lời' },
  },
  'late-bill': {
    en: { name: 'Gentle Nudge', when: 'An invoice goes overdue', does: has => has('job') ? (has('tell') ? 'Alerts owners and requests a reminder draft for review' : 'Requests a reminder draft for review') : 'Alerts owners with the amount and due date', why: 'invoice went overdue|invoices went overdue', did: 'late invoice spotted|late invoices spotted' },
    vi: { name: 'Nhắc Khéo', when: 'Hoá đơn quá hạn', does: has => has('job') ? (has('tell') ? 'Báo chủ và nhờ trợ lý soạn lời nhắc để duyệt' : 'Nhờ trợ lý soạn lời nhắc để duyệt') : 'Báo chủ số tiền và hạn thanh toán', why: 'hoá đơn quá hạn', did: 'hoá đơn đã báo' },
  },
  'low-third-time': {
    en: { name: 'Shelf Keeper', when: 'Stock falls below minimum', does: has => 'Alerts owners each time. From the third drop, flags the minimum for review' + (has('job') ? ' and asks for a new one' : ''), why: 'item ran low|items ran low', did: 'stock alert|stock alerts' },
    vi: { name: 'Giữ Kệ', when: 'Tồn kho dưới mức tối thiểu', does: has => 'Báo chủ mỗi lần. Từ lần thứ ba, nhắc xem lại định mức' + (has('job') ? ' và nhờ trợ lý đề xuất mức mới' : ''), why: 'mặt hàng sắp hết', did: 'lần báo tồn kho' },
  },
  urgent: {
    en: { name: 'Red Phone', when: 'A chat message contains {words}', does: 'Alerts owners with the sender and message', why: 'urgent message|urgent messages', did: 'alert|alerts' },
    vi: { name: 'Điện Thoại Đỏ', when: 'Tin nhắn có từ {words}', does: 'Báo chủ tên người gửi và nội dung tin nhắn', why: 'tin nhắn gấp', did: 'lần báo' },
  },
  first: {
    en: { name: 'Front Door', when: 'A customer writes for the first time', does: 'Assigns the conversation and sends a welcome reply', why: 'new customer wrote|new customers wrote', did: 'welcome|welcomes' },
    vi: { name: 'Mở Cửa', when: 'Khách nhắn lần đầu', does: 'Giao cuộc trò chuyện cho người phụ trách và gửi lời chào', why: 'khách mới nhắn', did: 'lời chào' },
  },
  'quote-followup': {
    en: { name: 'Second Knock', when: 'You send a quote', does: 'Follows up after 3 days without a reply. Alerts owners either way', why: 'quote went quiet|quotes went quiet', did: 'quote tracked|quotes tracked' },
    vi: { name: 'Gõ Lần Nữa', when: 'Bạn gửi báo giá', does: 'Báo chủ khi khách trả lời. Nếu sau 3 ngày chưa có hồi âm, nhắn lại cho khách và báo chủ', why: 'báo giá chưa hồi âm', did: 'báo giá đã theo dõi' },
  },
  'bad-asked': {
    en: { name: 'The Mender', when: 'A customer rates their experience', does: has => 'Below 3/5, alerts owners' + (has('add') ? ', adds a task' : '') + (has('job') ? ', requests a draft reply' : '') + (has('say') ? '. Shares other scores in chat' : '. Sends other scores to owners'), why: 'low rating|low ratings', did: 'rating reviewed|ratings reviewed' },
    vi: { name: 'Người Vá', when: 'Khách chấm điểm trải nghiệm', does: has => 'Dưới 3/5, báo chủ' + (has('add') ? ', tạo việc cần làm' : '') + (has('job') ? ', nhờ soạn phản hồi' : '') + (has('say') ? '. Điểm khác gửi vào nhóm' : '. Điểm khác gửi cho chủ'), why: 'khách chưa hài lòng', did: 'đánh giá đã đọc' },
  },
  'new-client-weeks': {
    en: { name: 'Red Carpet', when: 'You add a new client', does: 'Sends a welcome, checks in after 3 days and reminds owners after 2 weeks', why: 'new client|new clients', did: 'client welcomed|clients welcomed' },
    vi: { name: 'Thảm Đỏ', when: 'Bạn thêm khách hàng mới', does: 'Gửi lời chào, hỏi thăm sau 3 ngày và nhắc chủ sau 2 tuần', why: 'khách mới', did: 'khách đã đón' },
  },
  monday: {
    en: { name: 'Monday Drum', when: 'Every Monday at 9 am', does: 'Asks in chat which 3 things the team will finish this week', did: 'Monday post|Monday posts' },
    vi: { name: 'Trống Thứ Hai', when: '9 giờ sáng thứ Hai hằng tuần', does: 'Hỏi cả nhóm trong chat xem tuần này sẽ xong 3 việc gì', did: 'tin nhắn thứ Hai' },
  },
  month: {
    en: { name: 'Storyteller', when: 'The first of each month at 8 am', does: 'Creates a page to review last month', did: 'page created|pages created' },
    vi: { name: 'Kể Chuyện', when: '8 giờ sáng ngày đầu tháng', does: 'Tạo trang tổng kết tháng vừa qua', did: 'trang đã tạo' },
  },
  joins: {
    en: { name: 'Welcome Party', when: 'A teammate joins', does: has => has('list') ? (has('say') ? 'Starts a checklist and welcomes them in chat' : 'Starts a checklist for them') : 'Welcomes them in team chat', why: 'person joined|people joined', did: 'welcome|welcomes' },
    vi: { name: 'Đội Chào Mừng', when: 'Có đồng nghiệp mới', does: has => has('list') ? (has('say') ? 'Mở danh sách việc cần làm và chào mừng trong nhóm' : 'Mở danh sách việc cho người mới') : 'Gửi lời chào mừng vào nhóm', why: 'người mới', did: 'lần chào đón' },
  },
  late: {
    en: { name: 'Time Keeper', when: 'A task is one day overdue', does: 'Reminds the person responsible and asks what they need', why: 'task ran late|tasks ran late', did: 'reminder|reminders' },
    vi: { name: 'Giữ Giờ', when: 'Công việc trễ hạn một ngày', does: 'Nhắc người phụ trách và hỏi họ cần gì để hoàn thành', why: 'việc bị trễ', did: 'lần nhắc' },
  },
}
export const helperIds = Object.keys(helpers)
const LAST: Record<Lang, string> = { en: 'Last week', vi: 'Tuần trước' }
export function helper(id: string, lang: Lang, n = 0, rule?: Pick<Rule, 'when' | 'then'>) {
  const one = helpers[id]?.[lang]
  if (!one) return
  const terms = rule?.when.is === 'said' ? rule.when.words : lang === 'vi' ? 'gấp, hỏng, sập' : 'urgent, down, broken'
  const has: Has = action => !!rule?.then.some(step => step.do === action || (step.do === 'if' && [...step.yes, ...(step.no ?? [])].some(a => a.do === action)))
  return { id, n, name: one.name, when: one.when.replace('{words}', terms), does: typeof one.does === 'string' ? one.does : one.does(has),
    did: one.did, why: n && one.why ? `${LAST[lang]}: ${count(n, one.why, lang)}` : '' }
}
