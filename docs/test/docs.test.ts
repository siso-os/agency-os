// The Docs block's qualification suite (QUALIFICATION.md names each case). Real Postgres, a fresh database per file,
// the SISO test host's session guard and role -> capability adapter; the documents engine is in memory here (the same
// routes run against the real AFFiNE in docs-e2e.test.ts).
import { execFileSync } from "node:child_process";
import { createPublicKey, verify } from "node:crypto";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDocsBlock, emailFor, fillTemplate, MAX_MARKDOWN, seedPages, templates } from "../src/server.ts";
import { MemoryBackend, person, rig, signIn, token, tokenForm, type Person, type Rig } from "./harness.ts";

// The release ships no templates or seed pages (they are a tenant's own): this suite reads its fixtures.
const FIXTURES = join(dirname(fileURLToPath(import.meta.url)), "fixtures");
process.env.DOCS_TEMPLATES_DIR = join(FIXTURES, "templates");
process.env.DOCS_SEED_DIR = join(FIXTURES, "seed");

let r: Rig;
let mem: MemoryBackend;
let ceo: Person, sale: Person, mkt: Person, bot: Person, expired: Person;

beforeAll(async () => {
  mem = new MemoryBackend();
  r = await rig({ backend: mem });
  ceo = await person(r.db.pool, "tuan", "CEO");
  sale = await person(r.db.pool, "sale", "SALES");
  mkt = await person(r.db.pool, "mkt", "MARKETING");
  bot = await person(r.db.pool, "bot", "BOT");
  expired = await person(r.db.pool, "cu", "SUPPORT", { expired: true });
});
afterAll(async () => {
  await r.close();
});

const json = async (res: Response) => (await res.json()) as Record<string, any>;
const decode = (jwt: string) => JSON.parse(Buffer.from(jwt.split(".")[1]!, "base64url").toString());

describe("auth: who may reach the block", () => {
  const routes: Array<[string, string]> = [
    ["GET", "/api/b/docs/status"], ["GET", "/api/b/docs/docs"], ["GET", "/api/b/docs/docs/abc"], ["POST", "/api/b/docs/docs"],
    ["PUT", "/api/b/docs/docs/abc"], ["POST", "/api/b/docs/oidc/approve"], ["GET", "/api/b/docs/agent-tokens"],
    ["POST", "/api/b/docs/agent-tokens"], ["DELETE", "/api/b/docs/agent-tokens/x"], ["POST", "/api/b/docs/sync"], ["POST", "/api/b/docs/seed"],
    ["GET", "/api/b/docs/templates"], ["GET", "/api/b/docs/templates/goods-in"],
  ];

  it("no session: every /api/b/docs route is 401", async () => {
    for (const [method, path] of routes) expect((await r.req(path, { method, body: method === "GET" ? undefined : "{}" })).status, `${method} ${path}`).toBe(401);
  });

  it("expired session: 401 (and the host deletes it)", async () => {
    for (const [method, path] of routes) expect((await r.req(path, { method, as: expired, body: method === "GET" ? undefined : "{}" })).status).toBe(401);
  });

  it("BOT: 403 on every route (agents use a staff session or an MCP token, never the bot role)", async () => {
    for (const [method, path] of routes) expect((await r.req(path, { method, as: bot, body: method === "GET" ? undefined : "{}" })).status).toBe(403);
  });

  it("staff read and write; only the CEO manages (tokens, sync, seed)", async () => {
    expect((await r.req("/api/b/docs/status", { as: sale })).status).toBe(200);
    expect((await r.req("/api/b/docs/docs", { method: "POST", as: sale, body: JSON.stringify({ title: "Ghi chú", markdown: "x" }) })).status).toBe(201);
    for (const [method, path] of [["GET", "/api/b/docs/agent-tokens"], ["POST", "/api/b/docs/agent-tokens"], ["POST", "/api/b/docs/sync"], ["POST", "/api/b/docs/seed"]] as const) {
      expect((await r.req(path, { method, as: mkt, body: method === "GET" ? undefined : JSON.stringify({ name: "x" }) })).status, path).toBe(403);
    }
    expect((await r.req("/api/b/docs/agent-tokens", { as: ceo })).status).toBe(200);
  });

  it("a deactivated person: the host refuses their session at once, and the next sync locks them out of AFFiNE", async () => {
    const lan = await person(r.db.pool, "lan", "SUPPORT");
    const s = await signIn(r, lan);
    expect(s.code).toBeTruthy();
    expect(mem.members.has(emailFor(lan, "example.test"))).toBe(true);
    await r.db.pool.query("UPDATE users SET active=false WHERE id=$1", [lan.id]);
    expect((await r.req("/api/b/docs/status", { as: lan })).status).toBe(401);
    const sync = await json(await r.req("/api/b/docs/sync", { method: "POST", as: ceo, body: "{}" }));
    expect(sync.locked).toContain(lan.id);
    expect(mem.accounts.get(emailFor(lan, "example.test"))).toMatchObject({ enabled: false, sessions: 0 });
    expect(mem.members.has(emailFor(lan, "example.test"))).toBe(false);
    const row = (await r.db.pool.query("SELECT state FROM docs.members WHERE user_id=$1", [lan.id])).rows[0];
    expect(row.state).toBe("locked");
    // a second sync does not lock them again
    expect((await json(await r.req("/api/b/docs/sync", { method: "POST", as: ceo, body: "{}" }))).locked).not.toContain(lan.id);
  });

  it("deactivated between approve and token exchange: the code buys nothing", async () => {
    const hoa = await person(r.db.pool, "hoa", "PRODUCT");
    const s = await signIn(r, hoa);
    await r.db.pool.query("UPDATE users SET active=false WHERE id=$1", [hoa.id]);
    const t = await token(r, tokenForm(r, s.code!, s.verifier));
    expect(t.status).toBe(400);
    expect((await json(t)).error).toBe("invalid_grant");
  });

  it("reactivated: the next sign-in unlocks their AFFiNE account", async () => {
    const minh = await person(r.db.pool, "minh", "SALES");
    await signIn(r, minh);
    await r.db.pool.query("UPDATE users SET active=false WHERE id=$1", [minh.id]);
    await r.req("/api/b/docs/sync", { method: "POST", as: ceo, body: "{}" });
    await r.db.pool.query("UPDATE users SET active=true WHERE id=$1", [minh.id]);
    const s = await signIn(r, minh);
    expect(s.code).toBeTruthy();
    expect(mem.accounts.get(emailFor(minh, "example.test"))?.enabled).toBe(true);
    expect((await r.db.pool.query("SELECT state FROM docs.members WHERE user_id=$1", [minh.id])).rows[0].state).toBe("active");
  });

  it("deleted host user: sync locks them out and erases their email, name and username in docs.members", async () => {
    const an = await person(r.db.pool, "an", "SUPPORT");
    const s = await signIn(r, an);
    expect(s.code).toBeTruthy();
    const before = (await r.db.pool.query("SELECT username, email, name, state FROM docs.members WHERE user_id=$1", [an.id])).rows[0];
    expect(before).toMatchObject({ username: "an", email: emailFor(an, "example.test"), name: "Test an", state: "active" });

    await r.db.pool.query("DELETE FROM sessions WHERE user_id=$1", [an.id]);
    await r.db.pool.query("DELETE FROM users WHERE id=$1", [an.id]);
    const sync = await json(await r.req("/api/b/docs/sync", { method: "POST", as: ceo, body: "{}" }));
    expect(sync.locked).toContain(an.id);
    expect(mem.accounts.get(emailFor(an, "example.test"))).toMatchObject({ enabled: false, sessions: 0 });
    const after = (await r.db.pool.query("SELECT username, email, name, state, locked_at FROM docs.members WHERE user_id=$1", [an.id])).rows[0];
    expect(after).toMatchObject({ username: "", email: `erased-${an.id}@invalid`, name: "", state: "locked" });
    expect(after.locked_at).toBeTruthy();

    // A second sync does not re-lock an already erased member.
    expect((await json(await r.req("/api/b/docs/sync", { method: "POST", as: ceo, body: "{}" }))).locked).not.toContain(an.id);
  });

  it("eraseMember scrubs docs.members PII, locks AFFiNE, revokes OIDC tokens, and locked-then-deleted users are erased on sync", async () => {
    const binh = await person(r.db.pool, "binh", "SALES");
    const s = await signIn(r, binh);
    const tok = await json(await token(r, tokenForm(r, s.code!, s.verifier)));
    expect((await r.req("/oidc/docs/userinfo", { headers: { authorization: `Bearer ${tok.access_token}` } })).status).toBe(200);

    expect(await r.block.eraseMember(binh.id)).toBe(true);
    expect(await r.block.eraseMember("nonexistent-member-id")).toBe(false);
    const row = (await r.db.pool.query("SELECT username, email, name, state, locked_at FROM docs.members WHERE user_id=$1", [binh.id])).rows[0];
    expect(row).toMatchObject({ username: "", email: `erased-${binh.id}@invalid`, name: "", state: "locked" });
    expect(row.locked_at).toBeTruthy();
    expect(mem.accounts.get(emailFor(binh, "example.test"))).toMatchObject({ enabled: false, sessions: 0 });
    expect((await r.req("/oidc/docs/userinfo", { headers: { authorization: `Bearer ${tok.access_token}` } })).status).toBe(401);

    // Deactivated (locked) preserves email/name until deleted; once deleted from the host, sync scrubs PII.
    const chi = await person(r.db.pool, "chi", "SUPPORT");
    await signIn(r, chi);
    await r.db.pool.query("UPDATE users SET active=false WHERE id=$1", [chi.id]);
    await r.req("/api/b/docs/sync", { method: "POST", as: ceo, body: "{}" });
    const lockedRow = (await r.db.pool.query("SELECT email, name, state FROM docs.members WHERE user_id=$1", [chi.id])).rows[0];
    expect(lockedRow).toMatchObject({ email: emailFor(chi, "example.test"), name: "Test chi", state: "locked" });

    await r.db.pool.query("DELETE FROM sessions WHERE user_id=$1", [chi.id]);
    await r.db.pool.query("DELETE FROM users WHERE id=$1", [chi.id]);
    const syncAfterDelete = await json(await r.req("/api/b/docs/sync", { method: "POST", as: ceo, body: "{}" }));
    expect(syncAfterDelete.locked).not.toContain(chi.id);
    const erasedRow = (await r.db.pool.query("SELECT username, email, name, state FROM docs.members WHERE user_id=$1", [chi.id])).rows[0];
    expect(erasedRow).toMatchObject({ username: "", email: `erased-${chi.id}@invalid`, name: "", state: "locked" });
  });

  it("another tenant: a different client id, another host's redirect, or another client's secret is refused", async () => {
    expect((await signIn(r, sale, { client_id: "affine-other-tenant" })).authorize.status).toBe(400);
    const elsewhere = await signIn(r, sale, { redirect_uri: "https://evil.example/oauth/callback" });
    expect(elsewhere.authorize.status).toBe(400);
    expect(elsewhere.authorize.headers.get("location")).toBeNull(); // never redirects to an unregistered URI
    const s = await signIn(r, sale);
    const t = await token(r, tokenForm(r, s.code!, s.verifier, { client_id: "affine-other-tenant" }));
    expect(t.status).toBe(401);
    expect((await token(r, tokenForm(r, s.code!, s.verifier, { client_secret: "wrong" }))).status).toBe(401);
  });

  it("people get distinct AFFiNE accounts even when usernames fold together (diacritics)", () => {
    expect(emailFor({ id: "7", username: "tuan" }, "example.com")).toBe("tuan@example.com");
    expect(emailFor({ id: "8", username: "Tuấn" }, "example.com")).toBe("tuan.8@example.com");
    expect(emailFor({ id: "9", username: "Đặng Văn A" }, "example.com")).toBe("dang-van-a.9@example.com");
    expect(emailFor({ id: "10", username: "!!!" }, "example.com")).toBe("user-10@example.com");
  });
});

describe("OIDC provider", () => {
  it("discovery and JWKS describe exactly what AFFiNE's client needs", async () => {
    const d = await json(await r.req("/oidc/docs/.well-known/openid-configuration"));
    expect(d.issuer).toBe(r.cfg.issuer);
    expect(d.authorization_endpoint).toBe(r.cfg.authorizeUrl);
    expect(d.token_endpoint).toBe(`${r.cfg.issuer}/token`);
    expect(d.code_challenge_methods_supported).toEqual(["S256"]);
    expect(d.scopes_supported).toEqual(["openid", "profile", "email"]);
    expect(d.claims_supported).toEqual(["sub", "email", "email_verified", "name", "preferred_username"]);
    const k = await json(await r.req("/oidc/docs/jwks"));
    expect(k.keys).toHaveLength(1);
    expect(k.keys[0].d).toBeUndefined(); // public half only
  });

  it("sign-in end to end: authorize -> approve -> token -> id_token (RS256, iss, aud, nonce) -> userinfo", async () => {
    const s = await signIn(r, sale);
    expect(s.authorize.headers.get("location")).toMatch(/^http:\/\/host\.test\/b\/docs\/dang-nhap\?req=/);
    expect(s.redirect!.origin + s.redirect!.pathname).toBe("http://docs.test/oauth/callback");
    expect(s.state).toBe("st-1");
    const t = await token(r, tokenForm(r, s.code!, s.verifier));
    expect(t.status).toBe(200);
    expect(t.headers.get("cache-control")).toBe("no-store");
    const body = await json(t);
    const [h, p, sig] = body.id_token.split(".");
    const jwk = (await json(await r.req("/oidc/docs/jwks"))).keys[0];
    expect(verify("sha256", Buffer.from(`${h}.${p}`), createPublicKey({ key: jwk, format: "jwk" }), Buffer.from(sig, "base64url"))).toBe(true);
    const claims = decode(body.id_token);
    expect(claims).toMatchObject({ iss: r.cfg.issuer, aud: "affine", sub: sale.id, nonce: "n-1", email: "sale@example.test", email_verified: true, preferred_username: "sale" });
    const ui = await r.req("/oidc/docs/userinfo", { headers: { authorization: `Bearer ${body.access_token}` } });
    expect(await json(ui)).toMatchObject({ sub: sale.id, email: "sale@example.test", name: "Test sale" });
  });

  it("client_secret_basic works too", async () => {
    const s = await signIn(r, sale);
    const form = tokenForm(r, s.code!, s.verifier);
    form.delete("client_id");
    form.delete("client_secret");
    const basic = Buffer.from(`affine:${r.cfg.clientSecret}`).toString("base64");
    expect((await token(r, form, { authorization: `Basic ${basic}` })).status).toBe(200);
  });

  it("client_secret_basic form-decodes '+' as a space", async () => {
    const spaced = await rig({ backend: new MemoryBackend(), config: { clientSecret: "synthetic secret with spaces" } });
    try {
      const p = await person(spaced.db.pool, "spaced-user", "SALES");
      const s = await signIn(spaced, p);
      const form = tokenForm(spaced, s.code!, s.verifier);
      form.delete("client_id");
      form.delete("client_secret");
      const encodedSecret = encodeURIComponent(spaced.cfg.clientSecret).replace(/%20/g, "+");
      const basic = Buffer.from(`affine:${encodedSecret}`).toString("base64");
      expect((await token(spaced, form, { authorization: `Basic ${basic}` })).status).toBe(200);
    } finally {
      await spaced.close();
    }
  });

  it("expired code is refused", async () => {
    const s = await signIn(r, sale);
    await r.db.pool.query("UPDATE docs.oidc_codes SET expires_at = now() - interval '1 second'");
    const t = await token(r, tokenForm(r, s.code!, s.verifier));
    expect(t.status).toBe(400);
    expect(await json(t)).toMatchObject({ error: "invalid_grant", error_description: "code expired" });
  });

  it("replayed code is refused AND revokes the tokens the first use issued", async () => {
    const s = await signIn(r, sale);
    const first = await json(await token(r, tokenForm(r, s.code!, s.verifier)));
    const again = await token(r, tokenForm(r, s.code!, s.verifier));
    expect(again.status).toBe(400);
    expect((await json(again)).error_description).toBe("code already used");
    expect((await r.req("/oidc/docs/userinfo", { headers: { authorization: `Bearer ${first.access_token}` } })).status).toBe(401);
  });

  it("two concurrent exchanges of one code: exactly one wins", async () => {
    const s = await signIn(r, sale);
    const res = await Promise.all(Array.from({ length: 6 }, () => token(r, tokenForm(r, s.code!, s.verifier))));
    expect(res.filter((x) => x.status === 200)).toHaveLength(1);
  });

  it("PKCE: a wrong verifier, a missing challenge or method=plain is refused", async () => {
    const s = await signIn(r, sale);
    expect((await json(await token(r, tokenForm(r, s.code!, "x".repeat(43))))).error).toBe("invalid_grant");
    expect((await signIn(r, sale, { code_challenge: "" })).authorize.status).toBe(400);
    expect((await signIn(r, sale, { code_challenge_method: "plain" })).authorize.status).toBe(400);
  });

  it("redirect_uri at the token endpoint must match the authorize one", async () => {
    const s = await signIn(r, sale);
    expect((await json(await token(r, tokenForm(r, s.code!, s.verifier, { redirect_uri: "http://docs.test/other" })))).error).toBe("invalid_grant");
  });

  it("an authorize request is approved once, and not after 10 minutes", async () => {
    const s = await signIn(r, sale);
    const twice = await r.req("/api/b/docs/oidc/approve", { method: "POST", as: sale, body: JSON.stringify({ req: s.req }) });
    expect(twice.status).toBe(400);
    const p = await signIn(r, sale, {});
    void p;
    const a = await r.req(`/oidc/docs/authorize?${new URLSearchParams({ client_id: "affine", redirect_uri: "http://docs.test/oauth/callback", response_type: "code", scope: "openid", code_challenge: "A".repeat(43), code_challenge_method: "S256" })}`);
    const req = new URL(a.headers.get("location")!).searchParams.get("req")!;
    await r.db.pool.query("UPDATE docs.oidc_requests SET expires_at = now() - interval '1 second' WHERE id=$1", [req]);
    expect((await r.req("/api/b/docs/oidc/approve", { method: "POST", as: sale, body: JSON.stringify({ req }) })).status).toBe(400);
  });

  it("only response_type=code and scope openid", async () => {
    expect((await signIn(r, sale, { response_type: "token" })).authorize.status).toBe(400);
    expect((await signIn(r, sale, { scope: "profile" })).authorize.status).toBe(400);
  });

  it("userinfo without, with a garbage or an expired token is 401", async () => {
    expect((await r.req("/oidc/docs/userinfo")).status).toBe(401);
    expect((await r.req("/oidc/docs/userinfo", { headers: { authorization: "Bearer nope" } })).status).toBe(401);
    const s = await signIn(r, sale);
    const t = await json(await token(r, tokenForm(r, s.code!, s.verifier)));
    await r.db.pool.query("UPDATE docs.oidc_tokens SET expires_at = now() - interval '1 second'");
    expect((await r.req("/oidc/docs/userinfo", { headers: { authorization: `Bearer ${t.access_token}` } })).status).toBe(401);
  });

  it("codes and tokens are stored hashed, never in clear", async () => {
    const s = await signIn(r, sale);
    const t = await json(await token(r, tokenForm(r, s.code!, s.verifier)));
    const dump = JSON.stringify((await r.db.pool.query("SELECT * FROM docs.oidc_codes")).rows) + JSON.stringify((await r.db.pool.query("SELECT * FROM docs.oidc_tokens")).rows);
    expect(dump).not.toContain(s.code!);
    expect(dump).not.toContain(t.access_token);
  });
});

describe("data: docs through the JSON routes", () => {
  it("Vietnamese diacritics survive title and body", async () => {
    const title = "Quy trình đổi trả — khách lẻ (ưu tiên)";
    const markdown = "## Bước 1\n\nKiểm tra hoá đơn, tem bảo hành; ghi lý do: “lỗi nhà sản xuất”.\n";
    const c = await json(await r.req("/api/b/docs/docs", { method: "POST", as: sale, body: JSON.stringify({ title, markdown }) }));
    expect(c.url).toBe(`http://docs.test/workspace/ws-memory/${c.id}`);
    const back = await json(await r.req(`/api/b/docs/docs/${c.id}`, { as: mkt }));
    expect(back).toMatchObject({ title, markdown });
  });

  it("empty body is a valid doc; an empty title is not", async () => {
    expect((await r.req("/api/b/docs/docs", { method: "POST", as: sale, body: JSON.stringify({ title: "Trống" }) })).status).toBe(201);
    expect((await r.req("/api/b/docs/docs", { method: "POST", as: sale, body: JSON.stringify({ title: "   ", markdown: "x" }) })).status).toBe(422);
    expect((await r.req("/api/b/docs/docs", { method: "POST", as: sale, body: "not json" })).status).toBe(422);
    expect((await r.req("/api/b/docs/docs", { method: "POST", as: sale, body: "[]" })).status).toBe(422);
  });

  it("huge paste: up to the limit is stored, one character over is 413", async () => {
    const big = "Dòng dữ liệu dài. ".repeat(Math.floor(MAX_MARKDOWN / 18));
    expect(big.length).toBeLessThanOrEqual(MAX_MARKDOWN);
    expect((await r.req("/api/b/docs/docs", { method: "POST", as: sale, body: JSON.stringify({ title: "Lớn", markdown: big }) })).status).toBe(201);
    expect((await r.req("/api/b/docs/docs", { method: "POST", as: sale, body: JSON.stringify({ title: "Quá lớn", markdown: "a".repeat(MAX_MARKDOWN + 1) }) })).status).toBe(413);
  });

  it("10k rows: a 10,000-line doc round-trips", async () => {
    const markdown = Array.from({ length: 10_000 }, (_, i) => `- Mã SP-${i}: còn ${i % 97} cái`).join("\n");
    const c = await json(await r.req("/api/b/docs/docs", { method: "POST", as: sale, body: JSON.stringify({ title: "Tồn kho 10k", markdown }) }));
    expect((await json(await r.req(`/api/b/docs/docs/${c.id}`, { as: sale }))).markdown.split("\n")).toHaveLength(10_000);
  });

  it("recent list: newest first, limit clamps to 1..100", async () => {
    const list = await json(await r.req("/api/b/docs/docs?limit=2", { as: sale }));
    expect(list.docs).toHaveLength(2);
    expect(list.docs[0].updatedAt >= list.docs[1].updatedAt).toBe(true);
    expect((await json(await r.req("/api/b/docs/docs?limit=5000", { as: sale }))).docs.length).toBeLessThanOrEqual(100);
  });

  it("delete while open: updating or reading a doc that is gone is 404, not a crash", async () => {
    const c = await json(await r.req("/api/b/docs/docs", { method: "POST", as: sale, body: JSON.stringify({ title: "Sắp xoá", markdown: "x" }) }));
    mem.docs.delete(c.id);
    expect((await r.req(`/api/b/docs/docs/${c.id}`, { method: "PUT", as: sale, body: JSON.stringify({ markdown: "y" }) })).status).toBe(404);
    expect((await r.req(`/api/b/docs/docs/${c.id}`, { as: sale })).status).toBe(404);
    expect((await r.req("/api/b/docs/docs/..%2F..%2Fetc", { as: sale })).status).toBe(422);
  });

  it("concurrent edits to one doc: every request answers, the doc stays readable", async () => {
    const c = await json(await r.req("/api/b/docs/docs", { method: "POST", as: sale, body: JSON.stringify({ title: "Cùng sửa", markdown: "0" }) }));
    const res = await Promise.all(Array.from({ length: 10 }, (_, i) => r.req(`/api/b/docs/docs/${c.id}`, { method: "PUT", as: i % 2 ? sale : mkt, body: JSON.stringify({ markdown: `bản ${i}` }) })));
    expect(res.every((x) => x.status === 200)).toBe(true);
    expect((await json(await r.req(`/api/b/docs/docs/${c.id}`, { as: sale }))).markdown).toMatch(/^bản \d$/);
  });

  it("every change is logged with who did it", async () => {
    const rows = (await r.db.pool.query("SELECT username, action FROM docs.activity WHERE action LIKE 'doc.%'")).rows;
    expect(rows.some((x) => x.username === "sale" && x.action === "doc.created")).toBe(true);
    expect(rows.some((x) => x.username === "mkt" && x.action === "doc.updated")).toBe(true);
  });

  it("AFFiNE down: 503 with a Vietnamese message, never a 500 or a fake empty list", async () => {
    mem.up = false;
    try {
      const l = await r.req("/api/b/docs/docs", { as: sale });
      expect(l.status).toBe(503);
      expect((await json(l)).detail).toMatch(/chưa sẵn sàng/);
      expect((await r.req("/api/b/docs/docs", { method: "POST", as: sale, body: JSON.stringify({ title: "x" }) })).status).toBe(503);
      const st = await json(await r.req("/api/b/docs/status", { as: sale }));
      expect(st).toMatchObject({ configured: true, affine: false });
    } finally {
      mem.up = true;
    }
  });
});

describe("agents: read-only MCP tokens", () => {
  it("the CEO mints a token (shown once), lists it without the secret, revokes it once", async () => {
    const t = await json(await r.req("/api/b/docs/agent-tokens", { method: "POST", as: ceo, body: JSON.stringify({ name: "Sales Agent", days: 30 }) }));
    expect(t.token).toMatch(/^secret-/);
    expect(t.mcpUrl).toBe("http://docs.test/api/workspaces/ws-memory/mcp");
    const list = await json(await r.req("/api/b/docs/agent-tokens", { as: ceo }));
    expect(JSON.stringify(list)).not.toContain(t.token);
    expect(list.tokens[0]).toMatchObject({ id: t.id, name: "Sales Agent", created_by: "tuan" });
    expect((await r.req(`/api/b/docs/agent-tokens/${t.id}`, { method: "DELETE", as: ceo })).status).toBe(200);
    expect(mem.tokens.get(t.id)?.revoked).toBe(true);
    expect((await r.req(`/api/b/docs/agent-tokens/${t.id}`, { method: "DELETE", as: ceo })).status).toBe(404);
    expect((await r.req("/api/b/docs/agent-tokens", { method: "POST", as: ceo, body: JSON.stringify({ name: "x", days: 7 }) })).status).toBe(422);
  });
});

describe("SOP templates (0.2.0)", () => {
  it("templates come from the tenant's pack (DOCS_TEMPLATES_DIR): id, group, about, source, sections, either front-matter vocabulary", () => {
    const all = templates();
    expect(all.map((t) => t.id)).toEqual(["goods-in", "returns"]);
    expect(all[0]).toMatchObject({ title: "Procedure: goods in", group: "Stock", about: "Receiving a delivery from a supplier and putting it on the shelf" });
    expect(all[1]).toMatchObject({ title: "Procedure: returns", group: "Sales", source: "test fixture (Vietnamese front-matter keys)" });
    for (const t of all) {
      expect(t.sections.length, t.id).toBeGreaterThanOrEqual(3);
      expect(t.markdown, t.id).not.toMatch(/^---/);
    }
    expect(templates(join(FIXTURES, "none"))).toEqual([]);
  });

  it("GET /templates lists them without bodies; GET /templates/:id fills {{date}} and {{person}}; unknown is 404", async () => {
    const list = await json(await r.req("/api/b/docs/templates", { as: sale }));
    expect(list.templates).toHaveLength(2);
    expect(list.templates[0]).not.toHaveProperty("markdown");
    const one = await json(await r.req("/api/b/docs/templates/goods-in", { as: sale }));
    expect(one.title).toBe("Procedure: goods in");
    expect(one.markdown).toContain("Written by: Test sale");
    expect(one.markdown).not.toContain("{{");
    expect((await r.req("/api/b/docs/templates/none", { as: sale })).status).toBe(404);
    const at = new Date("2026-11-07T20:00:00Z");
    expect(fillTemplate("{{ngay}}|{{ nguoi }}", "Lan", at, { DOCS_LOCALE: "vi-VN", DOCS_TIME_ZONE: "Asia/Ho_Chi_Minh" })).toBe("08/11/2026|Lan");
    expect(fillTemplate("{{date}}|{{person}}", "Lan", at, {})).toBe("07/11/2026|Lan"); // default UTC
  });

  it("POST /docs {template}: the page gets the template's title (or mine) and its filled body; bad template or markdown beside it is 422", async () => {
    const a = await json(await r.req("/api/b/docs/docs", { method: "POST", as: sale, body: JSON.stringify({ template: "returns" }) }));
    expect(mem.docs.get(a.id)).toMatchObject({ title: "Procedure: returns" });
    expect(mem.docs.get(a.id)!.markdown).toContain("## Refund");
    expect(mem.docs.get(a.id)!.markdown).not.toContain("{{");
    const b = await json(await r.req("/api/b/docs/docs", { method: "POST", as: sale, body: JSON.stringify({ template: "goods-in", title: "Goods in, November" }) }));
    expect(mem.docs.get(b.id)?.title).toBe("Goods in, November");
    expect((await r.req("/api/b/docs/docs", { method: "POST", as: sale, body: JSON.stringify({ template: "none" }) })).status).toBe(422);
    expect((await r.req("/api/b/docs/docs", { method: "POST", as: sale, body: JSON.stringify({ template: "returns", markdown: "x" }) })).status).toBe(422);
    expect((await r.req("/api/b/docs/docs", { method: "POST", as: mkt, body: JSON.stringify({ template: 5 }) })).status).toBe(422);
    const logged = (await r.db.pool.query("SELECT detail FROM docs.activity WHERE doc_id=$1", [a.id])).rows[0].detail;
    expect(logged).toMatchObject({ template: "returns" });
  });
});

describe("seed and setup", () => {
  it("the pack's seed pages (DOCS_SEED_DIR) are created once", async () => {
    expect(seedPages().map((p) => p.title)).toEqual(["Welcome", "How we work"]);
    const first = await r.req("/api/b/docs/seed", { method: "POST", as: ceo, body: "{}" });
    expect(first.status).toBe(201);
    expect((await json(first)).created).toHaveLength(2);
    expect((await json(await r.req("/api/b/docs/seed", { method: "POST", as: ceo, body: "{}" }))).created).toHaveLength(0);
  });

  it("setup pushes the OIDC client to AFFiNE with this host's issuer", () => {
    expect(mem.oidc).toEqual({ clientId: "affine", clientSecret: r.cfg.clientSecret, issuer: r.cfg.issuer });
  });
});

describe("ops", () => {
  it("restart keeps data: a new block instance on the same database keeps the signing key, workspace and members", async () => {
    const before = await json(await r.req("/oidc/docs/jwks"));
    const again = createDocsBlock({ config: r.cfg, backend: mem });
    const { Hono } = await import("hono");
    const app = new Hono();
    again.mount(app, r.host);
    expect(await (await app.request("/oidc/docs/jwks")).json()).toEqual(before);
    const ws = (await r.db.pool.query("SELECT value FROM docs.settings WHERE key='workspace_id'")).rows[0].value;
    expect(ws).toBe("ws-memory");
    again.stop();
  });

  // pg_dump must be the server's major version: a newer pg_dump writes settings an older server refuses on restore.
  const pgBins = [process.env.PG_BIN, "/opt/homebrew/opt/postgresql@16/bin", "/usr/lib/postgresql/16/bin", "/usr/lib/postgresql/17/bin", "/usr/bin"].filter((d): d is string => !!d && existsSync(`${d}/pg_dump`) && existsSync(`${d}/psql`));
  const majorOf = (text: string) => Number(/(\d+)/.exec(text)?.[1]);

  it("backup + restore of the block's schema into an empty database", async (ctx) => {
    const { freshDatabase } = await import("./harness.ts");
    const server = Math.floor(Number((await r.db.pool.query("SHOW server_version_num")).rows[0].server_version_num) / 10000);
    const PG_BIN = pgBins.find((d) => majorOf(execFileSync(`${d}/pg_dump`, ["--version"]).toString()) === server);
    if (!PG_BIN) return ctx.skip(`needs pg_dump ${server} (set PG_BIN to its bin folder)`);
    const dump = execFileSync(`${PG_BIN}/pg_dump`, ["--schema=docs", "--no-owner", "--no-privileges", r.db.url], { maxBuffer: 64 << 20 });
    const target = await freshDatabase();
    try {
      execFileSync(`${PG_BIN}/psql`, ["-v", "ON_ERROR_STOP=1", "-q", target.url], { input: dump });
      const count = async (url: string, sql: string) => Number(execFileSync(`${PG_BIN}/psql`, ["-Atc", sql, url]).toString().trim());
      for (const t of ["members", "oidc_keys", "settings", "activity", "agent_tokens", "block_migrations"]) {
        expect(await count(target.url, `SELECT count(*) FROM docs.${t}`), t).toBe(await count(r.db.url, `SELECT count(*) FROM docs.${t}`));
      }
    } finally {
      await target.drop();
    }
  });

  it("uninstall leaves the host untouched: dropping schema docs keeps every host table and the host's ledger", async () => {
    const { freshDatabase } = await import("./harness.ts");
    const { migrateBlock } = await import("@siso-blocks/host");
    const db = await freshDatabase();
    try {
      const hostTables = async () => (await db.pool.query("SELECT table_schema||'.'||table_name t FROM information_schema.tables WHERE table_schema NOT IN ('pg_catalog','information_schema','docs') ORDER BY 1")).rows.map((x) => x.t);
      const before = await hostTables();
      const ledger = (await db.pool.query("SELECT * FROM schema_migrations ORDER BY 1")).rows;
      await migrateBlock(db.pool, createDocsBlock({ config: null }));
      expect(await hostTables()).toEqual(before); // the block wrote only its own schema
      await db.pool.query("DROP SCHEMA docs CASCADE");
      expect(await hostTables()).toEqual(before);
      expect((await db.pool.query("SELECT * FROM schema_migrations ORDER BY 1")).rows).toEqual(ledger);
    } finally {
      await db.drop();
    }
  });
});

describe("unconfigured", () => {
  it("without its secrets the block still mounts: status says so, the data routes do not exist, templates still list", async () => {
    const u = await rig({ config: null });
    try {
      const p = await person(u.db.pool, "owner", "CEO");
      expect(await json(await u.req("/api/b/docs/status", { as: p }))).toMatchObject({ configured: false });
      expect((await u.req("/api/b/docs/docs", { as: p })).status).toBe(404);
      // templates are the pack's files: listed even unconfigured (the page previews them)
      expect((await json(await u.req("/api/b/docs/templates", { as: p }))).templates).toHaveLength(2);
      expect((await u.req("/oidc/docs/.well-known/openid-configuration")).status).toBe(503);
    } finally {
      await u.close();
    }
  });
});
