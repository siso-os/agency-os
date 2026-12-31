// origin: siso build. The pages of our letters on the web, as plain HTML without a script: where somebody signs up, an old letter to read, and where they say yes or leave.
import type { World } from '../base/line.ts'
import type { House, Lang } from '../base/model.ts'
import { htmlOf, safe } from '../docs/html.ts'
import { opening, type Block } from '../docs/door.ts'
import { put, webSheet } from '../outside/web-sheet.ts'
import type { Newsletter } from './kinds.ts'
import { docFor, hrefOf, LANGS, NEWS } from './letters.ts'
import { NEWS_SAYS } from './site-words.ts'

export interface NewsSite {
  here: World; house: House; lang: Lang; fonts: string; address?: string | undefined; zone: string
  /** Mail leaves this house, and the owner lets people sign up here. */ open: boolean
  /** The shop, where there is one. */ shop?: string
  /** What somebody typed, and why it did not go through. */ typed?: { mail: string; name: string; stop?: 'noMail' | 'slow' | 'failed' }
}
/** What is out, the newest first. */
export const outNow = (here: World): Newsletter[] => here.all('newsletter').filter((one) => one.out).sort((a, z) => z.out!.at - a.out!.at)

const sheet = (site: NewsSite, one: { title: string; about?: string; path?: (lang: Lang) => string; body: string; status?: number; hidden?: boolean }): Response => {
  const { house, lang, fonts, address, shop } = site, t = NEWS_SAYS[lang]
  return webSheet({ house, lang, fonts, address, home: hrefOf(house, lang), langs: LANGS, links: shop ? [{ href: shop, words: t.to }] : [] }, { ...one, path: one.path ?? ((to) => hrefOf(house, to)) })
}
const day = (site: NewsSite, at: number) => new Intl.DateTimeFormat(site.lang === 'vi' ? 'vi-VN' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: site.zone }).format(at)
const rows = (site: NewsSite, all: readonly Newsletter[]) => `<ul class="h-rows">${all.flatMap((one) => { const said = docFor(site.here, one, site.lang); return said ? [`<li><a href="${hrefOf(site.house, site.lang, one.slug)}"><span><b>${safe(said.doc.title)}</b><small>${day(site, one.out!.at)}</small></span></a></li>`] : [] }).join('')}</ul>`
function form(site: NewsSite, small = false): string {
  const { house, lang, typed } = site, t = NEWS_SAYS[lang]; if (!site.open) return ''
  return `<section class="h-write" id="get"><div class="h-in"><div><h2>${small ? t.next : t.go}</h2>${small ? `<p>${safe(house.news?.line?.[lang] || t.line)}</p>` : ''}<p>${t.oneOut}</p></div><form method="post" action="${hrefOf(house, lang)}#get">${typed?.stop ? `<p class="h-stop" id="h-stop" role="alert" data-wide>${t[typed.stop]}</p>` : ''}<div class="h-hide" aria-hidden="true"><input name="website" tabindex="-1" autocomplete="off"></div>`
    + `<label>${t.mail}<input name="mail" type="email" required maxlength="254" autocomplete="email" value="${safe(typed?.mail ?? '')}"${typed?.stop === 'noMail' ? ' aria-invalid="true" aria-describedby="h-stop" autofocus' : ''}></label><label>${t.name}<input name="name" maxlength="80" autocomplete="name" placeholder="${t.nameMaybe}" value="${safe(typed?.name ?? '')}"></label><button class="h-go">${t.go}</button></form></div></section>`
}
export function front(site: NewsSite): Response {
  const { here, house, lang } = site, t = NEWS_SAYS[lang], line = house.news?.line?.[lang] || t.line, all = outNow(here).slice(0, 60)
  return sheet(site, { title: put(t.ask, { house: house.name }), about: line, hidden: !site.open && !all.length, body: `<div class="h-hero"><div class="h-in"><h1>${safe(put(t.ask, { house: house.name }))}</h1><p>${safe(line)}</p></div></div>${form(site)}${all.length ? `<main class="h-body h-in h-list h-narrow"><h2>${t.olds}</h2>${rows(site, all)}</main>` : ''}` })
}
/** One letter to read, once it is out. */
export function letterPage(site: NewsSite, one: Newsletter): Response {
  const said = docFor(site.here, one, site.lang); if (!said) return gone(site)
  const blocks = said.doc.body as Block[], others = outNow(site.here).filter((each) => each.id !== one.id).slice(0, 5), t = NEWS_SAYS[site.lang]
  const body = htmlOf(blocks, { name: () => '', href: () => undefined, file: (url) => (url.startsWith('kept:') ? `${NEWS}/f/${one.slug}/${encodeURIComponent(url.slice(5))}` : undefined), part: () => '' }).replace(/ data-id="[^"]*"/g, '')
  // A link that stands alone in its line is the button of the letter, on the web too.
  const read = body.replace(/(<p[^>]*>)<a ([^>]*>[^<]*<\/a><\/p>)/g, '$1<a class="h-go" $2')
  const side = `<aside class="h-side">${site.open ? `<a class="h-go" href="#get">${t.go}</a>` : ''}${others.length ? `<nav aria-label="${t.olds}"><h2>${t.olds}</h2>${others.flatMap((each) => { const had = docFor(site.here, each, site.lang); return had ? [`<a href="${hrefOf(site.house, site.lang, each.slug)}">${safe(had.doc.title)}</a>`] : [] }).join('')}</nav>` : ''}</aside>`
  return sheet(site, { title: said.doc.title, about: opening(blocks, 160), path: (to) => hrefOf(site.house, to, one.slug), body: `<main class="h-body h-in h-read"><article><h1>${safe(said.doc.title)}</h1><p class="h-facts">${day(site, one.out!.at)}</p><div class="ws-p">${read}</div></article>${side}</main>${form(site, true)}` })
}
/** One thing said, and at most one press. */
const says = (site: NewsSite, title: string, line: string, press?: { to: string; name: string; words: string }, status = 200) => sheet(site, { title, status, hidden: true, body: `<div class="h-hero"><div class="h-in" role="status"><h1>${safe(title)}</h1><p>${safe(line)}</p>${press ? `<form method="post" action="${safe(press.to)}"><button class="h-go" name="${press.name}" value="1">${safe(press.words)}</button></form>` : ''}</div></div>` })
export const looksIn = (site: NewsSite, mail: string) => { const t = NEWS_SAYS[site.lang]; return says(site, t.look, put(t.lookLine, { mail })) }
export const askYes = (site: NewsSite, mail: string, to: string) => { const t = NEWS_SAYS[site.lang]; return says(site, t.yesHead, put(t.yesLine, { mail }), { to, name: 'yes', words: t.yes }) }
export const isIn = (site: NewsSite, mail: string) => { const t = NEWS_SAYS[site.lang]; return says(site, t.isIn, put(t.isInLine, { mail })) }
export const askOut = (site: NewsSite, mail: string, to: string) => { const t = NEWS_SAYS[site.lang]; return says(site, t.out, put(t.outLine, { mail }), { to, name: 'out', words: t.outGo }) }
export const isOut = (site: NewsSite, mail: string, to?: string) => { const t = NEWS_SAYS[site.lang]; return says(site, t.isOut, put(t.isOutLine, { mail }), to ? { to, name: 'again', words: t.again } : undefined) }
export const tooOld = (site: NewsSite) => { const t = NEWS_SAYS[site.lang]; return says(site, t.old, t.oldLine, undefined, 404) }
export function gone(site: NewsSite): Response {
  const t = NEWS_SAYS[site.lang], all = outNow(site.here).slice(0, 5)
  return sheet(site, { title: t.gone, status: 404, body: `<main class="h-body h-in h-list h-narrow"><h2>${t.gone}</h2><p>${t.goneLine}</p>${all.length ? `<h2>${t.olds}</h2>${rows(site, all)}` : ''}</main>` })
}
