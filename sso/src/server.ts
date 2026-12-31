// SISO block: SSO for the open-source tools that run beside the host as intact sidecars: listmonk (email), Postiz
// (social posts), changedetection.io (page watch), Mailpit (demo mailbox), Paperless-ngx (documents), Metabase
// (reports) and Gatus (status checks). Nobody gets a
// separate password: "sign in with <SSO_HOST_NAME>" everywhere, and only the roles each tool is for (default CEO and
// MARKETING). SSO_ID_PREFIX names this install on the wire: client ids <prefix>-<app>, gate cookies
// <prefix>_sso_<app>, the Paperless provider id <prefix> and the gate's X-<Prefix>-User header (with X-<Prefix>-Email,
// -Name and -Roles beside it, for a door that passes on who the person is).
//   - listmonk and Postiz speak OpenID Connect / OAuth: the host is their provider at /oidc/<app>/* (@siso-blocks/host).
//   - changedetection.io has no sign-in of its own worth the name: Caddy's forward_auth asks /sso/<app>/gate on every
//     request; without a gate session the browser goes to the host's /b/sso/vao, which hands it a one-use ticket that
//     /sso/<app>/callback (on the tool's own origin) trades for a host-only cookie.
// Every app is off until its env is set (SSO_<APP>_PUBLIC_URL, and SSO_<APP>_CLIENT_SECRET for an OIDC app).
//
// Routes
//   public (outside /api: the tools' servers and Caddy call them with no host session):
//     GET /oidc/<app>/.well-known/openid-configuration  GET /oidc/<app>/jwks  GET /oidc/<app>/authorize
//     POST /oidc/<app>/token  GET /oidc/<app>/userinfo                    (OIDC apps: mail, social)
//     GET /sso/<app>/gate (forward_auth)  GET /sso/<app>/callback?ticket  (gate apps: watch, mailbox)
//     GET /sso/mail/start   listmonk's "Login with <host>" as a GET: the side nav's link, no click on listmonk's page
//   behind the host's session guard (/api/*):
//     GET /api/b/sso/apps    the tools this person may open (the side nav's links)
//     POST /api/b/sso/approve {req}       an OIDC sign-in: one-use code back to the tool
//     POST /api/b/sso/ve {app, next}      a gate sign-in: one-use ticket back to the tool
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { withBlockDatabase, createOidcProvider, OidcError, randomToken, sha256, type BlockHost, type BlockUser, type Claims, type OidcClient, type ServerBlock } from "@siso-blocks/host";
import type pg from "pg";
import { plainLocalPath, type UmamiAdmin, UmamiError, umamiNext, umamiSession, umamiTeamRole } from "./umami.ts";
import { linkHosts, mountLinks } from "./umami-links.ts";

const ID = "sso";
const oidc = createOidcProvider(ID, {
  groups: true,
  expiredRequestMessage: "Yêu cầu đăng nhập đã hết hạn hoặc đã dùng. Mở lại ứng dụng.",
});
/** The block's folder (migrations/): next to src/ from source, <cwd>/blocks/sso inside the host's bundle. */
export const BLOCK_DIR = [join(dirname(fileURLToPath(import.meta.url)), ".."), join(process.cwd(), "blocks", ID)].find((d) =>
  existsSync(join(d, "migrations", "0001_sso.sql")),
) ?? join(process.cwd(), "blocks", ID);

export const TICKET_TTL_S = 60;
export const GATE_TTL_S = 12 * 3600;
const PEOPLE_CACHE_MS = 10_000;

/** oidc: we are its provider; gate: Caddy forward_auth; link: the tool signs in through another block (docs). */
export type AppKind = "oidc" | "gate" | "link";
export type AppDef = {
  id: string;
  /** The side nav's label. */
  ten: string;
  tool: string;
  kind: AppKind;
  /** OIDC: the tool's redirect path on its own origin (listmonk /auth/oidc, Postiz FRONTEND_URL/settings). */
  callbackPath?: string;
  /** Where the side nav sends the person: straight into the tool's sign-in, so they land inside it with no click. */
  openPath?: string;
  /** The env name of the tool's own server (127.0.0.1) when the block must talk to it (listmonk's start step). */
  upstreamEnv?: string;
  defaultRoles?: string[];
  /** link apps: the env that holds the tool's origin (it belongs to another block), instead of SSO_<APP>_PUBLIC_URL. */
  publicUrlEnv?: string;
  /** A gate app whose start step signs the person into the tool's own accounts through its admin API (umami.ts). */
  toolLogin?: "umami";
};

export const APPS: AppDef[] = [
  { id: "paperless", ten: "Kho chứng từ (Paperless)", tool: "Paperless-ngx", kind: "oidc", callbackPath: "/accounts/oidc/{prefix}/login/callback/", openPath: "/sso/paperless/start", upstreamEnv: "SSO_PAPERLESS_UPSTREAM", defaultRoles: ["CEO", "ACCOUNTANT"] },
  { id: "social", ten: "Đăng bài (Postiz)", tool: "Postiz", kind: "oidc", callbackPath: "/settings" },
  { id: "watch", ten: "Theo dõi trang web", tool: "changedetection.io", kind: "gate" },
  { id: "mail", ten: "Email (listmonk)", tool: "listmonk", kind: "oidc", callbackPath: "/auth/oidc", openPath: "/sso/mail/start", upstreamEnv: "SSO_MAIL_UPSTREAM" },
  // AFFiNE signs in through blocks/docs; the Docs-origin entry starts preflight without the cold-login version race.
  { id: "docs", ten: "Tài liệu (AFFiNE)", tool: "AFFiNE", kind: "link", publicUrlEnv: "DOCS_PUBLIC_URL", openPath: "/oidc/docs/start", defaultRoles: ["CEO", "SUPPORT", "SALES", "PRODUCT", "MARKETING"] },
  // Mailpit (demo mailbox: every mail listmonk sends lands here instead of the internet) has no sign-in: a gate.
  { id: "mailbox", ten: "Hộp thư thử (Mailpit)", tool: "Mailpit", kind: "gate" },
  // Paperclip (the paperclip block: people's agents, budgets, approvals) keeps its own sign-in too; the gate decides who
  // reaches it at all, so someone the host removes is refused at their next request.
  { id: "paperclip", ten: "Tác tử AI (Paperclip)", tool: "Paperclip", kind: "gate", openPath: "/paperclip/enter", defaultRoles: ["CEO", "SUPPORT", "SALES", "PRODUCT", "MARKETING"] },
  // Chatwoot (the chatwoot block: the customer inbox) keeps its own session too; the gate decides who reaches its
  // dashboard, and the chatwoot block's /chatwoot/enter signs that person in. Customers' widget paths never pass it.
  { id: "help", ten: "Hộp thư khách (Chatwoot)", tool: "Chatwoot", kind: "gate", openPath: "/chatwoot/enter", defaultRoles: ["CEO", "SUPPORT", "SALES"] },
  // Metabase (reports over the business's figures): the tool's door passes on the gate's answer (login, email, name,
  // roles) with the door's secret, for a Metabase that signs that same person in by it, the CEO as its admin. Nobody
  // sees its login form. Its signed embed paths stay outside the gate on the tool's door.
  { id: "reports", ten: "Số liệu (Metabase)", tool: "Metabase", kind: "gate", defaultRoles: ["CEO"] },
  // Gatus (status checks) has no sign-in of its own: the gate is its only way in.
  { id: "status", ten: "Trạng thái (Gatus)", tool: "Gatus", kind: "gate", defaultRoles: ["CEO"] },
  // Umami (web analytics for the shop) has its own accounts and no OIDC: the gate decides who reaches it, and
  // /sso/analytics/start signs that person into Umami as themselves (umami.ts), the only way in: its door refuses
  // Umami's own sign-in. Its tracker stays outside the gate on its door. CEO and MARKETING,
  // the release's default roles.
  { id: "analytics", ten: "Phân tích web (Umami)", tool: "Umami", kind: "gate", openPath: "/sso/analytics/start", upstreamEnv: "SSO_ANALYTICS_UPSTREAM", toolLogin: "umami" },
];

export type AppConfig = AppDef & {
  /** The tool's browser origin, e.g. https://mail.example.com. */
  publicUrl: string;
  roles: string[];
  /** "default": no SSO_<APP>_ROLES was set, so a host that offers its role map (host.access) decides (sso.<app>). */
  rolesFrom?: "env" | "default";
  /** OIDC only. */
  upstream: string;
  clientId: string;
  clientSecret: string;
  issuer: string;
  /** toolLogin apps: the tool's admin login, its team and who manages it (SSO_<APP>_ADMIN_*, _TEAM_ID, _MANAGER_ROLES). */
  toolAdmin?: UmamiAdmin;
  /** toolLogin apps: the hosts a campaign link may point at (SSO_<APP>_LINK_HOSTS; none = no link can be made). */
  linkHosts?: string[];
};

export type SsoConfig = {
  /** Browser origin of the host app (the /b/sso/vao page lives there). */
  hostUrl: string;
  /** The host's name as people see it ("sign in with ..."). */
  hostName: string;
  /** This install's name on the wire (lowercase letters and digits): client ids, cookies, Paperless provider id. */
  idPrefix: string;
  emailDomain: string;
  apps: AppConfig[];
};

const DEFAULT_ROLES = ["CEO", "MARKETING"];

export function configFromEnv(env: NodeJS.ProcessEnv = process.env): SsoConfig {
  const v = (k: string, d = "") => (env[k] ?? d).trim();
  const issuerBase = v("SSO_ISSUER_BASE", "http://api:3001").replace(/\/+$/, "");
  const idPrefix = v("SSO_ID_PREFIX", "blocks").toLowerCase().replace(/[^a-z0-9]/g, "") || "blocks";
  const apps: AppConfig[] = [];
  for (const a of APPS) {
    const P = `SSO_${a.id.toUpperCase()}_`;
    const publicUrl = v(a.publicUrlEnv ?? `${P}PUBLIC_URL`).replace(/\/+$/, "");
    if (!publicUrl) continue;
    if (!/^https?:\/\/[^/\s]+$/.test(publicUrl)) {
      console.error(JSON.stringify({ event: "sso.config_invalid", app: a.id, reason: `${P}PUBLIC_URL must be an origin (scheme://host[:port])` }));
      continue;
    }
    const clientSecret = v(`${P}CLIENT_SECRET`);
    if (a.kind === "oidc" && clientSecret.length < 16) {
      console.error(JSON.stringify({ event: "sso.config_invalid", app: a.id, reason: `${P}CLIENT_SECRET must be at least 16 characters` }));
      continue;
    }
    const roles = v(`${P}ROLES`, (a.defaultRoles ?? DEFAULT_ROLES).join(",")).split(",").map((r) => r.trim()).filter(Boolean);
    const upstream = a.upstreamEnv ? v(a.upstreamEnv, a.id === "mail" ? v("MSG_LISTMONK_URL") : "").replace(/\/+$/, "") : "";
    let toolAdmin: UmamiAdmin | undefined;
    if (a.toolLogin) {
      toolAdmin = {
        upstream, user: v(`${P}ADMIN_USER`, "admin"), password: v(`${P}ADMIN_PASSWORD`), teamId: v(`${P}TEAM_ID`),
        managerRoles: v(`${P}MANAGER_ROLES`, "CEO").split(",").map((r) => r.trim()).filter(Boolean),
      };
      // The start step is the only way into the tool (its door refuses the tool's own sign-in), so without the tool's
      // server, its admin password or its team the tool is not set up: left out, as with no public URL.
      const missing = !upstream ? a.upstreamEnv : toolAdmin.password.length < 8 ? `${P}ADMIN_PASSWORD (8+ characters)` : !toolAdmin.teamId ? `${P}TEAM_ID` : "";
      if (missing) {
        console.error(JSON.stringify({ event: "sso.config_invalid", app: a.id, reason: `${missing} is not set` }));
        continue;
      }
    }
    apps.push({
      ...a, publicUrl, roles, clientSecret, rolesFrom: v(`${P}ROLES`) ? "env" : "default",
      callbackPath: a.callbackPath?.replace("{prefix}", idPrefix),
      upstream,
      clientId: v(`${P}CLIENT_ID`, `${idPrefix}-${a.id}`),
      issuer: v(`${P}ISSUER`, `${issuerBase}/oidc/${a.id}`).replace(/\/+$/, ""),
      ...(toolAdmin ? { toolAdmin, linkHosts: linkHosts(v(`${P}LINK_HOSTS`)) } : {}),
    });
  }
  return {
    hostUrl: v("SSO_HOST_URL", v("DOCS_HOST_URL", "http://127.0.0.1:5280")).replace(/\/+$/, ""),
    hostName: v("SSO_HOST_NAME", v("DOCS_HOST_NAME", "Agency OS")),
    idPrefix,
    emailDomain: v("SSO_EMAIL_DOMAIN", v("DOCS_EMAIL_DOMAIN", "example.invalid")),
    apps,
  };
}

/**
 * The roles each tool is for, from the host's role map when it offers one (host.access, added with base's role map): the roles that hold
 * sso.<app>. A tool whose SSO_<APP>_ROLES is set keeps that list; a host without a map keeps the block's defaults.
 */
export function rolesFromMap(conf: SsoConfig, access: BlockHost["access"]): SsoConfig {
  if (!access) return conf;
  return { ...conf, apps: conf.apps.map((a) => (a.rolesFrom === "default" && access.known(`sso.${a.id}`) ? { ...a, roles: access.rolesHolding(`sso.${a.id}`) } : a)) };
}

/** A person's email for the tools: their username made email-safe (the docs block's rule, so one person = one address). */
export function emailFor(user: Pick<BlockUser, "id" | "username">, domain: string): string {
  const plain = user.username.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase();
  const slug = plain.replace(/[^a-z0-9._-]+/g, "-").replace(/^[-.]+|[-.]+$/g, "").slice(0, 40);
  const local = !slug ? `user-${user.id}` : slug === user.username ? slug : `${slug}.${user.id}`;
  return `${local}@${domain}`;
}

/** A same-origin path to come back to: one leading "/", no scheme, no "//host" or "/\host", no control characters. */
export function safeNext(raw: string | null | undefined): string {
  const s = String(raw ?? "");
  if (!s.startsWith("/") || s.startsWith("//") || s.startsWith("/\\") || s.length > 2000) return "/";
  // biome-ignore lint/suspicious/noControlCharactersInRegex: refusing control characters is the point
  if (/[\u0000-\u001f\u007f\\]/.test(s)) return "/";
  return s;
}

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);
const cookieName = (prefix: string, app: string) => `${prefix}_sso_${app}`;

function readCookie(header: string | undefined, name: string): string | null {
  for (const part of (header ?? "").split(";")) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i).trim() === name) {
      try {
        return decodeURIComponent(part.slice(i + 1).trim());
      } catch {
        return null;
      }
    }
  }
  return null;
}

type Ctx = {
  req: {
    query(): Record<string, string>;
    header(k: string): string | undefined;
    json(): Promise<unknown>;
    parseBody(): Promise<Record<string, unknown>>;
  };
  json(body: unknown, status?: number, headers?: Record<string, string>): Response;
  html(body: string, status?: number): Response;
  redirect(url: string, status?: number): Response;
  body(data: string | null, status?: number, headers?: Record<string, string>): Response;
};

export type SsoBlockOptions = {
  config?: SsoConfig;
  /** How the block reaches a tool's own server (listmonk's start step); tests stand listmonk in. */
  fetchFn?: typeof fetch;
  /** How long the host's people list is reused by the gate (ms, default 10 s; 0 reuses nothing, as the tests do). */
  peopleCacheMs?: number;
  /**
   * Draw /b/sso/vao on the server (default: SSO_VAO_PAGE=on). For a host with no web build of its own (the blocks box):
   * the gate's and the OIDC tools' sign-in step approves a signed-in person with no click and no script, as the web
   * bridge (web/SsoBridge.tsx) does, and sends anyone else to the host's sign-in with ?next=. Off by default, so a host
   * that draws the bridge itself keeps its own page.
   */
  vaoPage?: boolean;
  /** Where the server-drawn /b/sso/vao sends a visitor with no session (default SSO_SIGN_IN_PATH, else /sign-in). */
  signInPath?: string;
};
export type SsoBlock = ServerBlock & {
  config(): SsoConfig | null;
  /** Immediately evict cached user state (one user or all) so lockouts, role changes, and sign-outs take effect at once. */
  invalidateUser(userId?: string): void;
  /** Immediately revoke every OIDC token and gate session for a user and evict them from the cache. */
  revokeUser(userId: string): Promise<number>;
};

export function createSsoBlock(options: SsoBlockOptions = {}): SsoBlock {
  let cfg: SsoConfig | null = null;
  const evictors = new Set<(userId?: string) => void>();
  const revokers = new Set<(userId: string) => Promise<number>>();
  const block: SsoBlock = {
    id: ID,
    migrationsDir: join(BLOCK_DIR, "migrations"),
    config: () => cfg,
    invalidateUser(userId?: string) {
      for (const evict of evictors) evict(userId);
    },
    async revokeUser(userId: string): Promise<number> {
      for (const evict of evictors) evict(userId);
      let count = 0;
      for (const revoke of revokers) count += await revoke(userId);
      return count;
    },
    mount(app, host) {
      const pool: pg.Pool = host.pool;
      const conf: SsoConfig = rolesFromMap(options.config ?? configFromEnv(), host.access);
      cfg = conf;
      const byId = new Map(conf.apps.map((a) => [a.id, a]));

      // People, read through the host (a block never queries host tables), cached briefly: the gate runs on every request.
      // Explicit invalidation increments `peopleEpoch` and clears the cache so lockouts, role changes, and sign-outs take effect immediately.
      let people: { at: number; epoch: number; map: Map<string, BlockUser & { active: boolean }> } | null = null;
      let peopleEpoch = 0;
      const evictPeople = () => {
        peopleEpoch += 1;
        people = null;
      };
      const revokeUserNow = async (userId: string): Promise<number> => {
        evictPeople();
        return oidc.revokeUser(pool, userId);
      };
      evictors.add(evictPeople);
      revokers.add(revokeUserNow);
      const person = async (sub: string) => {
        if (!host.users) return null;
        const ttl = options.peopleCacheMs ?? PEOPLE_CACHE_MS;
        if (!people || ttl <= 0 || Date.now() - people.at >= ttl) {
          const snap = peopleEpoch;
          const fetched = new Map((await host.users()).map((u) => [u.id, u]));
          if (snap === peopleEpoch && ttl > 0) people = { at: Date.now(), epoch: snap, map: fetched };
          return fetched.get(sub) ?? null;
        }
        return people.map.get(sub) ?? null;
      };
      const allowed = (a: AppConfig, u: Pick<BlockUser, "roles">) => u.roles.some((r) => a.roles.includes(r));
      /** Still active and still in a role the tool is for: a lock or a role change ends access at once. */
      const stillAllowed = async (a: AppConfig, sub: string) => {
        const u = await person(sub);
        return !!u && u.active && allowed(a, u);
      };
      const claimsFor = (u: BlockUser): Claims => ({
        sub: u.id, email: emailFor(u, conf.emailDomain), email_verified: true, name: u.name || u.username, preferred_username: u.username,
      });
      const log = (a: string, u: BlockUser | null, action: string, detail: Record<string, unknown> = {}) =>
        pool.query("INSERT INTO sso.activity(app, user_id, username, action, detail) VALUES ($1,$2,$3,$4,$5)", [a, u?.id ?? null, u?.username ?? null, action, detail]);
      const noTool = (c: Ctx, a: AppConfig) => c.json({ detail: `Bạn chưa có quyền dùng ${a.tool} (chỉ ${a.roles.join(", ")})` }, 403);
      const oidcFail = (c: Ctx, e: unknown) => {
        if (e instanceof OidcError) return c.json({ error: e.error, error_description: e.message }, e.status, { "cache-control": "no-store" });
        throw e;
      };
      const body = async (c: Ctx): Promise<Record<string, unknown> | null> => {
        try {
          const b = await c.req.json();
          return b && typeof b === "object" && !Array.isArray(b) ? (b as Record<string, unknown>) : null;
        } catch {
          return null;
        }
      };
      const signedIn = (c: Ctx): BlockUser | Response => host.user(c) ?? c.json({ detail: "Chưa đăng nhập" }, 401);

      // ------------------------------------------------------------------ OIDC provider per OIDC app (public)
      for (const a of conf.apps.filter((x) => x.kind === "oidc")) {
        const base = `/oidc/${a.id}`;
        const client: OidcClient = {
          app: a.id, clientId: a.clientId, clientSecret: a.clientSecret, requirePkce: false,
          redirectUris: [`${a.publicUrl}${a.callbackPath ?? "/"}`],
        };
        // Postiz 2.25 calls these URLs exactly as configured; Go clients sometimes add a trailing slash: accept both.
        const both = (p: string) => [`${base}${p}`, `${base}${p}/`];
        app.get(`${base}/.well-known/openid-configuration`, (c: Ctx) => c.json(oidc.discovery(a.issuer, `${a.publicUrl}${base}/authorize`)));
        for (const p of both("/jwks")) {
          app.get(p, async (c: Ctx) => {
            await oidc.signingKey(pool);
            return c.json(await oidc.jwks(pool));
          });
        }
        for (const p of both("/authorize")) {
          app.get(p, async (c: Ctx) => {
            try {
              const id = await oidc.startAuthorize(pool, client, c.req.query());
              return c.redirect(`${conf.hostUrl}/b/sso/vao?req=${encodeURIComponent(id)}`, 302);
            } catch (e) {
              if (e instanceof OidcError) return c.html(`<!doctype html><meta charset="utf-8"><title>${a.tool}</title><p>${e.message.replace(/[<>&]/g, "")}</p>`, e.status);
              throw e;
            }
          });
        }
        for (const p of both("/token")) {
          app.post(p, async (c: Ctx) => {
            try {
              const form = await c.req.parseBody();
              const s = (k: string) => (typeof form[k] === "string" ? (form[k] as string) : undefined);
              const basic = /^Basic\s+(\S+)$/i.exec(c.req.header("authorization") ?? "")?.[1];
              const out = await oidc.exchange(pool, client, a.issuer, {
                grant_type: s("grant_type"), code: s("code"), redirect_uri: s("redirect_uri"), client_id: s("client_id"),
                client_secret: s("client_secret"), code_verifier: s("code_verifier"), basic,
              }, (sub) => stillAllowed(a, sub));
              return c.json(out, 200, { "cache-control": "no-store", pragma: "no-cache" });
            } catch (e) {
              return oidcFail(c, e);
            }
          });
        }
        for (const p of both("/userinfo")) {
          app.get(p, async (c: Ctx) => {
            try {
              const claims = await oidc.userinfo(pool, a.id, c.req.header("authorization"));
              if (!(await stillAllowed(a, claims.sub))) {
                await revokeUserNow(claims.sub);
                throw new OidcError(401, "invalid_token", "token unknown, expired or revoked");
              }
              return c.json(claims, 200, { "cache-control": "no-store" });
            } catch (e) {
              return oidcFail(c, e);
            }
          });
        }
      }

      // ------------------------------------------------------------------ listmonk: "Login with <host>" as a GET (public)
      // listmonk 6.2 starts OIDC only on POST /auth/oidc with a nonce form field equal to its HttpOnly "nonce" cookie (a
      // CSRF check; its login page makes both). The side nav's link comes here instead: we make the nonce, ask listmonk
      // for its provider URL server-side with that nonce as cookie + field, and hand the browser the same cookie (what
      // listmonk's page would have set) and listmonk's own 302. The callback then checks the cookie against the state as
      // usual. Nothing of ours is trusted by listmonk that its own page would not have given.
      const mail = byId.get("mail");
      if (mail?.upstream) {
        const doFetch = options.fetchFn ?? fetch;
        app.get("/sso/mail/start", async (c: Ctx) => {
          const nonce = randomToken().slice(0, 32);
          const q = c.req.query();
          const next = safeNext(typeof q.next === "string" ? q.next : "/admin/");
          let location = "";
          try {
            const r = await doFetch(`${mail.upstream}/auth/oidc`, {
              method: "POST", redirect: "manual", signal: AbortSignal.timeout(10_000),
              headers: { "content-type": "application/x-www-form-urlencoded", cookie: `nonce=${nonce}` },
              body: new URLSearchParams({ nonce, next }).toString(),
            });
            location = r.status >= 300 && r.status < 400 ? r.headers.get("location") ?? "" : "";
          } catch {
            location = "";
          }
          // Only ever on to our own authorize step for mail (never an open redirect, whatever listmonk answers).
          if (!location.startsWith(`${mail.publicUrl}/oidc/mail/authorize?`)) {
            return c.html(`<!doctype html><meta charset="utf-8"><title>listmonk</title><p>listmonk chưa sẵn sàng đăng nhập bằng ${escapeHtml(conf.hostName)}. <a href="${mail.publicUrl}/admin/login">Mở trang đăng nhập của listmonk</a></p>`, 502);
          }
          return c.body(null, 302, {
            location, "cache-control": "no-store",
            "set-cookie": `nonce=${nonce}; Path=/; HttpOnly; SameSite=Lax${mail.publicUrl.startsWith("https://") ? "; Secure" : ""}`,
          });
        });
      }

      // django-allauth requires POST to begin OIDC. Perform its CSRF-protected start and
      // return the cookies holding its state, exactly as the browser form would do.
      const paperless = byId.get("paperless");
      if (paperless?.upstream) app.get("/sso/paperless/start", async (c: Ctx) => {
        const doFetch = options.fetchFn ?? fetch;
        const endpoint = `${paperless.upstream}/accounts/oidc/${conf.idPrefix}/login/`;
        try {
          const headers = { "x-forwarded-host": new URL(paperless.publicUrl).host, "x-forwarded-proto": new URL(paperless.publicUrl).protocol.slice(0, -1) };
          const page = await doFetch(endpoint, { headers, redirect: "manual", signal: AbortSignal.timeout(10_000) });
          const html = await page.text();
          const csrf = html.match(/name="csrfmiddlewaretoken" value="([^"]+)"/)?.[1];
          if (!csrf) throw new Error("missing CSRF");
          const initial = page.headers.getSetCookie();
          const started = await doFetch(endpoint, { method: "POST", redirect: "manual", signal: AbortSignal.timeout(10_000),
            headers: { ...headers, "content-type": "application/x-www-form-urlencoded", referer: `${paperless.publicUrl}/accounts/oidc/${conf.idPrefix}/login/`, origin: paperless.publicUrl, cookie: initial.map((v) => v.split(";")[0]).join("; ") },
            body: new URLSearchParams({ csrfmiddlewaretoken: csrf }).toString(),
          });
          const location = started.headers.get("location") ?? "";
          if (started.status !== 302 || !location.startsWith(`${paperless.publicUrl}/oidc/paperless/authorize?`)) throw new Error("invalid redirect");
          const out = new Headers({ location, "cache-control": "no-store" });
          for (const cookie of [...initial, ...started.headers.getSetCookie()]) out.append("set-cookie", cookie);
          return new Response(null, { status: 302, headers: out });
        } catch {
          return c.json({ detail: "Kho chứng từ chưa sẵn sàng đăng nhập / Archive sign-in unavailable" }, 502);
        }
      });

      // ------------------------------------------------------------------ forward_auth gate per gate app (public)
      /** The person behind a gate app's cookie, still active and in a role the tool is for; else null (and a session
       *  whose person was locked or moved is revoked). */
      const gateUser = async (a: AppConfig, cookieHeader: string | undefined): Promise<BlockUser | null> => {
        const raw = readCookie(cookieHeader, cookieName(conf.idPrefix, a.id));
        if (!raw) return null;
        const row = (await pool.query<{ user_id: string }>(
          "SELECT user_id FROM sso.gate_sessions WHERE token_hash=$1 AND app=$2 AND revoked_at IS NULL AND expires_at > now()",
          [sha256(raw), a.id],
        )).rows[0];
        if (row && (await stillAllowed(a, row.user_id))) return person(row.user_id);
        if (row) {
          evictPeople();
          await pool.query("UPDATE sso.gate_sessions SET revoked_at=now() WHERE token_hash=$1", [sha256(raw)]);
        }
        return null;
      };
      /** The host's sign-in step for a gate app, coming back to `next` on the tool's origin. */
      const toVao = (a: AppConfig, next: string) => `${conf.hostUrl}/b/sso/vao?app=${a.id}&next=${encodeURIComponent(safeNext(next))}`;
      /** A toolLogin app's own session for this gate cookie (the start step's): the team role it was made with and the
       *  hash of its token. */
      const toolSession = async (a: AppConfig, cookieHeader: string | undefined) => {
        const raw = readCookie(cookieHeader, cookieName(conf.idPrefix, a.id));
        if (!raw) return null;
        return (await pool.query<{ role: string; tool_token_hash: string }>(
          "SELECT role, tool_token_hash FROM sso.tool_sessions WHERE gate_hash=$1 AND app=$2",
          [sha256(raw), a.id],
        )).rows[0] ?? null;
      };
      /** A toolLogin app: why this request may not reach the tool with the rights it would carry, or "" when it may.
       *  Only while the person's host roles still give the role their tool session was made with, and only with the
       *  token made for this gate session (Umami reads `Authorization: <scheme> <token>`; no header carries no rights). */
      const toolRefusal = async (a: AppConfig, u: BlockUser, cookieHeader: string | undefined, authorization: string | undefined): Promise<"" | "start" | "token"> => {
        const s = await toolSession(a, cookieHeader);
        if (!s || s.role !== umamiTeamRole(a.toolAdmin!, u.roles)) return "start";
        if (authorization !== undefined && sha256(authorization.split(" ")[1] ?? "") !== s.tool_token_hash) return "token";
        return "";
      };
      for (const a of conf.apps.filter((x) => x.kind === "gate")) {
        const secure = a.publicUrl.startsWith("https://");
        // Caddy forward_auth: 2xx lets the request through to the tool; anything else is returned to the browser as is.
        // The answer names the person: login, email, name and current roles (each value encodeURIComponent'd, roles
        // joined by ","). A door copies only the headers its tool needs; Metabase's door copies all four.
        app.get(`/sso/${a.id}/gate`, async (c: Ctx) => {
          const u = await gateUser(a, c.req.header("cookie"));
          const refusal = u && a.toolAdmin ? await toolRefusal(a, u, c.req.header("cookie"), c.req.header("authorization")) : "";
          if (refusal) {
            // A page goes back through the start step, which sets the tool's role again from the host roles; a call to
            // the tool's API is refused (Umami's app then opens /login, which the door sends to the start step).
            const uri = c.req.header("x-forwarded-uri") ?? "/";
            const method = (c.req.header("x-forwarded-method") ?? "GET").toUpperCase();
            if (refusal === "start" && method === "GET" && !/\/api\//i.test(uri.split("?")[0]!)) {
              const next = plainLocalPath(uri);
              return c.body(null, 302, { location: `${a.publicUrl}/sso/${a.id}/start${next && next !== "/" ? `?next=${encodeURIComponent(next)}` : ""}`, "cache-control": "no-store" });
            }
            return c.json({ error: { code: `sso-${refusal}`, message: `Mở lại ${a.tool} từ ${conf.hostName}. / Open ${a.tool} again from ${conf.hostName}.` } }, 401, { "cache-control": "no-store" });
          }
          if (u) {
            const x = `x-${conf.idPrefix}-`;
            return c.body(null, 200, {
              [`${x}user`]: encodeURIComponent(u.username || u.id),
              [`${x}email`]: encodeURIComponent(emailFor(u, conf.emailDomain)),
              [`${x}name`]: encodeURIComponent(u.name || u.username || u.id),
              [`${x}roles`]: u.roles.map((r) => encodeURIComponent(r)).join(","),
              "cache-control": "no-store",
            });
          }
          const method = (c.req.header("x-forwarded-method") ?? "GET").toUpperCase();
          return c.redirect(toVao(a, method === "GET" ? c.req.header("x-forwarded-uri") ?? "/" : "/"), 302);
        });
        app.get(`/sso/${a.id}/callback`, async (c: Ctx) => {
          const q = c.req.query();
          const ticket = typeof q.ticket === "string" ? q.ticket : "";
          const t = ticket
            ? (await pool.query<{ user_id: string; next: string }>(
              "UPDATE sso.gate_tickets SET used_at=now() WHERE ticket_hash=$1 AND app=$2 AND used_at IS NULL AND expires_at > now() RETURNING user_id, next",
              [sha256(ticket), a.id],
            )).rows[0]
            : undefined;
          if (!t || !(await stillAllowed(a, t.user_id))) {
            return c.html(`<!doctype html><meta charset="utf-8"><title>${a.tool}</title><p>Phiếu đăng nhập đã hết hạn hoặc đã dùng. <a href="${conf.hostUrl}/b/sso/vao?app=${a.id}">Đăng nhập lại</a></p>`, 400);
          }
          const token = randomToken();
          await pool.query(
            "INSERT INTO sso.gate_sessions(token_hash, app, user_id, expires_at) VALUES ($1,$2,$3, now() + make_interval(secs => $4))",
            [sha256(token), a.id, t.user_id, GATE_TTL_S],
          );
          await pool.query("DELETE FROM sso.gate_tickets WHERE expires_at < now() - interval '1 day'");
          await pool.query("DELETE FROM sso.gate_sessions WHERE expires_at < now() - interval '1 day'");
          const cookie = `${cookieName(conf.idPrefix, a.id)}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${GATE_TTL_S}${secure ? "; Secure" : ""}`;
          return c.body(null, 302, { location: safeNext(t.next), "set-cookie": cookie, "cache-control": "no-store" });
        });
      }

      /** One start at a time per person and tool, across api processes: two tabs at once would each reset the password
       *  the other had just set. A session advisory lock on a connection of its own, released when the job ends. */
      const onePerPerson = async <T>(key: string, job: (db: pg.PoolClient) => Promise<T>): Promise<T> => {
        const db = await pool.connect();
        let broken = false;
        try {
          await db.query("SELECT pg_advisory_lock(hashtextextended($1, 0))", [key]);
          try {
            return await job(db);
          } finally {
            await db.query("SELECT pg_advisory_unlock(hashtextextended($1, 0))", [key]).catch(() => { broken = true; });
          }
        } finally {
          db.release(broken);
        }
      };
      /** A person's account name in the tool: their tool address's local part, always ending ".<their id>", so no two
       *  people's names meet (the account itself is found by the id, umami.ts). */
      const toolName = (u: BlockUser) => {
        const local = emailFor(u, conf.emailDomain).split("@")[0]!;
        return local.endsWith(`.${u.id}`) ? local : `${local}.${u.id}`;
      };

      // A toolLogin app's start step, on the tool's origin (its door sends /sso/<app>/start here): the address to come
      // back to is checked first (a plain local path, or 400), then the gate's own check, then a session in the tool's
      // own accounts for exactly that person (umami.ts), recorded for the gate and handed to the tool's /sso page once.
      // Nothing from the request names the person: not ?as=, not a header.
      for (const a of conf.apps.filter((x) => x.kind === "gate" && x.toolLogin === "umami" && x.toolAdmin)) {
        const landing = `/teams/${encodeURIComponent(a.toolAdmin!.teamId)}/websites`;
        app.get(`/sso/${a.id}/start`, async (c: Ctx) => {
          const q = c.req.query();
          const next = umamiNext(q.next, landing);
          if (next === null) {
            return c.html(`<!doctype html><meta charset="utf-8"><title>${escapeHtml(a.tool)}</title><p>Địa chỉ quay lại không hợp lệ. / That return address is not allowed.</p>`, 400);
          }
          // The language the tool opens in: the host page's (the nav adds ?lang=), else the one this person last opened it in.
          const lang = q.lang === "en" || q.lang === "vi" ? q.lang : "";
          const back = [next === landing ? "" : `next=${encodeURIComponent(next)}`, lang ? `lang=${lang}` : ""].filter(Boolean).join("&");
          const u = await gateUser(a, c.req.header("cookie"));
          if (!u) return c.redirect(toVao(a, `/sso/${a.id}/start${back ? `?${back}` : ""}`), 302);
          const gateHash = sha256(readCookie(c.req.header("cookie"), cookieName(conf.idPrefix, a.id))!);
          try {
            const made = await onePerPerson(`sso.tool:${a.id}:${u.id}`, async (db) => {
              const language = lang || (await db.query<{ lang: string }>(
                "SELECT lang FROM sso.tool_sessions WHERE app=$1 AND user_id=$2 ORDER BY made_at DESC LIMIT 1", [a.id, u.id],
              )).rows[0]?.lang || "vi";
              const s = await umamiSession(options.fetchFn ?? fetch, a.toolAdmin!, { osId: u.id, name: toolName(u), roles: u.roles });
              await db.query(
                `INSERT INTO sso.tool_sessions(gate_hash, app, user_id, role, tool_token_hash, lang) VALUES ($1,$2,$3,$4,$5,$6)
                 ON CONFLICT (gate_hash) DO UPDATE SET role=EXCLUDED.role, tool_token_hash=EXCLUDED.tool_token_hash, lang=EXCLUDED.lang, made_at=now()`,
                [gateHash, a.id, u.id, s.teamRole, sha256(s.token), language],
              );
              return { ...s, language };
            });
            await log(a.id, u, "signin.tool", { tool: a.tool, role: made.teamRole });
            return c.body(null, 302, {
              location: `/sso?token=${encodeURIComponent(made.token)}&url=${encodeURIComponent(next)}&locale=${made.language === "en" ? "en-US" : "vi-VN"}`,
              "cache-control": "no-store", "referrer-policy": "no-referrer",
            });
          } catch (e) {
            if (!(e instanceof UmamiError)) throw e;
            console.error(JSON.stringify({ event: "sso.tool_login_failed", app: a.id, reason: e.message }));
            return c.html(`<!doctype html><meta charset="utf-8"><title>${escapeHtml(a.tool)}</title><p>${escapeHtml(a.tool)} chưa sẵn sàng đăng nhập bằng ${escapeHtml(conf.hostName)}. / ${escapeHtml(a.tool)} cannot sign you in with ${escapeHtml(conf.hostName)} yet.</p>`, 502);
          }
        });
      }

      // Campaign links on the tool's public door (/q/<slug>), listed and made for the app's roles (umami-links.ts).
      for (const a of conf.apps.filter((x) => x.kind === "gate" && x.toolLogin === "umami" && x.toolAdmin)) {
        mountLinks(app, {
          app: { id: a.id, tool: a.tool, publicUrl: a.publicUrl, toolAdmin: a.toolAdmin!, linkHosts: a.linkHosts ?? [] },
          signedIn: (c) => signedIn(c as unknown as Ctx) as never, allowed: (u) => allowed(a, u),
          log: (u, action, detail) => log(a.id, u as BlockUser, action, detail), fetchFn: options.fetchFn ?? fetch,
        });
      }

      // ------------------------------------------------------------------ session routes
      // AFFiNE keeps its own server/session; the OS embeds its OIDC start in the /docs shell.
      // No client-supplied origin, redirect or token: only the configured relying party and a safe document path.
      if (byId.has('docs')) app.get('/api/b/sso/docs/frame', (c: Ctx) => {
        const u = signedIn(c);
        if (u instanceof Response) return u;
        const docs = byId.get('docs');
        if (!docs) return c.json({ detail: 'Tài liệu chưa được cấu hình' }, 503);
        if (!allowed(docs, u)) return c.json({ detail: 'Không có quyền xem tài liệu' }, 403);
        const requested = safeNext(c.req.query().path);
        const next = requested.startsWith('/workspace/') ? requested : '/';
        return c.redirect(`${docs.publicUrl}/oauth/login?provider=OIDC&redirect_uri=${encodeURIComponent(next)}`, 302);
      });
      app.get("/api/b/sso/apps", (c: Ctx) => {
        const u = signedIn(c);
        if (u instanceof Response) return u;
        // url: straight into the tool's sign-in (listmonk's start step, AFFiNE's OIDC start; a gate tool signs in on any
        // page), so a signed-in person lands inside the tool with no login page and no click.
        // A toolLogin app (listed only when fully set up) opens its start step in the host page's language, which the
        // web says on every call (Accept-Language: vi or en).
        const lang = /^en\b/i.test(c.req.header("accept-language") ?? "") ? "en" : "vi";
        const open = (a: AppConfig) => (a.toolLogin ? `${a.publicUrl}${a.openPath}?lang=${lang}`
          : a.openPath && (a.kind !== "oidc" || a.upstream) ? `${a.publicUrl}${a.openPath}` : a.publicUrl);
        return c.json({ apps: conf.apps.filter((a) => allowed(a, u)).map((a) => ({ id: a.id, ten: a.ten, tool: a.tool, url: open(a) })) });
      });

      /** An OIDC sign-in for a signed-in person: the tool's redirect with a one-use code, or why not. */
      const approveFor = async (u: BlockUser, req: string): Promise<{ redirect: string; app: AppConfig } | { status: number; detail: string }> => {
        const pending = await oidc.pendingRequest(pool, req);
        const a = pending ? byId.get(pending.app) : undefined;
        if (!pending || !a) return { status: 400, detail: "Yêu cầu đăng nhập đã hết hạn hoặc đã dùng. Mở lại ứng dụng." };
        if (!allowed(a, u)) {
          await log(a.id, u, "signin.refused", { roles: u.roles });
          return { status: 403, detail: `Bạn chưa có quyền dùng ${a.tool} (chỉ ${a.roles.join(", ")})` };
        }
        try {
          const redirect = await oidc.approve(pool, req, { ...claimsFor(u), ...(a.id === "paperless" ? { groups: u.roles.filter((r) => a.roles.includes(r)) } : {}) });
          await log(a.id, u, "signin.approved");
          return { redirect, app: a };
        } catch (e) {
          if (e instanceof OidcError) return { status: e.status, detail: e.message };
          throw e;
        }
      };
      /** A gate sign-in for a signed-in person allowed in: the tool's callback URL with a one-use ticket. */
      const ticketFor = async (a: AppConfig, u: BlockUser, rawNext: unknown): Promise<string> => {
        const ticket = randomToken();
        const next = safeNext(typeof rawNext === "string" ? rawNext : "/");
        await pool.query(
          "INSERT INTO sso.gate_tickets(ticket_hash, app, user_id, next, expires_at) VALUES ($1,$2,$3,$4, now() + make_interval(secs => $5))",
          [sha256(ticket), a.id, u.id, next, TICKET_TTL_S],
        );
        await log(a.id, u, "signin.approved");
        const url = new URL(`${a.publicUrl}/sso/${a.id}/callback`);
        url.searchParams.set("ticket", ticket);
        return url.toString();
      };

      app.post("/api/b/sso/approve", async (c: Ctx) => {
        const u = signedIn(c);
        if (u instanceof Response) return u;
        const b = await body(c);
        const req = typeof b?.req === "string" ? b.req : "";
        if (!req) return c.json({ detail: "Thiếu mã yêu cầu đăng nhập" }, 422);
        const out = await approveFor(u, req);
        if ("status" in out) return c.json({ detail: out.detail }, out.status);
        return c.json({ redirect: out.redirect, app: out.app.id, tool: out.app.tool });
      });

      app.post("/api/b/sso/ve", async (c: Ctx) => {
        const u = signedIn(c);
        if (u instanceof Response) return u;
        const b = await body(c);
        const a = byId.get(typeof b?.app === "string" ? b.app : "");
        if (!a || a.kind !== "gate") return c.json({ detail: "Không có ứng dụng này trên máy chủ" }, 404);
        if (!allowed(a, u)) {
          await log(a.id, u, "signin.refused", { roles: u.roles });
          return noTool(c, a);
        }
        return c.json({ redirect: await ticketFor(a, u, b?.next), app: a.id, tool: a.tool });
      });

      app.post("/api/b/sso/signout", async (c: Ctx) => {
        const u = signedIn(c);
        if (u instanceof Response) return u;
        const revoked = await revokeUserNow(u.id);
        await log("sso", u, "signout", { revoked });
        return c.json({ ok: true, revoked }, 200, { "cache-control": "no-store" });
      });

      // ------------------------------------------------------------------ /b/sso/vao drawn on the server (opt-in)
      // The sign-in step every tool sends a browser to. A signed-in person allowed in goes straight on (a 302 with the
      // code or ticket, as the web bridge would POST for them); no session goes to the host's sign-in and comes back.
      const vaoPage = options.vaoPage ?? /^(1|on|true|yes)$/i.test((process.env.SSO_VAO_PAGE ?? "").trim());
      const signInPath = (options.signInPath ?? process.env.SSO_SIGN_IN_PATH ?? "/sign-in").trim() || "/sign-in";
      if (vaoPage) app.get("/b/sso/vao", async (c: Ctx) => {
        const q = c.req.query();
        const plain = (status: number, text: string) =>
          c.body(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(conf.hostName)}</title><body style="font:16px system-ui;max-width:32rem;margin:4rem auto;padding:0 1rem"><p>${escapeHtml(text)}</p><p><a href="/">${escapeHtml(conf.hostName)}</a></p></body></html>`,
            status, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
        const u = host.user(c);
        if (!u) {
          const here = `/b/sso/vao?${new URLSearchParams(Object.entries(q).filter(([k]) => k === "app" || k === "req" || k === "next")).toString()}`;
          return c.redirect(`${signInPath}?next=${encodeURIComponent(here)}`, 302);
        }
        if (typeof q.req === "string" && q.req) {
          const out = await approveFor(u, q.req);
          if ("status" in out) return plain(out.status, out.detail);
          return c.body(null, 302, { location: out.redirect, "cache-control": "no-store" });
        }
        const a = byId.get(typeof q.app === "string" ? q.app : "");
        if (!a || a.kind !== "gate") return plain(404, "Không có ứng dụng này trên máy chủ / No such tool on this host");
        if (!allowed(a, u)) {
          await log(a.id, u, "signin.refused", { roles: u.roles });
          return plain(403, `${a.tool}: only ${a.roles.join(", ") || "nobody"} may open it here (you are ${u.roles.join(", ") || "in no role"}).`);
        }
        return c.body(null, 302, { location: await ticketFor(a, u, q.next), "cache-control": "no-store" });
      });
    },
  };
  return withBlockDatabase(block);
}

export const ssoBlock = createSsoBlock();
