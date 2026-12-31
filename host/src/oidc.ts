// Shared minimal OpenID Connect provider (authorization code, RS256 id_tokens, PKCE S256 required per client or verified
// whenever sent). Codes and tokens are random 32 bytes stored as sha256 hashes; a code works once for 60 seconds, and a
// replayed code revokes every token it issued. Parameterized strictly over the two known block schemas ("sso" | "docs").
import { createHash, createPrivateKey, generateKeyPairSync, randomBytes, sign, timingSafeEqual, type JsonWebKeyInput } from "node:crypto";
// The JWK createPrivateKey takes: node's own JsonWebKey on @types/node 24, WebCrypto's on 26 (each version's export()
// returns the same one), so the key typechecks on both.
type JsonWebKey = JsonWebKeyInput["key"];
import type pg from "pg";

export const REQUEST_TTL_S = 600;
export const CODE_TTL_S = 60;
export const TOKEN_TTL_S = 300;

const SCHEMAS = { sso: "sso", docs: "docs" } as const;
export type OidcSchema = keyof typeof SCHEMAS;

export type Claims = {
  sub: string;
  email: string;
  email_verified: true;
  name: string;
  preferred_username: string;
  groups?: string[];
};

export type OidcClient = {
  app: string;
  clientId: string;
  clientSecret: string;
  /** Exact redirect URIs the client may use (no prefix or pattern match: never an open redirector). */
  redirectUris: string[];
  /** true: a request without an S256 challenge is refused, and exchange requires a verified challenge. */
  requirePkce: boolean;
};

export class OidcError extends Error {
  readonly status: number;
  readonly error: string;
  constructor(status: number, error: string, description: string) {
    super(description);
    this.status = status;
    this.error = error;
  }
}

export type TokenInput = {
  grant_type?: string;
  code?: string;
  redirect_uri?: string;
  client_id?: string;
  client_secret?: string;
  code_verifier?: string;
  basic?: string | undefined;
};

export type OidcProviderOptions = {
  /** Advertise and emit the optional `groups` scope/claim (sso: true; docs: false). Default false. */
  groups?: boolean;
  /** Message returned when an authorization request is expired or already used. */
  expiredRequestMessage?: string;
};

type Key = { kid: string; private_jwk: JsonWebKey; public_jwk: JsonWebKey };

export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
const b64url = (b: Buffer | string) => Buffer.from(b).toString("base64url");
export const randomToken = () => randomBytes(32).toString("base64url");

/** Basic credentials are form-urlencoded (RFC 6749 2.3.1): "+" is a space there, as Go's x/oauth2 writes it. */
const formDecode = (s: string) => decodeURIComponent(s.replace(/\+/g, " "));

/** Constant-time string compare (different lengths are simply unequal). */
export function sameSecret(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export function signJwt(key: Key, payload: Record<string, unknown>): string {
  const head = b64url(JSON.stringify({ alg: "RS256", typ: "JWT", kid: key.kid }));
  const body = b64url(JSON.stringify(payload));
  const sig = sign("sha256", Buffer.from(`${head}.${body}`), createPrivateKey({ key: key.private_jwk, format: "jwk" }));
  return `${head}.${body}.${b64url(sig)}`;
}

/**
 * Create an OpenID Connect provider bound to one of the two fixed block schemas ("sso" or "docs").
 * Throws if passed any other schema name so untrusted strings never reach SQL.
 */
export function createOidcProvider(schema: OidcSchema, options: OidcProviderOptions = {}) {
  if (typeof schema !== "string" || !Object.hasOwn(SCHEMAS, schema)) {
    throw new Error(`oidc: unsupported schema "${String(schema)}" (expected "sso" or "docs")`);
  }
  const s: OidcSchema = SCHEMAS[schema];
  const includeGroups = options.groups ?? false;
  const expiredRequestMessage = options.expiredRequestMessage ?? "Yêu cầu đăng nhập đã hết hạn hoặc đã dùng. Mở lại ứng dụng.";

  function discovery(issuer: string, authorizeUrl: string) {
    return {
      issuer,
      authorization_endpoint: authorizeUrl,
      token_endpoint: `${issuer}/token`,
      userinfo_endpoint: `${issuer}/userinfo`,
      jwks_uri: `${issuer}/jwks`,
      response_types_supported: ["code"],
      grant_types_supported: ["authorization_code"],
      subject_types_supported: ["public"],
      id_token_signing_alg_values_supported: ["RS256"],
      scopes_supported: includeGroups ? ["openid", "profile", "email", "groups"] : ["openid", "profile", "email"],
      token_endpoint_auth_methods_supported: ["client_secret_post", "client_secret_basic"],
      code_challenge_methods_supported: ["S256"],
      claims_supported: includeGroups
        ? ["sub", "email", "email_verified", "name", "preferred_username", "groups"]
        : ["sub", "email", "email_verified", "name", "preferred_username"],
    };
  }

  /** The active signing key; made on first use (RSA 2048), race-safe across processes. */
  async function signingKey(pool: pg.Pool): Promise<Key> {
    const current = async () =>
      (await pool.query<Key>(
        `SELECT k.kid, k.private_jwk, k.public_jwk FROM ${s}.oidc_keys k JOIN ${s}.settings st ON st.key='signing_kid' AND st.value #>> '{}' = k.kid`,
      )).rows[0];
    const found = await current();
    if (found) return found;
    const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
    const kid = randomBytes(8).toString("hex");
    const pub = { ...publicKey.export({ format: "jwk" }), kid, alg: "RS256", use: "sig" };
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(`SELECT pg_advisory_xact_lock(hashtext('${s}.signing_kid'))`);
      const again = await client.query(`SELECT 1 FROM ${s}.settings WHERE key='signing_kid'`);
      if (!again.rowCount) {
        await client.query(`INSERT INTO ${s}.oidc_keys(kid, private_jwk, public_jwk) VALUES ($1,$2,$3)`, [kid, privateKey.export({ format: "jwk" }), pub]);
        await client.query(`INSERT INTO ${s}.settings(key, value) VALUES ('signing_kid', to_jsonb($1::text))`, [kid]);
      }
      await client.query("COMMIT");
    } catch (e) {
      await client.query("ROLLBACK");
      throw e;
    } finally {
      client.release();
    }
    return (await current())!;
  }

  async function jwks(pool: pg.Pool) {
    const keys = (await pool.query<{ public_jwk: JsonWebKey }>(`SELECT public_jwk FROM ${s}.oidc_keys ORDER BY created_at`)).rows;
    return { keys: keys.map((k) => k.public_jwk) };
  }

  /** GET /authorize: check the client and redirect exactly, then park the request. Returns the request id. */
  async function startAuthorize(pool: pg.Pool, client: OidcClient, q: Record<string, string | undefined>): Promise<string> {
    // A wrong client or redirect is never redirected to (it would turn us into an open redirector): plain 400.
    if (!q.client_id || !sameSecret(q.client_id, client.clientId)) throw new OidcError(400, "invalid_client", "Ứng dụng không được phép (client_id sai)");
    if (!q.redirect_uri || !client.redirectUris.includes(q.redirect_uri)) throw new OidcError(400, "invalid_request", "redirect_uri không khớp");
    if (q.response_type !== "code") throw new OidcError(400, "unsupported_response_type", "Chỉ hỗ trợ response_type=code");
    const scope = (q.scope ?? "").split(/\s+/).filter(Boolean);
    if (!scope.includes("openid")) throw new OidcError(400, "invalid_scope", "Thiếu scope openid");
    const challenge = q.code_challenge ?? null;
    if (challenge !== null || q.code_challenge_method) {
      if (!challenge || q.code_challenge_method !== "S256") {
        throw new OidcError(400, "invalid_request", client.requirePkce ? "Cần PKCE S256" : "Chỉ hỗ trợ PKCE S256");
      }
      if (!/^[A-Za-z0-9_-]{43,128}$/.test(challenge)) throw new OidcError(400, "invalid_request", "code_challenge không hợp lệ");
    } else if (client.requirePkce) {
      throw new OidcError(400, "invalid_request", "Cần PKCE S256");
    }
    if ((q.state ?? "").length > 4096 || (q.nonce ?? "").length > 512) throw new OidcError(400, "invalid_request", "state/nonce quá dài");
    const id = randomToken();
    await pool.query(
      `INSERT INTO ${s}.oidc_requests(id, app, client_id, redirect_uri, scope, state, nonce, code_challenge, expires_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8, now() + make_interval(secs => $9))`,
      [id, client.app, client.clientId, q.redirect_uri, scope.join(" "), q.state ?? null, q.nonce ?? null, challenge, REQUEST_TTL_S],
    );
    // Housekeeping: requests, codes and tokens that can no longer be used.
    await pool.query(`DELETE FROM ${s}.oidc_tokens WHERE expires_at < now() - interval '1 day'`);
    await pool.query(
      `DELETE FROM ${s}.oidc_codes c WHERE c.expires_at < now() - interval '1 day' AND NOT EXISTS (SELECT 1 FROM ${s}.oidc_tokens t WHERE t.code_hash=c.code_hash)`,
    );
    await pool.query(
      `DELETE FROM ${s}.oidc_requests r WHERE r.expires_at < now() - interval '1 day' AND NOT EXISTS (SELECT 1 FROM ${s}.oidc_codes c WHERE c.request_id=r.id)`,
    );
    return id;
  }

  /** A parked, unexpired, unused request: which app it is for (the approve step checks the person's role for it). */
  async function pendingRequest(pool: pg.Pool, requestId: string): Promise<{ app: string } | null> {
    return (await pool.query<{ app: string }>(
      `SELECT app FROM ${s}.oidc_requests WHERE id=$1 AND used_at IS NULL AND expires_at > now()`,
      [requestId],
    )).rows[0] ?? null;
  }

  /** The signed-in person approves a parked request: one-use, unexpired. Returns where to send the browser. */
  async function approve(pool: pg.Pool, requestId: string, claims: Claims): Promise<string> {
    const req = (await pool.query<{ id: string; redirect_uri: string; state: string | null }>(
      `UPDATE ${s}.oidc_requests SET used_at=now() WHERE id=$1 AND used_at IS NULL AND expires_at > now() RETURNING id, redirect_uri, state`,
      [requestId],
    )).rows[0];
    if (!req) throw new OidcError(400, "invalid_request", expiredRequestMessage);
    const code = randomToken();
    await pool.query(
      `INSERT INTO ${s}.oidc_codes(code_hash, request_id, user_id, claims, expires_at) VALUES ($1,$2,$3,$4, now() + make_interval(secs => $5))`,
      [sha256(code), req.id, claims.sub, claims, CODE_TTL_S],
    );
    const url = new URL(req.redirect_uri);
    url.searchParams.set("code", code);
    if (req.state !== null) url.searchParams.set("state", req.state);
    return url.toString();
  }

  /** POST /token. stillActive(sub) re-asks the host at exchange time (a person deactivated after approve gets nothing). */
  async function exchange(
    pool: pg.Pool,
    client: OidcClient,
    issuer: string,
    input: TokenInput,
    stillActive: (sub: string) => Promise<boolean>,
  ) {
    let id = input.client_id;
    let secret = input.client_secret;
    if (input.basic) {
      const raw = Buffer.from(input.basic, "base64").toString("utf8");
      const i = raw.indexOf(":");
      if (i > 0) {
        id = formDecode(raw.slice(0, i));
        secret = formDecode(raw.slice(i + 1));
      }
    }
    if (!id || !secret || !sameSecret(id, client.clientId) || !sameSecret(secret, client.clientSecret)) {
      throw new OidcError(401, "invalid_client", "client authentication failed");
    }
    if (input.grant_type !== "authorization_code") throw new OidcError(400, "unsupported_grant_type", "authorization_code only");
    if (!input.code) throw new OidcError(400, "invalid_request", "code missing");
    const codeHash = sha256(input.code);
    const row = (await pool.query<{
      request_id: string; user_id: string; claims: Claims; expired: boolean; used: boolean; app: string;
      redirect_uri: string; nonce: string | null; code_challenge: string | null; scope: string;
    }>(
      `SELECT c.request_id, c.user_id, c.claims, c.expires_at < now() AS expired, c.used_at IS NOT NULL AS used, r.app,
              r.redirect_uri, r.nonce, r.code_challenge, r.scope
       FROM ${s}.oidc_codes c JOIN ${s}.oidc_requests r ON r.id=c.request_id WHERE c.code_hash=$1`,
      [codeHash],
    )).rows[0];
    // A code issued for another tool is unknown here: one tool's code never buys another tool's token.
    if (!row || row.app !== client.app) throw new OidcError(400, "invalid_grant", "unknown code");
    if (row.used) {
      await pool.query(`UPDATE ${s}.oidc_tokens SET revoked_at=now() WHERE code_hash=$1 AND revoked_at IS NULL`, [codeHash]);
      throw new OidcError(400, "invalid_grant", "code already used");
    }
    if (row.expired) throw new OidcError(400, "invalid_grant", "code expired");
    if (input.redirect_uri !== row.redirect_uri) throw new OidcError(400, "invalid_grant", "redirect_uri mismatch");
    if (client.requirePkce || row.code_challenge !== null) {
      const verifier = input.code_verifier ?? "";
      if (
        row.code_challenge === null ||
        !/^[A-Za-z0-9._~-]{43,128}$/.test(verifier) ||
        !sameSecret(b64url(createHash("sha256").update(verifier).digest()), row.code_challenge)
      ) {
        throw new OidcError(400, "invalid_grant", "PKCE verification failed");
      }
    }
    // Spend the code atomically: two concurrent exchanges cannot both pass.
    const spent = await pool.query(`UPDATE ${s}.oidc_codes SET used_at=now() WHERE code_hash=$1 AND used_at IS NULL`, [codeHash]);
    if (!spent.rowCount) {
      await pool.query(`UPDATE ${s}.oidc_tokens SET revoked_at=now() WHERE code_hash=$1 AND revoked_at IS NULL`, [codeHash]);
      throw new OidcError(400, "invalid_grant", "code already used");
    }
    if (!(await stillActive(row.user_id))) throw new OidcError(400, "invalid_grant", "user is not active");
    const key = await signingKey(pool);
    const now = Math.floor(Date.now() / 1000);
    const idToken = signJwt(key, {
      iss: issuer, sub: row.claims.sub, aud: client.clientId, iat: now, exp: now + TOKEN_TTL_S, auth_time: now,
      ...(row.nonce ? { nonce: row.nonce } : {}),
      email: row.claims.email, email_verified: true, name: row.claims.name, preferred_username: row.claims.preferred_username,
      ...(includeGroups && row.claims.groups ? { groups: row.claims.groups } : {}),
    });
    const accessToken = randomToken();
    await pool.query(
      `INSERT INTO ${s}.oidc_tokens(token_hash, app, code_hash, user_id, claims, expires_at) VALUES ($1,$2,$3,$4,$5, now() + make_interval(secs => $6))`,
      [sha256(accessToken), client.app, codeHash, row.user_id, row.claims, TOKEN_TTL_S],
    );
    return { access_token: accessToken, token_type: "Bearer", expires_in: TOKEN_TTL_S, id_token: idToken, scope: row.scope };
  }

  /** GET /userinfo with a Bearer access token issued to this app. */
  async function userinfo(pool: pg.Pool, app: string, authorization: string | undefined): Promise<Claims> {
    const m = /^Bearer\s+(\S+)$/i.exec(authorization ?? "");
    if (!m) throw new OidcError(401, "invalid_token", "bearer token missing");
    const row = (await pool.query<{ claims: Claims }>(
      `SELECT claims FROM ${s}.oidc_tokens WHERE token_hash=$1 AND app=$2 AND revoked_at IS NULL AND expires_at > now()`,
      [sha256(m[1]!), app],
    )).rows[0];
    if (!row) throw new OidcError(401, "invalid_token", "token unknown, expired or revoked");
    return row.claims;
  }

  /** End every token (and gate session on sso) we issued to a person (deactivation, lost role). */
  async function revokeUser(pool: pg.Pool, userId: string): Promise<number> {
    const a = (await pool.query(`UPDATE ${s}.oidc_tokens SET revoked_at=now() WHERE user_id=$1 AND revoked_at IS NULL`, [userId])).rowCount ?? 0;
    if (s !== "sso") return a;
    const b = (await pool.query("UPDATE sso.gate_sessions SET revoked_at=now() WHERE user_id=$1 AND revoked_at IS NULL", [userId])).rowCount ?? 0;
    return a + b;
  }

  return {
    schema: s,
    REQUEST_TTL_S,
    CODE_TTL_S,
    TOKEN_TTL_S,
    sha256,
    randomToken,
    sameSecret,
    signJwt,
    discovery,
    signingKey,
    jwks,
    startAuthorize,
    pendingRequest,
    approve,
    exchange,
    userinfo,
    revokeUser,
  };
}

export type OidcProvider = ReturnType<typeof createOidcProvider>;
