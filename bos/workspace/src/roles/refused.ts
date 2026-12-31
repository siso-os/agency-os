// origin: siso build. Why a role did not let something be done, in one sentence that names the role.
import type { Person } from '../base/model.ts'
import type { World } from '../base/line.ts'
import type { No } from './rights.ts'
import { limitsOf } from './rights.ts'

type Two = [en: string, vi: string]
export const PART_NAMES: Record<string, Two> = { customers: ['customers', 'khách hàng'], orders: ['orders', 'đơn hàng'], days: ['the calendar', 'lịch'], plan: ['the rota', 'lịch ca'], hours: ['hours', 'giờ làm'], wages: ['wages', 'lương'], owed: ['what customers owe', 'công nợ khách hàng'], bills: ['invoices and bills', 'hoá đơn'], docs: ['pages', 'trang tài liệu'], files: ['files', 'tệp'], checks: ['checklists', 'việc định kỳ'], numbers: ['numbers and goals', 'số liệu và mục tiêu'], screens: ['screens', 'màn hình'], boards: ['whiteboards', 'bảng trắng'], jobs: ['jobs for agents', 'việc của trợ lý'], outside: ['pages for customers', 'trang cho khách'], marketing: ['marketing', 'marketing'] }
const DOES = { add: ['add to', 'thêm vào'], change: ['change', 'sửa'], drop: ['take anything away from', 'xoá khỏi'] } as const
export function no(here: World, me: Person, why: No | undefined): string {
  const vi = here.one('house', 'house')?.lang === 'vi', names = [...new Set(limitsOf(here, me).flatMap(({ roles }) => roles.map((one) => one.name).filter(Boolean)))].map((one) => `“${one}”`), n = vi ? 1 : 0
  const role = names.length > 1 ? `${names.slice(0, -1).join(', ')} ${vi ? 'và' : 'and'} ${names.at(-1)}` : (names[0] ?? ''), who = vi ? `Vai trò ${role}` : names.length > 1 ? `The roles ${role} do` : `The role ${role} does`
  const say = (en: string, viet: string) => !names.length
    ? (vi ? `Bạn chưa có vai trò nên chưa thể ${viet}. Hãy nhờ chủ cấp vai trò.` : `Without a role you cannot ${en}. Ask the owner for one.`)
    : (vi ? `${who} không cho phép bạn ${viet}.` : `${who} not let you ${en}.`)
  if (why?.why === 'part' || why?.why === 'rows') { const what = why.why === 'rows' ? (why.name ?? (vi ? 'bảng này' : 'this table')) : PART_NAMES[why.name ?? '']?.[n] ?? ''; return say(`${DOES[why.does!][0]} ${what}`, `${DOES[why.does!][1]} ${what}`) }
  if (why?.why === 'column') return say(`change “${why.name}”`, `sửa “${why.name}”`)
  if (why?.why === 'unseen') return say('change a column you do not see', 'sửa cột mà bạn không xem được')
  if (why?.why === 'build') return say('change how a table is made', 'sửa cách lập bảng')
  if (why?.why === 'cuts') return say('change a price or take something off at the counter', 'đổi giá hoặc giảm giá tại quầy')
  if (why?.why === 'answer') return say('answer this, because part of it is hidden from you. An owner can', 'trả lời việc này vì có phần bạn không xem được. Chủ có thể trả lời')
  if (why?.why === 'agent') return say('give this agent a job, because it sees more than you do', 'giao việc cho trợ lý này vì trợ lý xem được nhiều hơn bạn')
  return say('do that', 'làm việc này')
}
