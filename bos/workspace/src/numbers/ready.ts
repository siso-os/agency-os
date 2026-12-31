// origin: siso build. Six ready report pages that work out of the box with no setup: sales, products, customers, money, people and inbox.
import type { Box } from '../base/box.ts'
import type { Card, Drawn, Lang, Question } from '../base/model.ts'
import { refuseAsk, withFilter } from './facts.ts'

export type ReadyId = 'sales' | 'products' | 'customers' | 'money' | 'people' | 'inbox'
export interface ReadyCard {
  id: string
  ask: Question
  as: Drawn
  wide: number
  tall?: boolean
  name?: { en: string; vi: string }
}
export interface ReadyPage {
  id: ReadyId
  name: { en: string; vi: string }
  line: { en: string; vi: string }
  /** Every card of a page is about the same days, unless somebody picks others: a split over all time beside a month's curve says two different things. */
  days: number
  cards: ReadyCard[]
}

const card = (id: string, ask: Question, as: Drawn, wide: number, name?: { en: string; vi: string }, tall?: boolean): ReadyCard => ({
  id, ask, as, wide, ...(name ? { name } : {}), ...(tall ? { tall } : {}),
})

export const READY_PAGES: readonly ReadyPage[] = [
  {
    id: 'sales',
    days: 30,
    name: { en: 'Sales', vi: 'Bán hàng' },
    line: { en: 'Orders, average basket, trend and breakdown by shop, channel and person.', vi: 'Đơn hàng, giá trị trung bình, xu hướng và phân tách theo cửa hàng, kênh và người bán.' },
    cards: [
      card('sales-net', { of: 'orders', figure: 'total', step: 'day', many: 30, compare: 'prev' }, 'number', 4, { en: 'Sales after returns, tax included', vi: 'Doanh thu sau trả hàng, đã gồm thuế' }),
      card('sales-orders', { of: 'orders', figure: 'many', step: 'day', many: 30, compare: 'prev' }, 'number', 4, { en: 'Orders', vi: 'Số đơn' }),
      card('sales-avg', { of: 'orders', figure: 'total', calc: 'avg', step: 'day', many: 30, compare: 'prev' }, 'number', 4, { en: 'Average order', vi: 'Đơn trung bình' }),
      card('sales-trend', { of: 'orders', figure: 'total', step: 'day', many: 30 }, 'line', 8, { en: 'Sales by day', vi: 'Doanh thu theo ngày' }),
      card('sales-channel', { of: 'orders', figure: 'total', by: 'channel' }, 'ring', 4, { en: 'Sales by channel', vi: 'Doanh thu theo kênh' }, true),
      card('sales-pivot', { of: 'orders', figure: 'many', by: 'weekday', then: 'hour' }, 'pivot', 12, { en: 'When people buy', vi: 'Khách mua vào lúc nào' }, true),
      card('sales-who', { of: 'orders', figure: 'total', by: 'who' }, 'lying', 6, { en: 'Sales by person', vi: 'Doanh thu theo nhân viên' }, true),
      card('sales-share', { of: 'orders', figure: 'total', calc: 'share', by: 'channel' }, 'table', 6, { en: 'Share by channel', vi: 'Tỷ trọng theo kênh' }, true),
    ],
  },
  {
    id: 'products',
    days: 30,
    name: { en: 'Products', vi: 'Sản phẩm' },
    line: { en: 'What sells most by value and units, groups across channels, and stock movement.', vi: 'Mặt hàng bán chạy theo doanh thu và số lượng, nhóm hàng theo kênh và biến động kho.' },
    cards: [
      card('prod-total', { of: 'lines', figure: 'total', step: 'day', many: 30, compare: 'prev' }, 'number', 4, { en: 'Product sales', vi: 'Doanh số sản phẩm' }),
      card('prod-qty', { of: 'lines', figure: 'qty', step: 'day', many: 30, compare: 'prev' }, 'number', 4, { en: 'Units sold', vi: 'Số lượng đã bán' }),
      card('prod-stock-out', { of: 'stock', figure: 'out', step: 'day', many: 30 }, 'number', 4, { en: 'Stock out', vi: 'Xuất kho' }),
      card('prod-top', { of: 'lines', figure: 'total', by: 'product' }, 'lying', 6, { en: 'Top products', vi: 'Sản phẩm bán chạy' }, true),
      card('prod-groups', { of: 'lines', figure: 'total', by: 'group' }, 'ring', 6, { en: 'Sales by group', vi: 'Doanh số theo nhóm' }, true),
      card('prod-pivot', { of: 'lines', figure: 'total', by: 'group', then: 'channel' }, 'pivot', 12, { en: 'Product groups by channel', vi: 'Nhóm hàng theo kênh bán' }, true),
      card('prod-moves', { of: 'stock', figure: 'qty', by: 'do' }, 'table', 6, { en: 'Stock moves by reason', vi: 'Nhập xuất theo lý do' }, true),
      card('prod-units', { of: 'lines', figure: 'qty', by: 'product' }, 'table', 6, { en: 'Units by product', vi: 'Số lượng theo sản phẩm' }, true),
    ],
  },
  {
    id: 'customers',
    days: 365,
    name: { en: 'Customers', vi: 'Khách hàng' },
    line: { en: 'Who buys, who comes back, what each customer spends and what is still owed.', vi: 'Ai mua hàng, ai quay lại, mức chi tiêu và công nợ còn lại.' },
    cards: [
      card('cust-buyers', { of: 'buyers', figure: 'many' }, 'number', 4, { en: 'Buying customers', vi: 'Khách đã mua' }),
      card('cust-repeat', { of: 'buyers', figure: 'repeat' }, 'number', 4, { en: 'Repeat customers', vi: 'Khách quay lại' }),
      card('cust-owed', { of: 'buyers', figure: 'owed' }, 'number', 4, { en: 'Unpaid balance', vi: 'Khách còn nợ' }),
      card('cust-top', { of: 'orders', figure: 'total', by: 'customer' }, 'lying', 6, { en: 'Top customers', vi: 'Khách hàng hàng đầu' }, true),
      card('cust-channel', { of: 'buyers', figure: 'spent', by: 'channel' }, 'ring', 6, { en: 'Spend by channel', vi: 'Chi tiêu theo kênh' }, true),
      card('cust-pivot', { of: 'orders', figure: 'total', by: 'customer', then: 'channel' }, 'pivot', 12, { en: 'Customers by channel', vi: 'Khách hàng theo kênh' }, true),
    ],
  },
  {
    id: 'money',
    days: 365,
    name: { en: 'Money', vi: 'Tiền bạc' },
    line: { en: 'What came in and went out, what is overdue, and payments by method and shop.', vi: 'Tiền thu và chi, khoản quá hạn, thanh toán theo phương thức và cửa hàng.' },
    cards: [
      card('money-in', { of: 'money', figure: 'in', step: 'month', compare: 'prev' }, 'number', 4, { en: 'Money that came in', vi: 'Tiền đã thu' }),
      card('money-out', { of: 'money', figure: 'out', step: 'month', compare: 'prev' }, 'number', 4, { en: 'Money that went out', vi: 'Tiền đã chi' }),
      card('money-late', { of: 'money', figure: 'late', step: 'week' }, 'number', 4, { en: 'Overdue from customers', vi: 'Khách trả quá hạn' }),
      card('money-both', { of: 'money', figure: 'both', step: 'month' }, 'bars', 8, { en: 'In and out by month', vi: 'Thu và chi theo tháng' }),
      card('money-way', { of: 'payments', figure: 'in', by: 'way' }, 'ring', 4, { en: 'Payments by method', vi: 'Thanh toán theo phương thức' }, true),
      card('money-pivot', { of: 'payments', figure: 'in', by: 'shop', then: 'way' }, 'pivot', 12, { en: 'Payments by shop and method', vi: 'Thanh toán theo cửa hàng và phương thức' }, true),
      card('money-suppliers', { of: 'money', figure: 'out', by: 'who' }, 'lying', 6, { en: 'Money out by who got it', vi: 'Tiền chi theo người nhận' }, true),
      card('money-refunds', { of: 'payments', figure: 'back', by: 'way' }, 'table', 6, { en: 'Refunds by method', vi: 'Hoàn tiền theo phương thức' }, true),
    ],
  },
  {
    id: 'people',
    days: 30,
    name: { en: 'People', vi: 'Nhân sự' },
    line: { en: 'Hours worked, sales per person and checklist follow-through.', vi: 'Giờ làm việc, doanh thu theo người và mức hoàn thành bảng kiểm.' },
    cards: [
      card('ppl-hours', { of: 'hours', step: 'day', compare: 'prev' }, 'number', 4, { en: 'Hours worked', vi: 'Giờ đã làm' }),
      card('ppl-checks', { of: 'checks', figure: 'share', step: 'day', compare: 'prev' }, 'number', 4, { en: 'Checklists done', vi: 'Bảng kiểm đã xong' }),
      card('ppl-agents', { of: 'agents', figure: 'jobs', step: 'week' }, 'number', 4, { en: 'Agent jobs', vi: 'Việc trợ lý làm' }),
      card('ppl-hours-day', { of: 'hours', step: 'day', many: 21 }, 'bars', 6, { en: 'Hours by day', vi: 'Giờ làm theo ngày' }),
      card('ppl-hours-who', { of: 'hours', by: 'who', many: 30 }, 'lying', 6, { en: 'Hours by person', vi: 'Giờ làm theo người' }, true),
      card('ppl-sales-who', { of: 'orders', figure: 'total', by: 'who' }, 'lying', 6, { en: 'Sales by person', vi: 'Doanh thu theo người' }, true),
      card('ppl-checks-list', { of: 'checks', figure: 'share', by: 'list' }, 'table', 6, { en: 'Completion by checklist', vi: 'Hoàn thành theo bảng kiểm' }, true),
    ],
  },
  {
    id: 'inbox',
    days: 30,
    name: { en: 'Inbox', vi: 'Hộp thư' },
    line: { en: 'Reply speed, message volume, waiting customers and who handles them.', vi: 'Tốc độ trả lời, lượng tin nhắn, khách đang chờ và người phụ trách.' },
    cards: [
      card('inb-wait', { of: 'customers', figure: 'wait', calc: 'median', step: 'day', many: 14, compare: 'prev' }, 'number', 4, { en: 'Median reply time', vi: 'Thời gian chờ trung vị' }),
      card('inb-waiting', { of: 'customers', figure: 'waiting' }, 'number', 4, { en: 'Customers waiting', vi: 'Khách đang chờ' }),
      card('inb-wrote', { of: 'customers', figure: 'wrote', step: 'day', many: 14, compare: 'prev' }, 'number', 4, { en: 'Messages received', vi: 'Tin nhắn đến' }),
      card('inb-trend', { of: 'customers', figure: 'wrote', step: 'day', many: 14 }, 'bars', 8, { en: 'Messages by day', vi: 'Tin nhắn theo ngày' }),
      card('inb-wire', { of: 'customers', figure: 'wrote', by: 'wire' }, 'ring', 4, { en: 'Messages by channel', vi: 'Tin nhắn theo kênh' }, true),
      card('inb-wait-who', { of: 'customers', figure: 'wait', by: 'who' }, 'lying', 6, { en: 'Reply time by person', vi: 'Thời gian chờ theo người' }, true),
      card('inb-new', { of: 'customers', figure: 'new', step: 'week' }, 'line', 6, { en: 'New conversations', vi: 'Hội thoại mới' }),
    ],
  },
]

export const readyPage = (id?: string): ReadyPage | undefined => READY_PAGES.find((one) => one.id === id)

/** Convert a ready page into renderable Card objects in the house language. */
export function readyCards(page: ReadyPage, lang: Lang): Card[] {
  return page.cards.map((one, n): Card => ({
    id: `ready-${one.id}`,
    panel: `ready:${page.id}`,
    order: n,
    ask: withFilter(one.ask, { days: page.days }),
    as: one.as,
    ...(one.name ? { name: one.name[lang] } : {}),
    wide: one.wide,
    ...(one.tall ? { tall: true } : {}),
    by: '',
    at: 0,
  }))
}

/** Ready pages visible to `who` (at least one card allowed by their roles). */
export function visibleReadyPages(box: Box, who = box.me): ReadyPage[] {
  return READY_PAGES.filter((page) => page.cards.some((one) => !refuseAsk(box, who, one.ask)))
}
