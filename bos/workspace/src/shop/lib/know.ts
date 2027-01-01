// origin: siso build. What somebody wants to know before they buy: bringing it, sending it back, what is promised, how one pays. Read from the shop's own
// settings each time, so nobody has to keep a second page of it up to date; what the shop says nothing about is not there.
import { SHOP_BANNERS, type ResponsivePic, type ShopBannerKind } from '@siso-blocks/bos/pictures/shop'
import { aboutShop, type Line } from '../ask/answer.ts'
import { ASK } from '../ask/words.ts'
import { arrival, waysHere } from './delivery.ts'
import { t } from './i18n.ts'
import { href, shop, type Lang } from './now.ts'

export const KNOW = ['bring', 'back', 'promise', 'pay'] as const
export type KnowId = (typeof KNOW)[number]
export interface Known { id: KnowId; title: string; lines: Line[]; picture: string | ResponsivePic; own: boolean; /** From the order to the door, where it is brought in a known number of days. */ way?: { from: string; until: string } }
/** Our own neutral picture of each, where the house has none. */
const KIND: Record<KnowId, ShopBannerKind> = { bring: 'why-brought', back: 'why-back', promise: 'why-made', pay: 'why-shown' }
const PATH = 'good-to-know', clock = (hour: number) => `${hour}:00`
export function knownOf(lang: Lang): Known[] {
  const { set, now, zone } = shop(), door = waysHere().find((one) => !one.pickup && one.days), closes = set.closes ?? 18
  const all = KNOW.flatMap((id): Known[] => {
    const lines = aboutShop(id, lang, door?.id), own = set.art?.know?.[id]; if (!lines.length) return []
    return [{ id, title: ASK[lang].topic[id], lines, picture: own ?? SHOP_BANNERS[KIND[id]], own: !!own, ...(id === 'bring' && door ? { way: { from: t(lang, 'knowBefore', { h: clock(closes) }), until: arrival(lang, now, door.days!, closes, zone).days } } : {}) }]
  })
  return all.length > 1 ? all : []
}
export const knowHref = (lang: Lang, id?: string): string => `${href(lang, PATH)}${id ? `#${id}` : ''}`
export const isKnow = (parts: string[]): boolean => parts.length === 1 && parts[0] === PATH
