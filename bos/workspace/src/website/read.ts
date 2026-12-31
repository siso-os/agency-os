// origin: siso build. What a website says about the business it belongs to: its name, its line, the pictures that could be its logo, its
// colours, the kind of letters it uses, and how to reach it. Read from the words of the page and of its styles; nothing of it is run.
import { hexFrom, hexOf, lchOf, type Letters } from '@siso-blocks/bos'
import { fold } from '../base/fold.ts'

/** A picture that may be the logo, the surest first. `svg` stands in the page itself. */
export interface Mark { url?: string; svg?: string; sure: number }
export interface Seen {
  name: string; line?: string; marks: Mark[]; colours: string[]; /** The first colour is one the page calls its own. */ sure?: boolean
  letters?: Letters; pictures: string[]; phone?: string; email?: string; place?: string; /** The money it asks for. */ currency?: string; /** The language it speaks, with its country where it says so: "vi", "en-GB". */ locale?: string; /** Its words, to tell what trade it is. */ words: string
}
interface Tag { name: string; end: boolean; at: number; until: number; has: Record<string, string> }

const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: '\'', nbsp: ' ', ndash: '–', mdash: '—', hellip: '…', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', middot: '·', bull: '•', copy: '©', reg: '®', trade: '™', eacute: 'é', egrave: 'è', uuml: 'ü', ouml: 'ö', auml: 'ä' }
const letter = (code: number) => { try { return String.fromCodePoint(code) } catch { return '' } }
export const unwritten = (text: string) => text.replace(/&(?:#x([\da-f]{1,6})|#(\d{1,7})|([a-z]{2,8}));/gi, (whole, hex?: string, number?: string, name?: string) => (hex ? letter(Number.parseInt(hex, 16)) : number ? letter(Number(number)) : NAMED[name!.toLowerCase()] ?? whole))
const flat = (text: string) => unwritten(text).replace(/\s+/g, ' ').trim()
/** An address may be written wrong. */
const opened = (text: string) => { try { return decodeURIComponent(text) } catch { return text } }
const cut = (text: string, most: number) => { if (text.length <= most) return text; const at = text.lastIndexOf(' ', most - 1); return `${text.slice(0, at > most / 2 ? at : most - 1).replace(/[\s,;:–-]+$/, '')}…` }

/** Where this tag is closed, from there on; -1 when it never is. */
const shut = (html: string, name: string, at: number) => { const find = new RegExp(`</${name}`, 'gi'); find.lastIndex = at; return find.exec(html)?.index ?? -1 }
/** Every tag of a page, one after another. It walks forward only, however broken the page is. */
export function* tagsOf(html: string): Generator<Tag> {
  let at = 0
  while ((at = html.indexOf('<', at)) >= 0) {
    if (html.startsWith('<!--', at)) { const end = html.indexOf('-->', at + 4); if (end < 0) return; at = end + 3; continue }
    const from = at, end = html[at + 1] === '/'
    let n = at + (end ? 2 : 1)
    const begun = n
    while (n < html.length && /[\w:-]/.test(html[n]!)) n++
    const name = html.slice(begun, n).toLowerCase(), has: Record<string, string> = {}
    if (!name) { at++; continue }
    while (n < html.length && html[n] !== '>') {
      while (n < html.length && /[\s/]/.test(html[n]!)) n++
      const start = n
      while (n < html.length && !/[\s/>=]/.test(html[n]!)) n++
      const key = html.slice(start, n).toLowerCase()
      while (n < html.length && /\s/.test(html[n]!)) n++
      if (html[n] !== '=') { if (key) has[key] ??= ''; else if (html[n] !== '>') n++; continue }
      n++; while (n < html.length && /\s/.test(html[n]!)) n++
      const quote = html[n] === '"' || html[n] === '\'' ? html[n]! : ''
      let close = quote ? html.indexOf(quote, n + 1) : n
      if (!quote) while (close < html.length && !/[\s>]/.test(html[close]!)) close++
      if (close < 0) return
      if (key) has[key] ??= html.slice(quote ? n + 1 : n, close)
      n = quote ? close + 1 : close
    }
    at = n + 1
    yield { name, end, at: from, until: at, has }
    // What stands in these is not page.
    if (!end && (name === 'script' || name === 'style' || name === 'noscript' || name === 'template')) { const close = shut(html, name, at); if (close < 0) return; at = close }
  }
}

/** A colour as a style writes it; `loose` reads the bare numbers some keep in a variable ("221 83% 53%"). Nothing for a see-through one. */
export function colourIn(said: string, loose = false): string | null {
  const text = said.trim().toLowerCase(), hex = /^#([\da-f]{3}|[\da-f]{6}|[\da-f]{8})$/.exec(text)?.[1]
  if (hex) return hex.length === 8 && Number.parseInt(hex.slice(6), 16) < 200 ? null : hexOf(hex.slice(0, hex.length === 8 ? 6 : undefined))
  const call = /^(rgb|hsl|oklch)a?\(([^()]*)\)$/.exec(text), bare = !call && loose ? /^[\d.]+(?:deg)?(?:\s+|\s*,\s*)[\d.]+(%?)(?:\s+|\s*,\s*)[\d.]+%?$/.exec(text) : null
  if (!call && !bare) return null
  const [a = 0, b = 0, c = 0, clear = 1] = (call ? call[2]! : text).split(/[\s,/]+/).filter(Boolean).map((one) => (one.endsWith('%') && (call?.[1] === 'rgb' || call?.[1] === 'oklch') ? Number.parseFloat(one) / 100 * (call[1] === 'rgb' ? 255 : 1) : Number.parseFloat(one))), way = call?.[1] ?? (bare![1] ? 'hsl' : 'rgb')
  if (![a, b, c].every(Number.isFinite) || clear < .8) return null
  if (way === 'oklch') return a <= 1 && b < .5 ? hexFrom({ l: a, c: b, h: c }) : null
  const three = way === 'rgb' ? [a, b, c] : [0, 8, 4].map((n) => { const k = (n + a / 30) % 12, s = b / 100, l = c / 100; return 255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1))) })
  return three.every((one) => one >= 0 && one <= 255.5) ? `#${three.map((one) => Math.round(one).toString(16).padStart(2, '0')).join('')}` : null
}
const spot = (hex: string) => { const { l, c, h } = lchOf(hex), turn = h * Math.PI / 180; return [l, c * Math.cos(turn), c * Math.sin(turn)] as const }
const apart = (a: string, b: string) => { const one = spot(a), two = spot(b); return Math.hypot(one[0] - two[0], one[1] - two[1], one[2] - two[2]) }
/** Near enough that somebody would call them the same colour. */
export const alike = (a: string, b: string) => apart(a, b) < .07
const bright = (hex: string) => { const { l, c } = lchOf(hex); return c > .045 && l > .2 && l < .95 }
/** Colours that are somebody else's: the social buttons, and what a framework comes with. */
const THEIRS = ['06c755', '25d366', '128c7e', '075e54', '1877f2', '3b5998', '4267b2', 'e1306c', '833ab4', 'c13584', '1da1f2', '0a66c2', '0077b5', 'ff0000', 'bd081c', '0088cc', '007bff', '0d6efd', '0056b3', 'dc3545', '28a745', '198754', 'ffc107', '17a2b8', '0dcaf0', '6610f2', '6f42c1', '7f54b3', '0073aa', '2271b1', '007cba', 'd63638', 'cf2e2e', 'ff6900', 'fcb900', '7bdcb5', '00d084', '8ed1fc', '0693e3', 'abb8c3', 'eb144c', 'f78da7', '9900ef', '9b51e0', '4285f4', '34a853', 'fbbc05', 'ea4335', '6ec1e4', '61ce70', '0000ee', '0000ff', '5cb85c', 'd9534f', 'f0ad4e', '5bc0de', '337ab7', 'c9302c', 'ec971f', '31b0d5', '286090', '449d44', 'bd2130', 'c82333', '0062cc', '0069d9', '1e7e34', '218838', '117a8b', '138496', 'd39e00', 'e0a800', 'b3d7ff', '80bdff', '3085d6', '7367f0', 'c792ea', 'f07178', 'ffcb6b', '720eec', '873eff', '96588a', 'a46497', '1990c6', '136f99', '1773b0', '5a31f4', 'a94442', '3c763d', '8a6d3b', '31708f', '843534', '2b542c', '66512c', '245269', '204d74', '122b40', 'd0e9c6', 'd6e9c6', 'bce8f1', 'c4e3f3', 'faebcc', 'ebccd1', '66afe9', '23527c', '269abc', 'ac2925', '398439', 'd58512', '2e6da4', '155724', 'c3e6cb', 'b1dfbb', '0c5460', 'bee5eb', 'abdde5', '856404', 'ffeeba', 'ffe8a1', '721c24', 'f5c6cb', 'f1b0b7', '004085', 'b8daff', '9fcdff'].map((one) => `#${one}`)
const OWN = /primary|accent|brand|main|theme|highlight|cta|^--(?:color-button|button-(?:bg|background|color)|color_18)$/, NOT_OWN = /^--(?:wp--preset(?!--color--(?:primary|accent|brand|main)$)|wp-admin|bs-|swiper|fa-|toastify)|danger|error|success|warning|info|social|text|foreground|border|gray|grey|muted/
/** `--color-button` is Shopify's, `--color_18` the one Wix paints its buttons with, and a WordPress theme keeps its own beside the ones that came with it. */
const PRESS = /btn|button|cta|\[type=.?submit/i

export function coloursOf(styles: string[], theme?: string): { colours: string[]; sure: boolean } {
  const points = new Map<string, number>(), add = (hex: string | null, by: number, own = false) => { if (hex && bright(hex) && (own || !THEIRS.includes(hex))) points.set(hex, (points.get(hex) ?? 0) + by) }
  let named = 0
  for (const style of styles) for (const block of style.replace(/\/\*[^]*?\*\//g, '').split('}')) {
    const open = block.lastIndexOf('{'); if (open < 0) continue
    const who = block.slice(0, open), press = PRESS.test(who.slice(-400))
    for (const line of block.slice(open + 1).split(';')) {
      const mid = line.indexOf(':'); if (mid < 0) continue
      const what = line.slice(0, mid).trim().toLowerCase(), said = line.slice(mid + 1).replace(/!important/, '').trim(); if (said.length > 300) continue
      if (what.startsWith('--')) { if (OWN.test(what) && !NOT_OWN.test(what)) { const hex = colourIn(said, true); if (hex && bright(hex) && !THEIRS.includes(hex)) { add(hex, /primary|brand/.test(what) ? 40 : 22, true); named++ } } continue }
      if (!/^(?:color|background(?:-color)?|border(?:-color)?|fill|stroke)$/.test(what)) continue
      const ground = what.startsWith('background')
      for (const one of said.match(/#[\da-f]{3,8}\b|(?:rgb|hsl|oklch)a?\([^()]*\)/gi) ?? []) add(colourIn(one), press && ground ? 9 : ground ? 3 : 1)
    }
  }
  const own = theme ? colourIn(theme) : null
  if (own && bright(own)) { add(own, 60, true); named++ }
  const all: [string, number][] = []
  for (const [hex, many] of [...points].sort((a, z) => z[1] - a[1])) { const had = all.find(([one]) => alike(one, hex)); if (had) had[1] += many; else all.push([hex, many]) }
  return { colours: all.sort((a, z) => z[1] - a[1]).slice(0, 6).map(([hex]) => hex), sure: named > 0 }
}

/** The nearest of our letters to the ones it sets its headings in. */
const FACES: [Letters, RegExp][] = [
  ['wide', /unbounded|syne|michroma|expanded|extended|monument|krona|dela gothic|bowlby/i],
  ['tall', /oswald|bebas|anton|condensed|league gothic|teko|fjalla|pathway|big shoulders|narrow|staatliches/i],
  ['round', /nunito|quicksand|varela|baloo|fredoka|comfortaa|rounded|m plus|dosis|sniglet|lexend/i],
  ['bookish', /serif(?!.*sans)|playfair|merriweather|lora|garamond|georgia|times|baskerville|bodoni|cormorant|dm serif|fraunces|libre caslon|crimson|noto serif|didot|cinzel|marcellus|prata|abril/i],
  ['plain', /inter|roboto|helvetica|arial|open sans|lato|montserrat|poppins|work sans|dm sans|source sans|system-ui|karla|rubik|manrope|figtree|raleway|barlow/i],
]
export function lettersOf(styles: string[]): Letters | undefined {
  let best: string | undefined, sure = 0
  const vars = new Map<string, string>()
  for (const style of styles) for (const block of style.split('}')) {
    const open = block.lastIndexOf('{'), who = block.slice(0, open).toLowerCase(); if (open < 0 || who.includes('@font-face')) continue
    for (const line of block.slice(open + 1).split(';')) {
      const mid = line.indexOf(':'), what = line.slice(0, mid).trim().toLowerCase(), said = line.slice(mid + 1).trim()
      if (what.startsWith('--') && /font|family|heading/.test(what)) vars.set(what, said)
      if (what !== 'font-family' || /icon|awesome|inherit/i.test(said)) continue
      const by = /(^|[\s,>])h1\b/.test(who) ? 3 : /(^|[\s,>])h2\b|heading|title/.test(who) ? 2 : /(^|[\s,>])(body|html)\b/.test(who) ? 1 : 0
      if (by > sure) { sure = by; best = said }
    }
  }
  const name = best && /^var\(\s*(--[\w-]+)/.exec(best)?.[1], said = (name ? vars.get(name) : best)?.split(',')[0]
  // A list that ends in "sans-serif" is not a serif: the first name decides.
  return said ? FACES.find(([, one]) => one.test(said.replace(/sans-serif/i, 'arial')))?.[0] : undefined
}

type Node = Record<string, unknown>
const BUSINESS = /Organization|Business|Store|Restaurant|Shop|Service|Contractor|Salon|Clinic|Dentist|Physician|Hotel|Bakery|Cafe|Bar|Gym|School|Electrician|Plumber|Agency|Dealer|Repair|Corporation|Pharmacy|Florist|VeterinaryCare|Dentist|Attorney|Notary/
/** What a page says of itself for machines. Some wrap it in a comment or leave a comma behind; that much is forgiven. */
function nodesOf(scripts: string[]): { all: Node[]; business: Node[] } {
  const all: Node[] = [], walk = (one: unknown, deep = 0): void => { if (!one || typeof one !== 'object' || deep > 6 || all.length > 400) return; if (Array.isArray(one)) { for (const each of one) walk(each, deep + 1); return } all.push(one as Node); for (const each of Object.values(one)) if (each && typeof each === 'object') walk(each, deep + 1) }
  for (const text of scripts) try { walk(JSON.parse(text)) } catch { try { walk(JSON.parse(text.replace(/<!--|-->|<!\[CDATA\[|\]\]>|\/\*[^*]*\*\//g, '').replace(/,(\s*[}\]])/g, '$1').replace(/[\n\r\t]+/g, ' ').trim().replace(/;$/, ''))) } catch { /* the next one */ } }
  return { all, business: all.filter((one) => BUSINESS.test(String(one['@type'] ?? ''))) }
}
const textOf = (said: unknown): string => (typeof said === 'string' ? flat(said) : ''), bare = (text: string) => fold(text).replace(/[^a-z\d]/g, '')
const lower = (text: string) => text.toLowerCase()
/** Its logo: an address, a picture with one, or only the name of a picture that stands elsewhere in the same words. */
function logoIn(said: unknown, all: Node[]): string {
  const one = (Array.isArray(said) ? said[0] : said) as string | Node | undefined; if (!one || typeof one === 'string') return one ?? ''
  const full = one.url ?? one.contentUrl ? one : all.find((each) => each !== one && each['@id'] === one['@id'] && (each.url ?? each.contentUrl)); return textOf(full?.url ?? full?.contentUrl)
}
/** What a builder writes before anybody gave it a name. */
const NO_NAME = /^(?:home(?: ?page)?|trang chủ|index|my (?:site|store|shop|blog|website|wordpress(?: blog| site)?)|site title|(?:new |untitled )?(?:site|website|page)|untitled|just another wordpress site|logo|image|default(?: title)?|shopify|wordpress|wix|webflow|squarespace)$/i
/** Who holds the rights, at the foot of a page: "© 2026 Quay & Co. All rights reserved". The year may stand apart from the name. */
function holderIn(words: string[]): string {
  for (let n = words.length - 1; n >= 0; n--) {
    if (!/©|\(c\)|\bcopyright\b|bản quyền/i.test(words[n]!)) continue
    const after = words.slice(n, n + 3).join(' \n').split(/©|\(c\)|\bcopyright\b|bản quyền(?: thuộc về)?/i).at(-1)!.replace(/^(?:[\s,.:|–-]|\d{4}|\b(?:by|thuộc về)\b)+/i, ''), name = after.split(/\n|[|.]\s|[|.]$|\s\d{4}\b|,\s*(?:inc|llc|ltd)\b|\s[–—-]\s|\b(?:all rights|powered|proudly|built|designed|cung cấp|thiết kế bởi)\b/i)[0]!.trim().replace(/[\s,.]+$/, '')
    if (name.length > 1 && name.length < 50) return name
  }
  return ''
}
/** A language as a page writes it, "vi_VN" or "en-gb", in one way. */
const tongue = (said: string | undefined): string => { const [, one, land] = /^\s*([a-z]{2,3})(?:[-_](?:[a-z]{4}[-_])?([a-z]{2}))?(?![a-z\d])/i.exec(said ?? '') ?? []; return one ? lower(one) + (land ? `-${land.toUpperCase()}` : '') : '' }
/** What it says for itself. A builder writes "en" until somebody changes it, so a bare "en" gives way to whatever says more, and to a page full of Vietnamese. */
function localeOf(lang: string, og: string, words: string): string {
  const page = tongue(lang), shared = tongue(og), viet = (words.match(/[ăđơưĂĐƠƯ\u1ea0-\u1ef9]/g)?.length ?? 0) > Math.max(8, words.length / 50), said = !page || (page === 'en' && shared) || shared.startsWith(`${page}-`) ? shared || page : page
  return viet && (!said || said === 'en') ? 'vi' : said
}

/** The styles a page asks for, those of other people's parts left out. */
export function stylesOf(html: string, at: string): string[] {
  const all: string[] = []
  for (const { name, has } of tagsOf(html)) if (name === 'link' && /\bstylesheet\b/i.test(has.rel ?? '') && has.href && !/font-?awesome|eicons|dashicons|swiper|slick|wp-includes|animate(\.min)?\.css|jquery|lightbox|fancybox|recaptcha|cookie|fonts\.googleapis/i.test(has.href)) { const url = urlOf(has.href, at); if (url) all.push(url) }
  return [...new Set(all)].slice(0, 8)
}
const urlOf = (said: string | undefined, at: string): string | undefined => { try { const url = new URL(unwritten(said ?? '').trim(), at); return said && /^https?:$/.test(url.protocol) ? url.href : undefined } catch { return undefined } }
/** The largest of a `srcset`. */
const largest = (said: string | undefined) => said?.split(/,\s+/).map((one) => one.trim().split(/\s+/)).sort((a, z) => Number.parseFloat(z[1] ?? '1') - Number.parseFloat(a[1] ?? '1'))[0]?.[0]

const AT_HOME: Record<string, string> = { uk: 'GBP', gb: 'GBP', us: 'USD', vn: 'VND', au: 'AUD', nz: 'NZD', ca: 'CAD', jp: 'JPY', in: 'INR', kr: 'KRW', th: 'THB', pl: 'PLN', cz: 'CZK', br: 'BRL', sg: 'SGD', hk: 'HKD', id: 'IDR', my: 'MYR', ch: 'CHF', se: 'SEK', no: 'NOK', dk: 'DKK', za: 'ZAR', ae: 'AED', mx: 'MXN', tw: 'TWD', ph: 'PHP', tr: 'TRY', ua: 'UAH', il: 'ILS', ng: 'NGN', hu: 'HUF', ro: 'RON', ...Object.fromEntries('ie fr de es it nl be at pt fi gr sk si ee lv lt lu mt cy hr eu'.split(' ').map((one) => [one, 'EUR'])) }
/** Languages at home in one country. */
const ONE_LAND: Record<string, string> = { vi: 'vn', ja: 'jp', ko: 'kr', th: 'th', pl: 'pl', cs: 'cz', sv: 'se', da: 'dk', nb: 'no', hu: 'hu', tr: 'tr', uk: 'ua', he: 'il', id: 'id', ms: 'my', ro: 'ro', de: 'de', it: 'it', nl: 'nl', fi: 'fi', el: 'gr' }
const MONEY = new Set([...Object.values(AT_HOME), 'CNY'])
/** What it says outright, then what its shop keeps, then the country its address ends in, then the prices written on it, then the country of its language. A lone "$" is any of twenty. */
export function currencyIn(html: string, host: string, words: string, spoken = ''): string | undefined {
  const said = /(?:property|name|itemprop)=["']?(?:og:price:currency|product:price:currency|priceCurrency)["']?[^>]{0,40}content=["']?([A-Z]{3})\b|"priceCurrency"\s*:\s*"([A-Z]{3})"|Shopify\.currency\s*=\s*\{"active":"([A-Z]{3})","rate":"1\.0"/.exec(html), signs: [string, RegExp][] = [['GBP', /£\s?\d/g], ['EUR', /€\s?\d|\d\s?€/g], ['VND', /\d\s?(?:₫|đ(?!\p{L})|VNĐ|VND)/gu], ['INR', /₹\s?\d/g]]
  const kept = [...html.matchAll(/"(?:store_?currency|currency_?code|currency|currenciesAccepted)"\s*:\s*(?:\{[^{}]{0,40}"code"\s*:\s*)?"([A-Z]{3})"/gi)].map((one) => one[1]!).find((one) => MONEY.has(one))
  const written = signs.map(([one, sign]): [string, number] => [one, words.match(sign)?.length ?? 0]).sort((a, z) => z[1] - a[1])[0]!
  return said?.slice(1).find(Boolean) ?? kept ?? AT_HOME[host.split('.').pop()!] ?? (written[1] > 1 ? written[0] : AT_HOME[/^[a-z]{2,3}[-_]([a-z]{2})$/i.exec(spoken)?.[1]?.toLowerCase() ?? ONE_LAND[spoken.toLowerCase()] ?? ''])
}
const LOGO = /logo|brand/
export function readWebsite(html: string, at: string, sheets: string[] = []): Seen {
  const host = new URL(at).hostname.replace(/^www\./, ''), meta: Record<string, string> = {}, icons: { url: string; sure: number }[] = [], marks: (Mark & { hint?: string })[] = [], pictures: string[] = [], inline: string[] = [], scripts: string[] = [], heads: string[] = [], words: string[] = []
  let base = at, title = '', phone = '', email = '', link: string | undefined, head = 0, foot = 0, svg = -1, deep = 0, held = '', last = 0, asks = '', spoken = '', round = ''
  const isHome = (href: string | undefined) => { const url = urlOf(href, base); if (!url) return false; const to = new URL(url); return to.hostname.replace(/^www\./, '') === host && /^\/(?:[a-z]{2}(?:-[a-z]{2})?\/?|index\.\w+|home\/?)?$/i.test(to.pathname) }
  let quiet = false, bar = false, boxed = '', alt = ''
  for (const { name, end, at: from, until, has } of tagsOf(html)) {
    if (svg < 0 && !quiet && from > last && words.length < 900) { const said = flat(html.slice(last, from)); if (said) { words.push(said); if (held) asks += ` ${said}` } }
    last = until; quiet = !end && /^(?:script|style|noscript|template)$/.test(name)
    if (svg >= 0) { if (name === 'svg') { deep += end ? -1 : has['/'] === undefined ? 1 : 0; if (!deep) { const markup = html.slice(svg, until), hint = lower(`${/<svg[^>]*>/i.exec(markup.slice(0, 2_000))?.[0] ?? ''} ${link ?? ''} ${held}`), size = /viewBox\s*=\s*["'][-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(markup), called = /logo|brand/.test(hint), small = !!size && Number(size[1]) <= 64 && Number(size[2]) <= 64
      if (markup.length > 150 && markup.length < 60_000 && /<(?:path|polygon|text|circle|rect)\b/i.test(markup) && (called || (!!link && isHome(link) && !small))) marks.push({ svg: markup, hint, sure: (called ? .85 : .7) - (foot ? .3 : 0) }); svg = -1 } } continue }
    if (name === 'svg' && !end) { svg = from; deep = 1; continue }
    if (name === 'title' && !end && !title) { const close = shut(html, 'title', until); title = close > 0 ? flat(html.slice(until, Math.min(close, until + 2_000))) : '' }
    else if (/^h[12]$/.test(name)) { if (!end) { held = name; asks = '' } else if (held) { if (asks.trim()) heads.push(asks.trim()); held = '' } }
    else if (name === 'header' || name === 'nav') head = Math.max(0, head + (end ? -1 : 1))
    // A bar that is a `div`: whatever has a menu closes it, or the first title does.
    else if (!end && has.role === 'banner') bar = true
    else if (name === 'footer') foot = Math.max(0, foot + (end ? -1 : 1))
    if (end) { if (name === 'a') { link = undefined; round = '' } else if (name === 'nav' || name === 'h1' || name === 'h2') bar = false; continue }
    if (/^h[12]$/.test(name) && !/\b(?:logo|site-title|header__heading)\b/.test(has.class ?? '')) bar = false
    if (name === 'div' || name === 'span') boxed = lower(`${has.class ?? ''} ${has.id ?? ''}`)
    if (has.style) inline.push(`x{${unwritten(has.style)}}`)
    if (name === 'html') spoken = has.lang ?? ''
    else if (name === 'base' && has.href) base = urlOf(has.href, at) ?? at
    else if (name === 'meta') { const key = lower(has.name ?? has.property ?? has.itemprop ?? has['http-equiv'] ?? ''); if (key && has.content) meta[key] ??= flat(has.content) }
    else if (name === 'style') inline.push(html.slice(until, shut(html, 'style', until)))
    else if (name === 'script') { if (/ld\+json/i.test(has.type ?? '')) scripts.push(html.slice(until, shut(html, 'script', until))) }
    else if (name === 'link') { const rel = lower(has.rel ?? ''), url = urlOf(has.href, base); if (url && /icon/.test(rel) && !rel.includes('mask')) icons.push({ url, sure: rel.includes('apple') ? .5 : /svg/.test(`${has.type}${has.href}`) ? .45 : .28 + Math.min(512, Number.parseInt(has.sizes ?? '0', 10) || 0) / 3_000 }) }
    else if (name === 'a') { link = has.href; round = lower(`${has.class ?? ''} ${has.id ?? ''}`); const said = unwritten(has.href ?? ''); if (/^tel:/i.test(said)) phone ||= opened(said.slice(4)).trim(); else if (/^mailto:/i.test(said)) email ||= said.slice(7).split('?')[0]!.trim() }
    else if (name === 'img') {
      const url = urlOf(largest(has.srcset ?? has['data-srcset']) ?? has['data-src'] ?? has['data-lazy-src'] ?? has.src, base) ?? urlOf(has['data-src'] ?? has.src, base); if (!url) continue
      const hint = lower(`${has.alt ?? ''} ${has.class ?? ''} ${has.id ?? ''} ${url.split('/').pop()}`), wide = Number.parseInt(has.width ?? '0', 10) || 0
      if (/whatsapp|facebook|instagram|tiktok|telegram|google|tripadvisor|visa|mastercard|payment|flag|spinner|pixel|avatar/.test(hint)) continue
      // "brands" and "client-logo-1" are somebody else's, unless they lead home.
      const home = isHome(link), theirs = !home && /brands|logos|client|partner|sponsor|trusted|award|press\b/.test(hint), top = !!head || bar, called = !theirs && (LOGO.test(hint) || (home && LOGO.test(`${round} ${boxed}`))), sure = called ? (top && home ? .95 : top || home ? .9 : foot ? .5 : .6) : top && home ? .8 : home && !foot ? .55 : 0
      if (home && !foot && sure >= .55) alt ||= flat(has.alt ?? '').replace(/\b(?:logo|home)\b/gi, '').replace(/^[\s|–-]+|[\s|–-]+$/g, '')
      if (sure) marks.push({ url, hint, sure }); else if (!foot && pictures.length < 8 && !/icon|\.svg/.test(hint) && (!wide || wide >= 480)) pictures.push(url)
    }
  }
  const { all: known, business: nodes } = nodesOf(scripts), node = nodes.find((one) => textOf(one.name)), site = known.find((one) => one['@type'] === 'WebSite' && textOf(one.name)), logo = nodes.map((one) => logoIn(one.logo, known)).find(Boolean)
  for (const [said, sure] of [[logo, .85], [meta['og:logo'], .7]] as const) { const url = urlOf(said, base); if (url) marks.push({ url, sure }) }
  marks.push(...icons)
  // The part of the title that is in the address is the name; "Home" never is.
  // "us.quay.com" and "shop.quay.com" are Quay; "hm.co.uk" is not "Co".
  const own = host.replace(/^(?:[a-z]{2}|shop|store|home|m)\.(?=[\w-]+\.)(?!(?:com?|org|net|ac)\.[a-z]{2}$)/, '').split('.')[0]!, place = bare(own), parts = [title, meta['og:title'] ?? ''].flatMap((one) => one.split(/\s+[|–—:·•»-]\s+|\s*\|\s*/)).map((one) => one.trim().replace(/^(?:welcome to|chào mừng (?:bạn )?đến(?: với)?)\s+/i, '')).filter((one) => one && !/^welcome\b/i.test(one))
  // "Pimlico Plumbers - Property care in London": the name is what stands before the line.
  const short = (one: string) => (one.length > 26 ? one.split(/\s+[|–—:·•»-]\s+|\s*\|\s*/)[0]!.trim() : one)
  // Where each was found: what stands in two places is the name more surely than what is said twice in one.
  const names = ([[short(textOf(node?.name)), .85, 'data'], [short(meta['og:site_name'] ?? ''), .8, 'meta'], [short(textOf(site?.name)), .75, 'data'], [meta['application-name'] ?? '', .6, 'meta'], [meta['apple-mobile-web-app-title'] ?? '', .6, 'meta'], [holderIn(words), .5, 'foot'], [short(alt), .4, 'logo'], ...parts.map((one, n): [string, number, string] => [one, .45 - n * .02, 'title'])] as [string, number, string][]).filter(([one]) => one.length > 1 && one.length < 60 && !NO_NAME.test(one) && !/^(?:www\.|https?:)|^[\w-]+(?:\.[\w-]+)*\.(?:com|net|org|co|io|vn|uk|shop|png|jpe?g|svg|webp|gif)$/i.test(one) && lower(one) !== host)
  const fits = (one: string) => { const said = bare(one); return !!said && (said === place ? .3 : said.length > 3 && (place.includes(said) || said.includes(place)) ? .25 : 0) }
  const agrees = (one: string, from: string) => (names.some(([other, , where]) => where !== from && bare(other) === bare(one)) ? .1 : 0)
  const name = names.map(([one, sure, from]): [string, number] => [one, sure + (fits(one) || 0) + agrees(one, from)]).sort((a, z) => z[1] - a[1])[0]?.[0] ?? own.replace(/(^|-)([a-z])/g, (_, gap: string, one: string) => (gap ? ' ' : '') + one.toUpperCase())
  const about = meta.description ?? meta['og:description'] ?? textOf(node?.description), first = about ? /^.{20,}?[.!?](?=\s|$)/.exec(about)?.[0] ?? about : heads.find((one) => one.length > 12 && one.length < 100 && bare(one) !== bare(name))
  const address = nodes.map((one) => one.address as string | Node | undefined).find(Boolean), where = typeof address === 'string' ? flat(address) : address ? [address.streetAddress, address.addressLocality, address.postalCode].map(textOf).filter(Boolean).join(', ') : ''
  const styles = [...inline, ...sheets], { colours, sure } = coloursOf(styles, meta['theme-color'] ?? meta['msapplication-tilecolor']), letters = lettersOf(styles), cover = urlOf(meta['og:image'] ?? meta['og:image:url'] ?? meta['twitter:image'], base)
  const once = new Set<string>(), its = bare(name), best = marks.map(({ hint, ...one }): Mark => ({ ...one, sure: one.sure + (its.length > 3 && bare(hint ?? '').includes(its) ? .08 : 0) })).sort((a, z) => z.sure - a.sure).filter((one) => { const key = one.url ?? one.svg!; return !once.has(key) && !!once.add(key) }).slice(0, 8)
  const tel = phone || textOf(node?.telephone), mail = email || textOf(node?.email).replace(/^mailto:/, ''), text = words.join(' '), land = /Shopify\.country\s*=\s*"([A-Z]{2})"/.exec(html)?.[1], tongued = localeOf(spoken || (meta['content-language'] ?? ''), meta['og:locale'] ?? '', text), locale = land && /^[a-z]+$/.test(tongued) && tongued !== 'vi' ? `${tongued}-${land}` : tongued, currency = currencyIn(html, host, text, locale)
  return {
    name, marks: best, colours, pictures: [...new Set([...(cover ? [cover] : []), ...pictures])].filter((one) => !best.some((each) => each.url === one)).slice(0, 6), words: cut([title, about, ...nodes.map((one) => String(one['@type'])), ...heads, ...words].join(' '), 6_000),
    ...(first ? { line: cut(first, 140) } : {}), ...(sure && colours.length ? { sure } : {}), ...(currency ? { currency } : {}), ...(locale ? { locale } : {}), ...(letters ? { letters } : {}), ...(/\d{5}/.test(tel.replace(/\D/g, '')) && tel.length < 30 ? { phone: tel } : {}), ...(/^[^\s@]+@[^\s@]+\.\w+$/.test(mail) ? { email: mail } : {}), ...(where ? { place: cut(where, 120) } : {}),
  }
}
/** A front page is asked for once more when it fails at once: a tired website often answers the second time. */
export async function twice<T>(reach: (address: string) => Promise<T>, address: string): Promise<T> { const since = Date.now(); try { return await reach(address) } catch (error) { if (Date.now() - since > 4_000) throw error; return reach(address) } }
/** The words of a page, in the letters it says it is written in. */
export async function wordsOf({ blob, type }: { blob: Blob; type: string }): Promise<string> {
  const bytes = await blob.arrayBuffer(), said = /charset=["']?([\w-]+)/i.exec(type)?.[1] ?? /<meta[^>]+charset=["']?([\w-]+)/i.exec(new TextDecoder('latin1').decode(bytes.slice(0, 2_048)))?.[1]
  try { return new TextDecoder(said ?? 'utf-8').decode(bytes) } catch { return new TextDecoder().decode(bytes) }
}
/** Drawn in the page itself it takes its colours from round it; by itself it needs a name for what it is and, without one, a colour. */
export const drawnAlone = (svg: string) => (/^<svg[^>]*\sxmlns=/i.test(svg) ? svg : svg.replace(/^<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"')).replaceAll('currentColor', '#111111').replace(/xlink:href/g, 'href')
