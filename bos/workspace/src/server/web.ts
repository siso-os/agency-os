// origin: siso build. One page, open to whoever has its link, without signing in. It is drawn here as plain HTML in the look of the business:
// no script, no way from it to anything else, and once the day is over or somebody shuts it, nothing says that it was ever there.
/// <reference path="../base/raw.d.ts" />
import { isWord, logoTag, wornTag } from '@siso-blocks/bos'
import tokens from '@siso-blocks/ui/tokens/default.css?raw'
import looks from '@siso-blocks/bos/looks.css?raw'
import sheet from '../docs/sheet.css?raw'
import { isOwnDrawing } from '../base/cover.ts'
import type { Box } from '../base/box.ts'
import { called } from '../base/called.ts'
import { nameOf } from '../base/links.ts'
import type { Doc, House, Order } from '../base/model.ts'
import { htmlOf, safe } from '../docs/html.ts'
import { linesOf, type Block } from '../docs/write.ts'
import { tillOf } from '../order-rules/pay.ts'
import { dayKey } from '../fields/values.ts'
import { handedIn } from '../till/door.ts'
import { slipOf, type Slip } from '../till/slip.ts'
import { claimPage, isClaim } from '../evening/pay-page.ts'
import { regionalShop } from '../shop/settings.ts'
import { shopOf } from '../shop/shops.ts'
import type { Keep } from './sql.ts'

/** A picture of the kit by its name, from wherever the pages were built. */
export type Pictures = (name: string) => Promise<{ bytes: Uint8Array<ArrayBuffer>; type: string } | null>
const RANGES = { latin: 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD', 'latin-ext': 'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF', vietnamese: 'U+0102-0103,U+0110-0111,U+0128-0129,U+0168-0169,U+01A0-01A1,U+01AF-01B0,U+0300-0301,U+0303-0304,U+0308-0309,U+0323,U+0329,U+1EA0-1EF9,U+20AB' }
const FACES: Record<string, string> = { 'be-vietnam-pro': 'Be Vietnam Pro', 'bricolage-grotesque': 'Bricolage Grotesque Variable', newsreader: 'Newsreader Variable', nunito: 'Nunito Variable', oswald: 'Oswald Variable', unbounded: 'Unbounded Variable' }
/** As fonts.css draws them beside the others. */
const SIZES: Record<string, string> = { oswald: '104%', unbounded: '80%' }
/** The letters of the business, out of the files its own pages were built with. */
export const facesOf = (files: string[]): string => files.map((file) => { const [, name = '', range = '', weight] = /^(.+?)-(latin-ext|latin|vietnamese)-(\d+|wght)-normal-[\w-]+\.woff2$/.exec(file) ?? []; return FACES[name] ? `@font-face{font-family:'${FACES[name]}';font-weight:${weight === 'wght' ? '200 800' : weight};font-display:swap;${SIZES[name] ? `size-adjust:${SIZES[name]};` : ''}src:url(/assets/${file}) format('woff2');unicode-range:${RANGES[range as keyof typeof RANGES]}}` : '' }).join('')
const PICTURE = /^image\/(png|jpeg|gif|webp|avif)$/
const openChain = (box: Pick<Box, 'one'>, doc: Doc): boolean => {
  const been = new Set<string>()
  for (let at: Doc | undefined = doc; at && !been.has(at.id); at = box.one('doc', at.parent)) {
    if (at.only || at.noAi || at.bin || at.shelf) return false
    been.add(at.id)
  }
  return true
}
export const isOpen = (doc: Doc, today: string) => !!doc.web && !doc.bin && !doc.shelf && !doc.only && !doc.noAi && (!doc.web.until || doc.web.until >= today)
export const webDoc = (box: Box, key: string): Doc | undefined => (/^[\w-]{22,64}$/.test(key) ? box.all('doc').find((one) => one.web?.key === key && isOpen(one, dayKey(Date.now())) && openChain(box, one)) : undefined)

/** The receipt somebody was given a link to, or what they claimed on an evening live and have to pay. */
export const webSale = (box: Box, key: string): Order | undefined => (/^[\w-]{22,64}$/.test(key) ? box.all('order').find((one) => one.web?.key === key && (one.state === 'over' || isClaim(one))) : undefined)
const slipHtml = ({ name, head, title, when, by, rows, foot }: Slip, logo: string, more = '') => `<main class="ws-w-slip"><header>${logo || `<b>${safe(name)}</b>`}${head.map((one) => `<small>${safe(one)}</small>`).join('')}</header><h1>${safe(title)}</h1><p>${safe([when, by].filter(Boolean).join(' · '))}</p><dl>${rows.map(({ kind, left, right }) => `<div data-kind="${kind}"><dt>${safe(left)}</dt><dd>${safe(right ?? '')}</dd></div>`).join('')}</dl>${more ? `<section>${more}</section>` : ''}<footer>${safe(foot)}</footer></main>`

const STYLE = `
@layer theme, kit, app;
html { background: var(--sys-surface); } body { margin: 0; color: var(--sys-ink); font: 400 17px/1.65 var(--sys-font-body); -webkit-text-size-adjust: 100%; } * { box-sizing: border-box; }
.ws-w-cover { block-size: clamp(180px, 34vh, 340px); background: var(--look-wash, var(--sys-action-tint)); overflow: hidden; } .ws-w-cover img { display: block; inline-size: 100%; block-size: 100%; object-fit: cover; }
main { max-inline-size: 760px; margin-inline: auto; padding: 40px 24px 96px; } main .ws-p { font-size: 17px; }
.ws-w-house { display: flex; align-items: center; gap: 10px; color: var(--sys-ink-muted); font-size: 14px; } .ws-w-house b { color: var(--sys-ink); font-weight: 600; } .ws-w-house time { margin-inline-start: auto; } .ws-w-house i { display: grid; place-items: center; inline-size: 28px; block-size: 28px; border-radius: 9px; background: var(--sys-action); color: var(--sys-ink-on-action); font: 650 14px/1 var(--sys-font-display); }
h1 { margin: 34px 0 26px; font: 680 clamp(34px, 7vw, 56px)/1.05 var(--sys-font-display); letter-spacing: -.03em; text-wrap: balance; overflow-wrap: anywhere; }
nav { margin: 0 0 34px; padding: 16px 20px; border-radius: 16px; background: var(--sys-surface-sunken); } nav ol { margin: 0; padding: 0; list-style: none; columns: 2; column-gap: 28px; } nav a { display: block; padding-block: 4px; color: var(--sys-ink); font-size: 15px; text-decoration: none; break-inside: avoid; } nav a:hover { color: var(--sys-action-ink); } nav [data-in] { padding-inline-start: 16px; color: var(--sys-ink-muted); }
.ws-w-gone { display: grid; place-content: center; min-block-size: 100vh; padding: 24px; text-align: center; } .ws-w-gone h1 { margin: 0; }
.ws-w-slip { max-inline-size: 430px; padding-block: 32px 64px; } .ws-w-slip header { display: grid; justify-items: center; gap: 4px; text-align: center; } .ws-w-slip header b { font: 650 22px/1.2 var(--sys-font-display); } .ws-w-slip header small { color: var(--sys-ink-muted); font-size: 14px; } .ws-w-slip h1 { margin: 28px 0 0; font-size: 24px; letter-spacing: -.01em; } .ws-w-slip p { margin: 2px 0 18px; color: var(--sys-ink-muted); font-size: 14px; } .ws-w-slip dl { margin: 0; font-variant-numeric: tabular-nums; }
.ws-w-slip dl div { display: flex; justify-content: space-between; gap: 16px; padding-block: 3px; font-size: 16px; } .ws-w-slip dt { min-inline-size: 0; overflow-wrap: anywhere; } .ws-w-slip dd { margin: 0; white-space: nowrap; } .ws-w-slip [data-kind="more"] { color: var(--sys-ink-muted); font-size: 14px; padding-inline-start: 12px; } .ws-w-slip [data-kind="rule"] { margin-block: 10px; padding: 0; border-block-start: 1px solid var(--sys-line); } .ws-w-slip [data-kind="total"] { font: 680 22px/1.3 var(--sys-font-display); padding-block: 8px; } .ws-w-slip footer { margin-block-start: 28px; text-align: center; } .ws-w-slip section { margin-block-start: 22px; } .ws-w-slip section > p { font-size: 16px; color: var(--sys-ink); } .ws-w-slip h2 { margin: 0 0 8px; font: 650 20px/1.3 var(--sys-font-display); } .ws-w-slip svg { display: block; inline-size: 220px; margin-block: 12px; } .ws-w-slip section dd { text-align: end; font-weight: 600; }
@media (max-width: 560px) { nav ol { columns: 1; } main { padding-block-start: 26px; } nav a { padding-block: 9px; } }
@media print { nav, .ws-w-cover { display: none; } main { max-inline-size: none; padding: 0; } h1 { margin-block: 14px 18px; font-size: 26pt; } }`
/** Nothing but pictures and the look: whatever a person managed to write into the page, it cannot do anything. */
const WEB_CSP = "default-src 'none'; img-src 'self' https: data:; font-src 'self'; media-src 'self' https:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
const WEB_CSP_ZERO_EGRESS = "default-src 'none'; img-src 'self' data:; font-src 'self'; media-src 'self'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
const headersOf = () => ({ 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow', 'referrer-policy': 'no-referrer', 'x-content-type-options': 'nosniff', 'content-security-policy': process.env.ZERO_EGRESS?.trim() === '1' ? WEB_CSP_ZERO_EGRESS : WEB_CSP })
const paper = (house: House, title: string, body: string, fonts: string, status = 200) => new Response(`<!doctype html><html lang="${house.lang}" ${wornTag(house.look, house.letters, house)}${house.mode === 'system' ? '' : ` data-mode="${safe(house.mode)}"`}><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${safe(title)}</title><style>${fonts}${tokens}${looks}${sheet}${STYLE}</style></head><body>${body}</body></html>`, { status, headers: headersOf() })
export const file = ({ bytes, type }: { bytes: Uint8Array<ArrayBuffer>; type: string }) => new Response(bytes, { headers: { 'content-type': type, 'content-disposition': 'inline', 'x-content-type-options': 'nosniff', 'content-security-policy': 'sandbox', 'cache-control': 'private, max-age=300', 'referrer-policy': 'no-referrer' } })

export async function web(request: Request, box: Box, keep: Keep, pictures: Pictures = async () => null, fonts = ''): Promise<Response> {
  const [, key = '', what, id = ''] = /^\/p\/([^/]+)(?:\/(f|cover)(?:\/([\w-]{1,80}))?)?$/.exec(new URL(request.url).pathname) ?? [], house = box.one('house', 'house')!, vi = house.lang === 'vi', doc = webDoc(box, key)
  if (request.method !== 'GET' && request.method !== 'HEAD') return new Response(null, { status: 405, headers: { allow: 'GET, HEAD' } })
  const gone = () => paper(house, vi ? 'Trang không mở' : 'Not open', `<div class="ws-w-gone"><h1>${vi ? 'Trang này không mở, hoặc không còn mở nữa.' : 'This page is not open, or not any more.'}</h1></div>`, fonts, 404)
  const sold = doc || what ? undefined : webSale(box, key)
  if (sold && isClaim(sold)) { const { slip, more } = claimPage(house, sold, tillOf(box).order(sold), regionalShop(shopOf(box, sold.placed?.shop)?.shop, box.pack), Date.now()); return paper(house, `${slip.title}, ${house.name}`, slipHtml(slip, logoTag(house.logo, house.name, 34, house.mode === 'system' ? undefined : house.mode), more), fonts) }
  if (sold) { const slip = slipOf(house, sold, tillOf(box).order(sold), house.lang, called(box.one('person', sold.steps.at(-1)?.by)), handedIn(box, sold.id)); return paper(house, `${slip.title}, ${house.name}`, slipHtml(slip, logoTag(house.logo, house.name, 34, house.mode === 'system' ? undefined : house.mode)), fonts) }
  if (!doc) return gone()
  if (what === 'cover') { const found = doc.cover ? await pictures(doc.cover) : null; return found ? file(found) : new Response(null, { status: 404 }) }
  if (what === 'f') {
    const one = JSON.stringify([doc.body, doc.cover]).includes(JSON.stringify(`kept:${id}`)) ? await keep.file(id) : null
    return one && (PICTURE.test(one.type) || /^(audio|video)\/[\w.+-]+$/.test(one.type)) ? file(one) : new Response(null, { status: 404 })
  }
  const blocks = doc.body as Block[], heads = linesOf(blocks, nameOf(box)).filter((one) => one.type === 'heading' && one.text && one.level < 4), top = Math.min(...heads.map((one) => one.level)), today = dayKey(Date.now()), link = (of: string, at: string) => { const other = of === 'doc' ? box.one('doc', at) : undefined; return other && isOpen(other, today) ? `/p/${other.web!.key}` : undefined }
  const body = htmlOf(blocks, { name: nameOf(box), href: link, file: (url) => (url.startsWith('kept:') ? `/p/${key}/f/${encodeURIComponent(url.slice(5))}` : undefined), part: (block) => { const to = block.type === 'page' || block.type === 'part' ? link('doc', String(block.props?.doc)) : undefined; return to ? `<a href="${safe(to)}">${safe(box.one('doc', String(block.props!.doc))?.title)}</a>` : '' } }).replace(/ data-id="/g, ' id="b-')
  const own = doc.cover && (/^data:image\/(png|jpeg|webp|avif);base64,[\w+/=]+$/.test(doc.cover) || /^https:\/\/[^\s"'<>]+$/.test(doc.cover)) ? doc.cover : doc.cover && !isOwnDrawing(doc.cover) && (await pictures(doc.cover)) ? `/p/${key}/cover` : ''
  return paper(house, `${doc.title}, ${house.name}`, `${doc.cover ? `<div class="ws-w-cover">${own ? `<img src="${safe(own)}" alt="" style="object-position:50% ${Math.round(doc.coverAt ?? 50)}%">` : ''}</div>` : ''}<main><div class="ws-w-house">${logoTag(house.logo, house.name, 28, house.mode === 'system' ? undefined : house.mode) || `<i aria-hidden="true">${safe([...house.name][0] ?? '')}</i>`}${isWord(house.logo) ? '' : `<b>${safe(house.name)}</b>`}<time>${safe(new Intl.DateTimeFormat(vi ? 'vi-VN' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' }).format(doc.at))}</time></div><h1>${safe(doc.title)}</h1>${heads.length > 3 ? `<nav><ol>${heads.map((one) => `<li><a href="#b-${safe(one.id)}"${one.level > top ? ' data-in' : ''}>${safe(one.text)}</a></li>`).join('')}</ol></nav>` : ''}<div class="ws-p">${body}</div></main>`, fonts)
}
