// origin: siso build. How a quest is said: whom it is for, how it counts, how far somebody is, how long there is.
import { getLocale, intlLocale } from '@siso-blocks/ui'
import type { Department, House, Person, Quest, QuestWork } from '../base/model.ts'
import { count, to, words } from '../base/words.ts'
import { doable } from './measures.ts'
import type { Stand } from './quests.ts'

export const useSay = words(
  { everybody: 'Everybody', morning: 'mornings', evening: 'evenings', night: 'nights', day: 'Every day', week: 'Every week', month: 'Every month', once: 'Once', 'only-day': 'Today only', 'only-week': 'This week only', 'only-month': 'This month only', self: 'Counts itself', eye: 'Show it', shown: 'Shown and looked at', looked: 'Waiting to be looked at', done: 'Done', unknown: 'Cannot be counted right now', again: 'Not yet: {why}', of: '{n} of {all}', until: 'until {day}', today: 'until tonight', left: '{n} left', first: 'Not begun',
    task: 'Tasks you finish', check: 'Checklists you finish', answer: 'Customers you answer', line: 'Messages you write to customers', order: 'Orders you pack', cover: 'Shifts you take over', thanks: 'Thank-yous you say', clean: 'Days without a return, a late list or a mistake', show: 'Shows you are on, held to the end', reach: 'First messages you send to somebody new', known: 'Customers from partners you register', handover: 'Shifts you hand over', commission: 'Made-to-order pieces you finish', within: 'within {n} min', look: 'A picture or a link that gets looked at',
    'go-task': 'Open the tasks', 'go-check': 'Open the checklists', 'go-answer': 'Open the inbox', 'go-line': 'Open the inbox', 'go-order': 'Open the orders', 'go-cover': 'Open the rota', 'go-thanks': 'Say thank you', 'go-show': 'Open the shows', 'go-reach': 'Open the outreach', 'go-known': 'Open the partners', 'go-handover': 'Open the shift desk', 'go-commission': 'Open made to order', points: 'point|points', somebody: 'Somebody', in: 'in {team}' },
  { everybody: 'Mọi người', morning: 'ca sáng', evening: 'ca tối', night: 'ca đêm', day: 'Mỗi ngày', week: 'Mỗi tuần', month: 'Mỗi tháng', once: 'Một lần', 'only-day': 'Chỉ hôm nay', 'only-week': 'Chỉ tuần này', 'only-month': 'Chỉ tháng này', self: 'Tự đếm', eye: 'Gửi kết quả', shown: 'Có người xem', looked: 'Đang chờ xem', done: 'Đã xong', unknown: 'Hiện chưa đếm được', again: 'Chưa được: {why}', of: '{n} trên {all}', until: 'đến {day}', today: 'đến tối nay', left: 'còn {n}', first: 'Chưa bắt đầu',
    task: 'Việc bạn làm xong', check: 'Danh sách việc bạn làm xong', answer: 'Khách bạn trả lời', line: 'Tin bạn viết cho khách', order: 'Đơn bạn đóng gói', cover: 'Ca bạn làm thay', thanks: 'Lời cảm ơn bạn gửi', clean: 'Ngày không có hàng trả lại, việc trễ hay sai sót', show: 'Buổi diễn bạn có mặt đến hết', reach: 'Tin đầu tiên bạn gửi cho người mới', known: 'Khách từ đối tác bạn ghi nhận', handover: 'Ca bạn bàn giao', commission: 'Món đặt riêng bạn làm xong', within: 'trong {n} phút', look: 'Ảnh hoặc đường dẫn, có người xem',
    'go-task': 'Mở việc cần làm', 'go-check': 'Mở danh sách việc', 'go-answer': 'Mở hộp thư', 'go-line': 'Mở hộp thư', 'go-order': 'Mở đơn hàng', 'go-cover': 'Mở lịch ca', 'go-thanks': 'Nói cảm ơn', 'go-show': 'Mở buổi diễn', 'go-reach': 'Mở trang tìm khách', 'go-known': 'Mở đối tác', 'go-handover': 'Mở bàn trực', 'go-commission': 'Mở đặt làm riêng', points: 'điểm|điểm', somebody: 'Một người', in: 'ở {team}' },
)
export type Say = ReturnType<typeof useSay>
const WHERE: Record<Exclude<QuestWork, 'clean'>, string> = { task: to('tables'), check: to('checks'), answer: to('inbox'), line: to('inbox'), order: to('orders'), cover: to('rota'), thanks: to('wins', 'new'), show: to('shows'), reach: to('reach'), known: to('partners'), handover: to('cover'), commission: to('bespoke') }
/** Where it is done: the page, and what stands on the button. Nothing for what is only kept. */
export const goFor = (say: Say, house: Pick<House, 'places'>, { counts }: Quest): { href: string; label: string } | undefined => (counts.by === 'eye' || counts.what === 'clean' || !(counts.what in WHERE) || !doable(house, { counts }) ? undefined : { href: WHERE[counts.what], label: say[`go-${counts.what}`] })
export const fill = (words: string, given: Record<string, string | number>) => words.replace(/\{(\w+)\}/g, (_, key: string) => String(given[key] ?? ''))
const capital = (words: string) => words.charAt(0).toUpperCase() + words.slice(1)
export function whom(say: Say, one: Pick<Quest, 'for'>, people: ReadonlyMap<string, Person>, depts: readonly Department[] = []): string {
  const { team, dept, part, who } = one.for, names = who?.map((id) => people.get(id)?.name ?? '').filter(Boolean)
  return capital([names?.length ? (names.length > 2 ? `${names[0]!} +${names.length - 1}` : names.join(', ')) : depts.find((each) => each.id === dept)?.name ?? team ?? '', part ? say[part] : ''].filter(Boolean).join(', ')) || say.everybody
}
/** A round that ends with the first is this one only. */
export const often = (say: Say, one: Pick<Quest, 'per' | 'until'>) => (one.per === 'once' || !one.until ? say[one.per] : say[`only-${one.per}`])
export const counted = (say: Say, { counts }: Pick<Quest, 'counts'>) => (counts.by === 'eye' ? say.look : [say[counts.what] ?? say.unknown, counts.within ? fill(say.within, { n: counts.within }) : ''].filter(Boolean).join(' '))
export const dayWord = (day: string, how: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short' }) => new Intl.DateTimeFormat(intlLocale(getLocale()), { ...how, timeZone: 'UTC' }).format(new Date(`${day}T00:00:00Z`))
export const until = (say: Say, one: Stand, today: string) => (one.ends <= today ? say.today : one.ends.startsWith('9999') ? '' : fill(say.until, { day: dayWord(one.ends) }))
export function far(say: Say, one: Stand): string {
  if (one.is === 'done') return say.done
  if (one.is === 'looked') return say.looked
  if (one.is === 'unknown') return say.unknown
  if (one.is === 'again') return fill(say.again, { why: one.done?.said ?? '' })
  return one.quest.counts.by === 'eye' ? say.eye : fill(say.of, { n: one.have ?? 0, all: one.quest.need })
}
export const pointsSaid = (say: Say, n: number) => count(n, say.points)
