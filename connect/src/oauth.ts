// origin: siso build. Outbound OAuth 2 with PKCE (S256), single-use state, single-flight token refresh, and two-sided disconnect.
import { equalText, randomBytes, sha256Base64Url, toBase64Url } from './crypto.ts'
import { classifyHttpStatus, httpConnectError, malformedBodyError, networkTimeoutError, readSafeJsonResponse } from './http.ts'
import { ConnectError, type ConnectStore, type OAuthEndpoints } from './provider.ts'

export interface OAuthTokens {
  readonly accessToken: string
  readonly refreshToken?: string
  readonly expiresAt: number
  readonly tokenType: string
  readonly scope?: string
  readonly accountLabel?: string
  readonly needsReauth?: boolean
}

export interface PendingOAuth {
  readonly state: string
  readonly verifier: string
  readonly accountId: string
  readonly redirectUri: string
  readonly scopes: readonly string[]
  readonly createdAt: number
  readonly meta?: Record<string, string>
}

export interface OAuthConfig {
  readonly providerId: string
  readonly endpoints: OAuthEndpoints
  readonly clientId: string
  readonly clientSecret?: string
  readonly redirectUri: string
  readonly store: ConnectStore
  readonly fetch?: typeof fetch
  readonly now?: () => number
  /** Pending state expires after this many ms (default 10 minutes). */
  readonly stateTtlMs?: number
  /** Refresh token when fewer than this many ms remain (default 60 seconds). */
  readonly refreshBufferMs?: number
}

export interface OAuthStatus {
  readonly connected: boolean
  readonly expiresAt?: number
  readonly scope?: string
  readonly accountLabel?: string
  readonly needsReauth?: boolean
}

const DEFAULT_STATE_TTL = 10 * 60_000
const DEFAULT_REFRESH_BUFFER = 60_000

/**
 * Creates a standalone OAuth 2 PKCE broker for one provider.
 * Tokens are stored in the injected store (sealed by the host).
 * Concurrent calls to `token(accountId)` share a single in-flight refresh.
 */
export function createOAuthBroker(config: OAuthConfig) {
  const way = config.fetch ?? fetch
  const clock = config.now ?? Date.now
  const stateTtlMs = config.stateTtlMs ?? DEFAULT_STATE_TTL
  const refreshBufferMs = config.refreshBufferMs ?? DEFAULT_REFRESH_BUFFER
  const inFlight = new Map<string, Promise<OAuthTokens>>()

  const stateKey = (state: string) => `oauth/state/${config.providerId}/${state}`
  const tokenKey = (accountId: string) => `oauth/token/${config.providerId}/${accountId}`

  async function readTokens(accountId: string): Promise<OAuthTokens | null> {
    const raw = await config.store.get(tokenKey(accountId))
    if (!raw) return null
    try { return JSON.parse(raw) as OAuthTokens } catch { return null }
  }

  async function writeTokens(accountId: string, tokens: OAuthTokens): Promise<void> {
    await config.store.put(tokenKey(accountId), JSON.stringify(tokens))
  }

  async function exchange(params: Record<string, string>): Promise<Record<string, unknown>> {
    const body = new URLSearchParams({
      client_id: config.clientId,
      ...(config.clientSecret ? { client_secret: config.clientSecret } : {}),
      ...params,
    })
    let response: Response
    try {
      response = await way(config.endpoints.tokenUrl, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' },
        body: body.toString(),
        redirect: 'manual',
        signal: AbortSignal.timeout(15_000),
      })
    } catch {
      throw networkTimeoutError('oauth_network', ['Could not reach the sign-in service. Try again in a moment.', 'Không kết nối được dịch vụ đăng nhập. Hãy thử lại sau ít phút.'])
    }
    const jsonRes = await readSafeJsonResponse(response, { maxBytes: 200_000, nowMs: clock() })
    const parsed = jsonRes.ok ? jsonRes.data : {}
    if (!response.ok) {
      const errCode = typeof parsed.error === 'string' ? parsed.error : String(response.status)
      const info = classifyHttpStatus(response.status, { retryAfterHeader: response.headers.get('retry-after'), nowMs: clock() })
      const permanent = response.status === 400 || response.status === 401 || errCode === 'invalid_grant'
      if (permanent) {
        throw new ConnectError(
          'oauth_revoked',
          ['The connection expired or was revoked. Please sign in again.', 'Kết nối đã hết hạn hoặc bị thu hồi. Hãy đăng nhập lại.'],
          { status: response.status, errorClass: info.errorClass, retryable: false },
        )
      }
      throw httpConnectError('oauth', response.status, {
        code: 'oauth_failed',
        plain: info.plain,
        retryAfterHeader: response.headers.get('retry-after'),
        nowMs: clock(),
      })
    }
    if (!jsonRes.ok || typeof parsed.access_token !== 'string') {
      throw malformedBodyError('oauth', response.status)
    }
    return parsed
  }

  function parseTokenResponse(body: Record<string, unknown>, previous?: OAuthTokens): OAuthTokens {
    const expiresIn = typeof body.expires_in === 'number' && Number.isFinite(body.expires_in) ? body.expires_in : 3600
    const refreshToken = typeof body.refresh_token === 'string' && body.refresh_token ? body.refresh_token : previous?.refreshToken
    const scope = typeof body.scope === 'string' ? body.scope : previous?.scope
    return {
      accessToken: String(body.access_token),
      ...(refreshToken ? { refreshToken } : {}),
      expiresAt: clock() + Math.max(30, expiresIn) * 1000,
      tokenType: typeof body.token_type === 'string' ? body.token_type : 'Bearer',
      ...(scope ? { scope } : {}),
      ...(previous?.accountLabel ? { accountLabel: previous.accountLabel } : {}),
    }
  }

  async function refreshOnce(accountId: string, current: OAuthTokens): Promise<OAuthTokens> {
    if (!current.refreshToken) {
      await writeTokens(accountId, { ...current, needsReauth: true })
      throw new ConnectError('oauth_no_refresh', ['Access expired and cannot be renewed automatically. Please sign in again.', 'Quyền truy cập đã hết hạn và không thể tự gia hạn. Hãy đăng nhập lại.'])
    }
    const flightKey = `${config.providerId}:${accountId}`
    const running = inFlight.get(flightKey)
    if (running) return running

    const job = (async () => {
      // Re-check store inside single-flight in case another worker refreshed just before us.
      const latest = await readTokens(accountId)
      if (latest && !latest.needsReauth && latest.expiresAt - clock() > refreshBufferMs) return latest
      try {
        const body = await exchange({ grant_type: 'refresh_token', refresh_token: latest?.refreshToken ?? current.refreshToken! })
        const next = parseTokenResponse(body, latest ?? current)
        await writeTokens(accountId, next)
        return next
      } catch (error) {
        if (error instanceof ConnectError && error.code === 'oauth_revoked') {
          await writeTokens(accountId, { ...(latest ?? current), needsReauth: true })
        }
        throw error
      }
    })()

    inFlight.set(flightKey, job)
    try { return await job } finally { inFlight.delete(flightKey) }
  }

  return {
    /** Start an OAuth 2 PKCE flow: persists single-use state + verifier and returns the authorize URL. */
    async begin(options: { accountId: string; scopes?: readonly string[]; meta?: Record<string, string> }): Promise<{ url: string; state: string }> {
      const state = toBase64Url(randomBytes(24))
      const verifier = toBase64Url(randomBytes(32))
      const challenge = await sha256Base64Url(verifier)
      const scopes = options.scopes?.length ? options.scopes : config.endpoints.defaultScopes
      const pending: PendingOAuth = {
        state,
        verifier,
        accountId: options.accountId,
        redirectUri: config.redirectUri,
        scopes,
        createdAt: clock(),
        ...(options.meta ? { meta: options.meta } : {}),
      }
      await config.store.put(stateKey(state), JSON.stringify(pending))
      const url = new URL(config.endpoints.authorizeUrl)
      url.searchParams.set('response_type', 'code')
      url.searchParams.set('client_id', config.clientId)
      url.searchParams.set('redirect_uri', config.redirectUri)
      url.searchParams.set('state', state)
      url.searchParams.set('code_challenge', challenge)
      url.searchParams.set('code_challenge_method', 'S256')
      if (scopes.length) url.searchParams.set('scope', scopes.join(' '))
      for (const [k, v] of Object.entries(config.endpoints.extraAuthorizeParams ?? {})) {
        url.searchParams.set(k, v)
      }
      return { url: url.toString(), state }
    },

    /** Complete the OAuth 2 callback: consumes state once, validates expiry, exchanges code + verifier, saves tokens. */
    async comeBack(options: { code: string; state: string; /** Who is signed in where the answer came back. Not who began: refused, and nothing is exchanged. */ as?: string; accountLabel?: string }): Promise<{ accountId: string; tokens: OAuthTokens; meta?: Record<string, string> }> {
      if (!options.state || !options.code) {
        throw new ConnectError('oauth_bad_callback', ['The sign-in answer was incomplete. Please try connecting again.', 'Phản hồi đăng nhập không đầy đủ. Hãy thử kết nối lại.'], { status: 400 })
      }
      const raw = await config.store.take(stateKey(options.state))
      if (!raw) {
        throw new ConnectError('oauth_bad_state', ['This sign-in link was already used or expired. Start again.', 'Đường dẫn đăng nhập này đã dùng hoặc đã hết hạn. Hãy bắt đầu lại.'], { status: 400 })
      }
      let pending: PendingOAuth
      try { pending = JSON.parse(raw) as PendingOAuth } catch {
        throw new ConnectError('oauth_bad_state', ['This sign-in link could not be read. Start again.', 'Không đọc được đường dẫn đăng nhập này. Hãy bắt đầu lại.'], { status: 400 })
      }
      if (!equalText(pending.state, options.state) || clock() - pending.createdAt > stateTtlMs) {
        throw new ConnectError('oauth_expired_state', ['This sign-in link timed out. Please start again.', 'Phiên đăng nhập đã quá thời gian. Hãy bắt đầu lại.'], { status: 400 })
      }
      if (options.as !== undefined && options.as !== pending.accountId) {
        throw new ConnectError('oauth_someone_else', ['Somebody else started this sign-in. Start again as yourself.', 'Người khác đã bắt đầu lần đăng nhập này. Hãy tự bắt đầu lại.'], { status: 403 })
      }
      const body = await exchange({
        grant_type: 'authorization_code',
        code: options.code,
        redirect_uri: pending.redirectUri,
        code_verifier: pending.verifier,
      })
      const base = parseTokenResponse(body)
      const tokens: OAuthTokens = options.accountLabel ? { ...base, accountLabel: options.accountLabel } : base
      await writeTokens(pending.accountId, tokens)
      return { accountId: pending.accountId, tokens, ...(pending.meta ? { meta: pending.meta } : {}) }
    },

    /** Returns a valid access token, refreshing once even when many callers ask at the same moment. */
    async token(accountId: string): Promise<string> {
      const current = await readTokens(accountId)
      if (!current) {
        throw new ConnectError('oauth_disconnected', ['Not connected. Sign in first.', 'Chưa kết nối. Hãy đăng nhập trước.'])
      }
      if (current.needsReauth) {
        throw new ConnectError('oauth_revoked', ['The connection needs you to sign in again.', 'Kết nối này cần bạn đăng nhập lại.'])
      }
      if (current.expiresAt - clock() > refreshBufferMs) return current.accessToken
      const refreshed = await refreshOnce(accountId, current)
      return refreshed.accessToken
    },

    /** Disconnects on both sides: revokes the token remotely (if supported) and deletes it from our store. */
    async end(accountId: string): Promise<{ revoked: boolean }> {
      const current = await readTokens(accountId)
      await config.store.delete(tokenKey(accountId))
      if (!current || !config.endpoints.revokeUrl) return { revoked: false }
      const tokenToRevoke = current.refreshToken ?? current.accessToken
      try {
        const body = new URLSearchParams({
          token: tokenToRevoke,
          client_id: config.clientId,
          ...(config.clientSecret ? { client_secret: config.clientSecret } : {}),
        })
        const response = await way(config.endpoints.revokeUrl, {
          method: 'POST',
          headers: { 'content-type': 'application/x-www-form-urlencoded' },
          body: body.toString(),
          redirect: 'manual',
          signal: AbortSignal.timeout(10_000),
        })
        return { revoked: response.ok }
      } catch {
        return { revoked: false }
      }
    },

    /** Read connection status without exposing any token value. */
    async status(accountId: string): Promise<OAuthStatus> {
      const current = await readTokens(accountId)
      if (!current) return { connected: false }
      return {
        connected: !current.needsReauth,
        expiresAt: current.expiresAt,
        ...(current.scope ? { scope: current.scope } : {}),
        ...(current.accountLabel ? { accountLabel: current.accountLabel } : {}),
        ...(current.needsReauth ? { needsReauth: true } : {}),
      }
    },
  }
}

export type OAuthBroker = ReturnType<typeof createOAuthBroker>
