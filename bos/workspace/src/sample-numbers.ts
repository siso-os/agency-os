// origin: siso build. The made-up company's boards of numbers and its goals: one reached and on the shelf, one it will reach, one it will not
// at this speed, one that comes round every week, and one a single task away.
import { minorDigits } from '@siso-blocks/bos'
import type { Card, Goal, Held, Lang, Panel, Question } from './base/model.ts'
import { daysOn } from './time/hours.ts'
import { billSum } from './money/sums.ts'
import { dayKey } from './fields/values.ts'
import { dayStart } from './base/words.ts'

const day = (days: number, hour = 9) => daysOn(dayStart(Date.now()), days) + hour * 3_600_000, on = (days: number) => dayKey(day(days))
const say = (lang: Lang, en: string, vi: string) => (lang === 'vi' ? vi : en)
type Said = [ask: Question, as: Card['as'], wide: number, more?: Partial<Card>]
const boardsOf = (lang: Lang): [id: string, name: string, cards: Said[]][] => [
  ['first', say(lang, 'Overview', 'Tổng quan'), [
    [{ of: 'money', figure: 'in', step: 'month' }, 'number', 6],
    [{ of: 'table', table: 'tasks', tests: [{ field: 'state', is: 'is', value: 'done' }] }, 'number', 3, { goal: 'g-tasks' }],
    [{ of: 'customers', figure: 'wait', step: 'day', many: 14 }, 'number', 3],
    [{ of: 'money', figure: 'both', step: 'month' }, 'bars', 8, { tall: true }],
    [{ of: 'table', table: 'tasks', by: 'state' }, 'ring', 4, { tall: true }],
    [{ of: 'money', figure: 'in' }, 'number', 4, { goal: 'g-spring' }],
    [{ of: 'customers', figure: 'wrote', step: 'day', many: 14 }, 'bars', 4],
    [{ of: 'checks', figure: 'share', step: 'week', many: 8 }, 'line', 4],
    [{ of: 'table', table: 'companies', figure: 'worth', by: 'stage' }, 'lying', 4, { tall: true }],
    [{ of: 'hours', by: 'team', step: 'day', many: 21 }, 'stack', 8, { tall: true }],
    [{ of: 'checks', figure: 'done', step: 'day', many: 364 }, 'year', 12],
  ]],
  ['money', say(lang, 'Money', 'Tài chính'), [
    [{ of: 'money', figure: 'left', step: 'month' }, 'bars', 7, { tall: true }],
    [{ of: 'money', figure: 'late', step: 'week' }, 'number', 5],
    [{ of: 'money', figure: 'coming', step: 'week' }, 'number', 5],
    [{ of: 'table', table: 'spending', figure: 'sum', by: 'who' }, 'nest', 5, { tall: true, name: say(lang, 'Who bought what', 'Ai đã chi gì') }],
    [{ of: 'money', figure: 'in', by: 'who' }, 'lying', 7, { tall: true }],
    [{ of: 'table', table: 'spending', figure: 'sum', by: 'team' }, 'hundred', 4, { tall: true, name: say(lang, 'Where the money goes', 'Tiền đi đâu') }],
    [{ of: 'table', table: 'projects', figure: 'budget', by: 'state' }, 'ring', 4, { tall: true }],
    [{ of: 'money', figure: 'in' }, 'number', 4, { goal: 'g-spring' }],
    [{ of: 'agents', figure: 'cost', step: 'week', many: 4 }, 'number', 4],
  ]],
  ['care', say(lang, 'Customers', 'Khách hàng'), [
    [{ of: 'customers', figure: 'wait', step: 'day', many: 14 }, 'line', 8],
    [{ of: 'customers', figure: 'waiting' }, 'number', 4],
    [{ of: 'customers', figure: 'wrote', by: 'wire' }, 'ring', 4, { tall: true }],
    [{ of: 'customers', figure: 'wait', by: 'who' }, 'lying', 4, { tall: true }],
    [{ of: 'customers', figure: 'new' }, 'number', 4, { goal: 'g-new' }],
    [{ of: 'customers', figure: 'wrote', step: 'day', many: 14, by: 'who' }, 'stack', 8],
    [{ of: 'table', table: 'companies', by: 'stage' }, 'hundred', 4, { tall: true }],
  ]],
]
/** A figure people would name: 1,480 becomes 1,500. */
const neat = (n: number) => { const step = 10 ** Math.max(0, Math.floor(Math.log10(Math.max(1, n))) - 1) * 5; return Math.max(1, Math.ceil(n / step) * step) }
export function numbers(held: Held, lang: Lang = 'en'): Pick<Held, 'panel' | 'card' | 'goal'> {
  const made = { by: 'ines', at: day(-1) }, own = held.house![0]!.currency, minor = minorDigits(own), boards = boardsOf(lang)
  const came = held.bill!.filter((one) => one.way === 'in' && one.state === 'paid' && one.currency === own && one.paid! >= on(-60) && one.paid! <= on(0)).reduce((n, one) => n + billSum(one).all, 0) / 10 ** minor
  const done = held.row!.filter((one) => one.table === 'tasks' && one.values['state'] === 'done' && !one.bin).length, fresh = held.thread!.filter((one) => one.made >= day(-20, 0)).length
  const goal: Goal[] = [
    { id: 'g-spring', name: say(lang, 'Paid before spring', 'Thu xong trước mùa xuân'), ask: { of: 'money', figure: 'in' }, from: on(-60), until: on(30), start: 0, to: neat(came * 1.36), who: 'tom', ...made },
    { id: 'g-tasks', name: say(lang, `${done + 1} tasks done`, `Hoàn thành ${done + 1} việc`), ask: { of: 'table', table: 'tasks', tests: [{ field: 'state', is: 'is', value: 'done' }] }, from: on(-14), until: on(5), start: 0, to: done + 1, who: 'priya', ...made },
    { id: 'g-new', name: say(lang, 'New customers', 'Khách hàng mới'), ask: { of: 'customers', figure: 'new' }, from: on(-20), until: on(10), start: 0, to: Math.max(4, Math.round(fresh * 2.4)), who: 'hana', ...made },
    { id: 'g-lists', name: say(lang, 'Every list, every day', 'Đủ phiếu mỗi ngày'), ask: { of: 'checks', figure: 'share' }, from: on(-60), every: 'week', start: 0, to: 90, who: 'marcus', ...made },
    { id: 'g-autumn', name: say(lang, 'The autumn, paid in full', 'Thu đủ quý thu'), ask: { of: 'money', figure: 'in' }, from: on(-150), until: on(-40), start: 0, to: neat(came * 1.1), who: 'tom', by: 'ines', at: day(-150), won: { at: day(-46, 15), value: neat(came * 1.1) + 640, who: ['hana', 'ines', 'priya', 'tom'] } },
    { id: 'g-hour', name: say(lang, 'Answered within the hour', 'Trả lời trong một giờ'), ask: { of: 'customers', figure: 'wait' }, from: on(-90), until: on(-30), start: 180, to: 60, who: 'hana', by: 'ines', at: day(-90), won: { at: day(-33, 11), value: 52, who: ['hana', 'leo', 'scout'] } },
    { id: 'g-shop', name: say(lang, 'A hundred opening rounds', 'Một trăm ca mở cửa'), ask: { of: 'checks', figure: 'done', table: 'l-opening' }, from: on(-160), until: on(-10), start: 0, to: 100, who: 'marcus', by: 'marcus', at: day(-160), won: { at: day(-19, 9), value: 100, who: ['ines', 'marcus'] } },
  ]
  const panel: Panel[] = boards.map(([id, name], n) => ({ id, name, order: n + 1, ...made }))
  const card: Card[] = boards.flatMap(([id, , cards]) => cards.map(([ask, as, wide, more], n): Card => ({ id: `${id}-${n}`, panel: id, order: n + 1, ask: more?.goal ? (goal.find((one) => one.id === more.goal)?.ask ?? ask) : ask, as, wide, ...made, ...more })))
  return { panel, card, goal }
}
