// Live SEO redirect cutover verifier: checks a domain or site move for redirect chains, loops,
// fake 200s (both unredirected old URLs and soft-404 landing pages), and stray noindex directives.
// Pure TypeScript with an injected HTTP transport so tests run deterministically with zero network.
import type { Redirect } from './move.ts'

export type CutoverIssueKind =
  | 'unexpected-200-on-source'
  | 'temporary-redirect'
  | 'bad-status'
  | 'missing-location'
  | 'invalid-location'
  | 'redirect-chain'
  | 'redirect-loop'
  | 'too-many-hops'
  | 'destination-mismatch'
  | 'broken-destination'
  | 'soft-404'
  | 'stray-noindex'
  | 'fetch-error'

export interface CutoverIssue {
  kind: CutoverIssueKind
  from: string
  url: string
  detail: string
  chain?: string[]
}

export interface CutoverHop {
  url: string
  status: number
  location?: string
}

export interface CutoverRowResult {
  from: string
  expectedTo: string
  ok: boolean
  hops: CutoverHop[]
  finalUrl: string
  finalStatus: number | null
  issues: CutoverIssue[]
}

export interface CutoverReport {
  ok: boolean
  baseUrl: string
  checked: number
  passed: number
  failed: number
  results: CutoverRowResult[]
  issues: CutoverIssue[]
}

export interface CutoverResponse {
  status: number
  headers: Headers | Record<string, string | undefined>
  text?: () => Promise<string>
}

export type CutoverTransport = (
  url: string,
  init: { method: 'GET'; redirect: 'manual' },
) => Promise<CutoverResponse>

export interface CutoverRule {
  from: string
  to: string
  status?: number
}

export interface VerifyCutoverOptions {
  transport?: CutoverTransport
  maxHops?: number
  allowTemporary?: boolean
  soft404Patterns?: readonly RegExp[]
  checkLiveUrls?: readonly string[]
  minBodyChars?: number
}

const PERMANENT_REDIRECTS = new Set([301, 308])
const TEMPORARY_REDIRECTS = new Set([302, 303, 307])
const ALL_REDIRECTS = new Set([301, 302, 303, 307, 308])

const DEFAULT_SOFT_404_PATTERNS: readonly RegExp[] = [
  /<title[^>]*>[^<]*(?:\b404\b|not found|page not found|không tìm thấy)/i,
  /<h1[^>]*>[^<]*(?:\b404\b|page not found|not found|không tìm thấy)/i,
  /\b(?:404\s+not\s+found|this page (?:could not|cannot) be found|page doesn['’]t exist|trang không tồn tại|không tìm thấy trang)\b/i,
]

function normalizeBase(baseUrl: string): URL {
  const trimmed = baseUrl.trim()
  let parsed: URL
  try {
    parsed = new URL(trimmed)
  } catch {
    throw new Error(`Invalid baseUrl: ${baseUrl}`)
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(`baseUrl must be http or https: ${baseUrl}`)
  }
  return parsed
}

function getHeader(headers: CutoverResponse['headers'], name: string): string | undefined {
  if (typeof Headers !== 'undefined' && headers instanceof Headers) {
    return headers.get(name) ?? undefined
  }
  const want = name.toLowerCase()
  for (const [key, value] of Object.entries(headers as Record<string, string | undefined>)) {
    if (key.toLowerCase() === want) return value
  }
  return undefined
}

function normalizeTarget(raw: string, base: URL): string {
  const resolved = new URL(raw, base)
  const pathname = resolved.pathname.length > 1 ? resolved.pathname.replace(/\/+$/, '') : resolved.pathname
  return `${resolved.origin}${pathname}${resolved.search}`
}

function normalizePathAndQuery(raw: string, base: URL): string {
  const resolved = new URL(raw, base)
  const pathname = resolved.pathname.length > 1 ? resolved.pathname.replace(/\/+$/, '') : resolved.pathname
  return `${pathname}${resolved.search}`
}

/** True when X-Robots-Tag header contains a noindex directive. */
export function hasNoindexHeader(headers: CutoverResponse['headers']): boolean {
  const value = getHeader(headers, 'x-robots-tag')
  return Boolean(value && /\bnoindex\b/i.test(value))
}

/** True when HTML contains a robots/googlebot meta tag with a noindex directive (ignoring comments). */
export function hasNoindexMeta(html: string): boolean {
  const withoutComments = html.replace(/<!--[\s\S]*?-->/g, '')
  const metaTags = withoutComments.match(/<meta\b[^>]*>/gi) ?? []
  for (const tag of metaTags) {
    const nameMatch = /\bname\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/i.exec(tag)
    const name = (nameMatch?.[1] ?? nameMatch?.[2] ?? nameMatch?.[3] ?? '').trim().toLowerCase()
    if (name !== 'robots' && name !== 'googlebot') continue
    const contentMatch = /\bcontent\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/i.exec(tag)
    const content = contentMatch?.[1] ?? contentMatch?.[2] ?? contentMatch?.[3] ?? ''
    if (/\bnoindex\b/i.test(content)) return true
  }
  return false
}

/** Detect fake 200 (soft 404) pages that return HTTP 200 but serve an empty shell or not-found page. */
export function isSoft404(
  html: string,
  patterns: readonly RegExp[] = DEFAULT_SOFT_404_PATTERNS,
  minBodyChars = 20,
): string | null {
  const trimmed = html.trim()
  if (!trimmed) return 'empty 200 response body (soft 404)'
  for (const pattern of patterns) {
    if (pattern.test(trimmed)) return `200 response matches soft-404 pattern ${pattern}`
  }
  const stripped = trimmed
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style|noscript|head)\b[\s\S]*?<\/\1\s*>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  if (stripped.length < minBodyChars) {
    return `200 response has only ${stripped.length} visible characters (below ${minBodyChars}; possible fake 200)`
  }
  return null
}

async function readBody(res: CutoverResponse): Promise<string> {
  if (typeof res.text !== 'function') return ''
  try {
    return await res.text()
  } catch {
    return ''
  }
}

async function checkLandingPage(
  from: string,
  url: string,
  res: CutoverResponse,
  soft404Patterns: readonly RegExp[],
  minBodyChars: number,
  issues: CutoverIssue[],
): Promise<void> {
  if (hasNoindexHeader(res.headers)) {
    issues.push({
      kind: 'stray-noindex',
      from,
      url,
      detail: `X-Robots-Tag header contains noindex (${getHeader(res.headers, 'x-robots-tag') ?? ''})`,
    })
  }
  const contentType = getHeader(res.headers, 'content-type') ?? ''
  const isHtml = !contentType || /\b(?:text\/html|application\/xhtml\+xml)\b/i.test(contentType)
  if (!isHtml) return
  const body = await readBody(res)
  if (hasNoindexMeta(body)) {
    issues.push({
      kind: 'stray-noindex',
      from,
      url,
      detail: 'HTML <meta name="robots"> contains noindex',
    })
  }
  const softReason = isSoft404(body, soft404Patterns, minBodyChars)
  if (softReason) {
    issues.push({
      kind: 'soft-404',
      from,
      url,
      detail: softReason,
    })
  }
}

async function verifySingleRule(
  base: URL,
  rule: CutoverRule,
  transport: CutoverTransport,
  maxHops: number,
  allowTemporary: boolean,
  soft404Patterns: readonly RegExp[],
  minBodyChars: number,
): Promise<CutoverRowResult> {
  const issues: CutoverIssue[] = []
  const hops: CutoverHop[] = []
  const startUrl = new URL(rule.from, base).toString()
  const expectedFinalUrl = normalizeTarget(rule.to, base)
  const expectedPath = normalizePathAndQuery(rule.to, base)

  let currentUrl = startUrl
  const visited = new Set<string>([normalizeTarget(startUrl, base)])
  const chain: string[] = [startUrl]
  let finalStatus: number | null = null

  for (let step = 0; step <= maxHops; step++) {
    let res: CutoverResponse
    try {
      res = await transport(currentUrl, { method: 'GET', redirect: 'manual' })
    } catch (err) {
      issues.push({
        kind: 'fetch-error',
        from: rule.from,
        url: currentUrl,
        detail: err instanceof Error ? err.message : String(err),
        chain: [...chain],
      })
      return { from: rule.from, expectedTo: rule.to, ok: false, hops, finalUrl: currentUrl, finalStatus, issues }
    }

    finalStatus = res.status
    const location = getHeader(res.headers, 'location')

    // First response MUST be a redirect (not a 200 or 4xx/5xx).
    if (step === 0) {
      if (res.status === 200) {
        issues.push({
          kind: 'unexpected-200-on-source',
          from: rule.from,
          url: currentUrl,
          detail: `Expected redirect to ${rule.to}, but source returned HTTP 200 (fake 200 / missing redirect)`,
        })
        await checkLandingPage(rule.from, currentUrl, res, soft404Patterns, minBodyChars, issues)
        return { from: rule.from, expectedTo: rule.to, ok: false, hops, finalUrl: currentUrl, finalStatus, issues }
      }
      if (!ALL_REDIRECTS.has(res.status)) {
        issues.push({
          kind: 'bad-status',
          from: rule.from,
          url: currentUrl,
          detail: `Expected redirect status (301/308), got HTTP ${res.status}`,
        })
        return { from: rule.from, expectedTo: rule.to, ok: false, hops, finalUrl: currentUrl, finalStatus, issues }
      }
      if (TEMPORARY_REDIRECTS.has(res.status) && !allowTemporary) {
        issues.push({
          kind: 'temporary-redirect',
          from: rule.from,
          url: currentUrl,
          detail: `Source returned temporary HTTP ${res.status}; SEO cutover requires permanent 301/308`,
        })
      } else if (rule.status && PERMANENT_REDIRECTS.has(rule.status) && res.status !== rule.status) {
        issues.push({
          kind: 'bad-status',
          from: rule.from,
          url: currentUrl,
          detail: `Expected HTTP ${rule.status}, got HTTP ${res.status}`,
        })
      }
    }

    if (ALL_REDIRECTS.has(res.status)) {
      if (!location || !location.trim()) {
        hops.push({ url: currentUrl, status: res.status })
        issues.push({
          kind: 'missing-location',
          from: rule.from,
          url: currentUrl,
          detail: `HTTP ${res.status} response is missing Location header`,
          chain: [...chain],
        })
        return { from: rule.from, expectedTo: rule.to, ok: false, hops, finalUrl: currentUrl, finalStatus, issues }
      }

      let nextUrl: string
      try {
        nextUrl = new URL(location.trim(), currentUrl).toString()
      } catch {
        hops.push({ url: currentUrl, status: res.status, location })
        issues.push({
          kind: 'invalid-location',
          from: rule.from,
          url: currentUrl,
          detail: `Invalid Location header: ${location}`,
          chain: [...chain],
        })
        return { from: rule.from, expectedTo: rule.to, ok: false, hops, finalUrl: currentUrl, finalStatus, issues }
      }

      hops.push({ url: currentUrl, status: res.status, location })
      const nextNorm = normalizeTarget(nextUrl, base)
      chain.push(nextUrl)

      if (visited.has(nextNorm)) {
        issues.push({
          kind: 'redirect-loop',
          from: rule.from,
          url: nextUrl,
          detail: `Redirect loop detected: ${chain.join(' -> ')}`,
          chain: [...chain],
        })
        return { from: rule.from, expectedTo: rule.to, ok: false, hops, finalUrl: nextUrl, finalStatus, issues }
      }
      if (step >= maxHops) {
        issues.push({
          kind: 'too-many-hops',
          from: rule.from,
          url: nextUrl,
          detail: `Exceeded max redirect hops (${maxHops}): ${chain.join(' -> ')}`,
          chain: [...chain],
        })
        return { from: rule.from, expectedTo: rule.to, ok: false, hops, finalUrl: nextUrl, finalStatus, issues }
      }

      visited.add(nextNorm)
      currentUrl = nextUrl
      continue
    }

    // Reached a non-redirect destination.
    if (hops.length > 1) {
      issues.push({
        kind: 'redirect-chain',
        from: rule.from,
        url: currentUrl,
        detail: `Multi-hop redirect chain (${hops.length} hops): ${chain.join(' -> ')}`,
        chain: [...chain],
      })
    }

    const actualNorm = normalizeTarget(currentUrl, base)
    const actualPath = normalizePathAndQuery(currentUrl, base)
    if (actualNorm !== expectedFinalUrl) {
      issues.push({
        kind: 'destination-mismatch',
        from: rule.from,
        url: currentUrl,
        detail: `Expected destination ${expectedPath}, landed on ${actualPath}`,
        chain: [...chain],
      })
    }

    if (res.status !== 200) {
      issues.push({
        kind: 'broken-destination',
        from: rule.from,
        url: currentUrl,
        detail: `Final destination returned HTTP ${res.status} instead of 200`,
        chain: [...chain],
      })
    } else {
      await checkLandingPage(rule.from, currentUrl, res, soft404Patterns, minBodyChars, issues)
    }

    return { from: rule.from, expectedTo: rule.to, ok: issues.length === 0, hops, finalUrl: currentUrl, finalStatus, issues }
  }

  return { from: rule.from, expectedTo: rule.to, ok: false, hops, finalUrl: currentUrl, finalStatus, issues }
}

async function verifyLiveUrl(
  base: URL,
  pathOrUrl: string,
  transport: CutoverTransport,
  soft404Patterns: readonly RegExp[],
  minBodyChars: number,
): Promise<CutoverRowResult> {
  const issues: CutoverIssue[] = []
  const targetUrl = new URL(pathOrUrl, base).toString()
  let res: CutoverResponse
  try {
    res = await transport(targetUrl, { method: 'GET', redirect: 'manual' })
  } catch (err) {
    issues.push({
      kind: 'fetch-error',
      from: pathOrUrl,
      url: targetUrl,
      detail: err instanceof Error ? err.message : String(err),
    })
    return { from: pathOrUrl, expectedTo: pathOrUrl, ok: false, hops: [], finalUrl: targetUrl, finalStatus: null, issues }
  }

  if (res.status !== 200) {
    issues.push({
      kind: 'broken-destination',
      from: pathOrUrl,
      url: targetUrl,
      detail: `Expected live URL to return HTTP 200, got HTTP ${res.status}`,
    })
  } else {
    await checkLandingPage(pathOrUrl, targetUrl, res, soft404Patterns, minBodyChars, issues)
  }

  return { from: pathOrUrl, expectedTo: pathOrUrl, ok: issues.length === 0, hops: [], finalUrl: targetUrl, finalStatus: res.status, issues }
}

/**
 * Verify a live SEO redirect cutover against a base origin using an injected transport (defaults to global fetch).
 * Accepts the output of `moveShop(...)` directly, plus optional live destination URLs to audit for stray noindex or soft 404s.
 */
export async function verifyRedirectCutover(
  baseUrl: string,
  redirects: readonly (Pick<Redirect, 'from' | 'to'> & { status?: number })[],
  options: VerifyCutoverOptions = {},
): Promise<CutoverReport> {
  const base = normalizeBase(baseUrl)
  const transport: CutoverTransport = options.transport ?? ((url, init) => fetch(url, init))
  const maxHops = Math.max(1, options.maxHops ?? 10)
  const allowTemporary = options.allowTemporary ?? false
  const soft404Patterns = options.soft404Patterns ?? DEFAULT_SOFT_404_PATTERNS
  const minBodyChars = options.minBodyChars ?? 20

  const results: CutoverRowResult[] = []
  for (const rule of redirects) {
    results.push(await verifySingleRule(base, rule, transport, maxHops, allowTemporary, soft404Patterns, minBodyChars))
  }
  for (const liveUrl of options.checkLiveUrls ?? []) {
    results.push(await verifyLiveUrl(base, liveUrl, transport, soft404Patterns, minBodyChars))
  }

  const issues = results.flatMap((row) => row.issues)
  const passed = results.filter((row) => row.ok).length
  const failed = results.length - passed
  return {
    ok: failed === 0 && results.length > 0,
    baseUrl: base.origin,
    checked: results.length,
    passed,
    failed,
    results,
    issues,
  }
}

/** Concise human-readable summary for CI logs and cutover receipts. */
export function formatCutoverReport(report: CutoverReport): string {
  const header = `${report.ok ? 'PASS' : 'FAIL'} seo-cutover (${report.baseUrl}): ${report.passed}/${report.checked} passed, ${report.failed} failed`
  if (!report.issues.length) return header
  const lines = report.issues.map((issue) => `  [${issue.kind}] ${issue.from} -> ${issue.url}: ${issue.detail}`)
  return `${header}\n${lines.join('\n')}`
}
