// origin: siso build. Who comes and who went in the made-up shop: a shop assistant who starts on Monday and is half way through what has to happen first, one whose
// last day was in the month before, the teams, and what somebody new at the counter may see. Each step stands there as it happened, so it is worked out and not set.
import { Box } from '../../base/box.ts'
import { memorySource } from '../../base/browser.ts'
import type { Doc, Held, House, Lang, Learned, Letter, Person, Role, Stay, StayDeed, StayLink, Team } from '../../base/model.ts'
import { write } from '../../docs/write.ts'
import { opened, send } from '../../print/letters.ts'
import { draftOf } from '../../roles/ready.ts'
import { usualSteps } from '../../people/ways-in.ts'
import { withCourses } from '../../ways/course.ts'
import { say } from './words.ts'
import { COURSE } from './ways.ts'
import { dayOf, midnight } from './year.ts'

const HOUR = 3_600_000, MINUTE = 60_000, DAY = 24 * HOUR
/** The next Monday that is still to come, and the 18th of the month before this one. */
export function comingDays(now: number): { first: string; left: string } {
  const day = new Date(now), ahead = ((8 - day.getDay()) % 7) || 7, before = new Date(day.getFullYear(), day.getMonth() - 1, 18, 12)
  return { first: dayOf(midnight(now, ahead)), left: dayOf(before.getTime()) }
}
export const lastMoment = (day: string) => new Date(`${day}T23:59:59`).getTime()
/** The two of them. They stand behind everybody else, so nobody's number changes. */
export function comers(lang: Lang, now: number): Person[] {
  const t = (en: string, vi: string) => say(lang, [en, vi]), { first, left } = comingDays(now), one = { team: t('Shops', 'Cửa hàng'), access: 'member' as const, presence: 'away' as const, boss: 'idris' }
  return [
    { ...one, id: 'nell', name: 'Nell Hadley', role: t('Shop assistant', 'Nhân viên bán hàng'), email: 'nell@hearthandloam.example', phone: '+44 20 7946 0131', since: first, roles: ['r-counter'] },
    { ...one, id: 'jory', name: 'Jory Pell', role: t('At the till', 'Thu ngân'), email: 'jory@hearthandloam.example', since: `${new Date(now).getFullYear() - 1}-02-10`, left: lastMoment(left) },
  ]
}
export function comingsOf(start: Held, { now, lang }: { now: number; lang: Lang }): Required<Pick<Held, 'stay' | 'role' | 'house' | 'doc' | 'letter'>> {
  const t = (en: string, vi: string) => say(lang, [en, vi]), at = (days: number, hour: number) => Math.min(now - 5 * MINUTE, midnight(now, days) + hour * HOUR), { first } = comingDays(now)
  const paper: Doc = { id: 'work-paper', parent: null, order: 30, title: t('Working at the counter: what we agree', 'Làm việc tại quầy: thoả thuận'), icon: 'FileText:action', by: 'nora', at: at(-6, 9), made: at(-6, 9), body: write(t(`## What the work is
You help customers in both shops, take payment at the till and keep the shelves full.
## Hours
Five days a week, Sunday is always off. The rota is told two weeks ahead.
## The first month
Either of us may end it with a week’s notice, and nobody has to say why.`, `## Công việc
Bạn giúp khách ở cả hai cửa hàng, thu tiền tại quầy và giữ kệ luôn đầy.
## Giờ làm
Năm ngày một tuần, chủ nhật luôn nghỉ. Lịch ca báo trước hai tuần.
## Tháng đầu tiên
Hai bên đều có thể dừng, báo trước một tuần, không cần nêu lý do.`)) }
  const doc = [...(start.doc ?? []), paper], box = new Box(memorySource(), { ...start, doc }); box.me = 'nora'
  const sent = send(box, { of: 'doc', id: paper.id, who: 'Nell Hadley', email: 'nell@hearthandloam.example', sign: true }, at(-1, 10)), made: Letter | undefined = typeof sent === 'string' ? undefined : { ...sent, id: 'letter-nell' }
  if (made && typeof sent !== 'string') opened(box, sent, at(-1, 19))
  const letter = made ? [{ ...(box.one('letter', typeof sent === 'string' ? '' : sent.id) ?? made), id: made.id }] : []
  const saw = (step: string, when: number): StayDeed => ({ id: `saw ${step} 0`, step, did: 'saw', by: '', at: when }), link = { by: 'nora', at: at(-4, 11), until: at(-4, 11) + 7 * DAY, opened: at(-4, 18), used: at(-4, 18) + 4 * MINUTE }, said = (value: string) => ({ value, by: 'nell', at: at(-3, 20) })
  const stay: Stay = {
    id: 'nell', first, by: 'nora', at: at(-1, 10), link, answers: { phone: said('+44 20 7946 0131'), near: said(t('My brother Alec, +44 20 7946 0177', 'Anh trai Alec, +44 20 7946 0177')), account: said('GB00 LOAM 0000 0012 3456') },
    steps: usualSteps(lang).map((one) => (one.id === 'paper' && made ? { ...one, paper: { letter: made.id, key: made.key, title: paper.title, at: made.at } } : one)),
    trail: [saw('link', link.at), saw('in', link.used), saw('form', at(-3, 20)), { id: 'said place', step: 'place', did: 'done', by: 'idris', at: at(-1, 16) }],
  }
  const tables = { all: ((of: string) => (start[of as 'table'] ?? [])) as unknown as Box['all'] }, stands = { by: 'nora', at: at(-30, 9) }, store = draftOf(tables, 'warehouse', lang === 'vi')
  const role: Role = { ...draftOf(tables, 'desk', lang === 'vi'), id: 'r-counter', course: COURSE, name: t('At the counter', 'Nhân viên quầy'), icon: 'Store', order: 1, by: 'nora', at: at(-30, 9) }
  // One who keeps the books and helps at the counter, and one with a role that the other one covers: both are worth a second look (`roles/really.ts`).
  const more: Role[] = [{ ...draftOf(tables, 'accounts', lang === 'vi'), id: 'r-books', order: 2, ...stands }, { ...store, id: 'r-store', order: 3, ...stands }, { ...store, id: 'r-pack', name: t('Packing', 'Đóng gói'), icon: 'Package', order: 4, opens: ['orders', 'tables', 'talk'], parts: { orders: { sees: 'all', change: true } }, ...stands }]
  const team = (id: string, name: string, tone: Team['tone'], lead: string, roles?: string[]): Team => ({ id, name, tone, lead, ...(roles ? { roles } : {}) })
  const house = start.house!.map((one): House => ({ ...one, teams: [team('g-shops', t('Shops', 'Cửa hàng'), 'action', 'idris', [role.id]), team('g-back', t('Back store', 'Kho'), 'warn', 'mai'), team('g-office', t('Office', 'Văn phòng'), 'info', 'nora'), team('g-online', t('Online', 'Trực tuyến'), 'ok', 'suki')], joins: { roles: [role.id] } }))
  // Three more who were invited anew: one has not opened it, one let it run out, one was called back because it went to an old address.
  const again = (id: string, days: number, more: Partial<StayLink> = {}): Stay => ({ id, steps: [], trail: [], link: { by: 'nora', at: at(days, 10), until: at(days, 10) + 7 * DAY, ...more }, by: 'nora', at: at(days, 10) })
  // One is half way through the course at the counter, one finished it, and one who has been here for long began it because they wanted to.
  const course = doc.find((one) => one.id === COURSE)?.course, learned = (n: number, from: number, done?: number): Learned => ({ read: Object.fromEntries((course?.parts ?? []).slice(0, n).map((id, k) => [id, from + k * 9 * MINUTE])), ...(done ? { picks: Object.fromEntries((course?.asks ?? []).map((one) => [one.id, one.right])), done } : {}) })
  const been = (id: string, went: Learned): Stay => ({ id, steps: [], trail: [], went: { [COURSE]: went }, by: id, at: at(-20, 15) }), newest: Stay = { ...stay, went: { [COURSE]: learned(2, at(-2, 19)) } }
  box.put('role', role); const steps = withCourses(box, newest, box.one('person', 'nell') ?? comers(lang, now)[0]!)
  return { stay: [steps ? { ...newest, steps } : newest, been('lena', learned(5, at(-30, 15), at(-30, 16))), been('duc', learned(3, at(-20, 15))), again('suki', -2), again('finn', -12), again('mai', -5, { off: at(-5, 15) })], role: [...(start.role ?? []), role, ...more], house, doc, letter: [...(start.letter ?? []), ...letter] }
}
