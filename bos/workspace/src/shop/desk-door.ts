// origin: siso build. What the shop answers to whoever looks at it in here: the same pages and the same baskets as its open door gives
// (`server/shop.ts`), drawn from what stands in the workspace this moment. What they put in the basket stays with this look and nobody hears of it.
// Only a workspace without a server takes an order or a question: there it is an example, and both arrive where they would.
import type { Box } from '../base/box.ts'
import type { House, Lang, Site } from '../base/model.ts'
import { addressOk, ask, EMAIL, theirs } from '../booking/book.ts'
import { dayIn } from '../calendar/times.ts'
import { newKey } from '../doors/keys.ts'
import { putDown } from '../goods/back.ts'
import { applyPromo } from '../goods-prices/promos.ts'
import { ASIDE, changeIn, takeIn } from './basket-acts.ts'
import type { Goods } from './goods.ts'
import { basketOf, sealOf } from './lib/cart.ts'
import { t } from './lib/i18n.ts'
import { href, inShop, type CartLine, type Shop } from './lib/now.ts'
import { productHref } from './lib/shell.ts'
import { cartParts, checkoutSheet, clothesOf, gone, inner, isTurn, orderFor, paper, putParts, sheetFor, soon, type Sheet } from './page.tsx'
import { lastOf } from './perks.ts'
import { codeOf, dueBy, place, readFilled, validCheckout, wrongIn } from './placing.ts'
import type { Shopfront } from './settings.ts'
import { faceOf } from './shops.ts'
import { shotFrom } from './shots.ts'
import { minor } from '../shop-rules/index.ts'
import { frontOf } from '../shop-brand/page.tsx'
import { boughtWith, ruleOf, saidWith } from '../till/along.ts'

export const BASE = '/s'
/** What they did so far. The open shop keeps it in their own browser. */
export interface Kept { /** Nothing was put in or taken out yet: then the basket is shown with something in it. */ cart?: CartLine[]; later: CartLine[]; seen: string[]; again: string; gift: string }
export const nothingYet = (): Kept => ({ later: [], seen: [], again: '', gift: '' })
export interface Look { box: Box; house: House; site: Site; set: Shopfront; goods: Goods; lang: Lang; langs: Lang[]; pic: (ref: string) => string | undefined; kept: Kept; area: number; /** Where this page comes from: what a shared link of it begins with. */ from: string }
export type Answer = { /** Parts of a page, or a page of its own. */ page: string } | { /** Another page comes: its address. */ to: string } | { /** Only the open shop does this. */ open: true }

export const split = (to: string) => { const [path = '', query = ''] = to.split('?'); return { parts: path.split('/').filter(Boolean).map((one) => { try { return decodeURIComponent(one) } catch { return one } }), q: new URLSearchParams(query) } }
/** An address of the shop, taken apart: which language, and what follows it. */
export function insideOf(address: string, langs: Lang[]): { lang: Lang; to: string } | null {
  if (address !== BASE && !address.startsWith(`${BASE}/`)) return null
  const rest = address.slice(BASE.length + 1), first = /^([a-z]{2})(?=\/|\?|$)\/?/.exec(rest), lang = langs.slice(1).find((one) => one === first?.[1])
  return lang ? { lang, to: rest.slice(first![0].length) } : { lang: langs[0]!, to: rest }
}
/** Nothing leaves a workspace without a server, and nothing comes into one from outside. */
export const isExample = (box: Box): boolean => !box.source.rules

/** Somebody looks at the basket: something stands in it, as it would. */
const sample = ({ products }: Goods): CartLine[] => { const some = products.find((one) => one.state === 'in' && one.photos.length) ?? products.find((one) => one.state !== 'out'); return some ? [{ id: some.variants.find((one) => one.state !== 'out')?.id ?? some.id, qty: 2 }] : [] }
function shopAt({ box, house, site, set, goods, lang, langs, pic, kept, area }: Look, parts: string[]): Shop {
  const cart = kept.cart ?? (['cart', 'checkout'].includes(parts[0] ?? '') ? sample(goods) : []), today = dayIn(Date.now(), house.zone)
  const goes = (id: string) => { const taken = new Set(goods.byId.get(id)?.variants.map((one) => one.id)); return [...saidWith([...taken].map((one) => box.one('row', one)), taken), ...boughtWith(box.all('order'), taken, ruleOf(house)).map((one) => one.id)] }
  return { house: faceOf(house, set), site, set, goods, lang, langs, base: BASE, path: parts.map(encodeURIComponent).join('/'), pic, shot: (ref) => shotFrom(pic(ref), ref.startsWith('kept:') ? box.one('file', ref.slice(5)) : undefined), goes, cart, old: 999, later: kept.later, seen: kept.seen, again: Number(kept.again) || undefined, gift: kept.gift || undefined, area, now: Date.now(), zone: house.zone, once: newKey(),
    ...(house.promos?.some((one) => !one.offNow) ? { code: (code, lines, taxIn, customer, early) => applyPromo(box, code, { lines, taxIn, customer, early, today }) } : {}) }
}
function sheetAt(look: Look, parts: string[], q: URLSearchParams, now: Shop): { sheet: Sheet; now: Shop } | { to: string } {
  const { box, lang, house } = look
  if (parts.length === 1 && parts[0] === 'checkout') return { now, sheet: inShop(now, () => checkoutSheet(lang, { basket: basketOf(), filled: readFilled(new URLSearchParams()) })) }
  if (parts.length === 2 && parts[0] === 'orders') {
    const order = box.all('order').find((one) => one.placed && one.web?.key === parts[1]); if (!order) return { now, sheet: inShop(now, () => gone(lang)) }
    const told = { ...now, told: { last: lastOf(box, order) } }; return { now: told, sheet: inShop(told, () => orderFor(lang, box, order, dayIn(Date.now(), house.zone))) }
  }
  const got = inShop(now, () => sheetFor(lang, parts, q, look.from)); return isTurn(got) ? { to: got.to } : { now, sheet: got }
}
/** A whole page, and what it wears. */
export function pageOf(look: Look, to: string): { text: string; clothes: ReturnType<typeof clothesOf> } {
  const { parts, q } = split(to), now = shopAt(look, parts), got = sheetAt(look, parts, q, now); if ('to' in got) return pageOf(look, insideOf(got.to, look.langs)?.to ?? '')
  const page = inShop(got.now, () => ({ clothes: clothesOf(got.sheet), text: paper(look.lang, got.sheet, { at: look.from, css: [], js: '' }) }))
  const seen = parts[0] === 'products' && got.sheet.status === 200 ? look.goods.of.get(parts[2] ?? '')?.id : undefined; if (seen) look.kept.seen = [seen, ...look.kept.seen.filter((one) => one !== seen)].slice(0, ASIDE)
  return page
}
/** The parts of a page that changed, for a page that stands already. */
export function partsOf(look: Look, to: string): string {
  const { parts, q } = split(to), now = shopAt(look, parts); if (parts[0] === 'search' && q.get('soon') === '1') return inShop(now, () => soon(look.lang, q.get('q') ?? ''))
  const got = sheetAt(look, parts, q, now); return 'to' in got ? '' : inShop(got.now, () => inner(look.lang, got.sheet))
}
/** What they sent: into the basket, the checkout, a question. `came` hears what arrived in the workspace. */
export function sent(look: Look, to: string, form: URLSearchParams, came?: (is: { order?: string; thread?: string }) => void): Answer {
  const { parts } = split(to), { kept, lang, box, site } = look, [first] = parts, now = () => shopAt(look, parts), at = (path: string) => inShop(now(), () => href(lang, path)); if (parts.length !== 1) return { open: true }
  if (first === 'cart') {
    if (form.get('do') === 'inspect' || inShop(now(), frontOf)) return { open: true }
    if (!form.has('do')) { const got = inShop({ ...now(), cart: kept.cart ?? [] }, () => takeIn(form)); kept.cart = got.cart; return got.straight ? { to: at('checkout') } : { page: inShop(now(), () => putParts(lang, got.went, got.note)) } }
    const got = inShop(now(), () => changeIn(form)); Object.assign(kept, { cart: got.cart, later: got.later }, got.will); return { page: inShop(now(), () => cartParts(lang, got.told)) }
  }
  if (first === 'checkout' && !look.set.rings) return pays(look, form, at, came)
  if (first === 'ask' && look.set.ask && isExample(box)) {
    const cut = (name: string, most: number) => (form.get(name) ?? '').replace(/\s+/g, ' ').trim().slice(0, most), q = cut('q', 400), reach = cut('reach', 120), of = look.goods.of.get(form.get('of') ?? '') ?? look.goods.byId.get(form.get('of') ?? ''), right = addressOk(reach) || EMAIL.test(reach)
    if (q && right) { const who = { name: cut('name', 80) || reach, ...(EMAIL.test(reach) ? { email: reach } : { phone: reach }) }; ask(box, who, of ? `${of.name}: ${q}` : q, site); came?.({ thread: theirs(box, who)?.id ?? '' }) }
    return { page: partsOf(look, `ask?${new URLSearchParams({ ...(of ? { of: of.id } : {}), q, ...(q ? { sent: right ? 'yes' : 'reach' } : {}) })}`) }
  }
  if (first === 'back' && look.set.back && isExample(box)) {
    const id = form.get('id') ?? '', product = look.goods.of.get(id), reach = (form.get('reach') ?? '').trim(), right = (addressOk(reach) || EMAIL.test(reach)) && form.get('yes') === '1'; if (!product) return { open: true }
    if (right) putDown(box, { thing: id, ...(EMAIL.test(reach) ? { email: reach } : { phone: reach }), from: 'web', lang, yes: true, by: box.one('person', site.by) ? site.by : box.me })
    const page = inShop(now(), () => productHref(lang, product, id)); return { to: `${page}${page.includes('?') ? '&' : '?'}back=${right ? 'yes' : 'reach'}#back` }
  }
  return { open: true }
}
/** The checkout, one step after the other. Only the last one writes something down. */
function pays(look: Look, form: URLSearchParams, at: (path: string) => string, came?: (is: { order?: string }) => void): Answer {
  const { lang, box, site, house, kept } = look, what = form.get('do') ?? 'review', now = () => shopAt(look, ['checkout'])
  const show = (more: Partial<Parameters<typeof checkoutSheet>[1]>): Answer => { const basket = inShop(now(), basketOf); return basket.ready ? { page: inShop(now(), () => inner(lang, checkoutSheet(lang, { basket, filled: readFilled(form), ...more }))) } : { to: at('cart') } }
  if (what === 'look') return show({})
  if (what.startsWith('edit')) return show({ at: what.slice(5) })
  const wrong = inShop(now(), () => { const filled = readFilled(form), off = codeOf(basketOf(), filled); return [...wrongIn(filled), ...(off && !off.ok ? ['promo' as const] : [])] })
  if (wrong.length) return show({ wrong })
  if (what !== 'place') return show({ review: true })
  if (!isExample(box)) return { open: true }
  const order = inShop(now(), () => { const basket = basketOf(), filled = readFilled(form), due = dueBy(basket, filled); return basket.ready && validCheckout(due, filled.pay, house.currency, Date.now(), house.zone) && String(minor(BigInt(due.all))) === filled.seen && sealOf() === filled.goods ? place(box, site, basket, filled, lang) : undefined })
  if (!order) return show({ review: true, told: inShop(now(), () => t(lang, 'changed')) })
  Object.assign(kept, { cart: [], again: '', gift: '' }); came?.({ order: order.id }); return { to: `${at(`orders/${order.web!.key}`)}#new` }
}
