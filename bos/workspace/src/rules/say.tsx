// origin: siso build. A rule as a sentence, and as a row of small drawings: what sets it off, then what it does.
import { Fragment, type ComponentType, type ReactNode, type SVGProps } from 'react'
import { Banknote, Bell, Bot, CalendarClock, Clock, FileCheck, FilePlus, Globe, Handshake, Inbox, ListTodo, ListTree, MessageCircle, PackageX, PencilLine, Plane, PlugZap, Plus, Repeat, Send, Split, Star, Table2, UserPlus, Zap } from 'lucide-react'
import { useRepeatText } from '@siso-blocks/bos'
import { useBox, type Box } from '../base/box.ts'
import { called } from '../base/called.ts'
import { TONE } from '../base/glyph.tsx'
import type { Act, Doing, Rule, Tone, When } from '../base/model.ts'
import { count, words } from '../base/words.ts'
import { roomName } from '../talk/rooms.ts'
import { list, optionOf } from '../fields/values.ts'

type Icon = ComponentType<SVGProps<SVGSVGElement>>
export const WHENS: When['is'][] = ['added', 'becomes', 'day', 'round', 'writes', 'said', 'quote', 'asked', 'low', 'off', 'late', 'joins', 'hook']
export const WHEN_ICON: Record<When['is'], [Icon, Tone]> = {
  added: [Plus, 'ok'], becomes: [Split, 'info'], day: [CalendarClock, 'warn'], round: [Repeat, 'action'],
  said: [MessageCircle, 'info'], writes: [Inbox, 'ok'], off: [Plane, 'ok'], late: [Banknote, 'crit'],
  joins: [UserPlus, 'action'], hook: [PlugZap, 'action'],
  quote: [FileCheck, 'action'], asked: [Star, 'warn'], low: [PackageX, 'crit'],
}
export const DO_ICON: Record<Doing, [Icon, Tone]> = {
  tell: [Bell, 'warn'], say: [MessageCircle, 'info'], set: [PencilLine, 'action'], add: [Table2, 'ok'],
  job: [Bot, 'action'], list: [ListTodo, 'ok'], page: [FilePlus, 'info'], write: [Send, 'info'],
  give: [Handshake, 'warn'], send: [Globe, 'action'],
  wait: [Clock, 'warn'], if: [Split, 'info'], each: [ListTree, 'action'],
}
export const useRuleWords = words(
  {
    when: 'When',
    added: 'a row is added to {table}', becomes: '{field} in {table} becomes {value}', day: 'it is {days} {field} in {table}',
    round: 'it is {time}, {repeat}', said: 'somebody says {words} in {room}', writes: 'a customer writes {words} {only}',
    off: 'somebody asks for days off', late: 'an invoice is not paid in time', joins: 'somebody joins',
    hook: 'something arrives at a web address', quote: 'a quote is sent', asked: 'a customer answers “how was it?”',
    low: 'a product in {table} drops under its minimum',
    k_added: 'A row is added', k_becomes: 'A field changes', k_day: 'A date comes near', k_round: 'At a set time',
    k_said: 'Somebody says a word', k_writes: 'A customer writes', k_off: 'Somebody asks for days off',
    k_late: 'An invoice is late', k_joins: 'Somebody joins', k_hook: 'Something arrives at a web address',
    k_quote: 'A quote is sent', k_asked: 'A customer answers “how was it?”', k_low: 'A product drops under its minimum',
    tell: 'tell {who}', say: 'write in {room}', set: 'change {field} to {value}', add: 'add a row to {table}',
    job: 'give {agent} a job', list: 'start the checklist {list}', page: 'make a page {template}',
    write: 'write to the customer', give: 'give them to {who}', send: 'send it to {url}',
    wait: 'wait {wait}', if: 'only if {checks}', each: 'for each {over}',
    d_tell: 'Tell somebody', d_say: 'Write in a room', d_set: 'Change the row', d_add: 'Add a row',
    d_job: 'Give an agent a job', d_list: 'Start a checklist', d_page: 'Make a page', d_write: 'Write to the customer',
    d_give: 'Give the customer to somebody', d_send: 'Send to a web address',
    d_wait: 'Wait', d_if: 'Only if, otherwise', d_each: 'For each',
    anyWords: 'anything', always: 'at any time', first: 'for the first time', closed: 'while we are closed', free: 'whoever is free',
    any: 'anything else', anyRoom: 'any room', days: 'day|days', hours: 'hour|hours', minutes: 'minute|minutes',
    before: 'before', after: 'after', on: 'the day of', owners: 'the owners', who: 'whoever it is about',
    in: 'whoever is in', nobody: 'nobody yet', choose: 'choose', empty: 'empty', today: 'today',
    untilAnswer: 'until they answer', untilPaid: 'until it is paid', untilDone: 'until it is done', untilBecomes: 'until it changes',
    orFirst: 'or {n}, whichever is first', eachLines: 'line of the order', eachRows: 'row in {table}',
  },
  {
    when: 'Khi',
    added: 'có dòng mới trong {table}', becomes: '{field} trong {table} thành {value}', day: 'đến {days} {field} trong {table}',
    round: 'đến {time}, {repeat}', said: 'ai đó nói {words} trong {room}', writes: 'khách nhắn {words} {only}',
    off: 'ai đó xin nghỉ', late: 'hoá đơn chưa trả đúng hạn', joins: 'có người mới',
    hook: 'có dữ liệu gửi tới địa chỉ web', quote: 'báo giá được gửi đi', asked: 'khách trả lời “trải nghiệm thế nào?”',
    low: 'sản phẩm trong {table} xuống dưới mức tối thiểu',
    k_added: 'Có dòng mới', k_becomes: 'Một cột thay đổi', k_day: 'Sắp đến một ngày', k_round: 'Vào giờ đã định',
    k_said: 'Ai đó nói một từ', k_writes: 'Khách nhắn tin', k_off: 'Ai đó xin nghỉ',
    k_late: 'Hoá đơn quá hạn', k_joins: 'Có người mới', k_hook: 'Có dữ liệu gửi tới địa chỉ web',
    k_quote: 'Gửi báo giá', k_asked: 'Khách trả lời “trải nghiệm thế nào?”', k_low: 'Sản phẩm dưới mức tối thiểu',
    tell: 'báo cho {who}', say: 'viết vào {room}', set: 'đổi {field} thành {value}', add: 'thêm dòng vào {table}',
    job: 'giao việc cho {agent}', list: 'bắt đầu danh sách {list}', page: 'tạo trang {template}',
    write: 'nhắn cho khách', give: 'giao khách cho {who}', send: 'gửi tới {url}',
    wait: 'chờ {wait}', if: 'chỉ khi {checks}', each: 'với mỗi {over}',
    d_tell: 'Báo cho ai đó', d_say: 'Viết vào phòng chat', d_set: 'Đổi dòng này', d_add: 'Thêm một dòng',
    d_job: 'Giao việc cho trợ lý', d_list: 'Bắt đầu một danh sách', d_page: 'Tạo một trang', d_write: 'Nhắn cho khách',
    d_give: 'Giao khách cho ai đó', d_send: 'Gửi tới địa chỉ web',
    d_wait: 'Chờ', d_if: 'Chỉ khi, nếu không thì', d_each: 'Với mỗi dòng',
    anyWords: 'bất cứ điều gì', always: 'bất cứ lúc nào', first: 'lần đầu tiên', closed: 'ngoài giờ làm việc', free: 'người đang rảnh',
    any: 'giá trị khác', anyRoom: 'phòng bất kỳ', days: 'ngày', hours: 'giờ', minutes: 'phút',
    before: 'trước', after: 'sau', on: 'đúng ngày', owners: 'chủ sở hữu', who: 'người liên quan',
    in: 'người trong cột', nobody: 'chưa có ai', choose: 'chọn', empty: 'để trống', today: 'hôm nay',
    untilAnswer: 'đến khi khách trả lời', untilPaid: 'đến khi đã thanh toán', untilDone: 'đến khi hoàn thành', untilBecomes: 'đến khi thay đổi',
    orFirst: 'hoặc {n}, tuỳ điều nào đến trước', eachLines: 'dòng trong đơn hàng', eachRows: 'dòng trong {table}',
  },
)
export type RuleWords = ReturnType<typeof useRuleWords>
/** "{field} in {table} becomes {value}" with something standing in each of the braces. */
export function Said({ text, parts }: { text: string; parts: Record<string, ReactNode> }) { return <>{text.split(/(\{\w+\})/).map((one, n) => <Fragment key={n}>{/^\{\w+\}$/.test(one) ? parts[one.slice(1, -1)] : one}</Fragment>)}</> }
const plain = (text: string, parts: Record<string, string>) => text.replace(/\{(\w+)\}/g, (_, name: string) => parts[name] || '…')
export const daysSaid = (t: RuleWords, days: number) => (days ? `${count(Math.abs(days), t.days)} ${days < 0 ? t.before : t.after}` : t.on)
export const spanSaid = (t: RuleWords, n: number, unit: 'minutes' | 'hours' | 'days') => count(n, t[unit])

/** What stands in each brace of a rule, by name: the names of its table, its fields, its people. */
export function namesOf(box: Box, t: RuleWords, rule: Rule, part: When | Act, repeat: (rule: Extract<When, { is: 'round' }>) => string, tableOverride?: string): Record<string, string> {
  const tableId = tableOverride ?? ('table' in rule.when ? rule.when.table : undefined)
  const table = tableId ? box.one('table', tableId) : undefined, of = (id?: string) => table?.fields.find((one) => one.id === id)
  const value = (id: string | undefined, said: unknown) => { const field = of(id); return said === '@today' ? t.today : list(said).map((one) => optionOf(field, one)?.label ?? (field?.type === 'person' ? box.one('person', one)?.name : field?.type === 'check' ? '✓' : one)).join(', ') }
  const room = (id?: string) => { const one = box.one('room', id); return one ? roomName(one, box.me, new Map(box.all('person').map((person) => [person.id, person]))) : '' }
  if ('is' in part) return {
    table: table?.name ?? '', field: 'field' in part ? of(part.field)?.name ?? '' : '',
    value: part.is === 'becomes' ? value(part.field, part.value) || t.any : '',
    days: part.is === 'day' ? daysSaid(t, part.days) : '',
    time: part.is === 'round' ? part.time : '', repeat: part.is === 'round' ? repeat(part) : '',
    words: part.is === 'said' ? part.words : part.is === 'writes' ? part.words || t.anyWords : '',
    only: part.is === 'writes' ? (part.only ? t[part.only] : t.always) : '',
    room: part.is === 'said' ? room(part.room) || t.anyRoom : '',
  }
  const waitText = part.do === 'wait'
    ? part.for.is === 'for' ? spanSaid(t, part.for.count, part.for.unit)
      : part.for.is === 'day' ? `${daysSaid(t, part.for.days ?? 0)} ${of(part.for.field)?.name ?? '…'}`
        : `${part.for.event.is === 'answer' ? t.untilAnswer : part.for.event.is === 'paid' ? t.untilPaid : part.for.event.is === 'done' ? t.untilDone : t.untilBecomes}, ${t.orFirst.replace('{n}', spanSaid(t, part.for.count, part.for.unit))}`
    : ''
  const overText = part.do === 'each'
    ? part.over.is === 'lines' ? t.eachLines : t.eachRows.replace('{table}', box.one('table', part.over.table)?.name ?? '…')
    : ''
  return {
    who: part.do === 'tell' ? part.who.map((one) => (one === '*owners' ? t.owners : one === '*about' ? t.who : one.startsWith('@') ? `${t.in} ${of(one.slice(1))?.name ?? '…'}` : called(box.one('person', one)) || '…')).join(', ') || t.nobody : part.do === 'give' ? part.who.map((id) => called(box.one('person', id)) || '…').join(', ') || t.free : '',
    room: part.do === 'say' ? room(part.room) : '',
    field: part.do === 'set' ? of(part.field)?.name ?? '' : '',
    value: part.do === 'set' ? value(part.field, part.value) || t.empty : '',
    table: part.do === 'add' ? box.one('table', part.table)?.name ?? '' : '',
    agent: part.do === 'job' ? box.one('person', part.agent)?.name ?? '' : '',
    list: part.do === 'list' ? box.one('list', part.list)?.name ?? '' : '',
    template: part.do === 'page' ? part.words.replace(/\{[^}]*\}/g, '—') : '',
    url: part.do === 'send' ? part.url : '',
    wait: waitText,
    checks: part.do === 'if' ? String(part.checks.length) : '',
    over: overText,
  }
}
export function useSayRule(): (rule: Rule) => string {
  const box = useBox(), t = useRuleWords(), text = useRepeatText(), repeat = (when: Extract<When, { is: 'round' }>) => text(when.repeat, when.start).toLowerCase()
  return (rule) => `${t.when} ${plain(t[rule.when.is], namesOf(box, t, rule, rule.when, repeat))}${rule.then.length ? `: ${rule.then.map((act) => plain(t[act.do], namesOf(box, t, rule, act, repeat))).join(', ')}` : ''}`
}
export function Tile({ of: [Icon, tone], size = 40 }: { of: [Icon, Tone]; size?: number }) { return <i className="ws-tile" style={{ ...TONE[tone], inlineSize: size, blockSize: size }} aria-hidden="true"><Icon /></i> }
export function Flow({ rule, size }: { rule: Pick<Rule, 'when' | 'then'>; size?: number }) { return <span className="ws-flow" aria-hidden="true"><Tile of={WHEN_ICON[rule.when.is]} size={size} />{rule.then.slice(0, 3).map((act) => <Fragment key={act.id}><b /><Tile of={DO_ICON[act.do]} size={size} /></Fragment>)}{rule.then.length ? null : <><b /><Tile of={[Zap, 'neutral']} size={size} /></>}</span> }
