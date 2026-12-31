// origin: a partner's rules, made to hold for any shop or agency. Brand voice, search basics, origin names and sentence splits — pure, with no model asked.
import { fold } from '../../base/fold.ts'

export interface SourcedClaimGroup { group: string; phrases: string[]; stops?: boolean }
export interface SeoRules {
  titleMin: number; titleMax: number; blockAllCapsTitle: boolean
  descMin: number; descMax: number; mustContain: string
  slugMatch: number
  minLinks: number; maxLinks: number
}
export interface CopyRules {
  storeName?: string
  hotline?: string
  allowedDomains?: string[]
  allowedNumbers?: string[]
  bannedWords?: string[]
  exemptPhrases?: string[]
  hedges?: string[]
  cliches?: string[]
  sourcedClaims?: SourcedClaimGroup[]
  /** Required refund percentage beside counterfeit claims (e.g. 200). Unset = disabled. */
  guaranteePct?: number
  /** When true, emoji/pictographs stop approval instead of warning. */
  blockSigns?: boolean
  seo?: Partial<SeoRules>
  length?: { min?: number; max?: number }
  dedup?: { near?: number; same?: number }
  /** Fixed boilerplate sentences (commitments, CTAs) stripped before duplicate checks. */
  fixedLines?: string[]
}

export interface ResolvedCopyRules {
  storeName: string; hotline: string; allowedDomains: string[]; allowedNumbers: string[]
  bannedWords: string[]; exemptPhrases: string[]; hedges: string[]; cliches: string[]
  sourcedClaims: SourcedClaimGroup[]; guaranteePct?: number; blockSigns: boolean
  seo: SeoRules; length: { min: number; max: number }; dedup: { near: number; same: number }; fixedLines: string[]
}

export const DEFAULT_HEDGES: readonly string[] = [
  'up to around', 'usually around', 'typically around', 'typically about', 'according to usual standards',
  'có thể lên tới', 'thường đạt khoảng', 'theo chuẩn thông thường',
]
export const DEFAULT_CLICHES: readonly string[] = [
  "in today's modern world", "in today's busy world", 'in this day and age', 'nowadays',
  'trong cuộc sống hiện đại', 'trong cuộc sống bận rộn', 'ngày nay', 'trong thời đại', 'cuộc sống ngày càng',
]
export const DEFAULT_SEO_RULES: SeoRules = {
  titleMin: 50, titleMax: 60, blockAllCapsTitle: true,
  descMin: 120, descMax: 155, mustContain: '',
  slugMatch: 0.5, minLinks: 1, maxLinks: 12,
}
export const DEFAULT_COPY_RULES: ResolvedCopyRules = {
  storeName: '', hotline: '', allowedDomains: [], allowedNumbers: [],
  bannedWords: [], exemptPhrases: [], hedges: [...DEFAULT_HEDGES], cliches: [...DEFAULT_CLICHES],
  sourcedClaims: [], blockSigns: false,
  seo: { ...DEFAULT_SEO_RULES }, length: { min: 60, max: 1600 }, dedup: { near: 0.35, same: 0.75 }, fixedLines: [],
}

export const bare = (text: string): string => fold(text)
export const escRe = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
/** Plain words without markdown links, emphasis or inline code. */
export const stripMarkup = (text: string): string => text
  .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
  .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
  .replace(/[*_`~]/g, '')

const isObj = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v)
const isStrList = (v: unknown): v is string[] => Array.isArray(v) && v.every((one) => typeof one === 'string')

/** Strictly validates a saved CopyRules object on both save and load. Empty array = valid. */
export function validateCopyRules(input: unknown): string[] {
  if (input === undefined || input === null) return []
  if (!isObj(input)) return ['copyRules must be an object']
  const out: string[] = []
  for (const key of ['storeName', 'hotline'] as const) if (input[key] !== undefined && typeof input[key] !== 'string') out.push(`${key} must be a string`)
  for (const key of ['allowedDomains', 'allowedNumbers', 'bannedWords', 'exemptPhrases', 'hedges', 'cliches', 'fixedLines'] as const)
    if (input[key] !== undefined && !isStrList(input[key])) out.push(`${key} must be a list of strings`)
  if (input.guaranteePct !== undefined && (typeof input.guaranteePct !== 'number' || !Number.isFinite(input.guaranteePct) || input.guaranteePct <= 0 || input.guaranteePct > 1000))
    out.push('guaranteePct must be a number between 1 and 1000')
  if (input.blockSigns !== undefined && typeof input.blockSigns !== 'boolean') out.push('blockSigns must be true or false')
  if (input.sourcedClaims !== undefined) {
    if (!Array.isArray(input.sourcedClaims)) out.push('sourcedClaims must be a list')
    else input.sourcedClaims.forEach((one, n) => {
      if (!isObj(one) || typeof one.group !== 'string' || !isStrList(one.phrases) || (one.stops !== undefined && typeof one.stops !== 'boolean'))
        out.push(`sourcedClaims[${n}] is invalid`)
    })
  }
  const num = (box: Record<string, unknown>, path: string, key: string, min: number, max?: number, int?: boolean): number | undefined => {
    const v = box[key]; if (v === undefined) return undefined
    if (typeof v !== 'number' || !Number.isFinite(v)) { out.push(`${path}.${key} must be a number`); return undefined }
    if (int && !Number.isInteger(v)) out.push(`${path}.${key} must be a whole number`)
    if (v < min) out.push(`${path}.${key} must be >= ${min}`)
    if (max !== undefined && v > max) out.push(`${path}.${key} must be <= ${max}`)
    return v
  }
  if (input.length !== undefined) {
    if (!isObj(input.length)) out.push('length must be an object')
    else {
      const a = num(input.length, 'length', 'min', 1, undefined, true), b = num(input.length, 'length', 'max', 1, undefined, true)
      if (a !== undefined && b !== undefined && a > b) out.push('length.min must be <= length.max')
    }
  }
  if (input.dedup !== undefined) {
    if (!isObj(input.dedup)) out.push('dedup must be an object')
    else {
      const a = num(input.dedup, 'dedup', 'near', 0, 1), b = num(input.dedup, 'dedup', 'same', 0, 1)
      if (a !== undefined && b !== undefined && a > b) out.push('dedup.near must be <= dedup.same')
    }
  }
  if (input.seo !== undefined) {
    if (!isObj(input.seo)) out.push('seo must be an object')
    else {
      const t1 = num(input.seo, 'seo', 'titleMin', 1, undefined, true), t2 = num(input.seo, 'seo', 'titleMax', 1, undefined, true)
      if (t1 !== undefined && t2 !== undefined && t1 > t2) out.push('seo.titleMin must be <= seo.titleMax')
      const d1 = num(input.seo, 'seo', 'descMin', 1, undefined, true), d2 = num(input.seo, 'seo', 'descMax', 1, undefined, true)
      if (d1 !== undefined && d2 !== undefined && d1 > d2) out.push('seo.descMin must be <= seo.descMax')
      num(input.seo, 'seo', 'slugMatch', 0, 1)
      const l1 = num(input.seo, 'seo', 'minLinks', 0, undefined, true), l2 = num(input.seo, 'seo', 'maxLinks', 0, undefined, true)
      if (l1 !== undefined && l2 !== undefined && l1 > l2) out.push('seo.minLinks must be <= seo.maxLinks')
      if (input.seo.blockAllCapsTitle !== undefined && typeof input.seo.blockAllCapsTitle !== 'boolean') out.push('seo.blockAllCapsTitle must be true or false')
      if (input.seo.mustContain !== undefined && typeof input.seo.mustContain !== 'string') out.push('seo.mustContain must be a string')
    }
  }
  return out
}

/** Deep-merges saved rules over defaults; invalid input safely falls back to defaults. */
export function mergeCopyRules(saved?: unknown): ResolvedCopyRules {
  if (!saved || validateCopyRules(saved).length) return structuredClone(DEFAULT_COPY_RULES)
  const r = saved as CopyRules
  const seo: SeoRules = { ...DEFAULT_SEO_RULES, ...(r.seo ?? {}), mustContain: r.seo?.mustContain ?? r.storeName ?? '' }
  return {
    storeName: r.storeName ?? '',
    hotline: r.hotline ?? '',
    allowedDomains: [...(r.allowedDomains ?? [])],
    allowedNumbers: [...(r.allowedNumbers ?? [])],
    bannedWords: [...(r.bannedWords ?? [])],
    exemptPhrases: [...(r.exemptPhrases ?? [])],
    hedges: r.hedges ? [...r.hedges] : [...DEFAULT_HEDGES],
    cliches: r.cliches ? [...r.cliches] : [...DEFAULT_CLICHES],
    sourcedClaims: r.sourcedClaims ? r.sourcedClaims.map((one) => ({ ...one, phrases: [...one.phrases] })) : [],
    ...(r.guaranteePct !== undefined ? { guaranteePct: r.guaranteePct } : {}),
    blockSigns: r.blockSigns ?? false,
    seo,
    length: { min: r.length?.min ?? DEFAULT_COPY_RULES.length.min, max: r.length?.max ?? DEFAULT_COPY_RULES.length.max },
    dedup: { near: r.dedup?.near ?? DEFAULT_COPY_RULES.dedup.near, same: r.dedup?.same ?? DEFAULT_COPY_RULES.dedup.same },
    fixedLines: [...(r.fixedLines ?? [])],
  }
}

// ---- Sentences: numbered 1..N without breaking decimals, abbreviations or URLs
export interface Sentence { at: number; text: string }
const ABBREV = new Set(['dr', 'no', 'mr', 'mrs', 'ms', 'st', 'vol', 'tp', 'v.v', 'tr', 'ts', 'ths', 'pgs', 'gs', 'eg', 'ie', 'etc'])

export function splitSentences(text: string): Sentence[] {
  const out: Sentence[] = []
  let at = 0
  for (const rawLine of text.replace(/\r\n?/g, '\n').split('\n')) {
    const line = rawLine.trim()
    if (!line || /^[-*_]{3,}$/.test(line)) continue
    let start = 0
    for (let i = 0; i < line.length; i += 1) {
      const ch = line[i]!
      if (ch !== '.' && ch !== '!' && ch !== '?') continue
      // Skip decimals (1.7), ellipsis, or URLs (example.com)
      if (ch === '.' && i > 0 && i + 1 < line.length && /\d/.test(line[i - 1]!) && /\d/.test(line[i + 1]!)) continue
      if (ch === '.' && i + 1 < line.length && !/\s/.test(line[i + 1]!)) continue
      const before = line.slice(start, i).trim()
      const lastWord = before.split(/\s+/).at(-1)?.toLowerCase().replace(/[^a-z.]/g, '') ?? ''
      if (ch === '.' && ABBREV.has(lastWord)) continue
      const seg = line.slice(start, i + 1).trim()
      if (seg) { at += 1; out.push({ at, text: seg }) }
      start = i + 1
      while (start < line.length && /\s/.test(line[start]!)) start += 1
    }
    const tail = line.slice(start).trim()
    if (tail) { at += 1; out.push({ at, text: tail }) }
  }
  return out
}

// ---- Optional SEO meta header block (**SEO Title:** ... ---) and conclusion-to-SEO-desc sync
export interface ParsedSeoMeta { has: boolean; title: string; desc: string; slug: string; breadcrumb: string; body: string }
const RE_META = /^\*\*SEO Title:\*\*[ \t]*(.*)\n\*\*SEO Description:\*\*[ \t]*(.*)\n\*\*URL:\*\*[ \t]*(.*)\n(?:\*\*Breadcrumb:\*\*[ \t]*(.*)\n)?(?:[ \t]*\n)*---[ \t]*\n/m

export function parseSeoMeta(md: string): ParsedSeoMeta {
  const s = md.replace(/\r\n?/g, '\n')
  const m = RE_META.exec(s)
  if (!m) return { has: false, title: '', desc: '', slug: '', breadcrumb: '', body: s }
  return {
    has: true, title: (m[1] ?? '').trim(), desc: (m[2] ?? '').trim(), slug: (m[3] ?? '').trim(),
    breadcrumb: (m[4] ?? '').trim(), body: s.slice((m.index ?? 0) + m[0].length),
  }
}

/** First sentence of the final bold-opening conclusion paragraph, preserving dots inside **bold names** ("**Kettle No. 5**"). */
export function firstConclusionSentence(body: string): string | undefined {
  const paras = body.replace(/\r\n?/g, '\n').split(/\n{2,}/).map((p) => p.trim()).filter((p) => p && !/^(?:[#>|]|[-+*]\s|\d+\.)/.test(p))
  const boldPara = [...paras].reverse().find((p) => /^\*\*[^*]+\*\*/.test(p))
  if (!boldPara) return undefined
  const boldEnd = boldPara.indexOf('**', 2) + 2
  for (let i = boldEnd; i < boldPara.length; i += 1) {
    if (!'.!?'.includes(boldPara[i]!)) continue
    const after = boldPara.slice(i + 1)
    if (after.trim() !== '' && !/^\s+[\p{Lu}\d*[]/u.test(after)) continue
    const prev = boldPara.slice(boldEnd, i).trim().split(/\s+/).at(-1)?.toLowerCase().replace(/[^a-z.]/g, '') ?? ''
    if (ABBREV.has(prev)) continue
    return boldPara.slice(0, i + 1).trim()
  }
  return boldPara
}

/** Copies the first conclusion sentence into the **SEO Description:** line when present. */
export function syncSeoDesc(md: string): string {
  const meta = parseSeoMeta(md)
  if (!meta.has) return md
  const first = firstConclusionSentence(meta.body)
  if (!first) return md
  const line = stripMarkup(first).replace(/\s+/g, ' ').trim()
  return md.replace(/^(\*\*SEO Description:\*\*)[ \t]*.*$/m, (_, head: string) => `${head} ${line}`)
}

/** Real footnote marker `*` after removing **bold** and *italic* so italics and `5 * 2` never fake one. */
export function hasFootnote(line: string): boolean {
  const plain = line.replace(/\*\*[^*]+\*\*/g, '').replace(/(^|[^*\w])\*([^*\s][^*]*?)\*(?=[^*\w]|$)/g, '$1$2')
  return /\S\*(?=\s|$|[.,;:)])|\(\*\)|^\s*\*\s/.test(plain)
}

// ---- SEO keyword & slug helpers
export function mainKeywords(name: string, brand = ''): string[] {
  const tok = (s: string) => bare(s).split(/[\s;:()/–—]+|,(?!\d)|(?<=\D)-|-(?=\D)/).filter(Boolean)
  const brandSet = new Set(tok(brand)), isCode = (t: string) => /[a-z]/.test(t) && /\d/.test(t), all = tok(name)
  const core = all.filter((t) => !brandSet.has(t) && !isCode(t))
  if (core.length) return core
  const noBrand = all.filter((t) => !brandSet.has(t))
  return noBrand.length ? noBrand : all
}

export function containsKeyword(text: string, name: string, brand = ''): boolean {
  const kw = mainKeywords(name, brand)
  if (!kw.length) return true
  const brandSet = new Set(bare(brand).split(/\s+/).filter(Boolean))
  const toks = bare(stripMarkup(text)).split(/[\s;:()/–—!?"']+|,(?!\d)|\.(?!\d)/).filter(Boolean)
  for (let i = 0; i < toks.length; i += 1) {
    if (toks[i] !== kw[0]) continue
    let k = 1, j = i + 1
    while (k < kw.length && j < toks.length) {
      const t = toks[j]!
      if (t === kw[k]) { k += 1; j += 1; continue }
      if (brandSet.has(t) || (/[a-z]/.test(t) && /\d/.test(t))) { j += 1; continue }
      break
    }
    if (k === kw.length) return true
  }
  return false
}

export const slugify = (text: string): string => bare(text).replace(/[^a-z0-9\s-]/g, ' ').trim().replace(/[\s-]+/g, '-').replace(/^-|-$/g, '')

// ---- Path-bounded domain whitelist & hotline phone allowlist
export function domainAllowed(rawUrl: string, allowed: readonly string[]): boolean {
  if (!allowed.length) return false
  let url: URL
  try { url = new URL(/^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`) } catch { return false }
  const host = url.hostname.replace(/^www\./, '').toLowerCase(), path = url.pathname.replace(/\/+$/, '')
  return allowed.some((entry) => {
    const clean = entry.trim().replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/\/+$/, '')
    const [dh = '', ...dp] = clean.toLowerCase().split('/')
    if (!dh || (host !== dh && !host.endsWith(`.${dh}`))) return false
    if (!dp.length) return true
    const prefix = `/${dp.join('/')}`
    return path === prefix || path.startsWith(`${prefix}/`)
  })
}

export function phoneAllowed(rawPhone: string, hotline: string): boolean {
  const target = hotline.replace(/\D/g, '')
  return !!target && rawPhone.replace(/\D/g, '') === target
}

/** Dates (12/05/2026, 2026-12-27) and 12-14 digit GTIN/EAN barcodes are never phone numbers. */
export function isDateOrBarcode(raw: string): boolean {
  const t = raw.trim()
  if (/^\d{1,4}[-./]\d{1,2}[-./]\d{1,4}$/.test(t)) return true
  const digits = t.replace(/\D/g, '')
  return /^\d+$/.test(t) && digits.length >= 12 && digits.length <= 14
}

// ---- Country / origin gate (all ISO regions via Intl.DisplayNames, both EN & VI)
const REGION_ALIASES: string[][] = [
  ['eu', 'europe', 'chau au'], ['germany', 'duc'], ['italy', 'y'], ['france', 'phap'], ['uk', 'united kingdom', 'england', 'britain', 'anh'],
  ['us', 'usa', 'united states', 'my', 'hoa ky'], ['switzerland', 'thuy si'], ['netherlands', 'holland', 'ha lan'], ['czech', 'czechia', 'sec'],
  ['japan', 'nhat', 'nhat ban'], ['china', 'trung quoc'], ['vietnam', 'viet nam'], ['thailand', 'thai lan'],
  ['korea', 'south korea', 'han quoc'], ['spain', 'tay ban nha'], ['portugal', 'bo dao nha'], ['poland', 'ba lan'],
  ['austria', 'ao'], ['belgium', 'bi'], ['sweden', 'thuy dien'], ['denmark', 'dan mach'], ['finland', 'phan lan'],
  ['australia', 'uc'], ['taiwan', 'dai loan'], ['indonesia'], ['malaysia'], ['india', 'an do'], ['turkey', 'turkiye', 'tho nhi ky'],
]
const REGION_LABELS: string[] = [
  'Europe', 'Germany', 'Italy', 'France', 'UK',
  'USA', 'Switzerland', 'Netherlands', 'Czechia',
  'Japan', 'China', 'Vietnam', 'Thailand',
  'South Korea', 'Spain', 'Portugal', 'Poland',
  'Austria', 'Belgium', 'Sweden', 'Denmark', 'Finland',
  'Australia', 'Taiwan', 'Indonesia', 'Malaysia', 'India', 'Turkey',
]
const REGION_PROPER: string[][] = [
  ['Europe', 'châu Âu', 'EU'], ['Germany', 'Đức'], ['Italy', 'Ý'], ['France', 'Pháp'], ['UK', 'England', 'Britain', 'Anh'],
  ['US', 'USA', 'Mỹ', 'Hoa Kỳ'], ['Switzerland', 'Thụy Sĩ'], ['Netherlands', 'Hà Lan'], ['Czechia', 'Séc'],
  ['Japan', 'Nhật', 'Nhật Bản'], ['China', 'Trung Quốc'], ['Vietnam', 'Việt Nam'], ['Thailand', 'Thái Lan'],
  ['Korea', 'South Korea', 'Hàn Quốc'], ['Spain', 'Tây Ban Nha'], ['Portugal', 'Bồ Đào Nha'], ['Poland', 'Ba Lan'],
  ['Austria', 'Áo'], ['Belgium', 'Bỉ'], ['Sweden', 'Thụy Điển'], ['Denmark', 'Đan Mạch'], ['Finland', 'Phần Lan'],
  ['Australia', 'Úc'], ['Taiwan', 'Đài Loan'], ['Indonesia'], ['Malaysia'], ['India', 'Ấn Độ'], ['Turkey', 'Thổ Nhĩ Kỳ'],
]
try {
  const en = new Intl.DisplayNames(['en'], { type: 'region', fallback: 'none' })
  const vi = new Intl.DisplayNames(['vi'], { type: 'region', fallback: 'none' })
  for (let a = 65; a <= 90; a += 1) for (let b = 65; b <= 90; b += 1) {
    const code = String.fromCharCode(a, b), nameEn = en.of(code), nameVi = vi.of(code)
    if (!nameEn || !nameVi) continue
    const aliases = [bare(nameEn), bare(nameVi)]
    if (REGION_ALIASES.some((group) => aliases.some((one) => group.includes(one)))) continue
    REGION_ALIASES.push(aliases); REGION_LABELS.push(nameEn); REGION_PROPER.push([nameEn, nameVi])
  }
} catch { /* Intl.DisplayNames unavailable in minimal runtime */ }

export function originAliases(name: string): string[] {
  const key = bare(name).trim()
  if (!key) return []
  return REGION_ALIASES.find((group) => group.includes(key)) ?? [key]
}

const ORIGIN_PHRASE = String.raw`(?<![a-z0-9])(?:made in|manufactured in|crafted in|produced in|origin|country of origin|imported from|xuat xu|nguon goc|san xuat (?:tai|o)|che tao tai|lap rap tai|nhap khau|nhap tu)`
const AFTER_PHRASE = String.raw`\s*[:|–-]?\s*(?:(?:directly|truc tiep|nguyen chiec|chinh hang|chinh ngach|from|in|tu|tai)\s+)*`
const RE_ORIGIN_PHRASE = new RegExp(ORIGIN_PHRASE)
const RE_CACHE = new Map<string, RegExp>()
const cached = (key: string, make: () => RegExp) => { let r = RE_CACHE.get(key); if (!r) RE_CACHE.set(key, r = make()); return r }
const hasProper = (raw: string, proper: string) => cached(`p:${proper}`, () => new RegExp(`(?<![\\p{L}\\p{N}])${escRe(proper)}(?![\\p{L}\\p{N}])`, 'u')).test(raw)
const afterOriginPhrase = (folded: string, alias: string) => cached(`a:${alias}`, () => new RegExp(`${ORIGIN_PHRASE}${AFTER_PHRASE}${escRe(alias)}(?![a-z0-9])`)).test(folded)
const goodsOfCountry = (raw: string, proper: string) => cached(`g:${proper}`, () => new RegExp(`(?<![\\p{L}])(?<![Kk]hách |[Cc]ửa )[Hh]àng (?:nội địa )?${escRe(proper)}(?![\\p{L}\\p{N}])`, 'u')).test(raw)

/** Returns country claims in one line that conflict with `recordedOrigin` (empty = matches or no origin claim). */
export function conflictingOrigins(line: string, recordedOrigin: string, inSeoTitle = false): string[] {
  const raw = stripMarkup(line).normalize('NFC'), folded = bare(raw), recorded = originAliases(recordedOrigin)
  const out: string[] = []
  const hasPhrase = RE_ORIGIN_PHRASE.test(folded), hasGoods = /[Hh]àng /u.test(raw)
  if (!hasPhrase && !inSeoTitle && !hasGoods) return out
  for (let i = 0; i < REGION_ALIASES.length; i += 1) {
    const aliases = REGION_ALIASES[i]!
    if (aliases.some((a) => recorded.includes(a))) continue
    const propers = REGION_PROPER[i]!.map((p) => p.normalize('NFC'))
    const viaPhrase = hasPhrase && aliases.some((a) => afterOriginPhrase(folded, a) && (a.length > 3 || [...propers, a.toUpperCase()].some((p) => hasProper(raw, p))))
    const viaTitle = inSeoTitle && i > 0 && propers.some((p) => hasProper(raw, p))
    const viaGoods = hasGoods && propers.some((p) => goodsOfCountry(raw, p))
    if (viaPhrase || viaTitle || viaGoods) out.push(REGION_LABELS[i]!)
  }
  return out
}
