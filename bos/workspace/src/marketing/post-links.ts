// origin: siso build. Single source of truth for unified channel post links:
// auto-channel detection, strict http(s) URL validation, canonical deduplication across all write doors,
// bulk 1..50 recording with ambiguous-product clarification, 24-hour undo, revoke removal,
// clickable funnel counters/lists, and staff self-report / missing-product queries. Pure against World.
import { plainCode } from '../base/code.ts'
import { fold } from '../base/fold.ts'
import { isOwner, type World } from '../base/line.ts'
import { newId, type Change, type Copy, type Net, type Person, type Pitch, type Table } from '../base/model.ts'
import { dayKey } from '../fields/api.ts'
import { limitsOf, lotOf } from '../roles/api.ts'
import type { PostChannel, Stint } from './kinds.ts'
import { spanOf, type Span } from './post.ts'

export type { PostChannel }

export const POST_CHANNELS: readonly PostChannel[] = ['facebook', 'instagram', 'tiktok', 'youtube', 'google_business', 'web']
export const MAX_POST_LINK_BATCH = 50
export const POST_LINK_UNDO_MS = 24 * 60 * 60 * 1000

/** Brand names for channels that stay constant across locales (not passed through bilingual dictionary equality). */
export const POST_CHANNEL_BRAND: Readonly<Record<Exclude<PostChannel, 'web'>, string>> = {
  facebook: 'Facebook',
  instagram: 'Instagram',
  tiktok: 'TikTok',
  youtube: 'YouTube',
  google_business: 'Google Business',
}

export interface PostLinkGood {
  id: string
  sku: string
  name: string
  codes: readonly string[]
}

export interface PostLinkCandidate {
  id: string
  sku: string
  name: string
}

export interface PostLinkEntry {
  id: string
  source: 'stint' | 'pitch' | 'copy'
  sourceId: string
  channel: PostChannel
  productId?: string
  productSku?: string
  productName?: string
  url?: string
  canonicalUrl?: string
  title: string
  note?: string
  by: string
  byName: string
  at: number
  day: string
  via?: 'ui' | 'api' | 'mcp' | 'pitch' | 'copy'
  batchId?: string
  canUndo: boolean
}

export interface ChannelFunnelRow {
  channel: PostChannel
  weekCount: number
  weekPosts: PostLinkEntry[]
  totalCount: number
  coveredCount: number
  missingCount: number
  missingProducts: PostLinkCandidate[]
}

export interface PersonFunnelRow {
  id: string
  name: string
  count: number
  posts: PostLinkEntry[]
  byChannel: Partial<Record<PostChannel, number>>
}

export interface PostLinksFunnel {
  span: Span
  totalProducts: number
  totalWeekCount: number
  allEntries: PostLinkEntry[]
  weekEntries: PostLinkEntry[]
  byChannel: ChannelFunnelRow[]
  byPerson: PersonFunnelRow[]
}

export interface RecordPostLinkItem {
  productRef?: string
  sku?: string
  goodId?: string
  url?: string
  channel?: PostChannel | string
  note?: string
  title?: string
}

export interface RecordPostLinksInput {
  items?: readonly RecordPostLinkItem[]
  text?: string
  channel?: PostChannel | string
  via?: 'ui' | 'api' | 'mcp'
}

export type RecordPostLinkStatus = 'recorded' | 'already_recorded' | 'needs_clarification' | 'unmatched' | 'invalid'

export interface RecordPostLinkItemResult {
  index: number
  status: RecordPostLinkStatus
  id?: string
  existingId?: string
  channel?: PostChannel
  productId?: string
  sku?: string
  productName?: string
  url?: string
  canonicalUrl?: string
  candidates?: PostLinkCandidate[]
  reason?: string
}

export interface RecordPostLinksSummary {
  recorded: number
  alreadyRecorded: number
  needsClarification: number
  unmatched: number
  invalid: number
  total: number
}

export type RecordPostLinksResult =
  | {
    ok: true
    batchId: string
    undoUntil: number
    changes: Change[]
    summary: RecordPostLinksSummary
    items: RecordPostLinkItemResult[]
  }
  | {
    ok: false
    stop: 'denied' | 'empty' | 'too_many' | 'invalid_channel'
  }

export type UndoPostLinkResult =
  | { ok: true; undoneIds: string[]; changes: Change[] }
  | { ok: false; stop: 'denied' | 'not_found' | 'window_expired' | 'invalid' }

export type RevokePostLinkResult =
  | { ok: true; revokedId: string; changes: Change[] }
  | { ok: false; stop: 'denied' | 'not_found' | 'invalid' }

export interface PostLinksReport {
  actor: { id: string; name: string }
  today: {
    day: string
    count: number
    byChannel: Partial<Record<PostChannel, number>>
    items: PostLinkEntry[]
  }
  thisWeek: {
    from: string
    until: string
    count: number
    byChannel: Partial<Record<PostChannel, number>>
    items: PostLinkEntry[]
  }
  teamByChannel: { channel: PostChannel; weekCount: number; missingCount: number }[]
  missingByChannel: { channel: PostChannel; missingCount: number; products: PostLinkCandidate[] }[]
}

const CHANNEL_ALIASES: Record<string, PostChannel> = {
  facebook: 'facebook', fb: 'facebook',
  instagram: 'instagram', ig: 'instagram', insta: 'instagram',
  tiktok: 'tiktok', tt: 'tiktok',
  youtube: 'youtube', yt: 'youtube',
  google_business: 'google_business', google: 'google_business', gbp: 'google_business',
  google_maps: 'google_business', maps: 'google_business', 'google business': 'google_business',
  web: 'web', website: 'web', web_article: 'web', storefront: 'web', site: 'web', 'trang web': 'web',
}

export function parsePostChannel(raw: unknown): PostChannel | undefined {
  if (typeof raw !== 'string') return undefined
  const key = fold(raw).trim().replace(/\s+/g, ' ')
  return CHANNEL_ALIASES[key] ?? CHANNEL_ALIASES[key.replace(/\s+/g, '_')]
}

export function netToPostChannel(net: Net | 'web' | 'others' | undefined): PostChannel | undefined {
  if (!net || net === 'x' || net === 'other' || net === 'others') return undefined
  return net === 'google' ? 'google_business' : net
}

export function postChannelToNet(channel: PostChannel): Net | 'web' {
  return channel === 'google_business' ? 'google' : channel
}

const TRACKING_PARAMS = new Set(['fbclid', 'gclid', 'igshid', 'igsh', 'si', 'ref', 'ref_src', 'spm', 'mc_cid', 'mc_eid'])

/** Strict safe URL validator: accepts ONLY http:// or https:// external URLs; rejects javascript:, data:, vbscript:, credentials, localhost, whitespace. */
export function normalizeSafeUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined
  const trimmed = raw.trim().replace(/[),.;]+$/, '')
  if (!trimmed || trimmed.length > 1000 || /\s/.test(trimmed)) return undefined
  // Reject control chars or protocol tricks explicitly.
  if (/[\u0000-\u001f\u007f]/.test(trimmed)) return undefined
  let parsed: URL
  try {
    parsed = new URL(trimmed)
  } catch {
    return undefined
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return undefined
  if (parsed.username || parsed.password) return undefined
  const host = parsed.hostname.toLowerCase()
  if (!host || host === 'localhost' || host.endsWith('.local') || !host.includes('.')) return undefined
  return parsed.toString()
}

/** UI-safe href guard: guarantees unsafe schemes never render in `<a href>`. */
export const safeHref = (raw: unknown): string | undefined => normalizeSafeUrl(raw)

const hostMatches = (host: string, domain: string): boolean => host === domain || host.endsWith(`.${domain}`)

/** Auto-detects the unified channel from a validated http(s) URL. Returns undefined for invalid/unsafe URLs. */
export function detectPostChannelFromUrl(rawUrl: unknown): PostChannel | undefined {
  const safe = normalizeSafeUrl(rawUrl)
  if (!safe) return undefined
  const parsed = new URL(safe)
  const host = parsed.hostname.toLowerCase()
  const path = parsed.pathname.toLowerCase()
  if (hostMatches(host, 'facebook.com') || hostMatches(host, 'fb.com') || hostMatches(host, 'fb.watch')) return 'facebook'
  if (hostMatches(host, 'instagram.com') || hostMatches(host, 'instagr.am')) return 'instagram'
  if (hostMatches(host, 'tiktok.com')) return 'tiktok'
  if (hostMatches(host, 'youtube.com') || hostMatches(host, 'youtu.be')) return 'youtube'
  if (
    hostMatches(host, 'g.page')
    || host === 'maps.google.com'
    || host === 'business.google.com'
    || host === 'maps.app.goo.gl'
    || ((host === 'google.com' || host === 'www.google.com') && (path === '/maps' || path.startsWith('/maps/')))
  ) {
    return 'google_business'
  }
  return 'web'
}

/** Canonical URL key for cross-door deduplication (case, www/m prefix, tracking params, trailing slash, hash normalized). */
export function canonicalPostUrl(rawUrl: unknown): string | undefined {
  const safe = normalizeSafeUrl(rawUrl)
  if (!safe) return undefined
  const parsed = new URL(safe)
  let host = parsed.hostname.toLowerCase()
  if (host.startsWith('www.')) host = host.slice(4)
  else if (host.startsWith('m.') && (hostMatches(host, 'facebook.com') || hostMatches(host, 'youtube.com') || hostMatches(host, 'instagram.com'))) {
    host = host.slice(2)
  }
  const keptParams: [string, string][] = []
  for (const [k, v] of parsed.searchParams.entries()) {
    const low = k.toLowerCase()
    if (low.startsWith('utm_') || TRACKING_PARAMS.has(low)) continue
    keptParams.push([k, v])
  }
  keptParams.sort((a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1]))
  const query = keptParams.length ? `?${new URLSearchParams(keptParams).toString()}` : ''
  const path = parsed.pathname.length > 1 ? parsed.pathname.replace(/\/+$/, '') : parsed.pathname
  const port = parsed.port ? `:${parsed.port}` : ''
  return `${parsed.protocol}//${host}${port}${path}${query}`
}

/** Checks whether a person holds marketing/content write rights (owner, deputy, or role with marketing add/change). */
export function mayRecordPostLinks(here: Pick<World, 'one' | 'all'>, me: Person | undefined): boolean {
  if (!me || me.left || me.access === 'guest') return false
  if (isOwner(me)) return true
  const deputyRoles = here.one('house', 'house')?.ownAi?.deputyRoles ?? []
  if ((me.roles ?? []).some((id) => deputyRoles.includes(id) || id === 'deputy' || id === 'r-deputy')) return true
  const limits = limitsOf(here, me)
  return limits.every(({ roles }) => roles.some((role) => {
    const lot = lotOf(role, 'marketing')
    return Boolean(lot.add || lot.change)
  }))
}

export function mayUndoPostLink(here: Pick<World, 'one' | 'all'>, me: Person | undefined, stint: Pick<Stint, 'by' | 'at'>, now = Date.now()): 'ok' | 'denied' | 'window_expired' {
  if (!mayRecordPostLinks(here, me)) return 'denied'
  if (stint.by !== me!.id && !isOwner(me)) return 'denied'
  if (now - stint.at > POST_LINK_UNDO_MS) return 'window_expired'
  return 'ok'
}

export function mayRevokePostLink(here: Pick<World, 'one' | 'all'>, me: Person | undefined, ownerBy: string): boolean {
  if (!mayRecordPostLinks(here, me)) return false
  return ownerBy === me!.id || isOwner(me)
}

const sellsTable = (table: Table): boolean => Boolean(table.sell && table.fields.some((one) => one.id === table.sell!.price))

/** Public non-sensitive product catalog projection ({ id, sku, name, codes }) — strictly zero cost/margin/supplier data. */
export function postLinkGoodsOf(here: Pick<World, 'one' | 'all'>): PostLinkGood[] {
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
      return [{ id: row.id, sku: codes[0] ?? '', name, codes }]
    })
}

const normCode = (value: string) => fold(value).replace(/[^a-z0-9]/g, '')
const toCandidate = (g: PostLinkGood): PostLinkCandidate => ({ id: g.id, sku: g.sku, name: g.name })

type ProductMatch =
  | { kind: 'matched'; good: PostLinkGood }
  | { kind: 'ambiguous'; candidates: PostLinkCandidate[] }
  | { kind: 'none' }

function resolveProductRef(
  goods: readonly PostLinkGood[],
  byId: ReadonlyMap<string, PostLinkGood>,
  ref: string | undefined,
  url: string | undefined,
): ProductMatch {
  const cleaned = ref?.trim() ?? ''
  if (cleaned) {
    const bareId = cleaned.replace(/^row\//, '')
    const direct = byId.get(bareId)
    if (direct) return { kind: 'matched', good: direct }
    const wanted = normCode(cleaned)
    if (!wanted) return { kind: 'none' }
    const exactCode = goods.filter((g) => g.codes.some((c) => normCode(c) === wanted))
    if (exactCode.length === 1) return { kind: 'matched', good: exactCode[0]! }
    if (exactCode.length > 1) return { kind: 'ambiguous', candidates: exactCode.slice(0, 8).map(toCandidate) }
    const exactName = goods.filter((g) => normCode(g.name) === wanted)
    if (exactName.length === 1) return { kind: 'matched', good: exactName[0]! }
    if (exactName.length > 1) return { kind: 'ambiguous', candidates: exactName.slice(0, 8).map(toCandidate) }
    // Partial / substring match: if >1 matches, NEVER guess — return explicit needs_clarification candidates.
    if (wanted.length >= 2) {
      const foldedRef = fold(cleaned)
      const partial = goods.filter((g) =>
        g.codes.some((c) => normCode(c).includes(wanted))
        || fold(g.name).includes(foldedRef)
        || normCode(g.name).includes(wanted))
      if (partial.length === 1) return { kind: 'matched', good: partial[0]! }
      if (partial.length > 1) return { kind: 'ambiguous', candidates: partial.slice(0, 8).map(toCandidate) }
    }
    return { kind: 'none' }
  }
  if (url) {
    try {
      const path = fold(new URL(url).pathname)
      const matches = goods.filter((g) => g.codes.some((code) => {
        const needle = fold(code).trim()
        return needle.length >= 4 && path.includes(needle)
      }))
      if (matches.length === 1) return { kind: 'matched', good: matches[0]! }
      if (matches.length > 1) return { kind: 'ambiguous', candidates: matches.slice(0, 8).map(toCandidate) }
    } catch { /* ignore */ }
  }
  return { kind: 'none' }
}

const dedupeKeyOf = (productId: string | undefined, channel: PostChannel, canonicalUrl: string): string =>
  `${productId ?? ''}::${channel}::${canonicalUrl}`

/**
 * Single source of truth: collects every active published channel post across Stints, Pitches (out, not withdrawn),
 * and Copies (with publishedUrl), deduplicated by canonical URL per `(productId, channel)`.
 */
export function collectPostLinks(here: Pick<World, 'one' | 'all'>, now = Date.now()): PostLinkEntry[] {
  const goods = postLinkGoodsOf(here)
  const goodById = new Map(goods.map((g) => [g.id, g]))
  const people = new Map(here.all('person').map((p) => [p.id, p.name]))
  const outlets = new Map(here.all('outlet').map((o) => [o.id, o]))
  const entries: PostLinkEntry[] = []
  const seenCanonical = new Set<string>()

  // 1. Stints (recorded via MCP, REST API, UI inline paste, or manual log)
  const stints = [...here.all('stint')].sort((a, b) => b.at - a.at || (a.id < b.id ? -1 : 1))
  for (const stint of stints) {
    if (!stint.postChannel && stint.did !== 'post' && stint.did !== 'web' && !(stint.did === 'again' && stint.url)) continue
    const safe = normalizeSafeUrl(stint.url)
    const canonical = safe ? (stint.canonicalUrl ?? canonicalPostUrl(safe)) : undefined
    const channel = stint.postChannel
      ?? (safe ? detectPostChannelFromUrl(safe) : undefined)
      ?? (stint.did === 'web' ? 'web' : netToPostChannel(stint.net))
    if (!channel) continue
    if (canonical) {
      const key = dedupeKeyOf(stint.good, channel, canonical)
      if (seenCanonical.has(key)) continue
      seenCanonical.add(key)
    }
    const good = stint.good ? goodById.get(stint.good) : undefined
    entries.push({
      id: stint.id,
      source: 'stint',
      sourceId: stint.id,
      channel,
      ...(stint.good ? { productId: stint.good } : {}),
      ...(good?.sku ? { productSku: good.sku } : {}),
      ...(good?.name ? { productName: good.name } : {}),
      ...(safe ? { url: safe, canonicalUrl: canonical } : {}),
      title: stint.words || good?.name || safe || channel,
      ...(stint.note ? { note: stint.note } : {}),
      by: stint.by,
      byName: people.get(stint.by) ?? stint.by,
      at: stint.at,
      day: dayKey(stint.at),
      ...(stint.via ? { via: stint.via } : {}),
      ...(stint.batchId ? { batchId: stint.batchId } : {}),
      canUndo: now - stint.at <= POST_LINK_UNDO_MS,
    })
  }

  // 2. Published Pitches (`to.state === 'out'` and not withdrawn) — includes linkless published posts!
  const pitches = [...here.all('pitch')].sort((a, b) => b.at - a.at || (a.id < b.id ? -1 : 1))
  for (const pitch of pitches) {
    for (const to of pitch.to) {
      if (to.state !== 'out' || !to.at || to.withdrawnAt) continue
      const outlet = outlets.get(to.outlet)
      const safe = normalizeSafeUrl(to.url)
      const canonical = safe ? canonicalPostUrl(safe) : undefined
      const channel = (outlet ? netToPostChannel(outlet.net) : undefined) ?? (safe ? detectPostChannelFromUrl(safe) : undefined)
      if (!channel) continue
      if (canonical) {
        const key = dedupeKeyOf(pitch.good, channel, canonical)
        if (seenCanonical.has(key)) continue
        seenCanonical.add(key)
      }
      const good = pitch.good ? goodById.get(pitch.good) : undefined
      const actor = to.by ?? pitch.by
      const title = pitch.title || pitch.words.trim().split('\n')[0] || good?.name || channel
      entries.push({
        id: `pitch:${pitch.id}:${to.outlet}`,
        source: 'pitch',
        sourceId: pitch.id,
        channel,
        ...(pitch.good ? { productId: pitch.good } : {}),
        ...(good?.sku ? { productSku: good.sku } : {}),
        ...(good?.name ? { productName: good.name } : {}),
        ...(safe ? { url: safe, canonicalUrl: canonical } : {}),
        title,
        by: actor,
        byName: people.get(actor) ?? actor,
        at: to.at,
        day: dayKey(to.at),
        via: 'pitch',
        canUndo: false,
      })
    }
  }

  // 3. Published Copy links (`publishedUrl` from article-links)
  const copies = [...here.all('copy')].sort((a, b) => b.at - a.at || (a.id < b.id ? -1 : 1))
  for (const copy of copies) {
    const safe = normalizeSafeUrl(copy.publishedUrl)
    if (!safe) continue
    const canonical = canonicalPostUrl(safe)
    const channel: PostChannel = copy.channel === 'web_article' ? 'web' : (detectPostChannelFromUrl(safe) ?? 'web')
    if (canonical) {
      const key = dedupeKeyOf(copy.good, channel, canonical)
      if (seenCanonical.has(key)) continue
      seenCanonical.add(key)
    }
    const good = goodById.get(copy.good)
    const actor = copy.publishedBy ?? copy.by
    const at = copy.publishedAt ?? copy.at
    entries.push({
      id: `copy:${copy.id}`,
      source: 'copy',
      sourceId: copy.id,
      channel,
      productId: copy.good,
      ...(good?.sku ? { productSku: good.sku } : {}),
      ...(good?.name ? { productName: good.name } : {}),
      url: safe,
      ...(canonical ? { canonicalUrl: canonical } : {}),
      title: good?.name ?? safe,
      by: actor,
      byName: people.get(actor) ?? actor,
      at,
      day: dayKey(at),
      via: 'copy',
      canUndo: false,
    })
  }

  return entries.sort((a, b) => b.at - a.at || a.id.localeCompare(b.id))
}

/**
 * Single-source funnel query powering ALL Marketing UI counters, drill-down drawers, and MCP reports.
 * Every counter is strictly the exact length of its returned list so counts and drawer rows can NEVER drift.
 */
export function postLinksFunnelOf(
  here: Pick<World, 'one' | 'all'>,
  options: { span?: Span; day?: string; now?: number } = {},
): PostLinksFunnel {
  const now = options.now ?? Date.now()
  const span = options.span ?? spanOf(options.day ?? dayKey(now), 'week')
  const goods = postLinkGoodsOf(here)
  const allEntries = collectPostLinks(here, now)
  const weekEntries = allEntries.filter((e) => e.day >= span.from && e.day <= span.until)

  const byChannel: ChannelFunnelRow[] = POST_CHANNELS.map((channel) => {
    const channelAll = allEntries.filter((e) => e.channel === channel)
    const weekPosts = weekEntries.filter((e) => e.channel === channel)
    const covered = new Set(channelAll.flatMap((e) => (e.productId ? [e.productId] : [])))
    const missingProducts = goods.filter((g) => !covered.has(g.id)).map(toCandidate)
    return {
      channel,
      weekCount: weekPosts.length,
      weekPosts,
      totalCount: channelAll.length,
      coveredCount: goods.length - missingProducts.length,
      missingCount: missingProducts.length,
      missingProducts,
    }
  })

  const personMap = new Map<string, PersonFunnelRow>()
  for (const entry of weekEntries) {
    let row = personMap.get(entry.by)
    if (!row) {
      row = { id: entry.by, name: entry.byName, count: 0, posts: [], byChannel: {} }
      personMap.set(entry.by, row)
    }
    row.posts.push(entry)
    row.count = row.posts.length
    row.byChannel[entry.channel] = (row.byChannel[entry.channel] ?? 0) + 1
  }
  const byPerson = [...personMap.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))

  return {
    span,
    totalProducts: goods.length,
    totalWeekCount: weekEntries.length,
    allEntries,
    weekEntries,
    byChannel,
    byPerson,
  }
}

function parseRawPostLines(text: string): RecordPostLinkItem[] {
  const out: RecordPostLinkItem[] = []
  for (const rawLine of text.replace(/\r\n?/g, '\n').split('\n')) {
    const trimmed = rawLine.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const parts = trimmed.includes('\t') || trimmed.includes('|') || trimmed.includes(',')
      ? trimmed.split(/[\t|,]+/).map((p) => p.trim()).filter(Boolean)
      : trimmed.split(/\s+/).map((p) => p.trim()).filter(Boolean)
    const urlIdx = parts.findIndex((p) => /^(?:https?|javascript|data|vbscript|ftp):/i.test(p))
    if (urlIdx < 0) {
      if (parts.length >= 2 && parsePostChannel(parts[1])) {
        out.push({ productRef: parts[0], channel: parts[1] })
      } else {
        out.push({ url: parts.at(-1) ?? trimmed, ...(parts.length > 1 ? { productRef: parts[0] } : {}) })
      }
      continue
    }
    const url = parts[urlIdx]!
    const rest = parts.filter((_, i) => i !== urlIdx)
    if (rest.length === 0) {
      out.push({ url })
    } else if (rest.length === 1) {
      const maybeCh = parsePostChannel(rest[0])
      out.push(maybeCh ? { channel: maybeCh, url } : { productRef: rest[0], url })
    } else {
      const chIdx = rest.findIndex((p) => Boolean(parsePostChannel(p)))
      const channel = chIdx >= 0 ? rest[chIdx] : rest[1]
      const productRef = chIdx >= 0 ? rest.find((_, i) => i !== chIdx) : rest[0]
      out.push({ ...(productRef ? { productRef } : {}), ...(channel ? { channel } : {}), url })
    }
  }
  return out
}

/**
 * Shared server function to bulk-record 1..50 published channel post links (UI inline paste, REST API, and MCP).
 * Direct write (no approval wait) for authorized roles; undoable for 24 hours; deduplicated across all write doors.
 */
export function recordPostLinks(
  here: Pick<World, 'one' | 'all'>,
  me: Person | undefined,
  input: RecordPostLinksInput,
  now = Date.now(),
): RecordPostLinksResult {
  if (!mayRecordPostLinks(here, me)) return { ok: false, stop: 'denied' }
  const defaultChannel = input.channel === undefined || input.channel === '' ? undefined : parsePostChannel(input.channel)
  if (input.channel !== undefined && input.channel !== '' && !defaultChannel) {
    return { ok: false, stop: 'invalid_channel' }
  }

  const rawItems: RecordPostLinkItem[] = []
  if (typeof input.text === 'string' && input.text.trim()) {
    rawItems.push(...parseRawPostLines(input.text))
  }
  if (Array.isArray(input.items)) {
    for (const item of input.items) {
      if (item && typeof item === 'object') rawItems.push(item)
    }
  }
  if (!rawItems.length) return { ok: false, stop: 'empty' }
  if (rawItems.length > MAX_POST_LINK_BATCH) return { ok: false, stop: 'too_many' }

  const goods = postLinkGoodsOf(here)
  const byId = new Map(goods.map((g) => [g.id, g]))
  const existing = collectPostLinks(here, now)
  const existingByKey = new Map<string, string>()
  for (const entry of existing) {
    if (entry.canonicalUrl) {
      existingByKey.set(dedupeKeyOf(entry.productId, entry.channel, entry.canonicalUrl), entry.id)
    }
  }

  const batchId = newId()
  const via = input.via ?? 'api'
  const changes: Change[] = []
  const items: RecordPostLinkItemResult[] = []
  const summary: RecordPostLinksSummary = { recorded: 0, alreadyRecorded: 0, needsClarification: 0, unmatched: 0, invalid: 0, total: rawItems.length }

  for (const [idx, row] of rawItems.entries()) {
    const index = idx + 1
    const rawUrl = typeof row.url === 'string' ? row.url.trim() : ''
    let safeUrl: string | undefined
    let canonical: string | undefined
    if (rawUrl) {
      safeUrl = normalizeSafeUrl(rawUrl)
      if (!safeUrl) {
        summary.invalid += 1
        items.push({ index, status: 'invalid', reason: 'invalid_url' })
        continue
      }
      canonical = canonicalPostUrl(safeUrl)
    }

    let channel: PostChannel | undefined
    if (row.channel !== undefined && row.channel !== '') {
      channel = parsePostChannel(row.channel)
      if (!channel) {
        summary.invalid += 1
        items.push({ index, status: 'invalid', ...(safeUrl ? { url: safeUrl } : {}), reason: 'invalid_channel' })
        continue
      }
    } else if (safeUrl) {
      channel = detectPostChannelFromUrl(safeUrl)
    } else {
      channel = defaultChannel
    }

    if (!channel) {
      summary.invalid += 1
      items.push({ index, status: 'invalid', reason: 'missing_url_or_channel' })
      continue
    }

    const rawRef = (typeof row.goodId === 'string' && row.goodId.trim())
      || (typeof row.productRef === 'string' && row.productRef.trim())
      || (typeof row.sku === 'string' && row.sku.trim())
      || ''
    const match = resolveProductRef(goods, byId, rawRef || undefined, safeUrl)
    if (match.kind === 'ambiguous') {
      summary.needsClarification += 1
      items.push({
        index,
        status: 'needs_clarification',
        channel,
        ...(safeUrl ? { url: safeUrl } : {}),
        candidates: match.candidates,
        reason: 'ambiguous_product',
      })
      continue
    }
    if (match.kind === 'none' && rawRef) {
      summary.unmatched += 1
      items.push({
        index,
        status: 'unmatched',
        channel,
        ...(safeUrl ? { url: safeUrl } : {}),
        reason: 'product_not_found',
      })
      continue
    }

    const good = match.kind === 'matched' ? match.good : undefined
    if (canonical) {
      const key = dedupeKeyOf(good?.id, channel, canonical)
      const dupId = existingByKey.get(key)
      if (dupId) {
        summary.alreadyRecorded += 1
        items.push({
          index,
          status: 'already_recorded',
          existingId: dupId,
          channel,
          ...(good ? { productId: good.id, sku: good.sku, productName: good.name } : {}),
          url: safeUrl,
          canonicalUrl: canonical,
        })
        continue
      }
      const id = newId()
      existingByKey.set(key, id)
      const note = typeof row.note === 'string' && row.note.trim() ? row.note.trim().slice(0, 500) : undefined
      const title = typeof row.title === 'string' && row.title.trim()
        ? row.title.trim().slice(0, 200)
        : (good ? good.name : safeUrl!)
      const stint: Stint = {
        id,
        did: channel === 'web' ? 'web' : 'post',
        net: postChannelToNet(channel),
        postChannel: channel,
        words: title,
        ...(good ? { good: good.id } : {}),
        url: safeUrl,
        canonicalUrl: canonical,
        ...(note ? { note } : {}),
        via,
        batchId,
        by: me!.id,
        at: now,
      }
      changes.push({ id: newId(), of: 'stint', item: id, was: null, now: stint, by: me!.id, at: now })
      summary.recorded += 1
      items.push({
        index,
        status: 'recorded',
        id,
        channel,
        ...(good ? { productId: good.id, sku: good.sku, productName: good.name } : {}),
        url: safeUrl,
        canonicalUrl: canonical,
      })
    } else {
      // Linkless published post entry (explicit channel, no URL)
      const id = newId()
      const note = typeof row.note === 'string' && row.note.trim() ? row.note.trim().slice(0, 500) : undefined
      const title = typeof row.title === 'string' && row.title.trim()
        ? row.title.trim().slice(0, 200)
        : (good ? good.name : channel)
      const stint: Stint = {
        id,
        did: channel === 'web' ? 'web' : 'post',
        net: postChannelToNet(channel),
        postChannel: channel,
        words: title,
        ...(good ? { good: good.id } : {}),
        ...(note ? { note } : {}),
        via,
        batchId,
        by: me!.id,
        at: now,
      }
      changes.push({ id: newId(), of: 'stint', item: id, was: null, now: stint, by: me!.id, at: now })
      summary.recorded += 1
      items.push({
        index,
        status: 'recorded',
        id,
        channel,
        ...(good ? { productId: good.id, sku: good.sku, productName: good.name } : {}),
      })
    }
  }

  return {
    ok: true,
    batchId,
    undoUntil: now + POST_LINK_UNDO_MS,
    changes,
    summary,
    items,
  }
}

/** Undoes a single recorded post link (`id`) or an entire bulk batch (`batchId`) within the strict 24-hour window. */
export function undoPostLink(
  here: Pick<World, 'one' | 'all'>,
  me: Person | undefined,
  input: { id?: string; batchId?: string },
  now = Date.now(),
): UndoPostLinkResult {
  if (!mayRecordPostLinks(here, me)) return { ok: false, stop: 'denied' }
  const id = typeof input.id === 'string' ? input.id.trim() : ''
  const batchId = typeof input.batchId === 'string' ? input.batchId.trim() : ''
  if (!id && !batchId) return { ok: false, stop: 'invalid' }

  const targets = id
    ? [here.one('stint', id)].filter((one): one is Stint => Boolean(one))
    : here.all('stint').filter((one) => one.batchId === batchId)
  if (!targets.length) return { ok: false, stop: 'not_found' }

  for (const stint of targets) {
    const check = mayUndoPostLink(here, me, stint, now)
    if (check !== 'ok') return { ok: false, stop: check }
  }

  const changes: Change[] = targets.map((stint) => ({
    id: newId(),
    of: 'stint',
    item: stint.id,
    was: stint,
    now: null,
    by: me!.id,
    at: now,
  }))
  return { ok: true, undoneIds: targets.map((t) => t.id), changes }
}

/**
 * Consistently revokes/withdraws any post entry (`stint` id, `copy:<id>`, or `pitch:<pitchId>:<outletId>`)
 * so it disappears from counters, drawers, channel matrix, weekly totals, and MCP reports in ONE place.
 */
export function revokePostLink(
  here: Pick<World, 'one' | 'all'>,
  me: Person | undefined,
  input: { id: string },
  now = Date.now(),
): RevokePostLinkResult {
  if (!mayRecordPostLinks(here, me)) return { ok: false, stop: 'denied' }
  const raw = typeof input.id === 'string' ? input.id.trim() : ''
  if (!raw) return { ok: false, stop: 'invalid' }

  if (raw.startsWith('copy:')) {
    const copyId = raw.slice(5)
    const copy = here.one('copy', copyId)
    if (!copy || !copy.publishedUrl) return { ok: false, stop: 'not_found' }
    if (!mayRevokePostLink(here, me, copy.publishedBy ?? copy.by)) return { ok: false, stop: 'denied' }
    const isStub = copy.words.trim() === copy.publishedUrl.trim()
    const nextCopy: Copy | null = isStub ? null : (() => {
      const { publishedUrl: _u, publishedAt: _a, publishedBy: _b, ...rest } = copy
      return { ...rest, at: now }
    })()
    return {
      ok: true,
      revokedId: raw,
      changes: [{ id: newId(), of: 'copy', item: copy.id, was: copy, now: nextCopy, by: me!.id, at: now }],
    }
  }

  if (raw.startsWith('pitch:')) {
    const parts = raw.split(':')
    const pitchId = parts[1] ?? ''
    const outletId = parts.slice(2).join(':')
    const pitch = here.one('pitch', pitchId)
    const target = pitch?.to.find((each) => each.outlet === outletId && each.state === 'out' && !each.withdrawnAt)
    if (!pitch || !target) return { ok: false, stop: 'not_found' }
    if (!mayRevokePostLink(here, me, target.by ?? pitch.by)) return { ok: false, stop: 'denied' }
    const nextPitch: Pitch = {
      ...pitch,
      to: pitch.to.map((each) => (each.outlet === outletId ? { ...each, withdrawnAt: now, withdrawnBy: me!.id } : each)),
    }
    return {
      ok: true,
      revokedId: raw,
      changes: [{ id: newId(), of: 'pitch', item: pitch.id, was: pitch, now: nextPitch, by: me!.id, at: now }],
    }
  }

  const stint = here.one('stint', raw)
  if (!stint) return { ok: false, stop: 'not_found' }
  if (!mayRevokePostLink(here, me, stint.by)) return { ok: false, stop: 'denied' }
  return {
    ok: true,
    revokedId: raw,
    changes: [{ id: newId(), of: 'stint', item: stint.id, was: stint, now: null, by: me!.id, at: now }],
  }
}

function countByChannel(entries: readonly PostLinkEntry[]): Partial<Record<PostChannel, number>> {
  const out: Partial<Record<PostChannel, number>> = {}
  for (const entry of entries) out[entry.channel] = (out[entry.channel] ?? 0) + 1
  return out
}

/**
 * Staff self-report & channel gap query ("what did I do today, this week, and what products are missing on channel X?").
 * Strictly zero cost/margin/supplier data. Non-marketing/seller roles always see only their own actor slice.
 */
export function postLinksReportOf(
  here: Pick<World, 'one' | 'all'>,
  me: Person | undefined,
  options: { actorId?: string; channel?: PostChannel | string; day?: string; limit?: number } = {},
  now = Date.now(),
): { ok: true; report: PostLinksReport } | { ok: false; stop: 'denied' | 'invalid_channel' } {
  if (!me || me.left || me.access === 'guest') return { ok: false, stop: 'denied' }
  const requestedChannel = options.channel === undefined || options.channel === '' ? undefined : parsePostChannel(options.channel)
  if (options.channel !== undefined && options.channel !== '' && !requestedChannel) {
    return { ok: false, stop: 'invalid_channel' }
  }
  const canQueryOthers = isOwner(me) || mayRecordPostLinks(here, me)
  const targetActorId = options.actorId && canQueryOthers ? options.actorId : me.id
  const targetPerson = here.one('person', targetActorId)
  const todayDay = options.day && /^\d{4}-\d{2}-\d{2}$/.test(options.day) ? options.day : dayKey(now)
  const limit = Math.max(1, Math.min(50, Math.trunc(options.limit ?? 50)))

  const funnel = postLinksFunnelOf(here, { day: todayDay, now })
  const myWeek = funnel.weekEntries.filter((e) => e.by === targetActorId)
  const myToday = myWeek.filter((e) => e.day === todayDay)
  const selectedChannels = requestedChannel ? funnel.byChannel.filter((c) => c.channel === requestedChannel) : funnel.byChannel

  return {
    ok: true,
    report: {
      actor: { id: targetActorId, name: targetPerson?.name ?? targetActorId },
      today: {
        day: todayDay,
        count: myToday.length,
        byChannel: countByChannel(myToday),
        items: myToday.slice(0, limit),
      },
      thisWeek: {
        from: funnel.span.from,
        until: funnel.span.until,
        count: myWeek.length,
        byChannel: countByChannel(myWeek),
        items: myWeek.slice(0, limit),
      },
      teamByChannel: funnel.byChannel.map((c) => ({
        channel: c.channel,
        weekCount: c.weekCount,
        missingCount: c.missingCount,
      })),
      missingByChannel: selectedChannels.map((c) => ({
        channel: c.channel,
        missingCount: c.missingCount,
        products: c.missingProducts.slice(0, limit),
      })),
    },
  }
}
