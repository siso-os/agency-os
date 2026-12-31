// origin: siso build. The front of the shop on the web, for an agent: which one stands there, its words and its sections. All of it is a draft
// a person looks at; only putting it live asks, and that is one press for them too.
import { lookFor } from '@siso-blocks/bos'
import type { Box } from '../base/box.ts'
import type { Lang, Site } from '../base/model.ts'
import { fold } from '../base/words.ts'
import { FIRST_DEAL, firstPlan } from '../shop-brand/begin.ts'
import { ABOUT, change, KINDS, lacks, move, put, reword, sayOf, turn, type Front, type Section } from '../shop-brand/front.ts'
import { LOOKS, type LookId } from '../shop-brand/looks.ts'
import { homeOf, wordsWith } from '../shop-desk/edit.ts'
import { firstFront } from '../shop-desk/first.ts'
import { differs, goLive, isDraft, liveOf, nameOf, PART, work, wornNow, wornPart } from '../shop-desk/worn.ts'
import { goodsIn } from '../shop/goods.ts'
import { HOME, type HomePart, type Worn } from '../shop/settings.ts'
import { draftOf } from '../outside/sites.ts'
import { another, shelvesIn } from '../shop-desk/which.ts'
import { faceOf, mainShop, pathOf, shopsOf } from '../shop/shops.ts'
import { Wrong } from './names.ts'

type Given = Record<string, unknown>
const text = (value: unknown) => String(value ?? '').trim(), BIG = 'big shop'
/** What this shop cannot keep is not offered (see the page "Shop"). */
const NEVER = ['play', 'letter']
const own = (shop: Worn): Front | undefined => (shop.brand?.on ? shop.brand.front : undefined)

/** As it is worked on: which front, its sections, and what is not live yet. */
export function tellFront(box: Box, site: Site, lang: Lang): string {
  const now = wornNow(site), front = own(now.shop), waits = isDraft(site) ? differs(liveOf(site), now, lang) : []
  const parts = front ? front.home.map((one) => `${one.id} ${one.on ? 'on' : 'off'}: ${sayOf(one.title, lang).replace(/\n/g, ' ') || ABOUT[one.kind].name[lang]}${lacks(front, one) ? ` (not shown: no ${lacks(front, one)})` : ''}`) : homeOf(now.shop).map((one) => `${one.id} ${one.off ? 'off' : 'on'}: ${PART[one.id][lang]}`)
  return [`${site.shop?.slug ? `The shop “${site.shop.name}”` : 'The shop'} is ${site.on ? 'open' : 'shut'}. Front: ${nameOf(now, lang)}.`, ...parts, waits.length ? `Draft, not live: ${waits.join('; ')}. A person puts it live on the page Shop, or say open: true and it is asked.` : 'All of it is live.'].join('\n')
}
/** A further shop from the same goods and stock. It is shut until a person opens it. */
function makeShop(box: Box, given: Given): string {
  const name = text(given.another).slice(0, 60), all = shelvesIn(box); if (!name) throw new Wrong('What is the shop called?')
  if (shopsOf(box).some((one) => fold(one.shop?.name ?? '') === fold(name))) throw new Wrong(`There is a shop “${name}” already: page: "${name}" works on it.`)
  const only = [given.sells ?? []].flat().map((said) => { const shelf = all.find((one) => fold(one.name) === fold(text(said)) || fold(`${one.of}: ${one.name}`) === fold(text(said))); if (!shelf) throw new Wrong(`There is no shelf “${text(said)}”. There are ${all.map((one) => one.name).join(', ')}.`); return shelf.id })
  const site = another(box, { name, only }); return `Made. It stands at ${pathOf(site)}/ and is shut. page: "${name}" works on it; a person opens it and gives it an address of its own on the page Shop.`
}
/** Changes the draft, or asks to put it live. */
export function shopFront(box: Box, given: Given, further?: Site): string {
  if (given.another !== undefined) return makeShop(box, given)
  const house = box.one('house', 'house')!, lang: Lang = given.lang === 'vi' || given.lang === 'en' ? given.lang : house.lang, had = further ?? mainShop(box), site = had ?? draftOf(box, 'shop')
  const asks = ['look', 'title', 'line', 'section', 'on', 'order'].some((key) => given[key] !== undefined)
  if (!asks && typeof given.open !== 'boolean') return tellFront(box, site, lang)
  if (!had) box.put('site', site)
  if (asks) work(box, site.id, (now) => {
    let { shop } = now, more = { ...(now.look ? { look: now.look } : {}), ...(now.mode ? { mode: now.mode } : {}) }
    if (given.look !== undefined) {
      const look = fold(text(given.look)), front = own(shop)
      if (look in LOOKS) shop = wornPart(shop, { brand: { on: true, front: shop.brand ? { ...shop.brand.front, look: look as LookId } : firstFront(look as LookId, faceOf(house, site.shop), { ...site.shop, ...shop }, goodsIn(box, site.shop)) } })
      else if (look === BIG) shop = wornPart(shop, { brand: shop.brand ? { ...shop.brand, on: false } : undefined })
      else if (front && /^#[0-9a-f]{6}$/.test(look)) shop = wornPart(shop, { brand: { on: true, front: { ...front, accent: look } } })
      else if (!front && lookFor(text(given.look))) more = { ...more, look: text(given.look) }
      else throw new Wrong(`look is ${Object.keys(LOOKS).join(', ')}, ${BIG}, or a colour as #e4572e.`)
    }
    const front = own(shop), name = fold(text(given.section)), title = given.title === undefined ? undefined : text(given.title), line = given.line === undefined ? undefined : text(given.line)
    if (front) return { ...more, shop: wornPart(shop, { brand: { on: true, front: inFront(front, name, { lang, title, line, on: given.on, place: given.order }, house.currency) } }) }
    if (title !== undefined) shop = wornPart(shop, { title: wordsWith(shop.title, lang, title) })
    if (line !== undefined) shop = wornPart(shop, { line: wordsWith(shop.line, lang, line) })
    if (name) {
      const id = HOME.find((one) => one === name || fold(PART[one].en) === name || fold(PART[one].vi) === name); if (!id) throw new Wrong(`section is one of ${HOME.join(', ')}.`)
      const list = homeOf(shop), one = list.find((each) => each.id === id)!, now_ = typeof given.on === 'boolean' ? { id, ...(given.on ? {} : { off: true }) } : one, at = placeIn(given.order, list.length)
      shop = wornPart(shop, { home: at === undefined ? list.map((each) => (each === one ? now_ : each)) : list.filter((each) => each !== one).toSpliced(at, 0, now_ as { id: HomePart }) })
    }
    return { ...more, shop }
  })
  if (typeof given.open === 'boolean') { goLive(box, site.id); box.patch('site', site.id, { on: given.open }) }
  return `${given.open === true ? 'Live now.' : given.open === false ? 'Shut.' : 'Written as a draft.'}\n${tellFront(box, box.one('site', site.id)!, lang)}`
}
const placeIn = (value: unknown, most: number): number | undefined => { if (value === undefined) return undefined; const n = Number(value); if (!Number.isInteger(n) || n < 1) throw new Wrong('order counts from 1, the top.'); return Math.min(n, most) - 1 }
interface Edit { lang: Lang; title?: string; line?: string; on: unknown; place: unknown }
function inFront(front: Front, name: string, { lang, title, line, on, place }: Edit, currency: string): Front {
  if (!name && title === undefined && line === undefined) return front
  const kinds = KINDS.filter((kind) => !NEVER.includes(kind)), called = (one: Section['kind']) => [one, fold(ABOUT[one].name.en), fold(ABOUT[one].name.vi)].includes(name)
  let one = name ? front.home.find((each) => each.id === name) ?? front.home.find((each) => called(each.kind)) : front.home.find((each) => each.kind === 'hero') ?? front.home[0], next = front
  if (!one) {
    const kind = kinds.find(called); if (!kind) throw new Wrong(`section is one that is there (${front.home.map((each) => each.id).join(', ')}) or a new one: ${kinds.join(', ')}.`)
    one = { id: `${kind}-1`, kind, on: true, title: { ...ABOUT[kind].name } }; next = put(next, 'home', one)
    if (kind === 'bundle' && !next.deal) next = { ...next, deal: FIRST_DEAL }
    if (kind === 'rewards' && !next.plan) next = { ...next, plan: firstPlan(currency) }
  }
  next = change(next, 'home', one.id, { ...(title === undefined ? {} : { title: reword(one.title, lang, title) }), ...(line === undefined ? {} : { say: reword(one.say, lang, line) }) })
  if (typeof on === 'boolean') next = turn(next, 'home', one.id, on)
  const at = placeIn(place, next.home.length); return at === undefined ? next : move(next, 'home', one.id, at)
}
