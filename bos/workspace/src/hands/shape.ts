// origin: siso build. Setting a business up, all in one go: what it is called and how it looks, its tables with what is in them, its rooms
// and its checklists. It is one act, so whoever is asked says one yes to the whole of it, and one press takes it all back. What is left out
// gets what most businesses would want: a table with a state has a board, one with a day has a calendar.
import { CORNERS, LOOKS, GROUNDS, FRAMES, ICONS, LETTERS, SPACINGS, STYLES, hexOf, isCorners, isFrame, isIcons, isLetters, isSpacing, isStyle, lookFor } from '@siso-blocks/bos'
import type { Box } from '../base/box.ts'
import { GLYPH_NAMES } from '../base/glyph-names.ts'
import { iconFor } from '../base/icon-for.ts'
import { rowName } from '../base/links.ts'
import { newId, type Choice, type Field, type FieldType, type House, type Move, type Room, type Row, type Table, type Test, type Tone, type View, type ViewKind } from '../base/model.ts'
import { fold } from '../base/words.ts'
import { stepsOf } from '../checks/ready.ts'
import { makeList } from '../checks/rounds.ts'
import { readRepeat } from '../mine/read.ts'
import { faultOf } from '../fields/formula.ts'
import { becomeShelf, guess, mind, movesFor, onceIs } from '../stock/shelf.ts'
import { dayAt, dayKey, makeRow, setValues } from '../fields/values.ts'
import { layMore, type SaidMore } from './more.ts'
import { logoFrom } from './logo.ts'
import { fieldBy, namedIn, personBy, readValue, tableBy, tables, Wrong } from './names.ts'
import { applySettings } from './settings-apply.ts'
import type { BusinessSettings } from './settings.ts'
import { screen } from './screen.ts'

export const TYPES: FieldType[] = ['text', 'long', 'number', 'money', 'percent', 'date', 'choice', 'choices', 'person', 'check', 'link', 'url', 'email', 'phone', 'rating', 'picture', 'file', 'sum']
export const KINDS_OF_VIEW: ViewKind[] = ['grid', 'board', 'calendar', 'diary', 'gallery', 'timeline', 'form', 'chart', 'shelf']
export interface SaidField { name: string; type?: FieldType; was?: string; choices?: string[]; to?: string; sum?: string; deadline?: boolean; time?: boolean }
export interface SaidView { name: string; as: ViewKind; group?: string; date?: string; until?: string; figure?: string; where?: unknown[]; sort?: string[]; hide?: string[]; intro?: string }
/** Which number of the table minds itself, and what moves it: other tables by their names, `when` the state or tick from which a row counts. */
export interface SaidStock { number: string; low?: string; full?: string; pack?: string; unit?: string; place?: string; from?: string; until?: string; cost?: string; /** The day what is there was counted. */ counted?: string; /** How many are on their way, by the row's name. */ coming?: Record<string, number>; /** What came in or went out by hand since: row, how many (less than nothing went out), day, why. */ slips?: [string, number, string, string?][]; moves?: { with: string; count?: string; day?: string; when?: string; in?: boolean }[] }
export interface SaidTable { stock?: SaidStock; name?: string; table?: string; one?: string; icon?: string; use?: 'tasks' | 'book' | 'customers'; fields?: SaidField[]; views?: SaidView[]; drop?: string[]; rows?: Record<string, unknown>[] }
export interface SaidRoom { name: string; about?: string; only?: string[] }
export interface SaidList { name: string; steps: string; icon?: string; repeats?: string; by?: string; who?: string[] }
export interface SaidHouse { name?: string; line?: string; address?: string; currency?: string; look?: string; picture?: string; icon?: string; logo?: string; letters?: string; frame?: string; style?: string; corners?: string; spacing?: string; second?: string; icons?: string }
export interface SaidShape extends SaidMore { business?: SaidHouse; tables?: SaidTable[]; rooms?: SaidRoom[]; checklists?: SaidList[]; /** Each a sentence (screens/read.ts). */ screens?: string[] }

const TONES: Tone[] = ['neutral', 'action', 'info', 'ok', 'warn', 'crit']
/** What a word for a state usually means. Green is finished: a row that has reached it is done, so it is never given by chance. */
const MEANS: [RegExp, Tone][] = [
  [/^(done|finished|complete[d]?|paid|won|delivered|collected|picked up|closed|sold|approved|passed|signed|returned|xong|hoan thanh|da xong|da tra|da giao|da ban|da duyet|da lay)$/, 'ok'],
  [/^(lost|cancel+ed|late|overdue|stuck|blocked|broken|failed|refused|rejected|no show|out|empty|urgent|high|huy|da huy|tre|qua han|hong|gap|het hang|tu choi)$/, 'crit'],
  [/^(waiting|on hold|paused|low|to check|checking|to pay|unpaid|pending|soon|cho|dang cho|tam dung|sap het|cho duyet|chua tra)$/, 'warn'],
  [/^(doing|in progress|working|started|on the way|baking|cooking|making|confirmed|booked|active|dang lam|dang giao|da dat|da xac nhan)$/, 'info'],
  [/^(new|to do|todo|idea|draft|open|none|moi|can lam|nhap)$/, 'neutral'],
]
const NEXT: Tone[] = ['neutral', 'info', 'action', 'warn']
/** "Paid" or "Paid:ok". One that is there already keeps who it is, and so do the rows that have it. */
function choicesOf(said: string[], had: Choice[] = []): Choice[] {
  return said.map((one, n) => {
    const cut = one.lastIndexOf(':'), told = cut > 0 ? (one.slice(cut + 1).trim() as Tone) : undefined, label = (told && TONES.includes(told) ? one.slice(0, cut) : one).trim(), was = had.find((other) => fold(other.label) === fold(label))
    if (!label) throw new Wrong('A choice needs a word.')
    return { id: was?.id ?? newId(), label, tone: (told && TONES.includes(told) ? told : undefined) ?? was?.tone ?? MEANS.find(([test]) => test.test(fold(label)))?.[1] ?? NEXT[n % NEXT.length]! }
  }).filter((one, n, all) => all.findIndex((other) => fold(other.label) === fold(one.label)) === n)
}
/** Names an agent often says for a drawing we have under another. */
const SAME: Record<string, string> = { house: 'Home', calendar: 'CalendarDays', calendarheart: 'CalendarCheck', keyround: 'Key', cog: 'Settings', trees: 'TreePine', utensilscrossed: 'Utensils', pentool: 'Pencil', contact: 'IdCard', foldercheck: 'Folder', user: 'Users', userround: 'Users', table: 'Table2', building: 'Building2', barchart: 'BarChart3', piechart: 'ChartPie', dollarsign: 'Banknote', creditcard: 'Wallet', shoppingcart: 'ShoppingBag', mappin: 'Map', wand: 'Sparkles', alerttriangle: 'TriangleAlert' }
/** A drawing or a picture there is not costs nobody the rest: it gets the usual one, and hears what there is. */
function iconOf(said: string | undefined, or: string, missed: Missed): string {
  if (!said) return or
  const [name = '', tone = or.split(':')[1] ?? 'action'] = said.split(':'), wanted = name.trim().toLowerCase(), found = GLYPH_NAMES.find((one) => one.toLowerCase() === wanted) ?? SAME[wanted]
  if (!found) missed.drawings.push(said)
  return `${found ?? or.split(':')[0]}:${TONES.includes(tone as Tone) ? tone : (or.split(':')[1] ?? 'action')}`
}
interface Missed { drawings: string[]; pictures: string[] }
const lang = (box: Box) => box.one('house', 'house')?.lang ?? 'en'
const pair = (box: Box, en: string, vi: string) => (lang(box) === 'vi' ? vi : en)
/** What a table's formula may name: its own fields, and those of the rows its links point at. */
const names = (box: Box, table: Table) => table.fields.flatMap((one) => [one.name, ...(one.type === 'link' ? (box.one('table', one.to)?.fields ?? []).map((far) => `${one.name}.${far.name}`) : [])])

/** The field as it is said, on top of the one it was. `at` finds a table by its name among those here and those that come with it. */
function fieldOf(box: Box, table: Table, said: SaidField, had: Field | undefined, at: (name: string) => Table): Field {
  const type = said.type ?? had?.type ?? (said.choices ? 'choice' : said.sum ? 'sum' : said.to ? 'link' : 'text'), name = said.name.trim(), no = (why: string): never => { throw new Wrong(`${table.name}, ${name}: ${why}`) }
  if (!name) throw new Wrong(`${table.name}: a field needs a name.`)
  if (had && had.type !== type) no(`it is ${had.type} and has things in it. Make a new field, and drop this one when it is empty.`)
  const options = type === 'choice' || type === 'choices' ? (said.choices ? choicesOf(said.choices, had?.options) : had?.options) : undefined
  if ((type === 'choice' || type === 'choices') && !options?.length) no('say its choices.')
  if (type === 'link' && !said.to && !had?.to) no('say which table with to.')
  if (type === 'sum' && !said.sum && !had?.sum) no('say how it is worked out with sum, as {Price} * {Count}.')
  const currency = box.one('house', 'house')?.currency
  return { ...(had ?? { id: newId() }), name, type, ...(options ? { options } : {}), ...(type === 'link' && said.to ? { to: at(said.to).id } : {}), ...(type === 'sum' && said.sum ? { sum: said.sum } : {}), ...(type === 'money' ? { currency: had?.currency ?? currency } : {}), ...(type === 'date' && said.deadline !== undefined ? { due: said.deadline } : {}), ...(type === 'date' && said.time !== undefined ? { hour: said.time || undefined } : {}) }
}
/** A sum of money is money, unless one amount is divided by another. */
const cashy = (table: Table, field: Field) => { const paid = table.fields.filter((one) => one.currency && one.id !== field.id && field.sum!.includes(`{${one.name}}`)); return paid.length && !(field.sum!.includes('/') && paid.length > 1) ? paid[0]!.currency : undefined }

function viewOf(table: Table, said: SaidView, had: View | undefined, testsOf: (table: Table, given: unknown) => Test[]): View {
  const id = (name: string | undefined) => (name ? fieldBy(table, name).id : undefined), of = (...types: FieldType[]) => table.fields.find((one) => types.includes(one.type))?.id, dates = table.fields.filter((one) => one.type === 'date'), no = (why: string): never => { throw new Wrong(`${table.name}, the view ${said.name}: ${why}`) }
  const group = id(said.group) ?? (['board', 'chart'].includes(said.as) ? of('choice') ?? of('person') : said.as === 'diary' ? of('person') : undefined), date = id(said.date) ?? (['calendar', 'timeline'].includes(said.as) ? dates[0]?.id : said.as === 'diary' ? (dates.find((one) => one.hour) ?? dates[0])?.id : undefined), until = id(said.until) ?? (said.as === 'timeline' ? dates.find((one) => one.id !== date)?.id : undefined), cover = ['gallery', 'board'].includes(said.as) ? of('picture') : undefined
  if (['board', 'chart'].includes(said.as) && !group) no('it stands by a choice or a person, and the table has neither.')
  if (['calendar', 'timeline', 'diary'].includes(said.as) && !date) no('it stands on a date, and the table has none.')
  return {
    id: had?.id ?? newId(), name: said.name.trim() || no('it needs a name.'), kind: said.as, tests: testsOf(table, said.where), hidden: (said.hide ?? []).map((one) => id(one)!), sort: (said.sort ?? []).map((one) => ({ field: id(one.replace(/^-/, ''))!, ...(one.startsWith('-') ? { down: true } : {}) })),
    ...(group ? { group } : {}), ...(date ? { date } : {}), ...(until ? { until } : {}), ...(cover ? { cover } : {}), ...(said.figure ? { figure: id(said.figure) } : {}), ...(said.intro ? { intro: said.intro } : {}),
  }
}
/** The views of a table nobody named any for. */
const usual = (box: Box, table: Table): SaidView[] => [
  { name: pair(box, 'Everything', 'Tất cả'), as: 'grid' },
  ...(table.fields.some((one) => one.type === 'choice') ? [{ name: pair(box, 'Board', 'Bảng thẻ'), as: 'board' as const }] : []),
  ...(table.fields.some((one) => one.type === 'date') ? [{ name: pair(box, 'Calendar', 'Lịch'), as: 'calendar' as const }] : []),
  ...(table.fields.some((one) => one.type === 'date' && one.hour) ? [{ name: pair(box, 'Diary', 'Sổ hẹn'), as: 'diary' as const, until: table.fields.find((one) => one.type === 'number' && /min|long|length|duration|phut|thoi luong/.test(fold(one.name)))?.name }] : []),
]

function layTables(box: Box, said: SaidTable[], testsOf: (table: Table, given: unknown) => Test[], missed: Missed): string[] {
  const now = Date.now(), last = Math.max(0, ...box.all('table').map((one) => one.order)), here = tables(box)
  // Every table is there before any field is, so two can point at each other.
  const laid = said.map((one, n) => {
    if (one.table) return { one, fresh: false, table: tableBy(box, one.table) }
    const name = one.name?.trim(), twin = here.find((other) => fold(other.name) === fold(name ?? ''))
    if (!name) throw new Wrong('A new table needs a name. To change one that is there, say which with table.')
    if (twin) throw new Wrong(`There is a table “${twin.name}” already (table/${twin.id}). Say table: “${twin.name}” to change it, or give this one another name.`)
    if (said.some((other, at) => at < n && fold(other.name ?? '') === fold(name))) throw new Wrong(`“${name}” is said twice.`)
    if (!one.fields?.length) throw new Wrong(`${name} needs fields. The first is what a row is called by.`)
    return { one, fresh: true, table: box.put('table', { id: newId(), name, one: one.one?.trim() || pair(box, 'Row', 'Dòng'), icon: iconFor(name), order: last + n + 1, fields: [], views: [], by: box.me, at: now }) }
  })
  const at = (name: string) => tableBy(box, name)
  for (const { one, fresh, table } of laid) {
    const fields = [...table.fields]
    for (const each of one.fields ?? []) {
      const key = fold((each.was ?? each.name).trim()), index = fields.findIndex((other) => fold(other.name) === key)
      if (each.was && index < 0) throw new Wrong(`${table.name} has no “${each.was}”.`)
      const next = fieldOf(box, table, each, fields[index], at)
      if (index < 0) fields.push(next); else fields[index] = next
    }
    if (fresh && !['text', 'link', 'date', 'person', 'sum'].includes(fields[0]!.type)) throw new Wrong(`${table.name}: the first field is what a row is called by, so it is text, not ${fields[0]!.type}.`)
    box.patch('table', table.id, { fields, ...(one.name && !fresh ? { name: one.name.trim() } : {}), ...(one.one ? { one: one.one.trim() } : {}), icon: iconOf(one.icon, table.icon, missed), ...(one.use ? { use: one.use } : {}), at: now })
  }
  for (const { one, table } of laid) {
    const next = box.one('table', table.id)!, gone = (one.drop ?? []).map(fold), known = [...next.fields.map((each) => each.name), ...next.views.map((each) => each.name)], stray = (one.drop ?? []).find((each) => !known.some((other) => fold(other) === fold(each)))
    if (stray) throw new Wrong(`${next.name} has no “${stray}” to drop. It has ${known.join(', ')}.`)
    const kept = next.fields.filter((each) => !gone.includes(fold(each.name)))
    if (!kept.length || kept[0]!.id !== next.fields[0]!.id) throw new Wrong(`${next.name}: “${next.fields[0]!.name}” is what its rows are called by. Rename it instead, with was.`)
    const fields = kept.map((each) => {
      if (each.type !== 'sum') return each
      const fault = faultOf(each.sum!, names(box, { ...next, fields: kept }))
      if (fault) throw new Wrong(`${next.name}, ${each.name}: ${fault.why === 'field' ? `there is no field “${fault.at}”${fault.near ? `. Did you mean “${fault.near}”` : ''}` : `the sum does not work at “${fault.at}”`}${fault.near && fault.why === 'field' ? '?' : '.'} It can name ${names(box, { ...next, fields: kept }).filter((name) => name !== each.name).join(', ')}.`)
      const currency = cashy({ ...next, fields: kept }, each)
      return currency ? { ...each, currency } : each
    }), table_ = { ...next, fields }, views = next.views.filter((each) => !gone.includes(fold(each.name)))
    const said_ = one.views?.length ? [...(views.length || one.views.some((each) => each.as === 'grid') ? [] : usual(box, table_).slice(0, 1)), ...one.views] : views.length ? [] : usual(box, table_)
    for (const each of said_) { const index = views.findIndex((other) => fold(other.name) === fold(each.name)), view = viewOf(table_, each, views[index], testsOf); if (index < 0) views.push(view); else views[index] = view }
    if (!views.length) throw new Wrong(`${next.name} needs one view to be seen in.`)
    box.patch('table', table.id, { fields, views })
  }
  const rows = laid.flatMap(({ one, table }) => (one.rows ?? []).map((values) => {
    const now = box.one('table', table.id)!, read = Object.entries(values).map(([key, value]) => [fieldBy(now, key), value] as const), plain = read.filter(([field]) => field.type !== 'link')
    return { table: now, links: read.filter(([field]) => field.type === 'link'), row: makeRow(box, now, Object.fromEntries(plain.map(([field, value]) => [field.id, readValue(box, now, field, value)]).filter(([, value]) => value !== undefined))) }
  }))
  // A row can point at one that comes later, so they are tied together once all of them are there.
  for (const { table, links, row } of rows) if (links.length) setValues(box, row, { ...row.values, ...Object.fromEntries(links.map(([field, value]) => [field.id, readValue(box, table, field, value)])) } as Row['values'])
  // The numbers stand there already, so they were counted, and from here on they mind themselves.
  for (const { one, table } of laid) layStock(box, box.one('table', table.id)!, one)
  return laid.map(({ fresh, table, one }) => { const now = box.one('table', table.id)!; return `${fresh ? 'Made' : 'Changed'} table/${table.id} ${now.name}: ${now.fields.map((each) => each.name).join(', ')}. Views: ${now.views.map((each) => each.name).join(', ')}.${one.rows?.length ? ` ${one.rows.length} rows.` : ''}` })
}

function layStock(box: Box, table: Table, { stock: said, views }: SaidTable) {
  if (!said) { if (views?.some((one) => one.as === 'shelf') && !table.stock) becomeShelf(box, table, pair(box, 'In stock', 'Tồn kho'), pair(box, 'Order at', 'Đặt khi còn')); return }
  const id = (name: string | undefined, of = table) => (name ? fieldBy(of, name).id : undefined), number = fieldBy(table, said.number); if (number.type !== 'number') throw new Wrong(`${table.name}: “${number.name}” is not a number, and a shelf needs one that says how many there are.`)
  const moves = said.moves?.map((one): Move => {
    const there = tableBy(box, one.with), link = there.fields.find((each) => each.type === 'link' && each.to === table.id), when = one.when === undefined ? undefined : there.fields.find((each) => each.type === 'check' && fold(each.name) === fold(one.when!)) ?? there.fields.find((each) => each.type === 'choice' && each.options?.some((option) => fold(option.label) === fold(one.when!)))
    if (!link) throw new Wrong(`${there.name} has no field that links to ${table.name}, so it cannot move it.`)
    if (one.when !== undefined && !when) throw new Wrong(`${there.name} has no state or tick “${one.when}”.`)
    const count = id(one.count, there), day = id(one.day, there), once = when && onceIs(when, when.options?.find((option) => fold(option.label) === fold(one.when!))?.id)
    return { id: newId(), table: there.id, link: link.id, ...(count ? { count } : {}), ...(day ? { day } : {}), ...(once ? { when: once } : {}), ...(one.in ? { up: true } : {}) }
  })
  const rest = Object.fromEntries((['low', 'full', 'pack', 'unit', 'place', 'from', 'until', 'cost'] as const).flatMap((part) => (said[part] ? [[part, id(said[part])]] : [])))
  mind(box, table, { ...guess(box, table), ...rest, field: number.id, moves: moves ?? movesFor(box, table) }, said.counted)
  const rowOf = (name: string) => { const row = box.one('row', namedIn(box, table, name)[0]); if (!row) throw new Wrong(`${table.name} has no “${name}”.`); return row }
  for (const [name, n] of Object.entries(said.coming ?? {})) box.patch('row', rowOf(name).id, { coming: { n, at: Date.now(), by: box.me } })
  for (const [name, n, day, why] of said.slips ?? []) { const row = rowOf(name); box.patch('row', row.id, { slips: [...row.slips ?? [], { id: newId(), n, at: Math.min(dayAt(day), Date.now()), by: box.me, ...(why ? { why } : {}) }] }) }
}

function layRoom(box: Box, said: SaidRoom, n: number): string {
  const name = said.name.trim().replace(/^#/, ''), had = box.all('room').find((one) => one.kind === 'room' && fold(one.name) === fold(name))
  if (!name) throw new Wrong('A room needs a name.')
  if (had) { if (!said.about || said.only) throw new Wrong(`There is a room #${had.name} already (room/${had.id}).`); box.patch('room', had.id, { about: said.about }); return `Changed room/${had.id} #${had.name}` }
  const only = said.only?.map((one) => personBy(box, one).id), room: Room = { id: newId(), name, kind: 'room', people: only ? [...new Set([box.me, ...only])] : box.all('person').filter((one) => !one.left).map((one) => one.id), order: Date.now() + n, read: {}, ...(said.about ? { about: said.about } : {}), ...(only ? { closed: true } : {}) }
  return `Made room/${box.put('room', room).id} #${name}`
}
function layList(box: Box, said: SaidList, missed: Missed): string {
  const name = said.name.trim(), had = box.all('list').find((one) => !one.bin && fold(one.name) === fold(name)), steps = stepsOf(said.steps), start = dayKey(Date.now()), repeat = said.repeats ? readRepeat(said.repeats, start) : { every: 'day' as const }
  if (!name || !steps.length) throw new Wrong('A checklist needs a name and its steps, one on each line.')
  if (had) throw new Wrong(`There is a checklist “${had.name}” already (list/${had.id}).`)
  if (!repeat) throw new Wrong(`“${said.repeats}” is not a rule. Write it as every day, every weekday, every Friday or every month on the 1st.`)
  if (said.by && !/^([01]\d|2[0-3]):[0-5]\d$/.test(said.by)) throw new Wrong(`by is a time of day, as 09:00, not “${said.by}”.`)
  return `Made list/${makeList(box, { name, steps, icon: iconOf(said.icon, iconFor(name, 'ListTodo:action'), missed), repeat, start, ...(said.by ? { time: said.by } : {}), who: (said.who ?? []).map((one) => personBy(box, one).id) }).id} ${name}: ${steps.length} steps`
}
function layHouse(box: Box, said: SaidHouse, missed: Missed): string {
  const part: Partial<House> = {}, currency = said.currency?.trim().toUpperCase(), ground = said.picture && GROUNDS.find((one) => fold(one.name) === fold(said.picture!))
  if (said.name?.trim()) part.name = said.name.trim()
  if (said.line !== undefined) part.line = said.line.trim()
  if (said.address !== undefined) part.head = said.address.trim() || undefined
  if (currency) { try { new Intl.NumberFormat('en', { style: 'currency', currency }) } catch { throw new Wrong(`“${said.currency}” is not a currency. Write it as EUR.`) } part.currency = currency }
  if (said.logo) { const { logo, colours } = logoFrom(said.logo); part.logo = said.look ? { ...logo, rough: true } : logo; if (!said.look && colours[0]) part.look = colours[0] }
  if (said.look) { const look = lookFor(said.look); if (!look) throw new Wrong(`There is no look “${said.look}”. Write a colour as #e4572e, or one of ${LOOKS.join(', ')}.`); part.look = look }
  if (said.letters) { if (!isLetters(said.letters)) throw new Wrong(`letters is one of ${LETTERS.join(', ')}.`); part.letters = said.letters }
  if (said.icons) { if (!isIcons(said.icons)) throw new Wrong(`icons is one of ${ICONS.join(', ')}.`); part.icons = said.icons }
  if (said.frame) { if (!isFrame(said.frame)) throw new Wrong(`frame is one of ${FRAMES.join(', ')}.`); part.frame = said.frame }
  if (said.style) { if (!isStyle(said.style)) throw new Wrong(`style is one of ${Object.keys(STYLES).join(', ')}.`); Object.assign(part, STYLES[said.style]) }
  if (said.corners) { if (!isCorners(said.corners)) throw new Wrong(`corners is one of ${CORNERS.join(', ')}.`); part.corners = said.corners }
  if (said.spacing) { if (!isSpacing(said.spacing)) throw new Wrong(`spacing is one of ${SPACINGS.join(', ')}.`); part.spacing = said.spacing }
  if (said.second) { const second = hexOf(said.second); if (!second) throw new Wrong('Write the second colour as #f2b705.'); part.second = second }
  if (said.picture) { if (ground) part.ground = ground.name; else missed.pictures.push(said.picture) }
  if (said.icon) part.mark = iconOf(said.icon, 'Layers', missed).split(':')[0]!
  if (!Object.keys(part).length && !missed.pictures.length) throw new Wrong('Say what about the business: name, line, address, currency, look, second, style, logo, letters, frame, corners, spacing, icons, picture or icon.')
  if (!Object.keys(part).length) return 'Changed nothing of the business'
  const hello = part.ground ? box.one('doc', 'welcome') : undefined, was = box.one('house', 'house')!.ground
  if (hello && (hello.cover === was || hello.cover === 'harbour')) box.patch('doc', hello.id, { cover: part.ground! })
  box.patch('house', 'house', part)
  return `Set ${Object.keys(part).map((one) => ({ mark: 'icon', ground: 'picture' })[one] ?? one).join(', ')} of the business`
}

export function setUp(box: Box, given: SaidShape | BusinessSettings, testsOf: (table: Table, given: unknown) => Test[]): string {
  if ('version' in given || 'roles' in given || 'packs' in given) return applySettings(box, given)
  const before = new Set(box.all('table').map((one) => one.id))
  // The currency first: the amounts that come after are in it.
  const missed: Missed = { drawings: [], pictures: [] }, told = [...(given.business ? [layHouse(box, given.business, missed)] : []), ...(given.tables?.length ? layTables(box, given.tables, testsOf, missed) : []), ...(given.rooms ?? []).map((one, n) => layRoom(box, one, n)), ...(given.checklists ?? []).map((one) => layList(box, one, missed)), ...layMore(box, given, testsOf)]
  // Its screens last, as they speak of all that came before. The first is in the bar, unless something is there already.
  for (const says of given.screens ?? []) told.push(screen(box, { says, top: !box.all('screen').some((one) => one.top) }, new Set(box.all('table').filter((one) => !before.has(one.id)).map((one) => one.id))))
  if (!told.length) throw new Wrong('Say what to set up: business, tables, rooms, checklists or screens.')
  if (missed.drawings.length) told.push(`There is no drawing ${missed.drawings.join(', ')}, so the usual one is there. There are ${GLYPH_NAMES.join(', ')}.`)
  if (missed.pictures.length) told.push(`There is no picture “${missed.pictures[0]}”, so it stays as it was. There are ${GROUNDS.map((one) => one.name).join(', ')}.`)
  return told.join('\n')
}
