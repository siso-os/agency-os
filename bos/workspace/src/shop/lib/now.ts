// origin: siso build. Which shop is being drawn, and for whom. A page is drawn in one go from end to end, so what every part of it needs to
// know stands here while that lasts, and the parts themselves take only what they draw.
import type { Firm, House, Lang, Order, Site } from '../../base/model.ts'
import type { Goods } from '../goods.ts'
import type { For, PromoResult } from '../../goods-prices/promos.ts'
import type { OrderLine } from '../../base/model.ts'
import type { Shot } from '../shots.ts'
import type { Found } from '../found.ts'
import type { Purse } from '../perks.ts'
import { said, type Shopfront } from '../settings.ts'
import { shelvesIn } from '../shelf-names.ts'

export type { Lang } from '../../base/model.ts'
export interface CartLine { id: string; qty: number }
export interface Shop {
  regionalAddresses?: boolean
  /** A customer who buys all year, in on their own page (`trade/`): their row. The goods have their prices then. */ buyer?: string
  /** They are a firm and an invoice cannot name it yet: what we have of it. Then the checkout asks for it, once. */ firm?: Firm
  house: Pick<House, 'name' | 'currency' | 'logo' | 'till' | 'lang' | 'line' | 'look' | 'letters' | 'icon' | 'corners' | 'spacing' | 'sheet' | 'second' | 'makes' | 'hours'>; site?: Site; set: Shopfront; goods: Goods; lang: Lang; langs: Lang[]
  /** Where the shop begins ("/s"), and the page that is open, without the language ("/products/…"). */ base: string; path: string
  /** Its pages of words, what search engines are told, and what buyers said. */ found?: Found
  /** The address of a picture, or nothing when it cannot be shown. */ pic: (ref: string) => string | undefined
  /** The same with its smaller ones and the colour it stands on (`shots.ts`). */ shot?: (ref: string) => Shot | undefined
  /** What goes with a thing: what somebody here said, then what is bought with it. */ goes?: (id: string) => string[]
  /** The picture that goes along when a page is shared, by the page's id (`found/shared.ts`). */ card?: (lang: Lang, id: string) => string | undefined
  /** How old they said they are, where the shop asks. */ old?: number
  /** The basket is to come again every so many weeks, what they want for their points, and their rewards card. */ again?: number; gift?: string; purse?: Purse
  /** On the page of one order: the newest of those that came again from it, what it will bring in points, and whose card it is on. */ told?: { last?: Order; brings?: number; purse?: Purse }
  /** What a code takes off these lines, for this customer. Left out: there is no code to use here. */ code?: (code: string, lines: OrderLine[], taxIn: boolean, who: For, early: boolean) => PromoResult
  cart: CartLine[]; /** What they put aside, and the last things they looked at: kept in their browser as well. */ later: CartLine[]; seen: string[]; /** Which area they chose. */ area: number; now: number; /** The clock on the wall there. */ zone: string; /** A name for this form, so that one sent twice counts once. */ once: string; /** Card payments (Stripe) are connected. Off until connected. */ cardOn?: boolean
}
let now: Shop | undefined
export const shop = (): Shop => { if (!now) throw new Error('No shop is being drawn'); return now }
/** Its shelves are called what they are called in the language of the page. */
const spoken = (one: Shop): Shop => { const goods = one.lang === (one.langs[0] ?? one.house.lang) ? one.goods : shelvesIn(one.goods, one.set.shelfNames, one.lang); return goods === one.goods ? one : { ...one, goods } }
export function inShop<T>(one: Shop, run: () => T): T { const was = now; now = spoken(one); try { return run() } finally { now = was } }

/** The language its goods are written in. */
export const ownLang = (): Lang => shop().langs[0] ?? shop().house.lang
/** For words of the goods on a page in another language: which language they are in. */
export const foreign = (lang: Lang): Lang | undefined => (ownLang() === lang ? undefined : ownLang())
/** The same for the name of a shelf, which may have one in the language of the page too. */
export const foreignShelf = (lang: Lang, name: string): Lang | undefined => (Object.values(shop().set.shelfNames ?? {}).some((one) => one[lang]?.trim() === name) ? undefined : foreign(lang))
/** `products/cup/r1` in this language: the first language has no name of its own in an address. */
export const href = (lang: Lang, path = ''): string => `${shop().base}/${[lang === ownLang() ? '' : lang, path].filter(Boolean).join('/')}`
/** The shop's ask page address, optionally scoped to one product and a question. */
export const askHref = (lang: Lang, of?: string, q?: string): string => { const all = new URLSearchParams({ ...(q ? { q } : {}), ...(of ? { of } : {}) }).toString(); return `${href(lang, 'ask')}${all ? `?${all}` : ''}` }
export const shopName = (): string => shop().house.name
export const own = (words: Parameters<typeof said>[0], lang: Lang) => said(words, lang)
