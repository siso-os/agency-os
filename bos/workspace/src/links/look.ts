// origin: siso build. What a link says about itself, so it can stand as a card: its title, its picture, whose site it is. No page needed.
import { fold } from '../base/fold.ts'
import type { Linked, Reached } from '../base/model.ts'
import { tagsOf, unwritten, wordsOf } from '../website/read.ts'

type Reach = (address: string) => Promise<Reached>
const neat = (text = '') => unwritten(text).replace(/\s+/g, ' ').trim(), short = (text: string, most: number) => (text.length > most ? `${text.slice(0, most - 1).replace(/\s+\S*$/, '')}…` : text)
export const siteOf = (url: string) => { try { return new URL(url).hostname.replace(/^www\./, '') } catch { return url } }
/** The end of an address as words: "/how-we-roast.html" is "How we roast". The site's own name when it says nothing. */
export function endOf(url: string): string {
  try { const last = decodeURIComponent(new URL(url).pathname.split('/').filter(Boolean).at(-1) ?? '').replace(/\.\w{2,5}$/, '').replace(/[-_+]+/g, ' ').trim(); if (/\p{L}{3}/u.test(last) && last.length < 90) return last[0]!.toUpperCase() + last.slice(1) } catch { /* its site, then */ }
  return siteOf(url)
}

/** `about` is where its house says the title and who made it, in a few lines instead of a whole page. */
const FILMS: [RegExp, (id: string) => { plays: string; about: string; picture?: string }][] = [
  [/^https?:\/\/(?:(?:www\.|m\.)?youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^#]*&)?v=|shorts\/|live\/|embed\/)|youtu\.be\/)([\w-]{11})(?![\w-])/i, (id) => ({ plays: `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`, about: `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}`, picture: `https://i.ytimg.com/vi/${id}/hqdefault.jpg` })],
  [/^https?:\/\/(?:www\.)?vimeo\.com\/(\d{5,12})(?!\d)/i, (id) => ({ plays: `https://player.vimeo.com/video/${id}?autoplay=1`, about: `https://vimeo.com/api/oembed.json?width=960&url=${encodeURIComponent(`https://vimeo.com/${id}`)}` })],
  [/^https?:\/\/(?:www\.)?loom\.com\/share\/([\da-f]{32})/i, (id) => ({ plays: `https://www.loom.com/embed/${id}?autoplay=1`, about: `https://www.loom.com/v1/oembed?url=${encodeURIComponent(`https://www.loom.com/share/${id}`)}` })],
]
/** A film that can play where the link stands. */
export const filmIn = (url: string) => { for (const [is, one] of FILMS) { const id = is.exec(url)?.[1]; if (id) return one(id) } return undefined }

/** The addresses in a message, each once. One that ends a sentence leaves the full stop behind. */
export function linksIn(text: string, most = 3): string[] {
  const all = [...text.replace(/`[^`]*`/g, ' ').matchAll(/https?:\/\/[^\s<>"'`]+/g)].map(([one]) => { let url = one.replace(/[.,;:!?…]+$/, ''); while (/[)\]]$/.test(url) && url.split(/[([]/).length < url.split(/[)\]]/).length) url = url.slice(0, -1); return url })
  return [...new Set(all)].filter((one) => /^https?:\/\/[^/]*\.[^/]/.test(one)).slice(0, most)
}

const ICON = /(?:^|\s)(?:shortcut icon|icon|apple-touch-icon)(?:-precomposed)?(?:\s|$)/i
/** What the head of a page says. A page that says nothing gives its address. */
export function linkedIn(html: string, at: string, url = at): Linked {
  const said: Record<string, string> = {}, icons: [string, number][] = []; let title = '', base = at, seen = 0
  const full = (one?: string) => { try { const to = one && new URL(neat(one), base); return to && /^https?:$/.test(to.protocol) ? to.href : undefined } catch { return undefined } }
  for (const { name, end, until, has } of tagsOf(html.slice(0, 700_000))) {
    if (name === 'body' && !end && (title || said['og:title'])) break
    if (++seen > 4_000) break
    if (end) continue
    if (name === 'title' && !title) title = neat(html.slice(until, html.indexOf('<', until)))
    else if (name === 'base' && has.href) base = full(has.href) ?? at
    else if (name === 'meta') { const key = (has.property ?? has.name ?? has.itemprop ?? '').toLowerCase(); if (key && has.content) said[key] ??= neat(has.content) }
    else if (name === 'link' && ICON.test(has.rel ?? '')) { const icon = full(has.href); if (icon) icons.push([icon, /apple/.test(has.rel!) ? 180 : /svg/.test(`${has.type}${has.href}`) ? 170 : Number.parseInt(has.sizes ?? '16', 10) || 16]) }
  }
  const whole = said['og:title'] || said['twitter:title'] || title || endOf(url), parts = whole.split(/\s+[|–—·•-]\s+/), bare = (one: string) => fold(one).replace(/[^\p{L}\d]/gu, '')
  // "How we roast | Quay Coffee", "GitHub - quay/roast": whose site it is stands on the card already.
  const isSite = (one: string) => parts.length > 1 && (said['og:site_name'] ? bare(one) === bare(said['og:site_name']) : bare(one).length > 3 && siteOf(at).split('.').includes(bare(one))), ends = isSite(parts.at(-1)!) ? parts.at(-1)! : undefined, starts = !ends && isSite(parts[0]!) ? parts[0]! : undefined
  const site = short(said['og:site_name'] || ends || starts || siteOf(at), 60), rest = (ends ? whole.slice(0, whole.lastIndexOf(ends)) : starts ? whole.slice(starts.length) : whole).replace(/^\s+[|–—·•-]\s+|\s+[|–—·•-]\s+$/g, ''), own = /^(?:home(?: ?page)?|welcome|index|trang chủ)$/i.test(rest) ? site : rest
  const line = said['og:description'] || said.description || said['twitter:description'] || '', picture = full(said['og:image:secure_url'] ?? said['og:image'] ?? said['og:image:url'] ?? said['twitter:image'] ?? said['twitter:image:src']), icon = icons.sort((a, z) => z[1] - a[1])[0]?.[0] ?? full('/favicon.ico')
  const across = Number(said['og:image:width']), down = Number(said['og:image:height']), wide = across && down ? across >= 400 && across / down > 1.2 : said['twitter:card'] === 'summary_large_image'
  // A front page is called what its site is called: then the address says whose it is.
  return { url, site: own.toLowerCase() === site.toLowerCase() ? siteOf(at) : site, title: short(own, 160), ...(line && line !== own ? { line: short(line, 220) } : {}), ...(picture ? { picture, ...(wide ? { wide } : {}) } : {}), ...(icon ? { icon } : {}) }
}

/** Reads a link. A picture is its own card, and a film plays even when its page keeps quiet. */
export async function lookAt(url: string, reach: Reach): Promise<Linked> {
  const film = filmIn(url), about = film && await reach(film.about).then(async ({ blob }) => JSON.parse(await blob.text()) as Record<string, unknown>).catch(() => null), says = (key: string) => (typeof about?.[key] === 'string' ? neat(about[key]) : '')
  if (film && says('title')) { const picture = film.picture ?? (/^https:/.test(says('thumbnail_url')) ? says('thumbnail_url') : undefined); return { url, site: says('provider_name') || siteOf(url), title: short(says('title'), 160), ...(says('author_name') ? { line: says('author_name') } : {}), ...(picture ? { picture } : {}), wide: true, icon: `${new URL(url).origin}/favicon.ico`, plays: film.plays } }
  const page = await reach(url).catch((error: unknown) => { if (film) return null; throw error }), bare: Linked = { url, site: siteOf(url), title: endOf(url) }
  const seen = page && /^image\/(?!svg)/i.test(page.type) ? { ...bare, picture: page.at, wide: true } : page && /html/i.test(page.type) ? linkedIn(await wordsOf(page), page.at, url) : bare
  return film ? { ...seen, picture: film.picture ?? seen.picture, wide: true, plays: film.plays } : seen
}
/** For a page that has a reader but no server: the pictures come through it too, and stay in this tab. */
export const lookWith = (reach: Reach) => async (url: string): Promise<Linked> => {
  const { picture, icon, ...seen } = await lookAt(url, reach), here = async (one?: string) => { if (!one || one.startsWith('data:') || one.startsWith('/')) return one; try { const got = await reach(one); return /^image\//i.test(got.type) && got.blob.size ? URL.createObjectURL(new Blob([got.blob], { type: got.type.split(';')[0]! })) : undefined } catch { return undefined } }
  const [shown, mark] = await Promise.all([here(picture), here(icon)])
  return { ...seen, ...(shown ? { picture: shown } : {}), ...(mark ? { icon: mark } : {}) }
}
