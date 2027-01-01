// origin: siso build. What a press does to a basket, worked out once: the open shop (`server/shop.ts`) and the one its owner looks at
// (`desk-door.ts`) both ask here. What a browser sends names things and how many, and nothing of it is believed. It runs inside `inShop`.
import { money, stateText, t } from './lib/i18n.ts'
import { acceptShare, byCode, MOST_LINES, mostShown, putIn, readCart, readShare, writeCart } from './lib/cart.ts'
import { shop, type CartLine } from './lib/now.ts'
import { canBuy } from './goods.ts'
import type { Told } from './ui/cart/cart-page.tsx'

/** So many things are remembered of what they put aside, and of what they looked at. */
export const ASIDE = 8

/** Something goes into the basket: from a product, from a card, or a whole room at once. */
export function takeIn(form: URLSearchParams): { cart: CartLine[]; /** What is in it now, to be shown. */ went: string[]; note: string; /** They go on to pay at once. */ straight: boolean } {
  const { goods, lang, cart: had } = shop(), ids = [...new Set(form.getAll('add'))].slice(0, MOST_LINES), [id = ''] = ids, qty = Math.max(1, Math.floor(Number(form.get('qty') ?? 1)) || 1), many = ids.length > 1, went: string[] = []; let cart = had, note = ''
  for (const each of ids.length ? ids : ['']) {
    const put = putIn(cart, goods.of.get(each)?.variants.find((one) => one.id === each), each, many ? 1 : qty); cart = put.cart
    if (!put.why || (many && put.why === 'max')) went.push(each); else note ||= t(lang, put.why === 'max' ? 'noteMax' : put.why === 'full' ? 'noteFull' : 'noteGone', { n: put.most ?? 0 })
  }
  return { cart, went: many ? went : [id], note, straight: form.get('go') === 'checkout' && !note }
}

/** What a link of a basket holds, as the things it names stand here now. */
export function looksAt(form: URLSearchParams): { id: string; sku: string; label: string; ok: boolean; max: number }[] {
  const { goods, lang } = shop(), codes = byCode()
  return [...new Set(form.getAll('sku'))].slice(0, MOST_LINES).flatMap((sku) => {
    const v = codes.get(sku), product = v && goods.of.get(v.id)
    if (!v || !product || readShare('#gio=' + sku)[0]?.sku !== sku) return []
    const price = v.price === null ? t(lang, 'askPrice') : money(lang, v.price)
    const state = v.supply?.askDays !== undefined ? t(lang, 'checkStock') : stateText(lang, v.state)
    return [{ id: v.id, sku, label: [product.name, v.label, price, state].filter(Boolean).join(' · '), ok: canBuy(v), max: mostShown(v) }]
  })
}

/** Something changes in the basket: more or fewer of a thing, out of it, aside for later, or back again. */
export function changeIn(form: URLSearchParams): { cart: CartLine[]; later: CartLine[]; told: Told; /** They want it again every so many weeks, or something for their points. */ will: { again?: string; gift?: string } } {
  const { goods, lang, cart: had, later: kept } = shop(), what = form.get('do'), id = form.get('id') ?? '', product = goods.of.get(id), found = product?.variants.find((one) => one.id === id), was = had.find((one) => one.id === id), aside = kept.find((one) => one.id === id), without = (all: CartLine[]) => all.filter((one) => one.id !== id)
  const name = product ? [product.name, found?.label].filter(Boolean).join(', ') : '', many = Math.floor(Number(form.get('qty'))) || 1; let cart = had, later = kept; const told: Told = {}, will: { again?: string; gift?: string } = {}
  const put = (n: number, exact = false) => { const got = putIn(had, found, id, n, exact); cart = got.cart; if (got.why) told.note = t(lang, got.why === 'max' ? 'noteMax' : got.why === 'full' ? 'noteFull' : 'noteGone', { n: got.most ?? 0 }); return !got.why || got.why === 'max' }
  if (what === 'merge' || what === 'replace' || what === 'restore') {
    if (form.get('previous') !== writeCart(had)) told.note = t(lang, 'cartChanged')
    else if (what === 'restore') cart = readCart(form.get('restore'))
    else {
      const got = acceptShare(form, had, what === 'replace')
      if (got.why) told.note = t(lang, got.why === 'max' ? 'noteMax' : got.why === 'full' ? 'noteFull' : 'cannotShare', { n: got.most ?? 0 })
      else { told.previous = writeCart(had); cart = got.cart }
    }
  }
  else if (what === 'again') will.again = String(Number(form.get('weeks')) || '')
  else if (what === 'gift') will.gift = /^[\w-]{1,64}$/.test(form.get('gift') ?? '') ? form.get('gift')! : ''
  else if (what === 'less' && was && was.qty > 1) put(was.qty - 1, true)
  else if (what === 'more' && was) put(1)
  else if (what === 'most' && was && found) { cart = putIn(had, found, id, was.qty, true).cart }
  else if ((what === 'drop' || what === 'less') && was) { cart = without(had); if (name) told.went = { ...was, name } }
  else if (what === 'later' && was) { cart = without(had); later = [was, ...without(kept)].slice(0, ASIDE); told.went = { ...was, name }; told.later = true }
  else if (what === 'back' && aside) { if (put(aside.qty)) later = without(kept) }
  else if (what === 'forget') later = without(kept)
  else if (what === 'undo' && !was) { put(many, true); if (form.get('from') === 'later') later = without(kept) }
  return { cart, later, told, will }
}
