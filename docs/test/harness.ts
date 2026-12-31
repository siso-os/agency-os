// Test harness for the Docs block: a FRESH Postgres database per test file (dropped after), the SISO test host
// (@siso-blocks/host/testkit: its session guard, roles -> capabilities, users()), and the block mounted on a Hono app
// exactly as a host mounts it. The documents engine is either the in-memory one below or, with DOCS_E2E_AFFINE_URL
// set, the real AFFiNE sidecar (AffineBackend).
import { createHash, randomBytes } from "node:crypto";
import { Hono } from "hono";
import { migrateBlock } from "@siso-blocks/host";
import { blockHost, freshDatabase as freshHostDatabase, onError, person, requireSession, type Person, type TestDb } from "@siso-blocks/host/testkit";
import { AffineAdmin } from "../src/affine.ts";
import { AffineBackend, type BackendStatus, type DocBody, type DocsBackend, type DocSummary, type SetupInput } from "../src/backend.ts";
import { configFromEnv, createDocsBlock, type DocsBlock, type DocsConfig } from "../src/server.ts";
import { Bridge } from "../src/sync.ts";

export { person, type Person, type TestDb };

/** Staff read and write; only the CEO manages; a bot account gets nothing. */
export const DOCS_ROLES = {
  CEO: ["docs.read", "docs.write", "docs.manage"],
  SALES: ["docs.read", "docs.write"],
  MARKETING: ["docs.read", "docs.write"],
  SUPPORT: ["docs.read", "docs.write"],
  PRODUCT: ["docs.read", "docs.write"],
  BOT: [],
};

export const freshDatabase = () => freshHostDatabase("blocks_docs_test");

/** In-memory documents engine: same contract as AFFiNE's (DocsBackend), for the provider and permission tests. */
export class MemoryBackend implements DocsBackend {
  up = true;
  accounts = new Map<string, { enabled: boolean; name: string; sessions: number }>();
  members = new Set<string>();
  docs = new Map<string, { title: string; markdown: string; updatedAt: string; createdAt: string }>();
  tokens = new Map<string, { name: string; revoked: boolean }>();
  setups = 0;
  oidc: SetupInput["oidc"] | null = null;
  private fail() {
    if (!this.up) throw Object.assign(new Error("ECONNREFUSED"), { code: "ECONNREFUSED" });
  }
  async status(): Promise<BackendStatus> {
    return { affine: this.up, version: this.up ? "0.27.4" : null, bridge: this.up };
  }
  async setup(input: SetupInput) {
    this.fail();
    this.setups++;
    this.oidc = input.oidc;
    return { workspaceId: input.workspaceId ?? "ws-memory" };
  }
  async provision(_ws: string, email: string, name: string) {
    this.fail();
    const a = this.accounts.get(email) ?? { enabled: true, name, sessions: 0 };
    a.enabled = true;
    a.sessions++;
    this.accounts.set(email, a);
    this.members.add(email);
  }
  async lock(email: string) {
    this.fail();
    const a = this.accounts.get(email);
    if (!a) return false;
    a.enabled = false;
    a.sessions = 0;
    this.members.delete(email);
    return true;
  }
  async recent(_ws: string, limit: number): Promise<DocSummary[]> {
    this.fail();
    return [...this.docs].map(([id, d]) => ({ id, title: d.title, updatedAt: d.updatedAt, createdAt: d.createdAt }))
      .sort((a, b) => (b.updatedAt ?? "").localeCompare(a.updatedAt ?? "")).slice(0, limit);
  }
  async read(_ws: string, id: string): Promise<DocBody | null> {
    this.fail();
    const d = this.docs.get(id);
    return d ? { id, title: d.title, markdown: d.markdown } : null;
  }
  async create(_ws: string, id: string, title: string, markdown: string) {
    this.fail();
    const now = new Date().toISOString();
    this.docs.set(id, { title, markdown, createdAt: now, updatedAt: now });
  }
  async update(_ws: string, id: string, change: { title?: string; markdown?: string }) {
    this.fail();
    const d = this.docs.get(id);
    if (!d) return false;
    if (change.title !== undefined) d.title = change.title;
    if (change.markdown !== undefined) d.markdown = change.markdown;
    d.updatedAt = new Date().toISOString();
    return true;
  }
  async mintAgentToken(_ws: string, name: string, days: number) {
    this.fail();
    const id = `tok-${this.tokens.size + 1}`;
    this.tokens.set(id, { name, revoked: false });
    return { id, token: `secret-${randomBytes(6).toString("hex")}`, expiresAt: new Date(Date.now() + days * 864e5).toISOString() };
  }
  async revokeAgentToken(_ws: string, id: string) {
    this.fail();
    const t = this.tokens.get(id);
    if (t) t.revoked = true;
  }
}

export const E2E_AFFINE_URL = process.env.DOCS_E2E_AFFINE_URL?.trim() || "";

export function testConfig(over: Partial<DocsConfig> = {}): DocsConfig {
  return {
    issuer: "http://issuer.test/oidc/docs",
    authorizeUrl: "http://docs.test/oidc/docs/authorize",
    hostUrl: "http://host.test",
    publicUrl: "http://docs.test",
    clientId: "affine",
    clientSecret: "synthetic-client-secret",
    affineUrl: E2E_AFFINE_URL || "http://affine.invalid",
    bridgeUrl: process.env.DOCS_E2E_BRIDGE_URL?.trim() || "http://bridge.invalid",
    adminEmail: process.env.DOCS_E2E_ADMIN_EMAIL?.trim() || "docs-admin@example.test",
    adminPassword: process.env.DOCS_E2E_ADMIN_PASSWORD?.trim() || "unused",
    emailDomain: "example.test",
    workspaceName: "Acme",
    hostName: "Acme",
    syncSeconds: 0,
    ...over,
  };
}

export function realBackend(cfg: DocsConfig): AffineBackend {
  return new AffineBackend(new AffineAdmin(cfg.affineUrl, cfg.adminEmail, cfg.adminPassword), new Bridge(cfg.bridgeUrl));
}

export type Rig = {
  db: TestDb;
  app: Hono;
  block: DocsBlock;
  backend: DocsBackend;
  cfg: DocsConfig;
  host: ReturnType<typeof blockHost>;
  req(path: string, init?: RequestInit & { as?: Person }): Promise<Response>;
  close(): Promise<void>;
};

/** The block mounted the way a host mounts it: the session guard on /api/*, the block's routes, the host's error shape.
 *  With `env` and no `config` the block reads its config from that env when it mounts, as a host that passes { env }. */
export async function rig(opts: { backend?: DocsBackend; config?: Partial<DocsConfig> | null; env?: NodeJS.ProcessEnv } = {}): Promise<Rig> {
  const db = await freshDatabase();
  const fromEnv = opts.env !== undefined && opts.config === undefined;
  const cfg = fromEnv ? (configFromEnv(opts.env) ?? testConfig()) : testConfig(opts.config ?? {});
  const backend = opts.backend ?? new MemoryBackend();
  const block = createDocsBlock(fromEnv ? { env: opts.env, backend } : { config: opts.config === null ? null : cfg, backend, env: opts.env });
  await migrateBlock(db.pool, block);
  const app = new Hono();
  app.use("/api/*", requireSession(db.pool) as never);
  const host = blockHost(db.pool, DOCS_ROLES);
  block.mount(app, host);
  app.onError((e, c) => onError(e, c as never));
  return {
    db, app, block, backend, cfg, host,
    req(path, init = {}) {
      const { as, ...rest } = init;
      const headers = new Headers(rest.headers);
      if (as) headers.set("cookie", as.cookie);
      if (rest.body && typeof rest.body === "string" && !headers.has("content-type")) headers.set("content-type", "application/json");
      return Promise.resolve(app.request(path, { ...rest, headers }));
    },
    async close() {
      block.stop();
      await db.drop();
    },
  };
}

/** PKCE pair (S256). */
export function pkce() {
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  return { verifier, challenge };
}

/** Drive the browser half of a sign-in: authorize -> approve (as the person). Returns the code and state. */
export async function signIn(r: Rig, who: Person, over: Record<string, string> = {}) {
  const p = pkce();
  const q = new URLSearchParams({
    client_id: r.cfg.clientId, redirect_uri: `${r.cfg.publicUrl}/oauth/callback`, response_type: "code",
    scope: "openid profile email", state: "st-1", nonce: "n-1", code_challenge: p.challenge, code_challenge_method: "S256", ...over,
  });
  const a = await r.req(`/oidc/docs/authorize?${q}`);
  if (a.status !== 302) return { authorize: a, code: null, verifier: p.verifier, approve: null };
  const req = new URL(a.headers.get("location")!).searchParams.get("req")!;
  const approve = await r.req("/api/b/docs/oidc/approve", { method: "POST", body: JSON.stringify({ req }), as: who });
  if (approve.status !== 200) return { authorize: a, code: null, verifier: p.verifier, approve, req };
  const redirect = new URL(((await approve.json()) as { redirect: string }).redirect);
  return { authorize: a, code: redirect.searchParams.get("code"), state: redirect.searchParams.get("state"), verifier: p.verifier, approve, req, redirect };
}

export function tokenForm(r: Rig, code: string, verifier: string, over: Record<string, string> = {}) {
  return new URLSearchParams({
    grant_type: "authorization_code", code, redirect_uri: `${r.cfg.publicUrl}/oauth/callback`,
    client_id: r.cfg.clientId, client_secret: r.cfg.clientSecret, code_verifier: verifier, ...over,
  });
}

export async function token(r: Rig, form: URLSearchParams, headers: Record<string, string> = {}) {
  return r.req("/oidc/docs/token", { method: "POST", body: form.toString(), headers: { "content-type": "application/x-www-form-urlencoded", ...headers } });
}
