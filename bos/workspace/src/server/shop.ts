// origin: siso build. The door of the shop on the web (`shop/page.tsx`). Nobody signs in; what a page says is what the store says at that
// moment. What a browser sends is never trusted: it names things and how many, and everything else is worked out here again.
/// <reference path="../base/raw.d.ts" />
import tokens from '@siso-blocks/ui/tokens/default.css?raw'
import looks from '@siso-blocks/bos/looks.css?raw'
import { isOwnDrawing } from '../base/cover.ts'
import type { Box } from '../base/box.ts'
import type { Lang, Site } from '../base/model.ts'
import { spoken } from '../base/spoken.ts'
import { MOST_TROUBLE, trouble } from '../outside/trouble.ts'
import { slowed } from '../wires/web.ts'
import { newKey } from '../doors/keys.ts'
import { ageNote, asked, asksAge, brandParts, frontOf } from '../shop-brand/page.tsx'
import { shotsOf } from '../shop-brand/front.ts'
import { brandLive } from '../shop-brand/live.ts'
import brandCss from '../shop-brand/brand.css?inline'
import tellCss from '../shop-brand/tell.css?inline'
import itemCss from '../shop-brand/item.css?inline'
import { change as changeAgain } from '../shop/again.ts'
import { LIST_FOR } from '../supply/theirs.ts'
import { canBuy, goodsIn, type Goods } from '../shop/goods.ts'
import { foundIn, shotsOfFound, type Found } from '../shop/found.ts'
import { plain } from '../found/plain.ts'
import { cardName, readName } from '../found/pages.ts'
import type { Photos } from '../found/open.ts'
import { cardFor, openCards, ours as weOpen } from '../found/shared.ts'
import proseCss from '../docs/sheet.css?raw'
import { dayIn } from '../calendar/times.ts'
import { nextTurn } from '../goods-prices/deals.ts'
import { cartLive } from '../shop/cart-live.ts'
import { cutLive, cutOut } from '../shop/cut-live.ts'
import { gameLive } from '../shop/game-live.ts'
import { fitMoneyRow, pictureFileName, pictureLive, placePieces, wrapLines } from '../shop/picture.ts'
import { acceptShare, byCode, readShare, basketOf, mostShown, MOST_LINES, putIn, readCart, sealOf, writeCart } from '../shop/lib/cart.ts'
import { money, stateText, t } from '../shop/lib/i18n.ts'
import { productHref } from '../shop/lib/shell.ts'
import { putDown } from '../goods/back.ts'
import { addressOk, ask as askPerson, EMAIL, theirs } from '../booking/book.ts'
import { boughtWith, ruleOf, saidWith } from '../till/along.ts'
import { askHref, href, inShop, shop as shopNow, type CartLine, type Shop } from '../shop/lib/now.ts'
import { feed, sitemap } from '../shop/lib/seo.ts'
import { checkGiftFile, giftWords, MAX_GIFT_FILE } from '../shop/gift.ts'
import { giftLive } from '../shop/gift-live.ts'
import { receiveGift, saveGift } from './shop-gift.ts'
import { live } from '../shop/live.ts'
import { cartParts, checkoutSheet, clothesOf, gone, inner, isTurn, orderSheet, paper, putParts, sheetFor, soon } from '../shop/page.tsx'
import type { Sheet } from '../shop/page.tsx'
import type { Told } from '../shop/ui/cart/cart-page.tsx'
import { bringsOf, playJars, purseIn, frontIn, isGame, hasOrders, lastOf } from '../shop/perks.ts'
import { MOST_AREAS, readShop, regionalShop } from '../shop/settings.ts'
import { faceOf, mainShop } from '../shop/shops.ts'
import sheetCss from '../shop/sheet.css?raw'
import { dueNow, worthOf } from '../order-rules/api.ts'
import { tillOf } from '../order-rules/pay.ts'
import { codeOf, dueBy, FIELDS, place, readFilled, validCheckout, wrongIn } from '../shop/placing.ts'
import { minor } from '../shop-rules/index.ts'
import { applyPromo } from '../goods-prices/promos.ts'
import { firmOf, lacks } from '../trade/terms.ts'
import { isIn } from '../trade/mine.ts'
import { atPrices, theirGoods } from '../trade/web.ts'
import type { PromoResult } from '../goods-prices/promos.ts'
import type { Latch } from './latch.ts'
import { limits } from './limits.ts'
import { answered, keepAnswer, ONCE } from './once.ts'
import { DATA, houseAt, nameFor } from './outside.ts'
import { cameBy, remembers } from '../came/door.ts'
import type { Keep, Run } from './sql.ts'
import type { StripeDoor } from './stripe.ts'
import { file, type Pictures } from './web.ts'
import { openPost, readAddress, type Reach } from './reach.ts'
import { linesOf, openWebhookDesk, StorefrontWebhookError, type InboundWebhookEvent, type Linked, type Storefront } from '../storefront-webhooks/index.ts'
import { isOwner } from '../base/line.ts'
import { said as saidIn, talkOf, tell } from '../booking/book.ts'
import { bring } from '../order-rules/acts.ts'
import { openThin } from './thin.ts'
import { narrows, shotFrom, WIDTHS } from '../shop/shots.ts'

const SEEN = 8, MINUTE = 60_000, HOUR = 60 * MINUTE, YEAR = 31_536_000, WORDS = 64 * 1024, /** Another shop sends all it knows about an order. */ THEIR_WORDS = 1024 * 1024, PICTURE = /^image\/(png|jpeg|gif|webp|avif)$/
/** A page of the shop loads its own two files, pictures and letters, and nothing from anywhere else. */
const RULES = "default-src 'none'; img-src 'self' https: data: blob:; font-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'self'"
const PAGE = { 'cache-control': 'private, no-cache', 'referrer-policy': 'strict-origin-when-cross-origin', 'x-content-type-options': 'nosniff', 'x-frame-options': 'SAMEORIGIN', 'content-security-policy': RULES }
const KEPT = { 'cache-control': `public, max-age=${YEAR}, immutable`, 'x-content-type-options': 'nosniff' }
interface Side { keep: Keep; box: Box; inTurn: <T>(run: () => Promise<T>) => Promise<T>; beside: (also?: (run: Run) => void) => void; body: (request: Request, most: number) => Promise<Uint8Array<ArrayBuffer> | null>; ours: (request: Request) => boolean; pictures?: Pictures; fonts?: string; address?: string; /** Who of the house asks, if anybody. */ staff?: (request: Request) => Promise<string | null>; latch?: Pick<Latch, 'who'>; /** Fetches a photo that is kept somewhere else. */ reach?: Reach; /** Opens photos and writes pictures. Left out: a shared page has its plain photo. */ photos?: Photos | undefined; stripe?: StripeDoor; /** Another shop that seals its orders in its own way, by its name here (`own/sdk.ts`). */ storefront?: (name: string) => Storefront | undefined; /** Where somebody who orders can ask for our letters too (`news/door.ts`), while mail leaves this house. */ news?: { goes: () => boolean; join: (one: { mail: string; name: string; lang: Lang; how: 'order' }) => Promise<unknown> } }

const HOOK_STATUS: Partial<Record<StorefrontWebhookError['code'], number>> = { WEBHOOK_SIGNATURE_INVALID: 401, WEBHOOK_SIGNATURE_MALFORMED: 401, WEBHOOK_TIMESTAMP_EXPIRED: 401, WEBHOOK_TIMESTAMP_FUTURE: 401, WEBHOOK_PAYLOAD_CONFLICT: 409 }
const hookSays = (status: number, said: object) => Response.json(said, { status, headers: { 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff' } })
const cookie = (request: Request, name: string) => new RegExp(`(?:^|;\\s*)${name}=([\\w.~-]*)`).exec(request.headers.get('cookie') ?? '')?.[1]

/** What a page of the shop wears, by its address, and which of it a page takes. */
interface Clothes { texts: Map<string, string>; files: (sheet: Sheet) => { css: string[]; js: string } }
/** A shop that cannot send mail asks nobody for an address to send it to. */
const withoutNews = ({ news: _, ...found }: Found): Found => found
interface Stood { goods: Goods; found: Found; refs: Map<string, string>; /** A price for some days begins or ends then. */ till: number }
/** What lies beside the pages: it is there at either address. */
const AROUND = new Set(['a', 'i', 'share'])

export function openShop({ keep, box, inTurn, beside, body, ours, pictures = async () => null, fonts = '', address, staff = async () => null, latch, reach, photos, stripe, news, storefront }: Side) {
  // A brand's front brings its own clothes, and a little more of the script. The script knows where its shop begins, so each beginning has one.
  const css = `${fonts}${tokens}${looks}${sheetCss}`, ownCss = `${fonts}body{margin:0}${brandCss}${tellCss}${itemCss}`, worn = new Map<string, Clothes>()
  function clothesAt(base: string): Clothes {
    const had = worn.get(base); if (had) return had
    const js = `${spoken(trouble)}('/in/trouble',${MOST_TROUBLE});${spoken(live)}(${JSON.stringify(base)});${spoken(cutLive)}(${spoken(cutOut)});${spoken(gameLive)}();${spoken(pictureLive)}(${spoken(placePieces)},${spoken(wrapLines)},${spoken(fitMoneyRow)},${spoken(pictureFileName)})`, ownJs = `${js};${spoken(brandLive)}()`, put = (text: string, kind: 'css' | 'js') => `${base}/a/${nameFor(text)}.${kind}`
    const cartScript = `;${spoken(cartLive)}(${spoken(readShare)})`, cartUrl = put(js + cartScript, 'js'), ownCart = put(ownJs + cartScript, 'js')
    const giftScript = `;${spoken(giftLive)}(${spoken(checkGiftFile)},${MAX_GIFT_FILE})`, giftUrl = put(js + giftScript, 'js'), ownGift = put(ownJs + giftScript, 'js')
    const names = { css: put(css, 'css'), js: put(js, 'js') }, brand = { css: put(ownCss, 'css'), js: put(ownJs, 'js') }, prose = put(proseCss, 'css')
    const made: Clothes = { texts: new Map([[cartUrl, js + cartScript], [ownCart, ownJs + cartScript], [giftUrl, js + giftScript], [ownGift, ownJs + giftScript], [names.css, css], [names.js, js], [brand.css, ownCss], [brand.js, ownJs], [prose, proseCss]]), files: (sheet) => { const of = clothesOf(sheet); return { css: [...(of === 'brand' ? [] : [names.css]), ...(of === 'shop' ? [] : [brand.css]), ...(sheet.prose ? [prose] : [])], js: of === 'shop' ? sheet.cart ? cartUrl : sheet.gift ? giftUrl : names.js : sheet.cart ? ownCart : sheet.gift ? ownGift : brand.js } } }
    worn.set(base, made); return made
  }
  const looking = slowed(600, MINUTE), sending = slowed(120, MINUTE), counted = limits(keep, 'shop'), placing = counted.fair('order', 30, 400, HOUR), waiting = counted.fair('back', 30, 400, HOUR), quoting = counted.fair('gift', 12, 200, HOUR), asking = counted.fair('ask', 12, 200, HOUR)
  // What stands in the shop is worked out once, and again as soon as anything in the store changed.
  const stood = new Map<string, Stood>()
  box.subscribe(() => { stood.clear(); tellSoon() })
  // Other storefronts hear what is left and what it costs, a moment after it changed here.
  const hooks = openWebhookDesk({ keep, post: openPost(), offered: (id) => { const site = box.one('site', id), family = box.one('house', 'house'); if (!site?.on || !family) return undefined
    const { goods } = standingIn(id), { currency } = faceOf(family, regionalShop(site.shop, box.pack)), codes = new Map<string, Goods['products'][number]['variants'][number] | undefined>()
    for (const { variants } of goods.products) for (const one of variants) if (one.code) codes.set(one.code, codes.has(one.code) ? undefined : one)
    return [...codes].flatMap(([sku, one]) => (one ? [{ sku, price: one.price, currency, ...(canBuy(one) ? one.free === undefined ? {} : { free: one.free } : { free: 0 }) }] : [])) } })
  let telling: ReturnType<typeof setTimeout> | undefined, tellAt = 0
  function tellSoon(wait = 1_000) {
    const at = Date.now() + wait; if (telling && tellAt <= at) return
    clearTimeout(telling); tellAt = at; telling = setTimeout(() => { telling = undefined; void tellAll() }, wait); telling.unref?.()
  }
  async function tellAll() {
    try { const next = (await Promise.all((await hooks.sites()).map((id) => hooks.tellOut(id)))).filter((one) => one !== undefined); if (next.length) tellSoon(Math.max(1_000, Math.min(...next) - Date.now())) } catch (error) { /* The business was shut meanwhile: what is in line is told after the next start. */ if ((error as { code?: string }).code !== 'ERR_INVALID_STATE') console.error(error) }
  }
  tellSoon()
  function standingIn(id: string): Stood {
    const had = stood.get(id); if (had && Date.now() < had.till) return had
    const set = readShop(box.one('site', id)?.shop), goods = goodsIn(box, set), found = foundIn(box, goods), shown = [...shotsOfFound(found), ...goods.products.flatMap((one) => one.photos), set.cover, ...(set.scenes ?? []).flatMap((one) => [one.picture, one.pictureEvening, one.pictureNight]), ...(set.places ?? []).flatMap((one) => [one.picture, one.pictureEvening]), ...Object.values(set.keeper ?? {}), ...(set.brand?.on ? shotsOf(set.brand.front) : [])].filter((one): one is string => !!one)
    const is: Stood = { goods, found, till: nextTurn(box.all('row'), Date.now()), refs: new Map(shown.map((ref) => [nameFor(ref), ref])) }
    if (box.one('house', 'house')?.sellsTheirs) {
      const now = Date.now()
      for (const list of box.all('supply')) if (list.read && list.read + LIST_FOR >= now)
        is.till = Math.min(is.till, list.read + LIST_FOR + 1)
    }
    stood.set(id, is); return is
  }
  const picAt = (base: string) => (ref: string) => (!ref || isOwnDrawing(ref) ? undefined : /^(https:\/\/|\/(?!\/))[^\s"'<>]+$/.test(ref) ? ref : `${base}/i/${nameFor(ref)}`)
  const shot = async (ref: string) => { const own = DATA.exec(ref); return own ? { type: own[1]!, bytes: Uint8Array.from(atob(own[2]!), (each) => each.charCodeAt(0)) } : ref.startsWith('kept:') ? await keep.file(ref.slice(5)) : /^https?:/.test(ref) ? (await reach?.(ref)) ?? null : await pictures(ref) }
  // Only what lies here is made smaller: what is somewhere else, or came with a front, has its own sizes.
  const thin = photos?.fit && openThin(shot, photos.fit), fileAt = (ref: string) => (ref.startsWith('kept:') ? box.one('file', ref.slice(5)) : undefined)
  const cards = photos && openCards(shot, photos), cardIn = (pic: (ref: string) => string | undefined) => (lang: Lang, id: string) => { const card = cards && cardFor(lang, id); return card && weOpen(card.ref, (file) => box.one('file', file)?.type, !!reach) ? { card, name: cardName(lang, id, nameFor(JSON.stringify([1, card.says, card.ref ? pic(card.ref) : '']))) } : undefined }
  const bare = (status: number, headers: Record<string, string> = {}) => new Response(null, { status, headers: { 'cache-control': 'no-store', ...headers } })

  /** Who may send orders in here, and where we tell what is left. For an owner of the house only; for anybody else there is nothing at this address. */
  async function webhookDesk(request: Request, site: string, who: string | null, at: string): Promise<Response> {
    if (!who || !isOwner(box.one('person', who))) return bare(404)
    if (request.method === 'POST') {
      if (!ours(request)) return bare(403)
      const raw = await body(request, 4_000); if (!raw) return bare(413)
      let asked: { do?: unknown; channel?: unknown; url?: unknown }; try { asked = JSON.parse(new TextDecoder().decode(raw)) ?? {} } catch { return bare(400) }
      const id = typeof asked.channel === 'string' ? asked.channel : '', typed = typeof asked.url === 'string' ? asked.url.trim() : undefined, to = typed ? readAddress(typed) : undefined
      if (typed && to?.protocol !== 'https:') return hookSays(422, { error: 'ADDRESS' })
      let secret: string | undefined
      if (asked.do === 'open' || asked.do === 'fresh') { const got = await hooks.open(site, id, { ...(typed === undefined ? {} : { url: to?.href ?? '' }), fresh: asked.do === 'fresh' }); if (typeof got === 'string') return hookSays(422, { error: got === 'name' ? 'NAME' : 'MANY' }); ({ secret } = got) }
      else if (asked.do === 'shut') await hooks.shut(site, id)
      else if (asked.do === 'again') await hooks.again(site, id)
      else return bare(400)
      tellSoon(0)
      return hookSays(200, { at, channels: await hooks.status(site), ...(secret ? { secret } : {}) })
    }
    return hookSays(200, { at, channels: await hooks.status(site) })
  }

  /** `base`: where this shop begins. Nothing: it is at an address of its own. */
  /** What a connector fetched itself comes in by the same door as what was sent here. */
  const fetched = new WeakMap<Request, InboundWebhookEvent>()
  const take = async (name: string, event: InboundWebhookEvent): Promise<Response> => {
    const site = mainShop(box); if (!site) return hookSays(409, { error: 'NO_SHOP' })
    const request = new Request(`http://inside/webhooks/${name}`, { method: 'POST' }); fetched.set(request, event)
    return shop(request, { site, base: '', path: `/webhooks/${name}` }, 'inside')
  }
  return Object.assign(shop, { take })
  async function shop(request: Request, { site: mine, base, path }: { site?: Site; base: string; path: string }, from: string): Promise<Response> {
    if (!['GET', 'HEAD', 'POST'].includes(request.method)) return bare(405, { allow: 'GET, HEAD, POST' })
    const post = request.method === 'POST', url = new URL(request.url), one_ = await staff(request), whom = one_ ? `me ${one_}` : houseAt(from), at = !base && mine?.shop?.host ? `https://${mine.shop.host}` : address?.replace(/\/$/, '') ?? url.origin, { texts, files } = clothesAt(mine ? base : ''), pic = picAt(base), cardAt = cardIn(pic); let parts: string[]
    try { parts = path.split('/').filter(Boolean).map(decodeURIComponent) } catch { return bare(404) }
    // Its files: named after what is in them, so a browser asks for each only once.
    if (parts[0] === 'a' && !post) { const got = mine && texts.get(base + path); return got === undefined ? bare(404) : new Response(got, { headers: { ...KEPT, 'content-type': `text/${path.endsWith('.js') ? 'javascript' : 'css'}; charset=utf-8` } }) }
    const is = mine && box.one('site', mine.id), family = box.one('house', 'house')
    // Another shop goes on selling while our own is shut: what it sold is still ours to deliver.
    const other = post && parts[0] === 'webhooks' && parts.length === 2 && !is?.shop?.slug ? storefront?.(parts[1]!) : undefined
    // What another shop signed is never held back: only what has no seal of theirs counts, once that is known.
    if (!fetched.has(request) && !other && looking(whom)) return bare(429, { 'retry-after': '60' })
    if (!is || (!is.on && !other) || !family) return bare(404)
    if (path === '') return bare(301, { location: `${base}/` })
    if (parts[0] === 'webhooks' && parts.length === 1) return await webhookDesk(request, is.id, one_, `${at}${base}/webhooks/`)
    // It has an address of its own by now: whoever comes by the old one is led there.
    if (base && is.shop?.host && is.shop.hostAt && request.method === 'GET' && !AROUND.has(parts[0] ?? '') && request.headers.get('x-shop') !== '1') return bare(302, { location: `https://${is.shop.host}${path}${url.search}` })
    const site = is, standing = () => standingIn(site.id), pack = box.pack, set = regionalShop(site.shop, pack), house = faceOf(family, set), stands = standing(), { refs } = stands, found: Found = news?.goes() ? stands.found : withoutNews(stands.found), shotAt = (ref: string) => shotFrom(pic(ref), fileAt(ref), thin && ((wide) => `${base}/i/${wide}/${nameFor(ref)}`)), key = cookie(request, 'trade'), said = key && latch ? await latch.who(key) : null, buyer = isIn(box, said ?? undefined) ? said! : undefined
    // Whoever is in on their own page pays what they pay there. The key is asked each time: shut there is shut here.
    const priced = () => { const { goods } = standing(); return buyer ? theirGoods(box, buyer, goods) : goods }, goods = priced()
    if (parts[0] === 'i' && !post) {
      const size = parts.length === 3 ? WIDTHS.find((wide) => String(wide) === parts[1]) : undefined, ref = parts.length === 2 || size ? refs.get(parts.at(-1)!) : undefined
      if (size && ref) {
        const bytes = thin && narrows(fileAt(ref), size) ? await thin(ref, size) : undefined
        return bytes ? new Response(bytes, { headers: { ...KEPT, 'content-type': 'image/jpeg' } }) : bare(302, { location: pic(ref)! })
      }
      const one = ref ? await shot(ref) : null
      if (!one || !PICTURE.test(one.type)) return bare(404)
      const answer = file({ ...one, bytes: plain(one.bytes, one.type) }); answer.headers.set('cache-control', KEPT['cache-control']); return answer
    }
    const langs: Lang[] = set.langs?.length ? set.langs : [house.lang], lang = langs.slice(1).find((one) => one === parts[0]) ?? langs[0]!, rest = lang === langs[0] ? parts : parts.slice(1)
    const kept = readCart(cookie(request, 'later')), saw = (cookie(request, 'seen') ?? '').split('.').filter(Boolean).slice(0, SEEN)
    // Whose rewards card it is, is told by the browser: a long name that stands on an order of theirs. Another name is none.
    const plan = frontIn(set)?.plan, named = cookie(request, 'card') ?? '', known = plan && ONCE.test(named) && hasOrders(box, named) ? named : undefined, purse = plan && known ? purseIn(box, plan, known, house.zone, Date.now()) : undefined, wants = { again: cookie(request, 'again') ?? '', gift: cookie(request, 'gift') ?? '' }, cardOn = (await stripe?.isOn()) ?? false
    const now = (cart: CartLine[], later = kept, { again, gift } = wants): Shop => ({ again: Number(again) || undefined, gift: gift || undefined, purse, ...(buyer ? { buyer, ...(lacks(box, buyer).length ? { firm: firmOf(box.one('buyer', buyer)?.firm ?? {}) } : {}) } : {}), house, site, set, regionalAddresses: pack?.addresses, goods, found, lang, langs, base, goes: goesWith, card: (of, id) => { const { goods: all } = standing(), name = all === shopNow().goods ? cardAt(of, id)?.name : inShop({ ...shopNow(), goods: all }, () => cardAt(of, id)?.name); return name && `${base}/share/${name}` }, old: Number(cookie(request, 'old')) || 0, path: rest.map(encodeURIComponent).join('/'), pic, shot: shotAt, cart, later, seen: saw, area: Math.min(MOST_AREAS - 1, Math.max(0, Math.floor(Number(cookie(request, 'area'))) || 0)), now: Date.now(), zone: house.zone, once: newKey(), cardOn, ...(house.promos?.some((one) => !one.offNow) ? { code: (code, lines, taxIn, customer, early) => applyPromo(box, code, { lines, taxIn, customer, early, today: dayIn(Date.now(), house.zone) }) } : {}) })
    const goesWith = (id: string): string[] => { const taken = new Set(goods.byId.get(id)?.variants.map((one) => one.id)); return [...saidWith([...taken].map((one) => box.one('row', one)), taken), ...boughtWith(box.all('order'), taken, ruleOf(house)).map((one) => one.id)] }
    const chat = await keep.secrets.get('wire/web') !== null
    const had = readCart(cookie(request, 'cart')), small = request.headers.get('x-shop') === '1', page = (text: string, status = 200, keeps: Record<string, string> = {}) => new Response(text, { status, headers: keeping(keeps, { ...PAGE, 'content-type': 'text/html; charset=utf-8', vary: 'x-shop, cookie' }) })
    /** What the browser is to remember of it: nothing but which things, and how many. */
    const keeping = (keeps: Record<string, string>, more: Record<string, string> = {}) => { const headers = new Headers(more); for (const [name, value] of Object.entries(keeps)) headers.append('set-cookie', `${name}=${value}; Path=${base || '/'}; Max-Age=${value ? YEAR : 0}; SameSite=Lax${at.startsWith('https:') ? '; Secure' : ''}`); return headers }
    const turn = (to: string, keeps: Record<string, string> = {}, status = 303) => new Response(null, { status, headers: keeping(keeps, { 'cache-control': 'no-store', [status === 204 ? 'x-to' : 'location']: to }) })
    const whole = (sheet: Sheet, status = sheet.status) => page(small ? inner(lang, sheet) : paper(lang, sheet, { at, chat, ...files(sheet) }), status)
    if (!post && set.giftQuotes && rest.join('/') === 'quote/recipients.csv')
      return new Response(lang === 'vi' ? 'Họ tên,Điện thoại,Địa chỉ,Lời nhắn\r\n' : 'Name,Phone,Address,Message\r\n',
        { headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': 'attachment; filename="recipients.csv"' } })
    // Another storefront sends an order in. It has no cookie and no page of ours: its seal is all that lets it in.
    if (post && parts[0] === 'webhooks' && parts.length === 2) return fromChannel(parts[1]!)
    if (post) {
      if (!ours(request)) return bare(403)
      if (sending(whom)) return inShop(now(had), () => page(putParts(lang, [], t(lang, 'slow')), 429))
      if (rest.length === 1 && rest[0] === 'quote') {
        if (!set.giftQuotes) return bare(404)
        if (inShop(now(had), asksAge)) return bare(403)
        await counted.ready()
        if (quoting(whom, 'all', !!one_)) return bare(429)
        const type = request.headers.get('content-type') ?? ''
        if (!/^multipart\/form-data;/i.test(type)) return bare(415)
        const bytes = await body(request, 2 * MAX_GIFT_FILE + WORDS)
        if (!bytes) return bare(413)
        const form = await new Response(bytes, { headers: { 'content-type': type } }).formData().catch(() => null)
        if (!form) return bare(400)
        const input = await receiveGift(form, house.zone)
        const done = () => turn(inShop(now(had), () => href(lang, 'quote') + '?sent=1'), {}, small ? 204 : 303)
        if (input === 'discard') return done()
        const result = typeof input === 'string' ? input : await inTurn(async () => {
          await box.settled()
          const current = box.one('site', site.id)
          if (!current?.on || !current.shop?.giftQuotes) return 'failed' as const
          return saveGift(input, site.id, lang, priced(), box, keep, beside)
        }).catch(() => 'failed' as const)
        return result === 'sent' ? done() : new Response(small ? result : giftWords[lang][result], { status: result === 'failed' ? 503 : 422, headers: PAGE })
      }
      const bytes = /^application\/x-www-form-urlencoded/.test(request.headers.get('content-type') ?? '') ? await body(request, WORDS) : null
      if (!bytes) return bare(413)
      const form = new URLSearchParams(new TextDecoder().decode(bytes))
      if (rest.length === 1 && rest[0] === 'age') return older(form)
      if (rest.length === 3 && rest[0] === 'orders' && rest[2] === 'pay') {
        const order = orderAt(rest[1]!)
        if (!order || !stripe || !cardOn) return bare(404)
        const returnPath = inShop(now(had), () => href(lang, `orders/${rest[1]!}`))
        const started = await stripe.startCheckout({ kind: 'order', id: order.id, origin: at, returnPath, all: form.get('all') === '1' }).catch(() => null)
        return started ? bare(303, { location: started.url }) : turn(returnPath)
      }
      if (rest.length === 2 && rest[0] === 'orders') return onward(rest[1]!, form.get('do'))
      if (inShop(now(had), asksAge) && !(rest[0] === 'cart' && !form.has('do'))) { const to = inShop(now(had), () => href(lang)); return small ? turn(to, {}, 204) : bare(303, { location: to }) }
      if (rest.length === 1 && rest[0] === 'cart') return form.has('do') ? inShop(now(had), () => change(form)) : inShop(now(had), frontOf) ? takeAll(form) : take(form)
      if (rest.length === 1 && rest[0] === 'checkout' && !set.rings) return checkout(form)
      if (rest.length === 1 && rest[0] === 'back' && set.back) return whenBack(form)
      if (rest.length === 1 && rest[0] === 'ask' && set.ask) return askUs(form)
      if (rest.length === 1 && rest[0] === 'play' && plan?.game) return turnOf(form)
      return bare(404)
    }
    // Whoever reads the web for a search asks for this one first, at an address that is the shop's own.
    if (!base && path === '/robots.txt') return new Response(`User-agent: *\nDisallow: /cart\nDisallow: /checkout\nDisallow: /orders/\nSitemap: ${at}/sitemap.xml\n`, { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=600' } })
    if (rest.length === 1 && rest[0] === 'sitemap.xml') return new Response(inShop(now([]), () => sitemap(at)), { headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=600' } })
    if (rest.length === 1 && rest[0] === 'feed.xml') return new Response(inShop(now([]), () => feed(at)), { headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=600' } })
    // The picture that goes along when a page is shared. An older address gets the one of today, and is asked for again soon.
    if (parts.length === 2 && parts[0] === 'share') {
      const asked = readName(parts[1]!), one = asked && langs.includes(asked.lang) && !inShop(now([]), frontOf) ? inShop({ ...now([]), lang: asked.lang, goods: standing().goods }, () => cardAt(asked.lang, asked.id)) : undefined
      if (!one || !cards) return bare(404)
      const bytes = await cards(one.name, one.card).catch(() => null)
      // It could not be drawn: the photo itself goes along.
      if (!bytes) { const to = one.card.ref && pic(one.card.ref); return to ? bare(302, { location: to }) : bare(404) }
      const answer = file({ type: 'image/jpeg', bytes }); answer.headers.set('cache-control', one.name === cardName(asked!.lang, asked!.id, asked!.mark) ? KEPT['cache-control'] : 'public, max-age=300'); return answer
    }
    if (small && rest[0] === 'search' && url.searchParams.get('soon') === '1') return inShop(now(had), () => page(soon(lang, url.searchParams.get('q') ?? '')))
    if (rest.length === 1 && rest[0] === 'checkout') return inShop(now(had), () => { if (asksAge()) return bare(303, { location: href(lang) }); const basket = basketOf(); return basket.ready || (set.rings && basket.lines.length) ? whole(checkoutSheet(lang, { basket, filled: readFilled(new URLSearchParams()) })) : bare(303, { location: href(lang, 'cart') }) })
    if (rest.length === 2 && rest[0] === 'orders') {
      const order = orderAt(rest[1]!)
      if (order && stripe && cardOn) await stripe.checkPending('order', order.id, url.searchParams.get('session_id') ?? undefined)
      const freshOrder = order ? box.one('order', order.id) : undefined, key = freshOrder?.placed?.card, brings = freshOrder && plan && key ? bringsOf(box, plan, key, worthOf(freshOrder)) : 0
      const told = freshOrder && { last: lastOf(box, freshOrder), brings, ...(plan && key ? { purse: purseIn(box, plan, key, house.zone, Date.now()) } : {}) }
      const answer = inShop({ ...now(had), told }, () => whole(freshOrder ? orderSheet(lang, freshOrder, tillOf(box).order(freshOrder), dueNow(box, tillOf(box).order(freshOrder), dayIn(Date.now(), house.zone))) : gone(lang)))
      // Whoever comes to their first order takes its card along. One that is already theirs stays.
      if (plan && key && !known) for (const each of keeping({ card: key }).getSetCookie()) answer.headers.append('set-cookie', each)
      answer.headers.set('referrer-policy', 'no-referrer'); return answer
    }
    return inShop(now(had), () => {
      const got = sheetFor(lang, rest, url.searchParams, at)
      if (isTurn(got)) return bare(got.status, { location: got.to })
      const seen = rest[0] === 'products' && got.status === 200 ? goods.of.get(rest[2]!)?.id : undefined
      if (!got.whole && asksAge()) return bare(303, { location: href(lang) })
      return page(small ? inner(lang, got) : paper(lang, got, { at, chat, ...files(got) }), got.status, seen && saw[0] !== seen ? { seen: [seen, ...saw.filter((one) => one !== seen)].slice(0, SEEN).join('.') } : {})
    })

    function orderAt(key: string) { return key.length >= 16 ? box.all('order').find((one) => one.placed && one.web?.key === key) : undefined }
    /** From the page of an order that comes again: leave one out, or no more of it. */
    async function onward(key: string, what: string | null): Promise<Response> {
      const order = orderAt(key); if (!order) return bare(404)
      const saved = await inTurn(async () => { await box.settled(); const was = box.saving; if (!changeAgain(box, order, what)) return true; const now = await box.settled(); return now === was || now.state === 'saved' })
      return saved ? turn(inShop(now(had), () => href(lang, `orders/${key}`))) : bare(503, { 'retry-after': '30' })
    }
    /** Somebody leaves word for a thing that is sold out. Whoever waits already is told the same: nobody finds out here who waits for what. */
    async function whenBack(form: URLSearchParams): Promise<Response> {
      const id = form.get('id') ?? '', product = goods.of.get(id), reach = (form.get('reach') ?? '').trim(); if (!product) return bare(404)
      const said = (how: 'yes' | 'reach') => { const to = inShop(now(had), () => productHref(lang, product, id)); return turn(`${to}${to.includes('?') ? '&' : '?'}back=${how}#back`) }
      if (form.get('website')) return said('yes')
      if (!addressOk(reach) && !EMAIL.test(reach)) return said('reach')
      if (form.get('yes') !== '1') return said('reach')
      await counted.ready(); if (waiting(whom, 'all', !!one_)) return inShop(now(had), () => page(putParts(lang, [], t(lang, 'slow')), 429))
      const saved = await inTurn(async () => {
        await box.settled(); const was = box.saving, done = putDown(box, { thing: id, ...(EMAIL.test(reach) ? { email: reach } : { phone: reach }), from: 'web', lang, yes: true, by: box.one('person', site.by) ? site.by : box.me })
        if (!done.ok) return true; const is = await box.settled(); return is === was || is.state === 'saved'
      })
      return saved ? said('yes') : bare(503, { 'retry-after': '30' })
    }
    /** What the shop could not answer goes to a person, as a talk in the inbox. The same question sent twice is there once. */
    /** One jar a day. The server draws; the form only says which one they took. */
    async function turnOf(form: URLSearchParams): Promise<Response> {
      const jars = frontIn(set)!.home.find((one) => one.on && isGame(one)), to = `${inShop(now(had), () => href(lang))}#${jars?.id ?? ''}`; if (!known) return turn(to)
      const luck = crypto.getRandomValues(new Uint32Array(1))[0]! / 2 ** 32
      const saved = await inTurn(async () => { await box.settled(); const was = box.saving; playJars(box, plan!, known, house.zone, { pick: Number(form.get('pick')), luck, at: Date.now() }); const is = await box.settled(); return is === was || is.state === 'saved' })
      return saved ? turn(to) : bare(503, { 'retry-after': '30' })
    }
    async function askUs(form: URLSearchParams): Promise<Response> {
      const cut = (name: string, most: number) => (form.get(name) ?? '').replace(/\s+/g, ' ').trim().slice(0, most), q = cut('q', 400), reach = cut('reach', 120), of = goods.of.get(form.get('of') ?? '') ?? goods.byId.get(form.get('of') ?? ''), to = inShop(now(had), () => askHref(lang, of?.id, q)); if (!q) return turn(to)
      const said = (how: 'yes' | 'reach') => turn(`${to}&sent=${how}#ask-person`); if (form.get('website')) return said('yes')
      if (!addressOk(reach) && !EMAIL.test(reach)) return said('reach')
      await counted.ready(); if (asking(whom, 'all', !!one_)) return inShop(now(had), () => page(putParts(lang, [], t(lang, 'slow')), 429))
      const saved = await inTurn(async () => {
        await box.settled(); const was = box.saving, at = Date.now(), words = of ? `${of.name}: ${q}` : q, contact = { name: cut('name', 80) || reach, ...(EMAIL.test(reach) ? { email: reach } : { phone: reach }) }, had_ = theirs(box, contact)
        if (had_ && box.all('turn').some((one) => one.thread === had_.id && one.way === 'in' && one.at > at - HOUR && one.words.split('\n')[0] === words)) return true
        askPerson(box, { ...contact, came: cameBy(request, remembers(box, site)) }, words, site, at); const is = await box.settled(); return is === was || is.state === 'saved'
      })
      return saved ? said('yes') : bare(503, { 'retry-after': '30' })
    }
    /** They said whether they are old enough. A no is not kept: whoever pressed the wrong one asks again. */
    function older(form: URLSearchParams): Response {
      return inShop(now(had), () => { const age = asksAge(); return bare(303, { location: `${href(lang)}${form.get('old') === 'yes' ? '' : '?old=no'}`, ...(age && form.get('old') === 'yes' ? { 'set-cookie': `old=${age}; Path=${base || '/'}; Max-Age=${30 * 86_400}; SameSite=Lax${at.startsWith('https:') ? '; Secure' : ''}` } : {}) }) })
    }
    /** The same from a brand's front, where a whole set may go in with one press. What is not there stays out, and is said. */
    function takeAll(form: URLSearchParams): Response {
      return inShop(now(had), () => {
        if (asksAge()) return small ? page(brandParts(lang, [], ageNote(lang))) : bare(303, { location: href(lang) })
        const went: string[] = [], weeks = form.get('weeks'), again = weeks && (weeks === '0' || frontIn(set)?.deal?.again?.weeks.includes(Number(weeks))) ? (weeks === '0' ? '' : weeks) : undefined; let cart = had, note = ''
        for (const { id, qty } of asked(form)) {
          const put = putIn(cart, goods.of.get(id)?.variants.find((one) => one.id === id), id, qty); cart = put.cart
          if (put.why !== 'gone' && put.why !== 'full') went.push(id)
          if (put.why) note ||= put.why === 'max' ? t(lang, 'noteMax', { n: put.most ?? 0 }) : t(lang, put.why === 'full' ? 'noteFull' : 'noteGone')
        }
        const keeps = { cart: writeCart(cart), ...(again === undefined ? {} : { again }) }
        return small ? inShop(now(cart), () => page(brandParts(lang, went, note), 200, keeps)) : turn(href(lang, 'cart'), keeps)
      })
    }
    /** Something goes into the basket: from a product, from a card, or a whole room at once. */
    function take(form: URLSearchParams): Response {
      const ids = [...new Set(form.getAll('add'))].slice(0, MOST_LINES), [id = ''] = ids, qty = Math.max(1, Math.floor(Number(form.get('qty') ?? 1)) || 1), many = ids.length > 1, went: string[] = []; let cart = had, note = ''
      for (const each of ids.length ? ids : ['']) {
        const put = putIn(cart, goods.of.get(each)?.variants.find((one) => one.id === each), each, many ? 1 : qty); cart = put.cart
        if (!put.why || (many && put.why === 'max')) went.push(each); else note ||= inShop(now(cart), () => t(lang, put.why === 'max' ? 'noteMax' : put.why === 'full' ? 'noteFull' : 'noteGone', { n: put.most ?? 0 }))
      }
      const keeps = { cart: writeCart(cart) }, straight = form.get('go') === 'checkout' && !note, to = inShop(now(cart), () => href(lang, straight ? 'checkout' : 'cart'))
      if (!small || straight) return turn(to, keeps, small ? 204 : 303)
      return inShop(now(cart), () => page(putParts(lang, many ? went : [id], note), 200, keeps))
    }
    async function fromChannel(id: string): Promise<Response> {
      const own = fetched.get(request), raw = own ? new Uint8Array() : await body(request, other ? THEIR_WORDS : WORDS); if (!raw) return bare(413)
      try {
        const event = own ?? (other ? await other.read(request.headers, raw) : await hooks.verified(site.id, id, request.headers, raw))
        if (!event) return hookSays(200, { status: 'ignored' })
        return await inTurn(async () => {
          const had = await hooks.before(site.id, event); if (had) return hookSays(200, { status: 'duplicate', did: had.did, order: box.one('order', had.order)?.number })
          await box.settled()
          const link = await hooks.linked(site.id, event), was = box.saving, got = event.eventType === 'order_created' ? createdBy(event, link) : askedBy(event, link)
          if (!('order' in got)) return other ? await toldOf(event, got, link) : hookSays(got.status, { error: got.error, ...(got.sku ? { sku: got.sku } : {}) })
          const saved = await box.settled()
          if (saved !== was && saved.state !== 'saved') throw new Error(`From a webhook, not kept: ${saved.state === 'refused' ? saved.why : saved.state}`)
          return hookSays(200, { status: got.did === 'duplicate' ? 'duplicate' : 'applied', did: got.did === 'duplicate' ? 'created' : got.did, order: box.one('order', got.order)?.number })
        })
      } catch (error) {
        if (other && error instanceof StorefrontWebhookError && error.code === 'WEBHOOK_SIGNATURE_INVALID' && looking(whom)) return bare(429, { 'retry-after': '60' })
        if (error instanceof StorefrontWebhookError) return hookSays(HOOK_STATUS[error.code] ?? 422, { error: error.code })
        console.error(error); return hookSays(503, { error: 'NOT_KEPT' })
      }
    }
    /** An order of theirs becomes one of ours. A connector of ours says what the buyer paid for the goods, and that is what it costs. A channel only says which things and how many: there it costs what it costs here. */
    function createdBy(event: InboundWebhookEvent, link?: Linked): { order: string; did: 'created' | 'duplicate' } | { status: number; error: string; sku?: string } {
      // The same order under another delivery number is still one order.
      if (link) {
        if (link.lines !== linesOf(event)) return { status: 409, error: 'ORDER_CONFLICT' }
        const { news } = event, order = box.one('order', link.order), thread = order && box.one('thread', order.placed?.thread ?? ''), now = Date.now()
        // Paid since then: whoever stands at the door with it reads the order. Another sum rings somebody too, for our bill is wrong now.
        if (news && order && news.at >= (link.at ?? 0)) {
          box.together(() => {
            box.patch('order', order.id, { note: [order.note, news.words].filter(Boolean).join('\n') }); if (thread) saidIn(box, thread, news.words, now)
            if (news.sum !== link.sum) tell(box, thread?.whose ?? order.by, `${order.number}: ${news.words} ${house.lang === 'vi' ? 'Tổng tiền đã đổi, đơn ở đây chưa đổi: cần người xem.' : 'The sum changed and the order here did not: somebody has to look.'}`, thread?.id ?? '', now)
            beside(hooks.done(site.id, event, order.id, 'created'))
          }); beside()
        }
        return { order: link.order, did: 'duplicate' }
      }
      if (event.paid === null) return { status: 422, error: 'SUM_UNCLEAR' }
      const guest: Shop = { ...now([], [], { again: '', gift: '' }), goods: standing().goods, set: { ...set, ways: [] } }; delete guest.purse; delete guest.buyer; delete guest.firm
      const codes = inShop(guest, byCode), cart: CartLine[] = []
      for (const [sku, n] of JSON.parse(linesOf(event)) as [string, string][]) { const one = codes.get(sku); if (!one) return { status: 422, error: 'UNKNOWN_SKU', sku }; cart.push({ id: one.id, qty: Number(n) }) }
      if (cart.length > MOST_LINES) return { status: 422, error: 'TOO_MANY_LINES' }
      const { paid } = event, costs = new Map(paid ? [...codes].flatMap(([sku, one]) => (one && Object.hasOwn(paid.each, sku) ? [[one.id, paid.each[sku]!] as const] : [])) : []), off = paid?.off
      // Their prices have the tax in them, whatever ours do.
      const as: Shop = paid ? { ...guest, cart, goods: atPrices(guest.goods, (id) => costs.get(id)), house: { ...guest.house, till: { ...guest.house.till, taxIn: true } as Shop['house']['till'] }, ...(off ? { code: () => ({ ok: true, code: off.code, cents: off.cents, off: { cents: off.cents }, belowCost: false }) as PromoResult } : {}) } : { ...guest, cart }
      return inShop(as, () => {
        const basket = basketOf(), short = basket.lines.find((one) => !one.ok)
        if (!basket.ready) return { status: 409, error: 'NOT_AVAILABLE', ...(short ? { sku: short.variant.code } : {}) }
        const vi = house.lang === 'vi', { buyer: them, about } = event, filled = { ...readFilled(new URLSearchParams()), name: them?.name || (vi ? 'Khách web' : 'Web guest'), phone: them?.phone ?? '', email: them?.email ?? '', street: them?.address ?? '', pay: 'delivery', ...(off ? { promo: off.code } : {}), note: about ?? (vi ? `Kênh ${event.channelId}, đơn ${event.orderId}. Kênh không gửi thông tin khách, tiền: kiểm tra trước khi giao hoặc thu tiền.` : `Channel ${event.channelId}, order ${event.orderId}. The channel did not say who bought it or whether it is paid: check before you deliver or collect money.`) }
        let order = ''; box.together(() => { order = place(box, site, basket, filled, house.lang).id; beside(hooks.done(site.id, event, order, 'created')) }); beside()
        return { order, did: 'created' as const }
      })
    }
    /** Another shop cannot read our no, and would only send the same again: somebody of the house hears it, once. */
    async function toldOf(event: InboundWebhookEvent, { error, sku }: { error: string; sku?: string }, link?: { order: string; lines: string }): Promise<Response> {
      const vi = house.lang === 'vi', now = Date.now(), order = link && box.one('order', link.order), { buyer: them } = event, was = box.saving
      const name = event.about?.split('\n')[0] || `${event.channelId} ${event.orderId}`, goods = event.lines.map((one) => `${one.quantity} × ${one.sku}`).join(', ')
      const why = error === 'ORDER_CONFLICT' ? vi ? `đã đổi hàng thành ${goods}. ${order ? `Đơn ${order.number} ở đây chưa đổi` : 'Đơn này chưa từng vào đây'}: cần người xem.` : `now says ${goods}. ${order ? `Order ${order.number} here was not changed` : 'It never came in here'}: somebody has to look.`
        : error === 'UNKNOWN_ORDER' ? vi ? `báo ${event.eventType === 'order_cancelled' ? 'huỷ' : 'hoàn tiền'}, nhưng đơn này chưa từng vào đây. Kiểm tra nơi đã nhận đơn.` : `was ${event.eventType === 'order_cancelled' ? 'called off' : 'refunded'}, but it never came in here. Look where it was taken.`
        : vi ? `chưa vào được: ${error === 'NOT_AVAILABLE' ? `không đủ hàng ${sku ?? ''}` : error === 'UNKNOWN_SKU' ? `không có mã ${sku ?? ''} trên web` : error === 'SUM_UNCLEAR' ? 'tổng tiền bên đó không khớp với hàng, giảm giá và phí giao' : error} (${goods}). Cần người nhập tay hoặc gọi khách.` : `did not come in: ${error === 'NOT_AVAILABLE' ? `not enough of ${sku ?? ''}` : error === 'UNKNOWN_SKU' ? `no ${sku ?? ''} for sale on the web` : error === 'SUM_UNCLEAR' ? 'their sum does not add up from goods, discounts and the way there' : error} (${goods}). Somebody has to write it down, or call the buyer.`
      box.together(() => {
        const contact = { name: them?.name || event.channelId, ...(them?.phone ? { phone: them.phone } : {}), ...(them?.email ? { email: them.email } : {}) }
        const thread = (order && box.one('thread', order.placed?.thread ?? '')) || talkOf(box, contact, now), words = `${name}: ${why}`
        saidIn(box, thread, words, now); tell(box, thread.whose ?? order?.by ?? (box.one('person', site.by) ? site.by : box.me), words, thread.id, now); beside(hooks.done(site.id, event, order?.id ?? '', 'asked', !order))
      }); beside()
      const saved = await box.settled(); if (saved !== was && saved.state !== 'saved') throw new Error(`From a connector, not kept: ${saved.state === 'refused' ? saved.why : saved.state}`)
      return hookSays(200, { status: 'told', error, ...(sku ? { sku } : {}) })
    }
    /** Called off as a whole before it went out: so it is here. Anything about part of it, or about money, is for a person: nothing is paid back by a message. */
    function askedBy(event: InboundWebhookEvent, link?: { order: string; lines: string }): { order: string; did: 'cancelled' | 'asked' } | { status: number; error: string; sku?: string } {
      const order = link && box.one('order', link.order), thread = order && box.one('thread', order.placed?.thread ?? '')
      if (!link || !order || !thread) return { status: 409, error: 'UNKNOWN_ORDER' }
      const vi = house.lang === 'vi', called = event.eventType === 'order_cancelled'; let did: 'cancelled' | 'asked' = 'asked'
      box.together(() => {
        if (called && link.lines === linesOf(event) && (order.state === 'cancelled' || !bring(box, order.id, 'cancelled', `${event.channelId}: ${event.orderId}`))) did = 'cancelled'
        const goods = event.lines.map((one) => `${one.quantity} × ${one.sku}`).join(', '), words = did === 'cancelled' ? vi ? `Kênh ${event.channelId} đã huỷ đơn ${order.number}.` : `Channel ${event.channelId} cancelled order ${order.number}.` : vi ? `Kênh ${event.channelId} báo ${called ? 'huỷ' : 'hoàn tiền'} cho đơn ${order.number}: ${goods}. Chưa đổi gì, cần người xem.` : `Channel ${event.channelId} says ${called ? 'cancelled' : 'refunded'} for order ${order.number}: ${goods}. Nothing was changed: somebody has to look.`
        saidIn(box, thread, words, Date.now(), { ours: did === 'cancelled' }); tell(box, thread.whose ?? order.by, words, thread.id, Date.now()); beside(hooks.done(site.id, event, order.id, did))
      }); beside()
      return { order: order.id, did }
    }
    /** The checkout, one step after the other. Only the last one writes something down, and the same order sent twice is there once. */
    async function checkout(form: URLSearchParams): Promise<Response> {
      const what = form.get('do') ?? 'review'
      const show = (more: Partial<Parameters<typeof checkoutSheet>[1]>, fresh = false) => inShop(now(had), () => { const basket = basketOf(), filled = readFilled(form); return basket.ready ? whole(checkoutSheet(lang, { basket, filled: fresh ? { ...filled, once: newKey() } : filled, ...more })) : turn(href(lang, 'cart'), {}, small ? 204 : 303) })
      if (what === 'look') return show({})
      if (what.startsWith('edit')) return show({ at: what.slice(5) })
      const wrongNow = () => inShop(now(had), () => { const filled = readFilled(form), off = codeOf(basketOf(), filled); return [...wrongIn(filled), ...(off && !off.ok ? ['promo' as const] : [])] }), wrong = wrongNow()
      if (wrong.length || form.get('website')) return show(wrong.length ? { wrong } : { told: inShop(now(had), () => t(lang, 'failed')) })
      if (what !== 'place') return show({ review: true })
      await counted.ready()
      const filled = inShop(now(had), () => readFilled(form)), done = (to: string) => turn(`${to}#new`, { cart: '', again: '', gift: '' }, small ? 204 : 303)
      const got = await inTurn(async (): Promise<{ to: string } | 'other' | 'slow' | 'changed'> => {
        const ask = { key: `s/${filled.once}`, fingerprint: JSON.stringify(FIELDS.map((name) => filled[name])) }, before = await answered<{ to: string }>(keep, ask)
        if (before) return before === 'other' ? 'other' : before.kept
        if (placing(whom, 'all', !!one_)) return 'slow'
        await box.settled()
        const was = box.saving, to = inShop({ ...now(had), goods: priced(), ...(plan ? { purse: purse ?? { key: newKey() } } : {}) }, () => {
          const basket = basketOf(), due = dueBy(basket, filled)
          if (!basket.ready || !validCheckout(due, filled.pay, house.currency, shopNow().now, house.zone) || String(minor(BigInt(due.all))) !== filled.seen || sealOf() !== filled.goods) return undefined
          let there = ''; box.together(() => { there = href(lang, `orders/${place(box, site, basket, filled, lang, undefined, cameBy(request, remembers(box, site))).web!.key}`); beside(keepAnswer(ask, { to: there })) }); beside()
          return there
        })
        if (!to) return 'changed'
        const saved = await box.settled()
        // Nothing is promised that is not written down.
        if (saved !== was && saved.state !== 'saved') throw new Error(`From the shop, not kept: ${saved.state === 'refused' ? saved.why : saved.state}`)
        if (filled.letters === 'yes' && filled.email) void news?.join({ mail: filled.email, name: filled.name, lang, how: 'order' }).catch(console.error)
        return { to }
      }).catch((error: unknown) => { console.error(error); return 'failed' as const })
      if (typeof got === 'object') return done(got.to)
      // Somebody else took the last use of the code in the meantime: they see that, and not only a new total.
      if (got === 'changed' && wrongNow().length) return show({ wrong: wrongNow() })
      return show({ review: true, told: inShop(now(had), () => t(lang, got === 'slow' ? 'slow' : got === 'changed' ? 'changed' : got === 'other' ? 'already' : 'failed')) }, got === 'other')
    }
    /** Something changes in the basket: more or fewer of a thing, out of it, aside for later, or back again. */
    function change(form: URLSearchParams): Response {
      const what = form.get('do'), id = form.get('id') ?? '', product = goods.of.get(id), found = product?.variants.find((one) => one.id === id), was = had.find((one) => one.id === id), aside = kept.find((one) => one.id === id), without = (all: CartLine[]) => all.filter((one) => one.id !== id)
      const name = product ? [product.name, found?.label].filter(Boolean).join(', ') : '', many = Math.floor(Number(form.get('qty'))) || 1; let cart = had, later = kept; const told: Told = {}, will = { ...wants }
      const put = (n: number, exact = false) => { const got = putIn(had, found, id, n, exact); cart = got.cart; if (got.why) told.note = t(lang, got.why === 'max' ? 'noteMax' : got.why === 'full' ? 'noteFull' : 'noteGone', { n: got.most ?? 0 }); return !got.why || got.why === 'max' }
      if (what === 'inspect') {
        const codes = byCode()
        return Response.json([...new Set(form.getAll('sku'))].slice(0, MOST_LINES).flatMap(sku => {
          const v = codes.get(sku), product = v && goods.of.get(v.id)
          if (!v || !product || readShare('#gio=' + sku)[0]?.sku !== sku) return []
          const price = v.price === null ? t(lang, 'askPrice') : money(lang, v.price)
          const state = v.supply?.askDays !== undefined ? t(lang, 'checkStock') : stateText(lang, v.state)
          return [{ id: v.id, sku, label: [product.name, v.label, price, state].filter(Boolean).join(' · '), ok: canBuy(v), max: mostShown(v) }]
        }), { headers: { 'cache-control': 'private, no-store' } })
      }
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
      else if (what === 'later' && was) { cart = without(had); later = [was, ...without(kept)].slice(0, SEEN); told.went = { ...was, name }; told.later = true }
      else if (what === 'back' && aside) { if (put(aside.qty)) later = without(kept) }
      else if (what === 'forget') later = without(kept)
      else if (what === 'undo' && !was) { put(many, true); if (form.get('from') === 'later') later = without(kept) }
      const keeps = { cart: writeCart(cart), later: writeCart(later), ...(what === 'again' || what === 'gift' ? { [what]: will[what] } : {}) }
      return inShop(now(cart, later, will), () => (small ? page(cartParts(lang, told), 200, keeps) : turn(href(lang, 'cart'), keeps)))
    }
  }
}
