// The SSO block on real Postgres (a fresh database per file), behind the reference test host (@siso-blocks/host/testkit:
// its session guard and host adapter with users()). The tools themselves are stood in for by the exact requests
// their pinned versions make: listmonk 6.2.0 (go-oidc + x/oauth2: discovery, client_secret_basic first, nonce, no
// PKCE), Postiz 2.25.3 (generic OAuth: client_secret_post, userinfo email + sub, redirect FRONTEND_URL/settings) and
// Caddy forward_auth (X-Forwarded-Method / X-Forwarded-Uri, the tool's cookie) for changedetection.io.
import { createPublicKey, verify } from "node:crypto";
import { Hono } from "hono";
import type pg from "pg";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { migrateBlock } from "@siso-blocks/host";
import { blockHost, freshDatabase, onError, person as hostPerson, requireSession, type Person, type TestDb } from "@siso-blocks/host/testkit";
import { configFromEnv, createSsoBlock, safeNext, type SsoConfig } from "../src/server.ts";

let db: TestDb;
let pool: pg.Pool;
let app: Hono;

// A host that names itself: these suites were written for one whose wire ids, header and accounts say "demo". The defaults
// with no such words are asserted below ("defaults: ... neutral").
const OWN = { SSO_ID_PREFIX: "demo", SSO_EMAIL_DOMAIN: "team.example.com" };
const CFG: SsoConfig = configFromEnv({
  ...OWN,
  SSO_HOST_URL: "https://os.test",
  SSO_ISSUER_BASE: "http://host.docker.internal:5290",
  SSO_MAIL_PUBLIC_URL: "https://mail.test",
  SSO_MAIL_CLIENT_SECRET: "mail-secret-0123456789",
  SSO_SOCIAL_PUBLIC_URL: "https://social.test",
  SSO_SOCIAL_CLIENT_SECRET: "social-secret-0123456789",
  SSO_WATCH_PUBLIC_URL: "https://watch.test",
  SSO_PAPERLESS_PUBLIC_URL: "https://paperless.test",
  SSO_PAPERLESS_CLIENT_SECRET: "synthetic-paperless-client-only",
});
const MAIL = CFG.apps.find((a) => a.id === "mail")!;
const SOCIAL = CFG.apps.find((a) => a.id === "social")!;

const person = (username: string, role: string): Promise<Person> => hostPerson(pool, username, role);

const req = (path: string, init: RequestInit & { as?: Person; cookie?: string } = {}) => {
  const { as, cookie, ...rest } = init;
  const headers = new Headers(rest.headers);
  if (as || cookie) headers.set("cookie", [as?.cookie, cookie].filter(Boolean).join("; "));
  if (typeof rest.body === "string" && !headers.has("content-type")) headers.set("content-type", "application/json");
  return Promise.resolve(app.request(path, { ...rest, headers }));
};
const json = async (res: Response) => (await res.json()) as Record<string, any>;
const decode = (jwt: string) => JSON.parse(Buffer.from(jwt.split(".")[1]!, "base64url").toString());
const form = (o: Record<string, string>) => ({ headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(o).toString() });

/** The browser's walk: the tool sends it to authorize, the host's page approves as `who`. Returns the redirect URL. */
async function signIn(appId: "mail" | "social" | "paperless", who: Person, extra: Record<string, string> = {}) {
  const a = CFG.apps.find((a) => a.id === appId)!;
  const q = new URLSearchParams({
    client_id: a.clientId, response_type: "code", scope: "openid profile email",
    redirect_uri: `${a.publicUrl}${a.callbackPath}`, state: "st-1", ...extra,
  });
  const res = await req(`/oidc/${appId}/authorize?${q}`);
  expect(res.status).toBe(302);
  const loc = new URL(res.headers.get("location")!);
  expect(`${loc.origin}${loc.pathname}`).toBe("https://os.test/b/sso/vao");
  const approve = await req("/api/b/sso/approve", { method: "POST", as: who, body: JSON.stringify({ req: loc.searchParams.get("req") }) });
  return { status: approve.status, body: await json(approve) };
}

beforeAll(async () => {
  db = await freshDatabase("blocks_sso_test");
  pool = db.pool;
  const block = createSsoBlock({ config: CFG, peopleCacheMs: 0 });
  await migrateBlock(pool, block);
  app = new Hono();
  app.use("/api/*", requireSession(pool) as never);
  block.mount(app, blockHost(pool, {}));
  app.onError((e, c) => onError(e, c as never));
});
afterAll(async () => {
  await db?.drop();
});

describe("config: every tool is off until its env is set", () => {
  it("nothing set: no app; a short secret or a non-origin URL keeps that app off", () => {
    expect(configFromEnv({}).apps).toEqual([]);
    const c = configFromEnv({ SSO_MAIL_PUBLIC_URL: "https://m.test", SSO_MAIL_CLIENT_SECRET: "short", SSO_WATCH_PUBLIC_URL: "https://w.test/path" });
    expect(c.apps).toEqual([]);
  });
  it("defaults are neutral: no host's name in the wire ids, the gate header, the accounts or the sign-in pages", () => {
    const bare = configFromEnv({ SSO_MAIL_PUBLIC_URL: "https://m.test", SSO_MAIL_CLIENT_SECRET: "mail-secret-0123456789", SSO_PAPERLESS_PUBLIC_URL: "https://p.test", SSO_PAPERLESS_CLIENT_SECRET: "synthetic-paperless-client-only" });
    expect(bare.apps.map((a) => a.clientId)).toEqual(["blocks-paperless", "blocks-mail"]);
    expect(bare.apps[0]!.callbackPath).toBe("/accounts/oidc/blocks/login/callback/");
    expect(bare.idPrefix).toBe("blocks");
    expect(bare.emailDomain).toBe("example.invalid");
    expect(bare.hostName).toBe("Agency OS");
    expect(JSON.stringify(bare)).not.toMatch(new RegExp("si" + "so", "i"));
    expect(configFromEnv({ DOCS_EMAIL_DOMAIN: "docs.test", DOCS_HOST_NAME: "Acme" }).emailDomain).toBe("docs.test");
  });
  it("defaults: CEO + MARKETING, client demo-<app>, issuer from SSO_ISSUER_BASE; SSO_ID_PREFIX renames the wire ids", () => {
    expect(MAIL.roles).toEqual(["CEO", "MARKETING"]);
    expect(MAIL.clientId).toBe("demo-mail");
    expect(CFG.apps.find((a) => a.id === "paperless")!.callbackPath).toBe("/accounts/oidc/demo/login/callback/");
    const named = configFromEnv({ SSO_ID_PREFIX: "acme", SSO_MAIL_PUBLIC_URL: "https://m.test", SSO_MAIL_CLIENT_SECRET: "mail-secret-0123456789", SSO_PAPERLESS_PUBLIC_URL: "https://p.test", SSO_PAPERLESS_CLIENT_SECRET: "paper-secret-0123456789" });
    expect(named.apps.map((a) => a.clientId)).toEqual(["acme-paperless", "acme-mail"]);
    expect(named.apps[0]!.callbackPath).toBe("/accounts/oidc/acme/login/callback/");
    expect(MAIL.issuer).toBe("http://host.docker.internal:5290/oidc/mail");
    expect(CFG.apps.map((a) => a.id).sort()).toEqual(["mail", "paperless", "social", "watch"]);
  });
});

describe("who may open the tools (CEO and MARKETING only)", () => {
  let ceo: Person, mkt: Person, sale: Person;
  beforeAll(async () => {
    ceo = await person("tuan", "CEO");
    mkt = await person("mkt1", "MARKETING");
    sale = await person("sale1", "SALES");
  });

  it("the side nav's list: CEO and MARKETING see the three tools; a sales login sees none; no session is 401", async () => {
    expect((await json(await req("/api/b/sso/apps", { as: ceo }))).apps.map((a: { id: string }) => a.id).sort()).toEqual(["mail", "paperless", "social", "watch"]);
    const m = await json(await req("/api/b/sso/apps", { as: mkt }));
    expect(m.apps.find((a: { id: string }) => a.id === "watch")).toMatchObject({ url: "https://watch.test", tool: "changedetection.io" });
    expect((await json(await req("/api/b/sso/apps", { as: sale }))).apps).toEqual([]);
    expect((await req("/api/b/sso/apps")).status).toBe(401);
  });

  it("a sales login cannot sign in to listmonk (403, no code) nor get a changedetection ticket (403)", async () => {
    const r = await signIn("mail", sale, { nonce: "n1" });
    expect(r.status).toBe(403);
    expect(r.body.detail).toContain("listmonk");
    expect(r.body.redirect).toBeUndefined();
    const g = await req("/api/b/sso/ve", { method: "POST", as: sale, body: JSON.stringify({ app: "watch", next: "/" }) });
    expect(g.status).toBe(403);
    expect((await pool.query("SELECT count(*)::int AS n FROM sso.oidc_codes")).rows[0].n).toBe(0);
  });

  it("approve and ve need a host session (401 without)", async () => {
    expect((await req("/api/b/sso/approve", { method: "POST", body: "{}" })).status).toBe(401);
    expect((await req("/api/b/sso/ve", { method: "POST", body: "{}" })).status).toBe(401);
  });
});

describe("listmonk 6.2: OIDC as go-oidc + x/oauth2 call it", () => {
  let mkt: Person;
  beforeAll(async () => {
    mkt = await person("mkt2", "MARKETING");
  });

  it("discovery: issuer is the provider URL listmonk is given; the browser's authorize is on mail's own origin", async () => {
    const d = await json(await req("/oidc/mail/.well-known/openid-configuration"));
    expect(d.issuer).toBe(MAIL.issuer);
    expect(d.authorization_endpoint).toBe("https://mail.test/oidc/mail/authorize");
    expect(d.token_endpoint).toBe(`${MAIL.issuer}/token`);
    expect(d.jwks_uri).toBe(`${MAIL.issuer}/jwks`);
    expect(d.id_token_signing_alg_values_supported).toEqual(["RS256"]);
  });

  it("end to end: authorize (no PKCE) -> approve -> token with client_secret_basic -> id_token (iss, aud, nonce, RS256) -> userinfo", async () => {
    const r = await signIn("mail", mkt, { nonce: "nonce-abc", state: "eyJub25jZSI6Im4ifQ==" });
    expect(r.status).toBe(200);
    const back = new URL(r.body.redirect);
    expect(`${back.origin}${back.pathname}`).toBe("https://mail.test/auth/oidc");
    expect(back.searchParams.get("state")).toBe("eyJub25jZSI6Im4ifQ==");
    // x/oauth2 writes Basic credentials form-encoded (url.QueryEscape).
    const basic = Buffer.from(`${encodeURIComponent(MAIL.clientId)}:${encodeURIComponent(MAIL.clientSecret)}`).toString("base64");
    const tok = await req("/oidc/mail/token", {
      method: "POST", headers: { authorization: `Basic ${basic}`, "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ grant_type: "authorization_code", code: back.searchParams.get("code")!, redirect_uri: "https://mail.test/auth/oidc" }).toString(),
    });
    expect(tok.status).toBe(200);
    const t = await json(tok);
    const claims = decode(t.id_token);
    expect(claims).toMatchObject({ iss: MAIL.issuer, aud: "demo-mail", nonce: "nonce-abc", email: "mkt2@team.example.com", sub: mkt.id });
    const [h, p, sig] = t.id_token.split(".");
    const { keys } = await json(await req("/oidc/mail/jwks"));
    const key = createPublicKey({ key: keys.find((k: { kid: string }) => k.kid === JSON.parse(Buffer.from(h, "base64url").toString()).kid), format: "jwk" });
    expect(verify("sha256", Buffer.from(`${h}.${p}`), key, Buffer.from(sig, "base64url"))).toBe(true);
    const ui = await json(await req("/oidc/mail/userinfo", { headers: { authorization: `Bearer ${t.access_token}` } }));
    expect(ui).toMatchObject({ email: "mkt2@team.example.com", preferred_username: "mkt2" });
  });

  it("a wrong client id or a redirect that is not mail's callback is a plain 400 (never redirected to)", async () => {
    const base = { response_type: "code", scope: "openid", redirect_uri: "https://mail.test/auth/oidc" };
    expect((await req(`/oidc/mail/authorize?${new URLSearchParams({ ...base, client_id: "demo-social" })}`)).status).toBe(400);
    const evil = await req(`/oidc/mail/authorize?${new URLSearchParams({ ...base, client_id: "demo-mail", redirect_uri: "https://evil.test/auth/oidc" })}`);
    expect(evil.status).toBe(400);
    expect(evil.headers.get("location")).toBeNull();
  });

  it("a code is spent once; a replay revokes what the first use issued", async () => {
    const r = await signIn("mail", mkt, { nonce: "n2" });
    const code = new URL(r.body.redirect).searchParams.get("code")!;
    const body = { grant_type: "authorization_code", code, redirect_uri: "https://mail.test/auth/oidc", client_id: MAIL.clientId, client_secret: MAIL.clientSecret };
    const first = await json(await req("/oidc/mail/token", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(body).toString() }));
    const again = await req("/oidc/mail/token", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(body).toString() });
    expect(again.status).toBe(400);
    expect((await req("/oidc/mail/userinfo", { headers: { authorization: `Bearer ${first.access_token}` } })).status).toBe(401);
  });

  it("PKCE when a client sends it: a wrong verifier is refused", async () => {
    const challenge = "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM"; // RFC 7636 appendix B
    const r = await signIn("mail", mkt, { code_challenge: challenge, code_challenge_method: "S256" });
    const code = new URL(r.body.redirect).searchParams.get("code")!;
    const bad = await req("/oidc/mail/token", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ grant_type: "authorization_code", code, redirect_uri: "https://mail.test/auth/oidc", client_id: MAIL.clientId, client_secret: MAIL.clientSecret, code_verifier: "x".repeat(43) }).toString() });
    expect(bad.status).toBe(400);
    expect((await json(bad)).error_description).toContain("PKCE");
  });

  it("a person locked between approve and token gets nothing; a token outlives no role change", async () => {
    const p = await person("mkt3", "MARKETING");
    const r = await signIn("mail", p, { nonce: "n3" });
    await pool.query("UPDATE users SET active=false WHERE id=$1", [p.id]);
    const code = new URL(r.body.redirect).searchParams.get("code")!;
    const t = await req("/oidc/mail/token", { method: "POST", ...form({ grant_type: "authorization_code", code, redirect_uri: "https://mail.test/auth/oidc", client_id: MAIL.clientId, client_secret: MAIL.clientSecret }) });
    expect(t.status).toBe(400);
    const q = await person("mkt4", "MARKETING");
    const r2 = await signIn("mail", q, {});
    const tok = await json(await req("/oidc/mail/token", { method: "POST", ...form({ grant_type: "authorization_code", code: new URL(r2.body.redirect).searchParams.get("code")!, redirect_uri: "https://mail.test/auth/oidc", client_id: MAIL.clientId, client_secret: MAIL.clientSecret }) }));
    await pool.query("UPDATE users SET role='SALES' WHERE id=$1", [q.id]);
    expect((await req("/oidc/mail/userinfo", { headers: { authorization: `Bearer ${tok.access_token}` } })).status).toBe(401);
  });
});

describe("Postiz 2.25: generic OAuth (client_secret_post, userinfo email + sub)", () => {
  it("end to end with Postiz's own requests; mail's code buys nothing at social and mail's token reads nothing there", async () => {
    const mkt = await person("mkt5", "MARKETING");
    const r = await signIn("social", mkt, { state: "login" });
    expect(r.status).toBe(200);
    const back = new URL(r.body.redirect);
    expect(`${back.origin}${back.pathname}`).toBe("https://social.test/settings");
    const tok = await req("/oidc/social/token", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/json" }, body: new URLSearchParams({ grant_type: "authorization_code", client_id: SOCIAL.clientId, client_secret: SOCIAL.clientSecret, code: back.searchParams.get("code")!, redirect_uri: "https://social.test/settings" }).toString() });
    expect(tok.status).toBe(200);
    const { access_token } = await json(tok);
    const ui = await json(await req("/oidc/social/userinfo", { headers: { authorization: `Bearer ${access_token}`, accept: "application/json" } }));
    expect(ui).toMatchObject({ email: "mkt5@team.example.com", sub: mkt.id });

    const m = await signIn("mail", mkt, {});
    const mailCode = new URL(m.body.redirect).searchParams.get("code")!;
    const cross = await req("/oidc/social/token", { method: "POST", ...form({ grant_type: "authorization_code", client_id: SOCIAL.clientId, client_secret: SOCIAL.clientSecret, code: mailCode, redirect_uri: "https://mail.test/auth/oidc" }) });
    expect(cross.status).toBe(400);
    const mailTok = await json(await req("/oidc/mail/token", { method: "POST", ...form({ grant_type: "authorization_code", client_id: MAIL.clientId, client_secret: MAIL.clientSecret, code: mailCode, redirect_uri: "https://mail.test/auth/oidc" }) }));
    expect((await req("/oidc/social/userinfo", { headers: { authorization: `Bearer ${mailTok.access_token}` } })).status).toBe(401);
    // mail's secret at social's token endpoint
    const r2 = await signIn("social", mkt, {});
    const wrong = await req("/oidc/social/token", { method: "POST", ...form({ grant_type: "authorization_code", client_id: SOCIAL.clientId, client_secret: MAIL.clientSecret, code: new URL(r2.body.redirect).searchParams.get("code")!, redirect_uri: "https://social.test/settings" }) });
    expect(wrong.status).toBe(401);
  });
});

describe("changedetection.io: Caddy forward_auth gate", () => {
  const fwd = (uri: string, method = "GET") => ({ "x-forwarded-method": method, "x-forwarded-uri": uri, "x-forwarded-host": "watch.test" });

  it("no cookie: the gate sends the browser to the host's sign-in step with the page it wanted", async () => {
    const res = await req("/sso/watch/gate", { headers: fwd("/edit/abc?x=1") });
    expect(res.status).toBe(302);
    const loc = new URL(res.headers.get("location")!);
    expect(`${loc.origin}${loc.pathname}`).toBe("https://os.test/b/sso/vao");
    expect(loc.searchParams.get("app")).toBe("watch");
    expect(loc.searchParams.get("next")).toBe("/edit/abc?x=1");
  });

  it("MARKETING: ticket -> callback sets a host-only Secure cookie -> the gate lets them through; the ticket is spent", async () => {
    const mkt = await person("mkt6", "MARKETING");
    const ve = await req("/api/b/sso/ve", { method: "POST", as: mkt, body: JSON.stringify({ app: "watch", next: "/edit/abc" }) });
    expect(ve.status).toBe(200);
    const cb = new URL((await json(ve)).redirect);
    expect(`${cb.origin}${cb.pathname}`).toBe("https://watch.test/sso/watch/callback");
    const back = await req(`${cb.pathname}${cb.search}`);
    expect(back.status).toBe(302);
    expect(back.headers.get("location")).toBe("/edit/abc");
    const set = back.headers.get("set-cookie")!;
    expect(set).toMatch(/^demo_sso_watch=[^;]+; Path=\/; HttpOnly; SameSite=Lax; Max-Age=43200; Secure$/);
    expect(set).not.toMatch(/Domain=/i);
    const cookie = set.split(";")[0]!;
    const ok = await req("/sso/watch/gate", { headers: fwd("/"), cookie });
    expect(ok.status).toBe(200);
    expect(ok.headers.get("x-demo-user")).toBe("mkt6");
    expect((await req(`${cb.pathname}${cb.search}`)).status).toBe(400); // replay
    // The host's own session cookie is not a gate session.
    expect((await req("/sso/watch/gate", { headers: fwd("/"), as: mkt })).status).toBe(302);
    // Locked out: the next request through the gate is refused, and the gate session is revoked.
    await pool.query("UPDATE users SET active=false WHERE id=$1", [mkt.id]);
    expect((await req("/sso/watch/gate", { headers: fwd("/"), cookie })).status).toBe(302);
    await pool.query("UPDATE users SET active=true WHERE id=$1", [mkt.id]);
    expect((await req("/sso/watch/gate", { headers: fwd("/"), cookie })).status).toBe(302);
  });

  it("peopleCacheMs 0 reuses nothing: a lock made in the same millisecond as the gate's last read ends access on the next request", async () => {
    const mkt = await person("mkt7", "MARKETING");
    const ve = await req("/api/b/sso/ve", { method: "POST", as: mkt, body: JSON.stringify({ app: "watch", next: "/" }) });
    const cb = new URL((await json(ve)).redirect);
    const cookie = (await req(`${cb.pathname}${cb.search}`)).headers.get("set-cookie")!.split(";")[0]!;
    // The clock stands still from the gate's read of the people list to the request after the lock.
    const clock = vi.spyOn(Date, "now").mockReturnValue(Date.now());
    try {
      expect((await req("/sso/watch/gate", { headers: fwd("/"), cookie })).status).toBe(200);
      await pool.query("UPDATE users SET active=false WHERE id=$1", [mkt.id]);
      expect((await req("/sso/watch/gate", { headers: fwd("/"), cookie })).status).toBe(302);
    } finally {
      clock.mockRestore();
      await pool.query("UPDATE users SET active=true WHERE id=$1", [mkt.id]);
    }
  });

  it("next is always a path on the tool's own origin", () => {
    for (const bad of ["//evil.test/x", "/\\evil.test", "https://evil.test", "javascript:alert(1)", "/a\nb", ""]) expect(safeNext(bad)).toBe("/");
    expect(safeNext("/diff/abc?from=1")).toBe("/diff/abc?from=1");
  });

  it("tickets, codes, tokens and gate sessions are stored hashed, never in clear", async () => {
    const rows = (await pool.query<{ h: string }>(
      "SELECT ticket_hash AS h FROM sso.gate_tickets UNION ALL SELECT token_hash FROM sso.gate_sessions UNION ALL SELECT code_hash FROM sso.oidc_codes UNION ALL SELECT token_hash FROM sso.oidc_tokens",
    )).rows;
    expect(rows.length).toBeGreaterThan(5);
    for (const r of rows) expect(r.h).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe("x49: the side nav lands inside each tool (listmonk's GET start, AFFiNE's OIDC start, Mailpit's gate)", () => {
  const ENV = {
    SSO_HOST_URL: "https://os.test", SSO_MAIL_PUBLIC_URL: "https://mail.test", SSO_MAIL_CLIENT_SECRET: "mail-secret-0123456789",
    SSO_MAIL_UPSTREAM: "http://127.0.0.1:5287", DOCS_PUBLIC_URL: "https://docs.test", SSO_MAILBOX_PUBLIC_URL: "https://mailbox.test",
  };
  /** listmonk 6.2's POST /auth/oidc as it answers: the nonce cookie must equal the form field, else 401. */
  const calls: { url: string; cookie: string; body: string }[] = [];
  let answer: "ok" | "evil" | "down" = "ok";
  const listmonk = (async (url: string | URL | Request, init?: RequestInit) => {
    const h = new Headers(init?.headers);
    const body = String(init?.body ?? "");
    calls.push({ url: String(url), cookie: h.get("cookie") ?? "", body });
    if (answer === "down") throw new Error("ECONNREFUSED");
    const nonce = new URLSearchParams(body).get("nonce");
    if (!nonce || h.get("cookie") !== `nonce=${nonce}`) return new Response("invalid request", { status: 401 });
    const to = answer === "evil" ? "https://evil.test/x" : `https://mail.test/oidc/mail/authorize?client_id=demo-mail&state=s&nonce=${nonce}`;
    return new Response(null, { status: 302, headers: { location: to } });
  }) as typeof fetch;
  let app2: Hono;
  let ceo: Person, sale: Person;
  beforeAll(async () => {
    const block = createSsoBlock({ config: configFromEnv(ENV), peopleCacheMs: 0, fetchFn: listmonk });
    app2 = new Hono();
    app2.use("/api/*", requireSession(pool) as never);
    block.mount(app2, blockHost(pool, {}));
    ceo = await person("x49ceo", "CEO");
    sale = await person("x49sale", "SALES");
  });
  const r2 = (path: string, as?: Person, headers: Record<string, string> = {}) =>
    Promise.resolve(app2.request(path, { headers: { ...headers, ...(as ? { cookie: as.cookie } : {}) } }));

  it("the nav's links go straight into each tool's sign-in; docs is for every staff role, mail and mailbox for CEO + MARKETING", async () => {
    const urls = Object.fromEntries((await json(await r2("/api/b/sso/apps", ceo))).apps.map((a: { id: string; url: string }) => [a.id, a.url]));
    expect(urls).toEqual({
      mail: "https://mail.test/sso/mail/start",
      docs: "https://docs.test/oidc/docs/start",
      mailbox: "https://mailbox.test",
    });
    expect((await json(await r2("/api/b/sso/apps", sale))).apps.map((a: { id: string }) => a.id)).toEqual(["docs"]);
  });

  it("GET /sso/mail/start: listmonk's nonce check passes server-side, the browser gets the same nonce cookie and listmonk's 302", async () => {
    answer = "ok";
    calls.length = 0;
    const res = await r2("/sso/mail/start");
    expect(res.status).toBe(302);
    expect(calls[0]!.url).toBe("http://127.0.0.1:5287/auth/oidc");
    const sent = new URLSearchParams(calls[0]!.body);
    expect(sent.get("next")).toBe("/admin/");
    const set = res.headers.get("set-cookie")!;
    expect(set).toBe(`nonce=${sent.get("nonce")}; Path=/; HttpOnly; SameSite=Lax; Secure`);
    expect(res.headers.get("location")).toMatch(/^https:\/\/mail\.test\/oidc\/mail\/authorize\?/);
    // a fresh nonce every time
    await r2("/sso/mail/start");
    expect(new URLSearchParams(calls[1]!.body).get("nonce")).not.toBe(sent.get("nonce"));
  });

  it("start never redirects anywhere but our own authorize step, and says so when listmonk is down", async () => {
    answer = "evil";
    const evil = await r2("/sso/mail/start");
    expect(evil.status).toBe(502);
    expect(evil.headers.get("location")).toBeNull();
    answer = "down";
    expect((await r2("/sso/mail/start")).status).toBe(502);
    answer = "ok";
  });

  it("Mailpit's gate: no cookie -> the OS sign-in step; a sales login gets no ticket (the 'no access' page)", async () => {
    const res = await r2("/sso/mailbox/gate", undefined, { "x-forwarded-method": "GET", "x-forwarded-uri": "/view/latest" });
    expect(res.status).toBe(302);
    const loc = new URL(res.headers.get("location")!);
    expect(loc.searchParams.get("app")).toBe("mailbox");
    const ve = await Promise.resolve(app2.request("/api/b/sso/ve", {
      method: "POST", headers: { cookie: sale.cookie, "content-type": "application/json" }, body: JSON.stringify({ app: "mailbox", next: "/" }),
    }));
    expect(ve.status).toBe(403);
    expect((await json(ve)).detail).toContain("Mailpit");
  });
});


it("Paperless uses host login, restricts to CEO/accountant and signs mapped groups", async () => {
  const a = CFG.apps.find((a) => a.id === "paperless")!;
  expect(a.openPath).toBe("/sso/paperless/start");
  for (const [role, name] of [["CEO", "paperless-ceo"], ["ACCOUNTANT", "paperless-accountant"]] as const) {
    const user = await person(name, role);
    const signed = await signIn("paperless", user);
    expect(signed.status).toBe(200);
    const code = new URL(signed.body.redirect).searchParams.get("code")!;
    const tokens = await req("/oidc/paperless/token", { method: "POST", ...form({
      grant_type: "authorization_code", client_id: a.clientId, client_secret: a.clientSecret,
      code, redirect_uri: `${a.publicUrl}${a.callbackPath}`,
    }) });
    expect(tokens.status).toBe(200);
    const result = await json(tokens);
    expect(decode(result.id_token).groups).toEqual([role]);
    const info = await json(await req("/oidc/paperless/userinfo", { headers: { authorization: `Bearer ${result.access_token}` } }));
    expect(info.groups).toEqual([role]);
  }
  const refused = await signIn("paperless", await person("paperless-sale", "SALES"));
  expect(refused.status).toBe(403);
});
