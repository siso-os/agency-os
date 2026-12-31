// Clean-room Google Service Account RS256 JWT OAuth2 auth for Google Sheets sync.
// Uses Node's built-in crypto.createSign('RSA-SHA256') with zero external SDK dependencies.
// Never logs, prints, or embeds private key bytes or bearer tokens in errors.
import { createSign } from 'node:crypto'

export const GOOGLE_SHEETS_READONLY_SCOPE = 'https://www.googleapis.com/auth/spreadsheets.readonly'
export const DEFAULT_GOOGLE_TOKEN_URI = 'https://oauth2.googleapis.com/token'
export const DEFAULT_TOKEN_TTL_SEC = 3600
export const DEFAULT_EXPIRY_MARGIN_MS = 120_000

export interface GoogleServiceAccount {
  client_email: string
  private_key: string
  private_key_id?: string
  token_uri?: string
}

export class GoogleAuthError extends Error {
  readonly code: 'INVALID_SA_JSON' | 'SIGN_FAILED' | 'TOKEN_HTTP_ERROR' | 'INVALID_TOKEN_RESPONSE'
  readonly status?: number

  constructor(code: GoogleAuthError['code'], message: string, status?: number) {
    super(message)
    this.name = 'GoogleAuthError'
    this.code = code
    if (status !== undefined) this.status = status
  }
}

export function parseServiceAccountJson(input: string | GoogleServiceAccount): GoogleServiceAccount {
  let parsed: unknown
  if (typeof input === 'string') {
    const trimmed = input.trim()
    if (!trimmed) throw new GoogleAuthError('INVALID_SA_JSON', 'Google service account JSON is empty')
    try {
      parsed = JSON.parse(trimmed)
    } catch {
      throw new GoogleAuthError('INVALID_SA_JSON', 'Google service account JSON is not valid JSON')
    }
  } else {
    parsed = input
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new GoogleAuthError('INVALID_SA_JSON', 'Service account payload must be a JSON object')
  }

  const obj = parsed as Record<string, unknown>
  const client_email = typeof obj.client_email === 'string' ? obj.client_email.trim() : ''
  const private_key = typeof obj.private_key === 'string' ? obj.private_key.replace(/\\n/g, '\n') : ''
  const private_key_id = typeof obj.private_key_id === 'string' && obj.private_key_id.trim() ? obj.private_key_id.trim() : undefined
  const token_uri = typeof obj.token_uri === 'string' && obj.token_uri.trim() ? obj.token_uri.trim() : DEFAULT_GOOGLE_TOKEN_URI

  if (!client_email || !client_email.includes('@')) {
    throw new GoogleAuthError('INVALID_SA_JSON', 'Service account JSON is missing a valid client_email')
  }
  if (!private_key.includes('BEGIN') || !private_key.includes('PRIVATE KEY')) {
    throw new GoogleAuthError('INVALID_SA_JSON', 'Service account JSON is missing a valid PEM private_key')
  }

  return {
    client_email,
    private_key,
    ...(private_key_id ? { private_key_id } : {}),
    token_uri,
  }
}

const b64url = (value: string | Buffer): string => Buffer.from(value).toString('base64url')

export interface SignJwtOptions {
  scope?: string
  nowSec?: number
  ttlSec?: number
}

export function signServiceAccountJwt(sa: GoogleServiceAccount, options: SignJwtOptions = {}): string {
  const nowSec = options.nowSec ?? Math.floor(Date.now() / 1000)
  const ttlSec = Math.max(60, Math.min(3600, options.ttlSec ?? DEFAULT_TOKEN_TTL_SEC))
  const tokenUri = sa.token_uri || DEFAULT_GOOGLE_TOKEN_URI
  const scope = options.scope || GOOGLE_SHEETS_READONLY_SCOPE

  const header: Record<string, string> = {
    alg: 'RS256',
    typ: 'JWT',
    ...(sa.private_key_id ? { kid: sa.private_key_id } : {}),
  }
  const payload = {
    iss: sa.client_email,
    sub: sa.client_email,
    scope,
    aud: tokenUri,
    iat: nowSec,
    exp: nowSec + ttlSec,
  }

  const signingInput = `${b64url(JSON.stringify(header))}.${b64url(JSON.stringify(payload))}`
  try {
    const signer = createSign('RSA-SHA256')
    signer.update(signingInput)
    signer.end()
    const signature = signer.sign(sa.private_key)
    return `${signingInput}.${b64url(signature)}`
  } catch {
    throw new GoogleAuthError('SIGN_FAILED', 'Failed to sign service account JWT with RSA-SHA256')
  }
}

export interface GoogleSheetsAuthOptions {
  fetch?: typeof globalThis.fetch
  scope?: string
  expiryMarginMs?: number
  now?: () => number
}

export interface GoogleSheetsAuth {
  getAccessToken(forceRefresh?: boolean): Promise<string>
  invalidate(): void
}

export function createGoogleSheetsAuth(
  serviceAccount: string | GoogleServiceAccount,
  options: GoogleSheetsAuthOptions = {},
): GoogleSheetsAuth {
  const sa = parseServiceAccountJson(serviceAccount)
  const fetchFn = options.fetch ?? globalThis.fetch
  const scope = options.scope ?? GOOGLE_SHEETS_READONLY_SCOPE
  const expiryMarginMs = Math.max(0, options.expiryMarginMs ?? DEFAULT_EXPIRY_MARGIN_MS)
  const now = options.now ?? (() => Date.now())

  let cached: { token: string; expiresAtMs: number } | null = null
  let inflight: Promise<string> | null = null

  async function exchangeToken(): Promise<string> {
    const nowMs = now()
    const jwt = signServiceAccountJwt(sa, { scope, nowSec: Math.floor(nowMs / 1000) })
    const tokenUri = sa.token_uri || DEFAULT_GOOGLE_TOKEN_URI
    const body = new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: jwt,
    }).toString()

    let response: Response
    try {
      response = await fetchFn(tokenUri, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body,
      })
    } catch {
      throw new GoogleAuthError('TOKEN_HTTP_ERROR', 'OAuth2 token request failed due to a network error')
    }

    if (!response.ok) {
      let errorCode = ''
      try {
        const payload = (await response.json()) as Record<string, unknown>
        if (typeof payload.error === 'string') errorCode = ` (${payload.error})`
      } catch {
        // Ignore unreadable error bodies
      }
      throw new GoogleAuthError(
        'TOKEN_HTTP_ERROR',
        `OAuth2 token exchange rejected with HTTP ${response.status}${errorCode}`,
        response.status,
      )
    }

    let data: unknown
    try {
      data = await response.json()
    } catch {
      throw new GoogleAuthError('INVALID_TOKEN_RESPONSE', 'OAuth2 token response was not valid JSON')
    }

    const record = data as Record<string, unknown>
    const accessToken = typeof record.access_token === 'string' ? record.access_token.trim() : ''
    const expiresInSec = typeof record.expires_in === 'number' && Number.isFinite(record.expires_in) && record.expires_in > 0
      ? record.expires_in
      : DEFAULT_TOKEN_TTL_SEC

    if (!accessToken) {
      throw new GoogleAuthError('INVALID_TOKEN_RESPONSE', 'OAuth2 token response did not include an access_token')
    }

    cached = {
      token: accessToken,
      expiresAtMs: now() + expiresInSec * 1000,
    }
    return accessToken
  }

  return {
    async getAccessToken(forceRefresh = false): Promise<string> {
      const currentMs = now()
      if (!forceRefresh && cached && currentMs < cached.expiresAtMs - expiryMarginMs) {
        return cached.token
      }
      if (forceRefresh) cached = null
      if (!inflight) {
        inflight = exchangeToken().finally(() => {
          inflight = null
        })
      }
      return inflight
    },
    invalidate() {
      cached = null
    },
  }
}
