// origin: siso build. The shop as it stands this moment, drawn here by the same code that draws it on the server, in a page of its own:
// what is changed beside it shows at once, also while the shop is still shut. Links lead on inside it; nothing can be ordered in it.
/// <reference path="../base/raw.d.ts" />
import { useDeferredValue, useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import tokens from '@siso-blocks/ui/tokens/default.css?raw'
import looks from '@siso-blocks/bos/looks.css?raw'
import { useAll, useBox, useHouse } from '../base/box.ts'
import type { Lang, Site } from '../base/model.ts'
import { ctxFor } from '../doors/use-window.ts'
import { goodsIn, type Goods } from '../shop/goods.ts'
import { useTurn } from '../goods/clock.ts'
import { inShop, type Shop } from '../shop/lib/now.ts'
import { basketOf } from '../shop/lib/cart.ts'
import { cutLive, cutOut } from '../shop/cut-live.ts'
import { checkoutSheet, clothesOf, isTurn, paper, sheetFor, type Sheet } from '../shop/page.tsx'
import { readFilled } from '../shop/placing.ts'
import { readShop, type Shopfront } from '../shop/settings.ts'
import { faceOf } from '../shop/shops.ts'
import { shotFrom } from '../shop/shots.ts'
import sheet from '../shop/sheet.css?raw'
import brandCss from '../shop-brand/brand.css?inline'
import tellCss from '../shop-brand/tell.css?inline'
import itemCss from '../shop-brand/item.css?inline'
import { fills } from './edit.ts'

const BASE = '/s'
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
const split = (to: string) => { const [path = '', query = ''] = to.split('?'); return { parts: path.split('/').filter(Boolean).map((one) => { try { return decodeURIComponent(one) } catch { return one } }), q: new URLSearchParams(query) } }
export interface View { site: Site; goods: Goods; lang: Lang; /** Without the language: "products/cup/r1?v=r2". */ to: string; /** A section to bring into sight. */ spot?: { id: string } | null; onTo: (to: string, lang: Lang) => void; /** Something was pressed that only the open shop can do. */ onBuy: () => void }

export function useView(frame: RefObject<HTMLIFrameElement | null>, view: View) {
  const box = useBox(), house = useHouse(), [pictures, again] = useState(0), { site, goods, lang, to } = view, latest = useRef(view), last = useRef(''), wore = useRef(''), room_ = useRef(''), jump = useRef(''), awaited = useRef(''), later = useDeferredValue(useMemo(() => ({ site, goods, house, lang, to, pictures }), [site, goods, house, lang, to, pictures]))
  useEffect(() => { latest.current = view })
  useEffect(() => {
    const doc = frame.current?.contentDocument; if (!doc) return
    // An empty frame has no doctype, and heights are counted by old rules in it.
    if (doc.compatMode !== 'CSS1Compat') { doc.open(); doc.write('<!doctype html><html><head></head><body></body></html>'); doc.close() }
    const { site: here, goods: sold, house: ours, lang: tongue, to: at } = later, set = readShop(here.shop), langs: Lang[] = set.langs?.length ? set.langs : [ours.lang], pic = ctxFor(box, '', { still: true, again: () => again((n) => n + 1) }).pic
    // Somebody looks at the basket: something stands in it, as it would.
    const some = sold.products.find((one) => one.state === 'in' && one.photos.length) ?? sold.products.find((one) => one.state !== 'out'); let clothes = ''
    const sheetAt = (parts: string[], q: URLSearchParams): ReturnType<typeof sheetFor> | Sheet => (parts.length === 1 && parts[0] === 'checkout' ? checkoutSheet(tongue, { basket: basketOf(), filled: readFilled(new URLSearchParams()) }) : sheetFor(tongue, parts, q, location.origin))
    const draw = (page: string): string => {
      const { parts, q } = split(page), now: Shop = { house: faceOf(ours, set), site: here, set, goods: sold, lang: tongue, langs, base: BASE, path: parts.map(encodeURIComponent).join('/'), pic, shot: (ref) => shotFrom(pic(ref), ref.startsWith('kept:') ? box.one('file', ref.slice(5)) : undefined), cart: some && ['cart', 'checkout'].includes(parts[0] ?? '') ? [{ id: some.variants.find((one) => one.state !== 'out')?.id ?? some.id, qty: 2 }] : [], old: 999, later: [], seen: [], area: 0, now: Date.now(), zone: ours.zone, once: '' }
      return inShop(now, () => { const got = sheetAt(parts, q); if (isTurn(got)) return draw(insideOf(got.to, langs)?.to ?? ''); clothes = clothesOf(got); return paper(tongue, got, { at: location.origin, css: [], js: '' }) })
    }
    const page = new DOMParser().parseFromString(draw(at), 'text/html'), root = doc.documentElement, moved_ = last.current !== `${tongue}/${at}`, top = doc.scrollingElement?.scrollTop ?? 0
    for (const { name } of [...root.attributes]) root.removeAttribute(name)
    for (const { name, value } of page.documentElement.attributes) root.setAttribute(name, value)
    if (wore.current !== clothes || !doc.head.querySelector('style')) { const style = doc.createElement('style'); style.textContent = `${letters()}${clothes === 'brand' ? 'body{margin:0}' : `${tokens}${looks}${sheet}`}${clothes === 'shop' ? '' : `${brandCss}${tellCss}${itemCss}`}html{scrollbar-width:thin}`; doc.head.replaceChildren(style); wore.current = clothes }
    doc.body.style.cssText = page.body.style.cssText; doc.body.replaceChildren(...page.body.childNodes)
    // The room somebody works on stays in sight, also when it is shown for the first time; another page begins at its top.
    const id = split(at).q.get('room'), room = id ? doc.getElementById(`rm-${id}`)?.closest('.rm') : null, mark = `${tongue}/${id}`, first = !!room && room_.current !== mark
    room_.current = room ? mark : ''; doc.title = page.title
    if (room && (moved_ || first)) room.scrollIntoView({ block: 'center' }); else doc.scrollingElement?.scrollTo(0, moved_ ? 0 : top)
    const hash = jump.current || (awaited.current && doc.getElementById(awaited.current) ? awaited.current : ''); jump.current = ''; if (hash) awaited.current = ''; if (hash) doc.getElementById(hash)?.scrollIntoView({ block: 'start', behavior: 'instant' })
    last.current = `${tongue}/${at}`
  }, [box, frame, later])
  useEffect(() => {
    const doc = frame.current?.contentDocument; if (!doc) return
    const langsNow = (): Lang[] => { const { site: here } = latest.current; return here.shop?.langs?.length ? here.shop.langs : [box.one('house', 'house')!.lang] }
    const follow = (address: string) => { const on = insideOf(address, langsNow()); if (on) latest.current.onTo(on.to, on.lang) }
    const press = (event: MouseEvent) => {
      const link = (event.target as Element).closest?.('a[href]'); if (!link) return
      const href = link.getAttribute('href')!; event.preventDefault()
      if (href.startsWith('#')) doc.getElementById(href.slice(1))?.scrollIntoView(); else if (href.startsWith(BASE)) { const [path = '', at = ''] = href.split('#'); jump.current = at; follow(path); if (at && !path.includes('?')) doc.getElementById(at)?.scrollIntoView() }
    }
    const send = (event: SubmitEvent) => {
      event.preventDefault(); const form = event.target as HTMLFormElement
      if (form.method === 'post') { latest.current.onBuy(); return }
      const asked = new URLSearchParams([...new FormData(form, event.submitter)].filter((one): one is [string, string] => typeof one[1] === 'string' && one[1] !== '')); const [path = '', at = ''] = (form.getAttribute('action') ?? '').split('#'); jump.current = at; follow(`${path}?${asked}`)
    }
    doc.addEventListener('click', press); doc.addEventListener('submit', send); const whole = cutLive(cutOut, doc)
    return () => { whole(); doc.removeEventListener('click', press); doc.removeEventListener('submit', send) }
  }, [box, frame])
  const spot = view.spot
  // A section that says nothing yet is not drawn: it comes into sight once it is.
  useEffect(() => { if (!spot) return; const at = frame.current?.contentDocument?.getElementById(spot.id); awaited.current = at ? '' : spot.id; at?.scrollIntoView({ block: 'start', behavior: 'smooth' }) }, [frame, spot])
}
/** An address of the shop, taken apart: which language, and what follows it. */
export function insideOf(address: string, langs: Lang[]): { lang: Lang; to: string } | null {
  if (address !== BASE && !address.startsWith(`${BASE}/`)) return null
  const rest = address.slice(BASE.length + 1), first = /^([a-z]{2})(?=\/|\?|$)\/?/.exec(rest), lang = langs.slice(1).find((one) => one === first?.[1])
  return lang ? { lang, to: rest.slice(first![0].length) } : { lang: langs[0]!, to: rest }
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
