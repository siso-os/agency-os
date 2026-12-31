// origin: siso build. All that happened on one day, whoever did it: read off what is kept anyway, so nobody writes anything down for it.
import type { Box } from '../base/box.ts'
import { called } from '../base/called.ts'
import { hrefOf, rowName } from '../base/links.ts'
import type { Bill, Change, Kind, Lang } from '../base/model.ts'
import { openDay } from '../base/seen.ts'
import { runsOf } from '../hands/lines.ts'
import { piecesOf, type Piece } from '../hands/told.ts'
import { billSum, minor } from '../money/sums.ts'
import { roomName, seesRoom } from '../talk/rooms.ts'
import { timesIn } from '../calendar/times.ts'
import { hrefOn } from '../roles/pages.ts'
import { hm } from '../time/hours.ts'

export type Sort = 'talk' | 'customer' | 'page' | 'table' | 'money' | 'time' | 'check' | 'word' | 'file' | 'job' | 'rule' | 'day'
/** `by` is one of us; `name` is somebody from outside, or a rule. `quiet` passes by without stopping the film. Work that is a run of
 *  small things began at `since` and is `many` of them. */
export interface Happening { id: string; at: number; since?: number; many?: number; sort: Sort; says: Piece[]; by?: string; name?: string; quote?: string; changes?: Change[]; amount?: string; picture?: string; people?: string[]; href?: string; quiet?: boolean }

const MINUTE = 60_000, SOON = 4 * MINUTE
const SAY = {
  en: { thanked: 'Thanked |', wrote: 'Wrote in |', direct: 'Wrote to |', in: 'Wrote to us', out: 'Answered |', note: 'Left a note on |', yes: 'Said yes: |', no: 'Said no: |', back: 'Took back: |', sent: 'Sent an invoice to |', put: 'Put in a bill from |', theyPaid: 'Paid us', paid: 'Paid |', began: 'Started work', ended: 'Stopped after |', round: 'Finished |', gave: 'Gave | a job', job: 'Finished |', page: 'Worked on |', newPage: 'Began the page |', row: 'Changed |', newRow: 'Added |', rows: 'Changed {n} things in |', newRows: 'Added {n} things to |', off: 'Asked for days off', week: 'Sent in a week of work', rule: 'Did its part', file: 'Added |', files: 'Added {n} files', board: 'Drew on |', starts: 'Began', picture: 'A picture', voice: 'A voice note', place: 'A place', sheet: 'A file' },
  vi: { thanked: 'Đã cảm ơn |', wrote: 'Đã nhắn trong |', direct: 'Đã nhắn cho |', in: 'Nhắn cho mình', out: 'Đã trả lời |', note: 'Đã ghi chú về |', yes: 'Đã đồng ý: |', no: 'Không đồng ý: |', back: 'Đã rút lại: |', sent: 'Đã gửi hoá đơn cho |', put: 'Đã nhập hoá đơn của |', theyPaid: 'Đã trả tiền cho mình', paid: 'Đã trả |', began: 'Bắt đầu làm', ended: 'Nghỉ sau |', round: 'Đã làm xong |', gave: 'Đã giao việc cho |', job: 'Đã làm xong |', page: 'Đã viết ở |', newPage: 'Đã tạo trang |', row: 'Đã sửa |', newRow: 'Đã thêm |', rows: 'Đã sửa {n} mục trong |', newRows: 'Đã thêm {n} mục vào |', off: 'Xin nghỉ', week: 'Đã gửi giờ làm của tuần', rule: 'Đã tự làm phần của nó', file: 'Đã thêm |', files: 'Đã thêm {n} tệp', board: 'Đã vẽ trên |', starts: 'Bắt đầu', picture: 'Một bức ảnh', voice: 'Một tin thoại', place: 'Một địa điểm', sheet: 'Một tệp' },
} satisfies Record<Lang, Record<string, string>>
type Words = keyof typeof SAY.en
const SORT: Partial<Record<Kind, Sort>> = { bill: 'money', doc: 'page', message: 'talk', turn: 'customer', day: 'day' }
/** Words as they are read: links by their name, no marks. */
const plain = (box: Box, words: string) => words.replace(/@\[(\w+):([^\]]+)\]/g, (_, of: string, id: string) => (of === 'person' ? box.one('person', id)?.name : of === 'row' ? rowName(box, id) : of === 'doc' ? box.one('doc', id)?.title : '') || '').replace(/[*`_~]/g, '').replace(/\s+/g, ' ').trim()

export function happened(box: Box, from: number, until: number, lang: Lang): Happening[] {
  const out: Happening[] = [], here = (at: number | undefined): at is number => !!at && at >= from && at < until, people = new Map(box.all('person').map((one) => [one.id, one]))
  const say = (which: Words, name = '', n = 0): Piece[] => SAY[lang][which].replace('{n}', String(n)).split(/(\|)/).filter(Boolean).map((one) => (one === '|' ? { words: name, name: true } : { words: one }))
  const deeds = box.all('deed').filter((one) => people.get(one.by)?.agent), byAgent = new Set(deeds.flatMap((one) => one.changes.map((change) => `${one.by} ${change.of} ${change.item}`)))
  /** A thing says who had it last and when. What an agent did to it is told by its deed, with before and after. */
  const told = (by: string, of: string, id: string) => byAgent.has(`${by} ${of} ${id}`)

  const when = (one: (typeof deeds)[number]) => (one.state === 'done' && one.said ? one.said.at : one.at), done = deeds.filter((one) => (one.state === 'done' || one.state === 'back') && here(when(one))).sort((a, z) => when(z) - when(a))
  for (const by of new Set(done.map((one) => one.by))) for (const run of runsOf(box, done.filter((one) => one.by === by))) { const last = run[0]!, changes = run.flatMap((one) => one.changes), since = when(run.at(-1)!); out.push({ id: last.id, at: when(last), by, sort: SORT[changes[0]!.of] ?? 'table', says: piecesOf(box, changes, lang, false, run.length > 1 ? undefined : last.called), changes, href: `#/agents/${last.id}`, ...(run.length > 1 ? { since, many: run.length } : {}) }) }
  for (const one of deeds) {
    if (one.said && here(one.said.at)) out.push({ id: `${one.id} said`, at: one.said.at - 1, by: one.said.by, sort: 'word', says: [...say(one.state === 'no' ? 'no' : one.state === 'back' ? 'back' : 'yes', people.get(one.by)?.name), { words: ', ' }, ...piecesOf(box, one.changes, lang, true).map((piece, n) => (n ? piece : { ...piece, words: piece.words.replace(/^./, (first) => first.toLowerCase()) }))], quote: one.said.words, href: `#/agents/${one.id}` })
  }
  for (const one of box.all('message')) { if (!here(one.at) || told(one.by, 'message', one.id)) continue; const room = box.one('room', one.room); if (room && seesRoom(room, box.me)) out.push({ id: one.id, at: one.at, by: one.by, sort: 'talk', says: say(room.kind === 'room' ? 'wrote' : 'direct', room.kind === 'room' || one.by === box.me ? roomName(room, box.me, people) : people.get(box.me)?.name), quote: plain(box, one.words), href: hrefOf(box, { of: 'room', id: room.id, at: one.id }) }) }
  for (const one of box.all('turn')) {
    if (!here(one.at) || told(one.by, 'turn', one.id)) continue
    const thread = box.one('thread', one.thread), file = box.one('file', one.files?.[0]); if (!thread) continue
    const kind = file?.type.startsWith('image') ? 'picture' : file?.type.startsWith('audio') ? 'voice' : file ? 'sheet' : one.place ? 'place' : undefined
    out.push({ id: one.id, at: one.at, sort: 'customer', says: say(one.way, thread.who.name), quote: plain(box, one.words) || (kind && SAY[lang][kind]), picture: kind === 'picture' ? file?.url : undefined, href: `#/inbox/${thread.id}`, ...(one.way === 'in' ? { name: thread.who.name } : { by: one.by }) })
  }
  for (const one of box.all('bill')) if (here(one.at) && one.state !== 'draft' && one.state !== 'void' && !told(one.by, 'bill', one.id)) { const paid = one.state === 'paid'; out.push({ id: one.id, at: one.at, sort: 'money', amount: minor(billSum(one as Bill).all, one.currency), href: hrefOf(box, { of: 'bill', id: one.id }), ...(paid && one.way === 'in' ? { name: one.who, says: say('theyPaid') } : { by: one.by, says: say(paid ? 'paid' : one.way === 'in' ? 'sent' : 'put', one.who) }) }) }
  for (const one of box.all('shift')) { if (here(one.start)) out.push({ id: `${one.id} on`, at: one.start, by: one.who, sort: 'time', says: say('began'), quiet: true }); if (here(one.end) && one.end - one.start > 60 * MINUTE) out.push({ id: `${one.id} off`, at: one.end, by: one.who, sort: 'time', says: say('ended', hm(Math.round((one.end - one.start) / MINUTE) - (one.rest ?? 0))), quiet: true }) }
  for (const one of box.all('round')) { const list = box.one('list', one.list); if (list && here(one.done)) out.push({ id: one.id, at: one.done, by: one.by, sort: 'check', says: say('round', list.name), href: hrefOf(box, { of: 'round', id: one.id }) }) }
  for (const one of box.all('thanks')) if (here(one.at) && !told(one.by, 'thanks', one.id)) out.push({ id: one.id, at: one.at, by: one.by, sort: 'word', says: say('thanked', one.to.map((id) => called(people.get(id))).filter(Boolean).join(', ')), quote: one.words, href: hrefOf(box, { of: 'thanks', id: one.id }) })
  for (const one of box.all('job')) { const href = hrefOf(box, { of: 'job', id: one.id }), end = one.state === 'done' ? one.lines.at(-1)?.at : undefined; if (here(one.at)) out.push({ id: `${one.id} given`, at: one.at, by: one.by, sort: 'job', says: say('gave', people.get(one.agent)?.name), quote: one.title, href }); if (here(end) && end > one.at) out.push({ id: one.id, at: end, by: one.agent, sort: 'job', says: say('job', one.title), quote: plain(box, one.lines.at(-1)!.words), href }) }
  for (const one of box.all('doc')) if (here(one.at) && !one.bin && !told(one.by, 'doc', one.id)) out.push({ id: one.id, at: one.at, by: one.by, sort: 'page', says: say(here(one.made) && one.at - one.made < 10 * MINUTE ? 'newPage' : 'page', one.title), href: hrefOf(box, { of: 'doc', id: one.id }) })
  for (const one of box.all('board')) if (!one.bin) for (const [who, at] of Object.entries(one.hands ?? {})) if (here(at)) out.push({ id: `${one.id} ${who}`, at, by: who, sort: 'page', says: say('board', one.title), href: hrefOf(box, { of: 'board', id: one.id }) })
  for (const one of box.all('leave')) if (here(one.at) && one.state === 'asked') out.push({ id: one.id, at: one.at, by: one.who, sort: 'time', says: say('off'), quote: one.note, href: '#/time' })
  for (const one of box.all('week')) if (here(one.at) && one.state === 'sent') out.push({ id: one.id, at: one.at, by: one.who, sort: 'time', says: say('week'), href: '#/time' })
  for (const one of box.all('ran')) { const rule = box.one('rule', one.rule); if (rule && here(one.at) && one.did.length) out.push({ id: one.id, at: one.at, name: rule.name || '…', sort: 'rule', says: say('rule'), quote: one.did.map((did) => did.words).filter(Boolean).join(' · ') || undefined, href: `#/rules/${rule.id}` }) }
  for (const one of timesIn(box, from, until)) if (here(one.start) && !one.all && one.people.length > 1 && openDay(one, box.me)) out.push({ id: `${one.id} began`, at: one.start, name: one.title, people: one.people, sort: 'day', says: say('starts'), href: `#/calendar/${one.id}` })

  // Many small things of one hand in one place are one thing.
  const heaps = new Map<string, { since: number; at: number; by: string; made: boolean; table: string; rows: string[] }>()
  for (const one of box.all('row').filter((row) => here(row.at) && !row.bin && !told(row.by, 'row', row.id)).sort((a, z) => a.at - z.at)) { const made = one.at - one.made < MINUTE, key = `${one.by} ${one.table} ${made}`, last = heaps.get(key); if (last && one.at - last.at < SOON) { last.rows.push(one.id); last.at = one.at } else { if (last) heaps.set(`${key} ${last.at}`, last); heaps.set(key, { since: one.at, at: one.at, by: one.by, made, table: one.table, rows: [one.id] }) } }
  for (const one of heaps.values()) { const many = one.rows.length > 1, name = many ? box.one('table', one.table)?.name : rowName(box, one.rows[0]!); if (name) out.push({ id: `rows ${one.rows[0]}`, at: one.at, by: one.by, sort: 'table', says: say(many ? (one.made ? 'newRows' : 'rows') : one.made ? 'newRow' : 'row', name, one.rows.length), href: many ? `#/tables/${one.table}` : hrefOf(box, { of: 'row', id: one.rows[0]! }), ...(many ? { since: one.since, many: one.rows.length } : {}) }) }
  const files = box.all('file').filter((one) => here(one.at) && !one.bin && !one.of && !!one.by && !box.all('turn').some((turn) => turn.files?.includes(one.id))).sort((a, z) => a.at - z.at)
  for (let n = 0; n < files.length;) { const first = files[n]!; let k = n + 1; while (k < files.length && files[k]!.by === first.by && files[k]!.at - files[k - 1]!.at < SOON) k++; out.push({ id: `file ${first.id}`, at: files[k - 1]!.at, by: first.by, sort: 'file', says: k - n > 1 ? say('files', '', k - n) : say('file', first.name), picture: k - n === 1 && first.type.startsWith('image') ? first.url : undefined, href: `#/files/${first.id}` }); n = k }
  return out.map((one) => (one.href && !hrefOn(box, one.href) ? { ...one, href: undefined } : one)).sort((a, z) => a.at - z.at || (a.id < z.id ? -1 : 1))
}

/** Whose line it stands on: one of us, or everybody from outside together. */
export const lineOf = (one: Happening) => one.by ?? (one.sort === 'customer' || one.sort === 'money' ? 'outside' : one.sort === 'rule' ? 'rules' : 'together')
