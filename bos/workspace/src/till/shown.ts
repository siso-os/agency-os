// origin: siso build. What the customer sees of a sale while it is rung up: the lines, the sum, how to pay, and that it was paid. One picture for
// both places it stands in: the page a cashier turns round, and the address a tablet on the counter keeps open (`display-door.ts`).
// Only what is on this list leaves the counter. Never whose sale it is, a note, a cost, or why something was taken off.
import { isWord, logoTag, minorDigits } from '@siso-blocks/bos'
import type { House, Lang } from '../base/model.ts'
import { fold } from '../base/fold.ts'
import type { TransferQrPrepared } from '../base/country-pack.ts'
import { escapeHtml as safe, verifyVietQrPayload } from '../pos-hardware/index.ts'
import { totalOf, type Basket } from './basket.ts'
import { inCash } from './pay.ts'
import { drawQr } from './qr-draw.ts'

export type Stage = 'idle' | 'cart' | 'pay' | 'paid'
export type ShownWay = 'cash' | 'transfer' | 'card' | 'debt'
export interface ShownLine { words: string; count: number; sum: number }
export interface ShownQr { payload: string; bank: string; account: string; holder: string; amount: number; ref: string }
export interface Shown {
  stage: Stage
  lines: ShownLine[]
  off: number
  /** Said when it comes on top of the prices. */
  tax?: number
  all: number
  currency: string
  /** What they pay now, when it is not all of it. */
  ask?: number
  way?: ShownWay
  qr?: ShownQr
  change?: number
  number?: string
}
/** What the counter says of the sale. The server works the sums out again and draws the code itself, so a counter cannot name another account. */
export interface Showing {
  stage: Stage
  basket: Pick<Basket, 'lines' | 'off' | 'taxIn'>
  number?: string
  /** Which sale it is, so that its number is kept for it. It never goes to the screen. */
  sale?: string
  /** Only the till wants the answer: it tells no screen, so what stands on the one of this till stays there. */
  aside?: true
  way?: ShownWay
  /** How much of it comes by transfer, in the smallest coin. */
  transfer?: number
  ask?: number
  change?: number
}

/** So often a till says again what stands on it. A server that started anew knows nothing, and one that hears nothing for two of these takes the code away. */
export const AGAIN = 60_000

export const emptyShown = (currency: string): Shown => ({ stage: 'idle', lines: [], off: 0, all: 0, currency })
/** `step`: what cash is rounded to. They are never asked for more than the sale comes to, whatever the counter says. */
export function shownOf({ stage, basket, number, way, ask, change }: Showing, currency: string, step?: number): Shown {
  if (stage === 'idle' || !basket.lines.length) return emptyShown(currency)
  const { lines, all, tax } = totalOf(basket), now = Math.min(ask ?? all, way === 'cash' ? inCash(all, step).cash : all)
  return {
    stage, currency, all,
    lines: basket.lines.map((one, n) => ({ words: one.words, count: one.count, sum: lines[n]!.full - lines[n]!.cut })),
    off: lines.reduce((sum, one) => sum + one.share, 0),
    ...(tax && !basket.taxIn ? { tax } : {}),
    ...(ask !== undefined && now !== all ? { ask: now } : {}), ...(way ? { way } : {}), ...(change ? { change } : {}), ...(number ? { number } : {}),
  }
}

const bare = (text: string) => fold(text).replace(/[^a-z0-9]/g, '')
/** A code is only shown when a second reader finds the same bank, account, sum and reference in it. A wrong one sends their money elsewhere. */
export function checkedQr(made: TransferQrPrepared, amount: number, account: string): ShownQr | undefined {
  if (!made.ready || made.amountMinor !== amount || made.currency !== 'VND') return undefined
  const read = verifyVietQrPayload(made.payload)
  if (!read.valid || read.bankBin !== made.bankBin || read.accountNumber !== account || read.amountVndMinor !== BigInt(amount) || !read.orderReference || bare(read.orderReference) !== bare(made.reference)) return undefined
  return { payload: made.payload, bank: made.bankName, account: made.account, holder: made.holder, amount, ref: made.reference }
}

const WORDS = {
  en: { hello: 'Welcome', soon: 'What you buy appears here.', total: 'Total', now: 'To pay now', off: 'Taken off', tax: 'Tax', scan: 'Scan to pay', bank: 'Bank', account: 'Account', holder: 'Name', ref: 'Message', cash: 'Pay in cash', card: 'Pay by card on the machine', transfer: 'Pay by bank transfer', debt: 'On your account', paid: 'Paid. Thank you!', owes: 'Thank you!', change: 'Your change', receipt: 'Receipt', more: '{n} more', gone: 'This screen is not in use', goneWhy: 'Ask for its new address at the till.', off_: 'No connection' },
  vi: { hello: 'Kính chào quý khách', soon: 'Hàng quý khách mua sẽ hiện ở đây.', total: 'Tổng cộng', now: 'Cần trả bây giờ', off: 'Đã giảm', tax: 'Thuế', scan: 'Quét mã để thanh toán', bank: 'Ngân hàng', account: 'Số tài khoản', holder: 'Chủ tài khoản', ref: 'Nội dung', cash: 'Thanh toán tiền mặt', card: 'Quẹt thẻ trên máy', transfer: 'Chuyển khoản ngân hàng', debt: 'Ghi vào công nợ', paid: 'Đã thanh toán. Cảm ơn quý khách!', owes: 'Cảm ơn quý khách!', change: 'Tiền thừa', receipt: 'Hoá đơn', more: 'và {n} món nữa', gone: 'Màn hình này không còn dùng', goneWhy: 'Hãy lấy địa chỉ mới ở quầy.', off_: 'Mất kết nối' },
} as const
export const shownWords = (lang: Lang) => WORDS[lang === 'vi' ? 'vi' : 'en']

/** So many lines stand on it; what was rung up last is what they look for. */
const MOST = 6

/** The picture itself, as markup without a script in it. */
export function shownHtml(house: Pick<House, 'name' | 'logo' | 'mode' | 'lang'>, shown: Shown): string {
  const t = shownWords(house.lang), locale = house.lang === 'vi' ? 'vi-VN' : 'en-GB'
  const sum = (n: number) => safe(new Intl.NumberFormat(locale, { style: 'currency', currency: shown.currency }).format(n / 10 ** minorDigits(shown.currency))), many = (n: number) => new Intl.NumberFormat(locale, { maximumFractionDigits: 3 }).format(n)
  const mark = logoTag(house.logo, house.name, isWord(house.logo) ? 28 : 40, house.mode === 'system' ? undefined : house.mode) || `<b>${safe(house.name)}</b>`
  const top = `<header class="ws-shown-top">${mark}${shown.number && shown.stage !== 'idle' ? `<span>${t.receipt} ${safe(shown.number)}</span>` : ''}</header>`
  if (shown.stage === 'idle') return `<div class="ws-shown" data-stage="idle">${top}<main><section class="ws-shown-say"><h1>${t.hello}</h1><p>${t.soon}</p></section></main></div>`
  const total = `<p class="ws-shown-total"><span>${shown.ask === undefined ? t.total : t.now}</span><strong>${sum(shown.ask ?? shown.all)}</strong></p>`
  if (shown.stage === 'paid') return `<div class="ws-shown" data-stage="paid">${top}<main><section class="ws-shown-say"><h1>${shown.way === 'debt' ? t.owes : t.paid}</h1>${total}${shown.change ? `<p class="ws-shown-change"><span>${t.change}</span><strong>${sum(shown.change)}</strong></p>` : ''}</section></main></div>`
  const last = shown.lines.slice(-MOST), before = shown.lines.length - last.length
  const list = `<section class="ws-shown-lines"><ul>${before ? `<li data-more><span>${t.more.replace('{n}', String(before))}</span></li>` : ''}${last.map((one) => `<li><span>${safe(one.words)}</span><small>× ${many(one.count)}</small><b>${sum(one.sum)}</b></li>`).join('')}</ul>${shown.off ? `<p class="ws-shown-off"><span>${t.off}</span><b>−${sum(shown.off)}</b></p>` : ''}${shown.tax ? `<p class="ws-shown-off"><span>${t.tax}</span><b>${sum(shown.tax)}</b></p>` : ''}</section>`
  const { qr } = shown, facts: [string, string][] = qr ? [...(qr.amount !== (shown.ask ?? shown.all) ? [[t.now, sum(qr.amount)] as [string, string]] : []), [t.bank, safe(qr.bank)], [t.account, safe(qr.account)], [t.holder, safe(qr.holder)], [t.ref, safe(qr.ref)]] : []
  const how = qr ? `<section class="ws-shown-qr"><h1>${t.scan}</h1>${drawQr(qr.payload)}<dl>${facts.map(([name, value]) => `<div><dt>${name}</dt><dd>${value}</dd></div>`).join('')}</dl></section>` : shown.stage === 'pay' && shown.way ? `<section class="ws-shown-how"><h1>${t[shown.way]}</h1></section>` : ''
  return `<div class="ws-shown" data-stage="${shown.stage}"${how ? ' data-how' : ''}>${top}<main>${how}<div class="ws-shown-sum">${list}${total}</div></main></div>`
}
