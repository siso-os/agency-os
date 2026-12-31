// Deterministic 10-class OpenAPI/HTTP error matrix, bounded Retry-After parsing, stream-bounded JSON reading,
// and secret/header redaction. Zero node:* built-ins so it runs in Node and Cloudflare Workers alike.
import { ConnectError, type Bilingual } from './provider.ts'

/** Canonical 10-class OpenAPI / HTTP error taxonomy for all outside-service connectors. */
export type HttpErrorClass =
  | 'bad_request'
  | 'unauthorized'
  | 'forbidden'
  | 'not_found'
  | 'conflict'
  | 'validation'
  | 'rate_limit'
  | 'server_error'
  | 'upstream_timeout'
  | 'malformed_body'

/** Default maximum JSON response body size (1 MB) before failing closed with `malformed_body`. */
export const DEFAULT_MAX_JSON_BYTES = 1_000_000
/** Maximum Retry-After wait honoured from an upstream 429/503 header (5 minutes). */
export const MAX_RETRY_AFTER_MS = 300_000
/** Default wait when a 429 omits Retry-After (5 seconds). */
export const DEFAULT_RATE_LIMIT_WAIT_MS = 5_000

export interface HttpErrorClassification {
  readonly errorClass: HttpErrorClass
  readonly status?: number
  readonly retryable: boolean
  readonly cutOff: boolean
  readonly retryAfterMs?: number
  readonly plain: Bilingual
}

const REDACT_PATTERNS: readonly RegExp[] = [
  /\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]{6,}/gi,
  /\b(authorization|cookie|set-cookie|x-api-key|x-auth-token|proxy-authorization)\s*[:=]\s*[^\s,;]+/gi,
  /\b(?:sk|rk|pk)_(?:live|test)_[A-Za-z0-9]{8,}/g,
  /\bwhsec_[A-Za-z0-9+/=_-]{8,}/g,
  /\b(?:re|ghp|gho|ghu|ghs|glpat)_[A-Za-z0-9_-]{8,}/g,
  /\bya29\.[A-Za-z0-9._-]{10,}/g,
  /\bAIza[0-9A-Za-z_-]{16,}/g,
  /\b(client_secret|access_token|refresh_token|api_key|apikey|secret|password|token)\s*[:=]\s*["']?[^\s&"',;}{]+["']?/gi,
]

/** Strips bearer tokens, API keys, cookies, and secret parameters so errors never leak credentials. */
export function redactSecrets(input: string): string {
  let out = input
  for (const pattern of REDACT_PATTERNS) {
    out = out.replace(pattern, '[REDACTED]')
  }
  return out
}

/** Parses `Retry-After` (delta seconds or HTTP-date) and clamps it to `[0, maxMs]` fail-closed. */
export function parseBoundedRetryAfter(
  header: string | null | undefined,
  nowMs = Date.now(),
  maxMs = MAX_RETRY_AFTER_MS,
): number | undefined {
  if (!header) return undefined
  const trimmed = header.trim()
  if (!trimmed) return undefined
  const cap = Math.max(0, Number.isFinite(maxMs) ? maxMs : MAX_RETRY_AFTER_MS)
  if (/^\d+$/.test(trimmed)) {
    const seconds = Number(trimmed)
    if (!Number.isFinite(seconds)) return cap
    return Math.min(cap, Math.max(0, seconds * 1000))
  }
  const dateMs = Date.parse(trimmed)
  if (!Number.isNaN(dateMs)) {
    return Math.min(cap, Math.max(0, dateMs - nowMs))
  }
  return undefined
}

const PLAIN_BY_CLASS: Record<HttpErrorClass, Bilingual> = {
  bad_request: [
    'The outside service rejected the request as malformed.',
    'Dịch vụ bên ngoài từ chối yêu cầu không hợp lệ.',
  ],
  unauthorized: [
    'The connection credentials were rejected. Please sign in again.',
    'Thông tin xác thực kết nối bị từ chối. Hãy đăng nhập lại.',
  ],
  forbidden: [
    'This connection does not have permission for that action.',
    'Kết nối này không có quyền thực hiện thao tác đó.',
  ],
  not_found: [
    'The requested item was not found on the outside service.',
    'Không tìm thấy mục được yêu cầu trên dịch vụ bên ngoài.',
  ],
  conflict: [
    'The outside service reported a conflict with an existing record.',
    'Dịch vụ bên ngoài báo xung đột với bản ghi hiện có.',
  ],
  validation: [
    'The outside service rejected the submitted data.',
    'Dịch vụ bên ngoài từ chối dữ liệu gửi lên.',
  ],
  rate_limit: [
    'The outside service asked us to slow down. We will retry shortly.',
    'Dịch vụ bên ngoài yêu cầu giảm tốc độ. Hệ thống sẽ thử lại sau.',
  ],
  server_error: [
    'The outside service hit an internal error. Try again shortly.',
    'Dịch vụ bên ngoài gặp lỗi nội bộ. Hãy thử lại sau ít phút.',
  ],
  upstream_timeout: [
    'The outside service timed out or is temporarily unavailable. Try again shortly.',
    'Dịch vụ bên ngoài quá thời gian chờ hoặc tạm ngưng. Hãy thử lại sau ít phút.',
  ],
  malformed_body: [
    'The outside service returned an unreadable or oversized response.',
    'Dịch vụ bên ngoài trả về dữ liệu không hợp lệ hoặc quá lớn.',
  ],
}

/** Classifies any HTTP status into the 10-class OpenAPI/HTTP matrix with fail-closed retry semantics. */
export function classifyHttpStatus(
  status: number,
  options?: { retryAfterHeader?: string | null; nowMs?: number; maxRetryAfterMs?: number },
): HttpErrorClassification {
  const maxRetry = options?.maxRetryAfterMs ?? MAX_RETRY_AFTER_MS
  const parsedRetry = parseBoundedRetryAfter(options?.retryAfterHeader, options?.nowMs, maxRetry)

  if (status === 400) {
    return { errorClass: 'bad_request', status, retryable: false, cutOff: false, plain: PLAIN_BY_CLASS.bad_request }
  }
  if (status === 401) {
    return { errorClass: 'unauthorized', status, retryable: false, cutOff: true, plain: PLAIN_BY_CLASS.unauthorized }
  }
  if (status === 403) {
    return { errorClass: 'forbidden', status, retryable: false, cutOff: false, plain: PLAIN_BY_CLASS.forbidden }
  }
  if (status === 404) {
    return { errorClass: 'not_found', status, retryable: false, cutOff: false, plain: PLAIN_BY_CLASS.not_found }
  }
  if (status === 409) {
    return { errorClass: 'conflict', status, retryable: false, cutOff: false, plain: PLAIN_BY_CLASS.conflict }
  }
  if (status === 422) {
    return { errorClass: 'validation', status, retryable: false, cutOff: false, plain: PLAIN_BY_CLASS.validation }
  }
  if (status === 429) {
    return {
      errorClass: 'rate_limit',
      status,
      retryable: true,
      cutOff: false,
      retryAfterMs: parsedRetry ?? Math.min(maxRetry, DEFAULT_RATE_LIMIT_WAIT_MS),
      plain: PLAIN_BY_CLASS.rate_limit,
    }
  }
  if (status === 408 || status === 502 || status === 503 || status === 504) {
    return {
      errorClass: 'upstream_timeout',
      status,
      retryable: true,
      cutOff: false,
      ...(parsedRetry !== undefined ? { retryAfterMs: parsedRetry } : {}),
      plain: PLAIN_BY_CLASS.upstream_timeout,
    }
  }
  if (status >= 500 && status <= 599) {
    return {
      errorClass: 'server_error',
      status,
      retryable: true,
      cutOff: false,
      ...(parsedRetry !== undefined ? { retryAfterMs: parsedRetry } : {}),
      plain: PLAIN_BY_CLASS.server_error,
    }
  }
  // Any other non-2xx status (e.g. unexpected 3xx redirect, 405, 413, 418) fails closed without retrying.
  return {
    errorClass: 'bad_request',
    status,
    retryable: false,
    cutOff: false,
    plain: PLAIN_BY_CLASS.bad_request,
  }
}

/** Builds a safe, redacted `ConnectError` from a classified HTTP status (never leaks response body or headers). */
export function httpConnectError(
  codePrefix: string,
  status: number,
  options?: {
    code?: string
    plain?: Bilingual
    retryAfterHeader?: string | null
    retryAfterMs?: number
    nowMs?: number
    maxRetryAfterMs?: number
  },
): ConnectError {
  const info = classifyHttpStatus(status, {
    retryAfterHeader: options?.retryAfterHeader,
    nowMs: options?.nowMs,
    maxRetryAfterMs: options?.maxRetryAfterMs,
  })
  const retryAfterMs = options?.retryAfterMs !== undefined
    ? Math.min(options?.maxRetryAfterMs ?? MAX_RETRY_AFTER_MS, Math.max(0, options.retryAfterMs))
    : info.retryAfterMs
  return new ConnectError(
    options?.code ?? `${codePrefix}_${info.errorClass}`,
    options?.plain ?? info.plain,
    {
      status,
      errorClass: info.errorClass,
      retryable: info.retryable,
      ...(retryAfterMs !== undefined ? { retryAfterMs } : {}),
    },
  )
}

/** Builds a fail-closed `malformed_body` `ConnectError` for unparseable, non-object, or oversized responses. */
export function malformedBodyError(codePrefix: string, status?: number, plain?: Bilingual): ConnectError {
  return new ConnectError(
    `${codePrefix}_malformed_body`,
    plain ?? PLAIN_BY_CLASS.malformed_body,
    {
      ...(status !== undefined ? { status } : {}),
      errorClass: 'malformed_body',
      retryable: false,
    },
  )
}

/** Builds an `upstream_timeout` `ConnectError` for network/abort failures without exposing raw secret URLs or headers. */
export function networkTimeoutError(code: string, plain?: Bilingual): ConnectError {
  return new ConnectError(
    code,
    plain ?? PLAIN_BY_CLASS.upstream_timeout,
    {
      errorClass: 'upstream_timeout',
      retryable: true,
    },
  )
}

export type SafeJsonResult =
  | { readonly ok: true; readonly status: number; readonly data: Record<string, unknown>; readonly retryAfterMs?: number }
  | {
      readonly ok: false
      readonly status: number
      readonly errorClass: 'malformed_body'
      readonly reason: 'oversized' | 'invalid_json' | 'not_object'
      readonly retryAfterMs?: number
    }

/** Reads a `Response` body with a strict byte ceiling before JSON parsing so oversized or corrupt payloads fail closed. */
export async function readSafeJsonResponse(
  response: Response,
  options?: { maxBytes?: number; allowEmpty?: boolean; nowMs?: number; maxRetryAfterMs?: number },
): Promise<SafeJsonResult> {
  const maxBytes = options?.maxBytes ?? DEFAULT_MAX_JSON_BYTES
  const retryAfterMs = parseBoundedRetryAfter(
    response.headers.get('retry-after'),
    options?.nowMs,
    options?.maxRetryAfterMs,
  )
  const retryPart = retryAfterMs !== undefined ? { retryAfterMs } : {}

  if (response.status === 204 && options?.allowEmpty) {
    return { ok: true, status: 204, data: {}, ...retryPart }
  }

  const contentLength = response.headers.get('content-length')
  if (contentLength !== null && /^\d+$/.test(contentLength.trim()) && Number(contentLength.trim()) > maxBytes) {
    await response.body?.cancel().catch(() => {})
    return { ok: false, status: response.status, errorClass: 'malformed_body', reason: 'oversized', ...retryPart }
  }

  let bytes: Uint8Array
  if (response.body) {
    const reader = response.body.getReader()
    const chunks: Uint8Array[] = []
    let total = 0
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      total += value.byteLength
      if (total > maxBytes) {
        await reader.cancel().catch(() => {})
        return { ok: false, status: response.status, errorClass: 'malformed_body', reason: 'oversized', ...retryPart }
      }
      chunks.push(value)
    }
    bytes = new Uint8Array(total)
    let offset = 0
    for (const chunk of chunks) {
      bytes.set(chunk, offset)
      offset += chunk.byteLength
    }
  } else {
    const buf = new Uint8Array(await response.arrayBuffer())
    if (buf.byteLength > maxBytes) {
      return { ok: false, status: response.status, errorClass: 'malformed_body', reason: 'oversized', ...retryPart }
    }
    bytes = buf
  }

  const text = new TextDecoder().decode(bytes)
  if (!text.trim()) {
    if (options?.allowEmpty) return { ok: true, status: response.status, data: {}, ...retryPart }
    return { ok: false, status: response.status, errorClass: 'malformed_body', reason: 'invalid_json', ...retryPart }
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return { ok: false, status: response.status, errorClass: 'malformed_body', reason: 'invalid_json', ...retryPart }
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, status: response.status, errorClass: 'malformed_body', reason: 'not_object', ...retryPart }
  }
  return { ok: true, status: response.status, data: parsed as Record<string, unknown>, ...retryPart }
}
