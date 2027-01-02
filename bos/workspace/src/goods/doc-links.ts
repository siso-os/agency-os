// origin: siso build. Dead-link checker for product documentation URLs.
// Reuses server/reach.ts SSRF protection (readAddress, isOut, NotThere), enforces bounded concurrency,
// and classifies ok / 404 / 4xx / 5xx / timeout / redirect_loop / ssrf_blocked / invalid_url / network_error.
import { lookup, type LookupAddress } from 'node:dns'
import { request as plain } from 'node:http'
import { request as sealedReq } from 'node:https'
import { isIP, type LookupFunction } from 'node:net'
import { isOut, NotThere, readAddress, type Reach } from '../server/reach.ts'

export type DocLinkClass =
  | 'ok'
  | '404'
  | '4xx'
  | '5xx'
  | 'timeout'
  | 'redirect_loop'
  | 'ssrf_blocked'
  | 'invalid_url'
  | 'network_error'

export interface DocLinkInput {
  url: string
  productId?: string
  productName?: string
  field?: string
}

export interface DocLinkResult {
  url: string
  finalUrl?: string
  productId?: string
  productName?: string
  field?: string
  ok: boolean
  classification: DocLinkClass
  httpStatus?: number
  redirects: number
  elapsedMs: number
  error?: string
}

export interface DocLinkBatchReport {
  total: number
  uniqueUrls: number
  healthy: number
  dead: number
  results: DocLinkResult[]
  counts: Record<DocLinkClass, number>
}

export interface ProbeResponse {
  status: number
  location?: string
}

export type DocUrlProbe = (
  url: URL,
  opts: { method: 'HEAD' | 'GET'; signal: AbortSignal },
) => Promise<ProbeResponse>

export interface CheckDocLinksOptions {
  /** Maximum concurrent probes (clamped to 1..32, default 5). */
  concurrency?: number
  /** Per-URL timeout in milliseconds (default 8000). */
  timeoutMs?: number
  /** Maximum redirect hops before classifying as `redirect_loop` (default 5). */
  maxRedirects?: number
  /** Require HTTPS on initial URL and every redirect hop. */
  sealed?: boolean
  /** Custom low-level HTTP probe (defaults to SSRF-guarded `openSafeDocProbe()`). */
  probe?: DocUrlProbe
  /** Optional `Reach` instance from `server/reach.ts` when callers want to reuse an existing Reach. */
  reach?: Reach
}

const DEFAULT_CONCURRENCY = 5
const DEFAULT_TIMEOUT_MS = 8_000
const DEFAULT_MAX_REDIRECTS = 5

const outsideLookup: LookupFunction = (name, options, done) => {
  lookup(name, { ...options, all: true }, (error, found) => {
    if (error) return done(error, '', 0)
    const all = (found as LookupAddress[]).filter((one) => isOut(one.address))
    if (!all.length || all.length !== found.length) return done(new NotThere('inside'), '', 0)
    if (options.all) (done as unknown as (error: null, all: LookupAddress[]) => void)(null, all)
    else done(null, all[0]!.address, all[0]!.family)
  })
}

/**
 * Default SSRF-guarded HTTP probe that reuses `isOut` and `NotThere` from `server/reach.ts`.
 * Does not follow redirects automatically so the caller can validate every hop and detect loops.
 */
export function openSafeDocProbe(
  { find = outsideLookup, allow = isOut }: { find?: LookupFunction; allow?: (ip: string) => boolean } = {},
): DocUrlProbe {
  return (url, { method, signal }) =>
    new Promise<ProbeResponse>((resolve, reject) => {
      const host = url.hostname.replace(/^\[|\]$/g, '')
      if (isIP(host) && !allow(host)) {
        reject(new NotThere('inside'))
        return
      }
      const req = (url.protocol === 'https:' ? sealedReq : plain)(
        url,
        {
          method,
          lookup: find,
          signal,
          agent: false,
          headers: {
            'user-agent': 'Mozilla/5.0 (compatible; business-os-doc-check; +verifies owner doc links)',
            accept: 'application/pdf,text/html,application/xhtml+xml,*/*;q=0.8',
          },
        },
        (res) => {
          const status = res.statusCode ?? 0
          const location = typeof res.headers.location === 'string' ? res.headers.location : undefined
          res.destroy()
          resolve({ status, ...(location ? { location } : {}) })
        },
      )
      req.on('error', reject)
      req.end()
    })
}

/** Adapt an existing `server/reach.ts` `Reach` function into a `DocUrlProbe`. */
export function probeFromReach(reach: Reach): DocUrlProbe {
  return async (url) => {
    await reach(url.href, 65_536)
    return { status: 200 }
  }
}

/** Extract candidate documentation URLs from plain text, Markdown links, or HTML anchor hrefs. */
export function extractDocUrls(text: string): string[] {
  if (!text) return []
  const found = new Set<string>()
  for (const m of text.matchAll(/https?:\/\/[^\s<>"'`)\]]+/gi)) {
    const cleaned = m[0].replace(/[.,;:!?]+$/, '')
    if (cleaned) found.add(cleaned)
  }
  return [...found]
}

function isAbortOrTimeout(err: unknown, signal: AbortSignal): boolean {
  if (signal.aborted) return true
  if (err instanceof NotThere && err.why === 'slow') return true
  if (err instanceof Error) {
    if (err.name === 'AbortError' || err.name === 'TimeoutError') return true
    const code = (err as { code?: string }).code
    if (code === 'ETIMEDOUT' || code === 'UND_ERR_CONNECT_TIMEOUT' || code === 'ABORT_ERR') return true
  }
  return false
}

function classifyHttpStatus(status: number): DocLinkClass {
  if (status >= 200 && status < 300) return 'ok'
  if (status === 404 || status === 410) return '404'
  if (status >= 400 && status < 500) return '4xx'
  if (status >= 500 && status < 600) return '5xx'
  return 'network_error'
}

/** Check a single documentation URL with SSRF validation on every hop and full status classification. */
export async function checkDocLink(
  input: string | DocLinkInput,
  opts: CheckDocLinksOptions = {},
): Promise<DocLinkResult> {
  const meta: DocLinkInput = typeof input === 'string' ? { url: input } : input
  const started = Date.now()
  const maxRedirects = opts.maxRedirects ?? DEFAULT_MAX_REDIRECTS
  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS
  const probe = opts.probe ?? (opts.reach ? probeFromReach(opts.reach) : openSafeDocProbe())

  const base = (): Pick<DocLinkResult, 'url' | 'productId' | 'productName' | 'field'> => ({
    url: meta.url,
    ...(meta.productId !== undefined ? { productId: meta.productId } : {}),
    ...(meta.productName !== undefined ? { productName: meta.productName } : {}),
    ...(meta.field !== undefined ? { field: meta.field } : {}),
  })

  let current = readAddress(meta.url)
  if (!current || (opts.sealed && current.protocol !== 'https:')) {
    return {
      ...base(),
      ok: false,
      classification: 'invalid_url',
      redirects: 0,
      elapsedMs: Date.now() - started,
      error: 'Malformed or disallowed URL',
    }
  }

  // Reject private/loopback IP literals up front before any network or mock probe call.
  const initialHost = current.hostname.replace(/^\[|\]$/g, '')
  if (isIP(initialHost) && !isOut(initialHost)) {
    return {
      ...base(),
      ok: false,
      classification: 'ssrf_blocked',
      redirects: 0,
      elapsedMs: Date.now() - started,
      error: 'Private or loopback IP address blocked',
    }
  }

  const signal = AbortSignal.timeout(timeoutMs)
  const visited = new Set<string>([current.href])
  let redirects = 0

  try {
    for (let hop = 0; hop <= maxRedirects; hop++) {
      let res = await probe(current, { method: 'HEAD', signal })
      // Some servers disallow HEAD on documentation assets; retry once with GET.
      if (res.status === 405 || res.status === 501) {
        res = await probe(current, { method: 'GET', signal })
      }

      if (res.status >= 300 && res.status < 400 && res.location) {
        const next = readAddress(res.location, current.href)
        if (!next || (opts.sealed && next.protocol !== 'https:')) {
          return {
            ...base(),
            finalUrl: current.href,
            ok: false,
            classification: 'invalid_url',
            httpStatus: res.status,
            redirects,
            elapsedMs: Date.now() - started,
            error: `Invalid redirect target: ${res.location}`,
          }
        }
        const nextHost = next.hostname.replace(/^\[|\]$/g, '')
        if (isIP(nextHost) && !isOut(nextHost)) {
          return {
            ...base(),
            finalUrl: next.href,
            ok: false,
            classification: 'ssrf_blocked',
            httpStatus: res.status,
            redirects,
            elapsedMs: Date.now() - started,
            error: 'Redirect to private or loopback IP blocked',
          }
        }
        if (visited.has(next.href) || hop === maxRedirects) {
          return {
            ...base(),
            finalUrl: next.href,
            ok: false,
            classification: 'redirect_loop',
            httpStatus: res.status,
            redirects: redirects + 1,
            elapsedMs: Date.now() - started,
            error: visited.has(next.href) ? 'Redirect cycle detected' : `Exceeded ${maxRedirects} redirects`,
          }
        }
        visited.add(next.href)
        current = next
        redirects += 1
        continue
      }

      const classification = classifyHttpStatus(res.status)
      return {
        ...base(),
        finalUrl: current.href,
        ok: classification === 'ok',
        classification,
        httpStatus: res.status,
        redirects,
        elapsedMs: Date.now() - started,
      }
    }

    return {
      ...base(),
      finalUrl: current.href,
      ok: false,
      classification: 'redirect_loop',
      redirects,
      elapsedMs: Date.now() - started,
      error: `Exceeded ${maxRedirects} redirects`,
    }
  } catch (err) {
    if (err instanceof NotThere) {
      const classification: DocLinkClass =
        err.why === 'inside' ? 'ssrf_blocked' :
        err.why === 'address' ? 'invalid_url' :
        err.why === 'slow' ? 'timeout' :
        'network_error'
      return {
        ...base(),
        finalUrl: current.href,
        ok: false,
        classification,
        redirects,
        elapsedMs: Date.now() - started,
        error: err.message,
      }
    }
    if (isAbortOrTimeout(err, signal)) {
      return {
        ...base(),
        finalUrl: current.href,
        ok: false,
        classification: 'timeout',
        redirects,
        elapsedMs: Date.now() - started,
        error: err instanceof Error ? err.message : 'Request timed out',
      }
    }
    return {
      ...base(),
      finalUrl: current.href,
      ok: false,
      classification: 'network_error',
      redirects,
      elapsedMs: Date.now() - started,
      error: err instanceof Error ? err.message : String(err),
    }
  }
}

/** Check a batch of product documentation URLs with bounded concurrency and URL deduplication. */
export async function checkDocLinks(
  inputs: readonly (string | DocLinkInput)[],
  opts: CheckDocLinksOptions = {},
): Promise<DocLinkBatchReport> {
  const normalized: DocLinkInput[] = inputs.map((item) => (typeof item === 'string' ? { url: item } : item))
  const uniqueUrls = [...new Set(normalized.map((item) => item.url))]
  const concurrency = Math.max(1, Math.min(32, Math.floor(opts.concurrency ?? DEFAULT_CONCURRENCY)))

  const byUrl = new Map<string, DocLinkResult>()
  let cursor = 0

  const worker = async () => {
    while (cursor < uniqueUrls.length) {
      const idx = cursor++
      const url = uniqueUrls[idx]
      if (url === undefined) break
      const result = await checkDocLink({ url }, opts)
      byUrl.set(url, result)
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, uniqueUrls.length) }, () => worker()))

  const counts: Record<DocLinkClass, number> = {
    ok: 0,
    '404': 0,
    '4xx': 0,
    '5xx': 0,
    timeout: 0,
    redirect_loop: 0,
    ssrf_blocked: 0,
    invalid_url: 0,
    network_error: 0,
  }

  const results: DocLinkResult[] = normalized.map((item) => {
    const base = byUrl.get(item.url)!
    counts[base.classification] += 1
    return {
      ...base,
      ...(item.productId !== undefined ? { productId: item.productId } : {}),
      ...(item.productName !== undefined ? { productName: item.productName } : {}),
      ...(item.field !== undefined ? { field: item.field } : {}),
    }
  })

  const healthy = counts.ok
  return {
    total: results.length,
    uniqueUrls: uniqueUrls.length,
    healthy,
    dead: results.length - healthy,
    results,
    counts,
  }
}
