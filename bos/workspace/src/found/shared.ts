// origin: siso build. Which picture goes along with a page of the shop, and where it is had. The address says what is on it, so whoever has kept an older one
// asks again as soon as the name, the price or the photo is another. One is drawn at a time, and the last ones are at hand.
import type { Lang } from '../base/model.ts'
import { isOwnDrawing } from '../base/cover.ts'
import { money, t } from '../shop/lib/i18n.ts'
import { inGroup, photoOf } from '../shop/lib/shell.ts'
import { own, shop, shopName } from '../shop/lib/now.ts'
import { saidIn, shotsIn } from './leaf.ts'
import type { Says } from './card.ts'
import type { Photos } from './open.ts'

export interface Card { says: Says; /** The photo on it, as it is kept. */ ref?: string }
const AT_HAND = 40, OPENS = /^image\/(png|jpeg|webp)$/
/** What stands on the card of a page. Nothing: the page has none. Asked inside the shop, with the prices everybody pays. */
export function cardFor(lang: Lang, id: string): Card | undefined {
  const { goods, found, site, house, set } = shop(), [what] = id, is = id.slice(2), look = site?.look ?? house.look, base = { shop: shopName(), ...(look ? { look } : {}) }, of = (name: string, ref: string | null | undefined, price?: string): Card => ({ says: { ...base, name, ...(price ? { price } : {}) }, ...(ref && !isOwnDrawing(ref) ? { ref } : {}) })
  if (id === 'home') return of(own(set.tagline, lang) || shopName(), set.cover ?? photoOf(goods.products))
  if (what === 'p') { const one = goods.byId.get(is), many = one && new Set(one.variants.flatMap((each) => each.price ?? [])).size > 1; return one && of(one.name, one.photos[0], one.price === null || one.state === 'out' ? undefined : `${many ? `${t(lang, 'from')} ` : ''}${money(lang, one.price)}`) }
  if (what === 'c') { const one = goods.groupBy.get(is); return one && of(one.name, photoOf(inGroup(one))) }
  const leaf = found?.leaves.find((one) => one.id === is); if (!leaf) return undefined
  const said = saidIn(leaf, lang); return of(said.title, shotsIn(said.body)[0]?.url)
}
/** Can we open it? One we cannot goes along as it is, without words. `far`: one kept elsewhere can be fetched. */
export const ours = (ref: string | undefined, typeOf: (id: string) => string | undefined, far: boolean): boolean => {
  if (!ref) return true
  if (/^https?:/.test(ref)) return far
  const type = ref.startsWith('kept:') ? typeOf(ref.slice(5)) : /^data:([\w/+.-]+)/.exec(ref)?.[1] ?? `image/${/\.(\w+)$/.exec(ref)?.[1]?.toLowerCase().replace('jpg', 'jpeg')}`
  return OPENS.test(type ?? '')
}
const FAR = /^https?:/
/** Draws them. Nothing: the photo goes along as it is, and that is kept as well, so one that took too long is not tried again and again. */
export function openCards(load: (ref: string) => Promise<{ bytes: Uint8Array; type: string } | null>, photos: Photos) {
  const kept = new Map<string, Promise<Uint8Array<ArrayBuffer> | null>>(); let last: Promise<unknown> = Promise.resolve()
  return (key: string, { says, ref }: Card): Promise<Uint8Array<ArrayBuffer> | null> => {
    const had = kept.get(key); if (had) { kept.delete(key); kept.set(key, had); return had }
    // The photo is fetched on its own, so a slow one holds up nobody else's.
    const made = (async () => {
      const photo = ref ? await load(ref).catch(() => null) : null, type = photo?.type.split(';')[0]!.trim() ?? ''; if (ref && FAR.test(ref) && !OPENS.test(type)) throw new Error('Its photo did not come')
      const mine = last.then(async () => (await import('./card.ts')).draw(says, photo, photos)); last = mine.catch(() => undefined); return mine
    })()
    kept.set(key, made); made.catch(() => kept.delete(key)); if (kept.size > AT_HAND) kept.delete(kept.keys().next().value!)
    return made
  }
}
