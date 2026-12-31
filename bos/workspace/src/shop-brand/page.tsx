// origin: siso build. The brand's shop as the server gives it out: its first page and the page of each thing. The goods, the basket, the way to the end, the
// search and the lists are those of the big shop (`../page.tsx`); a house only chooses which of the two stands at the front.
import { renderToStaticMarkup } from 'react-dom/server.edge'
import type { Lang } from '../base/model.ts'
import { countOf, MOST_LINES, readCart } from '../shop/lib/cart.ts'
import { href, shop } from '../shop/lib/now.ts'
import { giftWords } from '../shop/gift.ts'
import { frontIn } from '../shop/perks.ts'
import { crumbsLd, lineOf, productLd, siteLd } from '../shop/lib/seo.ts'
import { productHref } from '../shop/lib/shell.ts'
import type { Sheet, Turned } from '../shop/page.tsx'
import { askHref } from '../shop/ui/ask/ask-page.tsx'
import { BrandShop } from './brand.tsx'
import { drawn, sayOf, shotsTo, type Front } from './front.ts'
import { chosen, dressed } from './good.ts'
import { Count, Note, Went } from './parts/frame.tsx'
import { onOf, ShopHere, type Shop } from './shop.ts'
import { fill, WORDS } from './words.ts'

const NAMES: Record<Lang, string> = { en: 'English', vi: 'Tiếng Việt' }
/** The brand's front, if the house chose it, with what this shop can keep of it. A mailing list it cannot, so there is none. */
export const frontOf = (): Front | undefined => frontIn(shop().set)
/** Somebody has still to say how old they are. */
export const asksAge = (): number | undefined => { const age = frontOf()?.gate?.age; return age && (shop().old ?? 0) < age ? age : undefined }
const goodsHere = () => { const { goods, pic, shot } = shop(); return dressed(goods, (ref, alt) => { const one = shot?.(ref), src = one?.src ?? pic(ref); return src ? { ...one, src, alt } : undefined }) }

export function shopOf(lang: Lang, front: Front, still: Partial<NonNullable<Shop['still']>> = {}): Shop {
  const { goods, house, langs, cart, path, pic, shot, purse } = shop(), home = href(lang), range = drawn(front, 'home').find((one) => one.kind === 'range')
  return { front: shotsTo(front, pic, shot), goods: goodsHere(), lang, currency: house.currency, inside: countOf(cart), ...(purse?.card ? { card: purse.card } : {}), still: { said: {}, here: home, ...(asksAge() ? { gate: 'asks' as const } : {}), ...(purse?.game ? { game: purse.game } : {}), ...still },
    to: { home, ...(shop().set.giftQuotes ? { quote: { title: giftWords[lang].title, link: (id?: string) => {
      const model = id && goods.of.get(id)?.slug
      return href(lang, 'quote') + (model ? '?mau=' + encodeURIComponent(model) : '')
    } } } : {}), good: (one) => productHref(lang, goods.of.get(one.id)!), basket: href(lang, 'cart'), all: range ? `${home}#${range.id}` : href(lang, 'collections/all'), shelf: href(lang, 'collections/all'), ...(shop().set.ask ? { ask: (of?: string) => askHref(lang, of) } : {}) },
    post: { basket: href(lang, 'cart'), ...(front.plan?.game ? { play: href(lang, 'play') } : {}), age: href(lang, 'age') }, langs: langs.filter((one) => one !== lang).map((one) => ({ lang: one, name: NAMES[one], to: href(one, path) })) }
}
/** The page an address means, if it is one of the brand's own. */
export function brandSheet(lang: Lang, parts: string[], q: URLSearchParams, at: string): Sheet | Turned | undefined {
  const front = frontOf(), { goods, house } = shop(), [what, slug, id = ''] = parts; if (!front) return undefined
  const door = asksAge() && q.get('old') === 'no' ? { gate: 'young' as const } : {}
  // Which places of a bundle are taken stands in the address, so it can be filled without a script and sent to somebody.
  const built = Object.fromEntries([...front.home, ...front.item].flatMap((one) => { const [aim = '', weeks = '', has = ''] = (one.kind === 'bundle' ? q.get(`build.${one.id}`) ?? '' : '').split('!'); return aim ? [[one.id, { aim: Math.max(0, Math.floor(Number(aim)) || 0), weeks: Math.max(0, Math.floor(Number(weeks)) || 0), has: readCart(has).flatMap((each) => Array.from({ length: each.qty }, () => each.id)) }]] : [] }))
  if (!parts.length) {
    const said = Object.fromEntries((front.ask ?? []).flatMap((one) => { const got = q.get(`ask.${one.id}`); return got && one.answers.some((each) => each.id === got) ? [[one.id, got]] : [] })), first = drawn(front, 'home').find((one) => one.kind === 'hero')
    return { status: 200, title: house.name, about: sayOf(first?.say, lang).replaceAll('*', '').trim() || undefined, path: href(lang), whole: true, cover: first?.shot?.src, ld: [siteLd(at, lang)], main: () => <BrandShop shop={shopOf(lang, front, { said, built, ...door })} /> }
  }
  if (what !== 'products' || parts.length !== 3) return undefined
  const p = goods.of.get(id) ?? goods.byId.get(id), pick = q.get('v') ?? (p && p.id !== id ? id : null); if (!p) return undefined
  if (slug !== p.slug) return { to: productHref(lang, p, pick ?? undefined), status: 301 }
  return { status: 200, title: p.name, about: lineOf(p.words) || p.name, path: productHref(lang, p), whole: true, cover: p.photos[0], ld: [productLd(at, lang, p, false), crumbsLd(at, [{ name: house.name, href: href(lang) }, { name: p.name, href: '' }])], main: () => <BrandShop item={p.id} shop={shopOf(lang, front, { ...(pick ? { pick } : {}), built, here: productHref(lang, p), ...door })} /> }
}
/** Which rows a form means: one, all of a set at once, or the one that was chosen column by column. */
export function asked(form: URLSearchParams): { id: string; qty: number }[] {
  const many = (said: string | undefined) => (said === undefined ? 1 : Math.max(0, Math.floor(Number(said)) || 0)), adds = form.getAll('add'), each = form.getAll('qty'), one = Math.max(1, many(each[0]))
  // Either each thing says how many of it, or one number holds for all of them.
  const good = form.has('of') && goodsHere().find((its) => its.id === form.get('of')); if (!good) { const own = each.length > 1 && each.length === adds.length; return [...new Set(adds)].slice(0, MOST_LINES).map((id) => ({ id, qty: own ? many(each[adds.indexOf(id)]) : one })).filter((its) => its.qty > 0) }
  return [{ qty: one, id: chosen(good, Object.fromEntries([...form].flatMap(([name, value]) => (name.startsWith('choice:') ? [[name.slice(7), value]] : []))))?.id ?? '' }]
}
/** After something went in: the count, what it was, and what did not work. */
export function brandParts(lang: Lang, went: string[], note: string): string {
  const front = frontOf()!, on = onOf(shopOf(lang, front, { went, note }))
  return renderToStaticMarkup(<ShopHere value={on}>{went.length ? <i data-went={on.inside} hidden /> : null}<Count /><Went /><Note /></ShopHere>)
}
export const ageNote = (lang: Lang): string => fill(WORDS[lang].ageSay, { n: asksAge() ?? 18 })
