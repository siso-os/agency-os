// Deterministic tests for the 10-class OpenAPI/HTTP error matrix, Retry-After bounding, and secret redaction.
import { describe, expect, it } from 'vitest'
import {
  classifyHttpStatus,
  ConnectError,
  DEFAULT_RATE_LIMIT_WAIT_MS,
  httpConnectError,
  isCutOff,
  isRetryableConnectError,
  malformedBodyError,
  MAX_RETRY_AFTER_MS,
  networkTimeoutError,
  parseBoundedRetryAfter,
  readSafeJsonResponse,
  redactSecrets,
  type HttpErrorClass,
} from '../src/index.ts'

describe('connect 10-class OpenAPI / HTTP error matrix', () => {
  const matrix: readonly [status: number, errorClass: HttpErrorClass, retryable: boolean, cutOff: boolean][] = [
    [400, 'bad_request', false, false],
    [401, 'unauthorized', false, true],
    [403, 'forbidden', false, false],
    [404, 'not_found', false, false],
    [409, 'conflict', false, false],
    [422, 'validation', false, false],
    [429, 'rate_limit', true, false],
    [500, 'server_error', true, false],
    [502, 'upstream_timeout', true, false],
    [503, 'upstream_timeout', true, false],
    [504, 'upstream_timeout', true, false],
  ]

  it('covers all HTTP status classes with fail-closed retry semantics', () => {
    for (const [status, errorClass, retryable, cutOff] of matrix) {
      const result = classifyHttpStatus(status)
      expect(result.errorClass).toBe(errorClass)
      expect(result.retryable).toBe(retryable)
      expect(result.cutOff).toBe(cutOff)
      const err = httpConnectError('provider', status)
      expect(err.errorClass).toBe(errorClass)
      expect(isRetryableConnectError(err)).toBe(retryable)
      expect(isCutOff(err)).toBe(cutOff)
    }

    // Default 429 without Retry-After uses bounded default wait.
    expect(classifyHttpStatus(429).retryAfterMs).toBe(DEFAULT_RATE_LIMIT_WAIT_MS)
    // Network timeout & malformed body helpers match classes 9 and 10.
    const timeoutErr = networkTimeoutError('provider_timeout')
    expect(timeoutErr.errorClass).toBe('upstream_timeout')
    expect(timeoutErr.retryable).toBe(true)
    const malformedErr = malformedBodyError('provider', 200)
    expect(malformedErr.errorClass).toBe('malformed_body')
    expect(malformedErr.retryable).toBe(false)
  })

  it('caps Retry-After values and rejects malformed/oversized JSON streams fail-closed', async () => {
    const now = Date.UTC(2026, 11, 29, 12, 0, 0)
    expect(parseBoundedRetryAfter('30', now)).toBe(30_000)
    expect(parseBoundedRetryAfter('9999999', now)).toBe(MAX_RETRY_AFTER_MS)
    expect(parseBoundedRetryAfter('Wed, 30 Dec 2026 12:00:00 GMT', now)).toBe(MAX_RETRY_AFTER_MS)
    expect(parseBoundedRetryAfter('not-a-date', now)).toBeUndefined()

    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode('{"a":"' + 'x'.repeat(200) + '"}'))
        controller.enqueue(new TextEncoder().encode('{"b":"' + 'y'.repeat(200) + '"}'))
        controller.close()
      },
    })
    const oversized = await readSafeJsonResponse(new Response(stream, { status: 200 }), { maxBytes: 128 })
    expect(oversized).toEqual({ ok: false, status: 200, errorClass: 'malformed_body', reason: 'oversized' })

    const arrayBody = await readSafeJsonResponse(new Response('[1,2,3]', { status: 200 }))
    expect(arrayBody).toEqual({ ok: false, status: 200, errorClass: 'malformed_body', reason: 'not_object' })
  })

  it('never leaks credentials, bearer tokens, cookies, or API keys in error text', () => {
    const fakeJwt = ['eyJhbGciOiJIUzI1NiJ9', 'pretendpayload', 'sig'].join('.')
    const fakeSk = ['sk', 'live', 'pretend'.repeat(3)].join('_')
    const fakeTok = ['pretend', 'tok', '123456'].join('')
    const sample = `Bearer ${fakeJwt} ${fakeSk} token=${fakeTok}`
    expect(redactSecrets(sample)).not.toContain('pretendpayload')
    expect(redactSecrets(sample)).not.toContain(fakeSk)
    expect(redactSecrets(sample)).not.toContain(fakeTok)

    const err = new ConnectError('leak_test', [sample, sample], { status: 403 })
    expect(err.message).not.toContain('pretendpayload')
    expect(err.plain[0]).not.toContain(fakeSk)
    expect(err.plain[1]).not.toContain(fakeTok)
  })
})
