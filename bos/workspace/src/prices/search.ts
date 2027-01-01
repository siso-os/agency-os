// origin: ported from competitor search-pass rules (pure Node, zero browser/Playwright dependency).
// Daily organic search-rank pass ("top of Google"). Strictly OFF unless `house.rivalSearch.on === true`,
// `COMPET_SEARXNG_URL` is set, and `house.rivalSearch.ownDomains` is non-empty. Read and show only: never edits selling prices.
// One engine per call in configured order; own shop keeps its rank and NEVER counts as a price; one price per shop per run;
// strict same-product check; only in-stock high-confidence readings count; pauses + daily cap persisted BEFORE each call;
// refusing engine rests immediately; 3 refusals end run; unreachable backend ends run without resting any engine.
import { minorDigits } from '@siso-blocks/bos'
import type { Box } from '../base/box.ts'
import type { RivalSearchConfig, RivalSearchOutcome, RivalSearchReason, RivalSearchResult, RivalSearchRow, RivalSearchSnapshot } from '../goods/door.ts'
import { thingOf } from '../goods/door.ts'
import { checkUrl, extractPrice, hostIp, PoliteFetcher, rawHttpsGet, UrlBlocked, type Fetcher, type FetchResp } from './fetch.ts'
import {
  buildSearchQuery,
  foldCode,
  fourNumbers,
  isOwnShop,
  ownSearchRank,
  resolveSearchConfig,
  stripAccents,
  vnDay,
  vnDayStart,
} from './search-board.ts'

export const SEARCH_ENV_KEY = 'COMPET_SEARXNG_URL'
export const SEARCH_MAX_RESULTS = 10
export const SEARCH_TIMEOUT_MS = 30_000
export const SEARCH_MAX_REFUSALS = 3
export const SEARCH_MAX_BACKOFF = 4
export const SEARCH_INTERVAL_MS = 10 * 60_000
export const SEARCH_WEEK_DAYS = 7
export const SEARCH_BEST_DAYS = 30
const HOUR_MS = 3_600_000
const DAY_MS = 86_400_000
const KEPT_HISTORY = 30

export interface SearchHit { rank: number; url: string; domain: string; title: string; engine: string }
export type SearchReply =
  | { kind: 'ok'; engine: string; results: SearchHit[] }
  | { kind: 'rong'; engine: string }
  | { kind: 'lac_de'; engine: string; count: number }
  | { kind: 'tu_choi'; engine: string; reason: string }
  | { kind: 'hong'; engine: string; reason: string }

export interface SearchSource {
  ask(query: string, engine: string, signal?: AbortSignal): Promise<{ status: number; body: string }>
}

type SearchFetchFn = (url: string, init: { headers: Record<string, string>; signal: AbortSignal; redirect: 'error' }) => Promise<{ status: number; text(): Promise<string> }>

export function createSearchSource(base: string, fetchFn: SearchFetchFn = fetch as unknown as SearchFetchFn, timeoutMs = SEARCH_TIMEOUT_MS): SearchSource {
  const root = base.replace(/\/+$/, '')
  return {
    async ask(query, engine, signal) {
      const u = new URL(`${root}/search`)
      for (const [k, v] of Object.entries({ q: query, format: 'json', engines: engine, language: 'vi-VN', safesearch: '0', categories: 'general' })) {
        u.searchParams.set(k, v)
      }
      const ac = new AbortController()
      const timer = setTimeout(() => ac.abort(), timeoutMs)
      const stop = () => ac.abort()
      signal?.addEventListener('abort', stop, { once: true })
      try {
        // Redirects are rejected so the backend or proxy cannot steer requests elsewhere.
        const r = await fetchFn(u.toString(), { headers: { accept: 'application/json' }, signal: ac.signal, redirect: 'error' })
        return { status: r.status, body: await r.text() }
      } catch {
        return { status: 0, body: '' }
      } finally {
        clearTimeout(timer)
        signal?.removeEventListener('abort', stop)
      }
    },
  }
}

/** Reads the search backend address from env. Missing (or ZERO_EGRESS=1) means nothing is asked. */
export function searchFromEnv(env: Record<string, string | undefined> | ((name: string) => string | undefined) = process.env): SearchSource | null {
  const get = typeof env === 'function' ? env : (name: string) => env[name]
  if (get('ZERO_EGRESS') === '1') return null
  const raw = get(SEARCH_ENV_KEY)?.trim()
  if (!raw) return null
  try {
    const u = new URL(raw)
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null
    return createSearchSource(raw)
  } catch {
    return null
  }
}

/** Bare shop host (`www.` / `m.` removed). IP literals are rejected so their pages are never fetched. */
export function searchDomain(url: string): string | null {
  try {
    const u = new URL(url)
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null
    if (hostIp(u.hostname) !== null) return null
    return u.hostname.toLowerCase().replace(/\.$/, '').replace(/^(www|m)\./, '') || null
  } catch {
    return null
  }
}

const mentionsCode = (code: string, ...texts: string[]) => texts.some((t) => foldCode(t).includes(code))

/** Classifies one backend response for one engine into `ok`, `rong`, `lac_de`, `tu_choi`, or `hong`. */
export function parseSearchReply(resp: { status: number; body: string }, engine: string, code: string): SearchReply {
  if (resp.status === 0) return { kind: 'hong', engine, reason: 'no_reply' }
  if (resp.status !== 200) return { kind: 'hong', engine, reason: `HTTP ${resp.status}` }
  let d: { results?: unknown; unresponsive_engines?: unknown }
  try {
    d = JSON.parse(resp.body) as typeof d
  } catch {
    return { kind: 'hong', engine, reason: 'bad_json' }
  }
  if (!d || typeof d !== 'object' || Array.isArray(d)) return { kind: 'hong', engine, reason: 'bad_json' }
  const refused = Array.isArray(d.unresponsive_engines)
    ? (d.unresponsive_engines as unknown[]).filter((x): x is unknown[] => Array.isArray(x) && x[0] === engine)
    : []
  const rows = (Array.isArray(d.results) ? d.results as Record<string, unknown>[] : [])
    .filter((x) => typeof x?.url === 'string' && searchDomain(x.url) && (
      x.engine === undefined
      || x.engine === engine
      || (Array.isArray(x.engines) && (x.engines as unknown[]).includes(engine))
    ))
  if (!rows.length) {
    return refused.length
      ? { kind: 'tu_choi', engine, reason: String(refused[0]![1] ?? 'unresponsive').slice(0, 200) }
      : { kind: 'rong', engine }
  }
  const seen = new Set<string>()
  const results: SearchHit[] = []
  for (const x of rows) {
    const url = x.url as string
    if (seen.has(url)) continue
    seen.add(url)
    results.push({ rank: results.length + 1, url, domain: searchDomain(url)!, title: String(x.title ?? '').slice(0, 300), engine })
    if (results.length === SEARCH_MAX_RESULTS) break
  }
  // An off-topic list (no result names the product code) is treated as a bot/decoy page: never a rank.
  if (!results.some((r) => mentionsCode(code, r.title, r.url))) return { kind: 'lac_de', engine, count: results.length }
  return { kind: 'ok', engine, results }
}

// ------------------------------------------------------------------ one-hop redirect wrapper (search pass only)
export const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308])
const rootHost = (h: string) => h.toLowerCase().replace(/\.$/, '').replace(/^www\./, '')
export type RedirectSkipReason = 'missing_location' | 'bad_url' | 'other_host' | 'blocked_url'

export function oneHopTarget(from: string, location: string | undefined, port = '443'): { url: string } | { skip: RedirectSkipReason } {
  if (!location?.trim()) return { skip: 'missing_location' }
  let u: URL
  try { u = new URL(location.trim(), from) } catch { return { skip: 'bad_url' } }
  if (rootHost(u.hostname) !== rootHost(new URL(from).hostname)) return { skip: 'other_host' }
  try { checkUrl(u.href, port) } catch (e) { return { skip: e instanceof UrlBlocked ? 'blocked_url' : 'bad_url' } }
  u.hash = ''
  if (u.href === new URL(from).href) return { skip: 'bad_url' }
  return { url: u.href }
}

/** Follows at most one redirect on the same host (or its `www.` twin) through the polite fetcher. `fetch.ts` stays no-redirect. */
export class OneHopFetcher implements Fetcher {
  readonly followed: { from: string; to: string }[] = []
  readonly skipped: { from: string; reason: RedirectSkipReason }[] = []
  private readonly inner: Fetcher
  private readonly port: string
  constructor(inner: Fetcher, port = '443') { this.inner = inner; this.port = port }
  async get(url: string): Promise<FetchResp> {
    const first = await this.inner.get(url)
    if (!REDIRECT_STATUSES.has(first.status)) return first
    const hop = oneHopTarget(url, first.location, this.port)
    if ('skip' in hop) { this.skipped.push({ from: url, reason: hop.skip }); return first }
    this.followed.push({ from: url, to: hop.url })
    return this.inner.get(hop.url)
  }
}

// ------------------------------------------------------------------ same-product check (ported from tim-kiem-cung.ts + match.ts)
type Group = 'length' | 'volume' | 'weight' | 'power'
const UNIT: Record<string, [Group, number]> = {
  cm: ['length', 10], mm: ['length', 1], ml: ['volume', 1], l: ['volume', 1000], lit: ['volume', 1000],
  g: ['weight', 1], kg: ['weight', 1000], w: ['power', 1],
}
const GENERIC_CODE = /^\d+(V|W|HZ|PLY|IN\d+|LIT|L|ML|CM|MM|G|KG|INCH|K|MAH|BAR|RPM)$/
const SIZE_CODE = /^\d+(X\d+)+(CM|MM|M)?$|^[A-Z]\d+(CM|MM|ML)$/
const ROMAN: Record<string, number> = { II: 2, III: 3, IV: 4, V: 5, VI: 6, VII: 7, VIII: 8, IX: 9 }
const BRAND_ALIASES: [string, string[]][] = [
  ['joseph joseph', ['joseph & joseph', 'joseph&joseph', 'joseph joseph']],
  ['le creuset', ['le creuset', 'lecreuset']],
  ['bohemia', ['bohemia crystal', 'bohemia']],
  ['delonghi', ["de'longhi", 'de longhi', 'delonghi']],
]
const STOPWORDS = new Set(['chinh', 'hang', 'nhap', 'khau', 'cao', 'cap', 'sale', 'freeship', 'new', 'hot'])
const FORCE_REVIEW = ['combo', 'tặng', 'quà', 'kèm', 'mini', 'phụ kiện', 'nắp rời', 'thay thế', 'lưỡi dao', 'linh kiện', 'cối xay', 'lõi lọc', 'bộ lọc', 'túi lọc']
const BUNDLE_RE = /(?<![\p{L}\p{N}])(bộ đôi|bo doi|bộ \d+|combo|set|bundle|twin ?pack|\d+\s*-?\s*pack|pack of \d+|multipack)(?![\p{L}\p{N}])|\+\s*(tặng|tang|quà|qua|free|gift)(?![\p{L}\p{N}])/u
const MIN_BARCODE_DIGITS = 8

const hasWord = (hay: string, word: string) => {
  const esc = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return new RegExp(`(?<![\\p{L}\\p{N}])${esc}(?![\\p{L}\\p{N}])`, 'u').test(hay)
}

export function normalizeTitle(text: string): string {
  let s = ` ${stripAccents((text ?? '').toLowerCase())} `
  const aliases = BRAND_ALIASES.flatMap(([canon, list]) => list.map((a) => [a, canon] as const)).sort((x, y) => y[0].length - x[0].length)
  for (const [alias, canon] of aliases) s = s.split(` ${alias} `).join(` ${canon} `)
  s = s.replace(/[^a-z0-9.,/&]+/g, ' ')
  return s.split(/\s+/).filter((t) => t && t !== '&' && !STOPWORDS.has(t)).join(' ').replace(/&/g, ' ').replace(/\s+/g, ' ').trim()
}

export interface Attributes {
  measures: Map<Group, Set<number>>
  pieces: Set<number>
  codes: Set<string>
  generations: Set<number>
  forceReview: boolean
}

export function extractAttributes(text: string): Attributes {
  const raw = text ?? ''
  const s = stripAccents(raw.toLowerCase())
  const measures = new Map<Group, Set<number>>()
  const reMeasure = /(?<![a-z0-9.,])(\d+(?:[.,]\d+)?)\s*(cm|mm|ml|lit|l|kg|g|w)(?![a-z0-9])/g
  let m: RegExpExecArray | null
  while ((m = reMeasure.exec(s)) !== null) {
    const numTxt = m[1]!
    const n = /^\d+\.\d{3}$/.test(numTxt) ? Number(numTxt.replace('.', '')) : Number(numTxt.replace(',', '.'))
    const [g, f] = UNIT[m[2]!]!
    if (!measures.has(g)) measures.set(g, new Set())
    measures.get(g)!.add(Math.round(n * f * 1000) / 1000)
  }
  const pieces = new Set<number>()
  const rePieces = /(?<![a-z0-9])(\d{1,2})\s*(mon|pc|pcs|chiec|cai)(?![a-z0-9])/g
  while ((m = rePieces.exec(s)) !== null) pieces.add(Number(m[1]))
  const stripped = s.replace(reMeasure, ' ').replace(rePieces, ' ')
  const codes = new Set<string>()
  for (const tok of stripped.split(/[^a-z0-9/-]+/)) {
    if (!/^(?=[a-z0-9/-]*\d)[a-z0-9][a-z0-9/-]{3,}$/.test(tok)) continue
    const code = tok.toUpperCase().replace(/[/-]/g, '')
    if (!(/[A-Z]/.test(code) || code.length >= 6)) continue
    if (GENERIC_CODE.test(code) || SIZE_CODE.test(code)) continue
    codes.add(code)
  }
  const generations = new Set<number>()
  const reRoman = /(?<![\p{L}\p{N}])(II|III|IV|V|VI|VII|VIII|IX)(?![\p{L}\p{N}])/gu
  while ((m = reRoman.exec(raw)) !== null) {
    if (/\d\s*$/.test(raw.slice(0, m.index))) continue
    generations.add(ROMAN[m[1]!]!)
  }
  const nfc = raw.normalize('NFC').toLowerCase()
  const ascii = !/[^\x00-\x7f]/.test(nfc)
  const forceReview = FORCE_REVIEW.some((w) => hasWord(nfc, w) || (ascii && hasWord(nfc, stripAccents(w))))
  return { measures, pieces, codes, generations, forceReview }
}

function cmpSet<T>(a: Set<T>, b: Set<T>): boolean {
  if (!a.size || !b.size) return false
  return ![...a].some((x) => b.has(x))
}

function hasConflict(ours: Attributes, theirs: Attributes): boolean {
  for (const g of ['length', 'volume', 'weight', 'power'] as Group[]) {
    if (cmpSet(ours.measures.get(g) ?? new Set(), theirs.measures.get(g) ?? new Set())) return true
  }
  if (cmpSet(ours.pieces, theirs.pieces) || cmpSet(ours.generations, theirs.generations)) return true
  if (ours.codes.size && theirs.codes.size) {
    const shared = [...ours.codes].some((c) => theirs.codes.has(c))
    const oursOnly = [...ours.codes].some((c) => !theirs.codes.has(c))
    const theirsOnly = [...theirs.codes].some((c) => !ours.codes.has(c))
    if (!shared || (oursOnly && theirsOnly)) return true
  }
  return false
}

export const isBundleTitle = (s: string): boolean => BUNDLE_RE.test(s.normalize('NFC').toLowerCase())

/** Extra model codes on their side that are not a shorter spelling (`>= 5` chars) of ours. */
export const extraCodes = (ours: Attributes, theirs: Attributes): string[] =>
  [...theirs.codes].filter((c) => !ours.codes.has(c) && !(c.length >= 5 && [...ours.codes].some((o) => o.startsWith(c))))

export interface SearchProduct { name: string; brand?: string | null; barcode?: string | null }
export interface SameCheck { outcome: 'ok' | 'khac_sp' | 'khong_ma'; flags: string[] }

const brandMatches = (brand: string | null | undefined, text: string): boolean | null => {
  if (!brand || !normalizeTitle(brand)) return null
  return ` ${normalizeTitle(text)} `.includes(` ${normalizeTitle(brand)} `)
}

/** Verifies whether a search hit page is the exact single product of ours. Unsure = not counted. */
export function sameProduct(product: SearchProduct, titles: (string | null | undefined)[], pageCodes: string[], around: string): SameCheck {
  const ours = extractAttributes(product.name)
  const ourBundle = isBundleTitle(product.name)
  const pageConfirmed = [...extractAttributes(pageCodes.join(' ')).codes].some((c) => ours.codes.has(c))
  const bc = (product.barcode ?? '').replace(/\D/g, '')
  const bcMatch = bc.length >= MIN_BARCODE_DIGITS && pageCodes.map((x) => String(x).replace(/\D/g, '')).includes(bc)
  const cleanTitles = titles.filter((t): t is string => Boolean(t?.trim()))
  let exact = bcMatch
  let combo = false
  let wrongBrand = cleanTitles.length > 0
  for (const t of cleanTitles) {
    const theirs = extractAttributes(t)
    if (hasConflict(ours, theirs)) return { outcome: 'khac_sp', flags: [] }
    const flags = [
      ...(extraCodes(ours, theirs).length ? ['ma_khac'] : []),
      ...(!ourBundle && isBundleTitle(t) ? ['bo'] : []),
    ]
    if (flags.length) return { outcome: 'khac_sp', flags }
    const bOk = brandMatches(product.brand, `${t} ${around}`)
    if (bOk !== false) wrongBrand = false
    const sharedCode = [...ours.codes].some((c) => theirs.codes.has(c))
    if (bOk !== false && (sharedCode || bcMatch)) {
      if (theirs.forceReview) combo = true
      else exact = true
    }
  }
  if ((exact || (pageConfirmed && !wrongBrand)) && !combo) return { outcome: 'ok', flags: [] }
  return { outcome: combo || wrongBrand ? 'khac_sp' : 'khong_ma', flags: combo ? ['combo'] : [] }
}

/** When our selling price is unknown, drops outliers > 3x or < 1/3x median (>= 3 prices), or both if 2 prices are > 3x apart. */
export function farPrices(prices: readonly number[]): boolean[] {
  if (prices.length < 2) return prices.map(() => false)
  if (prices.length === 2) {
    const far = Math.max(...prices) > 3 * Math.min(...prices)
    return [far, far]
  }
  const sorted = [...prices].sort((a, b) => a - b)
  const n = sorted.length
  const mid = n % 2 ? sorted[(n - 1) / 2]! : (sorted[n / 2 - 1]! + sorted[n / 2]!) / 2
  return prices.map((p) => p > mid * 3 || p < mid / 3)
}

// ------------------------------------------------------------------ scheduling & runner
interface DueProduct {
  rowId: string
  tableId: string
  name: string
  brand: string | null
  barcode: string | null
  query: string
  code: string
  currency: string
  ourPrice: number | null
  isKey: boolean
  isAsk: boolean
  lastAnsweredAt: number
}

function bestSellerRows(box: Box, limit: number, now: number): Set<string> {
  if (limit <= 0) return new Set()
  const since = now - SEARCH_BEST_DAYS * DAY_MS
  const qty = new Map<string, number>()
  for (const order of box.all('order')) {
    if (order.at < since || order.state === 'cancelled') continue
    for (const line of order.lines ?? []) {
      const rowId = (line as { row?: string }).row
      const n = Number((line as { qty?: number }).qty ?? 0)
      if (!rowId || !Number.isFinite(n) || n <= 0) continue
      qty.set(rowId, (qty.get(rowId) ?? 0) + n)
    }
  }
  return new Set([...qty.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, limit).map(([id]) => id))
}

function collectProducts(box: Box, now: number, dailyDefault: number): DueProduct[] {
  const house = box.one('house', 'house')
  if (!house) return []
  const tables = new Map(box.all('table').filter((t) => !!t.sell?.price).map((t) => [t.id, t]))
  const rows = box.all('row').filter((r) => !r.bin && tables.has(r.table))
  const markedKeys = new Set(rows.filter((r) => r.rivalSearch?.key).map((r) => r.id))
  const keys = markedKeys.size ? markedKeys : bestSellerRows(box, dailyDefault, now)

  const out: DueProduct[] = []
  for (const row of rows) {
    const table = tables.get(row.table)!
    const thing = thingOf(box, house, table, row)
    if (!thing) continue
    const built = buildSearchQuery(thing.name, thing.brand)
    if (!built) continue
    const saved = row.rivalSearch
    const barcode = thing.codes.find((c) => /^\d{8,14}$/.test(c.replace(/\D/g, ''))) ?? null
    const answered = saved?.lastOutcome && ['ok', 'rong', 'lac_de'].includes(saved.lastOutcome) ? (saved.lastAskedAt ?? 0) : (saved?.lastOkAt ?? 0)
    out.push({
      rowId: row.id,
      tableId: table.id,
      name: thing.name,
      brand: thing.brand || null,
      barcode,
      query: built.query,
      code: built.code,
      currency: thing.currency || house.currency || 'VND',
      ourPrice: typeof thing.price === 'number' && thing.price > 0 ? thing.price : null,
      isKey: keys.has(row.id),
      isAsk: Boolean(saved?.ask),
      lastAnsweredAt: answered,
    })
  }
  return out
}

export function chooseSearchProducts(box: Box, now: number, perRun: number, dailyDefault: number): DueProduct[] {
  const all = collectProducts(box, now, dailyDefault)
  const today = vnDayStart(now)
  const week = today - (SEARCH_WEEK_DAYS - 1) * DAY_MS
  const byOldest = (a: DueProduct, b: DueProduct) => a.lastAnsweredAt - b.lastAnsweredAt || a.rowId.localeCompare(b.rowId)
  const askCap = Math.min(10, Math.max(1, Math.floor(perRun / 2)))
  const asks = all.filter((p) => p.isAsk).sort(byOldest).slice(0, askCap)
  const askIds = new Set(asks.map((p) => p.rowId))
  const left = Math.max(0, perRun - asks.length)
  if (left <= 0) return asks
  const keys = all.filter((p) => !askIds.has(p.rowId) && p.isKey && p.lastAnsweredAt < today).sort(byOldest)
  const rest = all.filter((p) => !askIds.has(p.rowId) && !p.isKey && p.lastAnsweredAt < week).sort(byOldest)
  return [...asks, ...keys, ...rest].slice(0, perRun)
}

export interface RunRivalSearchOptions {
  source?: SearchSource | null
  fetcher?: Fetcher
  now?: () => number
  sleep?: (ms: number) => Promise<void>
  random?: () => number
  signal?: AbortSignal
  port?: string
  write?: (fn: () => void) => Promise<void>
}

export interface RivalSearchSummary {
  ran: boolean
  reason?: 'off' | 'no_source' | 'no_own_domain' | 'cap' | 'resting' | 'empty'
  searched: number
  asked: number
  ok: number
  rong: number
  lac_de: number
  tu_choi: number
  loi: number
  stop?: RivalSearchConfig['lastStop']
}

/** Runs one polite search-rank pass. Never edits selling prices; never queries without opt-in + env + ownDomains. */
export async function runRivalSearch(box: Box, opts: RunRivalSearchOptions = {}): Promise<RivalSearchSummary> {
  const house = box.one('house', 'house')
  const cfg = resolveSearchConfig(house?.rivalSearch)
  const empty = (reason: NonNullable<RivalSearchSummary['reason']>): RivalSearchSummary =>
    ({ ran: false, reason, searched: 0, asked: 0, ok: 0, rong: 0, lac_de: 0, tu_choi: 0, loi: 0 })
  if (!cfg.on) return empty('off')
  const source = opts.source !== undefined ? opts.source : searchFromEnv()
  if (!source) return empty('no_source')
  if (!cfg.ownDomains.length) return empty('no_own_domain')

  const nowFn = opts.now ?? (() => Date.now())
  const now = nowFn()
  const today = vnDay(now)
  let askedCount = cfg.askedDay === today ? cfg.askedCount : 0
  if (askedCount >= cfg.dailyCap) return empty('cap')

  const resting: Record<string, number> = {}
  for (const [k, until] of Object.entries(cfg.restingEngines)) {
    if (typeof until === 'number' && until > now) resting[k] = until
  }
  let engines = cfg.engines.filter((e) => !resting[e])
  if (!engines.length) return empty('resting')

  const due = chooseSearchProducts(box, now, cfg.perRun, cfg.dailyDefault)
  if (!due.length) return empty('empty')

  const commit = opts.write ?? (async (fn: () => void) => { fn() })
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)))
  const random = opts.random ?? Math.random
  const baseFetcher = opts.fetcher ?? new PoliteFetcher(rawHttpsGet, { signal: opts.signal, port: opts.port })

  let lastAskedAt = cfg.lastAskedAt
  let refusals = 0
  let asked = 0
  let ok = 0
  let rong = 0
  let lac_de = 0
  let tu_choi = 0
  let loi = 0
  let stop: RivalSearchConfig['lastStop'] = null

  const saveHouseState = async (patch: Partial<RivalSearchConfig>) => {
    await commit(() => {
      const live = box.one('house', 'house')
      if (!live?.rivalSearch) return
      box.patch('house', 'house', { rivalSearch: { ...live.rivalSearch, ...patch } })
    })
  }

  for (const item of due) {
    if (opts.signal?.aborted) { stop = 'timeout'; break }
    if (askedCount >= cfg.dailyCap) { stop = 'cap'; break }
    if (!engines.length) { stop = 'resting'; break }
    if (refusals >= SEARCH_MAX_REFUSALS) { stop = 'refused'; break }

    let reply: SearchReply | null = null
    let chosenEngine: string | undefined
    let outcome: RivalSearchOutcome = 'loi'

    for (const engine of [...engines]) {
      if (askedCount >= cfg.dailyCap) { stop = 'cap'; break }
      if (refusals >= SEARCH_MAX_REFUSALS) { stop = 'refused'; break }
      if (opts.signal?.aborted) { stop = 'timeout'; break }

      const gapMs = cfg.minGapS * 1000 * (2 ** Math.min(refusals, SEARCH_MAX_BACKOFF)) * (1 + 0.5 * random())
      const waitMs = lastAskedAt === undefined ? 0 : Math.max(0, Math.round(lastAskedAt + gapMs - nowFn()))
      if (waitMs > 0) await sleep(waitMs)
      opts.signal?.throwIfAborted()

      // Persist daily count & timestamp BEFORE sending so an interrupted run never loses cap accounting.
      const sentAt = nowFn()
      askedCount += 1
      asked += 1
      lastAskedAt = sentAt
      await saveHouseState({ askedDay: vnDay(sentAt), askedCount, lastAskedAt: sentAt, restingEngines: { ...resting } })

      const raw = await source.ask(item.query, engine, opts.signal)
      opts.signal?.throwIfAborted()
      lastAskedAt = nowFn()
      const parsed = parseSearchReply(raw, engine, item.code)

      if (parsed.kind === 'ok') {
        reply = parsed
        chosenEngine = engine
        outcome = 'ok'
        break
      }
      if (parsed.kind === 'hong') {
        // Backend failure: stop the run and rest NO engine.
        if (!reply) outcome = 'loi'
        stop = 'source_down'
        break
      }
      if (parsed.kind === 'tu_choi') {
        refusals += 1
        engines = engines.filter((e) => e !== engine)
        resting[engine] = nowFn() + cfg.restHours * HOUR_MS
        await saveHouseState({ restingEngines: { ...resting } })
        if (outcome === 'loi') outcome = 'tu_choi'
        if (refusals >= SEARCH_MAX_REFUSALS) { stop = 'refused'; break }
        continue
      }
      if (!reply || parsed.kind === 'lac_de') {
        reply = parsed
        chosenEngine = engine
        outcome = parsed.kind
      }
    }

    const finishedAt = nowFn()
    let results: RivalSearchResult[] | undefined
    if (reply?.kind === 'ok') {
      const f = new OneHopFetcher(baseFetcher, opts.port ?? '443')
      const countedDomains = new Set<string>()
      const built: RivalSearchResult[] = []
      const scale = 10 ** minorDigits(item.currency)
      for (const hit of reply.results) {
        if (isOwnShop(hit.domain, cfg.ownDomains)) {
          built.push({ rank: hit.rank, domain: hit.domain, title: hit.title, url: hit.url, counted: false, reason: 'shop_minh', engine: hit.engine, at: finishedAt })
          continue
        }
        if (countedDomains.has(hit.domain)) {
          built.push({ rank: hit.rank, domain: hit.domain, title: hit.title, url: hit.url, counted: false, reason: 'trung_shop', engine: hit.engine, at: finishedAt })
          continue
        }
        opts.signal?.throwIfAborted()
        const extracted = await extractPrice(f, hit.url, { platform: null, variantRef: null, myPrice: item.ourPrice ? item.ourPrice / scale : null, previousPrice: null })
        const flags = [...extracted.flags]
        if (f.followed.some((hop) => hop.from === hit.url)) flags.push('chuyen_huong')
        const pageCodes = [...(extracted.ma ?? []), ...extracted.variants.map((v) => v.sku ?? '')].filter(Boolean)
        const same = sameProduct({ name: item.name, brand: item.brand, barcode: item.barcode }, [extracted.title, hit.title], pageCodes, `${hit.title} ${extracted.title ?? ''}`)
        flags.push(...same.flags)
        const reason: RivalSearchReason | null = same.outcome !== 'ok' ? same.outcome
          : extracted.price === null ? 'khong_gia'
            : extracted.available === false ? 'het_hang'
              : extracted.confidence !== 'high' ? 'tin_thap'
                : null
        if (!reason) countedDomains.add(hit.domain)
        built.push({
          rank: hit.rank,
          domain: hit.domain,
          title: hit.title,
          url: hit.url,
          ...(extracted.price !== null ? { price: Math.round(extracted.price * scale) } : {}),
          ...(extracted.compareAt !== null ? { compareAt: Math.round(extracted.compareAt * scale) } : {}),
          ...(extracted.available !== null ? { available: extracted.available } : {}),
          counted: !reason,
          reason,
          ...(flags.length ? { flags } : {}),
          engine: hit.engine,
          method: extracted.method,
          confidence: extracted.confidence,
          at: finishedAt,
        })
      }
      if (item.ourPrice === null) {
        const eligible = built.filter((b) => b.counted && b.price !== undefined)
        const outliers = farPrices(eligible.map((b) => b.price!))
        eligible.forEach((b, i) => {
          if (outliers[i]) {
            b.counted = false
            b.reason = 'tin_thap'
            b.flags = [...(b.flags ?? []), 'lech_xa']
          }
        })
      }
      results = built
      ok += 1
    } else if (outcome === 'rong') rong += 1
    else if (outcome === 'lac_de') lac_de += 1
    else if (outcome === 'tu_choi') tu_choi += 1
    else loi += 1

    await commit(() => {
      const live = box.one('row', item.rowId)
      if (!live) return
      const prev: RivalSearchRow = live.rivalSearch ?? {}
      const keepResults = results ?? prev.results
      const nums = results ? fourNumbers(results, cfg.ownDomains) : { low: null, mid: null, high: null, shops: 0, low5: null, high5: null, shops5: 0, low10: null, high10: null, shops10: 0 }
      const snap: RivalSearchSnapshot = {
        at: finishedAt,
        ...(chosenEngine ? { engine: chosenEngine } : {}),
        outcome,
        ownRank: results ? ownSearchRank(results, cfg.ownDomains) : null,
        ...nums,
      }
      const nextState: RivalSearchRow = {
        ...prev,
        query: item.query,
        code: item.code,
        lastAskedAt: finishedAt,
        lastOutcome: outcome,
        ...(chosenEngine ? { lastEngine: chosenEngine } : prev.lastEngine ? { lastEngine: prev.lastEngine } : {}),
        // Only an answered search with ranks updates lastOkAt and results.
        ...(results ? { lastOkAt: finishedAt, results } : keepResults ? { results: keepResults } : {}),
        history: [...(prev.history ?? []), snap].slice(-KEPT_HISTORY),
      }
      if (outcome === 'ok' || outcome === 'rong' || outcome === 'lac_de') delete nextState.ask
      box.patch('row', item.rowId, { rivalSearch: nextState })
    })

    if (stop === 'source_down') break
  }

  const searched = ok + rong + lac_de + tu_choi + loi
  const lastStatus: NonNullable<RivalSearchConfig['lastStatus']> =
    stop === 'source_down' ? (ok + rong + lac_de > 0 ? 'partial' : 'skipped_offline')
      : tu_choi && tu_choi === searched ? 'skipped_offline'
        : tu_choi ? 'partial'
          : 'ok'
  const finishedAt = nowFn()
  const worked = lastStatus === 'ok' || lastStatus === 'partial'
  await saveHouseState({
    lastRunAt: finishedAt,
    ...(worked ? { lastWorkAt: finishedAt, lastError: undefined } : { lastError: stop ?? lastStatus }),
    lastStatus,
    lastReason: lastStatus,
    lastStop: stop,
    restingEngines: { ...resting },
  })
  return { ran: true, searched, asked, ok, rong, lac_de, tu_choi, loi, ...(stop ? { stop } : {}) }
}
