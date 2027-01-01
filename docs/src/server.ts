// SISO block: Docs (replaces Notion). Upstream AFFiNE runs beside the host as an intact sidecar (compose.yaml); the
// host becomes AFFiNE's OpenID Connect provider ("sign in with <DOCS_HOST_NAME>"), adds each person to the shared workspace on
// first sign-in, and bans them in AFFiNE when the host deactivates them. People and agents read, create and update
// docs through JSON routes under /api/b/docs/ with the host's session rules (API.md).
//
// Routes
//   public (no host session; an OIDC provider's endpoints are called by AFFiNE's server and the browser):
//     GET  /oidc/docs/.well-known/openid-configuration   GET /oidc/docs/jwks
//     GET  /oidc/docs/authorize    POST /oidc/docs/token    GET /oidc/docs/userinfo
//   behind the host's session guard (/api/*):
//     GET  /api/b/docs/status            POST /api/b/docs/oidc/approve      (docs.read)
//     GET  /api/b/docs/docs              GET  /api/b/docs/docs/:id           (docs.read)
//     POST /api/b/docs/docs              PUT  /api/b/docs/docs/:id           (docs.write)
//     GET|POST /api/b/docs/agent-tokens  DELETE /api/b/docs/agent-tokens/:id (docs.manage)
//     POST /api/b/docs/sync              POST /api/b/docs/seed               (docs.manage)
//     GET  /api/b/docs/templates         GET  /api/b/docs/templates/:id      (docs.read; 0.2.0, also when not configured)
//     POST /api/b/docs/docs {template}   a new page from an SOP template      (docs.write)
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { browserEntry } from "./browser-entry.ts";
import { hostFrameAncestor, safeWorkspacePath } from "./workspace-path.ts";
import { randomBytes } from "node:crypto";
import { withBlockDatabase, createOidcProvider, OidcError, sha256, type BlockHost, type BlockUser, type Claims, type OidcClient, type ServerBlock } from "@siso-blocks/host";
import type pg from "pg";
import { AffineAdmin } from "./affine.ts";
import { AffineBackend, type DocsBackend } from "./backend.ts";
import { Bridge } from "./sync.ts";

const ID = "docs";
const oidc = createOidcProvider(ID, {
  groups: false,
  expiredRequestMessage: "Yêu cầu đăng nhập đã hết hạn hoặc đã dùng. Mở lại Tài liệu.",
});
/** The block's folder (migrations/, seed/). From source it is next to src/; inside the host's esbuild bundle
 *  (a host's bundle) import.meta.url is the bundle, so fall back to <cwd>/blocks/docs. */
export const BLOCK_DIR = [join(dirname(fileURLToPath(import.meta.url)), ".."), join(process.cwd(), "blocks", ID)].find((d) =>
  existsSync(join(d, "migrations", "0001_docs.sql")),
) ?? join(process.cwd(), "blocks", ID);
export const MAX_MARKDOWN = 400_000; // characters; the host's body limit is 1 MB
export const MAX_TITLE = 300;

export type DocsConfig = {
  /** The issuer as AFFiNE's server reaches the host api, e.g. http://api:3001/oidc/docs. */
  issuer: string;
  /** Browser URL of /oidc/docs/authorize (served on the Docs origin by block.caddy). */
  authorizeUrl: string;
  /** Browser origin of the host app (the approve page /b/docs/dang-nhap lives there). */
  hostUrl: string;
  /** Browser origin of AFFiNE (AFFINE_SERVER_EXTERNAL_URL). */
  publicUrl: string;
  clientId: string;
  clientSecret: string;
  /** AFFiNE and the bridge on the compose network. */
  affineUrl: string;
  bridgeUrl: string;
  adminEmail: string;
  adminPassword: string;
  emailDomain: string;
  workspaceName: string;
  /** The host's name as people see it (sign-in page, AFFiNE admin). */
  hostName: string;
  /** How often deactivated people are locked out of AFFiNE (seconds; 0: only on POST /sync). */
  syncSeconds: number;
  /** 0.2.1, optional: the tenant pack's seed pages and SOP templates, and the {{date}} format and day in templates. Each
   *  left out is read on each request from the block's env (DOCS_SEED_DIR, DOCS_TEMPLATES_DIR, DOCS_LOCALE,
   *  DOCS_TIME_ZONE), then defaults to seed/ and templates/ beside the block, en-GB, UTC. configFromEnv sets none. */
  seedDir?: string;
  templatesDir?: string;
  locale?: string;
  timeZone?: string;
};

export function configFromEnv(env: NodeJS.ProcessEnv = process.env): DocsConfig | null {
  const v = (k: string, d = "") => (env[k] ?? d).trim();
  const publicUrl = v("DOCS_PUBLIC_URL", "http://127.0.0.1:5281").replace(/\/+$/, "");
  const cfg: DocsConfig = {
    issuer: v("DOCS_OIDC_ISSUER", "http://api:3001/oidc/docs").replace(/\/+$/, ""),
    authorizeUrl: v("DOCS_OIDC_AUTHORIZE_URL", `${publicUrl}/oidc/docs/authorize`),
    hostUrl: v("DOCS_HOST_URL").replace(/\/+$/, ""),
    publicUrl,
    clientId: v("DOCS_OIDC_CLIENT_ID", "affine"),
    clientSecret: v("DOCS_OIDC_CLIENT_SECRET"),
    affineUrl: v("DOCS_AFFINE_URL", "http://docs-affine:3010"),
    bridgeUrl: v("DOCS_BRIDGE_URL", "http://docs-bridge:3011"),
    adminPassword: v("DOCS_AFFINE_ADMIN_PASSWORD"),
    emailDomain: v("DOCS_EMAIL_DOMAIN", "example.invalid"),
    adminEmail: "",
    hostName: v("DOCS_HOST_NAME", "Agency OS"),
    workspaceName: "",
    syncSeconds: Number(v("DOCS_SYNC_SECONDS", "60")) || 0,
  };
  cfg.adminEmail = v("DOCS_AFFINE_ADMIN_EMAIL", `docs-admin@${cfg.emailDomain}`);
  cfg.workspaceName = v("DOCS_WORKSPACE_NAME", cfg.hostName);
  // Without the two secrets the block mounts but answers "not configured" (status) and 503 (everything else).
  if (!cfg.clientSecret || !cfg.adminPassword) return null;
  // AFFiNE 0.27.4 refuses a password outside 8..32 characters (validators.assertValidPassword): say so at boot.
  if (cfg.adminPassword.length < 8 || cfg.adminPassword.length > 32) {
    console.error(JSON.stringify({ event: "docs.config_invalid", reason: "DOCS_AFFINE_ADMIN_PASSWORD must be 8 to 32 characters" }));
    return null;
  }
  if (cfg.clientSecret.length < 16) {
    console.error(JSON.stringify({ event: "docs.config_invalid", reason: "DOCS_OIDC_CLIENT_SECRET must be at least 16 characters" }));
    return null;
  }
  return cfg;
}

/** A person's AFFiNE email: their username, made email-safe; the id is added whenever the username had to change, so
 *  two usernames can never land on one AFFiNE account ("Tuấn" and "tuan" stay two people). */
export function emailFor(user: Pick<BlockUser, "id" | "username">, domain: string): string {
  const plain = user.username.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase();
  const slug = plain.replace(/[^a-z0-9._-]+/g, "-").replace(/^[-.]+|[-.]+$/g, "").slice(0, 40);
  const local = !slug ? `user-${user.id}` : slug === user.username ? slug : `${slug}.${user.id}`;
  return `${local}@${domain}`;
}

const claimsFor = (u: BlockUser, domain: string): Claims => ({
  sub: u.id, email: emailFor(u, domain), email_verified: true, name: u.name || u.username, preferred_username: u.username,
});

type Ctx = {
  req: {
    url: string;
    query(): Record<string, string>;
    param(k: string): string | undefined;
    header(k: string): string | undefined;
    json(): Promise<unknown>;
    parseBody(): Promise<Record<string, unknown>>;
  };
  header(name: string, value: string): void;
  json(body: unknown, status?: number, headers?: Record<string, string>): Response;
  html(body: string, status?: number): Response;
  redirect(url: string, status?: number): Response;
};

/** Seed pages (seed/*.md): made-up SOPs in Vietnamese. The first "# " line is the title. */
/** Where a tenant's pack keeps its seed pages and SOP templates (never shipped in the block: they are the tenant's own). */
export const seedDir = (env: NodeJS.ProcessEnv = process.env) => env.DOCS_SEED_DIR?.trim() || join(BLOCK_DIR, "seed");
export const templatesDir = (env: NodeJS.ProcessEnv = process.env) => env.DOCS_TEMPLATES_DIR?.trim() || join(BLOCK_DIR, "templates");

export function seedPages(dir = seedDir()): Array<{ title: string; markdown: string }> {
  return readdirSync(dir).filter((f) => f.endsWith(".md")).sort().map((f) => {
    const text = readFileSync(join(dir, f), "utf8");
    const [first, ...rest] = text.split("\n");
    return { title: (first ?? f).replace(/^#\s+/, "").trim(), markdown: rest.join("\n").trim() + "\n" };
  });
}

/**
 * SOP templates (0.2.0): a tenant's own procedures, one Markdown file each in DOCS_TEMPLATES_DIR (default templates/
 * beside the block, empty in the release). A file is front matter (group, about, source; the Vietnamese keys nhom,
 * mo_ta, nguon are read too), then "# Title", then the body; {{date}} / {{ngay}} and {{person}} / {{nguoi}} are filled
 * in when a page is made from it.
 */
export type DocTemplate = { id: string; title: string; group: string; about: string; source: string; sections: string[]; markdown: string };
export function templates(dir = templatesDir()): DocTemplate[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((f) => f.endsWith(".md")).sort().map((f) => {
    const text = readFileSync(join(dir, f), "utf8").replace(/\r\n/g, "\n");
    const fm = /^---\n([\s\S]*?)\n---\n/.exec(text);
    const meta = Object.fromEntries((fm?.[1] ?? "").split("\n").map((l) => /^(\w+):\s*(.*)$/.exec(l)).filter((m): m is RegExpExecArray => !!m).map((m) => [m[1]!, m[2]!.trim()]));
    const body = fm ? text.slice(fm[0].length) : text;
    const [first, ...rest] = body.trimStart().split("\n");
    const markdown = rest.join("\n").trim() + "\n";
    return {
      id: f.replace(/^\d+-/, "").replace(/\.md$/, ""),
      title: (first ?? f).replace(/^#\s+/, "").trim(),
      group: meta.group ?? meta.nhom ?? "Khác", about: meta.about ?? meta.mo_ta ?? "", source: meta.source ?? meta.nguon ?? "",
      sections: [...markdown.matchAll(/^##\s+(.+)$/gm)].map((m) => m[1]!.trim()),
      markdown,
    };
  });
}
/** The four pack settings, each from the config's field, then env, then the default (0.2.1). */
type Pack = { seedDir: string; templatesDir: string; locale: string; timeZone: string };
const pack = (cfg: DocsConfig | null, env: NodeJS.ProcessEnv): Pack => ({
  seedDir: cfg?.seedDir?.trim() || seedDir(env),
  templatesDir: cfg?.templatesDir?.trim() || templatesDir(env),
  locale: cfg?.locale?.trim() || env.DOCS_LOCALE?.trim() || "en-GB",
  timeZone: cfg?.timeZone?.trim() || env.DOCS_TIME_ZONE?.trim() || "UTC",
});
const fill = (markdown: string, who: string, now: Date, { locale, timeZone }: Pick<Pack, "locale" | "timeZone">): string => {
  const date = now.toLocaleDateString(locale, { timeZone, day: "2-digit", month: "2-digit", year: "numeric" });
  return markdown.replace(/\{\{\s*(?:date|ngay)\s*\}\}/g, date).replace(/\{\{\s*(?:person|nguoi)\s*\}\}/g, who);
};

/** A template's body with {{date}} (today, in DOCS_TIME_ZONE / DOCS_LOCALE) and {{person}} filled in. */
export function fillTemplate(markdown: string, who: string, now = new Date(), env: NodeJS.ProcessEnv = process.env): string {
  return fill(markdown, who, now, pack(null, env));
}

export type DocsBlockOptions = {
  /** Config; default: configFromEnv(env) when the block mounts. null: not configured. */
  config?: DocsConfig | null;
  /** The documents engine; default: the AFFiNE sidecar from the config. */
  backend?: DocsBackend;
  /** 0.2.1: where the block reads every DOCS_* setting: its config when it mounts (unless `config` is given), and on
   *  each request the pack settings the config leaves out (seed pages, templates, the {{date}} locale and time zone).
   *  Default: the process's environment, read when it is needed (as 0.2.0). Given, the block never reads the
   *  process's environment. */
  env?: NodeJS.ProcessEnv;
  /** Whether the sample pages may be made here (default: yes). A host that holds real data answers no: the status says
   *  canSeed false (the page offers no "make sample pages") and POST /api/b/docs/seed is refused with 409. */
  seedAllowed?: () => boolean | Promise<boolean>;
};

export type DocsBlock = ServerBlock & {
  /** Lock out everyone the host deactivated (or who lost docs.read), and erase PII for members deleted from the host. Returns the user ids locked now. */
  reconcile(host: BlockHost): Promise<string[]>;
  /** Lock out and erase personal fields (username, email, name) for one member in docs.members. Returns true if a member row existed. */
  eraseMember(userId: string): Promise<boolean>;
  stop(): void;
};

export function createDocsBlock(options: DocsBlockOptions = {}): DocsBlock {
  let cfg: DocsConfig | null = null;
  let backend: DocsBackend | null = null;
  let timer: ReturnType<typeof setInterval> | null = null;
  let ready: Promise<string> | null = null;
  let pool: pg.Pool | null = null;
  // Looked up each time it is needed, so a host that passes nothing sees its environment as 0.2.0 did.
  const env = () => options.env ?? process.env;
  /** Seed pages, templates and the {{date}} locale and zone, for this request. */
  const settings = () => pack(cfg, env());

  const client = (): OidcClient => ({
    app: ID,
    clientId: cfg!.clientId,
    clientSecret: cfg!.clientSecret,
    redirectUris: [`${cfg!.publicUrl}/oauth/callback`],
    requirePkce: true,
  });

  const setting = async <T>(key: string): Promise<T | null> =>
    ((await pool!.query<{ value: T }>("SELECT value FROM docs.settings WHERE key=$1", [key])).rows[0]?.value ?? null);
  const setSetting = (key: string, value: unknown) =>
    pool!.query("INSERT INTO docs.settings(key, value) VALUES ($1,$2) ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value, updated_at=now()", [key, JSON.stringify(value)]);

  /** The shared workspace id, after first-boot setup (idempotent; retried after a failure). */
  const workspace = (): Promise<string> => {
    ready ??= (async () => {
      const known = await setting<string>("workspace_id");
      const { workspaceId } = await backend!.setup({
        workspaceId: known,
        workspaceName: cfg!.workspaceName,
        oidc: { clientId: cfg!.clientId, clientSecret: cfg!.clientSecret, issuer: cfg!.issuer },
      });
      if (workspaceId !== known) await setSetting("workspace_id", workspaceId);
      return workspaceId;
    })().catch((e) => {
      ready = null;
      throw e;
    });
    return ready;
  };

  const log = (u: BlockUser | null, action: string, docId: string | null, detail: Record<string, unknown> = {}) =>
    pool!.query("INSERT INTO docs.activity(user_id, username, action, doc_id, detail) VALUES ($1,$2,$3,$4,$5)", [u?.id ?? null, u?.username ?? null, action, docId, detail]);

  const openUrl = (ws: string, docId?: string) => `${cfg!.publicUrl}/workspace/${ws}${docId ? `/${docId}` : ""}`;
  /** Start on the Docs origin, use AFFiNE preflight and its callback, and return to the shared workspace. */
  const signInThen = (path: string) => `${cfg!.publicUrl}/oidc/docs/start?path=${encodeURIComponent(path)}`;

  async function eraseMember(userId: string): Promise<boolean> {
    if (!pool) return false;
    const row = (await pool.query<{ user_id: string; email: string }>(
      "SELECT user_id, email FROM docs.members WHERE user_id=$1",
      [userId],
    )).rows[0];
    if (!row) return false;
    const erasedEmail = `erased-${userId}@invalid`;
    if (backend && cfg && row.email !== erasedEmail) await backend.lock(row.email);
    await oidc.revokeUser(pool, userId);
    const res = await pool.query(
      "UPDATE docs.members SET username='', email='erased-'||user_id||'@invalid', name='', state='locked', locked_at=COALESCE(locked_at, now()) WHERE user_id=$1",
      [userId],
    );
    await log(null, "member.erased", null, { user_id: userId });
    return (res.rowCount ?? 0) > 0;
  }

  async function reconcile(host: BlockHost): Promise<string[]> {
    if (!pool || !backend || !cfg || !host.users) return [];
    const people = new Map((await host.users()).map((u) => [u.id, u]));
    const members = (await pool.query<{ user_id: string; email: string; state: string }>(
      "SELECT user_id, email, state FROM docs.members WHERE state='active' OR email <> ('erased-' || user_id || '@invalid') OR name <> '' OR username <> ''",
    )).rows;
    const locked: string[] = [];
    for (const m of members) {
      const u = people.get(m.user_id);
      if (!u) {
        await eraseMember(m.user_id);
        if (m.state === "active") locked.push(m.user_id);
        continue;
      }
      if (m.state !== "active" || (u.active && host.can(u, "docs.read"))) continue;
      await backend.lock(m.email);
      await oidc.revokeUser(pool, m.user_id);
      await pool.query("UPDATE docs.members SET state='locked', locked_at=now() WHERE user_id=$1", [m.user_id]);
      await log(null, "member.locked", null, { user_id: m.user_id, reason: u.active ? "no_capability" : "deactivated" });
      locked.push(m.user_id);
    }
    return locked;
  }

  const block: DocsBlock = {
    id: ID,
    migrationsDir: join(BLOCK_DIR, "migrations"),
    reconcile,
    eraseMember,
    stop() {
      if (timer) clearInterval(timer);
      timer = null;
    },
    mount(app, host) {
      pool = host.pool;
      cfg = options.config === undefined ? configFromEnv(env()) : options.config;
      if (cfg) backend = options.backend ?? new AffineBackend(new AffineAdmin(cfg.affineUrl, cfg.adminEmail, cfg.adminPassword), new Bridge(cfg.bridgeUrl));

      const notConfigured = (c: Ctx) => c.json({ detail: "Tài liệu chưa được cấu hình trên máy chủ này (DOCS_OIDC_CLIENT_SECRET, DOCS_AFFINE_ADMIN_PASSWORD)" }, 503);
      const unavailable = (c: Ctx, e: unknown) => {
        // AFFiNE's and the bridge's own error text (no document content); never the request body.
        console.error(JSON.stringify({ event: "docs.backend_error", name: (e as Error)?.name, code: (e as { code?: string })?.code, message: String((e as Error)?.message ?? "").slice(0, 160) }));
        return c.json({ detail: "Máy chủ Tài liệu (AFFiNE) chưa sẵn sàng — thử lại sau ít phút" }, 503);
      };
      const oidcFail = (c: Ctx, e: unknown) => {
        if (e instanceof OidcError) return c.json({ error: e.error, error_description: e.message }, e.status, { "cache-control": "no-store" });
        throw e;
      };
      /** The person, checked for a capability (the host's guard has already checked the session). */
      const who = (c: Ctx, capability: string): BlockUser | Response => {
        const u = host.user(c);
        if (!u) return c.json({ detail: "Chưa đăng nhập" }, 401);
        if (!host.can(u, capability)) return c.json({ detail: "Bạn không có quyền với Tài liệu" }, 403);
        return u;
      };
      const body = async (c: Ctx): Promise<Record<string, unknown> | null> => {
        try {
          const b = await c.req.json();
          return b && typeof b === "object" && !Array.isArray(b) ? (b as Record<string, unknown>) : null;
        } catch {
          return null;
        }
      };

      /** The person is still active and may read Docs (a lock or a lost capability ends their OIDC at once). */
      const stillActive = async (sub: string) => {
        if (!host.users) return true;
        const u = (await host.users()).find((x) => x.id === sub);
        return !!u && u.active && host.can(u, "docs.read");
      };

      // This page runs on AFFiNE's origin (Caddy forwards /oidc/docs/* to this block). No OS cookie is copied:
      // preflight binds a browser nonce; the existing OIDC approval checks the OS session and provisions membership.
      app.get("/oidc/docs/start", async (c: Ctx) => {
        if (!cfg || !backend) return notConfigured(c);
        const ws = await workspace();
        const requested = c.req.query().path ?? "";
        const workspaceRoot = `/workspace/${ws}`;
        const root = `${workspaceRoot}/all`;
        const path = safeWorkspacePath(requested, ws) ?? root;
        const expected = new URL(cfg.publicUrl);
        if (new URL(c.req.url).host !== expected.host) return c.redirect(signInThen(path), 302);
        const nonce = randomBytes(18).toString("base64");
        c.header("cache-control", "no-store");
        c.header("Content-Security-Policy", `default-src 'none'; script-src 'nonce-${nonce}'; connect-src 'self'; base-uri 'none'; frame-ancestors ${hostFrameAncestor(cfg.hostUrl)}`);
        return c.html(browserEntry(path, cfg.authorizeUrl, nonce, cfg.hostName, c.req.query().lang === "en" ? "en" : "vi"));
      });

      // ------------------------------------------------------------------ OIDC provider (public)
      app.get("/oidc/docs/.well-known/openid-configuration", (c: Ctx) =>
        cfg ? c.json(oidc.discovery(cfg.issuer, cfg.authorizeUrl)) : notConfigured(c));
      app.get("/oidc/docs/jwks", async (c: Ctx) => {
        if (!cfg) return notConfigured(c);
        await oidc.signingKey(pool!);
        return c.json(await oidc.jwks(pool!));
      });
      app.get("/oidc/docs/authorize", async (c: Ctx) => {
        if (!cfg) return notConfigured(c);
        try {
          const id = await oidc.startAuthorize(pool!, client(), c.req.query());
          return c.redirect(`${cfg.hostUrl}/b/docs/dang-nhap?req=${encodeURIComponent(id)}`, 302);
        } catch (e) {
          if (e instanceof OidcError) return c.html(`<!doctype html><meta charset="utf-8"><title>Tài liệu</title><p>${e.message.replace(/[<>&]/g, "")}</p>`, e.status);
          throw e;
        }
      });
      // security-os: public-route — RFC 6749 OIDC token exchange authenticates via client_secret/PKCE + authorization code, not browser session
      app.post("/oidc/docs/token", async (c: Ctx) => {
        if (!cfg) return notConfigured(c);
        try {
          const form = await c.req.parseBody();
          const s = (k: string) => (typeof form[k] === "string" ? (form[k] as string) : undefined);
          const basic = /^Basic\s+(\S+)$/i.exec(c.req.header("authorization") ?? "")?.[1];
          const out = await oidc.exchange(pool!, client(), cfg.issuer, {
            grant_type: s("grant_type"), code: s("code"), redirect_uri: s("redirect_uri"), client_id: s("client_id"),
            client_secret: s("client_secret"), code_verifier: s("code_verifier"), basic,
          }, stillActive);
          await pool!.query("UPDATE docs.members SET last_sign_in_at=now() WHERE user_id=(SELECT user_id FROM docs.oidc_codes WHERE code_hash=$1)", [sha256(s("code")!)]);
          return c.json(out, 200, { "cache-control": "no-store", pragma: "no-cache" });
        } catch (e) {
          return oidcFail(c, e);
        }
      });
      app.get("/oidc/docs/userinfo", async (c: Ctx) => {
        if (!cfg) return notConfigured(c);
        try {
          const claims = await oidc.userinfo(pool!, ID, c.req.header("authorization"));
          // An access token issued before a lock does not outlive it (goldenpath): the host refuses the session at once,
          // so the token is revoked and refused at once too, not at the next sync.
          if (!(await stillActive(claims.sub))) {
            await oidc.revokeUser(pool!, claims.sub);
            throw new OidcError(401, "invalid_token", "token unknown, expired or revoked");
          }
          return c.json(claims, 200, { "cache-control": "no-store" });
        } catch (e) {
          return oidcFail(c, e);
        }
      });

      // ------------------------------------------------------------------ session routes
      app.get("/api/b/docs/status", async (c: Ctx) => {
        const u = who(c, "docs.read");
        if (u instanceof Response) return u;
        if (!cfg || !backend) return c.json({ configured: false, affine: false, bridge: false, version: null, workspace: null, member: null, canManage: host.can(u, "docs.manage"), canSeed: host.can(u, "docs.manage") && (await (options.seedAllowed?.() ?? true)) });
        const st = await backend.status();
        let ws: string | null = null;
        if (st.affine && st.bridge) ws = await workspace().catch(() => null);
        const m = (await pool!.query<{ state: string; last_sign_in_at: string | null }>("SELECT state, last_sign_in_at FROM docs.members WHERE user_id=$1", [u.id])).rows[0] ?? null;
        return c.json({
          configured: true, ...st,
          workspace: ws ? { id: ws, name: cfg.workspaceName, url: openUrl(ws) } : null,
          // "Mở Tài liệu": through AFFiNE's OIDC start into the workspace, so nobody sees AFFiNE's sign-in page.
          openUrl: signInThen(ws ? `/workspace/${ws}/all` : "/"),
          member: m, canManage: host.can(u, "docs.manage"), canWrite: host.can(u, "docs.write"),
          canSeed: host.can(u, "docs.manage") && (await (options.seedAllowed?.() ?? true)),
        });
      });

      // SOP templates are files of the block: listed even before AFFiNE is configured (the page shows them; making a
      // page from one needs AFFiNE).
      app.get("/api/b/docs/templates", async (c: Ctx) => {
        const u = who(c, "docs.read");
        if (u instanceof Response) return u;
        return c.json({ templates: templates(settings().templatesDir).map(({ markdown: _m, ...t }) => t) });
      });
      app.get("/api/b/docs/templates/:id", async (c: Ctx) => {
        const u = who(c, "docs.read");
        if (u instanceof Response) return u;
        const s = settings();
        const t = templates(s.templatesDir).find((x) => x.id === c.req.param("id"));
        if (!t) return c.json({ detail: "Không có mẫu này" }, 404);
        return c.json({ ...t, markdown: fill(t.markdown, u.name || u.username, new Date(), s) });
      });

      // Not configured: only the status and templates above answer; the data routes do not exist.
      if (!cfg || !backend) return;

      app.post("/api/b/docs/oidc/approve", async (c: Ctx) => {
        const u = who(c, "docs.read");
        if (u instanceof Response) return u;
        if (!cfg) return notConfigured(c);
        const b = await body(c);
        const req = typeof b?.req === "string" ? b.req : "";
        if (!req) return c.json({ detail: "Thiếu mã yêu cầu đăng nhập" }, 422);
        const claims = claimsFor(u, cfg.emailDomain);
        // Peek first: a dead request must not provision anyone.
        const live = await pool!.query("SELECT 1 FROM docs.oidc_requests WHERE id=$1 AND used_at IS NULL AND expires_at > now()", [req]);
        if (!live.rowCount) return c.json({ detail: "Yêu cầu đăng nhập đã hết hạn hoặc đã dùng. Mở lại Tài liệu." }, 400);
        try {
          const ws = await workspace();
          await backend!.provision(ws, claims.email, claims.name);
        } catch (e) {
          return unavailable(c, e);
        }
        await pool!.query(
          `INSERT INTO docs.members(user_id, username, email, name, state) VALUES ($1,$2,$3,$4,'active')
           ON CONFLICT (user_id) DO UPDATE SET username=EXCLUDED.username, email=EXCLUDED.email, name=EXCLUDED.name, state='active', locked_at=NULL`,
          [u.id, u.username, claims.email, claims.name],
        );
        try {
          const redirect = await oidc.approve(pool!, req, claims);
          await log(u, "signin.approved", null);
          return c.json({ redirect });
        } catch (e) {
          if (e instanceof OidcError) return c.json({ detail: e.message }, e.status);
          throw e;
        }
      });

      app.get("/api/b/docs/docs", async (c: Ctx) => {
        const u = who(c, "docs.read");
        if (u instanceof Response) return u;
        if (!cfg || !backend) return notConfigured(c);
        const limit = Math.min(100, Math.max(1, Number(c.req.query().limit ?? 20) || 20));
        try {
          const ws = await workspace();
          const docs = await backend.recent(ws, limit);
          return c.json({ docs: docs.map((d) => ({ ...d, url: openUrl(ws, d.id) })) });
        } catch (e) {
          return unavailable(c, e);
        }
      });

      app.get("/api/b/docs/docs/:id", async (c: Ctx) => {
        const u = who(c, "docs.read");
        if (u instanceof Response) return u;
        if (!cfg || !backend) return notConfigured(c);
        const id = c.req.param("id") ?? "";
        if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) return c.json({ detail: "Mã trang không hợp lệ" }, 422);
        try {
          const ws = await workspace();
          const doc = await backend.read(ws, id);
          if (!doc) return c.json({ detail: "Không có trang này (đã xoá hoặc chưa từng có)" }, 404);
          return c.json({ ...doc, url: openUrl(ws, id) });
        } catch (e) {
          return unavailable(c, e);
        }
      });

      const checkText = (title: unknown, markdown: unknown, requireTitle: boolean): string | null => {
        if (requireTitle && (typeof title !== "string" || !title.trim())) return "Cần tiêu đề (title)";
        if (title !== undefined && (typeof title !== "string" || title.length > MAX_TITLE)) return `Tiêu đề tối đa ${MAX_TITLE} ký tự`;
        if (markdown !== undefined && typeof markdown !== "string") return "markdown phải là chữ";
        if (typeof markdown === "string" && markdown.length > MAX_MARKDOWN) return `Nội dung quá dài (tối đa ${MAX_MARKDOWN} ký tự)`;
        return null;
      };

      app.post("/api/b/docs/docs", async (c: Ctx) => {
        const u = who(c, "docs.write");
        if (u instanceof Response) return u;
        if (!cfg || !backend) return notConfigured(c);
        const b = await body(c);
        if (!b) return c.json({ detail: "Cần JSON {title, markdown}" }, 422);
        // From a template (0.2.0): {template, title?}; the title defaults to the template's, the body is the template's
        // with {{ngay}} and {{nguoi}} filled. markdown is not accepted beside a template.
        if (b.template !== undefined) {
          const s = settings();
          const t = typeof b.template === "string" ? templates(s.templatesDir).find((x) => x.id === b.template) : undefined;
          if (!t) return c.json({ detail: "Không có mẫu này" }, 422);
          if (b.markdown !== undefined) return c.json({ detail: "Tạo từ mẫu thì không gửi kèm markdown" }, 422);
          if (b.title === undefined || (typeof b.title === "string" && !b.title.trim())) b.title = t.title;
          b.markdown = fill(t.markdown, u.name || u.username, new Date(), s);
        }
        const bad = checkText(b.title, b.markdown ?? "", true);
        if (bad) return c.json({ detail: bad }, bad.startsWith("Nội dung quá dài") ? 413 : 422);
        const id = randomBytes(8).toString("base64url");
        try {
          const ws = await workspace();
          await backend.create(ws, id, (b.title as string).trim(), (b.markdown as string | undefined) ?? "");
          await log(u, "doc.created", id, { title: (b.title as string).trim(), ...(typeof b.template === "string" ? { template: b.template } : {}) });
          return c.json({ id, url: openUrl(ws, id) }, 201);
        } catch (e) {
          return unavailable(c, e);
        }
      });

      app.put("/api/b/docs/docs/:id", async (c: Ctx) => {
        const u = who(c, "docs.write");
        if (u instanceof Response) return u;
        if (!cfg || !backend) return notConfigured(c);
        const id = c.req.param("id") ?? "";
        if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) return c.json({ detail: "Mã trang không hợp lệ" }, 422);
        const b = await body(c);
        if (!b || (b.title === undefined && b.markdown === undefined)) return c.json({ detail: "Cần JSON {title?, markdown?}" }, 422);
        const bad = checkText(b.title, b.markdown, false);
        if (bad) return c.json({ detail: bad }, bad.startsWith("Nội dung quá dài") ? 413 : 422);
        try {
          const ws = await workspace();
          const ok = await backend.update(ws, id, { title: (b.title as string | undefined)?.trim(), markdown: b.markdown as string | undefined });
          if (!ok) return c.json({ detail: "Không có trang này (đã xoá hoặc chưa từng có)" }, 404);
          await log(u, "doc.updated", id, { title: b.title !== undefined, markdown: b.markdown !== undefined });
          return c.json({ id, url: openUrl(ws, id) });
        } catch (e) {
          return unavailable(c, e);
        }
      });

      app.get("/api/b/docs/agent-tokens", async (c: Ctx) => {
        const u = who(c, "docs.manage");
        if (u instanceof Response) return u;
        const rows = (await pool!.query("SELECT id, name, created_by, created_at, expires_at, revoked_at FROM docs.agent_tokens ORDER BY created_at DESC")).rows;
        return c.json({ tokens: rows });
      });

      app.post("/api/b/docs/agent-tokens", async (c: Ctx) => {
        const u = who(c, "docs.manage");
        if (u instanceof Response) return u;
        if (!cfg || !backend) return notConfigured(c);
        const b = await body(c);
        const name = typeof b?.name === "string" ? b.name.trim() : "";
        const days = Number(b?.days ?? 90);
        if (!name || name.length > 80) return c.json({ detail: "Cần tên agent (name, tối đa 80 ký tự)" }, 422);
        // AFFiNE 0.27.4 issues MCP credentials for 30, 90 or 365 days only (plugins/copilot/mcp/credential.ts).
        if (![30, 90, 365].includes(days)) return c.json({ detail: "days: 30, 90 hoặc 365" }, 422);
        try {
          const ws = await workspace();
          const t = await backend.mintAgentToken(ws, name, days);
          await pool!.query("INSERT INTO docs.agent_tokens(id, name, created_by, expires_at) VALUES ($1,$2,$3,$4)", [t.id, name, u.username, t.expiresAt]);
          await log(u, "agent_token.created", null, { id: t.id, name });
          // The token is shown once; only its id is kept.
          return c.json({ id: t.id, token: t.token, expiresAt: t.expiresAt, mcpUrl: `${cfg.publicUrl}/api/workspaces/${ws}/mcp`, access: "read_only" }, 201);
        } catch (e) {
          return unavailable(c, e);
        }
      });

      app.delete("/api/b/docs/agent-tokens/:id", async (c: Ctx) => {
        const u = who(c, "docs.manage");
        if (u instanceof Response) return u;
        if (!cfg || !backend) return notConfigured(c);
        const id = c.req.param("id") ?? "";
        const row = (await pool!.query("SELECT 1 FROM docs.agent_tokens WHERE id=$1 AND revoked_at IS NULL", [id])).rowCount;
        if (!row) return c.json({ detail: "Không có mã này (hoặc đã thu hồi)" }, 404);
        try {
          await backend.revokeAgentToken(await workspace(), id);
        } catch (e) {
          return unavailable(c, e);
        }
        await pool!.query("UPDATE docs.agent_tokens SET revoked_at=now(), revoked_by=$2 WHERE id=$1", [id, u.username]);
        await log(u, "agent_token.revoked", null, { id });
        return c.json({ id, revoked: true });
      });

      app.post("/api/b/docs/sync", async (c: Ctx) => {
        const u = who(c, "docs.manage");
        if (u instanceof Response) return u;
        if (!cfg || !backend) return notConfigured(c);
        try {
          return c.json({ locked: await reconcile(host) });
        } catch (e) {
          return unavailable(c, e);
        }
      });

      app.post("/api/b/docs/seed", async (c: Ctx) => {
        const u = who(c, "docs.manage");
        if (u instanceof Response) return u;
        if (!cfg || !backend) return notConfigured(c);
        if (!(await (options.seedAllowed?.() ?? true))) return c.json({ error: { code: "SEED_OFF", message: "This server holds real data: no sample pages here" }, detail: "This server holds real data: no sample pages here" }, 409);
        try {
          const ws = await workspace();
          if (await setting<boolean>("seeded")) return c.json({ created: [], detail: "Đã tạo trang mẫu trước đây" });
          const created: string[] = [];
          for (const p of seedPages(settings().seedDir)) {
            const id = randomBytes(8).toString("base64url");
            await backend.create(ws, id, p.title, p.markdown);
            created.push(id);
          }
          await setSetting("seeded", true);
          await log(u, "seed.created", null, { count: created.length });
          return c.json({ created }, 201);
        } catch (e) {
          return unavailable(c, e);
        }
      });

      // First-boot setup in the background, so AFFiNE offers "Sign in" before the first person clicks.
      setTimeout(() => {
        workspace().catch((e) => console.error(JSON.stringify({ event: "docs.setup_failed", code: (e as { code?: string })?.code, message: String((e as Error)?.message ?? "").slice(0, 160) })));
      }, 0).unref();

      if (cfg && cfg.syncSeconds > 0 && host.users) {
        timer = setInterval(() => {
          reconcile(host).catch((e) => console.error(JSON.stringify({ event: "docs.reconcile_failed", name: (e as Error)?.name })));
        }, cfg.syncSeconds * 1000);
        timer.unref();
      }
    },
  };
  return withBlockDatabase(block);
}

export const docsBlock = createDocsBlock();
