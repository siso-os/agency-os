// origin: siso build. What a question, its figure, calculation and parts are called, in both languages.
import type { Box } from '../base/box.ts'
import type { Calc, Drawn, Lang, Question } from '../base/model.ts'
import type { Stretch } from './days.ts'

const T = (lang: Lang, en: string, vi: string) => (lang === 'vi' ? vi : en)

/** The figures each thing has, besides a table's own fields. The first is meant when none is said. */
export const FIGURES = {
  orders: ['total', 'many', 'gross', 'tax', 'discount', 'returned', 'items'],
  lines: ['total', 'qty', 'many', 'discount'],
  buyers: ['spent', 'many', 'orders', 'repeat', 'owed'],
  money: ['in', 'out', 'left', 'both', 'late', 'coming'],
  payments: ['in', 'back', 'net', 'many'],
  stock: ['qty', 'in', 'out', 'value', 'many'],
  hours: ['worked'],
  customers: ['wait', 'wrote', 'answered', 'new', 'waiting'],
  checks: ['share', 'done'],
  agents: ['cost', 'jobs', 'deeds'],
  table: [],
} as const

export const figureOf = (ask: Question) => ask.figure ?? FIGURES[ask.of][0] ?? 'many'

export const CALC_WORDS: Record<Calc, [en: string, vi: string]> = {
  count: ['How many', 'Số lượng'],
  sum: ['Sum of', 'Tổng'],
  avg: ['Average', 'Trung bình'],
  median: ['Middle of', 'Trung vị'],
  share: ['Share of', 'Tỉ lệ'],
}

export const FIGURE_WORDS: Record<string, [en: string, vi: string]> = {
  total: ['Sales', 'Doanh thu'],
  gross: ['Gross sales', 'Tổng trước trả'],
  tax: ['Tax', 'Thuế'],
  discount: ['Discounts', 'Giảm giá'],
  returned: ['Returned', 'Hàng trả lại'],
  items: ['Items sold', 'Số món bán'],
  qty: ['Quantity', 'Số lượng'],
  many: ['How many', 'Số lượng'],
  spent: ['Customer spend', 'Chi tiêu của khách'],
  orders: ['Orders per customer', 'Đơn mỗi khách'],
  repeat: ['Repeat customers', 'Khách quay lại'],
  owed: ['Still owed', 'Còn nợ'],
  net: ['Net payments', 'Thu ròng'],
  back: ['Refunds', 'Hoàn tiền'],
  value: ['Stock value', 'Giá trị tồn kho'],
  in: ['Money in', 'Tiền vào'],
  out: ['Money out', 'Tiền ra'],
  left: ['What is left', 'Còn lại'],
  both: ['In and out', 'Thu và chi'],
  late: ['Late from customers', 'Khách trả quá hạn'],
  coming: ['Still to come in', 'Sắp thu'],
  worked: ['Hours worked', 'Giờ làm'],
  wait: ['How long customers wait', 'Khách chờ bao lâu'],
  wrote: ['Messages from customers', 'Tin nhắn của khách'],
  answered: ['Answers sent', 'Lượt trả lời'],
  new: ['New customers', 'Khách mới'],
  waiting: ['Waiting for an answer', 'Đang chờ trả lời'],
  share: ['Checklists finished', 'Danh sách việc xong đủ'],
  done: ['Rounds finished', 'Lượt việc đã xong'],
  cost: ['What agents cost', 'Chi phí trợ lý'],
  jobs: ['Jobs agents finished', 'Việc trợ lý đã xong'],
  deeds: ['What agents did', 'Trợ lý đã làm'],
}

export const SOURCE_WORDS: Record<Exclude<Question['of'], 'table'>, [en: string, vi: string]> = {
  orders: ['Orders', 'Đơn hàng'],
  lines: ['Order lines', 'Mặt hàng bán'],
  buyers: ['Customers', 'Khách hàng'],
  money: ['Money', 'Tiền'],
  payments: ['Payments', 'Thanh toán'],
  stock: ['Stock moves', 'Xuất nhập kho'],
  hours: ['Hours', 'Giờ làm'],
  customers: ['Inbox', 'Hộp thư'],
  checks: ['Checklists', 'Việc định kỳ'],
  agents: ['Agents', 'Trợ lý'],
}

export const PART_WORDS: Record<string, [en: string, vi: string]> = {
  who: ['person', 'người'],
  shop: ['shop', 'cửa hàng'],
  channel: ['channel', 'kênh bán'],
  product: ['product', 'sản phẩm'],
  group: ['group', 'nhóm'],
  customer: ['customer', 'khách hàng'],
  state: ['state', 'trạng thái'],
  currency: ['currency', 'loại tiền'],
  way: ['method', 'cách trả'],
  do: ['move', 'loại phiếu'],
  for: ['type', 'mục đích'],
  kind: ['type', 'loại khách'],
  heap: ['category', 'hạng mục'],
  row: ['project', 'dự án'],
  team: ['team', 'nhóm'],
  wire: ['where they write', 'kênh nhắn'],
  list: ['checklist', 'danh sách'],
  weekday: ['weekday', 'ngày trong tuần'],
  hour: ['hour', 'giờ'],
}

export const STEP_WORDS = { day: ['day', 'ngày'], week: ['week', 'tuần'], month: ['month', 'tháng'] } as const

export const CHANNEL_WORDS: Record<string, [en: string, vi: string]> = {
  shop: ['Counter', 'Tại quầy'],
  web: ['Web shop', 'Cửa hàng web'],
  market: ['Marketplace', 'Sàn thương mại'],
  trade: ['Trade', 'Khách sỉ'],
  chat: ['Chat', 'Nhắn tin'],
  direct: ['Direct', 'Trực tiếp'],
}

export const PAY_WAY_WORDS: Record<string, [en: string, vi: string]> = {
  cash: ['Cash', 'Tiền mặt'],
  card: ['Card', 'Thẻ'],
  transfer: ['Transfer', 'Chuyển khoản'],
  other: ['Other', 'Khác'],
}

export const TRIP_WORDS: Record<string, [en: string, vi: string]> = {
  in: ['Came in', 'Nhập kho'],
  out: ['Went out', 'Xuất kho'],
  move: ['Moved', 'Chuyển kho'],
  keep: ['Reserved', 'Giữ hàng'],
  free: ['Released', 'Trả giữ'],
  count: ['Counted', 'Kiểm kho'],
  stop: ['Held', 'Tạm giữ'],
  go: ['Cleared', 'Mở lại'],
  cost: ['Cost change', 'Đổi giá vốn'],
  name: ['Named', 'Đánh số'],
}

export const ORDER_STATE_WORDS: Record<string, [en: string, vi: string]> = {
  draft: ['Draft', 'Nháp'],
  confirmed: ['Confirmed', 'Đã chốt'],
  ready: ['Ready', 'Sẵn sàng'],
  over: ['Finished', 'Đã giao'],
  cancelled: ['Cancelled', 'Đã huỷ'],
}

const low = (text: string) => (/^\p{Lu}{2}/u.test(text) ? text : text.charAt(0).toLowerCase() + text.slice(1))

/** What is counted, without the parts and the time. */
export function subject(box: Box, ask: Question, lang: Lang): string {
  const l = lang === 'vi' ? 1 : 0
  if (ask.of !== 'table') {
    const fig = figureOf(ask)
    const list = ask.of === 'checks' && ask.table ? box.one('list', ask.table)?.name : undefined
    const base = list ?? (ask.of === 'stock' && fig === 'in' ? T(lang, 'Stock came in', 'Hàng nhập kho')
      : ask.of === 'stock' && fig === 'out' ? T(lang, 'Stock went out', 'Hàng xuất kho')
      : ask.of === 'payments' && fig === 'in' ? T(lang, 'Payments in', 'Tiền thanh toán vào')
      : ask.of === 'orders' && fig === 'many' ? T(lang, 'Orders', 'Số đơn hàng')
      : ask.of === 'lines' && fig === 'total' ? T(lang, 'Product sales', 'Doanh thu sản phẩm')
      : ask.of === 'lines' && fig === 'qty' ? T(lang, 'Units sold', 'Số sản phẩm bán')
      : ask.of === 'buyers' && fig === 'many' ? T(lang, 'Customers', 'Số khách hàng')
      : FIGURE_WORDS[fig]?.[l] ?? '')
    if (!ask.calc || ask.calc === 'sum') return base
    if (ask.calc === 'count') return T(lang, `Count of ${low(SOURCE_WORDS[ask.of][0])}`, `Số lượng ${low(SOURCE_WORDS[ask.of][1])}`)
    if (ask.calc === 'avg') return T(lang, `Average ${low(base)}`, `${base} trung bình`)
    if (ask.calc === 'median') return T(lang, `Middle ${low(base)}`, `Trung vị ${low(base)}`)
    if (ask.calc === 'share') return T(lang, `Share of ${low(base)}`, `Tỉ lệ ${low(base)}`)
    return base
  }
  const table = box.one('table', ask.table), figure = table?.fields.find((one) => one.id === ask.figure), view = table?.views.find((one) => one.id === ask.view)
  if (!table) return ''
  const of = view ? `${table.name}, ${low(view.name)}` : table.name
  if (!figure || ask.calc === 'count') return of
  if (ask.calc === 'median') return T(lang, `Middle ${low(figure.name)} of ${low(of)}`, `Trung vị ${low(figure.name)} của ${low(of)}`)
  if (ask.calc === 'share') return T(lang, `Share of ${low(figure.name)} in ${low(of)}`, `Tỉ lệ ${low(figure.name)} trong ${low(of)}`)
  if (ask.calc === 'avg' || ask.average) return T(lang, `Average ${low(figure.name)} of ${low(of)}`, `${figure.name} trung bình của ${low(of)}`)
  return `${figure.name} ${T(lang, 'of', 'của')} ${low(of)}`
}

export function partWord(box: Box, ask: Question, lang: Lang, key: string | undefined): string {
  if (!key) return ''
  if (ask.of === 'table') return low(box.one('table', ask.table)?.fields.find((one) => one.id === key)?.name ?? '')
  if (ask.of === 'money' && key === 'who') return T(lang, 'name', 'tên')
  return PART_WORDS[key]?.[lang === 'vi' ? 1 : 0] ?? key
}

const SPANS: Record<Stretch, [one: [string, string], many: [string, string]]> = {
  day: [['the last day', 'ngày vừa qua'], ['the last {n} days', '{n} ngày qua']],
  week: [['this week', 'tuần này'], ['the last {n} weeks', '{n} tuần qua']],
  month: [['this month', 'tháng này'], ['the last {n} months', '{n} tháng qua']],
}
/** The days something goes over, in words. */
export const span = (step: Stretch, n: number, l: 0 | 1) => SPANS[step][n === 1 ? 0 : 1][l].replace('{n}', String(n))
export const overDays = ({ only, step, many }: Question, lang: Lang) => { const l = lang === 'vi' ? 1 : 0, said = only?.days ? span('day', only.days, l) : step ? span(step, many ?? { day: 30, week: 12, month: 6 }[step], l) : ''; return said && `, ${said}` }
export function titleOf(box: Box, card: { ask: Question; name?: string }, lang: Lang, as?: Drawn): string {
  if (card.name) return card.name
  const { ask } = card, by = partWord(box, ask, lang, ask.by), then = partWord(box, ask, lang, ask.then)
  return [
    subject(box, ask, lang),
    by && `${T(lang, 'by', 'theo')} ${by}`,
    then && `${T(lang, 'and', 'và')} ${then}`,
    ask.step && as !== 'number' && !by && `${T(lang, 'by', 'theo')} ${STEP_WORDS[ask.step][lang === 'vi' ? 1 : 0]}`,
  ].filter(Boolean).join(' ')
}
