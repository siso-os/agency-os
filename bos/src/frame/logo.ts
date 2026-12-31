// A business's logo and how it is drawn: which of its pictures, whether as one colour or on a plate, on whichever ground it comes to
// stand. What it says about itself was read from its pixels once (read-logo.ts). Sums only, so a server draws the same.
import { colourOf, contrast, lchOf } from './own-look.ts'

export interface Logo {
  url: string
  /** Its width for a height of one. */
  wide: number
  /** The page it reads on: light, dark, or both. */
  reads: 'any' | 'light' | 'dark' | 'none'
  /** It is drawn in this one colour, so it can be drawn in another where this one does not read. */
  one?: string
  /** It fills its own shape to the corners, like the picture of an app. */
  full?: true
  /** The same logo for a dark page, and for a light one, where its own colours would be lost there. */
  night?: string; day?: string
  /** The same as tones of one colour, where parts of different colours touch: as one flat shape they would run together. */
  flat?: string
  /** Its outline alone still says what it is: nothing is written in it in white. */
  plain?: true
  /** The same with fewer lines and on a ground of its own, for the browser's tab: sixteen dots are too few for a crest. */
  tab?: string
  /** The drawing that stands before the name in a long logo, by itself: for where the whole of it has no room. */
  symbol?: Omit<Logo, 'symbol'>
  /** The colours in it, the strongest first. */
  colours?: string[]
  /** Handed in where nobody could look at it: a page reads it properly. `colour`: and the business wears the colour found. */
  rough?: true | 'colour'
}

/** A long logo has the name in it: nothing is written beside it. */
export const isWord = (logo?: Logo): boolean => !!logo && logo.wide > 1.75
/** What stands for it in a small square: a logo that is one, else its symbol. */
export const squareOf = (logo?: Logo): Logo | undefined => (isWord(logo) ? logo?.symbol : logo)
const CLEAN = /^(?:data:image\/(?:png|webp|jpeg|svg\+xml);base64,[\w+/=]+|https:\/\/[^\s"'<>\\()]+|\/(?!\/)[^\s"'<>\\()]*|blob:[^\s"'<>\\()]+)$/
/** A logo as somebody may hand it in: an address or a picture written out, and nothing that could be more than a picture. */
export const isLogo = (logo: unknown): logo is Logo => { const one = logo as Logo; return !!one && typeof one === 'object' && (one.symbol === undefined || (!('symbol' in one.symbol) && isLogo(one.symbol))) && [one.url, one.night ?? one.url, one.day ?? one.url, one.flat ?? one.url, one.tab ?? one.url].every((url) => typeof url === 'string' && url.length < 400_000 && CLEAN.test(url)) && Number.isFinite(one.wide) && one.wide > .05 && one.wide < 40 && (one.colours === undefined || (Array.isArray(one.colours) && one.colours.length < 6 && one.colours.every((hex) => /^#[0-9a-f]{6}$/.test(hex)))) && ['any', 'light', 'dark', 'none'].includes(one.reads) && (one.one === undefined || /^#[0-9a-f]{6}$/.test(one.one)) }
/** The ground a logo is put on: a light one, a dark one, or the business's own colour (of the frame), where only its outline can be seen. */
export type LogoOn = 'day' | 'night' | 'colour'
/** Its own colours can be seen on the colour of the business: gold on purple stays gold. Says as on which page it is drawn there, or nothing
 *  when they would be lost, as red on red, or when it is one colour and takes the colour of the words. */
export function seenOn(logo: Logo, look: string | undefined): 'day' | 'night' | undefined {
  const [first, ...rest] = logo.colours ?? [], ground = lchOf(colourOf(look)), on = contrast(ground, { l: 1, c: 0, h: 0 }) >= 4.5 ? 'night' : 'day'
  if (!first || logo.full || logo.one || !(logo[on] || logo.reads === 'any' || logo.reads === (on === 'night' ? 'dark' : 'light'))) return
  return contrast(lchOf(first), ground) >= 3 && rest.every((hex) => contrast(lchOf(hex), ground) >= 1.6) ? on : undefined
}
/** How it is drawn, `size` tall and never longer than five and a half times that: which picture, and whether as one colour or on a plate. */
export function logoDrawn(logo: Logo, size: number, on: LogoOn): { url: string; one: boolean; plate: boolean; full: boolean; style: Record<string, string> } {
  const across = Math.min(size * logo.wide, size * 5.5), url = (on === 'night' ? logo.night : on === 'day' ? logo.day : undefined) ?? logo.url, full = !!logo.full
  const reads = logo.reads === 'any' || logo.reads === (on === 'night' ? 'dark' : 'light'), one = !full && isLogo(logo) && (on === 'colour' ? !!logo.plain : !!logo.one)
  return { url, one, full, plate: !one && !full && (on === 'colour' || (!reads && url === logo.url)), style: { width: `${Math.round(across)}px`, height: `${Math.round(across / logo.wide)}px`, '--wide': String(logo.wide), ...(one ? { '--logo': `url("${(on === 'colour' && logo.flat) || logo.url}")`, ...(logo.one && reads && on !== 'colour' ? { background: logo.one } : {}) } : {}) } }
}
/** The same, written by a server. A page that follows the reader's own day and night gets both. Nothing when it is no picture. */
export function logoTag(logo: Logo | undefined, name: string, size: number, mode?: 'light' | 'dark' | 'colour'): string {
  if (!isLogo(logo)) return ''
  const safe = (text: string) => text.replace(/[&<>"']/g, (one) => `&#${one.charCodeAt(0)};`)
  const tag = (on: LogoOn, cls = '') => { const { url, one, plate, full, style } = logoDrawn(logo, size, on), css = safe(Object.entries(style).map(([key, value]) => `${key}:${value}`).join(';')); return one ? `<span class="bos-logo${cls}" role="img" aria-label="${safe(name)}" data-one="" style="${css}"></span>` : `<img class="bos-logo${cls}" src="${safe(url)}" alt="${safe(name)}"${plate ? ' data-plate=""' : ''}${full ? ' data-full=""' : ''} style="${css}">` }
  if (mode) return tag(mode === 'dark' ? 'night' : mode === 'light' ? 'day' : 'colour')
  const day = tag('day'), night = tag('night'); return day === night ? day : tag('day', ' bos-logo-day') + tag('night', ' bos-logo-night')
}
