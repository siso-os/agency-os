// origin: siso build. The open jobs as plain HTML in the look of the business, without a script. It says only what is open: `door.ts` asks for a page of it.
import { minorDigits } from '@siso-blocks/bos'
import { dateFormat, intlLocale } from '@siso-blocks/ui'
import type { World } from '../base/line.ts'
import type { House, Lang } from '../base/model.ts'
import { dayAt } from '../fields/values.ts'
import { htmlOf, safe } from '../docs/html.ts'
import { opening as begins, type Block } from '../docs/door.ts'
import { FILE_BYTES, MOST_FILES } from '../outside/answer.ts'
import { put, webSheet } from '../outside/web-sheet.ts'
import type { JobAsk, Opening, WorkAs } from './kinds.ts'
import { adOf, hrefOf, JOBS, keepsFor, langsOf, openNow, paySays, say, WORK_SAID } from './jobs.ts'
import { JOB_SAYS } from './site-words.ts'

/** What somebody wrote, as they wrote it: shown again where something is missing. */
export interface Sent { name: string; mail: string; phone: string; words: string; answers: Record<string, string>; keep: boolean; came: string; /** What is missing, in words, and where. */ stop?: { at: string; says: string }; files?: boolean }
export interface JobSite { here: World; house: House; lang: Lang; /** The letters its pages were built with. */ fonts: string; address?: string | undefined; /** Today where the house is. */ day: string; sent?: Sent; shop?: string | undefined }

const dayOf = (day: string, lang: Lang) => dateFormat(intlLocale(lang), { day: 'numeric', month: 'long', year: 'numeric' }).format(dayAt(day) + 43_200_000)
function sheet(site: JobSite, one: Omit<Parameters<typeof webSheet>[1], 'status'> & { status?: number }): Response {
  const { here, house, lang, address, fonts, day } = site
  return webSheet({ house, lang, address, fonts, home: hrefOf(house, lang), langs: langsOf(here, house, day), links: site.shop ? [{ href: site.shop, words: JOB_SAYS[lang].to }] : [] }, one)
}
const titleOf = (site: JobSite, one: Opening) => adOf(site.here, one, site.lang)?.doc.title || one.title
/** "Full time · Leeds · £12 to £14 an hour". */
export function factsOf({ house, lang }: Pick<JobSite, 'house' | 'lang'>, one: Opening): string[] {
  return [say(WORK_SAID[one.work], lang), one.where ?? '', one.far ? JOB_SAYS[lang].far : '', one.pay?.hidden ? '' : paySays(one.pay, house.currency, lang)].filter(Boolean)
}
const rows = (site: JobSite, all: Opening[]) => `<ul class="h-rows">${all.map((one) => `<li><a href="${hrefOf(site.house, site.lang, one.slug)}"><span><b>${safe(titleOf(site, one))}</b><small>${safe(factsOf(site, one).join(' · '))}</small></span></a></li>`).join('')}</ul>`

export function front(site: JobSite): Response {
  const { here, house, lang, day } = site, t = JOB_SAYS[lang], all = openNow(here, day), line = house.hiring?.line?.[lang] || (all.length ? t.line : t.noneLine)
  return sheet(site, { title: `${t.ask}, ${house.name}`, about: line, hidden: !all.length, path: (to) => hrefOf(house, to), body: `<div class="h-hero"><div class="h-in"><h1>${all.length ? t.ask : t.none}</h1><p>${safe(line)}</p></div></div><main class="h-body h-in h-list h-narrow">${all.length ? rows(site, all) : ''}</main>` })
}

const EMPLOYED: Record<WorkAs, string> = { full: 'FULL_TIME', part: 'PART_TIME', hours: 'PER_DIEM', free: 'CONTRACTOR', learn: 'INTERN' }
/** The job as search engines read it (schema.org, JobPosting). */
function posting({ house, address }: JobSite, one: Opening, title: string, html: string): object {
  const whole = (cents: number) => cents / 10 ** minorDigits(house.currency), { pay } = one
  return {
    '@context': 'https://schema.org', '@type': 'JobPosting', title, description: html, datePosted: new Date(one.at).toISOString().slice(0, 10), employmentType: EMPLOYED[one.work], directApply: true, identifier: { '@type': 'PropertyValue', name: house.name, value: one.id },
    hiringOrganization: { '@type': 'Organization', name: house.name, ...(address ? { sameAs: address } : {}) }, ...(one.until ? { validThrough: `${one.until}T23:59:59` } : {}),
    ...(one.where ? { jobLocation: { '@type': 'Place', address: { '@type': 'PostalAddress', addressLocality: one.where } } } : {}), ...(one.far ? { jobLocationType: 'TELECOMMUTE' } : {}),
    ...(pay && !pay.hidden && (pay.from || pay.to) ? { baseSalary: { '@type': 'MonetaryAmount', currency: house.currency, value: { '@type': 'QuantitativeValue', unitText: pay.per.toUpperCase(), ...(pay.from ? { minValue: whole(pay.from) } : {}), ...(pay.to ? { maxValue: whole(pay.to) } : {}) } } } : {}),
  }
}

function field(site: JobSite, ask: JobAsk): string {
  const { sent, lang } = site, t = JOB_SAYS[lang], name = `a-${ask.id}`, had = sent?.answers[ask.id] ?? '', bad = sent?.stop?.at === name ? ' aria-invalid="true" aria-describedby="h-stop" autofocus' : '', must = ask.must ? ' required' : ''
  if (ask.as === 'yes') return `<fieldset data-wide><legend>${safe(ask.words)}</legend>${(['yes', 'no'] as const).map((each, n) => `<label><input type="radio" name="${safe(name)}" value="${each}"${had === each ? ' checked' : ''}${must}${n ? '' : bad}>${t[each]}</label>`).join('')}</fieldset>`
  return `<label data-wide>${safe(ask.words)}${ask.as === 'text' ? `<textarea name="${safe(name)}" maxlength="2000"${must}${bad}>${safe(had)}</textarea>` : `<input name="${safe(name)}" maxlength="300" value="${safe(had)}"${must}${bad}>`}</label>`
}
/** The form under the job. Without a CV too: many good people have none. */
function form(site: JobSite, one: Opening): string {
  const { house, lang, sent } = site, t = JOB_SAYS[lang], stop = sent?.stop, bad = (at: string) => (stop?.at === at ? ' aria-invalid="true" aria-describedby="h-stop" autofocus' : ''), months = keepsFor(house)
  return `<section class="h-write" id="apply"><div class="h-in"><div><h2>${t.apply}</h2><p>${t.writeLine}</p><p>${put(t.keeps, { n: months })}</p></div><form method="post" enctype="multipart/form-data" action="${hrefOf(house, lang, one.slug)}#apply">${stop ? `<p class="h-stop" id="h-stop" role="alert" data-wide>${safe(stop.says)}${sent?.files ? ` ${t.again}` : ''}</p>` : ''}<input type="hidden" name="from" value="${safe(sent?.came ?? '')}"><div class="h-hide" aria-hidden="true"><input name="website" tabindex="-1" autocomplete="off"></div>`
    + `<label data-wide>${t.name}<input name="name" required maxlength="80" autocomplete="name" value="${safe(sent?.name ?? '')}"${bad('name')}></label><label>${t.mail}<input name="mail" type="email" required maxlength="120" autocomplete="email" value="${safe(sent?.mail ?? '')}"${bad('mail')}></label><label>${t.phone}<input name="phone" type="tel" maxlength="40" autocomplete="tel" value="${safe(sent?.phone ?? '')}"></label>`
    + `<label data-wide>${t.words}<textarea name="words" maxlength="4000">${safe(sent?.words ?? '')}</textarea></label>${one.asks.map((ask) => field(site, ask)).join('')}`
    + `<label data-wide>${t.files}<input name="files" type="file" multiple accept="image/*,.pdf,.doc,.docx,.odt,.txt" aria-describedby="h-files"${bad('files')}><small id="h-files">${put(t.filesLine, { n: MOST_FILES, mb: Math.floor(FILE_BYTES / 1_000_000) })}</small></label><label class="h-tick" data-wide><input type="checkbox" name="keep" value="yes"${sent?.keep ? ' checked' : ''}>${t.keep}</label><button class="h-go">${t.send}</button></form></div></section>`
}

/** One job, what it is, and the form. `thanks`: where the answer goes, when it was just sent. */
export function job(site: JobSite, one: Opening, thanks?: string): Response {
  const { here, house, lang, day } = site, t = JOB_SAYS[lang], ad = adOf(here, one, lang)!, title = titleOf(site, one), others = openNow(here, day).filter((each) => each.id !== one.id).slice(0, 6)
  const body = htmlOf(ad.doc.body as Block[], { name: () => '', href: () => undefined, file: (url) => (url.startsWith('kept:') ? `${JOBS}/f/${one.slug}/${encodeURIComponent(url.slice(5))}` : undefined), part: () => '' }).replace(/ data-id="[^"]*"/g, '')
  const facts = [...factsOf(site, one), one.until ? put(t.until, { day: dayOf(one.until, lang) }) : ''].filter(Boolean)
  const side = `<aside class="h-side">${thanks === undefined ? `<a class="h-go" href="#apply">${t.apply}</a>` : ''}${others.length ? `<nav aria-label="${t.also}"><h2>${t.also}</h2>${others.map((each) => `<a href="${hrefOf(house, lang, each.slug)}">${safe(titleOf(site, each))}</a>`).join('')}</nav>` : ''}</aside>`
  const foot = thanks === undefined ? form(site, one) : `<section class="h-write" id="apply"><div class="h-in" role="status"><div><h2>${t.sent}</h2><p>${safe(put(t.sentLine, { reach: thanks }))}</p></div></div></section>`
  return sheet(site, { title: `${title}, ${house.name}`, about: [facts.slice(0, 3).join(' · '), begins(ad.doc.body, 110)].filter(Boolean).join('. '), hidden: thanks !== undefined || !!site.sent, path: (to) => hrefOf(house, to, one.slug), data: posting(site, one, title, body), body: `<main class="h-body h-in h-read"><article><div class="h-crumbs"><a href="${hrefOf(house, lang)}">${t.jobs}</a></div><h1>${safe(title)}</h1><ul class="h-facts">${facts.map((each) => `<li>${safe(each)}</li>`).join('')}</ul><div class="ws-p"${ad.lang === lang ? '' : ` lang="${ad.lang}"`}>${body}</div></article>${side}</main>${foot}` })
}
export function gone(site: JobSite): Response {
  const { here, day, lang } = site, t = JOB_SAYS[lang], all = openNow(here, day)
  return sheet(site, { title: t.gone, status: 404, body: `<main class="h-body h-in h-list h-narrow"><h2>${t.gone}</h2><p>${t.goneLine}</p>${all.length ? `<h2>${t.others}</h2>${rows(site, all)}` : ''}</main>` })
}
/** Every open job with its address in each language, for whoever looks through the web. */
export function map({ here, house, address, day }: Pick<JobSite, 'here' | 'house' | 'address' | 'day'>): Response {
  const base = address?.replace(/\/$/, '') ?? '', all = openNow(here, day), line = (to: string, at?: number) => `<url><loc>${safe(base + to)}</loc>${at ? `<lastmod>${new Date(at).toISOString().slice(0, 10)}</lastmod>` : ''}</url>`
  return new Response(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${langsOf(here, house, day).flatMap((lang) => [line(hrefOf(house, lang)), ...all.filter((one) => adOf(here, one, lang)?.lang === lang).map((one) => line(hrefOf(house, lang, one.slug), one.at))]).join('')}</urlset>`, { headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' } })
}
