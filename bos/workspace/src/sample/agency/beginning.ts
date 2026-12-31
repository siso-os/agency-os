// origin: siso build. A made-up talent agency as a whole workspace to look around in: six departments, the people and agents in them, and what each
// module of an agency lays in it (parts.ts). Nobody and nothing in it exists. Fetched when it is asked for, never with the first page.
import { PEOPLE } from '@siso-blocks/bos'
import { bare, pick, zone } from '../../bare.ts'
import type { Held, House, Kind, Person, Room, Row } from '../../base/model.ts'
import { dayKey } from '../../fields/values.ts'
import { dayStart } from '../../base/words.ts'
import { FEW } from '../../own/block.ts'

/** What a module's part gets: the people that are there, a moment and a day so many days from today, and its words in the language of the house. */
export interface Agency { /** The address of a film or picture of the sample; nothing where they lie nowhere. */ media: (name: string) => string; now: number; house: House; currency: string; people: Person[]; /** The people of one department, its lead first. */ of: (team: Team) => Person[]; at: (days: number, hour?: number, minute?: number) => number; on: (days: number) => string; t: (en: string, vi: string) => string; /** What the parts before this one laid in it. */ held: Held }
export type Team = 'Shows' | 'Outreach' | 'Booking desk' | 'Content' | 'Talent care' | 'Office' | 'Agents'

const TEAMS: Record<Team, string> = { Shows: 'Buổi diễn', Outreach: 'Tìm người mới', 'Booking desk': 'Bàn đặt lịch', Content: 'Nội dung', 'Talent care': 'Chăm sóc nghệ sĩ', Office: 'Văn phòng', Agents: 'Trợ lý' }
type Line = [id: string, name: string, team: Team, role: [string, string], part?: Partial<Person> & { portrait?: string }]
/** The first of each department leads it. */
const WHO: Line[] = [
  ['iris', 'Iris Calloway', 'Office', ['Runs the agency', 'Điều hành công ty'], { access: 'owner', portrait: 'designer', phone: '+44 20 7946 0140', about: 'Reads the numbers at eight, then walks the floor.' }],
  ['bruno', 'Bruno Keller', 'Office', ['Money and contracts', 'Tiền và hợp đồng'], { boss: 'iris', portrait: 'accountant' }],
  ['yara', 'Yara Haddad', 'Office', ['People and hiring', 'Nhân sự'], { boss: 'iris', portrait: 'nurse' }],
  ['mateo', 'Mateo Rossi', 'Shows', ['Head of shows', 'Trưởng nhóm buổi diễn'], { boss: 'iris', portrait: 'sound engineer' }],
  ['june', 'June Park', 'Shows', ['Producer, evenings', 'Đạo diễn ca tối'], { boss: 'mateo' }],
  ['kofi', 'Kofi Mensah', 'Shows', ['Producer, days', 'Đạo diễn ca ngày'], { boss: 'mateo' }],
  ['elsa', 'Elsa Lindqvist', 'Shows', ['Studio and equipment', 'Phòng quay và thiết bị'], { boss: 'mateo', portrait: 'mechanic' }],
  ['dara', 'Dara Quinn', 'Outreach', ['Head of outreach', 'Trưởng nhóm tìm người'], { boss: 'iris', portrait: 'florist' }],
  ['nils', 'Nils Berg', 'Outreach', ['Finds new talent', 'Tìm nghệ sĩ mới'], { boss: 'dara' }],
  ['amina', 'Amina Diallo', 'Outreach', ['Finds new talent', 'Tìm nghệ sĩ mới'], { boss: 'dara' }],
  ['viktor', 'Viktor Hale', 'Outreach', ['Brands and partners', 'Nhãn hàng và đối tác'], { boss: 'dara', portrait: 'driver' }],
  ['rosa', 'Rosa Medina', 'Booking desk', ['Head of the desk', 'Trưởng bàn trả lời'], { boss: 'iris', portrait: 'chef' }],
  ['tariq', 'Tariq Aziz', 'Booking desk', ['Leads the night shift', 'Trưởng ca đêm'], { boss: 'rosa' }],
  ['mina', 'Mina Okada', 'Booking desk', ['Answers, mornings', 'Trả lời ca sáng'], { boss: 'rosa' }],
  ['lucas', 'Lucas Moreau', 'Booking desk', ['Answers, evenings', 'Trả lời ca tối'], { boss: 'rosa' }],
  ['petra', 'Petra Novak', 'Booking desk', ['Answers, evenings', 'Trả lời ca tối'], { boss: 'rosa' }],
  ['sami', 'Sami Farouk', 'Booking desk', ['Answers, nights', 'Trả lời ca đêm'], { boss: 'tariq', since: '-12' }],
  ['clara', 'Clara Vance', 'Content', ['Head of content', 'Trưởng nhóm nội dung'], { boss: 'iris' }],
  ['hugo', 'Hugo Brandt', 'Content', ['Films and cuts', 'Quay và dựng'], { boss: 'clara', portrait: 'warehouse lead' }],
  ['leila', 'Leila Santos', 'Content', ['Plans what goes out', 'Lên lịch đăng'], { boss: 'clara' }],
  ['oscar', 'Oscar Lind', 'Talent care', ['Looks after talent', 'Chăm sóc nghệ sĩ'], { boss: 'iris', portrait: 'lawyer' }],
  ['grace', 'Grace Obi', 'Talent care', ['Looks after talent', 'Chăm sóc nghệ sĩ'], { boss: 'oscar' }],
]
const HELP: Line[] = [
  ['scout', 'Scout', 'Agents', ['Finds people worth writing to', 'Tìm người đáng liên hệ'], { boss: 'dara', icon: 'Compass:info', budget: 9000 }],
  ['echo', 'Echo', 'Agents', ['Drafts answers for the desk', 'Soạn câu trả lời cho bàn'], { boss: 'rosa', icon: 'MessageCircle:action', budget: 14000, may: { customers: 'alone' } }],
  ['cue', 'Cue', 'Agents', ['Prepares run sheets', 'Chuẩn bị kịch bản buổi diễn'], { boss: 'mateo', icon: 'Clapperboard:warn', budget: 6000 }],
  ['reel', 'Reel', 'Agents', ['Cuts clips, writes captions', 'Cắt clip, viết lời'], { boss: 'clara', icon: 'Pencil:info', budget: 8000 }],
  ['penny', 'Penny', 'Agents', ['Checks payouts and bills', 'Kiểm tra chi trả và hoá đơn'], { boss: 'bruno', icon: 'Receipt:ok', budget: 4000 }],
]
/** Rooms: one for everybody, one for each department. */
const ROOMS: [id: string, en: string, vi: string, team?: Team][] = [['everyone', 'Everyone', 'Mọi người'], ['shows', 'Shows', 'Buổi diễn', 'Shows'], ['outreach', 'Outreach', 'Tìm người mới', 'Outreach'], ['desk', 'Booking desk', 'Bàn đặt lịch', 'Booking desk'], ['content', 'Content', 'Nội dung', 'Content'], ['care', 'Talent care', 'Chăm sóc nghệ sĩ', 'Talent care']]
const TASKS: [en: string, vi: string, who: string, state: 'todo' | 'doing' | 'done', due: number][] = [
  ['Order two spare lamps for Studio 2', 'Đặt hai bóng đèn dự phòng cho phòng quay 2', 'elsa', 'doing', 1], ['Write down what we do when the line drops', 'Viết ra cách làm khi mất kết nối', 'june', 'todo', 2],
  ['Ask the spring brand for its dates', 'Hỏi nhãn hàng mùa xuân về ngày tháng', 'viktor', 'doing', 0], ['Go over the first three weeks with Sami', 'Xem lại ba tuần đầu cùng Sami', 'rosa', 'todo', 3],
  ['New first page for the talent guide', 'Trang đầu mới cho sổ tay nghệ sĩ', 'grace', 'done', -1], ['Pick the ten clips of the month', 'Chọn mười clip của tháng', 'leila', 'todo', 4],
]

/** An agency keeps no shelf and has no counter, so what lives off goods is away: Marketing pushes what is in stock, Found reads the shop's pages. Its money is as anybody's: who owes, the cash book and the bank stand there.
 *  What only few businesses need is on, and what its people open all day stands first. */
const AWAY = ['till', 'goods', 'stock', 'buying', 'supply', 'deliver', 'after', 'shop', 'words', 'found', 'marketing', 'adverts', 'haravan'], FRONT = ['home', 'shows', 'studio', 'talent', 'cover', 'inbox', 'accounts', 'reach', 'money', 'partners', 'quests']

/** `media`: where its films and pictures lie. A copy of the kit has no such place, and shows the agency without them. */
export function beginning(house: Partial<House> = {}, media = '') {
  const now = Date.now(), lang = house.lang ?? 'en', t = (en: string, vi: string) => (lang === 'vi' ? vi : en)
  const at = (days: number, hour = 9, minute = 0) => { const one = new Date(dayStart(now)); one.setDate(one.getDate() + days); one.setHours(hour, minute); return one.getTime() }, on = (days: number) => dayKey(at(days, 12))
  const people = [...WHO, ...HELP].map(([id, name, team, role, { portrait, since, ...part } = {}]): Person => ({ id, name, role: t(...role), team: t(team, TEAMS[team]), email: team === 'Agents' ? '' : `${id}@papermoon.example`, access: 'member', presence: 'here', photo: PEOPLE.find((one) => one.name === portrait)?.url, toured: now, ...(team === 'Agents' ? { agent: true } : { zone: zone() }), ...(since ? { since: on(Number(since)) } : {}), ...part }))
  const start = bare({ name: 'Paper Moon', mark: 'Clapperboard', line: t('A made-up talent agency, to look around in', 'Một công ty quản lý nghệ sĩ dựng lên để xem thử'), head: '12 Lantern Yard, London E2 8AA\n+44 20 7946 0140', currency: 'GBP', upTo: 100000, /* A bill that goes out says where to pay: a made-up account. */ payto: { holder: 'Paper Moon', number: '00000000', bank: 'Sample Bank' }, ...house }), base = { ...start.house![0]!, me: 'iris', places: [...AWAY.map((id) => `-${id}`), ...[...FEW].filter((id) => !AWAY.includes(id)).map((id) => `+${id}`)], front: FRONT }
  const tasks = { ...start.table![0]!, by: 'iris' }, state = tasks.fields.find((one) => one.type === 'choice')!.id
  const row = TASKS.map(([en, vi, who, is, due], n): Row => ({ id: `ag-task-${n + 1}`, table: tasks.id, order: n + 1, by: 'iris', at: at(-3), made: at(-3), values: { name: t(en, vi), [state]: is, who: [who], due: on(due) } }))
  const room = ROOMS.map(([id, en, vi, team], n): Room => ({ id, name: t(en, vi), kind: 'room', people: people.filter((one) => !team || one.id === 'iris' || one.team === t(team, TEAMS[team]) || (one.agent && people.find((each) => each.id === one.boss)?.team === t(team, TEAMS[team]))).map((one) => one.id), order: n + 1, read: {} }))
  const initial: Held = { ...start, house: [base], person: people, table: [tasks], row, room }
  return { now, build(parts: ((a: Agency) => Held)[]) {
    let held = initial
    for (const part of parts) held = laid(held, part({ media: (name) => (media ? `${media}/${name}` : ''), now, house: held.house![0]!, currency: base.currency, people, of: (team) => people.filter((one) => one.team === t(team, TEAMS[team])), at, on, t, held }))
    return held
  } }
}
/** What a part brings stands behind what is there; what it says about the house, a person or anything else that is there already is put over it. */
function laid(held: Held, more: Held): Held {
  const all = { ...held } as Record<string, { id: string }[]>
  for (const [of, some] of Object.entries(more) as [Kind, { id: string }[]][]) {
    const over = new Map(some.map((one) => [one.id, one])), was = all[of] ?? []
    all[of] = [...was.map((one) => ({ ...one, ...over.get(one.id) })), ...some.filter((one) => !was.some((each) => each.id === one.id))]
  }
  return all as Held
}
export { pick }
