// origin: siso build. What a workspace opens with the first time: you, one page, one table, one room.
import { newId, type Choice, type Held, type House, type Person, type Table, type Tone } from './base/model.ts'
import { write } from './docs/write.ts'

export const zone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
export const pick = (...all: [id: string, label: string, tone: Tone][]): Choice[] => all.map(([id, label, tone]) => ({ id, label, tone }))
export const HOUSE: House = { id: 'house', name: 'Workspace', mark: 'Layers', look: 'harbour', mode: 'system', currency: 'USD', zone: 'UTC', lang: 'en', ground: 'mountain road', places: [], me: 'me' }

/** A new workspace for a real business: hand it the name and who is opening it. */
export function bare(house: Partial<House> = {}, me: Partial<Person> = {}): Held {
  const now = Date.now(), you: Person = { id: 'me', name: 'You', role: 'Owner', team: '', email: '', access: 'owner', presence: 'here', ...me }, t = (en: string, vi: string) => (house.lang === 'vi' ? vi : en), state = newId(), table = 'tasks'
  const tasks: Table = { id: table, name: t('Tasks', 'Công việc'), one: t('Task', 'Việc'), icon: 'ListTodo:action', order: 1, by: you.id, at: now, fields: [{ id: 'name', name: t('Task', 'Việc'), type: 'text' }, { id: state, name: t('State', 'Trạng thái'), type: 'choice', options: pick(['todo', t('To do', 'Cần làm'), 'neutral'], ['doing', t('Doing', 'Đang làm'), 'info'], ['done', t('Done', 'Xong'), 'ok']) }, { id: 'who', name: t('Who', 'Người'), type: 'person' }, { id: 'due', name: t('Due', 'Hạn'), type: 'date', due: true }, { id: 'rank', name: t('Priority', 'Mức gấp'), type: 'choice', options: pick(['high', t('High', 'Cao'), 'crit'], ['mid', t('Middle', 'Vừa'), 'warn'], ['low', t('Low', 'Thấp'), 'neutral']) }, { id: 'part', name: t('Part of', 'Thuộc việc'), type: 'link', to: table }], views: [{ id: 'all', name: t('Everything', 'Tất cả'), kind: 'grid', tests: [], sort: [], hidden: [] }, { id: 'board', name: t('Board', 'Bảng thẻ'), kind: 'board', group: state, tests: [], sort: [], hidden: [] }, { id: 'days', name: t('Calendar', 'Lịch'), kind: 'calendar', date: 'due', tests: [], sort: [], hidden: [] }] }
  return {
    house: [{ ...HOUSE, zone: zone(), ...house, me: you.id }], person: [you], table: [tasks],
    doc: [{ id: 'welcome', parent: null, order: 1, title: t('Start here', 'Bắt đầu ở đây'), icon: 'Compass:action', cover: 'harbour', by: you.id, at: now, made: now, star: true, body: write(t('! action Lightbulb | This page is yours. Change it, or throw it away.\n## Three things to try\n[ ] Press **/** on an empty line: a heading, a list, a picture, a table\n[ ] Press **@** to mention a person, a page or a row\n[ ] Press **Ctrl K** from anywhere to find something or start it\n## Your first table\n::view tasks all', '! action Lightbulb | Trang này là của bạn. Hãy sửa, hoặc bỏ đi.\n## Ba điều nên thử\n[ ] Nhấn **/** ở dòng trống: tiêu đề, danh sách, ảnh, bảng\n[ ] Nhấn **@** để nhắc đến người, trang hoặc dòng\n[ ] Nhấn **Ctrl K** ở bất cứ đâu để tìm hoặc tạo mới\n## Bảng đầu tiên\n::view tasks all')) }],
    room: [{ id: 'everyone', name: t('Everyone', 'Mọi người'), kind: 'room', people: [you.id], order: 1, read: {} }],
  }
}
