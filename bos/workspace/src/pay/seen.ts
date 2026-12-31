// origin: siso build. One shared way of checking the sum a person saw on screen against what stands now, and saying what is left when a payment goes over. Pure.
import { minorDigits } from '@siso-blocks/bos'
import type { Lang } from '../base/model.ts'

export interface SeenCheck { ok: boolean; seen: number; now: number }
/** Checks that the sum a person saw on screen still matches the live sum right now. */
export const checkSeen = (seen: number, now: number): SeenCheck => ({ ok: seen === now, seen, now })

function formatMoney(cents: number, currency: string, lang: Lang): string {
  const digits = minorDigits(currency)
  const major = cents / 10 ** digits
  return new Intl.NumberFormat(lang === 'vi' ? 'vi-VN' : 'en-GB', {
    style: 'currency',
    currency,
    currencyDisplay: 'narrowSymbol',
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(major)
}

/** Plain sentence in the house's language when the sum changed after it was seen, showing the new sum. */
export function seenChangedSays(now: number, currency: string, lang: Lang): string {
  const sum = formatMoney(now, currency, lang)
  return lang === 'vi'
    ? `Số tiền đã thay đổi sau khi xem — hiện là ${sum}. Hãy kiểm tra lại rồi xác nhận.`
    : `The sum changed after it was seen — it is now ${sum}. Review and confirm again.`
}

/** Plain sentence when a payment exceeds what is left (or lost a race to another payer), showing the exact sum left. */
export function overLeftSays(left: number, currency: string, lang: Lang, raced = false): string {
  const sum = formatMoney(Math.max(0, left), currency, lang)
  if (raced) {
    return lang === 'vi'
      ? `Một khoản trả khác vừa được ghi cùng lúc. Chỉ còn ${sum} phải trả.`
      : `Another payment was recorded meanwhile. Only ${sum} is left to pay.`
  }
  return lang === 'vi'
    ? `Số tiền vượt quá phần còn lại — chỉ còn ${sum} phải trả.`
    : `That is more than what is left — only ${sum} is left to pay.`
}
