// Shared OIDC provider (@siso-blocks/host/src/oidc.ts): schema allowlist, cross-schema and cross-app code refusal,
// PKCE enforcement when required, groups opt-in, revokeUser schema scoping, and the docs 0001 -> 0002 upgrade path.
import { createHash, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createOidcProvider, migrateBlock, OidcError, sha256, type Claims, type OidcClient } from "../src/index.ts";
import { freshDatabase, type TestDb } from "../testkit/index.ts";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const DOCS_MIGRATIONS = join(ROOT, "docs", "migrations");
const SSO_MIGRATIONS = join(ROOT, "sso", "migrations");

const pkce = () => {
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  return { verifier, challenge };
};

const claims: Claims = {
  sub: "42",
  email: "lan@example.test",
  email_verified: true,
  name: "Lan",
  preferred_username: "lan",
  groups: ["CEO"],
};

describe("createOidcProvider schema allowlist", () => {
  it("accepts only 'sso' and 'docs' and throws on anything else", () => {
    expect(createOidcProvider("sso").schema).toBe("sso");
    expect(createOidcProvider("docs").schema).toBe("docs");
    for (const bad of ["", "other", "public", "toString", "__proto__", "constructor", "sso; DROP TABLE oidc_keys;--", "DOCS", null, undefined, 123]) {
      expect(() => createOidcProvider(bad as never)).toThrow(/unsupported schema/);
    }
  });
});

describe("shared OIDC provider on real Postgres (docs and sso schemas)", () => {
  let db: TestDb;
  const ssoOidc = createOidcProvider("sso", { groups: true });
  const docsOidc = createOidcProvider("docs", {
    groups: false,
    expiredRequestMessage: "Yêu cầu đăng nhập đã hết hạn hoặc đã dùng. Mở lại Tài liệu.",
  });

  beforeAll(async () => {
    db = await freshDatabase("blocks_host_oidc");
    await migrateBlock(db.pool, { id: "docs", migrationsDir: DOCS_MIGRATIONS, mount() {} });
    await migrateBlock(db.pool, { id: "sso", migrationsDir: SSO_MIGRATIONS, mount() {} });
  });
  afterAll(async () => {
    await db?.drop();
  });

  it("discovery advertises groups only when enabled", () => {
    const d = docsOidc.discovery("http://issuer.test/oidc/docs", "http://docs.test/oidc/docs/authorize");
    expect(d.scopes_supported).toEqual(["openid", "profile", "email"]);
    expect(d.claims_supported).toEqual(["sub", "email", "email_verified", "name", "preferred_username"]);

    const s = ssoOidc.discovery("http://issuer.test/oidc/mail", "http://mail.test/oidc/mail/authorize");
    expect(s.scopes_supported).toContain("groups");
    expect(s.claims_supported).toContain("groups");
  });

  it("a code issued in one schema is refused by the other, even with identical client details", async () => {
    const sharedClient: OidcClient = {
      app: "shared-app",
      clientId: "same-client",
      clientSecret: "synthetic-client-secret",
      redirectUris: ["https://app.test/callback"],
      requirePkce: true,
    };
    const p1 = pkce();
    const ssoReq = await ssoOidc.startAuthorize(db.pool, sharedClient, {
      client_id: sharedClient.clientId,
      redirect_uri: sharedClient.redirectUris[0],
      response_type: "code",
      scope: "openid profile email",
      code_challenge: p1.challenge,
      code_challenge_method: "S256",
    });
    const ssoCode = new URL(await ssoOidc.approve(db.pool, ssoReq, claims)).searchParams.get("code")!;
    await expect(
      docsOidc.exchange(db.pool, sharedClient, "http://issuer.test", {
        grant_type: "authorization_code",
        code: ssoCode,
        redirect_uri: sharedClient.redirectUris[0],
        client_id: sharedClient.clientId,
        client_secret: sharedClient.clientSecret,
        code_verifier: p1.verifier,
      }, async () => true),
    ).rejects.toMatchObject({ status: 400, error: "invalid_grant", message: "unknown code" });

    const p2 = pkce();
    const docsReq = await docsOidc.startAuthorize(db.pool, sharedClient, {
      client_id: sharedClient.clientId,
      redirect_uri: sharedClient.redirectUris[0],
      response_type: "code",
      scope: "openid profile email",
      code_challenge: p2.challenge,
      code_challenge_method: "S256",
    });
    const docsCode = new URL(await docsOidc.approve(db.pool, docsReq, claims)).searchParams.get("code")!;
    await expect(
      ssoOidc.exchange(db.pool, sharedClient, "http://issuer.test", {
        grant_type: "authorization_code",
        code: docsCode,
        redirect_uri: sharedClient.redirectUris[0],
        client_id: sharedClient.clientId,
        client_secret: sharedClient.clientSecret,
        code_verifier: p2.verifier,
      }, async () => true),
    ).rejects.toMatchObject({ status: 400, error: "invalid_grant", message: "unknown code" });

    // Each code still exchanges in its own schema; docs omits groups even if claims carried them.
    const docsOut = await docsOidc.exchange(db.pool, sharedClient, "http://issuer.test", {
      grant_type: "authorization_code",
      code: docsCode,
      redirect_uri: sharedClient.redirectUris[0],
      client_id: sharedClient.clientId,
      client_secret: sharedClient.clientSecret,
      code_verifier: p2.verifier,
    }, async () => true);
    const docsPayload = JSON.parse(Buffer.from(docsOut.id_token.split(".")[1]!, "base64url").toString());
    expect(docsPayload.groups).toBeUndefined();

    const ssoOut = await ssoOidc.exchange(db.pool, sharedClient, "http://issuer.test", {
      grant_type: "authorization_code",
      code: ssoCode,
      redirect_uri: sharedClient.redirectUris[0],
      client_id: sharedClient.clientId,
      client_secret: sharedClient.clientSecret,
      code_verifier: p1.verifier,
    }, async () => true);
    const ssoPayload = JSON.parse(Buffer.from(ssoOut.id_token.split(".")[1]!, "base64url").toString());
    expect(ssoPayload.groups).toEqual(["CEO"]);
  });

  it("a code and token from one app in sso are refused by another app", async () => {
    const appA: OidcClient = { app: "mail", clientId: "c-mail", clientSecret: "synthetic-mail-secret", redirectUris: ["https://mail.test/cb"], requirePkce: false };
    const appB: OidcClient = { app: "social", clientId: "c-social", clientSecret: "synthetic-social-secret", redirectUris: ["https://social.test/cb"], requirePkce: false };
    const req = await ssoOidc.startAuthorize(db.pool, appA, { client_id: appA.clientId, redirect_uri: appA.redirectUris[0], response_type: "code", scope: "openid" });
    const code = new URL(await ssoOidc.approve(db.pool, req, claims)).searchParams.get("code")!;
    await expect(
      ssoOidc.exchange(db.pool, appB, "http://issuer.test", { grant_type: "authorization_code", code, redirect_uri: appA.redirectUris[0], client_id: appB.clientId, client_secret: appB.clientSecret }, async () => true),
    ).rejects.toMatchObject({ status: 400, error: "invalid_grant", message: "unknown code" });
    const tok = await ssoOidc.exchange(db.pool, appA, "http://issuer.test", { grant_type: "authorization_code", code, redirect_uri: appA.redirectUris[0], client_id: appA.clientId, client_secret: appA.clientSecret }, async () => true);
    await expect(ssoOidc.userinfo(db.pool, appB.app, `Bearer ${tok.access_token}`)).rejects.toBeInstanceOf(OidcError);
    expect(await ssoOidc.userinfo(db.pool, appA.app, `Bearer ${tok.access_token}`)).toMatchObject({ sub: "42" });
  });

  it("requirePkce: true refuses exchange when stored code_challenge is NULL", async () => {
    const docsClient: OidcClient = { app: "docs", clientId: "affine", clientSecret: "synthetic-client-secret", redirectUris: ["https://docs.test/oauth/callback"], requirePkce: true };
    const reqId = "legacy-null-challenge";
    await db.pool.query(
      `INSERT INTO docs.oidc_requests(id, app, client_id, redirect_uri, scope, code_challenge, expires_at)
       VALUES ($1,'docs',$2,$3,'openid',NULL, now() + interval '10 minutes')`,
      [reqId, docsClient.clientId, docsClient.redirectUris[0]],
    );
    const code = new URL(await docsOidc.approve(db.pool, reqId, claims)).searchParams.get("code")!;
    await expect(
      docsOidc.exchange(db.pool, docsClient, "http://issuer.test", {
        grant_type: "authorization_code",
        code,
        redirect_uri: docsClient.redirectUris[0],
        client_id: docsClient.clientId,
        client_secret: docsClient.clientSecret,
        code_verifier: "x".repeat(43),
      }, async () => true),
    ).rejects.toMatchObject({ status: 400, error: "invalid_grant", message: "PKCE verification failed" });
  });

  it("docs keeps its Vietnamese error text and revokeUser works without gate_sessions", async () => {
    await expect(docsOidc.approve(db.pool, "missing", claims)).rejects.toMatchObject({
      status: 400,
      message: "Yêu cầu đăng nhập đã hết hạn hoặc đã dùng. Mở lại Tài liệu.",
    });
    await expect(ssoOidc.approve(db.pool, "missing", claims)).rejects.toMatchObject({
      status: 400,
      message: "Yêu cầu đăng nhập đã hết hạn hoặc đã dùng. Mở lại ứng dụng.",
    });
    await db.pool.query(
      "INSERT INTO sso.gate_sessions(token_hash, app, user_id, expires_at) VALUES ($1,'watch','42', now() + interval '1 hour')",
      [sha256("test-gate-session")],
    );
    expect(await docsOidc.revokeUser(db.pool, "42")).toBe(1);
    expect(await ssoOidc.revokeUser(db.pool, "42")).toBe(3);
  });

  it("docs migration 0002_oidc_shared.sql keeps an open request, an issued code, a token, and old-style inserts working", async () => {
    const upDb = await freshDatabase("blocks_docs_mig0002");
    try {
      // Simulate an existing installation that only ran 0001_docs.sql.
      const c = await upDb.pool.connect();
      try {
        await c.query("CREATE SCHEMA docs");
        await c.query("CREATE TABLE docs.block_migrations (version text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())");
        await c.query("BEGIN");
        await c.query("SET LOCAL search_path TO docs, public");
        await c.query(readFileSync(join(DOCS_MIGRATIONS, "0001_docs.sql"), "utf8"));
        await c.query("INSERT INTO docs.block_migrations(version) VALUES ('0001_docs.sql')");
        await c.query("COMMIT");
      } finally {
        c.release();
      }

      const docsClient: OidcClient = { app: "docs", clientId: "affine", clientSecret: "synthetic-client-secret", redirectUris: ["http://docs.test/oauth/callback"], requirePkce: true };
      const pOpen = pkce();
      const pCode = pkce();
      const rawCode = "pre-migration-code-value-0123456789";
      const rawToken = "pre-migration-token-value-0123456789";

      await upDb.pool.query(
        `INSERT INTO docs.oidc_requests(id, client_id, redirect_uri, scope, state, nonce, code_challenge, code_challenge_method, expires_at)
         VALUES ('open-req',$1,$2,'openid profile email','st-open','n-open',$3,'S256', now() + interval '10 minutes')`,
        [docsClient.clientId, docsClient.redirectUris[0], pOpen.challenge],
      );
      await upDb.pool.query(
        `INSERT INTO docs.oidc_requests(id, client_id, redirect_uri, scope, state, nonce, code_challenge, code_challenge_method, expires_at, used_at)
         VALUES ('used-req',$1,$2,'openid profile email','st-code','n-code',$3,'S256', now() + interval '10 minutes', now())`,
        [docsClient.clientId, docsClient.redirectUris[0], pCode.challenge],
      );
      await upDb.pool.query(
        `INSERT INTO docs.oidc_codes(code_hash, request_id, user_id, claims, expires_at)
         VALUES ($1,'used-req','42',$2, now() + interval '60 seconds')`,
        [sha256(rawCode), claims],
      );
      await upDb.pool.query(
        `INSERT INTO docs.oidc_tokens(token_hash, code_hash, user_id, claims, expires_at)
         VALUES ($1,$2,'42',$3, now() + interval '300 seconds')`,
        [sha256(rawToken), sha256(rawCode), claims],
      );

      // Apply 0002 via migrateBlock.
      const res = await migrateBlock(upDb.pool, { id: "docs", migrationsDir: DOCS_MIGRATIONS, mount() {} });
      expect(res.applied).toEqual(["0002_oidc_shared.sql"]);

      // Old-style INSERT (old code still running during rolling deploy) still works.
      await upDb.pool.query(
        `INSERT INTO docs.oidc_requests(id, client_id, redirect_uri, scope, code_challenge, code_challenge_method, expires_at)
         VALUES ('old-code-req',$1,$2,'openid',$3,'S256', now() + interval '10 minutes')`,
        [docsClient.clientId, docsClient.redirectUris[0], pOpen.challenge],
      );
      expect((await upDb.pool.query("SELECT app FROM docs.oidc_requests WHERE id='old-code-req'")).rows[0].app).toBe("docs");

      // Existing open request can be approved and exchanged with the new shared provider.
      const openCode = new URL(await docsOidc.approve(upDb.pool, "open-req", claims)).searchParams.get("code")!;
      const openTok = await docsOidc.exchange(upDb.pool, docsClient, "http://issuer.test/oidc/docs", {
        grant_type: "authorization_code",
        code: openCode,
        redirect_uri: docsClient.redirectUris[0],
        client_id: docsClient.clientId,
        client_secret: docsClient.clientSecret,
        code_verifier: pOpen.verifier,
      }, async () => true);
      expect(openTok.access_token).toBeTruthy();

      // Existing pre-migration code can still be exchanged.
      const preTok = await docsOidc.exchange(upDb.pool, docsClient, "http://issuer.test/oidc/docs", {
        grant_type: "authorization_code",
        code: rawCode,
        redirect_uri: docsClient.redirectUris[0],
        client_id: docsClient.clientId,
        client_secret: docsClient.clientSecret,
        code_verifier: pCode.verifier,
      }, async () => true);
      expect(preTok.access_token).toBeTruthy();

      // Existing pre-migration access token still works at userinfo.
      expect(await docsOidc.userinfo(upDb.pool, "docs", `Bearer ${rawToken}`)).toMatchObject({ sub: "42", email: "lan@example.test" });
    } finally {
      await upDb.drop();
    }
  });
});
