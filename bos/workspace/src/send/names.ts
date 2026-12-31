// origin: partner. One way out for every message: its rules and what a page is told of it. The server does it (`server/send.ts`).
import type { Two } from '../keys/services.ts'

export type SendWay = 'whatsapp' | 'email' | 'sms' | 'telegram' | 'zalo'
export const SEND_WAYS: SendWay[] = ['whatsapp', 'email', 'sms', 'telegram', 'zalo']
/** `waits`: not yet. `unsure`: it may have gone, and nobody could say. `failed`: it did not, and will not by itself. `dropped`: nobody needs it any more. */
export type SendState = 'waits' | 'going' | 'sent' | 'unsure' | 'failed' | 'dropped'
/** Why it is where it is. Words of ours only: what a service said could hold a name or a number. */
export type SendWhy = 'off' | 'still' | 'quiet' | 'day' | 'each' | 'keys' | 'busy' | /** There was no way out to the service: our own internet, mostly. */ 'away' | 'stopped' | 'late' | 'done' | 'refused' | 'unsure' | 'hand' | 'private'
export interface SendRules {
  /** Only `true` is on. */
  on: Partial<Record<SendWay, boolean>>
  /** Nothing goes to a customer by itself between these hours, on the clock of the house. The same hour twice: there are none. */
  quiet: { from: string; until: string }
  /** So many a day at most, for each way. */
  day: Record<SendWay, number>
  /** So many a day at most to one address. */
  each: number
}
/** WhatsApp was on for whoever had joined it before there was a switch. */
export const USUAL: SendRules = { on: { whatsapp: true }, quiet: { from: '21:00', until: '08:00' }, day: { whatsapp: 500, email: 200, sms: 50, telegram: 100, zalo: 100 }, each: 3 }
export interface SendRow { id: string; way: SendWay; kind: string; to: string; state: SendState; at: number; went?: number; next?: number; why?: SendWhy; tries: number }
export interface Sending { recovery?: { token: string; messages: SendRow[]; refunds: { order: string; at: number }[]; hooks: { host: string; at: number }[] }; rules: SendRules; ways: { id: SendWay; joined: boolean; from?: string; today: number }[]; waits: number; /** They wait for a person. */ needs: SendRow[]; last: SendRow[]; /** So many asked not to be written to. */ stopped: number }

const HOUR = /^([01]\d|2[0-3]):[0-5]\d$/, whole = (value: unknown, most: number, usual: number) => (typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= most ? value : usual)
/** What was kept, read so that whatever cannot be understood is off. Nothing kept at all: as it comes. */
export function rulesOf(kept: unknown): SendRules {
  if (kept === undefined || kept === null) return USUAL
  const one = (typeof kept === 'object' ? kept : {}) as { on?: unknown; quiet?: { from?: unknown; until?: unknown }; day?: unknown; each?: unknown }, on = (one.on && typeof one.on === 'object' ? one.on : {}) as Record<string, unknown>, day = (one.day && typeof one.day === 'object' ? one.day : {}) as Record<string, unknown>
  const hour = (value: unknown, usual: string) => (typeof value === 'string' && HOUR.test(value) ? value : usual)
  return { on: Object.fromEntries(SEND_WAYS.map((way) => [way, on[way] === true])), quiet: { from: hour(one.quiet?.from, USUAL.quiet.from), until: hour(one.quiet?.until, USUAL.quiet.until) }, day: Object.fromEntries(SEND_WAYS.map((way) => [way, whole(day[way], 100_000, USUAL.day[way])])) as Record<SendWay, number>, each: whole(one.each, 100, USUAL.each) }
}
export const KINDS_SAID: Record<string, Two> = {
  morning: ['Morning sums', 'Số liệu buổi sáng'], remind: ['A visit is near', 'Sắp đến lịch hẹn'], late: ['We run late', 'Chúng tôi trễ'], held: ['A time came free', 'Có giờ trống'], try: ['To try it', 'Gửi thử'],
  card: ['A question to one of us', 'Câu hỏi cho người trong nhà'], hiring: ['To somebody who applied', 'Gửi người ứng tuyển'], news: ['A letter to a reader', 'Thư gửi khách'], join: ['Do they want our letters?', 'Xác nhận nhận thư'], care: ['Care is due', 'Đến hạn chăm sóc'], chase: ['Bill reminder', 'Nhắc thanh toán'], repeat: ['An invoice', 'Hoá đơn'], how: ['How was it?', 'Khảo sát hài lòng'],
  order: ['New order', 'Đơn mới'], deed: ['Waits for a yes', 'Đang chờ đồng ý'], job: ['Does not run', 'Không chạy được'], snag: ['Something broke', 'Có lỗi'], restock: ['It is back', 'Đã có hàng lại'], alarm: ['Something is wrong', 'Có gì không ổn'], back: ['All is well again', 'Đã ổn trở lại'],
}
