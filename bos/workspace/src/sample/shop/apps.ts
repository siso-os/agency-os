// origin: siso build. In the made-up shop its owner works from Claude too: this morning it wrote a line about caring for them on twelve products in one go,
// and of two of those somebody has written more since. One thing it wants to do waits for her.
import type { AiBook } from '../../agents/worth.ts'
import type { Bill, Change, Deed, Held, House, Lang, Row } from '../../base/model.ts'
import { billSum } from '../../money/sums.ts'
import { coins } from './goods.ts'
import { say, type Both } from './words.ts'
import { midnight } from './year.ts'

const HOUR = 3_600_000, MINUTE = 60_000
const CARE: Both[] = [['Wipe it with a damp cloth.', 'Lau bằng khăn ẩm.'], ['Keep it out of strong sun.', 'Tránh nắng gắt.'], ['Dust it now and then with a soft brush.', 'Thỉnh thoảng phủi bụi bằng chổi mềm.']]
export function appsShop(held: Held, { now, lang }: { now: number; lang: Lang }): Pick<Held, 'house' | 'row' | 'deed' | 'role'> {
  const day = midnight(now), at = Math.max(day, Math.min(now - 40 * MINUTE, day + 8 * HOUR + 12 * MINUTE)), app = { id: 'claude-nora', name: 'Claude' }, goods = held.row!.filter((one) => one.table === 'products' && typeof one.values.about === 'string' && !(one as { bin?: number }).bin).slice(4, 16), next = new Map<string, Row>()
  const told = (row: Row, words: string, by: string, when: number): Row => ({ ...row, values: { ...row.values, about: `${row.values.about as string} ${words}` }, by, at: when })
  const changes = goods.map((row, n): Change => { const wrote = told(row, say(lang, CARE[n % CARE.length]!), 'nora', at); next.set(row.id, n === 3 || n === 8 ? told(wrote, say(lang, n === 3 ? ['Ask for a second one at the counter.', 'Hỏi thêm cái thứ hai ở quầy.'] : ['It comes in two boxes.', 'Giao trong hai thùng.']), 'suki', Math.min(now, at + 25 * MINUTE)) : wrote); return { id: `ap-${n}`, of: 'row', item: row.id, was: row, now: wrote, by: 'nora', at } })
  const wanted = held.row!.find((one) => one.table === 'suppliers' && typeof one.values.name === 'string')
  const deed: Deed[] = [{ id: 'ap-care', by: 'nora', at, tool: 'put_rows', state: 'done', app, changes, told: '', why: say(lang, ['You asked how each of them is kept clean.', 'Bạn hỏi cách giữ sạch từng món.']) }]
  if (wanted) { const goneAt = Math.min(now, at + 12 * MINUTE); deed.push({ id: 'ap-gone', by: 'nora', at: goneAt, tool: 'remove', state: 'asks', app, told: '', changes: [{ id: 'ap-gone-1', of: 'row', item: wanted.id, was: wanted, now: null, by: 'nora', at: goneAt }], why: say(lang, ['Nothing was bought there for a year.', 'Một năm nay không mua gì ở đó.']) }) }
  // The bookkeeper's agent read two bills against what really came, and put them right: one of them its owner has said yes to.
  const currency = held.house![0]!.currency, wrong = held.bill!.filter((one) => one.way === 'out' && one.state === 'sent' && one.currency === currency && !one.yes && !one.offset && one.lines[0] && one.lines[0].count > 0).slice(0, 2), month = (when: number) => new Date(when).toISOString().slice(0, 7), read = Math.max(day, Math.min(now - 50 * MINUTE, day + 7 * HOUR + 40 * MINUTE))
  for (const [n, one] of wrong.entries()) { const more = coins(n ? 38 : 126, currency), when = Math.min(now, read + n * 4 * MINUTE), was: Bill = { ...one, lines: one.lines.map((line, k) => (k ? line : { ...line, price: line.price + Math.round(more / line.count) })) }; deed.push({ id: `ai-bill-${n}`, by: 'ledger', at: when, tool: 'bill', state: 'done', told: '', changes: [{ id: `ai-bill-${n}-1`, of: 'bill', item: one.id, was, now: one, by: 'ledger', at: when }], why: say(lang, ['Their invoice asks for more than what came with the van.', 'Hoá đơn của họ tính nhiều hơn số hàng đã giao.']) }) }
  const first = wrong[0], less = (one: Bill, was: Bill) => billSum(was).all - billSum(one).all, ai: AiBook = { rate: coins(24, currency), minutes: { jobs: 20, lines: 3, pages: 25, words: 4, days: 3, papers: 6, other: 3 }, plans: [{ of: 'app:Claude', cents: coins(20, currency), from: month(now - 200 * 24 * HOUR) }],
    ...(first ? { found: [{ id: `bill.${first.id}`, what: 'bill', on: { of: 'bill', id: first.id }, cents: less(first, deed.find((one) => one.id === 'ai-bill-0')!.changes[0]!.was as Bill), of: 'ledger', at: read, said: { by: 'nora', at: Math.min(now, read + 30 * MINUTE) } }] } : {}) }
  return { house: held.house!.map((one): House => ({ ...one, ai, apps: { on: true, from: ['claude', 'chatgpt'] }, chats: { from: ['telegram'], most: one.currency === 'VND' ? 20_000_000 : 50_000 } })), role: held.role?.map((one, n) => (n ? one : { ...one, apps: true })) ?? [], row: held.row!.map((one) => next.get(one.id) ?? one), deed: [...held.deed!, ...deed] }
}
