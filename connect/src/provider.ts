// Core provider contract, key-value store abstraction, and plain bilingual errors.
import type { HttpErrorClass } from './http.ts'

export type Bilingual = readonly [en: string, vi: string]

export type AuthKind = 'oauth2' | 'keys' | 'webhook'

export type Capability = 'payments' | 'refunds' | 'inbound-email' | 'calendar-read' | 'calendar-write' | 'webhooks' | 'sync'

export interface OAuthEndpoints {
  readonly authorizeUrl: string
  readonly tokenUrl: string
  readonly revokeUrl?: string
  readonly defaultScopes: readonly string[]
  readonly extraAuthorizeParams?: Record<string, string>
}

export interface KeyFieldSpec {
  readonly id: string
  readonly label: Bilingual
  readonly secret?: boolean
  readonly shape?: RegExp
  readonly like?: string
  readonly optional?: boolean
}

export interface ProviderSpec {
  readonly id: string
  readonly name: string
  readonly auth: AuthKind
  readonly capabilities: readonly Capability[]
  readonly oauth?: OAuthEndpoints
  readonly fields?: readonly KeyFieldSpec[]
  readonly docsUrl?: string
}

/** Minimal key-value store handed in by the host (sealed SQLite secrets in BOS, KV/DO on Workers, or memory in tests). */
export interface ConnectStore {
  get(key: string): Promise<string | null>
  put(key: string, value: string): Promise<void>
  /** Read and delete atomically so a single-use OAuth state can never be replayed. */
  take(key: string): Promise<string | null>
  delete(key: string): Promise<void>
}

const SECRET_SCRUB: readonly RegExp[] = [
  /\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]{6,}/gi,
  /\b(authorization|cookie|set-cookie|x-api-key|x-auth-token)\s*[:=]\s*[^\s,;]+/gi,
  /\b(?:sk|rk|pk)_(?:live|test)_[A-Za-z0-9]{8,}/g,
  /\bwhsec_[A-Za-z0-9+/=_-]{8,}/g,
  /\b(?:re|ghp|gho|ghu|ghs|glpat)_[A-Za-z0-9_-]{8,}/g,
  /\bya29\.[A-Za-z0-9._-]{10,}/g,
  /\bAIza[0-9A-Za-z_-]{16,}/g,
  /\b(client_secret|access_token|refresh_token|api_key|apikey|secret|password|token)\s*[:=]\s*["']?[^\s&"',;}{]+["']?/gi,
]

function scrub(text: string): string {
  let out = text
  for (const re of SECRET_SCRUB) out = out.replace(re, '[REDACTED]')
  return out
}

function defaultRetryable(errorClass?: HttpErrorClass, status?: number): boolean {
  if (errorClass) {
    return errorClass === 'rate_limit' || errorClass === 'server_error' || errorClass === 'upstream_timeout'
  }
  if (status === undefined) return false
  return status === 429 || status === 408 || (status >= 500 && status <= 599)
}

/** The other side has closed this connection: only signing in again helps. Anything else may pass by itself. */
export const isCutOff = (error: unknown): boolean =>
  error instanceof ConnectError &&
  (error.status === 401 || error.errorClass === 'unauthorized' || error.code === 'oauth_revoked' || error.code === 'oauth_no_refresh')

/** Whether a `ConnectError` is explicitly classified as safe to retry (429 / 5xx / timeout). Fail-closed otherwise. */
export const isRetryableConnectError = (error: unknown): boolean =>
  error instanceof ConnectError && error.retryable

export class ConnectError extends Error {
  readonly code: string
  readonly plain: Bilingual
  readonly status?: number
  readonly retryAfterMs?: number
  readonly errorClass?: HttpErrorClass
  readonly retryable: boolean

  constructor(
    code: string,
    plain: Bilingual,
    options?: {
      status?: number
      retryAfterMs?: number
      errorClass?: HttpErrorClass
      retryable?: boolean
      cause?: unknown
    },
  ) {
    const safePlain: Bilingual = [scrub(plain[0]), scrub(plain[1])]
    super(safePlain[0], options?.cause !== undefined ? { cause: options.cause } : undefined)
    this.name = 'ConnectError'
    this.code = code
    this.plain = safePlain
    if (options?.status !== undefined) this.status = options.status
    if (options?.retryAfterMs !== undefined) this.retryAfterMs = options.retryAfterMs
    if (options?.errorClass !== undefined) this.errorClass = options.errorClass
    this.retryable = options?.retryable ?? defaultRetryable(options?.errorClass, options?.status)
  }
}

/** Simple in-memory store for tests and ephemeral runtimes. */
export function memoryStore(): ConnectStore {
  const data = new Map<string, string>()
  return {
    async get(key) { return data.get(key) ?? null },
    async put(key, value) { data.set(key, value) },
    async take(key) { const value = data.get(key) ?? null; data.delete(key); return value },
    async delete(key) { data.delete(key) },
  }
}

/** Wraps a ConnectStore with a host-provided seal/unseal pair (e.g. server/seal.ts). */
export function sealedStore(
  inner: ConnectStore,
  seal: { ready: boolean; shut(name: string, value: string): Promise<string>; open(name: string, sealed: string): Promise<string | null> },
  prefix = 'connect/',
): ConnectStore {
  const full = (key: string) => `${prefix}${key}`
  return {
    async get(key) {
      const raw = await inner.get(full(key))
      return raw === null ? null : seal.open(full(key), raw)
    },
    async put(key, value) {
      if (!seal.ready) throw new ConnectError('seal_unready', ['This server has no key to seal secrets with.', 'Máy chủ này chưa có khoá riêng để niêm phong bí mật.'])
      await inner.put(full(key), await seal.shut(full(key), value))
    },
    async take(key) {
      const raw = await inner.take(full(key))
      return raw === null ? null : seal.open(full(key), raw)
    },
    async delete(key) {
      await inner.delete(full(key))
    },
  }
}
