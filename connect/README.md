# `@siso-blocks/connect` — Doors to Outside Services

A small, self-contained package that knows nothing about `bos/` or any workspace. It uses only Web Standards (`fetch`, `crypto.subtle`, `Request`, `Response`, `URL`), so the same code runs unchanged in Node and on Cloudflare Workers.

## Building Blocks

1. **OAuth 2 with PKCE (`src/oauth.ts`)** — `createOAuthBroker(...)`
   - `begin({ accountId, scopes })` creates a `S256` PKCE challenge + single-use `state`.
   - `comeBack({ code, state })` consumes `state` once, enforces TTL, exchanges the code, and saves tokens into the handed-in `ConnectStore` (sealed by the host via `sealedStore()`).
   - `token(accountId)` returns a valid access token; ten simultaneous callers trigger **one** refresh.
   - `end(accountId)` revokes at the provider's revocation endpoint and deletes locally.
2. **Webhooks (`src/webhook.ts`)** — `createWebhookHandler(...)`
   - Verifies the raw-byte signature **before** parsing JSON.
   - Refuses timestamps older than 5 minutes (`maxAgeSec = 300`).
   - Runs every event once through a `OnceGate` (the app hands in Bedrock's `do-once` over its own table).
   - Answers `200` only when `onEvent` is done. Work that threw is answered `500`, so the sender delivers the event again: a payment is never lost to a crash. Work must be safe to run twice.
3. **Cursor Sync (`src/sync.ts`)** — `createSyncRunner(...)`
   - Stores a cursor per account, honours `Retry-After` (seconds or HTTP-date), and waits longer after each failure (an hour at most) and never gives up on an outage. Only a connection that was closed on the other side stops and waits for a person, with a plain bilingual explanation.

## How to Add a Provider (One Small File)

Create `src/providers/<name>.ts` and export it from `src/index.ts` and `package.json`:

```ts
// origin: siso build. <Provider name> provider.
import type { ProviderSpec } from '../provider.ts'
import type { VerifyResult } from '../webhook.ts'

export const myProvider: ProviderSpec = {
  id: 'my-service',
  name: 'My Service',
  auth: 'oauth2', // 'oauth2' | 'keys' | 'webhook'
  capabilities: ['webhooks', 'sync'],
  oauth: {
    authorizeUrl: 'https://example.com/oauth/authorize',
    tokenUrl: 'https://example.com/oauth/token',
    revokeUrl: 'https://example.com/oauth/revoke',
    defaultScopes: ['read'],
  },
}

// Optional: raw-byte signature verifier (called BEFORE body parsing).
export async function verifyMyWebhook(request: Request, raw: Uint8Array<ArrayBuffer>, secret: string): Promise<VerifyResult> {
  // Verify HMAC via src/crypto.ts (`hmacSha256`, `equalBytes`), return { ok: true, event: { id, timestampMs } }.
}
```

### Rules for Every Provider File
- **No workspace imports** (`bos/` is off limits) and **no Node-only built-ins** (`node:*` stays in tests only).
- **Accept `apiBase` and `fetch`** so every test runs against a pretend HTTP server on `127.0.0.1` — never a real account or real key.
- **Plain bilingual errors** (`ConnectError(code, [en, vi])`) and `parseRetryAfter()` on `429`/`503`.
- **Re-export** in `src/index.ts` and add a subpath entry in `package.json`, then add a test in `test/`.
