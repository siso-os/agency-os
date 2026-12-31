// origin: siso build. Why money is turned back: a word from a short list, the same for a payment, a row of the cash book, money that was moved and a bill
// that was not paid after all. The house changes the list; what was said before keeps its word. Pure but for the deeds.
import type { Box } from '../base/box.ts'
import { newId, type House, type Lang, type Reason } from '../base/model.ts'

const USUAL: [id: string, en: string, vi: string][] = [
  ['amount', 'Wrong amount', 'Sai số tiền'], ['twice', 'Written twice', 'Ghi hai lần'], ['who', 'Wrong person', 'Sai người'], ['way', 'Wrong way of paying', 'Sai cách trả'], ['back', 'Money went back', 'Đã hoàn tiền'], ['other', 'Something else', 'Lý do khác'],
]
/** The word that is always there, and wants a sentence with it. */
export const OTHER = 'other'
export const MOST = 9
type Dressed = Pick<House, 'reasons' | 'lang'>
const usual = (lang: Lang): Reason[] => USUAL.map(([id, en, vi]) => ({ id, label: lang === 'vi' ? vi : en }))
export function reasonsOf(house: Dressed | undefined): Reason[] {
  const lang = house?.lang ?? 'en', own = house?.reasons
  if (!own) return usual(lang)
  return own.some((one) => one.id === OTHER) ? own : [...own, usual(lang).at(-1)!]
}
export const reasonSays = (house: Dressed | undefined, id: string | undefined): string | undefined => (id ? reasonsOf(house).find((one) => one.id === id)?.label ?? usual(house?.lang ?? 'en').find((one) => one.id === id)?.label : undefined)
/** What was picked, and a sentence with it where somebody wrote one. */
export interface Because { reason: string; why?: string }
export const because = (said: string | Because): Because => (typeof said === 'string' ? { reason: OTHER, why: said } : said)
/** What stands on the entry: the reason, and the words anybody reads. Something else needs its sentence. */
export function reasoned(house: Dressed | undefined, said: string | Because): { reason: string; why: string } | undefined {
  const { reason, why } = because(said), label = reasonsOf(house).find((one) => one.id === reason)?.label, words = why?.trim() || (reason === OTHER ? '' : label ?? '')
  return label && words ? { reason, why: words } : undefined
}
export const knows = (house: Dressed | undefined, id: string | undefined): boolean => !!id && reasonsOf(house).some((one) => one.id === id)

export function addReason(box: Box, label: string): boolean {
  const house = box.one('house', 'house'), all = reasonsOf(house), words = label.trim().slice(0, 40)
  if (!words || all.length >= MOST || all.some((one) => one.label.toLowerCase() === words.toLowerCase())) return false
  box.patch('house', 'house', { reasons: [...all.filter((one) => one.id !== OTHER), { id: newId(), label: words }, ...all.filter((one) => one.id === OTHER)] })
  return true
}
/** Nobody can pick it any more. */
export const dropReason = (box: Box, id: string) => { if (id !== OTHER) box.patch('house', 'house', { reasons: reasonsOf(box.one('house', 'house')).filter((one) => one.id !== id) }) }
