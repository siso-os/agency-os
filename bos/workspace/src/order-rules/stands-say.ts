// origin: siso build. The words for how money stands (`stands.ts`), in both languages, for every page that shows it.
import type { Lang } from '../base/model.ts'
import { exact, fill } from '../till/said.ts'
import type { Pot } from './pay.ts'
import { paysOf, type Stand } from './stands.ts'

type Said = Record<string, readonly [en: string, vi: string]>
const say = (all: Said, key: string, lang: Lang) => all[key]![lang === 'vi' ? 1 : 0]

const PAYS: Said = { paid: ['Paid', 'Đã thu đủ'], unpaid: ['to pay', 'còn phải thu'], due: ['{sum} to pay', '{sum} còn phải thu'], payout: ['{sum} from the marketplace', '{sum} sàn sẽ trả'], spare: ['{sum} to give back', '{sum} phải trả lại'], free: ['Nothing to pay', 'Không phải trả'], off: ['', ''] }
/** It under the sum of an order: "Paid", "$15.00 to pay". */
export const paysWords = (pot: Pick<Pot, 'owes' | 'spare' | 'worth' | 'order' | 'currency'>, lang: Lang): string => {
  const is = paysOf(pot)
  if (is === 'due' && pot.owes === pot.worth) return say(PAYS, 'unpaid', lang)
  return fill(say(PAYS, is, lang), { sum: exact(is === 'spare' ? pot.spare : pot.owes, pot.currency) })
}

const OWES: Said = { now: ['Owed now', 'Đang nợ'], ahead: ['Ordered, not paid yet', 'Đã đặt, chưa trả'], none: ['Owes nothing', 'Không nợ gì'], unknown: ['Not known to you', 'Bạn không xem được'], late: ['{sum} late', '{sum} quá hạn'], orders: ['Owed now on orders', 'Đang nợ theo đơn hàng'], old: ['From before', 'Nợ cũ'], oldPart: ['of that, from before', 'trong đó nợ cũ'], oldAll: ['Owed now, from before', 'Đang nợ, là nợ cũ'], oldSum: ['{sum} from before', '{sum} là nợ cũ'] }
export type Owes = 'now' | 'ahead'
/** `orders`: owed now, and only on orders. `old`: from before this book began; `oldPart`, `oldAll`: some of what is owed now, or all of it. */
export const owesWords = (key: Owes | 'none' | 'unknown' | 'orders' | 'old' | 'oldPart' | 'oldAll', lang: Lang) => say(OWES, key, lang)
export const lateWords = (sum: string, lang: Lang) => fill(say(OWES, 'late', lang), { sum })
/** "$500.00 from before". */
export const oldWords = (sum: string, lang: Lang) => fill(say(OWES, 'oldSum', lang), { sum })
/** The facts there are to say, owed now first. Nothing owed and nothing ordered: an empty list, which is nought and not unknown. */
export const factsOf = (stands: ReadonlyMap<string, Stand>): { is: Owes; sum: string; cents: number; currency: string; late: number; /** Of it, from before this book began. */ old: number }[] =>
  (['now', 'ahead'] as const).flatMap((is) => [...stands].flatMap(([currency, one]) => (one[is] ? [{ is, sum: exact(one[is], currency), cents: one[is], currency, late: is === 'now' ? one.late : 0, old: is === 'now' ? one.old : 0 }] : [])))
/** Both in one line of plain words, where only text fits: "$1,216.80 ordered, not paid yet". `currency`: only what is in that one. */
export const owesLine = (stands: ReadonlyMap<string, Stand>, lang: Lang, currency?: string) => factsOf(stands).filter((one) => !currency || one.currency === currency).map((one) => `${one.sum} ${owesWords(one.is, lang).toLowerCase()}${one.old ? ` (${oldWords(exact(one.old, one.currency), lang)})` : ''}`).join(' · ')
