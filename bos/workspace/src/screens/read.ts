// origin: siso build. A screen said in one sentence, and what each of its words becomes. No model reads it: it knows the tables, rooms,
// checklists, pages and people that are here by their names, in English and in Vietnamese. The page where somebody types, a part's own
// words when they are changed, and an agent's tool all go through here.
import type { Box } from '../base/box.ts'
import { newId, type Checklist, type Doc, type Field, type PartOf, type Person, type Press, type Question, type Room, type RowsAs, type Table, type Test } from '../base/model.ts'
import { iconFor } from '../base/icon-for.ts'
import { fold } from '../base/words.ts'
import { doneOf, isNumber } from '../fields/values.ts'
import { brief } from '../base/brief.ts'

/** Where the work of a table is over. A choice that sorts things (what a payment was for) has a green word too, and is no state. */
export function stateOf(table: Table): ReturnType<typeof doneOf> { const is = doneOf(table); return is && (/stat|stage|step|phase|trang thai|giai doan|tinh trang|buoc/.test(fold(is.field.name)) || table.views.some((one) => one.kind === 'board' && one.group === is.field.id)) ? is : null }

/** Some words of the text and what they became. `fresh`: the table they speak of is not there yet and comes with the screen. */
export interface Bit { from: number; to: number; words: string; what?: PartOf; fresh?: Table; /** What the screen is called. */ name?: boolean }
export interface Told { name: string; who?: string[]; icon: string; bits: Bit[] }
/** Tables that come into being while somebody types: one name is one table, however often it is read. */
export type Fresh = Map<string, Table>

/** Without marks and capitals, and every letter still in its place. */
export const flat = (text: string) => Array.from(text.normalize('NFC'), (one) => fold(one).padEnd(one.length).slice(0, one.length)).join('')
const LETTER = /[\p{L}\p{N}]/u
/** Where a name stands as a whole word. */
function spot(plain: string, name: string): number {
  const said = flat(name).trim(); if (said.length < 2) return -1
  for (let at = plain.indexOf(said); at >= 0; at = plain.indexOf(said, at + 1)) if (!LETTER.test(plain[at - 1] ?? ' ') && !LETTER.test(plain[at + said.length] ?? ' ')) return at
  return -1
}
interface Hit<T> { it: T; from: number; to: number; as: string }
/** The longest name that is said, and of two as long the first. */
function named<T>(plain: string, all: T[], names: (one: T) => string[]): Hit<T> | undefined {
  let best: Hit<T> | undefined
  for (const it of all) for (const name of names(it)) { const from = spot(plain, name), to = from + flat(name).trim().length; if (from >= 0 && (!best || to - from > best.to - best.from || (to - from === best.to - best.from && from < best.from))) best = { it, from, to, as: name } }
  return best
}
export const plural = (one: string) => (/(s|x|z|ch|sh)$/i.test(one) ? `${one}es` : /[^aeiou]y$/i.test(one) ? `${one.slice(0, -1)}ies` : `${one}s`)
const single = (many: string) => (/ies$/i.test(many) ? `${many.slice(0, -3)}y` : /(ch|sh|x|ss|zz)es$/i.test(many) ? many.slice(0, -2) : /[^s]s$/i.test(many) ? many.slice(0, -1) : many)
/** What people say for a table that goes by another name here. */
const ALSO = [['customers', 'clients', 'companies', 'accounts', 'khách hàng', 'công ty'], ['enquiries', 'inquiries', 'leads', 'requests', 'yêu cầu'], ['tasks', 'to-dos', 'todos', 'công việc', 'việc'], ['stock', 'inventory', 'products', 'items', 'hàng hoá', 'sản phẩm'], ['staff', 'employees', 'nhân viên'], ['suppliers', 'vendors', 'nhà cung cấp'], ['jobs', 'orders', 'đơn hàng'], ['spending', 'expenses', 'costs', 'chi tiêu']].map((one) => one.map(flat))

const LOOKS: [RowsAs, RegExp][] = [
  ['tickets', /\btickets?\b|\bphieu\b/], ['board', /\bboard\b|\bkanban\b|\bcolumns?\b|\bcot\b/], ['calendar', /\bcalendar\b|\blich\b/], ['gallery', /\bgallery\b|\bcards\b|\bpictures\b|\bdang the\b/],
  ['timeline', /\btimeline\b|\bgantt\b|\bdong thoi gian\b/], ['grid', /\bgrid\b|\bspreadsheet\b|\bas a table\b|\bdang bang\b/], ['queue', /\blist\b|\bqueue\b|\bdanh sach\b/],
]
const HERS = /\b(?:her|his|their|theirs|hers)\b|\bcua (?:co|anh|chi|ban|em|ho) ?(?:ay)?\b/, COSTS = /spend|spent|cost|expens|payment|bill|invoice|sale|income|wage|fee|charge|\bchi\b|chi phi|hoa don|thanh toan|doanh thu/, COUNT = /\bhow many\b|\bnumber of\b|\bcount\b|\bbao nhieu\b|\bso luong\b/
const PRESS = /\bbutton\b|\bnut\b/, MAKES = /^(?:(?:a|an|one)\s+)?(?:button\s+)?(?:to\s+)?(?:add|new|log|record|make|create|put in|them|ghi|tao|nhap)\b/, CLOCK = /\bclock(?:ing)? (?:in|out)\b|\bcham cong\b/
const FORM = /\bform\b|\bfill in\b|\bbieu mau\b/, ASKS = /\bwait(?:s|ing)? (?:for|on) (?:me|my|you)\b|\bneeds? (?:my|your) yes\b|\bapprovals?\b|\bto approve\b|\bcho toi (?:duyet|dong y)\b|\bcan duyet\b/
const WAITS = /\b(?:customers?|clients?|guests?|people|messages?) (?:who |that |are |still )*(?:wait|waiting|unanswered)\b|\bwho (?:is |still )*(?:waits|waiting)\b(?! for (?!an? (?:answer|reply)|us\b|me\b))|\binbox\b|\bwhatsapp\b|\bkhach (?:dang )?cho\b|\bhop thu\b/
const TEAM = /\bwho(?:'s|’s| is| are|s)? (?:on|in|at|here|working|around|off)\b|\bon shift\b|\bat work\b|\bai (?:dang )?(?:lam|truc)\b|\bdang trong ca\b/, STAFF = /\bstaff\b|\bteam\b|\brota\b|\bnhan vien\b|\bca lam\b/
const TODAY = /\bwhat(?:'s|’s| is) on\b|\bagenda\b|\bappointments?\b|\bmeetings?\b|\bevents?\b|\bcalendar\b|\bschedule\b|\bvisits?\b|\bbookings?\b|\breservations?\b|\blich\b|\bcuoc hen\b/, LISTS = /\bcheck ?lists?\b|\bchecks\b|\bround\b|\bviec dinh ky\b/
const TALK = /\bchat\b|\btalk\b|\bconversation\b|\bmessages\b|#|\btro chuyen\b|\bnhan tin\b/, PICKED = /\bdetails?\b|\bthe one (?:i|you) (?:pick|open|choose)\b|\bchi tiet\b/, PAGE = /\bpage\b|\bguide\b|\btrang\b/
const NUMBER = /\bhow (?:many|much)\b|\bnumber of\b|\bcount of\b|\btotal\b|\bsum of\b|\baverage\b|\bchart\b|\bgraph\b|\btrend\b|\b(?:per|each|every|a|by) (?:day|week|month)\b|\brevenue\b|\bturnover\b|\bincome\b|\bmoney (?:in|out)\b|\bowed\b|\bunpaid\b|\bhours worked\b|\bbao nhieu\b|\bso luong\b|\btong\b|\btrung binh\b|\bbieu do\b|\bdoanh thu\b|\btien (?:vao|ra|sap thu|hoa don)\b|\bgio lam\b|\b(?:theo|moi) (?:ngay|tuan|thang)\b/
const LATE = /\blate\b|\boverdue\b|\btre\b|\bqua han\b/, TODAYS = /\btoday(?:'s|’s)?\b|\bhom nay\b/, SOON = /\bthis week\b|\bsoon\b|\bcoming\b|\btuan nay\b|\bsap toi\b/, MINE = /\bmy\b|\bmine\b|\bcua toi\b/, NOBODY = /\bunassigned\b|\bnobody(?:'s|’s)?\b|\bchua giao\b/
const OPEN = /\bopen\b|\bunfinished\b|\bnot (?:done|finished)\b|\bchua xong\b/, DONE = /\bdone\b|\bfinished\b|\bcompleted\b|\bda xong\b/, ALL = /\ball\b|\bevery\b|\btat ca\b/, NEWEST = /\bnewest\b|\blatest\b|\brecent\b|\bmoi nhat\b/
const OVER = /\b(over|above|more than|under|below|less than|tren|duoi)\s+[^\d\s]?([\d.,]+)\s*(k)?\b/, NOT = /\b(?:not|not yet|isnt|except|without|khong|chua|tru)\s+$/
/** Words that say how, never what. */
const SMALL = new Set('how many much number count total average chart graph per bao nhieu a an the of for to in on at by with and or as that which who is are be it its my mine our all every each new newest latest recent late overdue today todays tomorrow this week soon coming open unfinished done finished list lists queue board kanban column columns ticket tickets card cards gallery picture pictures timeline grid table tables spreadsheet calendar button add log record make create put form fill one some show me see want need i we us first big mot cac nhung cua cho va co la dang moi them nut ghi tao nhap danh sach bang cot phieu the lich tre hom nay tuan'.split(' '))
const ICONS: [RegExp, string][] = [[/kitchen|cook|food|bep|mon an/, 'Utensils:warn'], [/workshop|repair|garage|xuong|\bsua\b/, 'Wrench:warn'], [/\bbar\b|coffee|cafe/, 'Coffee:warn'], [/front|reception|(?<!my )desk|le tan|quay/, 'Store:action'], [/till|shop|store|cua hang/, 'Store:ok'], [/warehouse|stock|pick|pack|kho/, 'Warehouse:info'], [/driver|deliver|route|van|giao hang/, 'Truck:info'], [/money|finance|owner|boss|tien|sep/, 'Banknote:ok'], [/clean|ve sinh/, 'Sparkles:info'], [/team|people|staff|nhan vien/, 'Users:action'], [/wall|tv|man hinh lon/, 'Layers:action'], [/clinic|patient|care|benh/, 'HeartPulse:crit'], [/sale|customer|client|khach/, 'Handshake:action'], [/\bopen|clos(?:e|ing)|mo cua|dong cua/, 'Coffee:warn'], [/morning|desk|\bday\b|sang|\bban\b/, 'Sun:warn']]

const FIELDS = (vi: boolean) => (vi ? { state: 'Trạng thái', who: 'Người làm', due: 'Hạn', states: ['Mới', 'Đang làm', 'Xong'], all: 'Tất cả' } : { state: 'State', who: 'Who', due: 'Due', states: ['New', 'Doing', 'Done'], all: 'Everything' })
function freshTable(box: Box, fresh: Fresh, many: string, one: string): Table {
  const key = flat(many), had = fresh.get(key); if (had) return had
  const t = FIELDS(box.one('house', 'house')?.lang === 'vi'), id = newId(), state = `${id}-state`, big = (words: string) => words.replace(/^./, (first) => first.toUpperCase())
  const made: Table = { id, name: big(many), one: big(one), icon: iconFor(many), order: Math.max(0, ...box.all('table').map((each) => each.order), ...[...fresh.values()].map((each) => each.order)) + 1, by: box.me, at: Date.now(),
    fields: [{ id: 'name', name: big(one), type: 'text' }, { id: state, name: t.state, type: 'choice', options: t.states.map((label, n) => ({ id: `${state}-${n}`, label, tone: (['info', 'warn', 'ok'] as const)[n]! })) }, { id: `${id}-who`, name: t.who, type: 'person' }, { id: `${id}-due`, name: t.due, type: 'date', due: true }],
    views: [{ id: `${id}-all`, name: t.all, kind: 'grid', tests: [], sort: [], hidden: [] }, { id: `${id}-board`, name: t.state, kind: 'board', tests: [], sort: [], hidden: [], group: state }] }
  fresh.set(key, made); return made
}

interface Here { box: Box; tables: Table[]; fresh: Fresh; /** The table that was spoken of last. */ last?: Table; /** "A screen for Hana: her tasks". */ whose?: string }
const namesOf = (table: Table) => [table.name, table.one, plural(table.one)]
function tableIn(here: Here, plain: string): Hit<Table> | undefined {
  const own = named(plain, here.tables, namesOf); if (own) return own
  for (const words of ALSO) { const it = here.tables.find((one) => words.includes(flat(one.name))), hit = it && named(plain, [it], () => words.flatMap((one) => [one, single(one)])); if (hit) return hit }
  // "Bikes" for the one table of cargo bikes.
  const tails = here.tables.flatMap((one) => { const words = one.name.split(' '), tail = words.at(-1)!; return words.length > 1 && tail.length > 3 ? [{ one, tail: flat(tail) }] : [] }), tail = named(plain, tails.filter(({ tail }) => tails.filter((each) => each.tail === tail).length === 1), ({ tail }) => [tail, single(tail)])
  return tail && { ...tail, it: tail.it.one }
}
const dateOf = (table: Table) => table.fields.find((one) => one.type === 'date' && one.due) ?? table.fields.filter((one) => one.type === 'date').at(-1), whoOf = (table: Table) => table.fields.find((one) => one.type === 'person')
/** The money of a row: what it comes to, before what one day or one piece of it costs. */
const moneyOf = (table: Table) => { const all = table.fields.filter((one) => one.type === 'money' || (one.type === 'sum' && !!one.currency)); return all.find((one) => /\btotal\b|\btong\b|thanh tien/.test(flat(one.name))) ?? all.find((one) => /\bamount\b|\bvalue\b|\bso tien\b|\bgia tri\b/.test(flat(one.name))) ?? all.find((one) => !/\b(?:rate|each|per|deposit|day|hour|don gia|coc)\b/.test(flat(one.name))) ?? all[0] }
const working = (box: Box) => box.all('person').filter((one) => !one.left)
const callsOf = (one: Person) => [one.name, `${one.name.split(' ')[0]}`]

/** "Waiting for parts" is said as "how many wait for parts" as well. */
const turns = (label: string) => { const [first = '', ...rest] = label.split(' '), stem = /^(\p{L}{3,})ing$/iu.exec(first)?.[1]; return stem ? [label, ...[stem, `${stem}s`, `${stem}e`, `${stem}es`].map((one) => [one, ...rest].join(' '))] : [label] }
/** Where one of these stands, and whether it is said that it is not so: "not paid", "unpaid". */
const told = (plain: string, names: string[]) => { for (const name of names) { const at = spot(plain, name); if (at >= 0) return { not: NOT.test(plain.slice(0, at)) }; if (spot(plain, `un${flat(name)}`) >= 0) return { not: true } } return undefined }
const LOWS = /\bto order\b|\brunning (?:low|short|out)\b|\blow\b|\b(?:sap het|can dat)\b/
/** Which rows are meant: a state, late, mine, somebody's. */
function testsIn(here: Here, table: Table, plain: string): Test[] {
  const tests: Test[] = [], left = named(plain, [table], namesOf), rest = left ? plain.slice(0, left.from) + ' '.repeat(left.to - left.from) + plain.slice(left.to) : plain
  for (const field of table.fields) {
    if (field.type === 'check') { const it = told(rest, [field.name]); if (it) tests.push({ field: field.id, is: it.not ? 'empty' : 'filled' }) }
    if (field.type !== 'choice' && field.type !== 'choices') continue
    const said = (field.options ?? []).flatMap((one) => { const it = told(rest, turns(one.label)); return it ? [{ one, not: it.not }] : [] }), yes = said.filter((one) => !one.not), no = said.filter((one) => one.not)
    if (yes.length) tests.push({ field: field.id, is: 'is', value: yes.map((each) => each.one.id) }); else if (no.length) tests.push({ field: field.id, is: 'not', value: no.map((each) => each.one.id) }) }
  // A kind that is called "Late" has used the word up: the day says nothing then.
  const used = tests.flatMap((one) => (one.is === 'is' ? (one.value as string[]).map((id) => flat(table.fields.find((field) => field.id === one.field)!.options!.find((option) => option.id === id)!.label)) : [])), when = used.reduce((left, word) => left.replace(word, ' '.repeat(word.length)), rest)
  const day = dateOf(table), who = whoOf(table), done = stateOf(table), over = OVER.exec(rest), sum = over && table.fields.find((one) => isNumber(one.type) && spot(rest, one.name) >= 0) || moneyOf(table), person = who && named(rest, working(here.box), callsOf)
  if (day && LATE.test(when)) tests.push({ field: day.id, is: 'late' }); else if (day && TODAYS.test(when)) tests.push({ field: day.id, is: 'soon', value: 0 }); else if (day && SOON.test(when)) tests.push({ field: day.id, is: 'soon', value: 7 })
  if (who && MINE.test(rest)) tests.push({ field: who.id, is: 'mine' }); else if (who && here.whose && HERS.test(rest)) tests.push({ field: who.id, is: 'is', value: [here.whose] }); else if (who && NOBODY.test(rest)) tests.push({ field: who.id, is: 'empty' }); else if (who && person) tests.push({ field: who.id, is: 'is', value: [person.it.id] })
  if (table.stock && LOWS.test(rest)) tests.push({ field: table.stock.field, is: 'short' })
  else if (over && sum) tests.push({ field: sum.id, is: /over|above|more|tren/.test(over[1]!) ? 'over' : 'under', value: Number(over[2]!.replace(/[.,](?=\d{3}\b)/g, '').replace(',', '.')) * (over[3] ? 1000 : 1) })
  if (done && !tests.some((one) => one.field === done.field.id) && !LATE.test(rest)) { if (OPEN.test(rest)) tests.push({ field: done.field.id, is: 'not', value: [done.done.id] }); else if (DONE.test(rest)) tests.push({ field: done.field.id, is: 'is', value: [done.done.id] }) }
  return tests
}
const groupIn = (table: Table, plain: string): Field | undefined => { const by = /\b(?:by|per|theo)\s+(.+)$/.exec(plain)?.[1]; return by ? named(by, table.fields.filter((one) => one.type === 'choice' || one.type === 'person' || one.type === 'choices' || one.type === 'link'), (one) => [one.name])?.it ?? (/^(?:person|who|nguoi)\b/.test(by) ? whoOf(table) : undefined) : undefined }

function numberIn(here: Here, plain: string, hit: Hit<Table> | undefined): PartOf | undefined {
  const each = /\b(?:per|each|every|a|by|this|theo|moi)\s+(day|week|month|ngay|tuan|thang)\b/.exec(plain)?.[1], step = each ? ({ day: 'day', week: 'week', month: 'month', ngay: 'day', tuan: 'week', thang: 'month' } as const)[each as 'day'] : undefined, drawn = /\bchart\b|\bgraph\b|\btrend\b|\bbieu do\b/.test(plain)
  const plainOf = (ask: Question): PartOf => ({ is: 'number', ask: { ...ask, ...(step ? { step } : {}) }, ...(drawn || step || ask.by ? {} : { as: 'number' as const }) })
  if (!hit) {
    if (/\bmoney out\b|\btien ra\b|\bspend(?:ing)?\b|\bspent\b|\bexpenses\b|\bcosts\b/.test(plain)) return plainOf({ of: 'money', figure: 'out' })
    if (/\boverdue\b|\blate\b|\bqua han\b/.test(plain) && /\binvoices?\b|\bowed\b|\bunpaid\b|\bhoa don\b/.test(plain)) return plainOf({ of: 'money', figure: 'late' })
    if (/\bowed\b|\bunpaid\b|\bsap thu\b/.test(plain)) return plainOf({ of: 'money', figure: 'coming' })
    if (/\brevenue\b|\bturnover\b|\bincome\b|\bmoney\b|\bdoanh thu\b|\btien vao\b/.test(plain)) return { is: 'number', ask: { of: 'money', figure: 'in', step: step ?? 'month' } }
    if (/\bhours\b|\bgio lam\b/.test(plain)) return { is: 'number', ask: { of: 'hours', figure: 'worked', step: step ?? 'week', ...(/\bby (?:person|who)\b|\btheo nguoi\b/.test(plain) ? { by: 'who' } : {}) } }
    if (/\bcustomers?\b|\bkhach\b/.test(plain)) return plainOf({ of: 'customers', figure: /\bnew\b|\bmoi\b/.test(plain) ? 'new' : 'waiting' })
    return undefined
  }
  const table = hit.it, asked = plain.slice(0, hit.from) + plain.slice(hit.to), sums = table.fields.filter((one) => isNumber(one.type)), figure = (named(asked, sums, (one) => [one.name]) ?? named(asked, sums, (one) => one.name.split(' ').filter((word) => word.length > 3)))?.it ?? (/\bhow much\b|\btotal\b|\bsum of\b|\bmoney\b|\bworth\b|\btong\b|\btien\b/.test(asked) || (COSTS.test(flat(table.name)) && !COUNT.test(asked)) ? moneyOf(table) : undefined), by = groupIn(table, asked), tests = testsIn(here, table, plain)
  return plainOf({ of: 'table', table: table.id, ...(tests.length ? { tests } : {}), ...(figure ? { figure: figure.id, ...(/\baverage\b|\btrung binh\b/.test(asked) || figure.type === 'percent' ? { average: true } : {}) } : {}), ...(by ? { by: by.id } : {}), ...(step ? { date: table.fields.find((one) => one.type === 'date' && !one.due)?.id ?? 'made' } : {}) })
}
/** It tells somebody something. */
const SPEAKS = /\b(?:tells?|says?|calls?|asks?|sends?|pings?|bao|nhan|goi)\b/
function pressIn(here: Here, words: string, plain: string, hit: Hit<Table> | undefined, quoted: string | undefined): PartOf | undefined {
  const { box } = here, vi = box.one('house', 'house')?.lang === 'vi'
  if (CLOCK.test(plain)) return { is: 'press', words: quoted ?? (vi ? 'Chấm công' : 'Clock in'), does: { way: 'clock' } }
  const rooms = box.all('room').filter((one) => one.kind === 'room'), main = rooms.find((one) => one.id === 'everyone') ?? rooms[0], room = named(plain, rooms, (one) => [one.name]) ?? (main && named(plain, [main], () => ['everybody', 'everyone', 'the team', 'us all', 'mọi người', 'cả nhóm']))
  if (room && SPEAKS.test(plain)) {
    const rest = words.slice(room.to).replace(/^[\s:,-]*(?:that\s+|rằng\s+|là\s+)?/i, '').replace(/^["“”']|["“”']$/g, '').trim(), said = quoted ?? rest, big = (said || (vi ? 'Cần hỗ trợ ở đây' : 'We need a hand here')).replace(/^./, (one) => one.toUpperCase())
    return { is: 'press', words: big, does: { way: 'say', room: room.it.id, words: big } }
  }
  if (/\bbook\b(?=.*\b(?:in|visit|time|appointment|somebody|someone)\b)|\bdat (?:lich|hen)\b/.test(plain)) return { is: 'press', words: quoted ?? (vi ? 'Đặt lịch' : 'Book a time'), does: { way: 'go', to: 'calendar/new' } }
  if (/\b(?:open|go to|mo)\b/.test(plain) && !MAKES.test(plain)) {
    const doc = named(plain, box.all('doc').filter((one) => !one.bin), (one) => [one.title]), list = named(plain, box.all('list').filter((one) => !one.bin), (one) => [one.name]), at = doc ? ['docs', doc.it.id, doc.it.title] : list ? ['checks', list.it.id, list.it.name] : hit ? ['tables', hit.it.id, hit.it.name] : null
    if (at) return { is: 'press', words: quoted ?? at[2]!, does: { way: 'go', to: `${at[0]}/${at[1]}` } }
  }
  const table = hit?.it ?? (/\bone\b|\bmot cai\b/.test(plain) ? here.last : undefined); if (!table) return undefined
  const set = Object.fromEntries(testsIn(here, table, plain.replace(MAKES, (one) => ' '.repeat(one.length))).flatMap((one) => (one.is === 'is' ? [[one.field, table.fields.find((each) => each.id === one.field)?.type === 'choice' ? (one.value as string[])[0] : one.value]] : one.is === 'mine' ? [[one.field, [box.me]]] : one.is === 'filled' ? [[one.field, true]] : [])))
  return { is: 'press', words: quoted ?? (vi ? `Thêm ${table.one.toLowerCase()}` : `New ${table.one.toLowerCase()}`), does: { way: 'row', table: table.id, ...(Object.keys(set).length ? { set } : {}) } }
}

/** One stretch of words. */
/** "Stuck" alone, or "how many wait for parts" with a table of parts here: the table that has such a state. */
function stands(here: Here, plain: string, hit: Hit<Table> | undefined): Hit<Table> | undefined {
  const by = here.tables.flatMap((table) => table.fields.flatMap((field) => (field.type === 'choice' ? field.options ?? [] : []).flatMap((one) => (one.label.length > 3 && (!hit || (one.label.includes(' ') && table !== hit.it)) ? [{ table, one }] : []))))
  const state = named(plain, by, ({ one }) => (one.label.includes(' ') ? turns(one.label) : [one.label])); if (!state || (hit && (state.from > hit.from || state.to < hit.to))) return undefined
  return `${plain.slice(0, state.from)} ${plain.slice(state.to)}`.split(/[^\p{L}\p{N}]+/u).some((one) => one && !SMALL.has(one)) ? undefined : { it: state.it.table, from: 0, to: 0, as: '' }
}
function readBit(here: Here, words: string, /** The words of a table that was just made. */ again = false): Pick<Bit, 'what' | 'fresh'> {
  const { box } = here, plain = flat(words), quoted = /["“]([^"”]+)["”]/.exec(words)?.[1]?.trim(), bare = plain.replace(/["“][^"”]*["”]/g, (one) => ' '.repeat(one.length)); let hit = tableIn(here, bare)
  const many = !!hit && (flat(hit.as) !== flat(hit.it.one) || flat(hit.it.name) === flat(hit.it.one)), presses = PRESS.test(bare) || CLOCK.test(bare) || (MAKES.test(bare) && !(many && /^new\b/.test(bare)))
  const look = LOOKS.find(([, found]) => found.test(bare.replace(/\bchecklists?\b/g, ' ')))?.[0]
  if (!bare.trim() && quoted) return { what: { is: 'words', words: quoted } }
  if (presses) { const what = pressIn(here, words, bare, hit, quoted); if (what) { if (hit) here.last = hit.it; return { what } }
    // Told to a room that is not here: that is a name to put right, and no table to keep.
    if (quoted && SPEAKS.test(bare)) return {} }
  else {
    if (ASKS.test(bare)) return { what: { is: 'asks' } }
    if (WAITS.test(bare)) return { what: { is: 'waits' } }
    if (TEAM.test(bare) || (!hit && STAFF.test(bare))) return { what: { is: 'team' } }
    hit = stands(here, bare, hit) ?? hit
    // "Unpaid hires" are rows. Nothing else said, it is the money we wait for.
    if (NUMBER.test(hit ? bare.replace(/\bunpaid\b|\bowed\b/g, ' ') : bare)) { const what = numberIn(here, bare, hit); if (what) { if (hit) here.last = hit.it; return { what } } }
    if (PICKED.test(bare) && (hit?.it ?? here.last)) return { what: { is: 'picked', table: (hit?.it ?? here.last)!.id } }
    if (FORM.test(bare) && (hit?.it ?? here.last)) return { what: { is: 'form', table: (hit?.it ?? here.last)!.id } }
    const lists = box.all('list').filter((one) => !one.bin), list = named<Checklist>(bare, lists, (one) => [one.name])?.it ?? (LISTS.test(bare) ? lists.find((one) => one.name.split(' ')[0]!.length > 4 && spot(bare, one.name.split(' ')[0]!) >= 0) ?? (hit ? undefined : lists[0]) : undefined); if (list && (!hit || LISTS.test(bare))) return { what: { is: 'round', list: list.id } }
    if (TALK.test(bare)) { const rooms = box.all('room').filter((one) => one.kind === 'room'), room = named<Room>(bare.replace(/#/g, ' '), rooms, (one) => [one.name])?.it ?? rooms.find((one) => one.id === 'everyone') ?? rooms[0]; if (room) return { what: { is: 'talk', room: room.id } } }
    const doc = named<Doc>(bare, box.all('doc').filter((one) => !one.bin && one.title.length > 3), (one) => [one.title]); if (doc && (!hit || PAGE.test(bare))) return { what: { is: 'page', doc: doc.it.id } }
    if (TODAY.test(bare) && !hit) return { what: { is: 'today' } }
  }
  if (!hit) {
    // A thing nobody has told us of: with a word that says how to show it, or as a plain plural, it becomes a table.
    const own = words.replace(/["“][^"”]*["”]/g, ' ').split(/[^\p{L}\p{N}’'-]+/u).filter((one) => one && !SMALL.has(flat(one).replace(/['’]s$/, ''))), said = own.join(' ').toLowerCase()
    if (again || !own.length || own.length > 3 || !(presses || look || MAKES.test(bare) || LATE.test(bare) || FORM.test(bare) || /\bnew\b|\bmoi\b/.test(bare) || (/[^s]s$/.test(said) && bare.replace(/^\s*(?:the|our|all|my)\s+/, '').trim() === flat(said)))) return {}
    const one = presses || !/s$/.test(said) ? single(said) : single(said), name = /[^\x20-\x7e]/.test(said) ? said : plural(one), table = freshTable(box, here.fresh, name, one); if (!here.tables.includes(table)) here.tables.push(table)
    const { what } = readBit(here, presses ? `button: new ${table.one}` : words.toLowerCase().replace(said, table.name), true); return { what: what ?? { is: 'rows', table: table.id, as: look ?? 'queue', tests: [] }, fresh: table }
  }
  const table = hit.it, tests = testsIn(here, table, bare), group = groupIn(table, bare), as: RowsAs = look ?? (group ? 'board' : 'queue'), done = stateOf(table); here.last = table
  // A list to work from holds what is left to do, unless all of it is asked for.
  if (done && (as === 'queue' || as === 'tickets' || as === 'calendar') && !ALL.test(bare) && !tests.some((one) => one.field === done.field.id || one.is === 'late' || one.is === 'empty' && table.fields.some((field) => field.id === one.field && field.type === 'check'))) tests.push({ field: done.field.id, is: 'not', value: [done.done.id] })
  const day = dateOf(table), fresh = here.fresh.get(flat(table.name))
  return { what: { is: 'rows', table: table.id, as, tests, sort: NEWEST.test(bare) || !day ? { field: 'made', down: true } : { field: day.id }, ...(as === 'board' ? { group: (group ?? done?.field ?? table.fields.find((one) => one.type === 'choice'))?.id } : {}) }, ...(fresh === table ? { fresh } : {}) }
}

const HEAD = /^(?:(?:i|we)\s+(?:want|need)\s+)?(?:(?:a|an|the|one|mot)\s+)?(?:screen|page|place|view|man hinh|trang)\s+(?:for|about|cho|cua|ve)\s+(?:(?:the|our|my)\s+)?/, LEAD = /^(?:(?:i|we)\s+(?:want|need)\s+)?(?:(?:a|an|the|one|mot)\s+)?(?:screen|page|place|view|man hinh|trang)\s+(?:with|showing|that shows|of|co)\s+/, PART = /[,;\n]+|\.(?=\s|$)|\s(?:and|then|plus|with|va|kem|cung)\s/g
/** `near`: the tables that are meant when two go by one name. `fresh` says who a new table is when its words are met again; until they are, it is not one to look among: what was half typed would answer for what is there now. */
const here = (box: Box, fresh: Fresh, near?: Set<string>): Here => { const all = box.all('table').filter((one) => !fresh.has(flat(one.name))); return { box, fresh, tables: [...(near ? [...all.filter((one) => near.has(one.id)), ...all.filter((one) => !near.has(one.id))] : all)] } }
/** What these words alone become: for a part whose words are changed, or that is added. */
export function readPart(box: Box, words: string, fresh: Fresh = new Map(), last?: Table): Pick<Bit, 'what' | 'fresh'> { return readBit({ ...here(box, fresh), last }, brief(words).normalize('NFC')) }
export function readScreen(box: Box, said: string, fresh: Fresh = new Map(), near?: Set<string>): Told {
  const text = brief(said, 8_000).normalize('NFC'), plain = flat(text), at = here(box, fresh, near), bits: Bit[] = [], add = (from: number, to: number, more: Partial<Bit>) => { const cut = text.slice(from, to), lead = cut.length - cut.trimStart().length, words = cut.trim(); if (words) bits.push({ from: from + lead, to: from + lead + words.length, words, ...more }) }
  // A name with "and" in it is one name, and what stands in quotes is left whole.
  const whole = [...text.matchAll(/["“][^"”]*["”]/g)].map((one) => [one.index, one.index + one[0].length] as const); for (const name of [...at.tables.flatMap((one) => [one.name, ...one.fields.flatMap((field) => (field.options ?? []).map((each) => each.label))]), ...box.all('list').map((one) => one.name), ...box.all('doc').map((one) => one.title), ...box.all('room').map((one) => one.name)]) if (/[,.]|(^|\s)(and|with|và|then|plus)\s/i.test(name)) for (let from = spot(plain, name), past = 0; from >= past; past = from + name.length, from = past + spot(plain.slice(past), name)) whole.push([from, from + name.length])
  let from = 0, name = '', who: string[] | undefined
  const colon = plain.indexOf(':'), first = plain.search(/[,;\n]/), head = HEAD.exec(plain)
  if (colon > 0 && colon < 70 && (first < 0 || colon < first) && !PRESS.test(plain.slice(0, colon)) && !whole.some(([a, z]) => a < colon && colon < z)) { name = text.slice(head?.[0].length ?? 0, colon).trim(); add(0, colon, { name: true }); from = colon + 1 }
  else if (head) { const cut = [...plain.matchAll(PART)].find((one) => one.index >= head[0].length)?.index ?? text.length; name = text.slice(head[0].length, cut); add(0, cut, { name: true }); from = cut }
  else from = LEAD.exec(plain)?.[0].length ?? 0
  if (name) { const plainly = flat(name.trim()), person = named(plainly, working(box).filter((one) => !one.agent), callsOf); if (person && person.to - person.from === plainly.length) { who = [person.it.id]; at.whose = person.it.id } }
  const cuts = [...plain.matchAll(PART)].filter((one) => one.index >= from && !whole.some(([a, z]) => a < one.index + one[0].length && one.index < z)).map((one) => [one.index, one.index + one[0].length] as const)
  // "Stuck and doing projects": what stands before the "and" only picks, so it belongs to what comes after.
  const picking = (words: string) => { const said = flat(words).split(/[^\p{L}\p{N}]+/u).filter(Boolean), labels = new Set(at.tables.flatMap((one) => one.fields.flatMap((field) => (field.options ?? []).flatMap((each) => turns(each.label).flatMap((one) => flat(one).split(' ')))))); return said.length > 0 && !tableIn(at, flat(words)) && said.every((one) => SMALL.has(one) || labels.has(one)) }
  for (const [a, z] of [...cuts.filter(([a, z], n) => !(/^\s(?:and|va)\s$/.test(plain.slice(a, z)) && picking(text.slice(cuts[n - 1]?.[1] ?? from, a)) && !!tableIn(at, plain.slice(z, cuts[n + 1]?.[0] ?? text.length)))), [text.length, text.length] as const]) { if (a > from && text.slice(from, a).trim()) add(from, a, readBit(at, text.slice(from, a))); from = Math.max(from, z) }
  name = name.trim()
  // "A screen for late tasks" says its name and what is on it in the same words.
  if (name && !bits.some((one) => one.what)) { const { what, fresh } = readBit(at, name); if (what) { const to = bits[0]!.to; bits[0] = { from: to - name.length, to, words: name, what, fresh } } }
  const table = bits.map((one) => (one.what?.is === 'rows' ? at.tables.find((each) => each.id === (one.what as { table: string }).table) : undefined)).find(Boolean)
  return { name: name.replace(/^./, (one) => one.toUpperCase()), who, icon: ICONS.find(([words]) => words.test(flat(name)))?.[1] ?? table?.icon ?? 'Layers:action', bits }
}
export type { Press }
