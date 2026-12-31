// origin: own build. Reads RSS 2.0, RSS 1.0 (RDF) and Atom. What comes from a feed is data: its pages, pictures and marks are thrown away here and only
// plain words, a time and one address leave this file. No entity of the feed's own is ever opened, so nothing in it can grow. Written from the RSS and
// Atom formats themselves; feedsmith and rss-parser (both MIT) are the libraries to look at if this ever has to read more.
export interface ReadStory { head: string; text?: string; at?: number; href?: string }
export interface ReadFeed { name?: string; stories: ReadStory[] }

const FIELD = 6000, HEAD = 200, TEXT = 280, MOST = 60
const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', hellip: '…', ndash: '–', mdash: '—', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', laquo: '«', raquo: '»', bull: '•', middot: '·', copy: '©', reg: '®', trade: '™', euro: '€', pound: '£', yen: '¥', deg: '°', eacute: 'é', agrave: 'à', aacute: 'á', acirc: 'â', atilde: 'ã', egrave: 'è', ecirc: 'ê', igrave: 'ì', iacute: 'í', ograve: 'ò', oacute: 'ó', ocirc: 'ô', otilde: 'õ', ugrave: 'ù', uacute: 'ú', yacute: 'ý' }
const opened = (text: string) => text.replace(/&(?:#(\d{1,7})|#x([\da-f]{1,6})|([a-z]{2,8}));/gi, (whole, ten?: string, hex?: string, name?: string) => {
  if (name) return NAMED[name] ?? NAMED[name.toLowerCase()] ?? whole
  const n = ten ? Number(ten) : parseInt(hex!, 16)
  return n > 0 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : ''
})
/** Only words: no tag, no control sign, and none of the signs that turn the direction of what follows. */
export function plain(html: string, most: number): string {
  const text = opened(html.slice(0, FIELD).replace(/<(script|style)\b[\s\S]*?(?:<\/\1\s*>|$)/gi, ' ').replace(/<[^<>]*>/g, ' ')).replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]/g, ' ').replace(/\s+/g, ' ').replace(/ ([,.;:!?…])/g, '$1').trim()
  if (text.length <= most) return text
  const cut = text.slice(0, most), space = cut.lastIndexOf(' ')
  return `${(space > most * .6 ? cut.slice(0, space) : cut).replace(/[\s,;:.–—-]+$/, '').replace(/[\ud800-\udbff]$/, '')}…`
}
/** An address that opens a page of the web, or none. */
export function safeHref(said: string | undefined, base?: string): string | undefined {
  if (!said || said.length > 2000) return undefined
  try { const at = new URL(said.trim(), base); return /^https?:$/.test(at.protocol) && !at.username && !at.password && at.hostname ? at.href : undefined } catch { return undefined }
}

const MONTHS = 'janfebmaraprmayjunjulaugsepoctnovdec', ZONES: Record<string, number> = { Z: 0, UT: 0, UTC: 0, GMT: 0, EST: -300, EDT: -240, CST: -360, CDT: -300, MST: -420, MDT: -360, PST: -480, PDT: -420 }
const offset = (text: string | undefined, zone?: number): number | undefined => { if (!text) return zone; const far = /^([+-])(\d\d):?(\d\d)$/.exec(text); return far ? (far[1] === '-' ? -1 : 1) * (Number(far[2]) * 60 + Number(far[3])) : ZONES[text.toUpperCase()] }
/** When it says it was written. Without a zone, only where we know the source's: a guess would be hours out. */
export function timeOf(said: string, zone?: number): number | undefined {
  const text = said.trim().slice(0, 80)
  let part: [year: number, month: number, day: number, hour: number, minute: number, second: number] | undefined, off: number | undefined, found: RegExpExecArray | null
  if ((found = /^(\d{4})-(\d\d)-(\d\d)[T ](\d\d):(\d\d)(?::(\d\d)(?:\.\d+)?)?\s*(Z|[+-]\d\d:?\d\d)?$/i.exec(text))) { part = [+found[1]!, +found[2]! - 1, +found[3]!, +found[4]!, +found[5]!, +(found[6] ?? 0)]; off = offset(found[7], zone) }
  else if ((found = /^(?:[a-z]+,?\s+)?(\d{1,2})\s+([a-z]{3})[a-z]*\.?\s+(\d{4}|\d\d)\s+(\d{1,2}):(\d\d)(?::(\d\d))?\s*([a-z]{1,3}|[+-]\d\d:?\d\d)?$/i.exec(text))) { const month = MONTHS.indexOf(found[2]!.toLowerCase()); if (month < 0 || month % 3) return undefined; part = [+found[3]! + (found[3]!.length === 2 ? 2000 : 0), month / 3, +found[1]!, +found[4]!, +found[5]!, +(found[6] ?? 0)]; off = offset(found[7], zone) }
  else if ((found = /^(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d\d)(?::(\d\d))?\s*(AM|PM)$/i.exec(text))) { part = [+found[3]!, +found[1]! - 1, +found[2]!, +found[4]! % 12 + (/pm/i.test(found[7]!) ? 12 : 0), +found[5]!, +(found[6] ?? 0)]; off = zone }
  if (!part || off === undefined || part[1] > 11 || part[2] < 1 || part[2] > 31 || part[3] > 23 || part[4] > 59) return undefined
  return Date.UTC(...part) - off * 60_000
}

/** The bytes as words, in the letters the answer or the feed itself names. */
export function lettersOf(bytes: Uint8Array, type = ''): string {
  const said = /charset=["']?([\w-]+)/i.exec(type)?.[1] ?? /^[^>]*encoding=["']([\w-]+)["']/i.exec(new TextDecoder('latin1').decode(bytes.subarray(0, 200)))?.[1] ?? 'utf-8'
  try { return new TextDecoder(said).decode(bytes) } catch { return new TextDecoder().decode(bytes) }
}
const attr = (tag: string, name: string) => { const found = new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i').exec(tag); return found ? opened(found[1] ?? found[2] ?? '') : undefined }
/** Null: that is no feed. */
export function readFeed(xml: string, { base, zone, now = Date.now() }: { base?: string; zone?: number; now?: number } = {}): ReadFeed | null {
  if (!/<(?:\w+:)?(?:rss|feed|RDF)[\s>]/.test(xml.slice(0, 4000))) return null
  const stories: ReadStory[] = [], path: string[] = []
  let item: Record<string, string> | null = null, inside = 0, field = '', deep = 0, name = '', at = 0
  const add = (text: string) => {
    if (!field) return
    if (item) { const had = item[field] ?? ''; if (had.length < FIELD) item[field] = had + text.slice(0, FIELD - had.length) } else if (name.length < FIELD) name += text.slice(0, FIELD)
  }
  const close = () => {
    const one = item!, head = plain(one.title ?? '', HEAD), text = plain(one.description || one.summary || '', TEXT), href = safeHref(one.link?.trim(), base) ?? (/^https?:/i.test(one.guid ?? '') ? safeHref(one.guid!.trim()) : undefined)
    const when = timeOf(one.pubDate || one.published || one['dc:date'] || one.updated || '', zone)
    if (head) stories.push({ head, ...(text && text !== head ? { text } : {}), ...(href ? { href } : {}), ...(when !== undefined && when <= now + 600_000 ? { at: Math.min(when, now) } : {}) })
    item = null
  }
  while (at < xml.length && stories.length < MOST) {
    const open = xml.indexOf('<', at)
    if (open < 0) break
    if (open > at) add(opened(xml.slice(at, Math.min(open, at + FIELD))))
    if (xml.startsWith('<![CDATA[', open)) { const end = xml.indexOf(']]>', open); add(xml.slice(open + 9, Math.min(end < 0 ? xml.length : end, open + 9 + FIELD))); if (end < 0) break; at = end + 3; continue }
    if (xml.startsWith('<!--', open)) { const end = xml.indexOf('-->', open); if (end < 0) break; at = end + 3; continue }
    const end = xml.indexOf('>', open)
    if (end < 0) break
    at = end + 1
    const tag = xml.slice(open + 1, Math.min(end, open + FIELD))
    if (tag[0] === '!' || tag[0] === '?') continue
    if (tag[0] === '/') {
      const back = path.lastIndexOf(tag.slice(1).trim()); if (back < 0) continue
      path.length = back
      if (field && back < deep) field = ''
      if (item && back < inside) close()
      continue
    }
    const called = /^[^\s/>]+/.exec(tag)?.[0]; if (!called) continue
    if (item && called === 'link' && path.length === inside && attr(tag, 'href') && /^(alternate)?$/.test(attr(tag, 'rel') ?? '')) item.link ??= attr(tag, 'href')!
    if (tag.endsWith('/')) continue
    if (path.length > 200) return null
    path.push(called)
    if (!item && (called === 'item' || called === 'entry')) { item = {}; inside = path.length; field = '' }
    else if (item && path.length === inside + 1 && /^(title|description|summary|link|guid|pubDate|published|updated|dc:date)$/.test(called) && !(called in item)) { field = called; deep = path.length }
    else if (!item && called === 'title' && !name && /^(channel|feed)$/.test(path.at(-2) ?? '')) { field = called; deep = path.length }
    else if (field) add(' ')
  }
  return { ...(plain(name, 60) ? { name: plain(name, 60) } : {}), stories }
}
