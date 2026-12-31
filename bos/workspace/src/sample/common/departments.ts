// origin: siso build. Common's four teams as departments, so that the page of the company shows a company: who leads each, who is in it, and the goal it works on.
import type { Department, Held, Lang } from '../../base/model.ts'

type Told = Pick<Department, 'mark' | 'tone' | 'room'> & { head: string; name: [string, string]; line: [string, string]; goal?: string; menu: string[] }
/** By the team as it stands with each person. */
const TEAMS: Record<string, Told> = {
  Delivery: { head: 'priya', name: ['Delivery', 'Thực hiện'], line: ['Projects, site visits and the workshop', 'Dự án, việc tại chỗ và xưởng'], mark: 'tables', tone: 'action', room: 'workshop', goal: 'g-tasks', menu: ['tables', 'calendar', 'checks', 'stock', 'daily'] },
  Customers: { head: 'hana', name: ['Customers', 'Khách hàng'], line: ['Messages, calls and what they ask after', 'Tin nhắn, cuộc gọi và hỏi thăm khách'], mark: 'inbox', tone: 'info', room: 'support-desk', goal: 'g-new', menu: ['inbox', 'customers', 'calls', 'after'] },
  Product: { head: 'leo', name: ['Product and web', 'Sản phẩm và web'], line: ['The website, the shop and its pictures', 'Trang web, cửa hàng và hình ảnh'], mark: 'site', tone: 'ok', room: 'editing-suite', menu: ['site', 'goods', 'boards', 'files'] },
  Office: { head: 'tom', name: ['Office', 'Văn phòng'], line: ['Money, contracts, people and hiring', 'Tiền, hợp đồng, nhân sự và tuyển dụng'], mark: 'money', tone: 'neutral', room: 'bookkeeping', goal: 'g-spring', menu: ['money', 'pay', 'yes', 'numbers', 'people'] },
}

export function departmentsOf(held: Held, at: number, lang: Lang): Required<Pick<Held, 'department'>> {
  const say = ([en, vi]: [string, string]) => (lang === 'vi' ? vi : en), people = (held.person ?? []).filter((one) => !one.left && !one.agent && one.access !== 'owner')
  return { department: Object.entries(TEAMS).map(([team, { name, line, goal, menu, ...rest }], order): Department => ({
    ...rest, id: team.toLowerCase(), name: say(name), line: say(line), teams: [team], people: people.filter((one) => one.team === team).map((one) => one.id),
    menu: menu.map((id) => ({ id })), home: ['figure', 'on', 'asks', 'late', 'goals', 'wins'], ...(goal ? { figure: `goal:${goal}` } : {}), order, by: 'ines', at,
  })) }
}
