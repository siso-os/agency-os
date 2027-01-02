// origin: siso build. SSRF-safe, robots.txt-compliant, per-host rate-limited competitor price fetcher.
// Reuses Agency OS's server/reach.ts SSRF guard (DNS pinning, private IPv4/IPv6 BlockList, redirect checks, size caps).
import { NotThere, openReach, readAddress, type Reach } from '../../server/reach.ts'
import { extractCompetitorPrice, type ExtractedPrice, type PriceAnomaly } from './extract.ts'
import { evaluateCompetitorOffer, type EvaluatedOffer, type ReviewReason } from './match.ts'

export interface RobotsRule {
  allow: boolean
  pattern: string
}

export interface RobotsRules {
  rules: RobotsRule[]
  crawlDelaySeconds?: number
}

const BOT_UA_TOKEN = 'business-os'

function matchesAgent(agentLine: string, botToken: string): 'exact' | 'wildcard' | 'none' {
  const normalized = agentLine.trim().toLowerCase()
  if (!normalized) return 'none'
  if (normalized === '*') return 'wildcard'
  if (normalized === botToken.toLowerCase() || botToken.toLowerCase().startsWith(normalized)) return 'exact'
  return 'none'
}

/** Parse a robots.txt body per RFC 9309: exact User-agent groups take precedence over `*`. */
export function parseRobotsTxt(body: string, botToken = BOT_UA_TOKEN): RobotsRules {
  const exactRules: RobotsRule[] = []
  const wildRules: RobotsRule[] = []
  let exactDelay: number | undefined
  let wildDelay: number | undefined

  let groupMode: 'none' | 'exact' | 'wildcard' = 'none'
  let sawDirectiveInGroup = false

  for (const rawLine of body.split(/\r?\n/)) {
    const line = rawLine.replace(/#.*$/, '').trim()
    if (!line) {
      groupMode = 'none'
      sawDirectiveInGroup = false
      continue
    }
    const colon = line.indexOf(':')
    if (colon <= 0) continue
    const key = line.slice(0, colon).trim().toLowerCase()
    const val = line.slice(colon + 1).trim()

    if (key === 'user-agent') {
      if (sawDirectiveInGroup) {
        groupMode = 'none'
        sawDirectiveInGroup = false
      }
      const m = matchesAgent(val, botToken)
      if (m === 'exact') groupMode = 'exact'
      else if (m === 'wildcard' && groupMode !== 'exact') groupMode = 'wildcard'
      continue
    }

    sawDirectiveInGroup = true
    if (groupMode === 'none') continue

    if (key === 'disallow' || key === 'allow') {
      if (!val) continue
      const target = groupMode === 'exact' ? exactRules : wildRules
      target.push({ allow: key === 'allow', pattern: val })
    } else if (key === 'crawl-delay') {
      const sec = Number(val)
      if (Number.isFinite(sec) && sec > 0) {
        if (groupMode === 'exact') exactDelay = sec
        else wildDelay = sec
      }
    }
  }

  if (exactRules.length > 0 || exactDelay !== undefined) {
    return { rules: exactRules, ...(exactDelay !== undefined ? { crawlDelaySeconds: exactDelay } : {}) }
  }
  return { rules: wildRules, ...(wildDelay !== undefined ? { crawlDelaySeconds: wildDelay } : {}) }
}

function robotsPatternMatches(pattern: string, path: string): boolean {
  const anchoredEnd = pattern.endsWith('$')
  const raw = anchoredEnd ? pattern.slice(0, -1) : pattern
  const escaped = raw.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')
  const regex = new RegExp(`^${escaped}${anchoredEnd ? '$' : ''}`)
  return regex.test(path)
}

/** Evaluate whether a URL path (+ query) is allowed by parsed robots.txt rules (longest match wins; Allow wins ties). */
export function isAllowedByRobots(parsed: RobotsRules, pathWithQuery: string): boolean {
  const normalized = pathWithQuery.startsWith('/') ? pathWithQuery : `/${pathWithQuery}`
  let bestLen = -1
  let allowed = true
  for (const rule of parsed.rules) {
    if (!robotsPatternMatches(rule.pattern, normalized)) continue
    const len = rule.pattern.length
    if (len > bestLen || (len === bestLen && rule.allow)) {
      bestLen = len
      allowed = rule.allow
    }
  }
  return allowed
}

export interface RateLimiterOptions {
  /** Minimum milliseconds between requests to the same host (default: 1000ms). */
  minIntervalMs?: number
  /** Clock provider for deterministic testing. */
  now?: () => number
  /** Sleep provider for deterministic testing. */
  sleep?: (ms: number) => Promise<void>
}

export class HostRateLimiter {
  private readonly minIntervalMs: number
  private readonly now: () => number
  private readonly sleep: (ms: number) => Promise<void>
  private readonly lastByHost = new Map<string, number>()

  constructor(opts: RateLimiterOptions = {}) {
    this.minIntervalMs = opts.minIntervalMs ?? 1_000
    this.now = opts.now ?? (() => Date.now())
    this.sleep = opts.sleep ?? ((ms) => new Promise((done) => setTimeout(done, ms)))
  }

  /** Milliseconds remaining before the host may be queried again. */
  remainingMs(host: string, crawlDelaySeconds?: number): number {
    const key = host.toLowerCase()
    const last = this.lastByHost.get(key)
    if (last === undefined) return 0
    const required = Math.max(this.minIntervalMs, crawlDelaySeconds ? Math.round(crawlDelaySeconds * 1_000) : 0)
    const elapsed = this.now() - last
    return Math.max(0, required - elapsed)
  }

  /** Record a request immediately or reject if still within cooldown. */
  tryAcquire(host: string, crawlDelaySeconds?: number): { allowed: true } | { allowed: false; retryAfterMs: number } {
    const wait = this.remainingMs(host, crawlDelaySeconds)
    if (wait > 0) return { allowed: false, retryAfterMs: wait }
    this.lastByHost.set(host.toLowerCase(), this.now())
    return { allowed: true }
  }

  /** Wait until the host's rate-limit window clears, then record the request. */
  async acquire(host: string, crawlDelaySeconds?: number): Promise<number> {
    const wait = this.remainingMs(host, crawlDelaySeconds)
    if (wait > 0) await this.sleep(wait)
    this.lastByHost.set(host.toLowerCase(), this.now())
    return wait
  }
}

export type FetchFailureReason =
  | 'invalid_url'
  | 'ssrf_blocked'
  | 'robots_disallowed'
  | 'rate_limited'
  | 'timeout'
  | 'too_large'
  | 'fetch_failed'
  | 'no_price_found'

export type CompetitorFetchResult =
  | {
      ok: true
      url: string
      host: string
      extracted: ExtractedPrice
      anomaly: PriceAnomaly
      needsReview: boolean
      reasons: ReviewReason[]
      evaluated: EvaluatedOffer
      waitedMs: number
    }
  | {
      ok: false
      url: string
      reason: FetchFailureReason
      retryAfterMs?: number
      error?: string
    }

export interface CompetitorFetchOptions {
  /** SSRF-safe fetcher from `server/reach.ts` (defaults to `openReach()`). */
  reach?: Reach
  /** Require HTTPS for initial URL and every redirect hop. */
  sealed?: boolean
  /** Max response bytes for product pages (default: 2 MB). */
  maxBytes?: number
  /** Per-host rate limiter instance (reused across calls). */
  rateLimiter?: HostRateLimiter
  /** `'wait'` sleeps until window opens; `'reject'` immediately returns `rate_limited`. */
  rateLimitMode?: 'wait' | 'reject'
  /** Cache of parsed robots.txt rules keyed by origin (`https://shop.example`). */
  robotsCache?: Map<string, RobotsRules>
  /** Bot User-Agent token matched against robots.txt (default: `business-os`). */
  botToken?: string
  /** Optional variant ID or SKU to prefer in multi-variant structured payloads. */
  variantId?: string
  /** Fallback currency when the page omits a currency code. */
  defaultCurrency?: string
  /** Our SKU's reference price in minor units for spike checks. */
  referenceMinor?: number
  referenceCurrency?: string
  /** Previously observed price for this competitor listing in minor units. */
  lastSeenMinor?: number
  lastSeenCurrency?: string
  /** Override anomaly ratios (defaults: >3x jump, <0.2x drop). */
  maxJumpRatio?: number
  minDropRatio?: number
}

const DEFAULT_MAX_BYTES = 2_000_000
const ROBOTS_MAX_BYTES = 256_000

function mapReachError(err: unknown): FetchFailureReason {
  if (err instanceof NotThere) {
    if (err.why === 'inside') return 'ssrf_blocked'
    if (err.why === 'address') return 'invalid_url'
    if (err.why === 'slow') return 'timeout'
    if (err.why === 'large') return 'too_large'
    return 'fetch_failed'
  }
  return 'fetch_failed'
}

/**
 * Fetch, validate, and extract a competitor's product price.
 * Enforces SSRF protection via `server/reach.ts`, respects `robots.txt`, enforces per-host rate limits,
 * and flags anomalous price spikes (>3x or <0.2x) or low-confidence heuristic parses.
 */
export async function fetchCompetitorPrice(
  rawUrl: string,
  opts: CompetitorFetchOptions = {},
): Promise<CompetitorFetchResult> {
  const parsedUrl = readAddress(rawUrl)
  if (!parsedUrl || (opts.sealed && parsedUrl.protocol !== 'https:')) {
    return { ok: false, url: rawUrl, reason: 'invalid_url', error: 'Malformed or disallowed URL' }
  }

  const reach = opts.reach ?? openReach()
  const origin = parsedUrl.origin
  const host = parsedUrl.hostname.toLowerCase()
  const robotsCache = opts.robotsCache ?? new Map<string, RobotsRules>()

  // Step 1: Fetch & evaluate robots.txt through the same SSRF-guarded `reach`.
  let robotsRules = robotsCache.get(origin)
  if (!robotsRules) {
    try {
      const robotsRes = await reach(`${origin}/robots.txt`, ROBOTS_MAX_BYTES, { sealed: opts.sealed })
      const robotsText = new TextDecoder().decode(robotsRes.bytes)
      robotsRules = parseRobotsTxt(robotsText, opts.botToken ?? BOT_UA_TOKEN)
      robotsCache.set(origin, robotsRules)
    } catch (err) {
      if (err instanceof NotThere && (err.why === 'inside' || err.why === 'address')) {
        return { ok: false, url: parsedUrl.href, reason: mapReachError(err), error: err.message }
      }
      // Per RFC 9309, missing/404/unreachable robots.txt defaults to allow unless SSRF/address failed.
      robotsRules = { rules: [] }
      robotsCache.set(origin, robotsRules)
    }
  }

  const targetPath = `${parsedUrl.pathname}${parsedUrl.search}`
  if (!isAllowedByRobots(robotsRules, targetPath)) {
    return {
      ok: false,
      url: parsedUrl.href,
      reason: 'robots_disallowed',
      error: `Disallowed by ${origin}/robots.txt for path ${targetPath}`,
    }
  }

  // Step 2: Enforce per-host rate limit (incorporating Crawl-delay if declared).
  const limiter = opts.rateLimiter ?? new HostRateLimiter({ minIntervalMs: 0 })
  let waitedMs = 0
  if (opts.rateLimitMode === 'reject') {
    const attempt = limiter.tryAcquire(host, robotsRules.crawlDelaySeconds)
    if (!attempt.allowed) {
      return {
        ok: false,
        url: parsedUrl.href,
        reason: 'rate_limited',
        retryAfterMs: attempt.retryAfterMs,
        error: `Per-host rate limit active for ${host}`,
      }
    }
  } else {
    waitedMs = await limiter.acquire(host, robotsRules.crawlDelaySeconds)
  }

  // Step 3: Fetch product page through SSRF-guarded `reach`.
  let brought
  try {
    brought = await reach(parsedUrl.href, opts.maxBytes ?? DEFAULT_MAX_BYTES, { sealed: opts.sealed })
  } catch (err) {
    return {
      ok: false,
      url: parsedUrl.href,
      reason: mapReachError(err),
      error: err instanceof Error ? err.message : String(err),
    }
  }

  // Step 4: Multi-tier extraction & anomaly/confidence evaluation.
  const text = new TextDecoder().decode(brought.bytes)
  const extracted = extractCompetitorPrice({
    html: text,
    contentType: brought.type,
    url: brought.at,
    defaultCurrency: opts.defaultCurrency,
    variantId: opts.variantId,
  })

  if (!extracted) {
    return {
      ok: false,
      url: brought.at,
      reason: 'no_price_found',
      error: 'No price could be extracted from page',
    }
  }

  const evaluated = evaluateCompetitorOffer({
    extracted,
    referenceMinor: opts.referenceMinor,
    referenceCurrency: opts.referenceCurrency,
    lastSeenMinor: opts.lastSeenMinor,
    lastSeenCurrency: opts.lastSeenCurrency,
    maxJumpRatio: opts.maxJumpRatio,
    minDropRatio: opts.minDropRatio,
  })

  return {
    ok: true,
    url: brought.at,
    host,
    extracted,
    anomaly: evaluated.anomaly,
    needsReview: evaluated.needsReview,
    reasons: evaluated.reasons,
    evaluated,
    waitedMs,
  }
}
