// origin: a partner's table, taken over. The order file of each marketplace: its columns by their headings, and its words in ours. A word that is not in here is
// not guessed at: its order is refused with the word, so that somebody adds it on purpose. A key that ends in "*" is any word that begins so.
import type { MarketState } from '../base/model.ts'
import { plain } from './cells.ts'

export type Market = 'shopee' | 'tiktok' | 'lazada'
export const MARKETS: Market[] = ['shopee', 'tiktok', 'lazada']
export const MARKET_NAMES: Record<Market, string> = { shopee: 'Shopee', tiktok: 'TikTok Shop', lazada: 'Lazada' }
export type Column = 'id' | 'item' | 'state' | 'more' | 'back' | 'kind' | 'on' | 'sku' | 'good' | 'count' | 'returned' | 'name' | 'sort' | 'price' | 'sum' | 'code' | 'carrier' | 'shopOff' | 'siteOff' | 'fee' | 'service' | 'paying' | 'ship'
export interface Layout { at: Partial<Record<Column, readonly string[]>>; needs: readonly Column[]; /** At least one of these. */ one?: readonly Column[] }
export const LAYOUTS: Record<Market, Layout> = {
  shopee: { needs: ['id', 'state', 'on', 'count'], one: ['sku', 'good'], at: {
    id: ['Mã đơn hàng', 'Order ID'], state: ['Trạng Thái Đơn Hàng', 'Order Status'], back: ['Trạng thái Trả hàng/Hoàn tiền', 'Return / Refund Status'], on: ['Ngày đặt hàng', 'Thời gian đặt hàng', 'Order Creation Date'], sku: ['SKU phân loại hàng', 'SKU Reference No.'], good: ['SKU sản phẩm', 'Parent SKU Reference No.'],
    count: ['Số lượng', 'Quantity'], returned: ['Số lượng sản phẩm được hoàn trả', 'Returned quantity'], name: ['Tên sản phẩm', 'Product Name'], sort: ['Tên phân loại hàng', 'Variation Name'], price: ['Giá ưu đãi', 'Deal Price'], code: ['Mã vận đơn', 'Tracking Number*'], carrier: ['Đơn Vị Vận Chuyển', 'Shipping Option'],
    shopOff: ['Mã giảm giá của Shop', 'Seller Voucher'], siteOff: ['Mã giảm giá của Shopee', 'Shopee Voucher'], fee: ['Phí cố định', 'Commission Fee'], service: ['Phí Dịch Vụ', 'Service Fee'], paying: ['Phí thanh toán', 'Transaction Fee'] } },
  tiktok: { needs: ['id', 'state', 'on', 'sku', 'count'], at: {
    id: ['Order ID'], state: ['Order Status'], more: ['Order Substatus'], kind: ['Cancelation/Return Type', 'Cancellation/Return Type'], on: ['Created Time'], sku: ['Seller SKU'], count: ['Quantity'], returned: ['Sku Quantity of return'], name: ['Product Name'], sort: ['Variation'], sum: ['SKU Subtotal After Discount'], price: ['SKU Unit Original Price'], code: ['Tracking ID'], carrier: ['Shipping Provider Name'] } },
  lazada: { needs: ['id', 'item', 'state', 'on', 'sku'], at: {
    id: ['orderNumber', 'Order Number', 'Order No.'], item: ['orderItemId', 'Order Item Id'], state: ['status'], on: ['createTime', 'Created at', 'Create Time'], sku: ['sellerSku', 'Seller SKU'], count: ['quantity'], name: ['itemName', 'Item Name'], sort: ['variation'], price: ['paidPrice', 'Paid Price', 'unitPrice', 'Unit Price'], code: ['trackingCode', 'Tracking Code'], carrier: ['shippingProvider', 'Shipping Provider'] } },
}
const WORDS: Record<Market, Record<string, MarketState>> = {
  shopee: {
    'cho xac nhan': 'wait', 'chua thanh toan': 'wait', unpaid: 'wait', 'cho lay hang': 'send', 'cho giao hang': 'send', 'to ship': 'send', 'dang giao': 'sent', 'dang giao hang': 'sent', 'dang van chuyen': 'sent', shipping: 'sent', shipped: 'sent',
    'da giao': 'over', 'da giao hang': 'over', 'hoan thanh': 'over', 'da nhan hang': 'over', 'nguoi mua xac nhan da nhan duoc hang*': 'over', completed: 'over', 'to receive': 'sent', 'da huy': 'off', huy: 'off', 'don huy': 'off', cancelled: 'off',
    'tra hang hoan tien': 'back', 'tra hang': 'back', 'dang tra hang': 'back', 'da tra hang': 'back', 'da hoan tien': 'back', 'giao hang khong thanh cong': 'back', 'giao hang that bai': 'back', 'return refund': 'back',
  },
  tiktok: { unpaid: 'wait', 'on hold': 'send', 'to ship': 'send', 'awaiting shipment': 'send', 'awaiting collection': 'send', shipped: 'sent', 'in transit': 'sent', delivered: 'over', completed: 'over', cancelled: 'off', canceled: 'off' },
  lazada: {
    unpaid: 'wait', pending: 'send', topack: 'send', 'to pack': 'send', packed: 'send', repacked: 'send', 'ready to ship': 'send', 'ready to ship pending': 'send', shipped: 'sent', 'in transit': 'sent', delivered: 'over', confirmed: 'over', canceled: 'off', cancelled: 'off',
    returned: 'back', 'shipped back': 'back', 'shipped back success': 'back', 'package returned': 'back', failed: 'back', 'failed delivery': 'back', 'delivery failed': 'back',
  },
}
/** A return that goes on, and one that came to nothing. */
const BACK_YES = new Set(['da chap thuan yeu cau', 'chap thuan', 'dang xu ly', 'dang yeu cau', 'da hoan tien', 'hoan tien', 'accepted', 'processing', 'requested', 'refunded']), BACK_NO = new Set(['tu choi', 'da tu choi', 'yeu cau bi tu choi', 'da huy yeu cau', 'huy yeu cau', 'yeu cau da bi huy', 'rejected', 'cancelled'])
/** Goods come back with a return; with a refund alone, or a cancelled order, they do not. */
const KIND_YES = new Set(['return refund', 'return and refund', 'return']), KIND_NO = new Set(['refund only', 'refund', 'cancel', 'cancellation'])
const MORE_BACK = new Set(['delivery failed', 'failed delivery', 'package returned', 'returned to seller'])
export interface Cells { state: string; more?: string; back?: string; kind?: string; returned?: number }
/** One line's state, or the word nobody knows. */
export function stateOf(market: Market, { state, more, back, kind, returned = 0 }: Cells): MarketState | { word: string } {
  const all = WORDS[market], word = plain(state), is = all[word] ?? Object.entries(all).find(([key]) => key.endsWith('*') && word.startsWith(key.slice(0, -1)))?.[1]
  if (!is) return { word: state.trim() || '–' }
  if (is === 'wait') return is
  if (returned > 0) return 'back'
  const asked = plain(back), sort = plain(kind)
  if (asked) { if (BACK_YES.has(asked)) return 'back'; if (!BACK_NO.has(asked)) return { word: back!.trim() } }
  if (sort) { if (KIND_YES.has(sort)) return 'back'; if (!KIND_NO.has(sort)) return { word: kind!.trim() } }
  return MORE_BACK.has(plain(more)) ? 'back' : is
}
/** How far an order is. It only goes on: an older file changes nothing. A cancelled one whose parcel comes back is a return, and stays one. */
export const FAR: Record<MarketState, number> = { wait: 1, send: 2, sent: 3, over: 4, off: 5, back: 6 }
/** As far as the furthest of its lines that is not cancelled; cancelled when all of them are. */
export const furthest = (all: readonly MarketState[]): MarketState => all.filter((one) => one !== 'off').reduce<MarketState | undefined>((far, one) => (!far || FAR[one] > FAR[far] ? one : far), undefined) ?? 'off'
