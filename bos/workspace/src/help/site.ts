// origin: siso build. The help centre as plain HTML in the look of the business, without a script. It says only what is open: `door.ts` asks for a page of it.
import { isMark, markSvg } from '@siso-blocks/bos/marks'
import type { Doc, House, Lang } from '../base/model.ts'
import type { World } from '../base/line.ts'
import { nameOf } from '../base/links.ts'
import type { Box } from '../base/box.ts'
import { htmlOf, safe } from '../docs/html.ts'
import { linesOf, opening, type Block } from '../docs/door.ts'
import { put, webSheet } from '../outside/web-sheet.ts'
import type { HelpPage } from './kinds.ts'
import { docFor, HELP, hrefOf, langsOf, lookUp, openPages, readsOf, shelfName, shelvesOf } from './pages.ts'
import { SAYS } from './site-words.ts'

/** What somebody wrote to us, as they wrote it: shown again where something is missing. */
export interface Note { name: string; reach: string; words: string; of?: string; stop?: 'reach' | 'words' | 'slow' | 'failed'; sent?: boolean }
export interface Site { here: World; house: House; lang: Lang; /** The letters its pages were built with. */ fonts: string; /** The address of the house, where it has one. */ address?: string | undefined; now: number; note?: Note; /** Where the shop is, when there is one. */ shop?: string | undefined }
/** So many answers of a shelf stand on the first page. */
const FEW = 5

const mark = (name: string | undefined) => (name && isMark(name) ? markSvg(name, { colour: 'var(--sys-action-ink)', ground: 'var(--sys-surface)' }, 36) : '')
function sheet(site: Site, one: Omit<Parameters<typeof webSheet>[1], 'status'> & { status?: number }): Response {
  const { here, house, lang, address, fonts } = site, t = SAYS[lang]
  return webSheet({ house, lang, address, fonts, home: hrefOf(house, lang), langs: langsOf(here, house), links: site.shop ? [{ href: site.shop, words: t.to }] : [] }, one)
}
const finder = (site: Site, q = '') => { const t = SAYS[site.lang]; return `<form class="h-find" role="search" method="get" action="${hrefOf(site.house, site.lang)}"><label class="h-hide" for="q">${t.find}</label><input id="q" name="q" type="search" value="${safe(q)}" maxlength="200" placeholder="${t.find}" autocomplete="off" enterkeyhint="search"><button class="h-go">${t.go}</button></form>` }
const small = (site: Site, q = '') => `<div class="h-hero h-small"><div class="h-in">${finder(site, q)}</div></div>`
/** The form at the foot. A person reads it: it lands in the inbox like any other talk. */
function writes(site: Site, about?: { slug: string; title: string }, first = ''): string {
  const { house, lang, note } = site, t = SAYS[lang]
  if (house.help?.shut) return ''
  if (note?.sent) return `<section class="h-write" id="write"><div class="h-in" role="status"><div><h2>${t.sent}</h2><p>${safe(put(t.sentLine, { reach: note.reach }))}</p></div></div></section>`
  const stop = note?.stop && { reach: t.needReach, words: t.needWords, slow: t.slow, failed: t.failed }[note.stop], bad = (name: Note['stop']) => (note?.stop === name ? ' aria-invalid="true" aria-describedby="h-stop" autofocus' : '')
  return `<section class="h-write" id="write"><div class="h-in"><div><h2>${t.write}</h2><p>${t.writeLine}</p></div><form method="post" action="${hrefOf(house, lang)}write#write">${stop ? `<p class="h-stop" id="h-stop" role="alert" data-wide>${stop}</p>` : ''}${about ? `<input type="hidden" name="of" value="${safe(about.slug)}">` : ''}<div class="h-hide" aria-hidden="true"><input name="website" tabindex="-1" autocomplete="off"></div><label data-wide>${t.words}<textarea name="words" required maxlength="2000"${bad('words')}>${safe(note?.words ?? first)}</textarea></label><label>${t.name}<input name="name" maxlength="80" autocomplete="name" value="${safe(note?.name ?? '')}"></label><label>${t.reach}<input name="reach" required maxlength="120" autocomplete="email" value="${safe(note?.reach ?? '')}"${bad('reach')}></label><button class="h-go">${t.send}</button></form></div></section>`
}
const rows = (site: Site, all: { page: HelpPage; doc: Doc }[], lines = false) => `<ul class="h-rows">${all.map(({ page, doc }) => `<li><a href="${hrefOf(site.house, site.lang, page.slug)}"><span>${lines ? `<b>${safe(doc.title)}</b><small>${safe(opening(doc.body, 120))}</small>` : safe(doc.title)}</span></a></li>`).join('')}</ul>`
const written = (site: Site, pages: HelpPage[]) => pages.flatMap((page) => { const found = docFor(site.here, page, site.lang); return found ? [{ page, doc: found.doc }] : [] })

/** The first page: the question, and the shelves under it. */
export function front(site: Site): Response {
  const { here, house, lang } = site, t = SAYS[lang], all = written(site, openPages(here)), shelves = shelvesOf(here).map((shelf) => ({ id: shelf.id, name: shelfName(shelf, lang), mark: shelf.mark, in: all.filter((one) => one.page.shelf === shelf.id) })).filter((one) => one.in.length)
  const loose = all.filter((one) => !shelves.some((shelf) => shelf.id === one.page.shelf)), often = all.length > 8 ? [...all].sort((a, z) => readsOf(z.page, site.now) - readsOf(a.page, site.now)).filter((one) => readsOf(one.page, site.now) > 0).slice(0, 4) : []
  const box = (name: string, icon: string, some: typeof all, id = '') => `<section${id ? ` id="s-${safe(id)}"` : ''}><h2>${icon}${safe(name)}</h2>${rows(site, some.slice(0, FEW))}${some.length > FEW ? `<a class="h-all" href="${hrefOf(house, lang)}?shelf=${encodeURIComponent(id)}">${put(t.more, { n: some.length })}</a>` : ''}</section>`
  const boxes = [...(often.length ? [box(t.often, mark('wins'), often)] : []), ...shelves.map((one) => box(one.name, mark(one.mark), one.in, one.id)), ...(loose.length ? [box(shelves.length ? t.other : t.all, '', loose, 'other')] : [])]
  return sheet(site, { title: `${t.home}, ${house.name}`, about: house.help?.line?.[lang] || t.line, path: (to) => hrefOf(house, to), body: `<div class="h-hero"><div class="h-in"><h1>${t.ask}</h1><p>${safe(house.help?.line?.[lang] || t.line)}</p>${finder(site)}</div></div><main class="h-body h-in"><div class="h-shelves">${boxes.join('')}</div></main>${writes(site)}` })
}
/** All of one shelf. */
export function shelfPage(site: Site, id: string): Response | undefined {
  const { here, house, lang } = site, t = SAYS[lang], shelf = here.one('helpshelf', id), all = written(site, openPages(here)).filter((one) => (shelf ? one.page.shelf === id : id === 'other' && !here.one('helpshelf', one.page.shelf)))
  if (!all.length) return
  const name = shelf ? shelfName(shelf, lang) : t.other
  return sheet(site, { title: `${name}, ${house.name}`, path: (to) => `${hrefOf(house, to)}?shelf=${encodeURIComponent(id)}`, body: `${small(site)}<main class="h-body h-in h-list"><h2>${mark(shelf?.mark)}${safe(name)}</h2>${rows(site, all, true)}</main>${writes(site)}` })
}
/** What was looked for. `knows`: something was found. */
export function found(site: Site, q: string): { page: Response; knows: boolean } {
  const { here, house, lang } = site, t = SAYS[lang], hits = lookUp(here, q, lang).slice(0, 12), title = hits.length ? put(t.found, { n: hits.length, q }) : put(t.none, { q })
  return { knows: hits.length > 0, page: sheet(site, { title: `${title}, ${house.name}`, hidden: true, path: (to) => `${hrefOf(house, to)}?q=${encodeURIComponent(q)}`, body: `${small(site, q)}<main class="h-body h-in h-list"><h2>${safe(title)}</h2>${hits.length ? rows(site, hits, true) : `<p>${t.noneLine}</p>`}</main>${writes(site, undefined, hits.length ? '' : q)}` }) }
}
/** One answer. `said`: what they just told us about it. */
export function answer(site: Site, page: HelpPage, said?: 'yes' | 'no'): Response {
  const { here, house, lang, now } = site, t = SAYS[lang], { doc, lang: spoken } = docFor(here, page, lang)!, shelf = here.one('helpshelf', page.shelf), name = nameOf(here as Box), pages = openPages(here), blocks = doc.body as Block[]
  const outside = (of: string, id: string): string => (of === 'doc' || of === 'day' ? name(of, id) : ''), link = (of: string, id: string) => { const to = of === 'doc' ? pages.find((one) => Object.values(one.docs).includes(id)) : undefined; return to ? hrefOf(house, lang, to.slug) : undefined }
  const heads = linesOf(blocks, outside).filter((one) => one.type === 'heading' && one.text && one.level < 4), top = Math.min(...heads.map((one) => one.level)), also = written(site, pages.filter((one) => one.id !== page.id && one.shelf === page.shelf)).slice(0, 6)
  const body = htmlOf(blocks, { name: outside, href: link, file: (url) => (url.startsWith('kept:') ? `${HELP}/f/${page.slug}/${encodeURIComponent(url.slice(5))}` : undefined), part: (block) => { const id = String(block.props?.doc ?? ''), to = block.type === 'page' || block.type === 'part' ? link('doc', id) : undefined; return to ? `<a href="${safe(to)}">${safe(here.one('doc', id)?.title)}</a>` : '' } }).replace(/ data-id="/g, ' id="b-')
  const day = new Intl.DateTimeFormat(lang === 'vi' ? 'vi-VN' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric', ...(house.zone ? { timeZone: house.zone } : {}) }).format(Math.min(doc.at, now))
  const told = said === 'yes' ? `<div class="h-helped" id="told" role="status"><b>${t.thanks}</b></div>` : said === 'no' ? `<div class="h-helped" id="told" role="status"><b>${t.sorry}</b></div>` : `<div class="h-helped" id="told"><b id="h-ask">${t.helped}</b><form method="post" action="${hrefOf(house, lang, page.slug)}#told" aria-labelledby="h-ask"><button name="helped" value="yes">${t.yes}</button><button name="helped" value="no">${t.no}</button></form></div>`
  const side = [heads.length > 2 ? `<nav aria-label="${t.onPage}"><h2>${t.onPage}</h2>${heads.map((one) => `<a href="#b-${safe(one.id)}"${one.level > top ? ' data-in' : ''}>${safe(one.text)}</a>`).join('')}</nav>` : '', also.length ? `<nav aria-label="${t.also}"><h2>${t.also}</h2>${also.map((one) => `<a href="${hrefOf(house, lang, one.page.slug)}">${safe(one.doc.title)}</a>`).join('')}</nav>` : ''].join('')
  return sheet(site, { title: `${doc.title}, ${house.name}`, about: opening(doc.body, 155, outside), hidden: !!said, path: (to) => hrefOf(house, to, page.slug), body: `${small(site)}<main class="h-body h-in h-read"><article><div class="h-crumbs"><a href="${hrefOf(house, lang)}">${t.home}</a>${shelf ? `<a href="${hrefOf(house, lang)}?shelf=${encodeURIComponent(shelf.id)}">${safe(shelfName(shelf, lang))}</a>` : ''}</div><h1>${safe(doc.title)}</h1><p class="h-when">${safe(put(t.changed, { day }))}</p><div class="ws-p"${spoken === lang ? '' : ` lang="${spoken}"`}>${body}</div>${told}</article>${side ? `<aside class="h-side">${side}</aside>` : ''}</main>${writes(site, { slug: page.slug, title: doc.title })}` })
}
export function gone(site: Site): Response {
  const t = SAYS[site.lang], open = openPages(site.here).length > 0
  return sheet(site, { title: open ? t.gone : t.shut, status: 404, body: `${open ? small(site) : ''}<main class="h-body h-in h-list"><h2>${open ? t.gone : t.shut}</h2>${open ? `<p>${t.goneLine}</p>` : ''}</main>${open ? writes(site) : ''}` })
}
/** Every answer with its address in each language, for whoever looks through the web. */
export function map({ here, house, address }: Pick<Site, 'here' | 'house' | 'address'>): Response {
  const base = address?.replace(/\/$/, '') ?? '', langs = langsOf(here, house), pages = openPages(here), line = (to: string, at?: number) => `<url><loc>${safe(base + to)}</loc>${at ? `<lastmod>${new Date(at).toISOString().slice(0, 10)}</lastmod>` : ''}</url>`
  const all = langs.flatMap((lang) => [line(hrefOf(house, lang)), ...pages.flatMap((page) => { const doc = here.one('doc', page.docs[lang]); return doc && !doc.bin ? [line(hrefOf(house, lang, page.slug), doc.at)] : [] })])
  return new Response(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${all.join('')}</urlset>`, { headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' } })
}
