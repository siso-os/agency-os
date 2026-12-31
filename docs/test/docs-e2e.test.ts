// End to end against the REAL sidecar: the host api (with the block) on DOCS_E2E_API, upstream AFFiNE 0.27.4 on
// DOCS_E2E_AFFINE, the bridge, and the host database DOCS_E2E_DATABASE_URL (a host on the SISO test host's tables,
// @siso-blocks/host/testkit, with the seed pages in test/fixtures/seed). SISO's own instance on the Mac mini runs it on
// every release. Skipped when DOCS_E2E_API is not set (plain `npm test`).
// The sign-in is AFFiNE's own: POST /api/oauth/preflight -> our authorize -> approve -> AFFiNE's /api/oauth/callback
// (AFFiNE's server calls our token + userinfo endpoints and verifies our id_token against our JWKS).
import { randomBytes } from "node:crypto";
import pg from "pg";
import * as Y from "yjs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { person as hostPerson } from "@siso-blocks/host/testkit";
import { AffineAdmin } from "../src/affine.ts";
import { SyncSession } from "../src/sync.ts";

const API = process.env.DOCS_E2E_API ?? "";
const AFFINE = process.env.DOCS_E2E_AFFINE ?? "http://127.0.0.1:5281";
const DB = process.env.DOCS_E2E_DATABASE_URL ?? "";
const ADMIN_PW = process.env.DOCS_E2E_ADMIN_PASSWORD ?? "";
const DOMAIN = process.env.DOCS_E2E_EMAIL_DOMAIN ?? "demo.local";
const WORKSPACE = process.env.DOCS_E2E_WORKSPACE ?? "Demo";

type P = { id: string; username: string; cookie: string };
let pool: pg.Pool;
let ceo: P, lan: P, khach: P;
let admin: AffineAdmin;
let ws = "";
const tag = randomBytes(3).toString("hex");
// The people this file signs in. On a long-lived host (DOCS_E2E_PEOPLE, e.g. "probe": SISO's box) the same four every
// run, reactivated (AFFiNE takes a banned one back at its next sign-in), so the host's people list stops growing by
// four each run; else a fresh four tagged with this run.
const PEOPLE = /^[a-z0-9]{1,16}$/.test(process.env.DOCS_E2E_PEOPLE ?? "") ? process.env.DOCS_E2E_PEOPLE! : null;
const who = PEOPLE ?? tag;
// The docs this file makes: one of the titles below and a run's tag. The box runs it on every release against its one
// workspace, and the doc list is the 100 most recently updated: the leftovers of earlier runs would push the
// seed page "Welcome" out of it. Each run trashes its own docs at the end, and earlier leftovers before the seed test.
const MADE_HERE = /^(Quy trình đổi trả — khách lẻ|Trống|Đã đổi|Tồn kho 10k|Dán lớn|Cùng sửa|Sẽ xoá) [0-9a-f]{6}$/;

const person = (username: string, role: string): Promise<P> => hostPerson(pool, username, role, { reuse: PEOPLE !== null });

const api = (path: string, as: P | null, init: RequestInit = {}) =>
  fetch(`${API}${path}`, { ...init, redirect: "manual", headers: { ...(as ? { cookie: as.cookie } : {}), ...(init.body ? { "content-type": "application/json" } : {}), ...init.headers } });
const j = async (r: Response) => (await r.json()) as any;

/** Cookie jar for one AFFiNE browser. */
class Browser {
  jar = new Map<string, string>();
  cookie() {
    return [...this.jar].map(([k, v]) => `${k}=${v}`).join("; ");
  }
  take(r: Response) {
    for (const l of r.headers.getSetCookie()) {
      const [pair] = l.split(";");
      const i = pair!.indexOf("=");
      this.jar.set(pair!.slice(0, i), pair!.slice(i + 1));
    }
  }
  async affine(path: string, init: RequestInit = {}) {
    const r = await fetch(`${AFFINE}${path}`, { ...init, redirect: "manual", headers: { cookie: this.cookie(), ...(init.body ? { "content-type": "application/json" } : {}), ...init.headers } });
    this.take(r);
    return r;
  }
  async me(): Promise<{ id: string; email: string } | null> {
    const r = await this.affine("/graphql", { method: "POST", body: JSON.stringify({ query: "{ currentUser { id email } }" }) });
    return ((await r.json()) as { data?: { currentUser?: { id: string; email: string } | null } }).data?.currentUser ?? null;
  }
}

/** AFFiNE's own OIDC sign-in, the requests its web page makes, with the host person approving in between. */
async function affineSignIn(who: P) {
  const b = new Browser();
  const nonce = randomBytes(8).toString("hex");
  const pre = await b.affine("/api/oauth/preflight", { method: "POST", body: JSON.stringify({ provider: "OIDC", redirect_uri: "/", client: "web", client_nonce: nonce }) });
  expect(pre.status, await pre.clone().text()).toBe(200);
  const authorize = new URL((await j(pre)).url);
  const a = await fetch(authorize, { redirect: "manual" });
  expect(a.status).toBe(302);
  const req = new URL(a.headers.get("location")!).searchParams.get("req")!;
  const approve = await api("/api/b/docs/oidc/approve", who, { method: "POST", body: JSON.stringify({ req }) });
  if (approve.status !== 200) return { b, approve, callback: null as Response | null, code: "", state: "", nonce };
  const back = new URL((await j(approve)).redirect);
  const code = back.searchParams.get("code")!;
  const state = back.searchParams.get("state")!;
  const callback = await b.affine("/api/oauth/callback", { method: "POST", body: JSON.stringify({ code, state, client_nonce: nonce }) });
  return { b, approve, callback, code, state, nonce };
}

/** What AFFiNE's "Move to trash" does, for every doc that matches: meta.pages[i].trash = true in the root doc. */
async function trash(match: (page: { id: string; title: string }) => boolean): Promise<number> {
  const s = await SyncSession.open(admin, ws);
  try {
    const doc = new Y.Doc();
    Y.applyUpdate(doc, Buffer.from((await s.load(ws))!, "base64"));
    const sv = Y.encodeStateVector(doc);
    const pages = doc.getMap("meta").get("pages") as Y.Array<Y.Map<unknown>>;
    const hit = pages.toArray().filter((p) => p.get("trash") !== true && match({ id: String(p.get("id")), title: String(p.get("title") ?? "") }));
    if (!hit.length) return 0;
    doc.transact(() => hit.forEach((p) => p.set("trash", true)));
    await s.push(ws, Buffer.from(Y.encodeStateAsUpdate(doc, sv)).toString("base64"));
    return hit.length;
  } finally {
    s.close();
  }
}

describe.skipIf(!API)("Docs block against the real AFFiNE", () => {
  beforeAll(async () => {
    pool = new pg.Pool({ connectionString: DB });
    ceo = await person(`tuan_${who}`, "CEO");
    lan = await person(`lan_${who}`, "SALES");
    khach = await person(`hang_${who}`, "SUPPORT");
    admin = new AffineAdmin(AFFINE, `docs-admin@${DOMAIN}`, ADMIN_PW);
  });
  afterAll(async () => {
    if (ws) await trash((p) => MADE_HERE.test(p.title) && p.title.endsWith(` ${tag}`)).catch((e) => console.error("docs-e2e: trash this run's docs:", e));
    await pool?.end();
  });

  it("status: configured, AFFiNE 0.27.4 and the bridge up, the shared workspace exists", async () => {
    const s = await j(await api("/api/b/docs/status", ceo));
    expect(s).toMatchObject({ configured: true, affine: true, bridge: true, version: "0.27.4", canManage: true });
    expect(s.workspace.name).toBe(WORKSPACE);
    ws = s.workspace.id;
    expect(s.openUrl).toBe(`${new URL(s.workspace.url).origin}/oidc/docs/start?path=${encodeURIComponent(new URL(s.workspace.url).pathname+"/all")}`);
  });

  it("seed: the pack's seed pages exist in AFFiNE and read back as markdown", async () => {
    await trash((p) => MADE_HERE.test(p.title));
    await api("/api/b/docs/seed", ceo, { method: "POST", body: "{}" });
    const list = (await j(await api("/api/b/docs/docs?limit=100", ceo))).docs as Array<{ id: string; title: string }>;
    const ban = list.find((d) => d.title === "Welcome");
    expect(ban, JSON.stringify(list.map((d) => d.title))).toBeTruthy();
    expect(list.map((d) => d.title)).toEqual(expect.arrayContaining(["How we work"]));
    const doc = await j(await api(`/api/b/docs/docs/${ban!.id}`, lan));
    expect(doc.markdown).toContain("whole team");
  });

  it("sign-in with the host: AFFiNE accepts our id_token, the person is a member of the shared workspace and can open its docs", async () => {
    const s = await affineSignIn(lan);
    expect(s.callback!.status, await s.callback!.clone().text()).toBe(200);
    const me = await s.b.me();
    expect(me?.email).toBe(`lan_${who}@${DOMAIN}`);
    const list = (await j(await api("/api/b/docs/docs", lan))).docs as Array<{ id: string }>;
    const r = await s.b.affine(`/api/workspaces/${ws}/docs/${list[0]!.id}`);
    expect(r.status).toBe(200);
    // AFFiNE lists the shared workspace for them
    const w = await s.b.affine("/graphql", { method: "POST", body: JSON.stringify({ query: "{ workspaces { id } }" }) });
    expect(((await w.json()) as { data: { workspaces: Array<{ id: string }> } }).data.workspaces.map((x) => x.id)).toContain(ws);
  });

  it("replayed code: AFFiNE's second callback with the same code gets no session", async () => {
    const s = await affineSignIn(khach);
    expect(s.callback!.status).toBe(200);
    const thief = new Browser();
    const again = await thief.affine("/api/oauth/callback", { method: "POST", body: JSON.stringify({ code: s.code, state: s.state, client_nonce: s.nonce }) });
    expect(again.status).not.toBe(200);
    expect(await thief.me()).toBeNull();
  });

  it("deactivated: the next sync bans them in AFFiNE; their live AFFiNE session stops working", async () => {
    const s = await affineSignIn(khach);
    expect(await s.b.me()).not.toBeNull();
    await pool.query("UPDATE users SET active=false WHERE id=$1", [khach.id]);
    const sync = await j(await api("/api/b/docs/sync", ceo, { method: "POST", body: "{}" }));
    expect(sync.locked).toContain(khach.id);
    expect(await s.b.me()).toBeNull();
    const list = (await j(await api("/api/b/docs/docs", ceo))).docs as Array<{ id: string }>;
    expect((await s.b.affine(`/api/workspaces/${ws}/docs/${list[0]!.id}`)).status).not.toBe(200);
    // and they cannot come back through the provider either
    expect((await api("/api/b/docs/status", khach)).status).toBe(401);
  });

  it("another workspace's user (an AFFiNE account outside the shared workspace) cannot read its docs", async () => {
    const email = `ngoai_${tag}@other.test`;
    const pw = randomBytes(12).toString("hex");
    await admin.gql("mutation($i: CreateUserInput!) { createUser(input: $i) { id } }", { i: { email, name: "Người ngoài", password: pw } });
    const b = new Browser();
    expect((await b.affine("/api/auth/sign-in", { method: "POST", body: JSON.stringify({ email, password: pw }) })).status).toBe(200);
    const list = (await j(await api("/api/b/docs/docs", ceo))).docs as Array<{ id: string }>;
    expect((await b.affine(`/api/workspaces/${ws}/docs/${list[0]!.id}`)).status).toBe(403);
  });

  it("Vietnamese diacritics round-trip through AFFiNE's own converter", async () => {
    const title = `Quy trình đổi trả — khách lẻ ${tag}`;
    const md = "## Bước một\n\nKiểm tra hoá đơn, tem bảo hành; ghi lý do “lỗi nhà sản xuất”. Ưu tiên khách quen.\n";
    const c = await j(await api("/api/b/docs/docs", lan, { method: "POST", body: JSON.stringify({ title, markdown: md }) }));
    const back = await j(await api(`/api/b/docs/docs/${c.id}`, ceo));
    expect(back.title).toBe(title);
    expect(back.markdown).toContain("Kiểm tra hoá đơn, tem bảo hành; ghi lý do “lỗi nhà sản xuất”. Ưu tiên khách quen.");
  });

  it("empty doc, and an update that changes title and body", async () => {
    const c = await j(await api("/api/b/docs/docs", lan, { method: "POST", body: JSON.stringify({ title: `Trống ${tag}` }) }));
    expect((await j(await api(`/api/b/docs/docs/${c.id}`, lan))).title).toBe(`Trống ${tag}`);
    expect((await api(`/api/b/docs/docs/${c.id}`, lan, { method: "PUT", body: JSON.stringify({ title: `Đã đổi ${tag}`, markdown: "Nội dung mới." }) })).status).toBe(200);
    const back = await j(await api(`/api/b/docs/docs/${c.id}`, lan));
    expect(back.title).toBe(`Đã đổi ${tag}`);
    expect(back.markdown).toContain("Nội dung mới.");
    const list = (await j(await api("/api/b/docs/docs?limit=100", lan))).docs as Array<{ id: string; title: string }>;
    expect(list.find((d) => d.id === c.id)?.title).toBe(`Đã đổi ${tag}`);
  });

  it("10k rows: a 10,000-item list survives AFFiNE", async () => {
    const md = Array.from({ length: 10_000 }, (_, i) => `- Mã SP-${i}: còn ${i % 97} cái`).join("\n");
    const c = await api("/api/b/docs/docs", lan, { method: "POST", body: JSON.stringify({ title: `Tồn kho 10k ${tag}`, markdown: md }) });
    expect(c.status).toBe(201);
    const back = await j(await api(`/api/b/docs/docs/${(await j(c)).id}`, lan));
    // AFFiNE writes bullets back as "* "
    const rows = back.markdown.split("\n").filter((l: string) => /^[*-] Mã SP-/.test(l));
    expect(rows).toHaveLength(10_000);
    expect(rows[9_999]).toBe("* Mã SP-9999: còn 8 cái");
  }, 120_000);

  it("huge paste: ~390k characters in one paragraph is stored and read back whole", async () => {
    const big = "Dòng dữ liệu dài. ".repeat(21_600);
    const c = await api("/api/b/docs/docs", lan, { method: "POST", body: JSON.stringify({ title: `Dán lớn ${tag}`, markdown: big }) });
    expect(c.status).toBe(201);
    const back = await j(await api(`/api/b/docs/docs/${(await j(c)).id}`, lan));
    expect(back.markdown.replace(/\s+/g, " ").trim().length).toBeGreaterThanOrEqual(big.trim().length - 10);
  }, 120_000);

  it("concurrent edits: 8 writers on one doc all answer 200 and the doc still parses", async () => {
    const c = await j(await api("/api/b/docs/docs", lan, { method: "POST", body: JSON.stringify({ title: `Cùng sửa ${tag}`, markdown: "khởi đầu" }) }));
    const res = await Promise.all(Array.from({ length: 8 }, (_, i) => api(`/api/b/docs/docs/${c.id}`, i % 2 ? lan : ceo, { method: "PUT", body: JSON.stringify({ markdown: `Bản ${i} của đoạn văn.` }) })));
    expect(res.map((r) => r.status)).toEqual(Array(8).fill(200));
    const back = await j(await api(`/api/b/docs/docs/${c.id}`, lan));
    expect(back.markdown).toMatch(/Bản \d của đoạn văn\./);
  }, 60_000);

  it("delete while open: once the doc is moved to the trash in AFFiNE, read and update answer 404", async () => {
    const c = await j(await api("/api/b/docs/docs", lan, { method: "POST", body: JSON.stringify({ title: `Sẽ xoá ${tag}`, markdown: "x" }) }));
    expect(await trash((p) => p.id === c.id)).toBe(1);
    expect((await api(`/api/b/docs/docs/${c.id}`, lan)).status).toBe(404);
    expect((await api(`/api/b/docs/docs/${c.id}`, lan, { method: "PUT", body: JSON.stringify({ markdown: "y" }) })).status).toBe(404);
    const list = (await j(await api("/api/b/docs/docs?limit=100", lan))).docs as Array<{ id: string }>;
    expect(list.some((d) => d.id === c.id)).toBe(false);
  });

  it("agents: a read-only MCP token reads a doc through AFFiNE's MCP server; revoked, it is refused", async () => {
    const t = await j(await api("/api/b/docs/agent-tokens", ceo, { method: "POST", body: JSON.stringify({ name: `Sales Agent ${tag}`, days: 30 }) }));
    const list = (await j(await api("/api/b/docs/docs?limit=100", ceo))).docs as Array<{ id: string; title: string }>;
    const page = list.find((d) => d.title === "Welcome")!;
    const mcp = (token: string) => fetch(t.mcpUrl, {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json", accept: "application/json, text/event-stream" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "read_document", arguments: { docId: page.id } } }),
    });
    const ok = await mcp(t.token);
    expect(ok.status).toBe(200);
    expect(await ok.text()).toContain("whole team");
    expect((await api(`/api/b/docs/agent-tokens/${t.id}`, ceo, { method: "DELETE" })).status).toBe(200);
    const no = await mcp(t.token);
    expect(no.status === 401 || no.status === 403 || (await no.text()).includes("error")).toBe(true);
  });

  it("no session, BOT and staff-without-manage are refused on the real api too", async () => {
    expect((await api("/api/b/docs/docs", null)).status).toBe(401);
    const bot = await person(`bot_${who}`, "BOT");
    expect((await api("/api/b/docs/docs", bot)).status).toBe(403);
    expect((await api("/api/b/docs/agent-tokens", lan)).status).toBe(403);
  });
});
