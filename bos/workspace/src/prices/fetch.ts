// origin: ported from competitor price monitor rules (pure Node, zero browser/Playwright dependency).
// Daily rival price fetch: strictly opt-in (`house.rivalFetch.on === true`), read & show only (never edits selling prices).
// Safeguards: HTTPS port 443 only, no URL credentials, public unicast IP guard in every spelling + guarded DNS lookup (no rebinding),
// redirects NOT followed, RFC 9309 robots.txt, per-host serialized queue + >= 1 s delay (or Crawl-delay), 20 s deadline, 5 MB cap,
// text/json/xml/js content types only, challenge wall detection, extraction ladder (platform JSON -> Woo Store API -> JSON-LD -> meta),
// spike sanity flag (never drops, never changes our price). On failure `rival.seen` is left untouched and `rival.failed` keeps `lastOk`.
import { createHash } from 'node:crypto'
import { lookup as dnsLookup } from 'node:dns/promises'
import type { IncomingMessage } from 'node:http'
import { request as httpsRequest } from 'node:https'
import { isIP } from 'node:net'
import { minorDigits } from '@siso-blocks/bos'
import type { Box } from '../base/box.ts'
import type { Rival, RivalSeen } from '../base/model.ts'
import { thingOf } from '../goods/door.ts'
import { BEST_DAILY, bestSellers } from './best.ts'
import { observed } from './observe.ts'

export const USER_AGENT = 'PriceCheckBot/1.0'
export const MAX_BODY = 5 * 1024 * 1024
export const TIMEOUT_MS = 20_000
export const MAX_SHOPS_PARALLEL = 4
export const DEFAULT_MAX_PER_HOST = 200
export const DEFAULT_MIN_DELAY_MS = 1_000
export const RIVAL_FETCH_INTERVAL_MS = 86_400_000
export const OFFLINE_MIN = 5
export const OFFLINE_SHARE = 0.8
const KEPT_SEEN = 60

// ------------------------------------------------------------------ public IP guard (SSRF / DNS rebinding)
function v4Bytes(ip: string): number[] | null {
  if (isIP(ip) !== 4) return null
  return ip.split('.').map(Number)
}

/** 16 bytes of an IPv6 literal (`::` and trailing dotted IPv4 supported), or null. */
export function v6Bytes(ip: string): number[] | null {
  if (isIP(ip) !== 6) return null
  let s = ip.toLowerCase()
  const dot = /(\d+\.\d+\.\d+\.\d+)$/.exec(s)
  if (dot) {
    const b = v4Bytes(dot[1]!)
    if (!b) return null
    s = `${s.slice(0, -dot[1]!.length)}${(b[0]! * 256 + b[1]!).toString(16)}:${(b[2]! * 256 + b[3]!).toString(16)}`
  }
  const [head, rest] = s.includes('::') ? (s.split('::') as [string, string]) : [s, null]
  const groups = (x: string) => (x ? x.split(':').map((g) => parseInt(g, 16)) : [])
  const a = groups(head)
  const b = rest === null ? [] : groups(rest)
  const fill = 8 - a.length - b.length
  if (fill < 0 || (rest === null && fill !== 0)) return null
  const words = [...a, ...Array<number>(fill).fill(0), ...b]
  if (words.length !== 8 || words.some((w) => !Number.isInteger(w) || w < 0 || w > 0xffff)) return null
  return words.flatMap((w) => [w >> 8, w & 0xff])
}

function v4Public(b: number[]): boolean {
  const [a, c] = [b[0]!, b[1]!]
  if (a === 0 || a === 10 || a === 127 || a >= 224) return false
  if (a === 100 && c >= 64 && c <= 127) return false
  if (a === 169 && c === 254) return false
  if (a === 172 && c >= 16 && c <= 31) return false
  if (a === 192 && (c === 168 || c === 0)) return false
  if (a === 198 && (c === 18 || c === 19)) return false
  return true
}

const allZero = (b: number[], from: number, to: number) => b.slice(from, to).every((x) => x === 0)

function v6Public(b: number[]): boolean {
  const w0 = b[0]! * 256 + b[1]!
  const w1 = b[2]! * 256 + b[3]!
  if (allZero(b, 0, 10) && b[10] === 0xff && b[11] === 0xff) return v4Public(b.slice(12))
  if (w0 === 0x64 && w1 === 0xff9b && allZero(b, 4, 12)) return v4Public(b.slice(12))
  if ((b[0]! & 0xe0) !== 0x20) return false
  if (w0 === 0x2001 && w1 < 0x200) return false
  if (w0 === 0x2001 && w1 === 0x0db8) return false
  if (w0 === 0x3fff && w1 < 0x1000) return false
  if (w0 === 0x2002) return v4Public(b.slice(2, 6))
  return true
}

export function isPublicIp(ip: string): boolean {
  const b4 = v4Bytes(ip)
  if (b4) return v4Public(b4)
  const b6 = v6Bytes(ip)
  return b6 ? v6Public(b6) : false
}

export function hostIp(hostname: string): string | null {
  const h = hostname.replace(/^\[(.*)\]$/, '$1')
  return isIP(h) ? h : null
}

// ------------------------------------------------------------------ errors & types
export class UrlBlocked extends Error { constructor(m: string) { super(m); this.name = 'UrlBlocked' } }
export class RobotsDisallowed extends Error { constructor(m: string) { super(m); this.name = 'RobotsDisallowed' } }
export class FetchFailed extends Error { constructor(m: string) { super(m); this.name = 'FetchFailed' } }

export interface FetchResp {
  status: number
  url: string
  body: string
  challenge: boolean
  truncated: boolean
  location?: string
}

export interface Fetcher { get(url: string): Promise<FetchResp> }
export type RawGet = (url: string, signal?: AbortSignal) => Promise<FetchResp>
export type Resolve = (host: string) => Promise<{ address: string; family: number }>
type LookupCb = (err: NodeJS.ErrnoException | null, address: string | { address: string; family: number }[], family?: number) => void

export function checkUrl(url: string, port = '443'): URL {
  let u: URL
  try { u = new URL(url) } catch { throw new UrlBlocked('invalid_url') }
  if (u.protocol !== 'https:') throw new UrlBlocked('https_only')
  if (u.username || u.password) throw new UrlBlocked('credentials_forbidden')
  if ((u.port || '443') !== port) throw new UrlBlocked('port_forbidden')
  const ip = hostIp(u.hostname)
  if (ip !== null && !isPublicIp(ip)) throw new UrlBlocked('private_ip')
  return u
}

export function guardedLookup(resolve: Resolve = (host) => dnsLookup(host, { all: false })) {
  return (host: string, opts: { all?: boolean } | undefined, cb: LookupCb) => {
    const all = Boolean(opts?.all)
    resolve(host).then(({ address, family }) => {
      if (!isPublicIp(address)) cb(new UrlBlocked(`private_ip:${host}`) as NodeJS.ErrnoException, all ? [] : '', 4)
      else if (all) cb(null, [{ address, family }])
      else cb(null, address, family)
    }, (e: NodeJS.ErrnoException) => cb(e, all ? [] : '', 4))
  }
}

export const isReadableContentType = (contentType: string | undefined): boolean =>
  !contentType || /^\s*(text\/|application\/([\w.-]+\+)?(json|xml)\b|application\/(x-)?javascript\b)/i.test(contentType)

export function isChallenge(status: number, body: string, headers: Record<string, unknown> = {}): boolean {
  if ((status === 403 || status === 503 || status === 429) && /cf-chl|challenge-platform|captcha|just a moment/i.test(body)) return true
  return String(headers['cf-mitigated'] ?? '') === 'challenge'
}

export function onResponse(url: string, res: IncomingMessage, resolve: (r: FetchResp) => void, reject: (e: Error) => void) {
  if (!isReadableContentType(res.headers['content-type'])) {
    res.destroy()
    reject(new FetchFailed('not_text'))
    return
  }
  const chunks: Buffer[] = []
  let size = 0
  let truncated = false
  let ended = false
  res.on('data', (chunk: Buffer) => {
    if (truncated) return
    size += chunk.length
    if (size > MAX_BODY) {
      truncated = true
      chunks.push(chunk.subarray(0, chunk.length - (size - MAX_BODY)))
      res.destroy()
      return
    }
    chunks.push(chunk)
  })
  const done = () => {
    ended = true
    const body = Buffer.concat(chunks).toString('utf8')
    const status = res.statusCode ?? 0
    const location = status >= 300 && status < 400 && typeof res.headers.location === 'string' ? res.headers.location : undefined
    resolve({
      status,
      url,
      body,
      truncated,
      challenge: isChallenge(status, body, res.headers as Record<string, unknown>),
      ...(location ? { location } : {}),
    })
  }
  res.on('end', done)
  res.on('close', () => { if (truncated) done(); else if (!ended) reject(new FetchFailed('closed')) })
  res.on('error', (e) => (truncated ? done() : reject(new FetchFailed(e.name))))
}

export function createRawGet(opts: { resolve?: Resolve; port?: string } = {}): RawGet {
  return (url, signal) => new Promise((resolve, reject) => {
    const u = checkUrl(url, opts.port)
    signal?.throwIfAborted()
    const req = httpsRequest(u, {
      method: 'GET',
      headers: {
        'user-agent': USER_AGENT,
        accept: 'application/json, text/html;q=0.9, */*;q=0.5',
        'accept-encoding': 'identity',
      },
      timeout: TIMEOUT_MS,
      signal,
      lookup: guardedLookup(opts.resolve) as never,
    }, (res) => onResponse(url, res, resolve, reject))
    req.on('timeout', () => req.destroy(new FetchFailed('timeout')))
    req.on('error', (e) => reject(e instanceof UrlBlocked ? e : new FetchFailed(e.name)))
    req.end()
  })
}

export const rawHttpsGet: RawGet = createRawGet()

// ------------------------------------------------------------------ robots.txt (RFC 9309)
type RobotsRule = { allow: boolean; path: string }
export type Robots = { rules: RobotsRule[]; crawlDelay: number | null; sitemaps: string[] } | 'allow_all' | 'disallow_all'

export function parseRobots(text: string, agent = 'pricecheckbot'): Exclude<Robots, string> {
  const groups: { agents: string[]; rules: RobotsRule[]; delay: number | null }[] = []
  const sitemaps: string[] = []
  let cur: { agents: string[]; rules: RobotsRule[]; delay: number | null } | null = null
  let lastWasAgent = false
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/#.*$/, '').trim()
    const m = /^([A-Za-z-]+)\s*:\s*(.*)$/.exec(line)
    if (!m) continue
    const key = m[1]!.toLowerCase()
    const val = m[2]!.trim()
    if (key === 'user-agent') {
      if (!cur || !lastWasAgent) { cur = { agents: [], rules: [], delay: null }; groups.push(cur) }
      cur.agents.push(val.toLowerCase())
      lastWasAgent = true
      continue
    }
    lastWasAgent = false
    if (key === 'sitemap') { sitemaps.push(val); continue }
    if (!cur) continue
    if (key === 'allow' || key === 'disallow') { if (val || key === 'allow') cur.rules.push({ allow: key === 'allow', path: val }) }
    else if (key === 'crawl-delay') { const n = Number(val); if (Number.isFinite(n) && n >= 0) cur.delay = n }
  }
  const mine = groups.filter((g) => g.agents.some((a) => a !== '*' && agent.startsWith(a)))
  const use = mine.length ? mine : groups.filter((g) => g.agents.includes('*'))
  return { rules: use.flatMap((g) => g.rules), crawlDelay: use.find((g) => g.delay !== null)?.delay ?? null, sitemaps }
}

function ruleMatches(pattern: string, path: string): number {
  if (!pattern) return -1
  const anchored = pattern.endsWith('$')
  const body = anchored ? pattern.slice(0, -1) : pattern
  const re = new RegExp(`^${body.split('*').map((p) => p.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*')}${anchored ? '$' : ''}`)
  return re.test(path) ? pattern.length : -1
}

export function robotsAllows(robots: Robots, pathAndQuery: string): boolean {
  if (robots === 'allow_all') return true
  if (robots === 'disallow_all') return false
  if (pathAndQuery === '/robots.txt') return true
  let best = -1
  let allow = true
  for (const r of robots.rules) {
    const n = ruleMatches(r.path, pathAndQuery)
    if (n > best || (n === best && n >= 0 && r.allow)) { best = n; allow = r.allow }
  }
  return allow
}

// ------------------------------------------------------------------ PoliteFetcher + retryGet
export interface PoliteOptions {
  minDelayMs?: number
  now?: () => number
  sleep?: (ms: number) => Promise<void>
  signal?: AbortSignal
  deadlineMs?: number
  port?: string
}

export class PoliteFetcher implements Fetcher {
  private robots = new Map<string, Robots>()
  private last = new Map<string, number>()
  private chains = new Map<string, Promise<unknown>>()
  private readonly raw: RawGet
  private readonly minDelayMs: number
  private readonly now: () => number
  private readonly sleep: (ms: number) => Promise<void>
  private readonly signal: AbortSignal | undefined
  private readonly deadlineMs: number
  private readonly port: string
  readonly requests: string[] = []

  constructor(raw: RawGet, opt: PoliteOptions = {}) {
    this.raw = raw
    this.minDelayMs = Math.max(DEFAULT_MIN_DELAY_MS, opt.minDelayMs ?? DEFAULT_MIN_DELAY_MS)
    this.now = opt.now ?? (() => Date.now())
    this.sleep = opt.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)))
    this.signal = opt.signal
    this.deadlineMs = opt.deadlineMs ?? TIMEOUT_MS
    this.port = opt.port ?? '443'
  }

  delayFor(host: string): number {
    const r = this.robots.get(host)
    const crawlMs = r && typeof r === 'object' ? (r.crawlDelay ?? 0) * 1000 : 0
    return Math.max(this.minDelayMs, crawlMs)
  }

  private async wait(host: string) {
    const last = this.last.get(host)
    if (last !== undefined) {
      const left = last + this.delayFor(host) - this.now()
      if (left > 0) await this.sleep(left)
    }
    this.last.set(host, this.now())
  }

  private serialize<T>(host: string, fn: () => Promise<T>): Promise<T> {
    const prev = this.chains.get(host) ?? Promise.resolve()
    const next = prev.catch(() => undefined).then(fn)
    this.chains.set(host, next)
    return next
  }

  private async send(url: string): Promise<FetchResp> {
    const host = new URL(url).host
    await this.wait(host)
    this.signal?.throwIfAborted()
    this.requests.push(url)
    const sig = AbortSignal.any([AbortSignal.timeout(this.deadlineMs), ...(this.signal ? [this.signal] : [])])
    let stop = () => undefined as void
    const cut = new Promise<never>((_, reject) => {
      stop = () => reject(new FetchFailed(this.signal?.aborted ? 'aborted' : 'deadline'))
      sig.addEventListener('abort', stop, { once: true })
    })
    try { return await Promise.race([this.raw(url, sig), cut]) } finally { sig.removeEventListener('abort', stop) }
  }

  async rulesFor(origin: string): Promise<Robots> {
    const host = new URL(origin).host
    const have = this.robots.get(host)
    if (have) return have
    let robots: Robots
    try {
      const r = await this.send(`${new URL(origin).origin}/robots.txt`)
      if (r.status >= 200 && r.status < 300) robots = parseRobots(r.body)
      else if (r.status === 429 || r.status === 408) throw new FetchFailed('robots_transient')
      else if (r.status >= 400 && r.status < 500) robots = 'allow_all'
      else robots = 'disallow_all'
    } catch {
      throw new FetchFailed('robots_unreachable')
    }
    this.robots.set(host, robots)
    return robots
  }

  async get(url: string): Promise<FetchResp> {
    const u = checkUrl(url, this.port)
    return this.serialize(u.host, async () => {
      const robots = await this.rulesFor(u.origin)
      if (!robotsAllows(robots, `${u.pathname}${u.search}`)) throw new RobotsDisallowed('robots_disallowed')
      try {
        return await this.send(url)
      } catch (e) {
        if (e instanceof UrlBlocked || e instanceof RobotsDisallowed) throw new FetchFailed(e.message)
        throw e instanceof FetchFailed ? e : new FetchFailed((e as Error).name)
      }
    })
  }
}

const TRANSIENT_STATUS = new Set([408, 429, 500, 502, 503, 504])

/** Retry transient status codes / fetch errors up to 3 times with exponential backoff (1s, 2s, 4s). */
export function withRetry(fetcher: Fetcher, sleep: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)), maxRetries = 3): Fetcher {
  return {
    async get(url: string): Promise<FetchResp> {
      let attempt = 0
      while (true) {
        try {
          const resp = await fetcher.get(url)
          if (TRANSIENT_STATUS.has(resp.status) && !resp.challenge && attempt < maxRetries) {
            await sleep(1_000 * (2 ** attempt))
            attempt++
            continue
          }
          return resp
        } catch (e) {
          if (e instanceof FetchFailed && attempt < maxRetries) {
            await sleep(1_000 * (2 ** attempt))
            attempt++
            continue
          }
          throw e
        }
      }
    },
  }
}

// ------------------------------------------------------------------ VND parser (exact rule port)
export const VND_MIN = 1_000
export const VND_MAX = 10_000_000_000
const VND_MAX_LEN = 500
const inVndRange = (v: number) => Number.isFinite(v) && v >= VND_MIN && v <= VND_MAX
type ParsedNum = { int: number; float: number; grouped: boolean }

function readVndNumber(tok: string): ParsedNum | null {
  const digits = tok.replace(/[^\d]/g, '')
  if (digits.length > 13) return null
  if (/[\u00a0\u202f\u2009 ]/.test(tok)) {
    const groups = tok.split(/[\u00a0\u202f\u2009 ]/)
    if (/[.,]/.test(tok)) return null
    if (!(groups[0]!.length >= 1 && groups[0]!.length <= 3) || groups.slice(1).some((g) => g.length !== 3)) return null
    const v = Number(groups.join(''))
    return { int: v, float: v, grouped: true }
  }
  const seps = tok.match(/[.,]/g) ?? []
  if (seps.length === 0) {
    const v = Number(tok)
    return { int: v, float: v, grouped: false }
  }
  const groups = tok.split(/[.,]/)
  const last = groups.at(-1)!
  const lastSep = seps.at(-1)!
  const isThousands = (gs: string[], sepKinds: string[]) =>
    new Set(sepKinds).size === 1 && gs[0]!.length >= 1 && gs[0]!.length <= 3 && gs.slice(1).every((g) => g.length === 3)
  if (isThousands(groups, seps)) {
    const v = Number(groups.join(''))
    return { int: v, float: v, grouped: true }
  }
  if (last.length >= 1 && last.length <= 2) {
    const rest = groups.slice(0, -1)
    const restSeps = seps.slice(0, -1)
    if (restSeps.includes(lastSep)) return null
    let intPart: number
    let grouped = false
    if (restSeps.length === 0) intPart = Number(rest[0])
    else if (isThousands(rest, restSeps)) { intPart = Number(rest.join('')); grouped = true } else return null
    return { int: intPart, float: intPart + Number(`0.${last}`), grouped }
  }
  return null
}

const LETTER = /\p{L}/u
const CURRENCY_AFTER = /^\s*(₫|vnđ|vnd|đồng|đ(?!iểm|iem|ơn))/iu
const CURRENCY_BEFORE = /(₫|vnđ|vnd)\s*$/iu
const FOREIGN_AFTER = /^\s*(\$|usd\b|€|eur\b)/iu
const FOREIGN_BEFORE = /(\$|usd|€|eur)\s*$/iu

export function parseVnd(input: unknown): number | null {
  if (typeof input === 'boolean' || input === null || input === undefined) return null
  if (typeof input === 'number') {
    if (!Number.isFinite(input)) return null
    const v = Math.round(input)
    return inVndRange(v) ? v : null
  }
  if (typeof input !== 'string') return null
  const text = input.slice(0, VND_MAX_LEN)
  const cands: { value: number; rank: 0 | 1 | 2; grouped: boolean }[] = []
  const re = /\d{1,3}(?: \d{3})+(?=\s*(?:₫|đ|vnđ|vnd|đồng))|\d+(?:[.,\u00a0\u202f\u2009]\d+)*/giu
  let m: RegExpExecArray | null
  while ((m = re.exec(text)) !== null) {
    const tok = m[0]
    const start = m.index
    const end = start + tok.length
    const before = text.slice(Math.max(0, start - 6), start)
    if (/[.,]$/.test(before)) continue
    if (FOREIGN_BEFORE.test(before)) continue
    const num = readVndNumber(tok)
    if (!num) continue
    let after = text.slice(end)
    if (LETTER.test(before.slice(-1)) && !CURRENCY_BEFORE.test(before) && !CURRENCY_AFTER.test(after)) continue
    if (/^\s*(điểm|diem|đơn|don\b)/iu.test(after)) continue
    if (/^\s*%/.test(after)) continue
    if (FOREIGN_AFTER.test(after)) continue
    if (/^[eE]\d/.test(after)) continue
    let value: number
    let rank: 0 | 1 | 2 = 2
    const tr = /^\s*(tr|triệu|trieu)(?!\p{L})/iu.exec(after)
    const k = /^\s*(k|nghìn|ngàn|nghin|ngan)(?!\p{L})/iu.exec(after)
    if (tr) {
      value = Math.round(num.float * 1_000_000)
      after = after.slice(tr[0].length)
      const tail = /^\s*(\d{1,3})(?![\d.,])(\s*(k|nghìn|ngàn|nghin|ngan)(?!\p{L}))?/iu.exec(after)
      if (tail && num.float === Math.trunc(num.float)) {
        value += tail[2] ? Number(tail[1]) * 1000 : Number(tail[1]!.padEnd(3, '0')) * 1000
        after = after.slice(tail[0].length)
        re.lastIndex = end + (text.slice(end).length - after.length)
      }
      rank = 1
    } else if (k) {
      value = Math.round(num.float * 1000)
      after = after.slice(k[0].length)
      rank = 1
    } else {
      value = num.int
    }
    if (CURRENCY_AFTER.test(after) || CURRENCY_BEFORE.test(before)) rank = 0
    if (!inVndRange(value)) continue
    cands.push({ value, rank, grouped: num.grouped || rank < 2 })
  }
  if (cands.length === 0) return null
  const best = Math.min(...cands.map((c) => c.rank))
  if (best < 2) return cands.find((c) => c.rank === best)!.value
  const grouped = cands.find((c) => c.grouped)
  if (grouped) return grouped.value
  const vals = new Set(cands.map((c) => c.value))
  return vals.size === 1 ? cands[0]!.value : null
}

// ------------------------------------------------------------------ extraction ladder (rungs 1-3 + sanity)
export interface ExtractedVariant {
  ref: string
  title: string | null
  sku: string | null
  price: number | null
  compareAt: number | null
  available: boolean | null
}

export interface Extracted {
  url: string
  price: number | null
  compareAt: number | null
  available: boolean | null
  method: string
  confidence: 'high' | 'low'
  flags: string[]
  variantRef: string | null
  variants: ExtractedVariant[]
  title: string | null
  evidence: string | null
  attempts: string[]
  ma?: string[]
}

const blank = (url: string): Extracted => ({
  url, price: null, compareAt: null, available: null, method: 'none', confidence: 'high',
  flags: [], variantRef: null, variants: [], title: null, evidence: null, attempts: [],
})

export const evidenceRef = (url: string, body: string) =>
  `sha256:${createHash('sha256').update(`URL: ${url}\n\n${body}`).digest('hex')}`

export function minorToVnd(v: unknown, mu = 2): number | null {
  if (v === null || v === undefined || v === '') return null
  const n = Math.round(Number(v) / 10 ** mu)
  return Number.isFinite(n) && n > 0 ? n : null
}

export function shopifyJsUrl(url: string): string | null {
  const u = new URL(url)
  if (!u.pathname.includes('/products/')) return null
  return `${u.origin}${u.pathname.replace(/\/+$/, '')}.js`
}

function wooSlug(url: string): string {
  const parts = new URL(url).pathname.split('/').filter(Boolean)
  try { return decodeURIComponent(parts.at(-1) ?? '') } catch { return parts.at(-1) ?? '' }
}

function applyVariant(res: Extracted, v: ExtractedVariant) {
  res.price = v.price
  res.compareAt = v.compareAt
  res.available = v.available
  res.variantRef = v.ref
}

export function selectVariant(res: Extracted, ref: string | null): void {
  if (res.variants.length === 0) return
  if (res.variants.length === 1) {
    const v = res.variants[0]!
    if (ref && v.ref !== ref && v.sku !== ref && v.title !== ref) { res.flags.push('variant_changed'); res.confidence = 'low' }
    return
  }
  if (ref) {
    const v = res.variants.find((x) => x.ref === ref || x.sku === ref || x.title === ref)
    if (v && v.price !== null) { applyVariant(res, v); return }
    res.price = null
    res.flags.push(v ? 'variant_price_unknown' : 'variant_not_found')
    return
  }
  if (res.price !== null) return
  const priced = res.variants.filter((v) => v.price !== null)
  if (priced.length && new Set(priced.map((v) => v.price)).size === 1) { applyVariant(res, priced[0]!); res.variantRef = null; return }
  res.flags.push('variant_unresolved')
  res.confidence = 'low'
}

export function parseShopifyJs(url: string, data: unknown): Extracted {
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new TypeError('shopify .js: not an object')
  const d = data as Record<string, unknown>
  const res = blank(url)
  res.method = 'platform_json'
  res.title = typeof d.title === 'string' ? d.title : null
  const vs = Array.isArray(d.variants) ? (d.variants as Record<string, unknown>[]) : []
  res.variants = vs.map((v) => {
    const price = minorToVnd(v.price)
    let compareAt = minorToVnd(v.compare_at_price)
    if (compareAt !== null && (price === null || compareAt <= price)) compareAt = null
    return {
      ref: String(v.id),
      title: (v.title ?? v.public_title ?? null) as string | null,
      sku: (v.sku ?? null) as string | null,
      price,
      compareAt,
      available: v.available === undefined ? null : Boolean(v.available),
    }
  })
  if (res.variants.length === 1) applyVariant(res, res.variants[0]!)
  else if (res.variants.length > 1) res.available = res.variants.some((v) => v.available)
  return res
}

export function parseWooProduct(url: string, item: unknown): Extracted {
  if (!item || typeof item !== 'object') throw new TypeError('woo: not an object')
  const d = item as Record<string, unknown>
  const res = blank(url)
  res.method = 'woo_store_api'
  res.title = typeof d.name === 'string' ? d.name : null
  const p = (d.prices && typeof d.prices === 'object' ? d.prices : {}) as Record<string, unknown>
  const mu = Number(p.currency_minor_unit ?? 0)
  if (!Number.isInteger(mu) || mu < 0 || mu > 4) throw new RangeError('woo: currency_minor_unit')
  if (p.currency_code && p.currency_code !== 'VND') { res.flags.push('non_vnd_currency'); return res }
  res.price = minorToVnd(p.price, mu)
  const regular = minorToVnd(p.regular_price, mu)
  res.compareAt = regular !== null && res.price !== null && regular > res.price ? regular : null
  res.available = d.is_in_stock === undefined ? null : Boolean(d.is_in_stock)
  if (Array.isArray(d.variations) && d.variations.length) {
    res.variants = (d.variations as Record<string, unknown>[]).map((v) => ({
      ref: String(v.id),
      title: Array.isArray(v.attributes) ? (v.attributes as Record<string, unknown>[]).map((a) => String(a.value ?? '')).join(' / ') : null,
      sku: null, price: null, compareAt: null, available: null,
    }))
  }
  const range = p.price_range as Record<string, unknown> | undefined
  if (range && range.min_amount !== range.max_amount) {
    res.price = minorToVnd(range.min_amount, mu)
    res.flags.push('variant_price_range')
    res.confidence = 'low'
  }
  return res
}

function sameUrl(a: string, b: string): boolean {
  try {
    const x = new URL(a, b), y = new URL(b)
    return x.host === y.host && x.pathname.replace(/\/+$/, '') === y.pathname.replace(/\/+$/, '')
  } catch { return false }
}

function jsonLdBlocks(html: string): unknown[] {
  const out: unknown[] = []
  for (const m of html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try { out.push(JSON.parse(m[1]!.trim())) } catch { /* ignore broken JSON-LD */ }
  }
  return out
}

function collectProducts(node: unknown, acc: Record<string, unknown>[] = []): Record<string, unknown>[] {
  if (Array.isArray(node)) node.forEach((n) => collectProducts(n, acc))
  else if (node && typeof node === 'object') {
    const o = node as Record<string, unknown>
    const t = o['@type']
    if (t === 'Product' || (Array.isArray(t) && t.includes('Product'))) acc.push(o)
    if (o['@graph']) collectProducts(o['@graph'], acc)
  }
  return acc
}

export function fromJsonLd(url: string, html: string): Extracted | null {
  const prods = collectProducts(jsonLdBlocks(html))
  if (!prods.length) return null
  const main = prods.find((p) => typeof p.url === 'string' && sameUrl(p.url, url)) ?? prods[0]!
  const res = blank(url)
  res.method = 'jsonld'
  res.title = typeof main.name === 'string' ? main.name : null
  const ma = [...new Set([
    main.sku, main.mpn, main.gtin, main.gtin13, main.gtin12, main.gtin8,
    ...(([] as unknown[]).concat(main.offers ?? []).flatMap((o) => o && typeof o === 'object' ? [(o as Record<string, unknown>).sku] : [])),
  ].filter((x): x is string => typeof x === 'string' && x.trim().length > 0).map((x) => x.trim()))]
  if (ma.length) res.ma = ma
  if (prods.length > 1 && !prods.some((p) => typeof p.url === 'string' && sameUrl(p.url, url))) {
    res.flags.push('ambiguous_product'); res.confidence = 'low'
  }
  const offers = ([] as unknown[]).concat(main.offers ?? [])
  const flat = offers.flatMap((o) => {
    const obj = o && typeof o === 'object' ? (o as Record<string, unknown>) : undefined
    if (!obj) return []
    if (obj['@type'] === 'AggregateOffer') return [obj]
    if (obj.offers) return ([] as unknown[]).concat(obj.offers).filter((x): x is Record<string, unknown> => !!x && typeof x === 'object')
    return [obj]
  })
  const priced: { price: number; available: boolean | null; sku: string | null }[] = []
  for (const o of flat) {
    if (o.priceCurrency && String(o.priceCurrency).toUpperCase() !== 'VND') { res.flags.push('non_vnd_currency'); continue }
    if (o['@type'] === 'AggregateOffer') {
      const lo = parseVnd(o.lowPrice ?? o.price)
      if (lo !== null) priced.push({ price: lo, available: null, sku: null })
      if (o.lowPrice !== undefined && o.highPrice !== undefined && o.lowPrice !== o.highPrice) {
        res.flags.push('variant_price_range'); res.confidence = 'low'
      }
      continue
    }
    const pr = parseVnd(typeof o.price === 'number' ? o.price : String(o.price ?? ''))
    if (pr === null) continue
    const av = typeof o.availability === 'string' ? /InStock|PreOrder/i.test(o.availability) : null
    priced.push({ price: pr, available: av, sku: typeof o.sku === 'string' ? o.sku : null })
  }
  if (!priced.length) return res.flags.length ? res : null
  res.variants = priced.length > 1
    ? priced.map((p, i) => ({ ref: String(p.sku ?? i), title: null, sku: p.sku, price: p.price, compareAt: null, available: p.available }))
    : []
  if (priced.length === 1 || new Set(priced.map((p) => p.price)).size === 1) {
    res.price = priced[0]!.price
    res.available = priced[0]!.available
  }
  return res
}

export function fromMeta(url: string, html: string): Extracted | null {
  const meta = (prop: string) =>
    new RegExp(`<meta[^>]+(?:property|name|itemprop)=["']${prop}["'][^>]*content=["']([^"']*)["']`, 'i').exec(html)?.[1]
    ?? new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]*(?:property|name|itemprop)=["']${prop}["']`, 'i').exec(html)?.[1]
  const raw = meta('product:price:amount') ?? meta('og:price:amount') ?? meta('price')
  if (!raw) return null
  const cur = meta('product:price:currency') ?? meta('og:price:currency')
  const res = blank(url)
  res.method = 'meta'
  res.title = meta('og:title') ?? null
  if (cur && cur.toUpperCase() !== 'VND') { res.flags.push('non_vnd_currency'); return res }
  res.price = parseVnd(raw)
  return res.price === null ? null : res
}

export const SPIKE_VS_PREVIOUS = 0.5
export const SPIKE_VS_MINE = 3.0

/** Flag suspicious spikes (never drops, never changes our selling price). */
export function sanity(res: Extracted, previous: number | null, mine: number | null): void {
  if (res.price === null) return
  let spike = false
  if (previous && Math.abs(res.price - previous) / previous > SPIKE_VS_PREVIOUS) spike = true
  if (mine && (res.price / mine > SPIKE_VS_MINE || res.price / mine < 1 / SPIKE_VS_MINE)) spike = true
  if (spike && !res.flags.includes('price_spike')) { res.flags.push('price_spike'); res.confidence = 'low' }
}

async function getJson(f: Fetcher, url: string): Promise<{ resp: FetchResp; data: unknown } | null> {
  const resp = await f.get(url)
  if (resp.status !== 200 || resp.challenge) return null
  try { return { resp, data: JSON.parse(resp.body) } } catch { return null }
}

async function tryRung1(f: Fetcher, url: string, platform: string | null, attempts: string[]): Promise<Extracted | null> {
  const tries: [string, () => Promise<Extracted | null>][] = []
  if (!platform || ['haravan', 'shopify', 'unknown'].includes(platform)) {
    tries.push(['platform_json', async () => {
      const js = shopifyJsUrl(url)
      if (!js) return null
      const r = await getJson(f, js)
      if (!r) return null
      const res = parseShopifyJs(url, r.data)
      res.evidence = evidenceRef(js, r.resp.body)
      return res
    }])
  }
  if (!platform || ['woocommerce', 'unknown'].includes(platform)) {
    tries.push(['woo_store_api', async () => {
      const api = `${new URL(url).origin}/wp-json/wc/store/v1/products?slug=${encodeURIComponent(wooSlug(url))}`
      const r = await getJson(f, api)
      if (!r || !Array.isArray(r.data) || !r.data.length) return null
      const res = parseWooProduct(url, r.data[0])
      res.evidence = evidenceRef(api, r.resp.body)
      return res
    }])
  }
  for (const [name, fn] of tries) {
    try {
      const res = await fn()
      if (res && (res.price !== null || res.variants.length)) { attempts.push(`${name}: ok`); return res }
      attempts.push(`${name}: none`)
    } catch (e) {
      if (e instanceof RobotsDisallowed) attempts.push(`${name}: robots`)
      else if (e instanceof FetchFailed) attempts.push(`${name}: fetch_error`)
      else attempts.push(`${name}: bad_json`)
    }
  }
  return null
}

export interface ExtractOptions {
  platform?: string | null
  variantRef?: string | null
  myPrice?: number | null
  previousPrice?: number | null
}

/** Extraction ladder (rungs 1-3). Never throws for a site error; flags say why. */
export async function extractPrice(f: Fetcher, url: string, opt: ExtractOptions = {}): Promise<Extracted> {
  const attempts: string[] = []
  let res = await tryRung1(f, url, opt.platform ?? null, attempts)
  if (!res) {
    let page: FetchResp
    try {
      page = await f.get(url)
    } catch (e) {
      const r = blank(url)
      r.flags.push(e instanceof UrlBlocked ? 'blocked_url' : e instanceof RobotsDisallowed ? 'robots_disallowed' : 'fetch_error')
      r.attempts = attempts
      return r
    }
    if (page.challenge) {
      const r = blank(url)
      r.flags.push('blocked')
      r.evidence = evidenceRef(page.url, page.body)
      r.attempts = attempts
      return r
    }
    if (page.status !== 200) {
      const r = blank(url)
      r.flags.push(page.status === 404 ? 'not_found' : 'http_error')
      r.attempts = attempts
      return r
    }
    res = fromJsonLd(url, page.body)
    attempts.push(`jsonld: ${res ? 'ok' : 'none'}`)
    if (!res || res.price === null) {
      const meta = fromMeta(url, page.body)
      attempts.push(`meta: ${meta ? 'ok' : 'none'}`)
      if (meta && meta.price !== null) {
        res = meta
        if (opt.variantRef) { res.flags.push('variant_unverified'); res.confidence = 'low' }
      }
    }
    if (!res) res = blank(url)
    res.evidence = evidenceRef(page.url, page.body)
    if (page.truncated) res.flags.push('body_truncated')
  }
  if (res.price !== null || res.variants.length) {
    selectVariant(res, opt.variantRef ?? null)
    if ((res.method === 'meta' || res.method === 'jsonld') && opt.variantRef && res.variantRef === null && !res.flags.includes('variant_unverified')) {
      res.flags.push('variant_unverified'); res.confidence = 'low'
    }
    sanity(res, opt.previousPrice ?? null, opt.myPrice ?? null)
  }
  res.attempts = attempts
  return res
}

// ------------------------------------------------------------------ scheduled daily run
const CADENCE_MS: Record<NonNullable<Rival['tier']>, number> = {
  daily: 20 * 3_600_000,
  weekly: 6.5 * 86_400_000,
  monthly: 29 * 86_400_000,
}
const FAIL_CODES = new Set(['blocked_url', 'robots_disallowed', 'blocked', 'not_found', 'http_error', 'fetch_error'])

export interface RunRivalFetchOptions {
  fetcher?: Fetcher
  raw?: RawGet
  now?: () => number
  sleep?: (ms: number) => Promise<void>
  signal?: AbortSignal
  force?: boolean
  port?: string
  /** Optional turn wrapper (e.g. server `inTurn`) so patches run inside the lock while network I/O stays outside. */
  write?: (fn: () => void) => Promise<void>
}

export interface RivalFetchSummary {
  ran: boolean
  reason?: 'off' | 'empty'
  checked: number
  ok: number
  failed: number
  status?: 'ok' | 'partial' | 'failed'
}

/** Run one polite fetch pass across active rivals. Returns immediately when `house.rivalFetch.on !== true`. Never changes selling prices. */
export async function runRivalFetch(box: Box, opts: RunRivalFetchOptions = {}): Promise<RivalFetchSummary> {
  const house = box.one('house', 'house')
  const cfg = house?.rivalFetch
  if (!cfg || cfg.on !== true) return { ran: false, reason: 'off', checked: 0, ok: 0, failed: 0 }

  const nowFn = opts.now ?? (() => Date.now())
  const now = nowFn()
  const maxPerHost = Math.max(1, Math.min(1000, Math.floor(cfg.maxPerHost ?? DEFAULT_MAX_PER_HOST)))
  const minDelayMs = Math.max(DEFAULT_MIN_DELAY_MS, Math.floor(cfg.minDelayMs ?? DEFAULT_MIN_DELAY_MS))
  const byActor = house.me || box.me

  // What sells best is read every day whatever its own round is, and first, so the limit per shop never leaves it out. The rest: its own round, or the weekly one.
  const best = new Map(bestSellers(box, BEST_DAILY, now).map((id, n) => [id, n]))
  const roundOf = (r: Rival) => (best.has(r.row) ? 'daily' : r.tier ?? 'weekly')
  const lastTryOf = (r: Rival) => Math.max(r.seen.at(-1)?.at ?? 0, r.failed?.at ?? 0)
  const due = box.all('rival').filter((r) => {
    if (!r.url || r.said?.same === false || (r.needsReview && !r.said)) return false
    const row = box.one('row', r.row)
    if (!row || row.bin) return false
    if (opts.force) return true
    return now - lastTryOf(r) >= CADENCE_MS[roundOf(r)]
  }).sort((a, b) => (best.get(a.row) ?? BEST_DAILY) - (best.get(b.row) ?? BEST_DAILY) || Number(b.tier === 'daily') - Number(a.tier === 'daily') || lastTryOf(a) - lastTryOf(b))
  if (!due.length) return { ran: false, reason: 'empty', checked: 0, ok: 0, failed: 0 }

  const byHost = new Map<string, Rival[]>()
  const badUrl: Rival[] = []
  for (const r of due) {
    try {
      const u = checkUrl(r.url!, opts.port ?? '443')
      const list = byHost.get(u.hostname.toLowerCase()) ?? []
      if (list.length < maxPerHost) list.push(r)
      byHost.set(u.hostname.toLowerCase(), list)
    } catch {
      badUrl.push(r)
    }
  }

  const baseFetcher = opts.fetcher ?? withRetry(new PoliteFetcher(opts.raw ?? rawHttpsGet, { minDelayMs, now: nowFn, sleep: opts.sleep, signal: opts.signal, port: opts.port }), opts.sleep)

  const commit = opts.write ?? (async (fn: () => void) => { fn() })
  let okCount = 0
  let failCount = 0
  let fetchErrorCount = 0

  const markFailed = async (rival: Rival, reason: string) => {
    await commit(() => {
      const live = box.one('rival', rival.id)
      if (!live) return
      const lastOk = live.failed?.lastOk ?? live.seen.at(-1)?.at
      const next: Rival = { ...live, failed: { at: nowFn(), reason, ...(lastOk !== undefined ? { lastOk } : {}) } }
      box.patch('rival', rival.id, { failed: next.failed })
      failCount++
    })
  }

  for (const rival of badUrl) await markFailed(rival, 'blocked_url')

  const hosts = [...byHost.values()]
  let cursor = 0
  const worker = async () => {
    while (cursor < hosts.length && !opts.signal?.aborted) {
      const list = hosts[cursor++]!
      for (const rival of list) {
        if (opts.signal?.aborted) break
        const row = box.one('row', rival.row)
        const table = row && box.one('table', row.table)
        const thing = row && table ? thingOf(box, house, table, row) : undefined
        const previousPrice = rival.seen.at(-1)?.cents ?? null
        const myPrice = thing?.price ?? null
        const extracted = await extractPrice(baseFetcher, rival.url!, {
          platform: null,
          variantRef: rival.variant ?? null,
          myPrice,
          previousPrice,
        })
        const failFlag = extracted.flags.find((f) => FAIL_CODES.has(f))
        if (failFlag) {
          if (failFlag === 'fetch_error') fetchErrorCount++
          await markFailed(rival, failFlag)
          continue
        }
        const at = nowFn()
        if (extracted.price !== null) {
          await commit(() => {
            const live = box.one('rival', rival.id)
            if (!live) return
            const currency = thing?.currency ?? house.currency ?? 'VND'
            const scale = 10 ** minorDigits(currency)
            const seen: RivalSeen = { cents: Math.round(extracted.price! * scale), currency, at, by: byActor }
            const nextSeen = [...live.seen, seen].slice(-KEPT_SEEN)
            const draft: Rival = { ...live, seen: nextSeen }
            delete draft.failed
            const withPos = observed(box, box, live, draft, at)
            box.patch('rival', rival.id, { seen: nextSeen, failed: undefined, ...(withPos.position ? { position: withPos.position } : {}) })
            okCount++
          })
        } else if (extracted.available === false) {
          await commit(() => {
            const live = box.one('rival', rival.id)
            if (!live) return
            const currency = thing?.currency ?? house.currency ?? 'VND'
            const seen: RivalSeen = { currency, at, by: byActor }
            const nextSeen = [...live.seen, seen].slice(-KEPT_SEEN)
            box.patch('rival', rival.id, { seen: nextSeen, failed: undefined })
            okCount++
          })
        } else {
          await markFailed(rival, extracted.flags.includes('body_truncated') ? 'body_truncated' : 'no_price')
        }
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(MAX_SHOPS_PARALLEL, Math.max(1, hosts.length)) }, worker))

  const checked = okCount + failCount
  const mostlyOffline = checked >= OFFLINE_MIN && fetchErrorCount / checked > OFFLINE_SHARE
  const status: 'ok' | 'partial' | 'failed' = mostlyOffline || (checked > 0 && okCount === 0) ? 'failed' : failCount > 0 ? 'partial' : 'ok'
  const finishedAt = nowFn()
  await commit(() => {
    const liveHouse = box.one('house', 'house')
    if (liveHouse?.rivalFetch) {
      const { lastError: _prevErr, ...baseCfg } = liveHouse.rivalFetch
      box.patch('house', 'house', {
        rivalFetch: {
          ...baseCfg,
          lastRunAt: finishedAt,
          ...(status !== 'failed' ? { lastWorkAt: finishedAt } : { lastError: mostlyOffline ? 'offline' : 'all_failed' }),
          lastStatus: status,
          lastReason: status,
          lastChecked: checked,
          lastFailed: failCount,
        },
      })
    }
  })
  return { ran: true, checked, ok: okCount, failed: failCount, status }
}
