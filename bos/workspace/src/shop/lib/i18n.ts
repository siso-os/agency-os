// origin: siso build. The words of the shop, in the language it is read in, and its prices in the money of the house.
import { minorDigits } from '@siso-blocks/bos'
import { dateFormat } from '@siso-blocks/ui'
import { normalizeLocaleTag, resolveLang, type LocaleCode } from '../../base/kind.ts'
import { sayShelf } from '../../stock/word.ts'
import { ONE_ONLY } from '../../till/goods.ts'
import type { State, Variant } from '../goods.ts'
import { EN } from '../words/en.ts'
import { VI } from '../words/vi.ts'
import { shop, shopName } from './now.ts'

export type WordKey = keyof typeof EN
export const fill = (text: string, vars: Record<string, string | number> = {}): string => text.replace(/\{(\w+)\}/g, (all, key: string) => (key in vars ? String(vars[key]) : all))
/** Words with a bar in them say one thing first and many things after it. */
export const t = (lang: LocaleCode, key: WordKey, vars: Record<string, string | number> = {}): string => { const text = (resolveLang(lang) === 'vi' ? VI : EN)[key], [one = '', many = one] = text.split('|'); return fill(vars.n === 1 ? one : many, { shop: shopName(), ...vars }) }
export const stateText = (lang: LocaleCode, state: State): string => t(lang, state === 'in' ? 'stateIn' : state === 'order' ? 'stateOrder' : 'stateOut')
/** The word on the shelf, where there is one: what is one only, new, nearly gone or on its way. */
export const shelfText = (lang: LocaleCode, { word, piece, state, supply }: Pick<Variant, 'word' | 'piece' | 'state' | 'supply'>): string | undefined => {
  const uiLang = resolveLang(lang), intl = normalizeLocaleTag(lang)
  return supply?.askDays !== undefined ? t(lang, 'checkAvailability') : supply?.source === 'supplier' ? t(lang, 'supplierStock') : piece ? ONE_ONLY(uiLang) : word && word.is !== 'here' && !(word.is === 'few' && !shop().set.counts) && !(state === 'order' && !word.day) && !(word.is === 'out') ? sayShelf(word, uiLang === 'vi', (day) => dateFormat(intl, { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${day}T12:00:00Z`))) : undefined
}
const written = new Map<string, Intl.NumberFormat>()
/** Whole cents, as somebody reads them. Money without cents has none here either. */
export function money(lang: LocaleCode, cents: number, currency = shop().house.currency): string {
  const intl = normalizeLocaleTag(lang), digits = minorDigits(currency), worth = cents / 10 ** digits, few = Number.isInteger(worth) ? 0 : digits, key = `${intl} ${currency} ${few}`
  let one = written.get(key); if (!one) written.set(key, (one = new Intl.NumberFormat(intl, { style: 'currency', currency, currencyDisplay: 'narrowSymbol', minimumFractionDigits: few, maximumFractionDigits: digits })))
  return one.format(worth)
}
