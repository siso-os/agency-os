// origin: siso build. A made-up company in full swing, to look around in; nobody and nothing in it exists. A real start is in bare.ts.
import { HOUSE, pick, zone } from './bare.ts'
import { numbers } from './sample-numbers.ts'
import { PEOPLE } from '@siso-blocks/bos'
import { newId, type Choice, type Day, type Doc, type Field, type Held, type House, type Lang, type Start, type Kept, type Message, type Person, type Remark, type Room, type Row, type Table, type Tone } from './base/model.ts'
import { dayStart } from './base/words.ts'
import { write } from './docs/write.ts'
import { dayKey, isDone } from './fields/values.ts'
import { deeds } from './sample-deeds.ts'
import { counter } from './sample-till.ts'
import { marketed } from './sample-marketing.ts'
import { gated } from './sample-yes.ts'
import { written } from './sample-docs.ts'
import { pasts } from './sample-past.ts'
import { inbox } from './sample-inbox.ts'
import { outside, sofia } from './sample-outside.ts'
import { boards, lists, rules } from './sample-more.ts'
import { agents, work } from './sample-work.ts'
import { rota } from './sample-rota.ts'
import { screens } from './sample-screens.ts'
import { begun, road, thanked } from './sample-wins.ts'
import { called } from './sample-calls.ts'
import { storeroom } from './sample-stock.ts'
import { bought } from './sample-buying.ts'
import { asked as offers } from './sample-supply.ts'
import { ordered } from './sample-orders.ts'
import { banked } from './sample-bank.ts'
import { afterOf } from './sample/common/after.ts'
import { dailyOf } from './sample/common/daily.ts'
import { deliverOf } from './sample/common/deliver.ts'
import { departmentsOf } from './sample/common/departments.ts'
import { flowOf } from './sample/common/flow.ts'
import { foundOf } from './sample/common/found.ts'
import { picturesAt } from './sample/common/pictures.ts'
import { payOf } from './sample/common/pay.ts'
import { COMMON_STORES } from './sample/common/stock.ts'
import { waysOf } from './sample/common/ways.ts'
import { wordsOf } from './sample/common/words.ts'
import { newsSample } from './briefingnews/sample.ts'

const HOUR = 3_600_000
/** So many days from today, at an hour. */
const day = (days: number, hour = 9, minute = 0) => { const at = new Date(dayStart(Date.now())); at.setDate(at.getDate() + days); return at.getTime() + hour * HOUR + minute * 60_000 }
const on = (days: number) => dayKey(day(days))
const photo = (name: string) => PEOPLE.find((one) => one.name === name)?.url

const PERSON = (id: string, name: string, role: string, team: string, picture: string, part: Partial<Person> = {}): Person => ({ id, name, role, team, email: `${id}@common.example`, photo: photo(picture), access: 'member', presence: 'here', ...part })
const people = (): Person[] => [
  PERSON('ines', 'Ines Moreau', 'Runs the company', 'Office', 'designer', { access: 'owner', zone: zone(), phone: '+44 20 7946 0101', cover: 'terrazzo and brass', about: 'Started Common in a spare room. Reads every customer note on Friday.' }),
  PERSON('tom', 'Tom Becker', 'Money and contracts', 'Office', 'accountant', { boss: 'ines', away: { until: dayKey(day(2)), cover: 'priya' }, zone: 'Europe/Berlin', presence: 'away', about: 'Ask before you sign. Answers the same day.' }),
  PERSON('priya', 'Priya Nair', 'Projects', 'Delivery', 'lawyer', { boss: 'ines', zone: 'Asia/Kolkata', cover: 'law library', about: 'Keeps the plan honest.' }),
  PERSON('marcus', 'Marcus Reid', 'Operations', 'Delivery', 'warehouse lead', { boss: 'priya', zone: 'Europe/London' }),
  PERSON('linh', 'Linh Tran', 'On site', 'Delivery', 'driver', { boss: 'priya', zone: 'Asia/Ho_Chi_Minh', presence: 'away' }),
  PERSON('hana', 'Hana Sato', 'Customers', 'Customers', 'florist', { boss: 'ines', zone: 'Europe/Lisbon', cover: 'plant nursery', about: 'First voice a customer hears. Last one too.' }),
  PERSON('leo', 'Leo Park', 'Product and web', 'Product', 'sound engineer', { boss: 'priya', zone: 'America/New_York' }),
  PERSON('amara', 'Amara Okafor', 'People and hiring', 'Office', 'nurse', { boss: 'tom', hours: 30, zone: 'Africa/Lagos' }),
  PERSON('noor', 'Noor Aziz', 'Learning the workshop', 'Delivery', 'mechanic', { boss: 'priya', since: dayKey(day(-1)), about: 'Fixes bicycles at the weekend.' }),
  ...agents,
]

const s = (lang: Lang, en: string, vi: string) => (lang === 'vi' ? vi : en)
const field = (id: string, name: string, type: Field['type'], part: Partial<Field> = {}): Field => ({ id, name, type, ...part })
const view = (id: string, name: string, kind: Table['views'][number]['kind'], part: Partial<Table['views'][number]> = {}) => ({ id, name, kind, tests: [], sort: [], hidden: [], ...part })
const tables = (lang: Lang = 'en'): Table[] => [
  { id: 'projects', name: s(lang, 'Projects', 'Dự án'), one: s(lang, 'Project', 'Dự án'), icon: 'Rocket:action', order: 1, by: 'priya', at: day(-2), star: true, fields: [
    field('name', s(lang, 'Project', 'Dự án'), 'text'), field('state', s(lang, 'State', 'Trạng thái'), 'choice', { options: pick(['idea', s(lang, 'Idea', 'Ý tưởng'), 'neutral'], ['doing', s(lang, 'Doing', 'Đang làm'), 'info'], ['check', s(lang, 'Checking', 'Đang kiểm'), 'warn'], ['stuck', s(lang, 'Stuck', 'Bị kẹt'), 'crit'], ['done', s(lang, 'Done', 'Hoàn thành'), 'ok']) }), field('who', s(lang, 'Who', 'Người phụ trách'), 'person'), field('done', s(lang, 'Progress', 'Tiến độ'), 'percent'), field('from', s(lang, 'Start', 'Bắt đầu'), 'date'), field('until', s(lang, 'Due', 'Hạn chót'), 'date', { due: true }), field('budget', s(lang, 'Budget', 'Ngân sách'), 'money'), field('spent', s(lang, 'Spent', 'Đã chi'), 'money'), field('left', s(lang, 'Left', 'Còn lại'), 'sum', { sum: lang === 'vi' ? '{Ngân sách} - {Đã chi}' : '{Budget} - {Spent}', currency: 'USD' }), field('company', s(lang, 'For', 'Khách hàng'), 'link', { to: 'companies' }), field('clocked', s(lang, 'Clocked', 'Giờ đã ghi'), 'live', { live: 'hours' }), field('cover', s(lang, 'Picture', 'Ảnh bìa'), 'picture'), field('about', s(lang, 'About', 'Mô tả'), 'long')],
    views: [view('all', s(lang, 'Everything', 'Tất cả'), 'grid', { hidden: ['cover', 'about'], group: 'state' }), view('board', s(lang, 'By state', 'Theo trạng thái'), 'board', { group: 'state', cover: 'cover', hidden: ['cover', 'spent', 'left', 'from'] }), view('time', s(lang, 'Timeline', 'Tiến trình'), 'timeline', { date: 'from', until: 'until' }), view('cards', s(lang, 'Cards', 'Thẻ'), 'gallery', { cover: 'cover', hidden: ['cover', 'spent', 'left', 'from'] }), view('money', s(lang, 'Money', 'Ngân sách'), 'chart', { group: 'state', figure: 'budget' })] },
  { id: 'tasks', name: s(lang, 'Tasks', 'Công việc'), one: s(lang, 'Task', 'Công việc'), use: 'tasks', icon: 'ListTodo:ok', order: 2, by: 'priya', at: day(-1), star: true, fields: [
    field('name', s(lang, 'Task', 'Công việc'), 'text'), field('state', s(lang, 'State', 'Trạng thái'), 'choice', { options: pick(['todo', s(lang, 'To do', 'Cần làm'), 'neutral'], ['doing', s(lang, 'Doing', 'Đang làm'), 'info'], ['wait', s(lang, 'Waiting', 'Đang chờ'), 'warn'], ['done', s(lang, 'Done', 'Hoàn thành'), 'ok']) }), field('who', s(lang, 'Who', 'Người làm'), 'person'), field('due', s(lang, 'Due', 'Hạn chót'), 'date', { due: true }), field('project', s(lang, 'Project', 'Dự án'), 'link', { to: 'projects' }), field('kind', s(lang, 'Kind', 'Loại việc'), 'choices', { options: pick(['write', s(lang, 'Writing', 'Viết'), 'info'], ['call', s(lang, 'Call', 'Gọi điện'), 'warn'], ['make', s(lang, 'Make', 'Thực hiện'), 'action'], ['check', s(lang, 'Check', 'Kiểm tra'), 'ok']) }), field('hours', s(lang, 'Hours', 'Số giờ'), 'number'), { id: 'rank', name: s(lang, 'Priority', 'Ưu tiên'), type: 'choice', options: pick(['high', s(lang, 'High', 'Cao'), 'crit'], ['mid', s(lang, 'Middle', 'Trung bình'), 'warn'], ['low', s(lang, 'Low', 'Thấp'), 'neutral']) }, { id: 'part', name: s(lang, 'Part of', 'Thuộc việc'), type: 'link', to: 'tasks' }],
    views: [view('mine', s(lang, 'Mine', 'Của tôi'), 'grid', { tests: [{ field: 'who', is: 'mine' }], sort: [{ field: 'due' }] }), view('all', s(lang, 'Everything', 'Tất cả'), 'grid', { group: 'state' }), view('board', s(lang, 'Board', 'Bảng'), 'board', { group: 'state' }), view('people', s(lang, 'By person', 'Theo người'), 'board', { group: 'who' }), view('days', s(lang, 'Calendar', 'Lịch'), 'calendar', { date: 'due' })] },
  { id: 'companies', name: s(lang, 'Companies', 'Công ty'), one: s(lang, 'Company', 'Công ty'), icon: 'Building2:info', order: 3, by: 'hana', at: day(-3), fields: [
    field('name', s(lang, 'Company', 'Công ty'), 'text'), field('stage', s(lang, 'Stage', 'Giai đoạn'), 'choice', { options: pick(['new', s(lang, 'New', 'Mới'), 'neutral'], ['talk', s(lang, 'Talking', 'Đang trao đổi'), 'info'], ['offer', s(lang, 'Offer sent', 'Đã gửi báo giá'), 'warn'], ['yes', s(lang, 'Customer', 'Khách hàng'), 'ok'], ['no', s(lang, 'Not now', 'Chưa hợp tác'), 'crit']) }), field('person', s(lang, 'Contact', 'Người liên hệ'), 'text'), field('email', 'Email', 'email'), field('phone', s(lang, 'Phone', 'Điện thoại'), 'phone'), field('worth', s(lang, 'Worth a year', 'Giá trị năm'), 'money'), field('who', s(lang, 'Looked after by', 'Người chăm sóc'), 'person'), field('last', s(lang, 'Last spoke', 'Liên hệ gần nhất'), 'date'), field('happy', s(lang, 'How happy', 'Mức hài lòng'), 'rating'), field('billed', s(lang, 'Invoiced', 'Đã xuất hoá đơn'), 'live', { live: 'invoiced', of: 'worth' }), field('paid', s(lang, 'Paid', 'Đã thanh toán'), 'live', { live: 'paid' }), field('site', s(lang, 'Site', 'Trang web'), 'url')],
    views: [view('all', s(lang, 'Everything', 'Tất cả'), 'grid', { sort: [{ field: 'worth', down: true }] }), view('board', s(lang, 'By stage', 'Theo giai đoạn'), 'board', { group: 'stage' }), view('chart', s(lang, 'Worth', 'Giá trị'), 'chart', { group: 'stage', figure: 'worth' }), view('ask', s(lang, 'Tell us about you', 'Giới thiệu về bạn'), 'form', { hidden: ['stage', 'who', 'last', 'happy', 'worth', 'billed', 'paid'], intro: s(lang, 'Four questions. We answer within a day.', 'Bốn câu hỏi ngắn. Chúng tôi phản hồi trong ngày.'), cover: 'harbour' })] },
  { id: 'spending', name: s(lang, 'Spending', 'Chi tiêu'), one: s(lang, 'Payment', 'Khoản chi'), icon: 'Wallet:warn', order: 4, by: 'tom', at: day(-4), fields: [
    field('name', s(lang, 'What', 'Nội dung'), 'text'), field('team', s(lang, 'For', 'Danh mục'), 'choice', { options: pick(['tools', s(lang, 'Tools', 'Công cụ'), 'info'], ['travel', s(lang, 'Travel', 'Đi lại'), 'warn'], ['people', s(lang, 'People', 'Nhân sự'), 'action'], ['place', s(lang, 'Office', 'Văn phòng'), 'ok'], ['ads', s(lang, 'Ads', 'Quảng cáo'), 'crit']) }), field('sum', s(lang, 'Amount', 'Số tiền'), 'money'), field('paid', s(lang, 'Paid', 'Ngày chi'), 'date'), field('who', s(lang, 'By', 'Người chi'), 'person'), field('ok', s(lang, 'Checked', 'Đã duyệt'), 'check')],
    views: [view('all', s(lang, 'Everything', 'Tất cả'), 'grid', { sort: [{ field: 'paid', down: true }] }), view('chart', s(lang, 'Where it goes', 'Phân bổ chi tiêu'), 'chart', { group: 'team', figure: 'sum' }), view('days', s(lang, 'Calendar', 'Lịch'), 'calendar', { date: 'paid' })] },
  { id: 'things', name: s(lang, 'Rooms and cars', 'Phòng và xe'), one: s(lang, 'Room or car', 'Phòng hoặc xe'), icon: 'Building2:neutral', order: 5, by: 'marcus', at: day(-20), use: 'book', fields: [field('name', s(lang, 'Name', 'Tên'), 'text'), field('kind', s(lang, 'Kind', 'Loại'), 'choice', { options: pick(['room', s(lang, 'Room', 'Phòng'), 'info'], ['car', s(lang, 'Car', 'Xe'), 'warn']) }), field('seats', s(lang, 'Seats', 'Chỗ ngồi'), 'number')], views: [view('all', s(lang, 'Everything', 'Tất cả'), 'grid', { group: 'kind' })] },
]
/** What is finished in it was finished here, by the people in it. */
const ended = (all: Row[]) => { const by = new Map(tables().map((one) => [one.id, one])); return all.map((one) => (isDone(by.get(one.table)!, one) ? { ...one, done: one.done ?? one.at } : one)) }
const row = (table: string, id: string, order: number, values: Record<string, unknown>, part: Partial<Row> = {}): Row => ({ id, table, order, values, by: 'priya', at: Math.min(day(-(order % 6), 9 + (order * 5) % 8, (order * 17) % 60), Date.now() - order * 60_000), made: day(-30), ...part })
const rows = (lang: Lang = 'en'): Row[] => [
  ...([['big', 'Big room', 'room', 14], ['quiet', 'Quiet room', 'room', 4], ['kitchen', 'Kitchen', 'room', 20], ['van', 'The van', 'car', 3], ['blue', 'Blue car', 'car', 5]] as const).map(([id, name, kind, seats], n) => row('things', id, n + 1, { name, kind, seats })),
  ...([
    ['site', 'New website', 'doing', ['leo'], 68, -24, 12, 18000, 11200, 'aldgate', 'rainy city', 'Every page rewritten in plain words, twice as fast, in two languages.'],
    ['office', 'Move to Harbour Street', 'doing', ['marcus'], 45, -12, 26, 32000, 12400, '', 'harbour', 'Four desks out, nine in. Nobody loses a working day.'],
    ['spring', 'Spring open day', 'idea', ['hana'], 10, 8, 74, 6500, 0, '', 'plant nursery', 'Two hundred people through the door in one day, sixty at a time.'],
    ['portal', 'Customer portal', 'check', ['leo', 'priya'], 88, -58, 3, 24000, 22900, 'northline', 'parts shelf', 'Customers see their own jobs, papers and people.'],
    ['fieldapp', 'Phone app for site visits', 'stuck', ['linh'], 34, -30, -2, 14000, 9800, 'fjord', 'fields and river', 'Photos and notes from the site, without signal.'],
    ['handbook', 'Handbook, second edition', 'done', ['amara'], 100, -70, -9, 2000, 1450, '', 'print workshop', 'Everything a new person asks in the first week.'],
    ['hiring', 'Two people for delivery', 'doing', ['amara', 'priya'], 55, -18, 19, 9000, 3100, '', 'kitchen pass', 'One starts in spring, one in summer.'],
    ['brand', 'One look for everything', 'done', ['ines'], 100, -90, -21, 12000, 11800, '', 'terrazzo and brass', 'The same mark, words and colours everywhere.'],
    ['partners', 'Partner in the north', 'idea', ['tom'], 5, 20, 120, 20000, 0, 'fjord', 'mountain road', 'Somebody local who picks up the phone.'],
  ] as const).map(([id, name, state, who, done, from, until, budget, spent, company, cover, about], n) => row('projects', id, n + 1, { name, state, who, done, from: on(from), until: on(until), budget, spent, company: company ? [company] : [], cover, about }, { by: who[0],
      milestones: id === 'site' ? [
        { id: 'copy', name: s(lang, 'Copy approved', 'Duyệt nội dung'), day: on(-8) },
        { id: 'review', name: s(lang, 'Design review', 'Duyệt thiết kế'), day: on(5) },
        { id: 'proof', name: s(lang, 'Final proof', 'Đọc soát'), day: on(6) },
      ] : undefined,
      body: id === 'site' ? write('## What it is\nThe site is the first thing a customer sees. Today it says too much and loads slowly. @[person:leo] is rewriting it with @[person:hana].\n## Done means\n[x] Every page under one second\n[x] Prices on the page, not behind a form\n[ ] Vietnamese read by a person\n[ ] Old addresses still work') : [] })),
  row('projects', 'studio-open', 10, { name: s(lang, 'Studio opening', 'Khai trương studio'), state: 'idea', who: ['priya'], done: 0 }),
  ...([
    ['Read the Vietnamese pages', 'todo', 'ines', 0, 'site', ['check'], 2], ['Answer Northline about the contract', 'doing', 'ines', 0, 'portal', ['call'], 1], ['Choose the front-door sign', 'todo', 'ines', 1, 'office', ['make'], 1], [s(lang, 'Write the open day in one page', 'Viết tóm tắt ngày hội mở cửa'), 'todo', 'ines', 4, 'spring', ['write'], 3], ['Look over the spring budget', 'wait', 'ines', -1, 'spring', ['check'], 1],
    ['Move old addresses to the new site', 'doing', 'leo', 2, 'site', ['make'], 6], ['Photos of the workshop', 'todo', 'linh', 3, 'site', ['make'], 4], ['Internet on the first morning', 'doing', 'marcus', 5, 'office', ['call'], 2], ['Van for the big table', 'todo', '', 6, 'office', ['call'], 1], ['Last check with two customers', 'doing', 'priya', 1, 'portal', ['check', 'call'], 34], ['Save a visit without signal', 'wait', 'linh', -3, 'fieldapp', ['make'], 12], ['Second talk with Mina', 'todo', 'amara', 2, 'hiring', ['call'], 1], ['Offer letter', 'todo', 'tom', 7, 'hiring', ['write'], 1], ['Terms for the north', 'todo', 'tom', 9, 'partners', ['write'], 4], ['Thank the first ten customers', 'done', 'hana', -4, 'brand', ['write'], 2], ['New cards from the printer', 'done', 'hana', -6, 'brand', ['make'], 1], ['Handbook read by everyone', 'done', 'amara', -9, 'handbook', ['check'], 3], ['Room for sixty people', 'todo', 'hana', 11, 'spring', ['call'], 2],
  ] as const).map(([name, state, who, due, project, kind, hours], n) => row('tasks', `t${n + 1}`, n + 1, { name, state, who: who ? [who] : [], due: on(due), project: [project], kind, hours, ...(n === 1 || n === 12 ? { rank: 'high' } : {}), ...(n === 4 || n === 17 ? { part: ['t4'] } : {}) }, { by: who || 'priya', ...(n === 4 ? { again: { repeat: { every: 'month' as const, date: 28 }, start: on(-1) } } : {}) })),
  ...([
    ['northline', 'Northline', 'yes', 'Sofia Lind', 48000, 'hana', -1, 5], ['aldgate', 'Aldgate Studio', 'yes', 'Ravi Shah', 31000, 'hana', -4, 4], ['fjord', 'Fjord Supply', 'offer', 'Nils Berg', 26500, 'tom', -2, 4], ['lantern', 'Lantern Foods', 'talk', 'Mei Chen', 18000, 'hana', -6, 3], ['orchard', 'Orchard Clinic', 'yes', 'Dr Ada Boateng', 22400, 'priya', -9, 5], ['mira', 'Mira Print', 'new', 'Jonas Weiss', 9000, 'hana', 0, 0], ['quarry', 'Quarry Lane School', 'talk', 'Helen Marsh', 12500, 'priya', -12, 4], ['tideway', 'Tideway Boats', 'no', 'Owen Price', 15000, 'tom', -40, 2], ['cedar', 'Cedar & Pine', 'offer', 'Lucia Romano', 34000, 'ines', -3, 4], ['bluebird', 'Bluebird Travel', 'yes', 'Karim Haddad', 16800, 'hana', -15, 3],
  ] as const).map(([id, name, stage, person, worth, who, last, happy], n) => row('companies', id, n + 1, { name, stage, person, email: `${person.toLowerCase().replace(/^dr /, '').replace(' ', '.')}@${id}.example`, phone: `+44 20 7946 0${110 + n}`, worth, who: [who], last: on(last), happy, site: `https://${id}.example` }, { by: who, ...(id === 'cedar' ? { at: day(-19, 11) } : id === 'orchard' ? { at: day(-9, 11) } : {}) })),
  ...([
    ['Design tools', 'tools', 420, -2, 'leo', true], ['Train to Northline', 'travel', 186, -3, 'hana', true], ['Harbour Street deposit', 'place', 8400, -8, 'tom', true], ['Two monitors', 'tools', 640, -9, 'marcus', false], ['Job adverts', 'people', 950, -12, 'amara', true], ['Autumn campaign', 'ads', 2600, -16, 'hana', true], ['Site visit, Oslo', 'travel', 1120, -20, 'linh', false], ['First-aid course', 'people', 380, -24, 'amara', true], ['Hosting for a year', 'tools', 1290, -33, 'leo', true], ['Office paint', 'place', 710, -36, 'marcus', true], ['Search ads', 'ads', 1800, -44, 'hana', true], ['Team day', 'people', 2100, -52, 'ines', true], ['Van hire', 'travel', 330, -61, 'marcus', true], ['Accounting', 'tools', 540, -66, 'tom', true],
  ] as const).map(([name, team, sum, paid, who, ok], n) => row('spending', `s${n + 1}`, n + 1, { name, team, sum, paid: on(paid), who: [who], ok }, { by: who })),
]

const doc = (id: string, parent: string | null, order: number, title: string, icon: string, cover: string | undefined, by: string, at: number, body: string, part: Partial<Doc> = {}): Doc => ({ id, parent, order, title, icon, cover, by, at, made: at - 20 * 24 * HOUR, body: write(body), ...part })
/** Pages everybody was asked to read, and who has. */
const ASKED: Record<string, Partial<Doc>> = {
  money: { must: day(-1, 9, 30), seen: Object.fromEntries(['tom', 'amara', 'hana', 'marcus', 'priya'].map((id, n) => [id, day(-1, 9, 30 + n * 17)])) },
  timeoff: { must: day(-14, 15), seen: Object.fromEntries(['amara', 'ines', 'leo', 'hana', 'tom', 'priya', 'linh', 'marcus'].map((id, n) => [id, day(-13, 10, n * 4)])) },
}
const docs = (): Doc[] => [
  doc('plan', null, 1, 'Plan for spring', 'Target:action', 'mountain road', 'ines', day(0, 8, 12), `
! action Target | Three things by April: the new site is live, the office has moved, and customers can see their own jobs.
## Where we are
The site and the portal are close. The move is on time. The phone app is stuck on saving without signal, and @[person:linh] needs a day with @[person:leo] to get past it.
::view projects time
## What matters most
1. **Finish the portal.** @[row:northline] is waiting for it, and two others will follow.
2. **Move without losing a day.** The list is in @[doc:move].
3. **Say less, better.** The words on the site follow @[doc:voice].
## What we are not doing
- A second product
- Hiring for sales before summer
- Anything that needs a new tool
> If it does not help one of the three, it waits.
## Decided this month
[x] Harbour Street signed
[x] Prices on the website
[ ] Who hosts the open day`, { star: true }),
  doc('handbook', null, 2, 'Handbook', 'BookOpen:ok', 'print workshop', 'amara', day(-1, 16, 40), `
! ok Smile | Everything a new person asks in the first week. If it is not here, ask, then write it down here.
## Start here
::page firstweek
::page timeoff
::page voice
::page money
## Who to ask
Money and contracts: @[person:tom]. Customers: @[person:hana]. Anything about people: @[person:amara]. When you do not know, ask in the room called Everyone.`, { star: true }),
  doc('firstweek', 'handbook', 1, 'Your first week', 'Sun:warn', 'fields and river', 'amara', day(-6, 10), `
## Monday
[ ] Laptop, keys and a desk from @[person:marcus]
[ ] Coffee with @[person:ines]
[ ] Read this handbook, all of it, slowly
## Tuesday to Thursday
[ ] Sit beside someone for a whole day
[ ] Answer one customer with @[person:hana] beside you
[ ] Finish one small task from the list
## Friday
[ ] Tell @[person:amara] what was missing from this page`),
  doc('timeoff', 'handbook', 2, 'Time off', 'Plane:info', 'harbour', 'amara', day(-14, 15), `
! info Plane | 28 days a year. Take them. Two weeks in a row at least once.
## How to take it
1. Look at the calendar for clashes
2. Put your days in the calendar
3. Tell your team in the room, one line is enough
## When you are ill
Tell one person before ten in the morning. You do not need a note for the first five days.`),
  doc('voice', 'handbook', 3, 'How we write', 'Megaphone:crit', 'terrazzo and brass', 'hana', day(-3, 13), `
> Write to one person. Say the thing. Stop.
## Do
- Short words
- The answer first, the reason after
- A number when there is one
## Do not
- Promise what we have not checked
- Say sorry twice
- Use a word a customer would have to look up`),
  doc('money', 'handbook', 4, 'Spending money', 'Wallet:warn', undefined, 'tom', day(-20, 11), `
Under 200: buy it and add it to the table. Over 200: ask @[person:tom] first. Over 2,000: ask @[person:ines] too.
::view spending chart`),
  doc('meetings', null, 3, 'Meetings', 'Users:info', 'kitchen pass', 'priya', day(-1, 11, 30), 'Every Monday at ten, thirty minutes, standing up. Notes go under this page.'),
  doc('monday', 'meetings', 1, 'Monday round', 'CalendarDays:info', 'rainy city', 'priya', day(-1, 11, 5), `
! info Users | Ines, Priya, Marcus, Hana and Leo. Linh by phone.
## What we talked about
- The portal is ready for two customers to try. @[row:northline] and @[row:orchard] said yes.
- The phone app loses a visit when there is no signal. @[row:fieldapp] is stuck until that is fixed.
- The open day needs a room for sixty.
## Decided
- The portal goes to everyone on the first of the month
- @[person:leo] and @[person:linh] take a day on the phone app
## Who does what
[ ] @[person:priya] calls both customers on Thursday
[ ] @[person:hana] finds the room
[x] @[person:marcus] signs for the internet`),
  doc('move', null, 4, 'Moving to Harbour Street', 'Truck:warn', 'harbour', 'marcus', day(-2, 17, 20), `
! warn Clock | The day before, everything is in boxes by noon. On the first morning everyone is working at nine.
## Before
[x] Lift booked
[x] Tell customers the new address
[ ] Internet tested on the first morning
[ ] Keys for everyone
## On the day
1. Desks first, then screens, then people
2. @[person:marcus] has the van, @[person:tom] has the keys
3. Pizza at one
## Who sits where
::board harbour
::view tasks board`),
  doc('customers', null, 5, 'What customers told us', 'Heart:crit', 'plant nursery', 'hana', day(-4, 9, 45), `
Every Friday @[person:hana] adds the best and the worst thing somebody said.
> You picked up on the second ring. I had already given up on the others. *Northline*
> I never know if the job is done until I ask. *Aldgate Studio*
## What we changed because of it
- A note goes out the moment a job is finished
- One name on every job, not a team
::view companies board`),
  doc('ideas', null, 6, 'Ideas', 'Lightbulb:warn', 'drawn:contour', 'ines', day(-11, 21), '- A small shop at the front of Harbour Street\n- Swap a day: everybody does another job once a year\n- Letters, on paper, for the ten oldest customers'),
].map((one) => ({ ...one, ...ASKED[one.id] }))
const said = (room: string, by: string, at: number, words: string, part: Partial<Message> = {}): Message => ({ id: newId(), room, by, at, words, marks: {}, ...part })
const talk = (): { rooms: Room[]; messages: Message[] } => {
  const everyone = ['ines', 'tom', 'priya', 'marcus', 'linh', 'hana', 'leo', 'amara', 'scout'], thread = 'm-visits'
  return {
    rooms: [
      { id: 'everyone', name: 'Everyone', kind: 'room', about: 'News for all of us', people: everyone, order: 1, read: { ines: day(0, 7) } },
      { id: 'work', name: 'Projects', kind: 'room', about: 'What moves, what is stuck', people: everyone.slice(0, 7), order: 2, read: { ines: day(-1, 20) } },
      { id: 'care', name: 'Customers', kind: 'room', about: 'What they say, what we do about it', people: ['ines', 'hana', 'priya', 'tom', 'scout'], order: 3, read: { ines: day(0, 23) } },
      { id: 'lunch', name: 'Lunch', kind: 'room', about: 'Not work', people: everyone, order: 4, read: { ines: day(0, 23) }, quiet: true },
      { id: 'd-priya', name: '', kind: 'direct', people: ['ines', 'priya'], order: 5, read: { ines: day(0, 23) } }, { id: 'd-tom', name: '', kind: 'direct', people: ['ines', 'tom'], order: 6, read: { ines: day(-1, 12) } }, { id: 'd-penny', name: '', kind: 'direct', people: ['ines', 'penny'], order: 8, read: { ines: day(0, 23) } }, { id: 'site', name: 'Website', kind: 'room', about: 'Words, pictures, speed', people: ['leo', 'linh', 'hana'], order: 9, read: {} }, { id: 'pay', name: 'Pay and contracts', kind: 'room', about: 'Only Tom and Ines', people: ['ines', 'tom'], closed: true, order: 4.5, read: { ines: day(0, 23) } }, { id: 'd-leo', name: '', kind: 'direct', people: ['ines', 'leo'], order: 7, read: { ines: day(0, 23) } },
    ],
    messages: [
      said('work', 'ines', day(-1, 15, 20), '', { under: thread, carries: { of: 'job', id: 'j-visits' } }), said('care', 'priya', day(-1, 10, 40), 'I will write to Aldgate today.', { under: 'm-aldgate' }), said('care', 'hana', day(-1, 10, 52), 'And I will put it in the handbook by Friday, so that it is not only in our heads.', { under: 'm-aldgate' }), said('care', 'tom', day(-1, 11, 4), 'Good. Who tells them about the new prices?', { under: 'm-aldgate' }),
      said('everyone', 'marcus', day(-1, 9, 2), 'We have the keys to Harbour Street. It smells of paint and it is ours.', { files: ['k3', 'k4'], marks: { hooray: ['ines', 'hana', 'leo', 'amara'], love: ['priya'] } }),
      said('everyone', 'amara', day(-1, 9, 30), 'The new handbook is out. Ten minutes, one coffee.', { carries: { of: 'doc', id: 'handbook' }, marks: { done: ['tom', 'leo'] } }),
      said('everyone', 'ines', day(-1, 17, 45), 'The plan for spring is three things and nothing else. Read it before Monday, argue with it on Monday.', { carries: { of: 'doc', id: 'plan' }, pinned: true, marks: { yes: ['priya', 'marcus', 'hana'] } }),
      said('everyone', 'scout', day(0, 7, 30), 'Good morning. Three things for today:\n1. **Three** tasks are due.\n2. One project is past its date.\n3. Nobody has written in Ideas for eleven days.', { marks: { seen: ['priya'] } }),
      said('work', 'penny', day(0, 8, 2), 'The cameras could earn their own rent. This is how I would do it. Nothing of it is there until you say so.', { carries: { of: 'deed', id: 'd-hire' }, as: 'asks' }), said('d-penny', 'penny', day(0, 8, 20), 'Hana’s logo is done, so I tried it on: here is everything in it, down to the invoices. Yes, and we wear it.', { carries: { of: 'deed', id: 'd-look' }, as: 'asks' }), said('everyone', 'penny', day(0, 7, 40), 'There is a page for the screen by the door now. It keeps itself up to date.', { carries: { of: 'screen', id: 'shop' } }),
      said('everyone', 'hana', day(0, 7, 52), 'Northline called to say thank you. They never call to say thank you.', { marks: { love: ['leo', 'amara', 'priya'] } }),
      said('work', 'priya', day(-1, 11, 10), 'Notes from this morning are up.', { carries: { of: 'doc', id: 'monday' } }),
      said('work', 'linh', day(-1, 14, 22), 'The phone app lost two visits yesterday. No signal in the basement, and it does not try again.', { id: thread, carries: { of: 'row', id: 'fieldapp' } }),
      said('work', 'leo', day(-1, 14, 40), 'I can be with you Thursday. Bring the phone that did it.', { under: thread }), said('work', 'linh', day(-1, 14, 41), 'Both phones did it.', { under: thread, marks: { seen: ['leo'] } }), said('work', 'priya', day(-1, 15, 5), 'Then Thursday is for this and nothing else. I moved the rest.', { under: thread, marks: { love: ['linh'] } }),
      said('work', 'leo', day(0, 8, 14), '@[person:ines] the Vietnamese pages are ready for you to read. Twelve of them, all short.', { id: 'm-pages', carries: { of: 'row', id: 't1' } }),
      said('work', 'priya', day(-3, 16, 10), 'Who takes the contract?', { carries: { of: 'row', id: 't2' }, as: 'todo' }), said('work', 'linh', day(-1, 16, 40), 'The van for the big table, two days.', { carries: { of: 'bill', id: 'b8' }, as: 'open' }), said('work', 'priya', day(0, 7, 40), 'One hour on spring, then it is decided.', { carries: { of: 'day', id: 'e14' } }),
      said('work', 'marcus', day(0, 8, 31), 'Internet at Harbour Street: the man comes on the day before. I will stand next to him.', { marks: { yes: ['priya'] } }),
      said('care', 'hana', day(-1, 10, 0), 'Aldgate asked again if their job was finished. It was, on Tuesday. We should say so without being asked.', { id: 'm-aldgate' }), said('care', 'priya', day(-1, 10, 6), 'The portal does that from the first of the month.', { carries: { of: 'row', id: 'portal' } }), said('care', 'scout', day(-1, 10, 7), 'I wrote it down in what customers told us, and linked both.', { carries: { of: 'doc', id: 'customers' } }),
      said('lunch', 'tom', day(-1, 11, 50), 'Soup place or the good sandwiches?'), said('lunch', 'leo', day(-1, 11, 51), 'It is raining. Soup.', { marks: { yes: ['tom', 'hana', 'amara'] } }),
      said('lunch', 'tom', day(0, 8, 2), 'Or somewhere with a tablecloth? https://harbourandsalt.example', { marks: { love: ['hana'] } }),
      said('lunch', 'amara', day(0, 8, 5), 'Friday, all of us. Where?', { vote: { options: ['The good sandwiches', 'Soup place', 'Phở on the corner', 'Pizza, at our own table'] }, marks: { 'vote.2': ['amara', 'hana', 'linh', 'leo'], 'vote.0': ['tom'], 'vote.3': ['marcus', 'priya'] } }),
      said('d-priya', 'priya', day(0, 7, 58), 'Northline wants one change in the contract. It is small and it is fair. Can you call them today?'), said('d-priya', 'ines', day(0, 8, 3), 'Yes, after the round. Send me the line they want.'),
      said('d-penny', 'ines', day(0, 8, 20), 'Who is late with paying us?'), said('d-penny', 'penny', day(0, 8, 21), 'Two, and both have paid late before:\n- Fjord Supply, nine days\n- Lantern Foods, four days\nI have written a reminder for each. They go out when you say yes.', { marks: { yes: ['ines'] } }),
      said('care', 'scout', day(0, 7, 5), 'I am on it.', { carries: { of: 'job', id: 'j-week' }, as: 'waiting' }),
      said('site', 'leo', day(-1, 13), 'The new start page is on the test site. Two pictures are still missing.', { files: ['k6'] }), said('site', 'hana', day(-1, 13, 20), 'I have both. Tonight.', { marks: { yes: ['leo'] } }),
      said('pay', 'tom', day(-2, 10), 'Contracts for spring are in the folder. Two still need a signature.'),
      said('d-tom', 'tom', day(-1, 16, 20), 'The spring budget is with you. It fits if the open day stays in one room.', { carries: { of: 'row', id: 'spring' } }), said('d-leo', 'leo', day(-2, 12), 'New site is under a second on my old phone.', { marks: { hooray: ['ines'] } }),
    ],
  }
}
const days = (): Day[] => [
  { id: 'e1', title: 'Morning round', start: day(-28, 10), end: day(-28, 10, 30), repeat: { every: 'week', days: [1, 2, 3, 4, 5] }, books: ['kitchen'], people: ['ines', 'priya', 'marcus', 'hana', 'leo'], place: 'Kitchen', tone: 'info', by: 'priya' },
  { id: 'e12', title: 'Spring fair', start: day(5), end: day(8), all: true, people: ['noor', 'leo'], place: 'North hall', tone: 'crit', by: 'leo', says: { noor: 'yes', leo: 'yes' } }, { id: 'e13', title: 'Move the servers', start: day(1, 22), end: day(2, 2), people: ['leo', 'marcus'], place: 'Old office', tone: 'neutral', by: 'leo', says: { leo: 'yes' } },
  { id: 'e14', title: 'Plan for spring', start: day(1, 10), end: day(1, 11, 30), people: ['ines', 'priya', 'hana', 'leo'], place: 'Harbour Street', tone: 'action', by: 'priya', books: ['big'], says: { priya: 'yes', hana: 'maybe' }, about: 'What we say yes to, and what waits.' }, { id: 'e15', title: 'Talk with Priya', start: day(-13, 16), end: day(-13, 16, 30), repeat: { every: 'week' }, people: ['ines', 'priya'], private: true, tone: 'ok', by: 'ines', says: { ines: 'yes', priya: 'yes' } },
  { id: 'e16', title: 'Site visit, Aldgate', start: day(2, 9, 30), end: day(2, 12), people: ['linh', 'marcus'], place: 'Aldgate Studio', tone: 'info', by: 'linh', books: ['van'], says: { linh: 'yes', marcus: 'yes' } }, { id: 'e17', title: 'Look over the offer', start: day(2, 10), end: day(2, 11), people: ['ines', 'tom'], tone: 'warn', by: 'ines' }, { id: 'e18', title: 'Read the site in Vietnamese', start: day(1, 14), end: day(1, 16), people: ['ines'], tone: 'action', by: 'ines', row: 't1' },
  { id: 'e2', title: 'Northline: the contract', start: day(0, 11, 30), end: day(0, 12), people: ['ines', 'priya'], place: 'Phone', tone: 'action', by: 'ines', about: 'One line in the contract. It is fair.' },
  { id: 'e3', title: 'Lunch with Lucia, Cedar & Pine', start: day(0, 13), end: day(0, 14), people: ['ines', 'hana'], place: 'The good sandwiches', tone: 'ok', by: 'hana' },
  { id: 'e4', title: 'Read the site in Vietnamese', start: day(0, 15), end: day(0, 16, 30), people: ['ines', 'linh'], place: 'Quiet room', tone: 'warn', by: 'leo' },
  { id: 'e5', title: 'Phone app, all day', start: day(1, 9), end: day(1, 17), people: ['leo', 'linh'], place: 'Workshop', tone: 'crit', by: 'priya' }, { id: 'e6', title: 'Second talk with Mina', start: day(2, 14), end: day(2, 15), people: ['amara', 'priya'], place: 'Room 2', tone: 'action', by: 'amara' },
  { id: 'e7', title: 'Everything into boxes', start: day(5, 9), end: day(5, 12), people: ['marcus', 'tom', 'linh'], place: 'Old office', tone: 'warn', by: 'marcus' }, { id: 'e8', title: 'First day at Harbour Street', start: day(8), end: day(8, 18), all: true, people: ['ines', 'tom', 'priya', 'marcus', 'linh', 'hana', 'leo', 'amara'], place: 'Harbour Street', tone: 'ok', by: 'marcus' },
  { id: 'e9', title: 'Amara away', start: day(-6), end: day(-3, 18), all: true, people: ['amara'], tone: 'neutral', by: 'amara' }, { id: 'e10', title: 'Budget with Tom', start: day(-2, 14), end: day(-2, 15), people: ['ines', 'tom'], place: 'Room 1', tone: 'action', by: 'tom' }, { id: 'e11', title: 'Customers on Friday', start: day(3, 16), end: day(3, 16, 45), people: ['ines', 'hana'], place: 'Kitchen', tone: 'ok', by: 'hana' },
]
/** What each lead wrote about their project: the page for the week and the line on a project read these. */
const wrote = (id: string, by: string, health: Remark['health'], at: number, words: string): Remark => ({ id: `up-${id}`, on: { of: 'row', id: id.split('-')[0]! }, by, health, at, words })
const remarks = (): Remark[] => [
  wrote('site-1', 'leo', 'on-track', day(-9, 16), 'Home and prices are rewritten. Ten pages to go.'), wrote('site-2', 'leo', 'on-track', day(-2, 15, 40), 'Fourteen of twenty pages are live, all in both languages. Two workshop photos to come.'),
  wrote('office-1', 'marcus', 'on-track', day(-8, 10), 'Lease signed and the painters are booked.'), wrote('office-2', 'marcus', 'at-risk', day(-1, 11, 20), 'The internet line comes four days late. If it slips again we move at the weekend instead.'),
  wrote('fieldapp-1', 'linh', 'at-risk', day(-10, 9), 'Photos save on site, but large ones fail to send later.'), wrote('fieldapp-2', 'linh', 'off-track', day(-3, 17, 5), 'Notes written without signal are lost when the phone restarts. I need two days with Leo.'),
  wrote('portal-1', 'leo', 'on-track', day(-1, 16, 30), 'Two customers try it on Thursday. Only the welcome email is left.'), wrote('hiring-1', 'amara', 'on-track', day(-4, 14), 'Six people to meet next week, two of them drivers already.'),
  { id: 'r1', on: { of: 'doc', id: 'plan' }, quote: 'Hiring for sales before summer', by: 'tom', at: day(-1, 18, 10), words: 'Good. It would not pay for itself before autumn.' }, { id: 'r2', on: { of: 'doc', id: 'plan' }, under: 'r1', by: 'ines', at: day(0, 7, 40), words: 'Then we look at it again in June.' }, { id: 'r3', on: { of: 'doc', id: 'plan' }, quote: 'Who hosts the open day', by: 'hana', at: day(0, 8, 5), words: 'I would like to. @[person:marcus] can do the room.' },
  { id: 'r4', on: { of: 'row', id: 'portal' }, by: 'priya', at: day(-1, 12), words: 'Two customers try it on Thursday. After that it is done.' }, { id: 'r5', on: { of: 'row', id: 'site' }, by: 'hana', at: day(-2, 9), words: 'The prices page is the best thing we have written.' },
]
/** Pictures drawn as text, so the sample carries no files of its own. */
const drawing = (from: string, to: string, shape: string) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300"><defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs><rect width="400" height="300" fill="url(#g)"/>${shape}</svg>`)}`
const kept = (id: string, name: string, folder: string | null, type: string, size: number, by: string, at: number, url?: string): Kept => ({ id, name, folder, type, size, by, at, url })
const files = (): { folders: { id: string; name: string; parent: null; tone: Tone }[]; files: Kept[] } => ({
  folders: [{ id: 'f-brand', name: 'Brand', parent: null, tone: 'crit' }, { id: 'f-contracts', name: 'Contracts', parent: null, tone: 'info' }, { id: 'f-office', name: 'Harbour Street', parent: null, tone: 'warn' }],
  files: [
    kept('k1', 'Mark, on dark.svg', 'f-brand', 'image/svg+xml', 4200, 'ines', day(-21), drawing('#1c2a4a', '#0e1527', '<path d="M200 70l70 40v80l-70 40-70-40v-80z" fill="none" stroke="#fff" stroke-width="14"/><circle cx="200" cy="150" r="22" fill="#fff"/>')), kept('k2', 'Colours.svg', 'f-brand', 'image/svg+xml', 3100, 'ines', day(-21), drawing('#f4efe6', '#e6ddcd', '<circle cx="120" cy="150" r="58" fill="#1f4e79"/><circle cx="200" cy="150" r="58" fill="#c8553d" fill-opacity=".9"/><circle cx="280" cy="150" r="58" fill="#e3b23c" fill-opacity=".9"/>')),
    kept('k3', 'Floor plan.svg', 'f-office', 'image/svg+xml', 8800, 'marcus', day(-9), drawing('#eef3f7', '#dbe5ee', '<path d="M60 60h280v180H60zM60 150h110M210 60v90M210 190v50M210 150h50M300 150h40" fill="none" stroke="#27415c" stroke-width="8"/>')), kept('k4', 'Lease, signed.pdf', 'f-office', 'application/pdf', 1_840_000, 'tom', day(-8)),
    kept('k5', 'Northline, contract.pdf', 'f-contracts', 'application/pdf', 412_000, 'tom', day(-1)), kept('k6', 'Open day, sketch.svg', null, 'image/svg+xml', 6300, 'hana', day(-4), drawing('#dcebdc', '#a9cfb0', '<path d="M0 240c80-60 130-60 200-20s140 30 200-30v110H0z" fill="#4e8a5e"/><circle cx="310" cy="80" r="34" fill="#f5d76e"/>')), kept('k7', 'Spring budget.xlsx', null, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 38_000, 'tom', day(-1)), kept('k8', 'Workshop, one minute.mp4', null, 'video/mp4', 24_600_000, 'linh', day(-13)), kept('k9', 'Customer call notes.docx', null, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 22_000, 'hana', day(-3)),
  ],
})
/** Nothing has happened yet that would be later today: seen early in the morning, the day so far is drawn together until now. */
function soFar(held: Start): Start {
  const from = dayStart(Date.now()), now = Date.now(), some = [held.message, held.notice, held.doc, held.remark, held.file].flatMap((all) => (all ?? []) as { at: number }[]), last = Math.max(...some.map((one) => one.at)), by = (now - from) / (last - from + 60_000)
  if (last <= now) return held
  const at = (time: number) => (time > from && time <= last ? from + (time - from) * by : time), all = <T extends { at: number }>(list: T[] | undefined) => list?.map((one) => ({ ...one, at: at(one.at) }))
  return { ...held, message: all(held.message), notice: all(held.notice), doc: all(held.doc), remark: all(held.remark), file: all(held.file), room: held.room?.map((one) => ({ ...one, read: Object.fromEntries(Object.entries(one.read).map(([who, time]) => [who, at(time)])) })) }
}
/** `pictures`: where its product pictures lie (`sample/common/pictures.ts`). */
export function sample(house: Partial<House> = {}, pictures = ''): Start {
  const pictureOf = picturesAt(pictures)
  const { rooms, messages } = talk(), { folders, files: keep } = files(), { notice: asked, ...planned } = rota(), money = house.currency ?? HOUSE.currency, lang = house.lang ?? HOUSE.lang, goods = storeroom(pictureOf, lang), shop = counter(money, lang, pictureOf), sold = ordered(money), did = { ...work(money), ...sold }
  const held: Held = {
    house: [{ ...HOUSE, name: 'Common', mark: 'Layers', line: 'A made-up company, to look around in', head: '3 Harbour Street, London E14 9QT\n+44 20 7946 0118\nVAT GB 208 4417 63', upTo: 200000, road, board: true, zone: zone(), till: shop.till, stores: COMMON_STORES(lang), daily: { from: on(-14), who: [], until: 33 * 60 }, ...house, me: 'ines' }], person: begun(people()), thanks: thanked(), call: called(), doc: docs(), remark: remarks(), table: [...tables(lang), ...goods.table!, ...shop.table!], row: [...ended(rows(lang)), ...goods.row!, ...shop.row!], batch: [...(goods.batch ?? []), ...(shop.batch ?? [])], piece: goods.piece, trip: [...(goods.trip ?? []), ...(shop.trip ?? [])], slip: shop.slip, room: rooms, message: messages, day: days(), folder: folders, file: keep, ...did, ...banked(did, money), order: [...sold.order!, ...shop.order!], payment: [...sold.payment!, ...shop.payment!], drawer: shop.drawer, ...marketed(money, shop.row!), ...lists(), ...rules(), ...boards(), ...planned,
    snag: [
      { id: 'sn-total', how: 'said', by: 'marcus', at: day(0, 8, 52), words: 'The spending total on Projects still counts the van we sold in October.', page: '#/tables/projects', title: 'Projects', state: 'new' },
      { id: 'sn-photo', how: 'broke', by: 'linh', at: day(-3, 15, 10), last: day(-3, 15, 26), many: 3, words: '', page: '#/files', title: 'Files', error: 'RangeError: the picture is 212 MB, and 100 MB fits', state: 'done', settled: day(-3, 16, 5), answer: 'It was a film, not a picture. Linh sent it as a link.' },
      { id: 'sn-date', how: 'said', by: 'hana', at: day(-6, 11, 30), words: 'Northline shows the wrong day for its next visit.', page: '#/tables/companies', title: 'Companies', state: 'done', settled: day(-6, 13, 45), answer: 'They moved it. The new day is in now.' },
    ],
    later: [{ id: 'la-prices', by: 'ines', at: day(-1, 17, 50), due: day(1, 8, 30), room: 'care', words: 'Morning all. The new prices are on the site from today. Everybody was told in October, so be kind if they ask again.' }, { id: 'la-pages', by: 'ines', at: day(0, 8, 20), due: day(1, 9), room: 'work', of: 'm-pages', words: 'The Vietnamese pages are ready for you to read.' }],
    notice: [...asked, { id: 'n0', to: 'ines', by: 'penny', at: day(0, 8, 40), words: 'needs your yes before two reminders go out', on: { of: 'job', id: 'j-late' } }, { id: 'n1', to: 'ines', by: 'leo', at: day(0, 8, 14), words: 'asked you to read the Vietnamese pages', on: { of: 'row', id: 't1' } }, { id: 'n2', to: 'ines', by: 'hana', at: day(0, 8, 5), words: 'would like to host the open day', on: { of: 'doc', id: 'plan' } }, { id: 'n14', to: 'ines', by: 'priya', at: day(0, 9, 12), words: s(lang, 'invited you to “Plan for spring”', 'đã mời bạn tham gia “Plan for spring”'), on: { of: 'day', id: 'e14' } }, { id: 'n3', to: 'ines', by: 'priya', at: day(0, 7, 58), words: 'needs you to call Northline today', on: { of: 'room', id: 'd-priya' } }, { id: 'n4', to: 'ines', by: 'tom', at: day(-1, 16, 20), words: 'left the spring budget with you', on: { of: 'row', id: 'spring' }, read: true }],
  }
  { const { table, row, bill, buy } = bought(money, held, lang); Object.assign(held, { table, row, buy, bill: [...held.bill ?? [], ...bill!], ...offers(money) }) }
  const paper = written(held), { folder, file, deed, ...customers } = inbox(), done = deeds({ ...held, ...paper }), asks = gated(held)
  const own = outside(customers.thread!, zone()), terms = [{ id: 'w1', type: 'paragraph', content: [{ type: 'text', text: 'We work in weeks. Every Friday you see what is there, and you can change your mind until Monday.', styles: {} }] }, { id: 'w2', type: 'paragraph', content: [{ type: 'text', text: 'You pay for the weeks we worked, at the end of each month. Either of us can stop at the end of a week.', styles: {} }] }, { id: 'w3', type: 'paragraph', content: [{ type: 'text', text: 'What we make for you is yours, with every file it was made from.', styles: {} }] }]
  const pay = payOf(money, lang), flows = flowOf(money, lang), guides = waysOf(held.person ?? [], lang), found = foundOf(lang, pictureOf), copy = wordsOf(lang)
  const base: Held = {
    ...held, ...paper, ...customers, ...numbers({ ...held, ...customers }, lang), ...screens(day, lang),
    ...pay, ...flows, amend: guides.amend, copy: copy.copy, job: [...(held.job ?? []), ...(copy.job ?? [])],
    site: [...own.site, ...(found.site ?? [])], phrase: found.phrase, moved: found.moved, leaf: found.leaf, heading: found.heading,
    doc: [...(held.doc ?? []), ...(guides.doc ?? []), ...(found.doc ?? [])],
    offer: own.offer, visit: own.visit, day: [...held.day!, ...own.day],
    thread: [...customers.thread!.map((one) => (one.id === 'c-sofia' ? { ...one, ...sofia(terms) } : one)), ...own.thread],
    folder: [...folders, ...folder], file: [...keep, ...file], deed: [...done, ...deed, ...asks.deed], gate: asks.gate,
  }
  const after = afterOf(base, lang), del = deliverOf({ ...base, ...after }, money, lang)
  const merged: Held = { ...base, ...after, order: del.order, parcel: del.parcel, transit: del.transit, house: base.house!.map((one) => ({ ...one, carriers: del.carriers })) }
  const daily = dailyOf(merged, lang)
  return soFar({ ...merged, daily, ...departmentsOf(merged, day(-60), lang), ...newsSample(Date.now(), lang === 'vi' ? 'vi' : 'en', 'ines'), steps: pasts({ ...held, ...customers }, done) })
}
