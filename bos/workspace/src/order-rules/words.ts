// origin: siso build. The words more than one page says about orders.
import type { Lang, PayWay, Tone } from '../base/model.ts'
import type { Standing } from './order.ts'

const WAY: Record<Lang, Record<PayWay, string>> = { en: { cash: 'Cash', card: 'Card', transfer: 'Bank transfer', other: 'Another way' }, vi: { cash: 'Tiền mặt', card: 'Thẻ', transfer: 'Chuyển khoản', other: 'Cách khác' } }
export const wayWords = (lang: Lang) => WAY[lang]
const STANDS: Record<Standing, [en: string, vi: string, tone: Tone]> = { draft: ['Draft', 'Nháp', 'neutral'], confirmed: ['Confirmed', 'Đã xác nhận', 'info'], ready: ['Ready', 'Đã xong', 'warn'], over: ['Handed over', 'Đã giao', 'ok'], cancelled: ['Cancelled', 'Đã huỷ', 'neutral'], part: ['Some came back', 'Trả lại một phần', 'warn'], back: ['Came back', 'Đã trả lại', 'neutral'] }
export const standWords = (stands: Standing, lang: Lang) => { const [en, vi, tone] = STANDS[stands]; return { label: lang === 'vi' ? vi : en, tone } }
