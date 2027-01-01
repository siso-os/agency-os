// origin: siso build. The shop as it stands this moment, drawn here by the same code that draws it on the server, in a page of its own:
// what is changed beside it shows at once, also while the shop is still shut. It runs the shop's own scripts (`shop/alive.ts`), and the workspace answers
// them (`shop/desk-door.ts`): links lead on inside it, a basket fills, and only an example takes the order at the end.
/// <reference path="../base/raw.d.ts" />
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import tokens from '@siso-blocks/ui/tokens/default.css?raw'
import looks from '@siso-blocks/bos/looks.css?raw'
import { useAll, useBox, useHouse } from '../base/box.ts'
import type { Lang, Site } from '../base/model.ts'
import { ctxFor } from '../doors/use-window.ts'
import { goodsIn, type Goods } from '../shop/goods.ts'
import { useTurn } from '../goods/clock.ts'
import { readShop, type Shopfront } from '../shop/settings.ts'
import sheet from '../shop/sheet.css?raw'
import brandCss from '../shop-brand/brand.css?inline'
import tellCss from '../shop-brand/tell.css?inline'
import itemCss from '../shop-brand/item.css?inline'
import script from '../shop/alive.ts?worker&url'
import { fills } from './edit.ts'
import { BASE, insideOf, nothingYet, pageOf, partsOf, sent, split, type Look } from '../shop/desk-door.ts'

/** What there is to sell, as the shop sees it. */
export function useGoods({ ahead, only, availability }: Pick<Shopfront, 'ahead' | 'only' | 'availability'> = {}): Goods {
  const box = useBox(), tables = useAll('table'), rows = useAll('row'), batches = useAll('batch'), orders = useAll('order'), house = useHouse(), turn = useTurn(rows)
  const now = useDeferredValue(useMemo(() => ({ tables, rows, batches, orders, house, turn }), [tables, rows, batches, orders, house, turn]))
  return useMemo(() => { void now; return goodsIn(box, { ahead, only, availability }) }, [box, now, ahead, only, availability])
}
/** The letters of this workspace, for a page that has no stylesheet of ours. */
let faces: string | undefined
function letters(): string {
  if (faces !== undefined) return faces
  const out: string[] = []
  for (const one of document.styleSheets) { let rules: CSSRuleList; try { rules = one.cssRules } catch { continue } for (const rule of rules) if (rule instanceof CSSFontFaceRule) out.push(rule.cssText.replace(/url\("([^"]+)"\)/g, (_, to: string) => `url("${new URL(to, one.href ?? location.href).href}")`)) }
  return (faces = out.join(''))
}
export interface View { site: Site; goods: Goods; lang: Lang; /** Without the language: "products/cup/r1?v=r2". */ to: string; /** A section to bring into sight. */ spot?: { id: string } | null; onTo: (to: string, lang: Lang) => void; /** Something was pressed that only the open shop can do. */ onBuy: () => void; /** An order or a question of theirs arrived in this workspace. */ onCame?: (is: { order?: string; thread?: string }) => void }
type Glass = Window & { shopStart?: () => void; fetch: typeof fetch }
/** Which area they chose: the shop's script keeps it beside the address of the shop. */
const areaIn = (doc: Document): number => { try { return Math.max(0, Math.floor(Number(/(?:^|;\s*)area=(\d+)/.exec(doc.cookie)?.[1]))) || 0 } catch { return 0 } }
/** The page in the frame has the address it would have outside, so what its script works out from it is right. Not every place a page comes from allows it. */
const standAt = (win: Window, to: string) => { try { (Object.getPrototypeOf(win.history) as History).replaceState.call(win.history, null, '', to) } catch { /* it stays where it is */ } }

export function useView(frame: RefObject<HTMLIFrameElement | null>, view: View) {
  const box = useBox(), house = useHouse(), [pictures, again] = useState(0), { site, goods, lang, to } = view, latest = useRef({ view, house }), last = useRef(''), wore = useRef(''), room_ = useRef(''), jump = useRef(''), awaited = useRef(''), kept = useRef(nothingYet()), /** What the script put there itself. */ stands = useRef(''), later = useDeferredValue(useMemo(() => ({ site, goods, house, lang, to, pictures }), [site, goods, house, lang, to, pictures])), drawn = useRef<typeof later | undefined>(undefined)
  useEffect(() => { latest.current = { view, house } })
  const lookOf = useCallback(({ site: here, goods: sold, house: ours, lang: tongue }: Pick<typeof later, 'site' | 'goods' | 'house' | 'lang'>): Look => { const set = readShop(here.shop), doc = frame.current?.contentDocument; return { box, house: ours, site: here, set, goods: sold, lang: tongue, langs: set.langs?.length ? set.langs : [ours.lang], pic: ctxFor(box, '', { still: true, again: () => again((n) => n + 1) }).pic, kept: kept.current, area: doc ? areaIn(doc) : 0, from: location.origin } }, [box, frame])
  useEffect(() => {
    const doc = frame.current?.contentDocument, win = frame.current?.contentWindow as Glass | null | undefined; if (!doc || !win) return
    // An empty frame has no doctype, and heights are counted by old rules in it.
    if (doc.compatMode !== 'CSS1Compat') { doc.open(); doc.write('<!doctype html><html><head></head><body></body></html>'); doc.close() }
    const { lang: tongue, to: at } = later, mark_ = `${tongue}/${at}`, was = drawn.current, moved_ = last.current !== mark_, same = !!was && was.site === later.site && was.lang === tongue
    // Its own script has put this list, or this option, where the one before stood.
    if (moved_ && stands.current === mark_ && same && was.goods === later.goods && was.house === later.house && was.pictures === later.pictures) { last.current = mark_; stands.current = ''; drawn.current = later; return }
    // Somebody reads a card that lies over the page: what changed behind it is shown once it is away.
    if (!moved_ && same && doc.querySelector('dialog[open]')) { const shut = () => again((n) => n + 1); doc.addEventListener('close', shut, { capture: true, once: true }); return () => doc.removeEventListener('close', shut, { capture: true }) }
    const look = lookOf(later), got = pageOf(look, at), { clothes } = got
    const page = new DOMParser().parseFromString(got.text, 'text/html'), root = doc.documentElement, top = doc.scrollingElement?.scrollTop ?? 0
    for (const { name } of [...root.attributes]) root.removeAttribute(name)
    for (const { name, value } of page.documentElement.attributes) root.setAttribute(name, value)
    if (wore.current !== clothes || !doc.head.querySelector('style')) { const style = doc.createElement('style'); style.textContent = `${letters()}${clothes === 'brand' ? 'body{margin:0}' : `${tokens}${looks}${sheet}`}${clothes === 'shop' ? '' : `${brandCss}${tellCss}${itemCss}`}html{scrollbar-width:thin}`; doc.head.replaceChildren(style); wore.current = clothes }
    doc.body.style.cssText = page.body.style.cssText; doc.body.replaceChildren(...page.body.childNodes)
    // The room somebody works on stays in sight, also when it is shown for the first time; another page begins at its top.
    const id = split(at).q.get('room'), room = id ? doc.getElementById(`rm-${id}`)?.closest('.rm') : null, mark = `${tongue}/${id}`, first = !!room && room_.current !== mark
    room_.current = room ? mark : ''; doc.title = page.title
    if (room && (moved_ || first)) room.scrollIntoView({ block: 'center' }); else doc.scrollingElement?.scrollTo(0, moved_ ? 0 : top)
    const hash = jump.current || (awaited.current && doc.getElementById(awaited.current) ? awaited.current : ''); jump.current = ''; if (hash) awaited.current = ''; if (hash) doc.getElementById(hash)?.scrollIntoView({ block: 'start', behavior: 'instant' })
    last.current = mark_; stands.current = ''; drawn.current = later
    standAt(win, `${BASE}/${[tongue === look.langs[0] ? '' : tongue, at].filter(Boolean).join('/')}`); win.shopStart?.()
  }, [box, frame, later, lookOf])
  useEffect(() => {
    const doc = frame.current?.contentDocument, win = frame.current?.contentWindow as Glass | null | undefined; if (!doc || !win) return
    const langsNow = (): Lang[] => { const { view: { site: here }, house: ours } = latest.current; return here.shop?.langs?.length ? here.shop.langs : [ours.lang] }
    const follow = (address: string) => { const [path = '', at = ''] = address.split('#'), on = insideOf(path, langsNow()); if (!on) return; jump.current = at; latest.current.view.onTo(on.to, on.lang) }
    const lookAt = (tongue: Lang): Look => lookOf({ ...latest.current.view, house: latest.current.house, lang: tongue })
    const post = (address: string, form: URLSearchParams): string => {
      const on = insideOf(address, langsNow()); if (!on) return ''
      const look = lookAt(on.lang), got = sent(look, on.to, form, (is) => latest.current.view.onCame?.(is)); if ('page' in got) return got.page
      if ('to' in got) { follow(got.to); return '' }
      latest.current.view.onBuy(); return split(on.to).parts[0] === 'ask' ? partsOf(look, `ask?${new URLSearchParams([...form].filter(([name]) => name === 'of' || name === 'q'))}`) : ''
    }
    // What its script asks of the shop is answered here. A reload of the desk begins a new look, so nothing of it goes into the way back of the browser.
    const outside = win.fetch
    win.fetch = async (asked, init) => {
      const url = new URL(typeof asked === 'object' && 'url' in asked ? asked.url : String(asked), location.href), address = url.pathname + url.search, on = url.origin === location.origin ? insideOf(address, langsNow()) : null
      return !on ? outside.call(win, asked, init) : new Response(init?.method === 'POST' ? post(address, new URLSearchParams(String(init.body))) : partsOf(lookAt(on.lang), on.to), { headers: { 'content-type': 'text/html; charset=utf-8' } })
    }
    win.history.pushState = win.history.replaceState = (_, __, to) => {
      if (!to) return; const url = new URL(to, location.href), on = insideOf(url.pathname + url.search, langsNow()); standAt(win, url.pathname + url.search); if (!on || (on.to === latest.current.view.to && on.lang === latest.current.view.lang)) return
      stands.current = `${on.lang}/${on.to}`; latest.current.view.onTo(on.to, on.lang)
    }
    const press = (event: MouseEvent) => {
      const link = (event.target as Element).closest?.('a[href]'); if (!link || event.defaultPrevented) return
      const href = link.getAttribute('href')!; event.preventDefault()
      if (href.startsWith('#')) doc.getElementById(href.slice(1))?.scrollIntoView(); else if (href.startsWith(BASE)) { follow(href); const [path = '', at = ''] = href.split('#'); if (at && !path.includes('?')) doc.getElementById(at)?.scrollIntoView() }
    }
    const send = (event: SubmitEvent) => {
      if (event.defaultPrevented) return; event.preventDefault(); const form = event.target as HTMLFormElement, by = event.submitter as HTMLButtonElement | null, said = new URLSearchParams([...new FormData(form, by)].filter((one): one is [string, string] => typeof one[1] === 'string' && (form.method === 'post' || one[1] !== ''))), [path = '', at = ''] = (by?.getAttribute('formaction') ?? form.getAttribute('action') ?? '').split('#')
      // Without its script the page comes whole: after something went into the basket, the basket.
      if (form.method === 'post') { if (post(path, said)) follow(`${BASE}/cart`) } else follow(`${path}?${said}${at && `#${at}`}`)
    }
    // Whatever would still load a page from outside into the frame, as its script does when an answer fails, goes the way of a link.
    const net = (event: Event & { destination?: { url: string; sameDocument: boolean }; formData?: FormData | null }) => { const on = event.destination; if (!on || on.sameDocument || !event.cancelable) return; event.preventDefault(); const url = new URL(on.url); if (!event.formData) follow(url.pathname + url.search + url.hash) }, ways = (win as { navigation?: EventTarget }).navigation
    ways?.addEventListener('navigate', net)
    // After the page's own script, which answers most of it itself.
    win.addEventListener('click', press); win.addEventListener('submit', send)
    const own = doc.createElement('script'); own.src = script; doc.head.append(own)
    return () => { ways?.removeEventListener('navigate', net); own.remove(); win.fetch = outside; win.removeEventListener('click', press); win.removeEventListener('submit', send) }
  }, [box, frame, lookOf])
  const spot = view.spot
  // A section that says nothing yet is not drawn: it comes into sight once it is.
  useEffect(() => { if (!spot) return; const at = frame.current?.contentDocument?.getElementById(spot.id); awaited.current = at ? '' : spot.id; at?.scrollIntoView({ block: 'start', behavior: 'smooth' }) }, [frame, spot])
}
/** Which part of its photo a thing fills, and how wide that photo is for its height. Nothing when the photo cannot be read. */
export function measure(src: string): Promise<{ cut: [number, number, number, number]; shape: number } | null> {
  return new Promise((done) => {
    const photo = new Image(); photo.crossOrigin = 'anonymous'
    photo.onerror = () => done(null)
    photo.onload = () => {
      const by = Math.min(1, 400 / Math.max(photo.naturalWidth, photo.naturalHeight)), canvas = document.createElement('canvas'); canvas.width = Math.max(1, Math.round(photo.naturalWidth * by)); canvas.height = Math.max(1, Math.round(photo.naturalHeight * by))
      const on = canvas.getContext('2d', { willReadFrequently: true }); if (!on) { done(null); return }
      on.drawImage(photo, 0, 0, canvas.width, canvas.height)
      try { const cut = fills(on.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height); done(cut ? { cut, shape: Math.round((100 * photo.naturalWidth) / photo.naturalHeight) / 100 } : null) } catch { done(null) }
    }
    photo.src = src
  })
}
