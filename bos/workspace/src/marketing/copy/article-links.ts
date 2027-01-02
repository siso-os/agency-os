// origin: siso build. Per-channel article coverage counters ("đã có / còn thiếu / cần sửa"),
// missing product lists, and the ONE shared server function for bulk reporting published article links
// (used by both the Articles UI paste screen and staff AI tools).
import { plainCode } from '../../base/code.ts'
import { fold } from '../../base/fold.ts'
import { isOwner, type World } from '../../base/line.ts'
import { newId, type Change, type ChannelKind, type Copy, type Person, type Table } from '../../base/model.ts'
import { limitsOf, lotOf } from '../../roles/api.ts'
import { canonicalPostUrl, detectPostChannelFromUrl } from '../post-links.ts'
import { CHANNELS, channelPasses, checkChannelDraft, publicRecordOf } from './channels.ts'

export interface ArticleGood {
  id: string
  name: string
  codes: readonly string[]
}

const sellsTable = (table: Table): boolean => Boolean(table.sell && table.fields.some((one) => one.id === table.sell!.price))

function articleGoodsOf(here: Pick<World, 'one' | 'all'>): ArticleGood[] {
  const tables = new Map(here.all('table').filter(sellsTable).map((one) => [one.id, one]))
  if (!tables.size) return []
  const order = [...tables.values()].sort((a, b) => a.order - b.order).map((one) => one.id)
  return here.all('row')
    .filter((row) => !row.bin && tables.has(row.table))
    .sort((a, b) => order.indexOf(a.table) - order.indexOf(b.table) || a.order - b.order)
    .flatMap((row) => {
      const table = tables.get(row.table)!
      const name = String(row.values[table.fields[0]?.id ?? ''] ?? '').trim()
      if (!name) return []
      const codeId = table.sell?.code
      const codeField = codeId ? table.fields.find((one) => one.id === codeId) : undefined
      const rawCode = codeId ? row.values[codeId] : undefined
      const text = rawCode === null || rawCode === undefined || typeof rawCode === 'object'
        ? ''
        : (codeField?.type === 'choice' ? codeField.options?.find((opt) => opt.id === rawCode)?.label : undefined) ?? String(rawCode)
      const codes = text ? text.split(/[,;\s]+/).map(plainCode).filter(Boolean) : []
      return [{ id: row.id, name, codes }]
    })
}

export const MAX_BULK_LINKS = 200

export interface ReportArticleLinkEntry {
  sku?: string
  goodId?: string
  channel?: ChannelKind | string
  url: string
}

export interface ReportArticleLinksInput {
  /** Raw pasted lines: `SKU <sep> https://...`, `SKU <sep> channel <sep> https://...`, or bare `https://...`. */
  text?: string
  /** Structured entries for AI tools calling the exact same server function. */
  entries?: readonly ReportArticleLinkEntry[]
  /** Fallback channel when an entry or pasted line omits one. */
  channel?: ChannelKind | string
}

export type ArticleLinkItemStatus = 'created' | 'updated' | 'duplicate' | 'invalid' | 'unmatched'

export interface ArticleLinkItemResult {
  line: number
  raw: string
  status: ArticleLinkItemStatus
  sku?: string
  goodId?: string
  channel?: ChannelKind
  url?: string
  reason?: string
}

export interface ReportArticleLinksSummary {
  created: number
  updated: number
  duplicate: number
  invalid: number
  unmatched: number
  total: number
}

export type ReportArticleLinksResult =
  | {
    ok: true
    changes: Change[]
    summary: ReportArticleLinksSummary
    items: ArticleLinkItemResult[]
  }
  | {
    ok: false
    stop: 'denied' | 'empty' | 'channel' | 'too_many'
  }

export interface ChannelStatusItem {
  id: string
  name: string
  sku: string
  channel: ChannelKind
  reason: 'missing' | 'draft' | 'review' | 'rejected' | 'gate' | 'stale'
  copyId?: string
  publishedUrl?: string
}

export interface ChannelCoverage {
  channel: ChannelKind
  has: number
  missing: number
  needsFix: number
  total: number
  missingGoods: ChannelStatusItem[]
  needsFixGoods: ChannelStatusItem[]
}

const CHANNEL_ALIASES: Record<string, ChannelKind> = {
  web_article: 'web_article',
  web: 'web_article',
  bai_web: 'web_article',
  'bai web': 'web_article',
  article: 'web_article',
  short_desc: 'short_desc',
  short: 'short_desc',
  mo_ta_ngan: 'short_desc',
  'mo ta ngan': 'short_desc',
  marketplace: 'marketplace',
  san: 'marketplace',
  san_tmdt: 'marketplace',
  'san tmdt': 'marketplace',
  social: 'social',
  mxh: 'social',
  'mang xa hoi': 'social',
}

export function parseChannelKind(raw: unknown): ChannelKind | undefined {
  if (typeof raw !== 'string') return undefined
  const key = fold(raw).trim().replace(/\s+/g, ' ')
  return CHANNEL_ALIASES[key] ?? CHANNEL_ALIASES[key.replace(/\s+/g, '_')]
}

/** Validates an external HTTPS article link (rejects http:, javascript:, credentials, localhost, whitespace). */
export function normalizeHttpsUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined
  const trimmed = raw.trim().replace(/[),.;]+$/, '')
  if (!trimmed || trimmed.length > 1000 || /\s/.test(trimmed)) return undefined
  let parsed: URL
  try {
    parsed = new URL(trimmed)
  } catch {
    return undefined
  }
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password) return undefined
  const host = parsed.hostname.toLowerCase()
  if (!host || host === 'localhost' || host.endsWith('.local') || !host.includes('.')) return undefined
  return parsed.toString()
}

export function mayReportArticleLinks(here: Pick<World, 'one' | 'all'>, me: Person | undefined): boolean {
  if (!me || me.left || me.access === 'guest') return false
  if (isOwner(me)) return true
  const limits = limitsOf(here, me)
  return limits.every(({ roles }) => roles.some((role) => {
    const lot = lotOf(role, 'marketing')
    return Boolean(lot.add || lot.change)
  }))
}

export interface ParsedBulkLine {
  line: number
  raw: string
  sku?: string
  channel?: ChannelKind | string
  url: string
}

/** Parse pasted text lines into `{ line, raw, sku?, channel?, url }`. Empty lines and `#` comments are skipped. */
export function parseBulkArticleLines(text: string): ParsedBulkLine[] {
  const out: ParsedBulkLine[] = []
  const rows = text.replace(/\r\n?/g, '\n').split('\n')
  for (const [index, rawLine] of rows.entries()) {
    const raw = rawLine.trim()
    if (!raw || raw.startsWith('#')) continue
    const parts = raw.includes('\t') || raw.includes('|') || raw.includes(',')
      ? raw.split(/[\t|,]+/).map((p) => p.trim()).filter(Boolean)
      : raw.split(/\s+/).map((p) => p.trim()).filter(Boolean)
    const urlIdx = parts.findIndex((p) => /^https?:\/\//i.test(p))
    if (urlIdx < 0) {
      out.push({ line: index + 1, raw, ...(parts[0] ? { sku: parts[0] } : {}), url: parts.at(-1) ?? '' })
      continue
    }
    const url = parts[urlIdx]!
    const rest = parts.filter((_, i) => i !== urlIdx)
    if (rest.length === 0) {
      out.push({ line: index + 1, raw, url })
    } else if (rest.length === 1) {
      out.push({ line: index + 1, raw, sku: rest[0]!, url })
    } else {
      const chIdx = rest.findIndex((p) => Boolean(parseChannelKind(p)))
      const channel = chIdx >= 0 ? rest[chIdx] : rest[1]
      const sku = chIdx >= 0 ? rest.find((_, i) => i !== chIdx) : rest[0]
      out.push({ line: index + 1, raw, ...(sku ? { sku } : {}), ...(channel ? { channel } : {}), url })
    }
  }
  return out
}

const normCode = (value: string) => fold(value).replace(/[^a-z0-9]/g, '')

function findGood(goods: readonly ArticleGood[], byId: ReadonlyMap<string, ArticleGood>, entry: { goodId?: string; sku?: string; url: string }): ArticleGood | undefined {
  if (entry.goodId) return byId.get(entry.goodId.trim())
  if (entry.sku) {
    const wanted = normCode(entry.sku)
    if (!wanted) return undefined
    const exact = goods.find((g) => g.codes.some((code) => normCode(code) === wanted))
    if (exact) return exact
    return goods.find((g) => normCode(g.name) === wanted)
  }
  try {
    const path = fold(new URL(entry.url).pathname)
    const matches = goods.filter((g) => g.codes.some((code) => {
      const needle = fold(code).trim()
      return needle.length >= 4 && path.includes(needle)
    }))
    return matches.length === 1 ? matches[0] : undefined
  } catch {
    return undefined
  }
}

function latestByProductChannel(copies: readonly Copy[]): Map<string, Copy> {
  const map = new Map<string, Copy>()
  for (const copy of [...copies].sort((a, b) => b.at - a.at || (a.id < b.id ? 1 : -1))) {
    if (!copy.channel) continue
    const key = `${copy.good}::${copy.channel}`
    if (!map.has(key)) map.set(key, copy)
  }
  return map
}

const isLinkStub = (copy: Copy) => Boolean(copy.publishedUrl && copy.words.trim() === copy.publishedUrl.trim())

/**
 * Per-channel counters ("đã có / còn thiếu / cần sửa") plus actionable missing and needs-fix product lists.
 * Pure: safe in both server and browser views.
 */
export function channelCoverageOf(here: Pick<World, 'one' | 'all'>, goods: readonly ArticleGood[], copies: readonly Copy[]): ChannelCoverage[] {
  const latest = latestByProductChannel(copies)
  const stintCovered = new Set<string>()
  for (const stint of here.all('stint')) {
    if (!stint.good) continue
    const ch = stint.postChannel ?? (stint.url ? detectPostChannelFromUrl(stint.url) : undefined)
    if (!ch) continue
    stintCovered.add(`${stint.good}::${ch === 'web' ? 'web_article' : 'social'}`)
  }
  return CHANNELS.map((channel) => {
    let has = 0, missing = 0, needsFix = 0
    const missingGoods: ChannelStatusItem[] = []
    const needsFixGoods: ChannelStatusItem[] = []
    for (const good of goods) {
      const draft = latest.get(`${good.id}::${channel}`)
      const sku = good.codes[0] ?? ''
      if (!draft) {
        if (stintCovered.has(`${good.id}::${channel}`)) {
          has += 1
          continue
        }
        missing += 1
        missingGoods.push({ id: good.id, name: good.name, sku, channel, reason: 'missing' })
        continue
      }
      if (draft.state === 'no') {
        needsFix += 1
        needsFixGoods.push({ id: good.id, name: good.name, sku, channel, reason: 'rejected', copyId: draft.id, ...(draft.publishedUrl ? { publishedUrl: draft.publishedUrl } : {}) })
        continue
      }
      const rec = isLinkStub(draft) ? undefined : publicRecordOf(here, good.id)
      const stale = Boolean(rec && draft.fingerprint && draft.fingerprint !== rec.fingerprint)
      if (stale) {
        needsFix += 1
        needsFixGoods.push({ id: good.id, name: good.name, sku, channel, reason: 'stale', copyId: draft.id, ...(draft.publishedUrl ? { publishedUrl: draft.publishedUrl } : {}) })
        continue
      }
      if (rec && !channelPasses(checkChannelDraft(channel, draft.words, rec, here))) {
        needsFix += 1
        needsFixGoods.push({ id: good.id, name: good.name, sku, channel, reason: 'gate', copyId: draft.id, ...(draft.publishedUrl ? { publishedUrl: draft.publishedUrl } : {}) })
        continue
      }
      if (draft.publishedUrl || draft.state === 'yes') {
        has += 1
        continue
      }
      missing += 1
      missingGoods.push({ id: good.id, name: good.name, sku, channel, reason: draft.state === 'asks' ? 'review' : 'draft', copyId: draft.id })
    }
    return { channel, has, missing, needsFix, total: goods.length, missingGoods, needsFixGoods }
  })
}

/**
 * ONE shared server function to bulk-report published article links for products across channels.
 * Called by BOTH `POST /modules/marketing/article-links` (Articles UI bulk paste) AND staff AI tools.
 * Never auto-publishes; records reported live HTTPS URLs on the product's channel `Copy` record.
 */
export function reportArticleLinks(
  here: Pick<World, 'one' | 'all'>,
  me: Person | undefined,
  input: ReportArticleLinksInput,
  now = Date.now(),
): ReportArticleLinksResult {
  if (!mayReportArticleLinks(here, me)) return { ok: false, stop: 'denied' }
  const defaultChannel = input.channel === undefined || input.channel === '' ? 'web_article' : parseChannelKind(input.channel)
  if (!defaultChannel) return { ok: false, stop: 'channel' }

  const rawItems: { line: number; raw: string; sku?: string; goodId?: string; channel?: ChannelKind | string; url: string }[] = []
  if (typeof input.text === 'string' && input.text.trim()) {
    for (const parsed of parseBulkArticleLines(input.text)) rawItems.push(parsed)
  }
  if (Array.isArray(input.entries)) {
    input.entries.forEach((entry, index) => {
      if (!entry || typeof entry !== 'object') return
      rawItems.push({
        line: index + 1,
        raw: [entry.sku ?? entry.goodId ?? '', entry.channel ?? '', entry.url ?? ''].filter(Boolean).join(' '),
        ...(typeof entry.sku === 'string' ? { sku: entry.sku } : {}),
        ...(typeof entry.goodId === 'string' ? { goodId: entry.goodId } : {}),
        ...(entry.channel !== undefined ? { channel: entry.channel } : {}),
        url: typeof entry.url === 'string' ? entry.url : '',
      })
    })
  }
  if (!rawItems.length) return { ok: false, stop: 'empty' }
  if (rawItems.length > MAX_BULK_LINKS) return { ok: false, stop: 'too_many' }

  const goods = articleGoodsOf(here)
  const byId = new Map(goods.map((g) => [g.id, g]))
  const latest = latestByProductChannel(here.all('copy'))
  const existingStintCanonical = new Set<string>()
  for (const stint of here.all('stint')) {
    if (!stint.good || !stint.url) continue
    const canon = stint.canonicalUrl ?? canonicalPostUrl(stint.url)
    if (!canon) continue
    const mapped: ChannelKind = (stint.postChannel ?? detectPostChannelFromUrl(stint.url)) === 'web' ? 'web_article' : 'social'
    existingStintCanonical.add(`${stint.good}::${mapped}::${canon}`)
  }
  const changes: Change[] = []
  const items: ArticleLinkItemResult[] = []
  const seenKeys = new Set<string>()
  const summary: ReportArticleLinksSummary = { created: 0, updated: 0, duplicate: 0, invalid: 0, unmatched: 0, total: rawItems.length }

  for (const row of rawItems) {
    const url = normalizeHttpsUrl(row.url)
    if (!url) {
      summary.invalid += 1
      items.push({ line: row.line, raw: row.raw, status: 'invalid', reason: 'invalid_url' })
      continue
    }
    const ch = row.channel === undefined || row.channel === '' ? defaultChannel : parseChannelKind(row.channel)
    if (!ch) {
      summary.invalid += 1
      items.push({ line: row.line, raw: row.raw, status: 'invalid', url, reason: 'invalid_channel' })
      continue
    }
    const good = findGood(goods, byId, { goodId: row.goodId, sku: row.sku, url })
    if (!good) {
      summary.unmatched += 1
      items.push({ line: row.line, raw: row.raw, status: 'unmatched', ...(row.sku ? { sku: row.sku } : {}), channel: ch, url, reason: 'product_not_found' })
      continue
    }
    const sku = good.codes[0] ?? row.sku
    const pairKey = `${good.id}::${ch}`
    const canon = canonicalPostUrl(url) ?? url
    const dedupeKey = `${pairKey}::${canon}`
    if (seenKeys.has(dedupeKey) || existingStintCanonical.has(dedupeKey)) {
      summary.duplicate += 1
      items.push({ line: row.line, raw: row.raw, status: 'duplicate', ...(sku ? { sku } : {}), goodId: good.id, channel: ch, url })
      continue
    }
    seenKeys.add(dedupeKey)
    const existing = latest.get(pairKey)
    if (existing?.publishedUrl && (canonicalPostUrl(existing.publishedUrl) ?? normalizeHttpsUrl(existing.publishedUrl)) === canon) {
      summary.duplicate += 1
      items.push({ line: row.line, raw: row.raw, status: 'duplicate', ...(sku ? { sku } : {}), goodId: good.id, channel: ch, url })
      continue
    }
    if (existing) {
      const next: Copy = { ...existing, publishedUrl: url, publishedAt: now, publishedBy: me!.id, at: Math.max(now, existing.at) }
      // Avoid duplicate changes on the same Copy id when multiple rows update one product+channel in one batch.
      const prevIdx = changes.findIndex((c) => c.of === 'copy' && c.item === existing.id)
      const was = prevIdx >= 0 ? (changes[prevIdx]!.was as Copy | null) : existing
      const change: Change = { id: newId(), of: 'copy', item: existing.id, was, now: next, by: me!.id, at: now }
      if (prevIdx >= 0) changes[prevIdx] = change
      else changes.push(change)
      latest.set(pairKey, next)
      summary.updated += 1
      items.push({ line: row.line, raw: row.raw, status: 'updated', ...(sku ? { sku } : {}), goodId: good.id, channel: ch, url })
    } else {
      const created: Copy = {
        id: newId(),
        good: good.id,
        channel: ch,
        state: 'yes',
        words: url,
        publishedUrl: url,
        publishedAt: now,
        publishedBy: me!.id,
        by: me!.id,
        at: now,
      }
      changes.push({ id: newId(), of: 'copy', item: created.id, was: null, now: created, by: me!.id, at: now })
      latest.set(pairKey, created)
      summary.created += 1
      items.push({ line: row.line, raw: row.raw, status: 'created', ...(sku ? { sku } : {}), goodId: good.id, channel: ch, url })
    }
  }
  return { ok: true, changes, summary, items }
}
