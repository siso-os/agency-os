// origin: a partner's checks, taken over as code and made to hold for any shop or agency. What a machine can see is wrong with words about a product, with
// no model asked: hidden markup, invented figures/units/tech names, hedges, unfootnoted claims, wrong origin, counterfeit-refund mismatch, boasts, typed prices,
// disallowed links/phones, banned brand-voice words, search basics, and duplicate copy. Each finding names the sentence and why.
import type { Field, Row, Table } from '../../base/model.ts'
import {
  bare, conflictingOrigins, containsKeyword, domainAllowed, escRe, hasFootnote, isDateOrBarcode, mainKeywords,
  mergeCopyRules, parseSeoMeta, phoneAllowed, slugify, splitSentences, stripMarkup, syncSeoDesc, validateCopyRules,
  DEFAULT_COPY_RULES, type CopyRules, type ResolvedCopyRules, type Sentence,
} from './rules.ts'

export { DEFAULT_COPY_RULES, mergeCopyRules, parseSeoMeta, splitSentences, syncSeoDesc, validateCopyRules, hasFootnote, mainKeywords, containsKeyword, slugify }
export type { CopyRules, ResolvedCopyRules, Sentence }

export type Stop = 'none' | 'number' | 'unit' | 'boast' | 'price' | 'reach' | 'fact' | 'same' | 'markup' | 'tech' | 'hedge' | 'footnote' | 'origin' | 'guarantee' | 'banned' | 'claim' | 'seoTitle' | 'seoDesc' | 'seoSlug' | 'seoLink'
export type Warn = 'short' | 'long' | 'shouts' | 'signs' | 'near' | 'cliche' | 'claim' | 'seoH2'
export interface Found {
  is: Stop | Warn
  stops: boolean
  said: string
  /** 1-based sentence number where this appeared. */
  at?: number
  /** Exact offending sentence, trimmed. */
  sentence?: string
  /** Plain detail (e.g. expected value from product record). */
  why?: string
}

export const LETTERS = { least: 60, most: 1600 }, NEAR = 0.35, SAME = 0.75
const numeric = /\d+(?:[,.]\d+)*/g
const normalized = (value: string) => stripMarkup(value).normalize('NFC')
function plain(n: string) {
  const decimal = n.replace(/[,.](?=[0-9]{3}(?![0-9]))/g, '').replace(',', '.')
  return String(Number(decimal))
}
export function numbersOf(text: string): string[] {
  return Array.from(new Set(Array.from(normalized(text).matchAll(numeric), hit => plain(hit[0]))))
}

const spellings = new Map<string, readonly string[]>([
  ['l', ['l', 'lit', 'lít', 'liter', 'litre', 'liters', 'litres']],
  ['g', ['gr', 'g']], ['inch', ['inch', 'inches']], ['lb', ['lb', 'lbs']],
  ...'mm cm ml kg kw db oz ft m w v a'.split(' ').map(label => [label, [label]] as const),
] as const)
const symbols = new Map<string, string>()
for (const [canonical, labels] of spellings) for (const label of labels) symbols.set(label, canonical)
const unitNames = [...symbols.keys()].sort((a, b) => b.length - a.length).join('|')
const allowedSingle = new Set('WVwvALlmg')
const boundary = /[\p{N}\p{L}]/u.source
const chain = String.raw`${numeric.source}(?:\s*(?:đến|to|[–—/x×-])\s*${numeric.source})*`
const quantity = new RegExp(String.raw`(?<![_\p{N}\p{L}])(${chain})\s*(${unitNames})(?![²³\p{N}\p{L}])(?!\.\s*v(?!${boundary}))`, 'giu')
export function unitsOf(text: string): Map<string, Set<string>> {
  const index = new Map<string, Set<string>>()
  for (const hit of normalized(text).matchAll(quantity)) {
    const label = hit[2]!
    if (label.length === 1 && !allowedSingle.has(label)) continue
    const symbol = symbols.get(label.toLowerCase())!
    for (const value of numbersOf(hit[1]!)) {
      const entries = index.get(value) ?? new Set<string>()
      entries.add(symbol)
      index.set(value, entries)
    }
  }
  return index
}

const regions = ['châu á', 'châu âu', 'hiện nay', 'ngành', 'phân khúc', 'thế giới', 'thị trường', 'toàn cầu', 'việt nam'].join('|')
const context = regions + '|trong (?:các dòng|dòng|loại|ngành|phân khúc|tầm giá)'
const prepositions = 'của|tại|toàn|trên|ở'
const exceptions = new Set('thống đồng ít nhiều hợp độc thực tổng gần nhất'.split(' '))
const prelude = new RegExp(String.raw`(?<![a-z0-9])(?:co mat tai|${bare(prepositions)})\s+(?=${bare(context)})`, 'g')
const stripPrep = (s: string) => s.replace(prelude, '').replace(/(?<![0-9a-z])(?:across|in|of|on)\s+(?=country|industry|market|region|segment|world)/g, '')
const claim = (source: string, end = /\p{L}/u.source) => new RegExp(String.raw`(?<!\p{L})(?:${source})(?!${end})`, 'giu')
const quality = 'bền|cao cấp|hiện đại|rẻ|tiết kiệm|tốt|uy tín|đẹp'
const leadership = /số\s*(?:1|một)|hàng đầu|dẫn đầu|đứng đầu|(?:lần\s+)?đầu\s+tiên/.source
const BOAST = [
  claim(/(?:the\s+)?(?:britain|country|europe|market|world)'?s\s+(?:best|first|leading|cheapest|finest|most\s+\p{L}+|\p{L}+est)/u.source),
  claim(/number\s+one|no\.?\s*1|#1|the\s+(?:best|cheapest)|market[ -]leading|award[ -]winning|unbeatable/.source, boundary),
  claim(String.raw`(?:${quality})\s+nhất(?:\s+(?:(?:${prepositions})\s+)?(?:${regions}))?`),
  claim(String.raw`(?:${leadership})\s+(?:(?:${prepositions}|trong|có mặt tại)\s+)?(?:${context})`),
  claim(/top\s*\d+(?:\s+(?:(?:in|of|on|tại|ở|trên)\s+)?(?:the\s+)?(?:market|world|ngành|phân khúc|thế giới|thị trường|việt nam))?/.source, boundary),
]

const amount = /\d[\d.,]*/.source, sign = /[£¥₫€$]/.source, codes = 'usd|eur|gbp|aud'
const homonyms = 'bào|bộ|chí|dạng|hồ|loạt|nghiệp|nhất|phục|thời|đều|đội'
const dong = String.raw`(?:đ|vnđ|vnd|đồng(?!\s+(?:${homonyms})(?!${boundary})))`
const pricePattern = (pattern: string) => new RegExp(`(?<!${boundary})${pattern}(?!${boundary})`, 'giu')
const magnitude = 'triệu|tr|nghìn|ngàn|k'
const signFirst = String.raw`${sign}\s*${amount}`
const PRICE = [
  new RegExp(signFirst, 'gu'),
  pricePattern(String.raw`${amount}\s*(?:${sign}|${codes}|${dong})`),
  pricePattern(String.raw`(?:giá(?:\s+\p{L}+){0,2}?|chỉ|còn)\s*(?:chỉ|từ|còn)?\s*${amount}\s*(?:${magnitude}|tỷ|tỉ)`),
]
const shipping = /free\s*(?:shipping|delivery)|freeship|miễn phí(?:\s+(?:giao hàng|vận chuyển|ship))?|đơn(?:\s+hàng)?(?:\s+có\s+giá\s+trị)?/.source
const threshold = /(?:\s+(?:for|on|orders|toàn quốc|cho))*\s+(?:from|over|above|từ|trên|tối thiểu|chỉ từ)\s+/.source
const FREE_SHIP = new RegExp(String.raw`(?<!${boundary})(?:${shipping})${threshold}(?:${signFirst}|${amount}\s*(?:${sign}|${codes}|vnd|vnđ|đồng|đ|${magnitude}))`, 'giu')

const URL_RE = /https?:\/\/[^\s)\]>"']+|(?<![\p{L}\p{N}])www\.[^\s)\]>"']+/giu
const EMAIL_RE = /[\w.+-]+@[\w-]+\.[\w.]+/gu
const PHONE_RE = /(?<![\p{L}\p{N}.,/-])\+?\d[\d\s().-]{7,}\d(?![\p{L}\p{N}/-])/gu
// B3: arrows U+2190-21FF are NOT emoji
const SIGNS = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\p{Extended_Pictographic}]/gu
const SHOUTS = /(?<!\p{L})\p{Lu}{5,}(?:\s+\p{Lu}{2,})*(?!\p{L})/gu
const TECH_NAME = /(?<![\p{L}\p{N}])(\p{Lu}[\p{L}\p{N}]*\p{Ll}\p{Lu}[\p{L}\p{N}]*\+?)|(?<![\p{L}\p{N}])(\p{Lu}[\p{L}\p{N}+-]*\s?[®™])/gu
const MATERIAL_PCT = /(?:chrome|crom|niken|nickel|bpa|cotton|linen|wool|silk|steel|inox|thép|nhôm|độ ẩm|moisture|alcohol|cồn)\D{0,15}\d+\s*%|\d+\s*%\s*(?:chrome|crom|niken|nickel|bpa|cotton|linen|wool|silk|steel|inox|thép|nhôm|pure|organic|natural)/i

const first = (text: string, all: RegExp[]) => all.flatMap((one) => [...text.matchAll(one)].map((hit) => hit[0].replace(/\s+/g, ' ').replace(/[\s.,;:!?]+$/, '')))

const wordsIn = (text: string) => bare(text).match(/[\p{L}\p{N}]+/gu) ?? []
/** Strip SEO meta block, markdown spec tables and brand boilerplate before building 5-word shingles. */
function dedupText(text: string, stripLines: readonly string[] = []): string {
  const meta = parseSeoMeta(text)
  const bodyLines = (meta.has ? meta.body : text).replace(/\r\n?/g, '\n').split('\n').filter((line) => !/^\s*\|/.test(line))
  const fixed = new Set(stripLines.map((one) => bare(stripMarkup(one)).trim()).filter(Boolean))
  let joined = bare(stripMarkup(bodyLines.filter((line) => !fixed.has(bare(stripMarkup(line)).trim())).join(' \n ')))
  for (const one of fixed) joined = joined.split(one).join(' ')
  return joined
}
/** Runs of five words: what two texts share of them says how alike they are. */
export function runs(text: string, stripLines?: readonly string[]): Set<string> {
  const all = wordsIn(stripLines?.length || parseSeoMeta(text).has || /^\s*\|/m.test(text) ? dedupText(text, stripLines) : text)
  const out = new Set<string>()
  for (let n = 0; n + 5 <= all.length; n += 1) out.add(all.slice(n, n + 5).join(' '))
  return out
}
export function alike(a: Set<string>, b: Set<string>): number {
  if (!a.size || !b.size) return 0
  let both = 0
  for (const one of a) if (b.has(one)) both += 1
  return both / (a.size + b.size - both)
}

/** A fact as its column keeps it: a choice by its word, a figure as one. Nothing: the column cannot hold it. */
export function factFor(field: Field, said: string): unknown {
  const text = said.trim(); if (!text) return undefined
  if (field.type === 'choice') return field.options?.find((one) => bare(one.label.trim()) === bare(text))?.id
  if (field.type === 'number' || field.type === 'percent') { const n = Number(text.replace(/\s/g, '').replace(',', '.')); return Number.isFinite(n) ? n : undefined }
  return field.type === 'text' || field.type === 'long' ? text : undefined
}
/** A value of a row as somebody reads it. */
export const factText = (field: Field, value: unknown): string => (value === null || value === undefined || typeof value === 'object' ? '' : field.options?.find((one) => one.id === value)?.label ?? String(value))
/** What is known about a product: every word and figure of its own row. Where its picture lies says nothing about it. */
export const knownOf = (table: Table, row: Row, but: readonly string[] = []): string[] => table.fields.flatMap((field) => (but.includes(field.id) || field.type === 'money' || field.type === 'picture' ? [] : factText(field, row.values[field.id]) || []))

/** Auto-detect origin and brand fields from the product table when not passed explicitly. */
function fieldMatching(table: Table, row: Row, re: RegExp): string {
  const field = table.fields.find((one) => re.test(bare(one.name)))
  return field ? factText(field, row.values[field.id]).trim() : ''
}

/** Derived counts allowed from a product record (e.g. number of colours, accessories, highlight lines, 2-8 split options). */
function derivedCounts(table: Table, row: Row): string[] {
  const out: string[] = []
  for (const field of table.fields) {
    if (field.type === 'money' || field.type === 'picture') continue
    const val = factText(field, row.values[field.id]).trim()
    if (!val) continue
    if (/(colour|color|mau|accessory|accessories|phu kien|highlight|noi bat|feature)/i.test(bare(field.name))) {
      const items = val.split(/[,;·\n]/).filter((x) => x.trim())
      if (items.length >= 2) out.push(String(items.length))
    }
    const parts = val.split(/[/·,]/).filter((x) => x.trim())
    if (parts.length >= 2 && parts.length <= 8) out.push(String(parts.length))
  }
  return out
}

/** S0: hidden markup blocks (`>`, fenced code, raw HTML) where invented facts could hide. */
function hiddenBlocks(text: string): { kind: string; excerpt: string }[] {
  const out: { kind: string; excerpt: string }[] = []
  const lines = text.replace(/\r\n?/g, '\n').split('\n')
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]!
    if (/^\s{0,3}(```|~~~)/.test(line)) {
      out.push({ kind: 'code', excerpt: line.trim() })
      i += 1
      while (i < lines.length && !/^\s{0,3}(```|~~~)/.test(lines[i]!)) i += 1
    } else if (/^\s{0,3}>/.test(line)) {
      out.push({ kind: 'blockquote', excerpt: line.trim().slice(0, 100) })
      while (i + 1 < lines.length && /^\s{0,3}>/.test(lines[i + 1]!)) i += 1
    } else if (/^\s{0,3}<[a-zA-Z!/]/.test(line)) {
      out.push({ kind: 'html', excerpt: line.trim().slice(0, 100) })
      while (i + 1 < lines.length && lines[i + 1]!.trim()) i += 1
    }
  }
  return out
}

export interface SeoDraft { title?: string; desc?: string; slug?: string }
export interface Draft { words: string; facts?: Record<string, string>; seo?: SeoDraft }
export interface CheckContext {
  table: Table
  row: Row
  /** The words of other products. */
  others?: readonly { name: string; runs: Set<string> }[]
  rules?: CopyRules | ResolvedCopyRules
  origin?: string
  brand?: string
}

export function check({ words, facts = {}, seo }: Draft, { table, row, others = [], rules, origin, brand }: CheckContext): Found[] {
  const cfg = mergeCopyRules(rules)
  const out: Found[] = []
  const push = (is: Stop | Warn, stops: boolean, said = '', hit?: { at?: number; sentence?: string; why?: string }) => {
    if (stops && out.some((one) => one.is === is && one.said === said)) return
    out.push({ is, stops, said, ...(hit?.at ? { at: hit.at } : {}), ...(hit?.sentence ? { sentence: hit.sentence } : {}), ...(hit?.why ? { why: hit.why } : {}) })
  }
  const stop = (is: Stop, said = '', hit?: { at?: number; sentence?: string; why?: string }) => push(is, true, said, hit)
  const warn = (is: Warn, said = '', hit?: { at?: number; sentence?: string; why?: string }) => push(is, false, said, hit)

  const text = words.trim().normalize('NFC'), field = (id: string) => table.fields.find((one) => one.id === id)
  if (!text && !Object.values(facts).some((one) => one.trim())) return [{ is: 'none', stops: true, said: '' }]
  for (const [id, said] of Object.entries(facts)) {
    const one = field(id)
    if (said.trim() && (!one || !table.sell?.facts?.includes(id) || factFor(one, said) === undefined)) stop('fact', one ? `${one.name}: ${said.trim()}` : said.trim())
  }
  if (!text) return out

  const meta = parseSeoMeta(text)
  const body = meta.has ? meta.body.trim() : text
  const seoTitle = (seo?.title ?? (meta.has ? meta.title : '')).trim()
  const seoDesc = (seo?.desc ?? (meta.has ? meta.desc : '')).trim()
  const seoSlug = (seo?.slug ?? (meta.has ? meta.slug : '')).trim()
  const hasSeo = !!(seoTitle || seoDesc || seoSlug || meta.has)

  const productName = table.fields[0] ? factText(table.fields[0], row.values[table.fields[0].id]).trim() : ''
  const productBrand = brand ?? fieldMatching(table, row, /\b(brand|maker|thuong hieu|hang)\b/)
  const productOrigin = origin ?? fieldMatching(table, row, /\b(origin|made in|country|xuat xu|nguon goc|san xuat)\b/)

  const knownParts = [...knownOf(table, row), ...Object.values(facts), ...cfg.allowedNumbers, ...(cfg.hotline ? [cfg.hotline] : []), ...(cfg.guaranteePct !== undefined ? [`${cfg.guaranteePct}%`] : [])]
  const known = knownParts.join('\n')
  const knownFolded = bare(known), supportedClaims = stripPrep(knownFolded)
  const knownPcts = new Set([...known.matchAll(/\d+(?:[.,]\d+)?\s*%/g)].map((m) => plain(m[0].replace(/%/g, '').trim())))
  const numbers = new Set([...numbersOf(known), ...derivedCounts(table, row)])
  const units = unitsOf(known)

  // S0: hidden markup blocks
  for (const blk of hiddenBlocks(body)) stop('markup', blk.kind, { sentence: blk.excerpt })

  // Split into numbered sentences (include SEO title/desc when present so F1m/F8/origin run on them too)
  const sentences: Sentence[] = [
    ...(seoTitle ? [{ at: 0, text: seoTitle }] : []),
    ...(seoDesc ? [{ at: 0, text: seoDesc }] : []),
    ...splitSentences(body),
  ]

  // Check sentence-by-sentence so every finding names WHICH sentence and WHY
  for (const seg of sentences) {
    const isMetaTitle = seg.at === 0 && seg.text === seoTitle && !!seoTitle
    const loc = seg.at > 0 ? { at: seg.at, sentence: seg.text } : { sentence: seg.text }

    const productText = normalized(seg.text).replace(FREE_SHIP, ' ')
    const prices = first(productText, PRICE)
    prices.forEach(value => stop('price', value, loc))

    // B2: links (path-bounded whitelist) & emails & phones (hotline allowed; dates/GTINs skipped)
    const urls = [...seg.text.matchAll(URL_RE)].map((m) => m[0].replace(/[.,;:!?)]+$/, ''))
    const badUrls = urls.filter((u) => !domainAllowed(u, cfg.allowedDomains))
    const emails = [...seg.text.matchAll(EMAIL_RE)].map((m) => m[0])
    const noUrls = urls.reduce((acc, u) => acc.replace(u, ' '), seg.text)
    const phones = [...noUrls.matchAll(PHONE_RE)].map((m) => m[0].replace(/[\s.,;:!?-]+$/, '')).filter((p) => !isDateOrBarcode(p) && !phoneAllowed(p, cfg.hotline))
    for (const one of [...badUrls, ...emails, ...phones]) stop('reach', one, loc)

    // Remove matched prices, free-shipping thresholds, URLs, emails, phones before F1/F8 number checks
    const rest = [...prices, ...urls, ...emails, ...phones].reduce((so, one) => so.replace(one, ' '), seg.text.replace(FREE_SHIP, ' '))

    // F1 / F1m / F7: unknown figures
    for (const n of numbersOf(rest)) if (!numbers.has(n)) stop('number', n, loc)

    for (const [value, labels] of unitsOf(rest)) {
      const source = units.get(value)
      if (!source || !numbers.has(value)) continue
      const display = (label: string) => value + ' ' + label
      const why = Array.from(source, display).join(', ')
      for (const label of labels) if (!source.has(label)) stop('unit', display(label), { ...loc, why })
    }

    for (const phrase of first(seg.text, BOAST)) {
      const folded = bare(phrase)
      if (exceptions.has(folded.split(/\s+/, 1)[0]!)) continue
      if (!supportedClaims.includes(stripPrep(folded))) stop('boast', phrase, loc)
    }

    // F3: camelCase / ® / ™ technology names must appear in product record
    for (const m of stripMarkup(seg.text).matchAll(TECH_NAME)) {
      const tech = (m[1] ?? m[2] ?? '').replace(/\s*[®™]$/, '').trim()
      const key = bare(tech)
      if (!key) continue
      if (!new RegExp(`(?<![a-z0-9])${escRe(key)}(?![a-z0-9])`).test(knownFolded)) stop('tech', tech, loc)
    }

    // F4: vague hedge phrases
    const folded = bare(stripMarkup(seg.text))
    for (const hedge of cfg.hedges) {
      const h = bare(hedge).trim()
      if (h && folded.includes(h)) stop('hedge', hedge, loc)
    }

    // F5: %, #1, "number 1", "số 1", "duy nhất" require a real footnote marker `*` (bold/italic stripped first)
    if (/(?:\d\s*%|(?<![a-z0-9])(?:so 1|duy nhat|number 1|only one)(?![a-z0-9])|#1(?![0-9]))/.test(folded) && !hasFootnote(seg.text)) {
      const pcts = [...seg.text.matchAll(/\d+(?:[.,]\d+)?\s*%/g)].map((m) => plain(m[0].replace(/%/g, '').trim()))
      const allKnownPct = pcts.length > 0 && !/(?:so 1|duy nhat|number 1|only one|#1)/.test(folded) && pcts.every((p) => knownPcts.has(p))
      const exempt = allKnownPct
        || (cfg.guaranteePct !== undefined && new RegExp(`(?:hoan tien|refund)\\D{0,15}${cfg.guaranteePct}\\s*%`).test(folded))
        || /100\s*%.{0,35}(?:chinh hang|genuine|authentic)|(?:chinh hang|genuine|authentic).{0,35}100\s*%|theo (?:cong bo|nha san xuat|hang)|according to (?:the )?(?:manufacturer|maker|brand)/.test(folded)
        || MATERIAL_PCT.test(seg.text)
      if (!exempt) stop('footnote', seg.text.match(/\d+(?:[.,]\d+)?\s*%|#1|số 1|duy nhất|number 1|only one/i)?.[0] ?? '%', loc)
    }

    // Counterfeit refund guarantee % lock
    if (cfg.guaranteePct !== undefined && /(?:hàng giả|hàng nhái|\bcounterfeit\b|\bfakes?\b)/iu.test(seg.text)) {
      const cleaned = folded.replace(/100\s*%\s*(?:hang\s+)?(?:chinh hang|genuine|authentic)|(?:chinh hang|genuine|authentic)\s*100\s*%/g, '')
      for (const m of cleaned.matchAll(/(?<![\d.,])(\d+(?:[.,]\d+)?)\s*%/g)) {
        const claimed = Number(m[1]!.replace(',', '.'))
        if (claimed !== cfg.guaranteePct) stop('guarantee', `${m[1]}%`, { ...loc, why: `${cfg.guaranteePct}%` })
      }
    }

    // F-origin: country-of-manufacture gate
    for (const wrongOrigin of conflictingOrigins(seg.text, productOrigin, isMetaTitle)) {
      stop('origin', wrongOrigin, { ...loc, why: productOrigin || '—' })
    }

    // B1: banned brand-voice words (diacritics + word boundaries, ±12-char technical exemption)
    const low = seg.text.toLowerCase()
    for (const banned of cfg.bannedWords) {
      const w = banned.trim()
      if (!w) continue
      const re = new RegExp(`(?<![\\p{L}\\p{N}])${escRe(w)}(?![\\p{L}\\p{N}])`, 'giu')
      for (const m of low.matchAll(re)) {
        const idx = m.index ?? 0
        const window = low.slice(Math.max(0, idx - 12), idx + w.length + 12)
        if (cfg.exemptPhrases.some((ex) => ex.trim() && window.includes(ex.toLowerCase()))) continue
        stop('banned', w, loc)
      }
    }

    // F6: sourced qualitative claims
    for (const grp of cfg.sourcedClaims) {
      for (const phrase of grp.phrases) {
        const p = bare(phrase).trim()
        if (!p) continue
        const re = new RegExp(`(?<![a-z0-9])${escRe(p)}(?![a-z0-9])`)
        if (re.test(folded) && !re.test(knownFolded)) push('claim', !!grp.stops, phrase, { ...loc, why: grp.group })
      }
    }
  }

  // Cliché opener on first body sentence
  const firstBody = sentences.find((s) => s.at === 1)
  if (firstBody) {
    const start = bare(stripMarkup(firstBody.text)).trim()
    const cliche = cfg.cliches.find((one) => one.trim() && start.startsWith(bare(one).trim()))
    if (cliche) warn('cliche', cliche, { at: firstBody.at, sentence: firstBody.text })
  }

  // E1–E5: search basics (only when SEO fields or meta header are present)
  if (hasSeo) {
    const titleLen = [...seoTitle].length
    if (!seoTitle || titleLen < cfg.seo.titleMin || titleLen > cfg.seo.titleMax)
      stop('seoTitle', `${titleLen}`, { sentence: seoTitle || undefined, why: `${cfg.seo.titleMin}–${cfg.seo.titleMax}` })
    else if (cfg.seo.blockAllCapsTitle && seoTitle === seoTitle.toUpperCase() && /\p{L}/u.test(seoTitle))
      stop('seoTitle', seoTitle, { sentence: seoTitle, why: 'ALL CAPS' })
    else if (productName && !containsKeyword(seoTitle, productName, productBrand))
      stop('seoTitle', productName, { sentence: seoTitle })

    const descLen = [...seoDesc].length
    if (!seoDesc || descLen < cfg.seo.descMin || descLen > cfg.seo.descMax)
      stop('seoDesc', `${descLen}`, { sentence: seoDesc || undefined, why: `${cfg.seo.descMin}–${cfg.seo.descMax}` })
    else if (cfg.seo.mustContain && !bare(seoDesc).includes(bare(cfg.seo.mustContain)))
      stop('seoDesc', cfg.seo.mustContain, { sentence: seoDesc })

    if (seoSlug) {
      if (!/^[a-z0-9-]+$/.test(seoSlug)) stop('seoSlug', seoSlug)
      else if (productName) {
        const toks = slugify(productName).split('-').filter(Boolean)
        const need = Math.max(1, Math.floor(toks.length * cfg.seo.slugMatch))
        const have = new Set(seoSlug.split('-'))
        const hit = toks.filter((t) => have.has(t)).length
        if (hit < need) stop('seoSlug', `${hit}/${toks.length}`, { sentence: seoSlug, why: `>= ${need}` })
      }
    }

    // E4: internal links (own host only; bare "/" does not count)
    const homeHost = cfg.allowedDomains[0]?.replace(/^https?:\/\//i, '').replace(/^www\./i, '').split('/')[0]?.toLowerCase()
    if (homeHost) {
      const mdLinks = [...body.matchAll(/(?<!!)\[[^\]]*\]\((https?:\/\/[^)\s]+)\)/g)].map((m) => m[1]!)
      const internal = mdLinks.filter((u) => { try { const h = new URL(u).hostname.replace(/^www\./, '').toLowerCase(); return h === homeHost || h.endsWith(`.${homeHost}`) } catch { return false } })
      if (internal.length < cfg.seo.minLinks || internal.length > cfg.seo.maxLinks)
        stop('seoLink', `${internal.length}`, { why: `${cfg.seo.minLinks}–${cfg.seo.maxLinks}` })
    }

    // E5 (warn): H2 headings should contain primary keyword
    const h2s = body.split('\n').map((l) => /^\s{0,3}##\s+(.+)$/.exec(l)?.[1]?.trim()).filter((x): x is string => !!x)
    if (h2s.length && productName && !h2s.some((h) => containsKeyword(h, productName, productBrand)))
      warn('seoH2', productName, { sentence: h2s[0] })
  }

  // D1: boilerplate-stripped near-duplicate
  const mine = runs(body, cfg.fixedLines)
  let near = { name: '', by: 0 }
  for (const one of others) { const by = alike(mine, one.runs); if (by > near.by) near = { name: one.name, by } }
  if (near.by >= cfg.dedup.same) stop('same', near.name)
  else if (near.by >= cfg.dedup.near) warn('near', near.name)

  // Length, shouting capitals, emoji (excluding arrows)
  if (body.length < cfg.length.min) warn('short', String(body.length))
  if (body.length > cfg.length.max) warn('long', String(body.length))
  for (const one of (body.match(SHOUTS) ?? []).slice(0, 2)) {
    if (!known.includes(one)) {
      const seg = sentences.find((s) => s.at > 0 && s.text.includes(one))
      warn('shouts', one, seg ? { at: seg.at, sentence: seg.text } : undefined)
    }
  }
  const signs = [...new Set((text.match(SIGNS) ?? []).filter((ch) => { const cp = ch.codePointAt(0) ?? 0; return cp < 0x2190 || cp > 0x21ff }))]
  if (signs.length) {
    const seg = sentences.find((s) => signs.some((ch) => s.text.includes(ch)))
    push('signs', cfg.blockSigns, signs.join(' '), seg ? { at: seg.at || undefined, sentence: seg.text } : undefined)
  }

  return out
}

export const passes = (found: readonly Found[]) => !found.some((one) => one.stops)
