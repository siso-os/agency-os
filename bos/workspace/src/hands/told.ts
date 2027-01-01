// origin: siso build. A deed in a few words, for whoever looks at it: what was done, or would be, in both languages.
import { short } from '../base/cut.ts'
import { say } from '../fields/values.ts'
import type { Box } from '../base/box.ts'
import { GATHERED_TOLD_EN, GATHERED_TOLD_VI, gatheredToldAbout, gatheredToldSays } from '../base/gather-said.ts'
import type { LinkBox } from '../base/kind.ts'
import { same } from '../base/merge.ts'
import { hrefOf, rowName } from '../base/links.ts'
import type { Change, Copy, Deed, Entry, Gate, Route, Hatch, Job, Kind, Letter, Message, Person, Pitch, Reach, Remark, Room, Row, Table, Thread, Turn, Stay, Bill, Payment } from '../base/model.ts'
import { to } from '../base/words.ts'
import { goesWith, proposed } from '../bank/say.ts'
import { calledIn, dressedIn, madeIn, setsUp } from './foresee.ts'
import { roomName } from '../talk/rooms.ts'
import { gateSays } from '../yes/say.ts'
import { reachOf } from './may.ts'

/** Done | to be done | several done | several to be done. In Vietnamese "đã" makes the first out of the second. */
export const EN: Record<string, string> = {
  'row.joined': 'Joined {name} with {where}|Join {name} with {where}', 'row.new': 'Added {name} to {where}|Add {name} to {where}|Added {n} rows to {where}|Add {n} rows to {where}', 'row.changed': 'Changed {name}|Change {name}|Changed {n} rows in {where}|Change {n} rows in {where}', 'row.gone': 'Took {name} out of {where}|Take {name} out of {where}|Took {n} rows out of {where}|Take {n} rows out of {where}',
  'remark.new': 'Left a note on {name}|Leave a note on {name}|Left {n} notes|Leave {n} notes', 'message.new': 'Wrote to {name}|Write to {name}|Wrote {n} messages|Write {n} messages', 'message.changed': 'Changed a message in {name}|Change a message in {name}|Changed {n} messages|Change {n} messages', 'message.gone': 'Took back a message in {name}|Take back a message in {name}|Took back {n} messages|Take back {n} messages',
  'job.new': 'Gave {where} a job: {name}|Give {where} a job: {name}|Gave out {n} jobs|Give out {n} jobs',
  'route.new': 'Made the link {name}|Make the link {name}|Made {n} links|Make {n} links', 'route.changed': 'Changed the link {name}|Change the link {name}|Changed {n} links|Change {n} links', 'route.gone': 'Threw away the link {name}|Throw away the link {name}|Threw away {n} links|Throw away {n} links',
  ...GATHERED_TOLD_EN,
  'pitch.new': 'Wrote the post {name}|Write the post {name}|Wrote {n} posts|Write {n} posts', 'pitch.changed': 'Changed the post {name}|Change the post {name}|Changed {n} posts|Change {n} posts', 'copy.new': 'Wrote words for {name}|Write words for {name}|Wrote words for {n} products|Write words for {n} products', 'copy.changed': 'Wrote words for {name}|Write words for {name}|Wrote words for {n} products|Write words for {n} products',
  'letter.new': 'Sent {name} {where}|Send {name} {where}|Sent {n} papers as a link|Send {n} papers as a link', 'letter.signed': '{name} signed {where}|{name} signs {where}|{n} papers were signed|{n} papers are signed', 'letter.off': 'Shut the link of {name} to {where}|Shut the link of {name} to {where}|Shut {n} links to papers|Shut {n} links to papers',
  'login.new': 'Shared the login {name}|Share the login {name}|Shared {n} logins|Share {n} logins', 'login.changed': 'Changed the login {name}|Change the login {name}|Changed {n} logins|Change {n} logins', 'login.gone': 'Threw away the login {name}|Throw away the login {name}|Threw away {n} logins|Throw away {n} logins',
  'hatch.new': 'Asked {name} for files|Ask {name} for files|Asked {n} people for files|Ask {n} people for files', 'hatch.changed': 'Looked at what {name} sent in|Look at what {name} sent in|Looked at what {n} people sent in|Look at what {n} people sent in', 'hatch.gone': 'Threw away the link for {name}|Throw away the link for {name}|Threw away {n} links for files|Throw away {n} links for files',
  'stay.new': 'Began the first days of {name}|Begin the first days of {name}|Began the first days of {n} people|Begin the first days of {n} people', 'stay.changed': 'Moved on with {name}, who is new|Move on with {name}, who is new|Moved on with {n} people who are new|Move on with {n} people who are new', 'stay.gone': 'Took away the first days of {name}|Take away the first days of {name}|Took away the first days of {n} people|Take away the first days of {n} people',
  'person.new': 'Let {name} in|Let {name} in|Let {n} people in|Let {n} people in', 'person.rights': 'Changed what {name} may do here|Change what {name} may do here|Changed what {n} people may do here|Change what {n} people may do here', 'role.new': 'Made the role {name}|Make the role {name}|Made {n} roles|Make {n} roles', 'department.new': 'Made the department {name}|Make the department {name}|Made {n} departments|Make {n} departments', 'department.changed': 'Changed the department {name}|Change the department {name}|Changed {n} departments|Change {n} departments', 'department.gone': 'Took away the department {name}|Take away the department {name}|Took away {n} departments|Take away {n} departments', 'role.changed': 'Changed the role {name}|Change the role {name}|Changed {n} roles|Change {n} roles', 'role.gone': 'Took away the role {name}|Take away the role {name}|Took away {n} roles|Take away {n} roles', 'gate.new': 'Made a rule for a yes: {name}|Make a rule for a yes: {name}|Made {n} rules for a yes|Make {n} rules for a yes', 'gate.changed': 'Changed a rule for a yes: {name}|Change a rule for a yes: {name}|Changed {n} rules for a yes|Change {n} rules for a yes', 'gate.gone': 'Took away a rule for a yes: {name}|Take away a rule for a yes: {name}|Took away {n} rules for a yes|Take away {n} rules for a yes',
  'table.new': 'Made the table {name}|Make the table {name}|Made {n} tables|Make {n} tables', 'table.changed': 'Changed the fields of {name}|Change the fields of {name}|Changed the fields of {n} tables|Change the fields of {n} tables', 'table.labels': 'Chose how the labels of {name} look|Choose how the labels of {name} look|Chose the labels of {n} tables|Choose the labels of {n} tables',
  'note.new': 'Left a note about {name}|Leave a note about {name}|Left {n} notes about customers|Leave {n} notes about customers',
  'later.new': 'Kept words for {name} until later|Keep words for {name} until later|Kept {n} messages until later|Keep {n} messages until later',
  new: 'Made {name}|Make {name}|Made {n} things|Make {n} things', changed: 'Changed {name}|Change {name}|Changed {n} things|Change {n} things', gone: 'Took away {name}|Take away {name}|Took away {n} things|Take away {n} things', more: '{n} more',
}
export const VI: Record<string, string> = {
  'row.joined': 'Gộp {name} vào {where}', 'row.new': 'Thêm {name} vào {where}|Thêm {n} dòng vào {where}', 'row.changed': 'Sửa {name}|Sửa {n} dòng trong {where}', 'row.gone': 'Bỏ {name} khỏi {where}|Bỏ {n} dòng khỏi {where}', 'remark.new': 'Ghi chú ở {name}|Để lại {n} ghi chú', 'message.new': 'Nhắn cho {name}|Gửi {n} tin nhắn', 'message.changed': 'Sửa một tin nhắn ở {name}|Sửa {n} tin nhắn', 'message.gone': 'Rút một tin nhắn ở {name}|Rút {n} tin nhắn',
  'pitch.new': 'Viết bài đăng {name}|Viết {n} bài đăng', 'pitch.changed': 'Sửa bài đăng {name}|Sửa {n} bài đăng', 'copy.new': 'Viết mô tả cho {name}|Viết mô tả cho {n} sản phẩm', 'copy.changed': 'Viết mô tả cho {name}|Viết mô tả cho {n} sản phẩm',
  'job.new': 'Giao việc cho {where}: {name}|Giao {n} việc',
  ...GATHERED_TOLD_VI,
  'route.new': 'Tạo link {name}|Tạo {n} link', 'route.changed': 'Sửa link {name}|Sửa {n} link', 'route.gone': 'Bỏ link {name}|Bỏ {n} link',
  'letter.new': 'Gửi {name} {where}|Gửi {n} giấy tờ bằng liên kết', 'letter.signed': 'Có chữ ký của {name} trên {where}|Có chữ ký trên {n} giấy tờ', 'letter.off': 'Đóng liên kết của {name} đến {where}|Đóng {n} liên kết giấy tờ', 'person.new': 'Cho {name} vào|Cho {n} người vào', 'person.rights': 'Đổi quyền của {name}|Đổi quyền của {n} người', 'role.new': 'Tạo vai trò {name}|Tạo {n} vai trò', 'department.new': 'Tạo bộ phận {name}|Tạo {n} bộ phận', 'department.changed': 'Sửa bộ phận {name}|Sửa {n} bộ phận', 'department.gone': 'Bỏ bộ phận {name}|Bỏ {n} bộ phận', 'role.changed': 'Sửa vai trò {name}|Sửa {n} vai trò', 'role.gone': 'Bỏ vai trò {name}|Bỏ {n} vai trò', 'gate.new': 'Thêm quy tắc duyệt: {name}|Thêm {n} quy tắc duyệt', 'gate.changed': 'Sửa quy tắc duyệt: {name}|Sửa {n} quy tắc duyệt', 'gate.gone': 'Bỏ quy tắc duyệt: {name}|Bỏ {n} quy tắc duyệt',
  'table.new': 'Tạo bảng {name}|Tạo {n} bảng', 'table.changed': 'Sửa các trường của {name}|Sửa các trường của {n} bảng', 'table.labels': 'Chọn kiểu nhãn của {name}|Chọn kiểu nhãn của {n} bảng',
  'note.new': 'Ghi chú về {name}|Để lại {n} ghi chú về khách',
  'later.new': 'Hẹn gửi cho {name}|Hẹn gửi {n} tin',
  'login.new': 'Chia sẻ tài khoản {name}|Chia sẻ {n} tài khoản', 'login.changed': 'Sửa tài khoản {name}|Sửa {n} tài khoản', 'login.gone': 'Bỏ tài khoản {name}|Bỏ {n} tài khoản',
  'hatch.new': 'Nhờ {name} gửi tệp|Nhờ {n} người gửi tệp', 'hatch.changed': 'Xem tệp {name} gửi đến|Xem tệp {n} người gửi đến', 'hatch.gone': 'Bỏ liên kết gửi tệp của {name}|Bỏ {n} liên kết gửi tệp',
  'stay.new': 'Chuẩn bị đón {name}|Chuẩn bị đón {n} người mới', 'stay.changed': 'Làm thêm một bước cho người mới {name}|Làm thêm bước cho {n} người mới', 'stay.gone': 'Bỏ phần đón người mới {name}|Bỏ phần đón {n} người mới',
  new: 'Tạo {name}|Tạo {n} mục', changed: 'Sửa {name}|Sửa {n} mục', gone: 'Bỏ {name}|Bỏ {n} mục', more: '{n} việc khác',
}

export type How = 'new' | 'changed' | 'gone'
const binned = (item: unknown) => !!(item as { bin?: number } | null)?.bin
export const howOf = ({ now, was }: Change): How => (!now || (binned(now) && !binned(was)) ? 'gone' : was ? 'changed' : 'new')
/** What one change is about: its name, the place it is in, and its address while it is there. */
export function about(box: Box, change: Change): { name: string; where: string; at: string; href?: string } {
  const item = (change.now ?? change.was) as unknown, id = change.item, here = howOf(change) !== 'gone', be = <T,>(is: Kind) => (change.of === is ? (item as T) : undefined)
  const row = be<Row>('row'), message = be<Message>('message') ?? be<Message>('later'), remark = be<Remark>('remark'), job = be<Job>('job')
  if (row) { const table = box.one('table', row.table), first = table?.fields[0]; return { name: (table && first && say(box, table, row, first)) || rowName(box, id) || '…', where: table?.name ?? '', at: row.table, href: here ? hrefOf(box, { of: 'row', id }) : undefined } }
  if (message || change.of === 'room') { const room = box.one('room', message?.room ?? id) ?? (message ? undefined : (item as Room)); return { name: room ? roomName(room, message?.by ?? box.me, new Map(box.all('person').map((one) => [one.id, one]))) : '…', where: '', at: room?.id ?? '', href: room ? to('talk', room.id) : undefined } }
  if (remark) return { name: remark.on.of === 'doc' ? box.one('doc', remark.on.id)?.title ?? '…' : rowName(box, remark.on.id), where: '', at: remark.on.id, href: hrefOf(box, remark.on) }
  if (job) return { name: job.title, where: box.one('person', job.agent)?.name ?? '', at: job.agent, href: here ? to('agents', id) : undefined }
  if (change.of === 'letter') { const one = item as Letter; return { name: one.who, where: one.sheet.lang === 'vi' && one.sheet.kind !== 'doc' ? one.sheet.title.replace(/^./, (first) => first.toLowerCase()) : one.sheet.title, at: id, href: here && box.one(one.on.of, one.on.id) ? to('print', one.on.of, one.on.id, one.sheet.kind) : undefined } }
  if (change.of === 'route') return { name: (item as Route).name, where: '', at: '', href: here ? to('posts', 'links', id) : undefined }
  if (change.of === 'pitch') { const one = item as Pitch; return { name: `“${short(one.title ?? one.words.trim().split('\n')[0] ?? '', 60)}”`, where: '', at: '', href: here ? to('posts', 'at', id) : undefined } }
  if (change.of === 'copy') { const one = item as Copy; return { name: rowName(box, one.good), where: '', at: '', href: here ? to('words', 'check', id) : undefined } }
  if (change.of === 'login') return { name: (item as { name: string }).name, where: '', at: '', href: here ? to('people', 'logins', id) : undefined }
  if (change.of === 'hatch') { const { who, on } = item as Hatch; return { name: who, where: '', at: on.id, href: here ? hrefOf(box, on) : undefined } }
  if (change.of === 'stay') { const one = box.one('person', id); return { name: one?.name ?? (item as Stay).asks?.name ?? '…', where: '', at: '', href: here && one ? to('people', id, 'start') : undefined } }
  const own = gatheredToldAbout(change.of, item, id, here, box as unknown as LinkBox)
  if (own) return own
  if (change.of === 'role') return { name: (item as { name: string }).name, where: '', at: '', href: here ? to('settings', 'roles', id) : undefined }
  if (change.of === 'gate') return { name: gateSays(box, item as Gate, box.one('house', 'house')?.lang ?? 'en'), where: '', at: '', href: here ? to('yes', 'rules') : undefined }
  const named = item as { name?: string; title?: string }, at = ({ table: 'tables', person: 'people', department: 'dept' } as Partial<Record<Kind, string>>)[change.of]
  return { name: named.name ?? named.title ?? '…', where: '', at: '', href: here && at ? to(at, id) : undefined }
}
function saysOf(change: Change): string {
  const how = howOf(change), now = change.now as unknown, was = change.was as unknown
  const ownSays = gatheredToldSays(change.of, how, was, now)
  if (ownSays) return ownSays
  if (change.of === 'letter' && how === 'changed') { const one = now as Letter, had = was as Letter; if (one.signed && !had.signed) return 'letter.signed'; if (one.off && !had.off) return 'letter.off' }
  if (change.of === 'table' && how === 'changed' && !same((now as Table).labels, (was as Table).labels)) return 'table.labels'
  if (change.of === 'person' && how === 'changed' && ((now as Person).access !== (was as Person).access || String((now as Person).roles ?? '') !== String((was as Person).roles ?? ''))) return 'person.rights'
  return `${change.of}.${how}` in EN ? `${change.of}.${how}` : how
}

/** What a sale takes off the shelf, and each step it goes through, is part of the sale and not one thing more. */
export function alongIn(changes: Change[]): Set<Change> {
  const along = new Set<Change>(), sales = new Set<string>(), still = { slips: 0, lots: 0, at: 0, by: 0 }
  if (!changes.some((one) => one.of === 'order' || one.of === 'claim' || one.of === 'errand' || one.of === 'commission')) return along
  for (const one of changes) {
    const a = one.was as Row | null, z = one.now as Row | null
    if (one.of === 'trip' || (one.of === 'order' && sales.has(one.item)) || (one.of === 'row' && !!a && !!z && !(same(a.slips, z.slips) && same(a.lots, z.lots)) && same({ ...a, ...still }, { ...z, ...still }))) along.add(one)
    if (one.of === 'order') sales.add(one.item)
  }
  return along
}
/** A set-off or an old thing that is undone turns back the payments it wrote itself and opens their invoices again. No money moves, so none is said
 *  to be given back. A payment it did not write is not in here, and is said. */
export function turnedWith(changes: Change[]): Set<Change> {
  const turned = new Set<Change>()
  for (const { of, was, now } of changes) {
    const paper = was as { state?: string; payment?: string; settled?: { payments?: string[]; bill?: string } } | null
    if ((of !== 'triOffset' && of !== 'tradeIn') || !paper || paper.state === 'undone' || (now as { state?: string } | null)?.state !== 'undone') continue
    const wrote = new Set([...(paper.settled?.payments ?? []), paper.payment].filter(Boolean)), orders = new Set<string>()
    for (const one of changes) { const pay = one.now as Payment | null; if (one.of === 'payment' && !one.was && pay?.turns && wrote.has(pay.turns)) { turned.add(one); if (pay.order) orders.add(pay.order) } }
    for (const one of changes) { const had = one.was as Bill | null, open = one.now as Bill | null; if (one.of === 'bill' && had && open && (one.item === paper.settled?.bill || (had.state === 'paid' && open.state === 'sent' && orders.has(had.order ?? '')))) turned.add(one) }
  }
  return turned
}
/** Only a set-off comes undone, and nothing is given back beside it. */
export const undoesThree = (changes: Change[]): boolean => {
  const turned = turnedWith(changes)
  return changes.some((one) => one.of === 'triOffset' && (one.now as { state?: string } | null)?.state === 'undone') && changes.every((one) => one.of === 'triOffset' || turned.has(one))
}
/** Changes of one kind, in one place: what a deed is told by. */
export interface Heap { says: string; reach: Reach; changes: Change[]; name: string; where: string; at: string; href?: string }
export function heapsOf(box: Box, changes: Change[]): Heap[] {
  // An answer moves its customer to another heap by itself: that is not said twice.
  // The parts of a screen are told as the screen, once, and what a line of the bank was booked as with that line.
  const along = new Set([...alongIn(changes), ...turnedWith(changes)]), heaps = new Map<string, Heap>(), drawn = new Set(changes.flatMap((one) => (one.of === 'screen' ? [one.item] : []))), booked = goesWith(changes), files = changes.some((one) => one.of === 'statement'), answered = new Set(changes.flatMap((one) => (one.of === 'turn' && one.now ? [(one.now as Turn).thread] : [])))
  for (const one of changes) {
    if (along.has(one)) continue
    if (one.of === 'thread' && answered.has(one.item) && (one.now as Thread | null)?.whose === (one.was as Thread | null)?.whose) continue
    if ((one.of !== 'entry' && booked.has(`${one.of}/${one.item}`)) || (files && (one.of === 'account' || (one.of === 'entry' && !(one.now as Entry | null)?.did)))) continue
    if (one.of === 'part') { const on = ((one.now ?? one.was) as { screen: string }).screen; if (drawn.has(on)) continue; drawn.add(on) }
    const says = saysOf(one), it = one.of === 'entry' && (one.now as Entry | null)?.did ? { ...about(box, one), where: proposed(box, one.now as Entry, changes, box.one('house', 'house')?.lang ?? 'en') } : about(box, one), key = `${says}/${it.at}`, had = heaps.get(key)
    if (had) had.changes.push(one); else heaps.set(key, { says, reach: reachOf(one), changes: [one], ...it })
  }
  return [...heaps.values()].sort((a, z) => z.changes.length - a.changes.length)
}
const MANY_OF = { table: ['table', 'tables', 'bảng'], room: ['room', 'rooms', 'phòng'], list: ['checklist', 'checklists', 'danh sách việc'], row: ['row', 'rows', 'dòng'] } as const
/** "6 tables", "2 rooms". */
export const countsOf = (changes: Change[], lang: 'en' | 'vi') => madeIn(changes).map(([of, many]) => `${many} ${MANY_OF[of][lang === 'vi' ? 2 : many === 1 ? 0 : 1]}`)
export interface Piece { words: string; /** What it is about, to stand out. */ name?: boolean }
/** "Changed", then "Customer portal". `todo` says it as something not done yet. */
export function piecesOf(box: Box, changes: Change[], lang: 'en' | 'vi', todo = false, called?: string): Piece[] {
  if (setsUp(changes)) return [{ words: lang === 'vi' ? (todo ? 'Thiết lập ' : 'Đã thiết lập ') : todo ? 'Set up ' : 'Has set up ' }, { words: calledIn(changes) || called || countsOf(changes, lang).slice(0, 2).join(lang === 'vi' ? ' và ' : ' and '), name: true }]
  const dressed = dressedIn(changes)
  if (dressed) return lang === 'vi' ? [{ words: todo ? 'Thay diện mạo cho ' : 'Đã thay diện mạo cho ' }, { words: dressed.name, name: true }] : [{ words: todo ? 'Give ' : 'Has given ' }, { words: dressed.name, name: true }, { words: ' a new look' }]
  // However much goes over, it is one thing: two customers who are the same.
  const gone = changes.map((one) => (one.of === 'row' && !(one.was as Row | null)?.joined ? (one.now as Row | null) : null)).find((one) => one?.joined)
  if (gone) { const forms = (lang === 'vi' ? VI : EN)['row.joined']!.split('|'), form = lang === 'vi' && !todo ? 'Đã gộp {name} vào {where}' : forms[todo ? 1 : 0] ?? forms[0]!; return form.split(/(\{\w+\})/).filter(Boolean).map((one): Piece => (one === '{name}' ? { words: rowName(box, gone.id), name: true } : one === '{where}' ? { words: rowName(box, gone.joined!.to), name: true } : { words: one })) }
  const heaps = heapsOf(box, changes), first = heaps[0]
  if (!first) return []
  const several = first.changes.length > 1, forms = (lang === 'vi' ? VI : EN)[first.says]!.split('|'), form = lang === 'vi' ? forms[several ? 1 : 0]! : forms[(several ? 2 : 0) + (todo ? 1 : 0)]!
  const said = lang === 'vi' && !todo ? `Đã ${form[0]!.toLowerCase()}${form.slice(1)}` : form, rest = heaps.reduce((n, one) => n + one.changes.length, 0) - first.changes.length
  const pieces = said.split(/(\{\w+\})/).filter(Boolean).map((one): Piece => (one === '{name}' ? { words: first.name, name: true } : one === '{where}' ? { words: first.where, name: several } : one === '{n}' ? { words: String(first.changes.length) } : { words: one }))
  return rest ? [...pieces, { words: `${lang === 'vi' ? ' và ' : ' and '}${(lang === 'vi' ? VI : EN).more!.replace('{n}', String(rest))}` }] : pieces
}
export const deedSays = (box: Box, deed: Deed, lang: 'en' | 'vi') => (deed.labelProposal && !deed.changes.length && deed.told) ? deed.told : piecesOf(box, deed.changes, lang, deed.state === 'asks' || deed.state === 'no', deed.called).map((one) => one.words).join('')
