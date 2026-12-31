/// <reference path="../base/raw.d.ts" />
// origin: siso build. A page of ours on the web as plain HTML in the look of the business, without a script: the help centre and the open jobs are made of it.
import { isWord, logoTag, wornTag } from '@siso-blocks/bos'
import tokens from '@siso-blocks/ui/tokens/default.css?raw'
import looks from '@siso-blocks/bos/looks.css?raw'
import prose from '../docs/sheet.css?raw'
import type { House, Lang } from '../base/model.ts'
import type { World } from '../base/line.ts'
import { safe } from '../docs/html.ts'
import { renderJsonLdScript, type JsonLdObject } from './json-ld.ts'
import css from './web-sheet.css?raw'
import { landing, type Landing, type PublicHost } from './sections/sections.ts'
import sectionsCss from './sections/sections.css?raw'

const HEADERS = { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'referrer-policy': 'strict-origin-when-cross-origin', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; img-src 'self' https: data:; font-src 'self'; media-src 'self' https:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'" }
const mode = (house: House) => (house.mode === 'system' ? undefined : house.mode)
/** What each language calls itself, on the way to it. */
const CALLED: Record<Lang, string> = { en: 'English', vi: 'Tiếng Việt' }

/** One sentence with its facts; "one|many" by `n`. */
export const put = (words: string, facts: Record<string, string | number>): string => { const [one = '', many = one] = words.split('|'); return (Number(facts.n) === 1 ? one : many).replace(/\{(\w+)\}/g, (_, key: string) => String(facts[key] ?? '')) }

/** A picture or a film that stands on one of these pages of Docs, and nothing else that is kept here. */
export async function fileIn(here: World, keep: { file: (id: string) => Promise<{ bytes: Uint8Array<ArrayBuffer>; type: string } | null> }, docs: readonly (string | undefined)[], id: string): Promise<Response | undefined> {
  const file = /^[\w-]{1,80}$/.test(id) && docs.some((doc) => JSON.stringify(here.one('doc', doc)?.body ?? null).includes(JSON.stringify(`kept:${id}`))) ? await keep.file(id) : null
  return file && /^(image\/(png|jpeg|gif|webp|avif)|(audio|video)\/[\w.+-]+)$/.test(file.type) ? new Response(file.bytes, { headers: { 'content-type': file.type, 'content-disposition': 'inline', 'x-content-type-options': 'nosniff', 'content-security-policy': 'sandbox', 'cache-control': 'public, max-age=3600' } }) : undefined
}

export interface WebSheet { house: House; lang: Lang; /** The letters its pages were built with. */ fonts: string; /** The address of the house, where it has one. */ address?: string | undefined; /** Where its name leads. */ home: string; langs: readonly Lang[]; links?: { href: string; words: string }[] }
export function webSheet({ house, lang, address, fonts, home, langs, links = [] }: WebSheet, { title, about, body, path, status = 200, hidden, data, sections }: { title: string; about?: string; body: string; /** What it is called in the other languages, or nothing where it is not there. */ path?: (lang: Lang) => string | undefined; status?: number; hidden?: boolean; /** What search engines read of it (schema.org). */ data?: object; sections?: boolean }): Response {
  const at = path?.(lang), full = (to: string) => `${address?.replace(/\/$/, '') ?? ''}${to}`
  const others = langs.filter((one) => one !== lang).flatMap((one) => { const to = path?.(one); return to ? [{ lang: one, to }] : [] })
  const head = [`<title>${safe(title)}</title>`, `<link rel="icon" href="${house.icon ? `/app/icon/192.png?v=${safe(house.icon)}` : 'data:,'}">`, about ? `<meta name="description" content="${safe(about)}">` : '', hidden || status !== 200 ? '<meta name="robots" content="noindex">' : '', address && at && !hidden ? `<link rel="canonical" href="${safe(full(at))}">${others.map((one) => `<link rel="alternate" hreflang="${one.lang}" href="${safe(full(one.to))}">`).join('')}<meta property="og:title" content="${safe(title)}">${about ? `<meta property="og:description" content="${safe(about)}">` : ''}` : '', data ? renderJsonLdScript(data as JsonLdObject) : ''].join('')
  const top = `<header class="h-top h-in"><a href="${home}">${logoTag(house.logo, house.name, 30, mode(house)) || `<i aria-hidden="true">${safe([...house.name][0] ?? '')}</i>`}${isWord(house.logo) ? '' : `<span>${safe(house.name)}</span>`}</a><nav>${links.map((one) => `<a href="${safe(one.href)}">${safe(one.words)}</a>`).join('')}${others.map((one) => `<a href="${safe(one.to)}" hreflang="${one.lang}" lang="${one.lang}">${CALLED[one.lang]}</a>`).join('')}</nav></header>`
  return new Response(`<!doctype html><html lang="${lang}" ${wornTag(house.look, house.letters, house)}${mode(house) ? ` data-mode="${safe(house.mode)}"` : ''}><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${head}<style>${fonts}${tokens}${looks}${prose}${css}${sections ? sectionsCss : ''}</style></head><body>${top}${body}<footer class="h-foot"><div class="h-in">${safe(house.name)}</div></footer></body></html>`, { status, headers: HEADERS })
}

/** Caller supplies the approved projection and tenant-scoped destinations. No draft reader here. */
export function landingSheet(sheet: WebSheet, title: string, page: Landing, host: Extract<PublicHost, { demo: false }>): Response {
  const { body, links } = landing(page, host)
  return webSheet({ ...sheet, links }, { title, body, sections: true })
}
