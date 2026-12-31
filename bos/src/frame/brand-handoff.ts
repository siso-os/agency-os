// origin: siso build. A business's own name, colour and language, handed over in an address: `?brand=Lotus+Cafe&color=%232d6a4f&lang=vi`.
// Anybody can write an address, so each is taken whole or refused, never mended: nothing half right reaches the page.
import { actOf, contrast } from './own-look.ts'

export interface BrandHandoff { name?: string; look?: string; lang?: 'en' | 'vi' }
export interface ReadHandoff extends BrandHandoff { /** The parts of the address that were said and not taken. */ refused: ('brand' | 'color' | 'lang')[] }

/** Longer than this is no name on a sign. */
const LONGEST = 60
// Tags, control characters, and the marks that turn a line of text around or hide in it.
const UNFIT = /[<>\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/
/** Words on a colour are read at this or more (WCAG AA). */
export const READABLE = 4.5

/** A name as plain text, or nothing. It is written into text and never into markup, so `&` stays `&`. */
export const brandName = (said: string | null): string | null => { const name = (said ?? '').normalize('NFC').trim(); return name && [...name].length <= LONGEST && !UNFIT.test(name) && /[\p{L}\p{N}]/u.test(name) ? name : null }
/** `#rrggbb` and nothing else, and only when words can be read on what the page makes of it. */
export const brandColour = (said: string | null): string | null => {
  if (!said || !/^#[0-9a-f]{6}$/i.test(said)) return null
  const hex = said.toLowerCase(), { fill, on } = actOf(hex)
  return contrast(fill, on) >= READABLE ? hex : null
}
const brandLang = (said: string | null) => (said === 'en' || said === 'vi' ? said : null)

/** What an address says of a business; null when it speaks of none. A language alone is no business. */
export function brandHandoff(q: URLSearchParams): ReadHandoff | null {
  const name = brandName(q.get('brand')), look = brandColour(q.get('color')), lang = brandLang(q.get('lang'))
  if (!q.has('brand') && !q.has('color')) return null
  const refused = ([['brand', name], ['color', look], ['lang', lang]] as const).filter(([key, got]) => q.has(key) && !got).map(([key]) => key)
  return { ...(name ? { name } : {}), ...(look ? { look } : {}), ...(lang ? { lang } : {}), refused }
}
/** What the house wears of it: only what was taken. */
export const wornBy = ({ name, look, lang }: BrandHandoff): BrandHandoff => ({ ...(name ? { name } : {}), ...(look ? { look } : {}), ...(lang ? { lang } : {}) })
/** Where this browser keeps a business's workspace: each name its own, so the second one opened is not the first one's. */
export const keptFor = (key: string, name?: string) => (name ? `${key}~${encodeURIComponent(name.toLowerCase())}` : key)
