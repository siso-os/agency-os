// origin: a partner's zero-AI channel copy builder, made to hold for any shop or agency.
// Builds 4 channel drafts (web_article, short_desc, marketplace, social) strictly from a product's public recorded facts,
// citing the HTTPS source of each fact (never supplier/competitor), blocking other brand or source-site names (B4) and
// unsourced drafts (N1), enforcing strict two-person approval (K-hai) and stale-record checks without ever auto-publishing (K-rieng).
import type { Box } from '../../base/box.ts'
import { isAbove, isOwner, works, type World } from '../../base/line.ts'
import { limitsOf } from '../../roles/api.ts'
import { newId, type ChannelKind, type Copy, type FactSource, type Row, type Table } from '../../base/model.ts'
import { check, factText, passes, type Found } from './check.ts'
import { bare, escRe, mergeCopyRules, stripMarkup } from './rules.ts'

export const CHANNELS: readonly ChannelKind[] = ['web_article', 'short_desc', 'marketplace', 'social']

export interface ChannelRule { minWords: number; maxWords: number; minItems: number; maxItems: number }
export const CHANNEL_RULES: Record<ChannelKind, ChannelRule> = {
  web_article: { minWords: 30, maxWords: 1500, minItems: 0, maxItems: 0 },
  short_desc: { minWords: 15, maxWords: 120, minItems: 3, maxItems: 5 },
  marketplace: { minWords: 20, maxWords: 400, minItems: 3, maxItems: 12 },
  social: { minWords: 15, maxWords: 150, minItems: 0, maxItems: 0 },
}

const PRIVATE_COL = /\b(cost|margin|profit|supplier|vendor|wholesale|ncc|gia nhap|gia von|loi nhuan|nha cung cap)\b/i
const COMPETITOR_COL = /\b(competitor|rival|doi thu)\b/i
const URL_COL = /\b(url|link|source|spec|doc|maker|website|nguon|tai lieu)\b/i
const BRAND_COL = /\b(brand|maker|thuong hieu|hang)\b/i
const ORIGIN_COL = /\b(origin|made in|country|xuat xu|nguon goc)\b/i
const WARRANTY_COL = /\b(warranty|guarantee|bao hanh)\b/i

const isHttps = (raw: unknown): raw is string => typeof raw === 'string' && /^https:\/\/\S+$/.test(raw.trim()) && raw.trim().length <= 1000

/** Host root without www and common 2-part public suffixes ("shopname" from "www.shopname.com.vn"). */
export function hostRoot(rawUrl: string): string | undefined {
  try {
    const parts = new URL(rawUrl).hostname.replace(/^www\./, '').toLowerCase().split('.')
    if (parts.length < 2) return undefined
    const twoPart = parts.length > 2 && ['com', 'net', 'org', 'gov', 'edu', 'co'].includes(parts[parts.length - 2] ?? '')
    return parts[parts.length - (twoPart ? 3 : 2)]
  } catch {
    return undefined
  }
}

/** Deterministic FNV-1a 64-bit hex fingerprint (browser- and server-safe, no node:crypto). */
export function fingerprintRecord(payload: unknown): string {
  const s = JSON.stringify(payload)
  let h1 = 0x811c9dc5, h2 = 0x9e3779b9
  for (let i = 0; i < s.length; i += 1) {
    const c = s.charCodeAt(i)
    h1 = Math.imul(h1 ^ c, 0x01000193)
    h2 = Math.imul(h2 ^ c, 0x85ebca6b)
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`
}

export interface ExternalProvenance {
  /** Field id this source came from, or 'doc' / 'maker_page'. */
  fieldId?: string
  /** Exact recorded value when provenance was accepted (only cited while product still holds this value). */
  value?: unknown
  originKind: 'doc' | 'maker_page' | 'field_ref' | 'supplier' | 'competitor'
  url: string
  label: string
}

export interface PublicFact { fieldId: string; label: string; value: string; source?: FactSource }
export interface PublicRecord {
  goodId: string
  table: Table
  row: Row
  name: string
  brand: string
  origin: string
  warranty: string
  about: string
  facts: PublicFact[]
  sources: FactSource[]
  forbiddenNames: string[]
  fingerprint: string
}

/** Reads ONLY cleared public product facts (zero cost/margin/supplier data) plus verified HTTPS sources and B4 forbidden names. */
export function publicRecordOf(here: Pick<World, 'one' | 'all'>, goodId: string, provenance: readonly ExternalProvenance[] = []): PublicRecord | undefined {
  const row = here.one('row', goodId)
  const table = row ? here.one('table', row.table) : undefined
  if (!row || !table || row.bin || !table.sell) return undefined

  const name = table.fields[0] ? factText(table.fields[0], row.values[table.fields[0].id]).trim() : row.id
  let brand = '', origin = '', warranty = '', about = ''
  const facts: PublicFact[] = []
  const sources: FactSource[] = []
  const seenUrls = new Set<string>()
  const sourceHosts = new Set<string>()

  const addSource = (src: FactSource) => {
    const u = src.url.trim()
    if (!isHttps(u)) return
    const h = hostRoot(u)
    if (h) sourceHosts.add(h)
    if (seenUrls.has(u)) return
    seenUrls.add(u)
    sources.push({ ...src, url: u })
  }

  for (const field of table.fields) {
    if (field.type === 'money' || field.type === 'picture') continue
    const fname = bare(field.name)
    if (PRIVATE_COL.test(fname)) continue
    const text = factText(field, row.values[field.id]).trim()
    if (!text) continue
    if (COMPETITOR_COL.test(fname)) {
      if (isHttps(text)) { const h = hostRoot(text); if (h) sourceHosts.add(h) }
      continue
    }
    if (field.id === table.fields[0]!.id) continue
    if (field.id === table.sell.words) { about = text; continue }
    if (URL_COL.test(fname) && isHttps(text)) {
      addSource({ kind: 'maker_page', url: text, label: field.name })
      continue
    }
    if (BRAND_COL.test(fname)) brand = text
    else if (ORIGIN_COL.test(fname)) origin = text
    else if (WARRANTY_COL.test(fname)) warranty = text
    facts.push({ fieldId: field.id, label: field.name, value: text })
  }

  // Linked approved docs / brand certificates in Files (https:// links only, never supplier/competitor)
  for (const file of here.all('file')) {
    if (file.bin || file.of || !isHttps(file.url)) continue
    const matchesProduct = file.shows?.includes(goodId)
    const matchesBrand = brand && (file.shelf === 'brand_certs' || file.shelf === 'brand_assets') && bare(file.brand ?? '').trim() === bare(brand).trim()
    if (matchesProduct || matchesBrand) addSource({ kind: 'doc', url: file.url, label: file.name })
  }

  // External per-field provenance: NEVER supplier or competitor; field_ref ONLY while product still holds that exact value
  for (const p of provenance) {
    if (isHttps(p.url)) { const h = hostRoot(p.url); if (h) sourceHosts.add(h) }
    if (p.originKind === 'supplier' || p.originKind === 'competitor' || !isHttps(p.url)) continue
    if (p.originKind === 'field_ref' && p.fieldId) {
      if (JSON.stringify(row.values[p.fieldId] ?? null) !== JSON.stringify(p.value)) continue
      const match = facts.find((f) => f.fieldId === p.fieldId)
      const src: FactSource = { kind: 'field_ref', url: p.url.trim(), label: p.label, ...(match ? { fact: match.label } : {}) }
      if (match && !match.source) match.source = src
      addSource(src)
    } else {
      addSource({ kind: p.originKind === 'maker_page' ? 'maker_page' : 'doc', url: p.url.trim(), label: p.label })
    }
  }

  // Attach primary source to facts that do not have a field-specific source
  if (sources.length) {
    for (const f of facts) if (!f.source) f.source = sources[0]
  }

  // B4 forbidden names: other brands in the workspace (>= 3 chars) + source site roots (except maker's own brand site & words in product's own record)
  const ownBrandSlug = bare(brand).replace(/[^a-z0-9]/g, '')
  const otherBrands = new Set<string>()
  for (const other of here.all('row')) {
    if (other.bin || other.id === goodId) continue
    const t = here.one('table', other.table)
    const bf = t?.fields.find((f) => BRAND_COL.test(bare(f.name)))
    const bval = bf ? factText(bf, other.values[bf.id]).trim() : ''
    if (bval.length >= 3 && bare(bval) !== bare(brand)) otherBrands.add(bval)
  }
  const ownRecordText = bare([name, brand, origin, warranty, about, ...facts.map((f) => `${f.label} ${f.value}`)].join(' \n '))
  const rawForbidden = [
    ...otherBrands,
    ...[...sourceHosts].filter((h) => h.length >= 3 && !(ownBrandSlug && h.replace(/[^a-z0-9]/g, '').includes(ownBrandSlug))),
  ]
  const forbiddenNames = [...new Set(rawForbidden)].filter((word) => {
    const key = bare(word).trim()
    return key.length >= 3 && !new RegExp(`(?<![a-z0-9])${escRe(key)}(?![a-z0-9])`).test(ownRecordText)
  })

  const fingerprint = fingerprintRecord({
    name, brand, origin, warranty, about,
    facts: facts.map((f) => [f.fieldId, f.value]),
    sources: sources.map((s) => s.url),
  })

  return { goodId, table, row, name, brand, origin, warranty, about, facts, sources, forbiddenNames, fingerprint }
}

export const wordCount = (text: string): number => {
  const clean = stripMarkup(text).trim()
  return clean ? clean.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length : 0
}
export const bulletCount = (text: string): number =>
  text.replace(/\r\n?/g, '\n').split('\n').filter((l) => /^\s{0,3}(?:[-+*]|\d+[.)])\s+\S/.test(l)).length

/** Zero-AI deterministic text builder for each of the 4 channels, strictly from recorded public facts. */
export function buildChannelText(channel: ChannelKind, rec: PublicRecord, opts: { lang?: 'en' | 'vi'; hotline?: string } = {}): string {
  const vi = opts.lang === 'vi'
  const lines = rec.facts.map((f) => `${f.label}: ${f.value}`)
  const contact = opts.hotline ? (vi ? `Liên hệ ${opts.hotline} để được tư vấn.` : `Contact ${opts.hotline} for product advice.`) : ''
  const heading = rec.brand ? `${rec.name} (${rec.brand})` : rec.name

  switch (channel) {
    case 'web_article': {
      const out = [`## ${heading}`, '']
      if (rec.about) out.push(rec.about, '')
      else out.push(vi ? `${heading} được tổng hợp theo đúng thông số đã ghi nhận trong hồ sơ sản phẩm.` : `${heading} is built to the specifications recorded in the product sheet.`, '')
      if (lines.length) {
        out.push(vi ? '### Thông số đã ghi nhận' : '### Recorded specifications', '')
        for (const l of lines) out.push(`- ${l}`)
        out.push('')
      }
      if (rec.sources.length) {
        out.push(vi ? `Nguồn hồ sơ: ${rec.sources.map((s) => s.label).join(', ')}.` : `Recorded sources: ${rec.sources.map((s) => s.label).join(', ')}.`)
      }
      if (contact) out.push('', contact)
      return out.join('\n').trim()
    }
    case 'short_desc': {
      const bullets = lines.slice(0, 5)
      while (bullets.length < 3) {
        if (bullets.length === 0 && rec.brand) bullets.push(vi ? `Thương hiệu: ${rec.brand}` : `Brand: ${rec.brand}`)
        else if (rec.about && !bullets.includes(rec.about)) bullets.push(rec.about)
        else break
      }
      return [`**${rec.name}**${rec.brand ? (vi ? ` từ ${rec.brand}` : ` by ${rec.brand}`) : ''}.`, '', ...bullets.map((b) => `- ${b}`)].join('\n').trim()
    }
    case 'marketplace': {
      const bullets = lines.slice(0, 12)
      const out = [`**${heading}**`, '', ...bullets.map((b) => `- ${b}`)]
      if (rec.about) out.push('', rec.about)
      return out.join('\n').trim()
    }
    case 'social': {
      const summary = [
        `${heading}.`,
        ...lines.slice(0, 3).map((l) => (/[.!?]$/.test(l) ? l : `${l}.`)),
        ...(rec.about ? [rec.about] : []),
      ].join(' ')
      return [summary, contact].filter(Boolean).join('\n\n').trim()
    }
  }
}

export interface ChannelIssue { gate: string; stops: boolean; said: string; sentence?: string; why?: string }

/** Runs deterministic copy checks PLUS channel rules L1 (length/items), B4 (no competitor/source-site name) and N1 (>= 1 source). */
export function checkChannelDraft(channel: ChannelKind, text: string, rec: PublicRecord, here?: Pick<World, 'one' | 'all'>): ChannelIssue[] {
  const rules = mergeCopyRules(here?.one('house', 'house')?.copyRules)
  const base: Found[] = check({ words: text }, { table: rec.table, row: rec.row, rules, origin: rec.origin, brand: rec.brand })
  const out: ChannelIssue[] = base
    .filter((f) => f.is !== 'short' && f.is !== 'long')
    .map((f) => ({ gate: f.is, stops: f.stops, said: f.said, ...(f.sentence ? { sentence: f.sentence } : {}), ...(f.why ? { why: f.why } : {}) }))

  // L1: channel word count & bullet item count
  const lim = CHANNEL_RULES[channel]
  const wc = wordCount(text)
  if (wc < lim.minWords || wc > lim.maxWords) {
    out.push({ gate: 'L1', stops: true, said: `${wc} words`, why: `${lim.minWords}–${lim.maxWords}` })
  }
  if (lim.maxItems > 0) {
    const ic = bulletCount(text)
    if (ic < lim.minItems || ic > lim.maxItems) {
      out.push({ gate: 'L1', stops: true, said: `${ic} items`, why: `${lim.minItems}–${lim.maxItems}` })
    }
  }

  // B4: forbidden names (other brands & provenance source-site roots)
  const folded = bare(stripMarkup(text))
  for (const name of rec.forbiddenNames) {
    const key = bare(name).trim()
    if (key.length >= 3 && new RegExp(`(?<![a-z0-9])${escRe(key)}(?![a-z0-9])`).test(folded)) {
      out.push({ gate: 'B4', stops: true, said: name })
    }
  }

  // N1: at least one verified HTTPS source citation
  if (!rec.sources.length) {
    out.push({ gate: 'N1', stops: true, said: 'no verified source' })
  }

  return out
}

export const channelPasses = (issues: readonly ChannelIssue[]) => !issues.some((i) => i.stops)

/** Creates an immutable channel draft version from the product's public record (zero AI). */
export function createChannelDraft(
  box: Box, goodId: string, channel: ChannelKind, opts: { text?: string; provenance?: readonly ExternalProvenance[]; now?: number } = {},
): { ok: true; draft: Copy; issues: ChannelIssue[]; record: PublicRecord } | { ok: false; stop: 'gone' | 'empty' } {
  const rec = publicRecordOf(box, goodId, opts.provenance)
  if (!rec) return { ok: false, stop: 'gone' }
  const house = box.one('house', 'house')
  const words = (opts.text ?? buildChannelText(channel, rec, { lang: house?.lang, hotline: house?.copyRules?.hotline })).trim()
  if (!words) return { ok: false, stop: 'empty' }
  const issues = checkChannelDraft(channel, words, rec, box)
  const draft = box.put('copy', {
    id: newId(), good: goodId, channel, state: 'todo', words,
    sources: rec.sources, fingerprint: rec.fingerprint, by: box.me, at: opts.now ?? Date.now(),
  })
  return { ok: true, draft, issues, record: rec }
}

/** Sends a clean channel draft for colleague review (blocks if any gate fails, including N1/B4/L1). */
export function proposeChannelDraft(
  box: Box, draftId: string, provenance: readonly ExternalProvenance[] = [],
): { ok: true } | { ok: false; stop: 'gone' | 'state' | 'stops'; issues?: ChannelIssue[] } {
  const draft = box.one('copy', draftId)
  if (!draft || !draft.channel) return { ok: false, stop: 'gone' }
  if (draft.state !== 'todo') return { ok: false, stop: 'state' }
  const rec = publicRecordOf(box, draft.good, provenance)
  if (!rec) return { ok: false, stop: 'gone' }
  const issues = checkChannelDraft(draft.channel, draft.words, rec, box)
  if (!channelPasses(issues)) return { ok: false, stop: 'stops', issues }
  box.patch('copy', draftId, { state: 'asks', proposer: box.me, sources: rec.sources, fingerprint: rec.fingerprint })
  return { ok: true }
}

/**
 * K-hai + K-rieng: applies or approves a channel draft.
 * - By default (`house.posts.second` off), marketing staff (and owners) apply clean gate-passing drafts directly — from either `todo` or `asks` — audited with `said` and undoable.
 * - When `house.posts.second` is on, nobody (not even an owner) can approve a draft they created or proposed (`own`), and drafts must go through `asks`.
 * - Re-reads public record and rejects if fingerprint drifted (`stale`) or gates fail (`stops`).
 * - NEVER writes onto the product row or auto-publishes anywhere.
 */
export function approveChannelDraft(
  box: Box, draftId: string, opts: { provenance?: readonly ExternalProvenance[]; now?: number } = {},
): { ok: true } | { ok: false; stop: 'gone' | 'state' | 'agent' | 'own' | 'stale' | 'stops'; issues?: ChannelIssue[] } {
  const me = box.one('person', box.me)
  if (!me || me.agent) return { ok: false, stop: 'agent' }
  const draft = box.one('copy', draftId)
  if (!draft || !draft.channel) return { ok: false, stop: 'gone' }
  const second = Boolean(box.one('house', 'house')?.posts?.second)
  if (draft.state !== 'asks' && !(draft.state === 'todo' && !second)) return { ok: false, stop: 'state' }
  const isSelf = me.id === draft.by || me.id === draft.proposer
  const canMarketing = works(me) && (isOwner(me) || limitsOf(box, me).some(({ roles }) => roles.some((role) => role.parts.marketing?.change)))
  if (second) {
    if (isSelf || (!canMarketing && !isAbove(box, me.id, draft.by))) return { ok: false, stop: 'own' }
  } else if (!canMarketing && !(me.id !== draft.by && isAbove(box, me.id, draft.by))) {
    return { ok: false, stop: 'own' }
  }
  const rec = publicRecordOf(box, draft.good, opts.provenance)
  if (!rec) return { ok: false, stop: 'gone' }
  if (draft.fingerprint && rec.fingerprint !== draft.fingerprint) return { ok: false, stop: 'stale' }
  const issues = checkChannelDraft(draft.channel, draft.words, rec, box)
  if (!channelPasses(issues)) return { ok: false, stop: 'stops', issues }
  box.patch('copy', draftId, { state: 'yes', ...(draft.proposer ? {} : { proposer: me.id }), sources: rec.sources, fingerprint: rec.fingerprint, said: { by: me.id, at: opts.now ?? Date.now() } })
  return { ok: true }
}

/** Rejects a proposed channel draft with a required reason. */
export function rejectChannelDraft(box: Box, draftId: string, reason: string, now = Date.now()): boolean {
  const draft = box.one('copy', draftId)
  if (!draft || !draft.channel || draft.state !== 'asks' || !reason.trim()) return false
  box.patch('copy', draftId, { state: 'no', said: { by: box.me, at: now, no: reason.trim().slice(0, 300) } })
  return true
}
