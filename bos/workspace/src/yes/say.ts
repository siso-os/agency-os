// origin: siso build. What needs a yes, as a sentence: "Changing Budget in Projects needs a yes from an owner". Its words are named, so a
// page can put something to press in the place of each.
import type { Gate } from '../base/model.ts'
import { cents, minor } from '../money/sums.ts'
import { isOwner, type World } from '../base/line.ts'
import { inHeap, namesIn } from '../base/teams.ts'

type Lang = 'en' | 'vi'
export type Part = 'does' | 'fields' | 'table' | 'over' | 'who' | 'two'
const EN = {
  change: '{does} {fields} in {table} needs {two} from {who}', new: '{does} {table} needs {two} from {who}', gone: '{does} {table} needs {two} from {who}', send: 'Sending {over} needs {two} from {who}', cancel: 'Cancelling an invoice that went out needs {two} from {who}', refund: 'Giving back {over} needs {two} from {who}', off: 'Cancelling an order that was confirmed needs {two} from {who}', rights: 'Changing what somebody may do here needs {two} from {who}',
  d_change: 'Changing', d_new: 'Adding a row to', d_gone: 'Taking a row out of', any: 'anything', every: 'an invoice', over: 'an invoice over {sum}', any_back: 'any money', over_back: 'more than {sum}', owner: 'an owner', above: 'whoever they answer to', one: 'a yes', both: 'two yeses', and: 'and', or: 'or', table: 'a table', other: ', never whoever asks for it',
}
const VI: typeof EN = {
  change: '{does} {fields} trong {table} cần {who} {two}', new: '{does} {table} cần {who} {two}', gone: '{does} {table} cần {who} {two}', send: 'Gửi {over} cần {who} {two}', cancel: 'Huỷ hoá đơn đã gửi cần {who} {two}', refund: 'Trả lại {over} cần {who} {two}', off: 'Huỷ đơn đã xác nhận cần {who} {two}', rights: 'Đổi quyền của ai đó ở đây cần {who} {two}',
  d_change: 'Sửa', d_new: 'Thêm dòng vào', d_gone: 'Bỏ dòng khỏi', any: 'bất cứ mục nào', every: 'hoá đơn', over: 'hoá đơn trên {sum}', any_back: 'tiền cho khách', over_back: 'hơn {sum}', owner: 'chủ', above: 'cấp trên của họ', one: 'duyệt', both: 'duyệt, đủ hai người', and: 'và', or: 'hoặc', table: 'một bảng', other: ' (không phải người đề nghị)',
}
export const gateWords = (lang: Lang) => (lang === 'vi' ? VI : EN)
export const kindOf = (gate: Pick<Gate, 'on' | 'does'>) => (gate.on === 'row' ? (gate.does ?? 'change') : gate.on)
const listed = (names: string[], last: string) => (names.length > 1 ? `${names.slice(0, -1).join(', ')} ${last} ${names.at(-1)}` : (names[0] ?? ''))
/** Each word of it as it stands. */
export function partsOf(world: World, gate: Gate, lang: Lang): Record<Part, string> {
  const t = gateWords(lang), table = world.one('table', gate.table), fields = (gate.fields ?? []).flatMap((id) => table?.fields.find((one) => one.id === id)?.name ?? []), names = Array.isArray(gate.who) ? namesIn(world, gate.who) : []
  return {
    does: t[`d_${gate.does ?? 'change'}`], fields: listed(fields, t.and) || t.any, table: table?.name ?? t.table,
    over: gate.over === undefined ? (gate.on === 'refund' ? t.any_back : t.every) : (gate.on === 'refund' ? t.over_back : t.over).replace('{sum}', minor(gate.over, world.one('house', 'house')?.currency ?? 'USD', true)),
    who: (gate.approveBy ? listed(gate.approveBy.map(id => id === 'owner' ? t.owner : world.one('role', id)?.name ?? id), t.or) : gate.who === 'owner' ? t.owner : gate.who === 'above' ? t.above : listed(gate.two && names.length === 1 ? [...names, t.owner] : names, gate.two ? t.and : t.or) || t.owner) + (gate.noSelf ? t.other : ''), two: gate.two ? t.both : t.one,
  }
}
export const gateSays = (world: World, gate: Gate, lang: Lang): string => { const parts = partsOf(world, gate, lang); return gateWords(lang)[kindOf(gate)].replace(/\{(\w+)\}/g, (_, name: string) => parts[name as Part]) }
/** Two can only agree where there are two who may. */
export const canBeTwo = (world: World, who: Gate['who']): boolean => { const people = world.all('person').filter((one) => isOwner(one) || (Array.isArray(who) && inHeap(world, who).includes(one.id) && !one.left)); return people.length > 1 || (who === 'above' && world.all('person').some((one) => !!one.boss)) }
/** Round sums to choose from, around the one there is. */
export const sums = (over: number | undefined, currency: string) => { const unit = cents('1', currency) || 1, base = unit === 1 ? [1_000_000, 5_000_000, 10_000_000, 50_000_000] : [500, 1000, 2500, 5000, 10_000].map((one) => one * unit); return [...new Set([...base, ...(over === undefined ? [] : [over])])].sort((a, z) => a - z) }
