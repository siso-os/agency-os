// origin: siso build. Browser-safe pure logic for the daily search-rank board and its permissions.
// Zero node:* imports, zero UI, zero partner names, and never names the self-hosted search backend in user-facing copy.
import type { Box } from '../base/box.ts'
import { isOwner, works, type World } from '../base/line.ts'
import type { House, Person, Row, Table } from '../base/model.ts'
import type { RivalSearchConfig, RivalSearchOutcome, RivalSearchResult, RivalSearchRow, Thing } from '../goods/door.ts'
import { limitsOf, mayRival, noSupplierPrices } from '../roles/api.ts'
import { costFor } from './guard.ts'

export const SEARCH_ENGINES = ['google', 'duckduckgo', 'bing', 'brave'] as const
export type SearchEngine = (typeof SEARCH_ENGINES)[number]

const VN_MS = 7 * 3_600_000
const DAY_MS = 86_400_000
const DOMAIN_RE = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/
const GENERIC_CODE = /^\d+(V|W|HZ|PLY|IN\d+|LIT|L|ML|CM|MM|G|KG|INCH|K|MAH|BAR|RPM)$/
const SIZE_CODE = /^\d+(X\d+)+(CM|MM|M)?$|^[A-Z]\d+(CM|MM|ML)$/

export const DEFAULT_SEARCH_CONFIG: Required<Pick<RivalSearchConfig, 'engines' | 'dailyCap' | 'perRun' | 'minGapS' | 'restHours' | 'dailyDefault'>> = {
  engines: [...SEARCH_ENGINES],
  dailyCap: 100,
  perRun: 6,
  minGapS: 30,
  restHours: 24,
  dailyDefault: 20,
}

/** Vietnam calendar day (`YYYY-MM-DD`, UTC+7) for daily cap and key-product cadence. */
export const vnDay = (now: number): string => new Date(now + VN_MS).toISOString().slice(0, 10)
/** Epoch ms of 00:00 Vietnam time on the day containing `now`. */
export const vnDayStart = (now: number): number => Math.floor((now + VN_MS) / DAY_MS) * DAY_MS - VN_MS

import { stripDiacritics as stripAccents } from '../base/fold.ts'
export { stripAccents }

export const foldCode = (s: string): string => s.toUpperCase().replace(/[^A-Z0-9]/g, '')

/** Normalizes a comma/whitespace-separated domain list into unique bare lowercase hosts (`www.` removed). */
export function normalizeDomains(input: string | readonly string[] | undefined): string[] {
  const parts = Array.isArray(input) ? input : String(input ?? '').split(/[\s,]+/)
  const out: string[] = []
  for (const raw of parts) {
    const clean = String(raw).trim().toLowerCase().replace(/^https?:\/\//, '').replace(/[/?#].*$/, '').replace(/\.$/, '').replace(/^www\./, '')
    if (!clean) continue
    if (!DOMAIN_RE.test(clean)) continue
    if (!out.includes(clean)) out.push(clean)
  }
  return out
}

/** Returns true when `domain` matches one of the shop's own domains or a subdomain under it. */
export const isOwnShop = (domain: string, ownDomains: readonly string[]): boolean => {
  const d = domain.trim().toLowerCase().replace(/\.$/, '').replace(/^(www|m)\./, '')
  return ownDomains.some((own) => d === own || d.endsWith(`.${own}`))
}

/** Extracts maker model codes using the same filter rules as the search matcher. */
export function extractModelCodes(text: string): Set<string> {
  const s = stripAccents((text ?? '').toLowerCase())
    .replace(/(?<![a-z0-9.,])(\d+(?:[.,]\d+)?)\s*(cm|mm|ml|lit|l|kg|g|w)(?![a-z0-9])/g, ' ')
    .replace(/(?<![a-z0-9])(\d{1,2})\s*(mon|pc|pcs|chiec|cai)(?![a-z0-9])/g, ' ')
  const codes = new Set<string>()
  for (const tok of s.split(/[^a-z0-9/-]+/)) {
    if (!/^(?=[a-z0-9/-]*\d)[a-z0-9][a-z0-9/-]{3,}$/.test(tok)) continue
    const code = tok.toUpperCase().replace(/[/-]/g, '')
    if (!(/[A-Z]/.test(code) || code.length >= 6)) continue
    if (GENERIC_CODE.test(code) || SIZE_CODE.test(code)) continue
    codes.add(code)
  }
  return codes
}

/** Brand + longest model code as spelled in the product title. Null if there is no model code. */
export function buildSearchQuery(name: string | undefined, brand?: string | null): { query: string; code: string } | null {
  if (!name?.trim()) return null
  const codes = [...extractModelCodes(name)].sort((a, b) => b.length - a.length || a.localeCompare(b))
  const code = codes[0]
  if (!code) return null
  const spelled = name.split(/[\s,;()[\]]+/).find((tok) => foldCode(tok) === code) ?? code
  const b = brand?.trim()
  const query = b && !foldCode(spelled).startsWith(foldCode(b)) ? `${b} ${spelled}` : spelled
  return { query, code }
}

export function resolveSearchConfig(cfg: RivalSearchConfig | undefined): {
  on: boolean
  ownDomains: string[]
  engines: string[]
  dailyCap: number
  perRun: number
  minGapS: number
  restHours: number
  dailyDefault: number
  restingEngines: Record<string, number>
  askedDay?: string
  askedCount: number
  lastAskedAt?: number
  lastRunAt?: number
  lastStatus?: RivalSearchConfig['lastStatus']
  lastStop?: RivalSearchConfig['lastStop']
} {
  const engines = (cfg?.engines ?? DEFAULT_SEARCH_CONFIG.engines).filter((e) => (SEARCH_ENGINES as readonly string[]).includes(e))
  const clamp = (v: unknown, def: number, min: number, max: number) =>
    typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.floor(v))) : def
  return {
    on: cfg?.on === true,
    ownDomains: normalizeDomains(cfg?.ownDomains),
    engines: engines.length ? [...new Set(engines)] : [...DEFAULT_SEARCH_CONFIG.engines],
    dailyCap: clamp(cfg?.dailyCap, DEFAULT_SEARCH_CONFIG.dailyCap, 1, 1000),
    perRun: clamp(cfg?.perRun, DEFAULT_SEARCH_CONFIG.perRun, 1, 30),
    minGapS: clamp(cfg?.minGapS, DEFAULT_SEARCH_CONFIG.minGapS, 5, 600),
    restHours: clamp(cfg?.restHours, DEFAULT_SEARCH_CONFIG.restHours, 1, 168),
    dailyDefault: clamp(cfg?.dailyDefault, DEFAULT_SEARCH_CONFIG.dailyDefault, 0, 200),
    restingEngines: cfg?.restingEngines ?? {},
    ...(cfg?.askedDay ? { askedDay: cfg.askedDay } : {}),
    askedCount: clamp(cfg?.askedCount, 0, 0, 10_000),
    ...(cfg?.lastAskedAt !== undefined ? { lastAskedAt: cfg.lastAskedAt } : {}),
    ...(cfg?.lastRunAt !== undefined ? { lastRunAt: cfg.lastRunAt } : {}),
    ...(cfg?.lastStatus ? { lastStatus: cfg.lastStatus } : {}),
    ...(cfg?.lastStop !== undefined ? { lastStop: cfg.lastStop } : {}),
  }
}

export interface FourNumbers {
  low: number | null
  mid: number | null
  high: number | null
  shops: number
  low5: number | null
  high5: number | null
  shops5: number
  low10: number | null
  high10: number | null
  shops10: number
}

const medianOf = (sorted: readonly number[]): number | null => {
  if (!sorted.length) return null
  const k = sorted.length
  return k % 2 ? sorted[(k - 1) / 2]! : Math.round((sorted[k / 2 - 1]! + sorted[k / 2]!) / 2)
}

/** Filters to counted results only (never own shop) and computes lowest, middle, highest, and shop count. */
export function fourNumbers(rows: readonly RivalSearchResult[], ownDomains: readonly string[] = []): FourNumbers {
  const counted = rows.filter((r) =>
    r.counted
    && r.reason !== 'shop_minh'
    && !isOwnShop(r.domain, ownDomains)
    && typeof r.price === 'number'
    && Number.isFinite(r.price)
    && r.price > 0)
  const sorted = counted.map((r) => Math.round(r.price!)).sort((a, b) => a - b)
  const g5 = counted.filter((r) => r.rank <= 5).map((r) => Math.round(r.price!))
  const g10 = counted.filter((r) => r.rank <= 10).map((r) => Math.round(r.price!))
  return {
    low: sorted[0] ?? null,
    mid: medianOf(sorted),
    high: sorted.at(-1) ?? null,
    shops: sorted.length,
    low5: g5.length ? Math.min(...g5) : null,
    high5: g5.length ? Math.max(...g5) : null,
    shops5: g5.length,
    low10: g10.length ? Math.min(...g10) : null,
    high10: g10.length ? Math.max(...g10) : null,
    shops10: g10.length,
  }
}

/** Lowest rank belonging to our own shop in an answered result set (`null` if not in top 10). */
export function ownSearchRank(rows: readonly RivalSearchResult[], ownDomains: readonly string[] = []): number | null {
  return rows
    .filter((r) => r.reason === 'shop_minh' || isOwnShop(r.domain, ownDomains))
    .reduce<number | null>((best, r) => (best === null || r.rank < best ? r.rank : best), null)
}

export type SearchPositionSide = 'above' | 'inside' | 'below'
export interface SearchPosition {
  comparedTo: 'top5' | 'top10' | null
  side: SearchPositionSide | null
  gapAmount: number | null
  gapPct: number | null
}

const pct1 = (x: number) => Math.round(x * 10) / 10

/** Compares our selling price to the top 5 when it counts a shop, else top 10. */
export function searchPosition(ourPrice: number | null | undefined, numbers: FourNumbers): SearchPosition {
  const cut = numbers.shops5 ? { comparedTo: 'top5' as const, low: numbers.low5!, high: numbers.high5! }
    : numbers.shops10 ? { comparedTo: 'top10' as const, low: numbers.low10!, high: numbers.high10! }
      : null
  if (!cut || !ourPrice || ourPrice <= 0) return { comparedTo: cut?.comparedTo ?? null, side: null, gapAmount: null, gapPct: null }
  if (ourPrice > cut.high) {
    return { comparedTo: cut.comparedTo, side: 'above', gapAmount: ourPrice - cut.high, gapPct: pct1(((ourPrice - cut.high) / cut.high) * 100) }
  }
  return {
    comparedTo: cut.comparedTo,
    side: ourPrice < cut.low ? 'below' : 'inside',
    gapAmount: ourPrice - cut.low,
    gapPct: pct1(((ourPrice - cut.low) / cut.low) * 100),
  }
}

// ------------------------------------------------------------------ access control (mirrors old compet roles)
const matchRoleName = (roleName: string, words: readonly string[]) => {
  const low = stripAccents(roleName.toLowerCase())
  return words.some((w) => low.includes(w))
}

const DEPUTY_WORDS = ['quan ly', 'pho ceo', 'deputy', 'manager']
const REVIEW_WORDS = ['san pham', 'product', 'marketing', 'noi dung', 'content']

function hasDeputyRole(here: World, me: Person): boolean {
  const ids = here.one('house', 'house')?.ownAi?.deputyRoles ?? []
  if ((me.roles ?? []).some((id) => ids.includes(id))) return true
  return (me.roles ?? []).some((id) => {
    const role = here.one('role', id)
    return !!role && matchRoleName(role.name, DEPUTY_WORDS)
  })
}

function hasReviewRole(here: World, me: Person): boolean {
  const contentIds = here.one('house', 'house')?.ownAi?.contentRoles ?? []
  if ((me.roles ?? []).some((id) => contentIds.includes(id))) return true
  return (me.roles ?? []).some((id) => {
    const role = here.one('role', id)
    return !!role && matchRoleName(role.name, REVIEW_WORDS)
  })
}

/** Every active non-guest, non-talent, non-agent staff member with product access may read the search board. */
export const canSeeSearch = (here: World, me: Person | undefined): boolean =>
  Boolean(me && works(me) && !me.agent && !me.talent && me.access !== 'guest') && mayRival(here, me, 'see')

/** Owner, deputy, product, and marketing may request a manual re-search (`dt_tk_xin` equivalent). */
export const canAskSearch = (here: World, me: Person | undefined): boolean =>
  canSeeSearch(here, me) && mayRival(here, me, 'edit') && (isOwner(me) || hasDeputyRole(here, me!) || hasReviewRole(here, me!))

/** Owner and deputy may mark daily key products and set the shop's own domain (`ROLE_COMPET_ADMIN`). */
export const canManageSearch = (here: World, me: Person | undefined): boolean =>
  canSeeSearch(here, me) && mayRival(here, me, 'keep') && (isOwner(me) || hasDeputyRole(here, me!))

/** Cost and margin beside competitor prices follow the app's single cost-visibility rule (e.g. owners and deputies with cost access). */
export const canSeeSearchCost = (here: World, me: Person | undefined): boolean =>
  canSeeSearch(here, me) && !noSupplierPrices(here, limitsOf(here, me))

export type SearchRowState = 'co_so' | 'khong_dem' | 'chua_tim' | 'khong_ma'
/** How far the search is with one product. Asked and nothing found is searched: only a product nobody asked for yet is `chua_tim`. */
export function searchStateOf(saved: RivalSearchRow | undefined, hasCode: boolean, shops: number): SearchRowState {
  if (shops > 0) return 'co_so'
  if (saved?.results?.length || saved?.lastOkAt || saved?.lastOutcome === 'rong' || saved?.lastOutcome === 'lac_de') return 'khong_dem'
  return hasCode ? 'chua_tim' : 'khong_ma'
}
export interface SearchBoardRow {
  thing: Thing
  row: Row
  table: Table
  code: string | null
  query: string | null
  key: boolean
  state: SearchRowState
  ownRank: number | null
  numbers: FourNumbers
  ourPrice: number | null
  position: SearchPosition
  ageMs: number | null
  lastOkAt: number | null
  lastOutcome: RivalSearchOutcome | null
  lastAskedAt: number | null
  asking: boolean
  results: RivalSearchResult[]
  /** Present ONLY when `canSeeSearchCost` is true; omitted (never null) for everyone else. */
  cost?: number
  marginPct?: number | null
  marginAtLowPct?: number | null
}

export interface SearchBoard {
  allowed: boolean
  canAsk: boolean
  canManage: boolean
  canSeeCost: boolean
  ownDomains: string[]
  items: SearchBoardRow[]
  counts: { ranked: number; above: number; inside: number; below: number; pending: number }
}

const ORDER_RANK: Record<string, number> = { above: 0, inside: 1, below: 2, co_so: 3, khong_dem: 4, chua_tim: 5, khong_ma: 6 }

const rowOrder = (a: SearchBoardRow): number => {
  const bucket = ORDER_RANK[a.position.side ?? a.state] ?? 6
  return bucket * 100_000 - (bucket === 0 ? Math.min(a.position.gapPct ?? 0, 99_999) : 0)
}

/** Builds the search board view from live workspace state. Never attaches cost/margin for anyone without cost right. */
export function buildSearchBoard(box: Box, things: readonly Thing[], me: Person | undefined, now = Date.now(), filter = 'all', words = ''): SearchBoard {
  const allowed = canSeeSearch(box, me)
  const house: House | undefined = box.one('house', 'house')
  const cfg = resolveSearchConfig(house?.rivalSearch)
  if (!allowed) {
    return { allowed: false, canAsk: false, canManage: false, canSeeCost: false, ownDomains: [], items: [], counts: { ranked: 0, above: 0, inside: 0, below: 0, pending: 0 } }
  }
  const canAsk = canAskSearch(box, me)
  const canManage = canManageSearch(box, me)
  const canSeeCost = canSeeSearchCost(box, me)
  const all: SearchBoardRow[] = []

  for (const thing of things) {
    const saved: RivalSearchRow | undefined = thing.row.rivalSearch
    const built = buildSearchQuery(thing.name, thing.brand)
    const results = (saved?.results ?? []).slice(0, 10)
    const numbers = fourNumbers(results, cfg.ownDomains)
    const ownRank = results.length ? ownSearchRank(results, cfg.ownDomains) : null
    const ourPrice = typeof thing.price === 'number' && thing.price > 0 ? thing.price : null
    const position = searchPosition(ourPrice, numbers)
    const state = searchStateOf(saved, !!built, numbers.shops)
    const lastOkAt = saved?.lastOkAt ?? null
    const entry: SearchBoardRow = {
      thing,
      row: thing.row,
      table: thing.table,
      code: saved?.code ?? built?.code ?? null,
      query: saved?.query ?? built?.query ?? null,
      key: Boolean(saved?.key),
      state,
      ownRank,
      numbers,
      ourPrice,
      position,
      ageMs: lastOkAt !== null ? Math.max(0, now - lastOkAt) : null,
      lastOkAt,
      lastOutcome: saved?.lastOutcome ?? null,
      lastAskedAt: saved?.lastAskedAt ?? null,
      asking: Boolean(saved?.ask),
      results,
    }
    if (canSeeCost) {
      const c = costFor(box, thing.table, thing.row)
      if (typeof c === 'number' && Number.isFinite(c) && c > 0) {
        entry.cost = c
        entry.marginPct = ourPrice ? Math.round(((ourPrice - c) / ourPrice) * 1000) / 10 : null
        entry.marginAtLowPct = numbers.low ? Math.round(((numbers.low - c) / numbers.low) * 1000) / 10 : null
      }
    }
    all.push(entry)
  }

  const counts = {
    ranked: all.filter((x) => x.ownRank !== null).length,
    above: all.filter((x) => x.position.side === 'above').length,
    inside: all.filter((x) => x.position.side === 'inside').length,
    below: all.filter((x) => x.position.side === 'below').length,
    pending: all.filter((x) => x.asking).length,
  }
  const needle = words.trim().toLowerCase()
  const filtered = all.filter((one) => {
    if (needle && !`${one.thing.name} ${one.thing.code} ${one.code ?? ''}`.toLowerCase().includes(needle)) return false
    if (filter === 'ranked') return one.ownRank !== null
    if (filter === 'above') return one.position.side === 'above'
    if (filter === 'key') return one.key
    return true
  }).sort((a, b) => rowOrder(a) - rowOrder(b) || a.thing.name.localeCompare(b.thing.name))

  return { allowed: true, canAsk, canManage, canSeeCost, ownDomains: cfg.ownDomains, items: filtered, counts }
}

/** Human age label ("12m", "4h", "3d") without external dependencies. */
export function ageWords(ageMs: number | null, lang: 'en' | 'vi'): string {
  if (ageMs === null) return lang === 'vi' ? 'Chưa có' : 'None yet'
  const mins = Math.floor(ageMs / 60_000)
  if (mins < 60) return lang === 'vi' ? `${Math.max(1, mins)} phút` : `${Math.max(1, mins)}m`
  const hours = Math.floor(mins / 60)
  if (hours < 48) return lang === 'vi' ? `${hours} giờ` : `${hours}h`
  const days = Math.floor(hours / 24)
  return lang === 'vi' ? `${days} ngày` : `${days}d`
}
