// Campaign links through Umami Links (Umami 3.5, MIT): a short public address on Umami's door, /q/<slug>, that counts a
// click and sends the visitor on to a page of the shop with the UTM values already in it, so an order from a post, an
// ad or a printed QR code is matched to its campaign (the host reads utm_* on every order).
// Umami 3.5 keeps the link (POST /api/links, a slug of 8+ characters, the team that owns the shop's site) and counts
// its clicks (GET /api/links/charts?ids=, up to 20 at a time); it answers /q/<slug> with a 307 to the stored address and
// passes no query on, so the UTM values are written into that address here. Umami accepts any address `new URL()`
// parses, javascript: among them (seen on 3.5.0), so the OS makes the address itself and only to the shop:
// https, a host in SSO_ANALYTICS_LINK_HOSTS, no user or password, and the UTM values from a short plain alphabet.
// The CEO and marketing (the analytics app's roles) list and make links; Umami's break-glass admin does the calls,
// never the person's own Umami session. Routes: GET and POST /api/b/sso/analytics/links.
import { randomBytes } from "node:crypto";
import { call, login, UmamiError, type UmamiAdmin } from "./umami.ts";

type Fetch = typeof fetch;

/** A UTM value: lowercase letters, digits and _ . - , 1 to 64 long, starting with a letter or digit. */
const UTM = /^[a-z0-9][a-z0-9_.-]{0,63}$/;
export type LinkInput = { ten: string; dich: string; nguon: string; kenh: string; chien_dich: string; noi_dung?: string };
export type LinkRow = {
  id: string; ten: string; slug: string; short_url: string; url: string; luc: string;
  utm: { source: string | null; medium: string | null; campaign: string | null; content: string | null }; click_30n: number;
};

/** The hosts a campaign link may point at (SSO_ANALYTICS_LINK_HOSTS, comma separated, lowercase, no scheme). */
export function linkHosts(raw: string): string[] {
  return raw.split(",").map((h) => h.trim().toLowerCase()).filter((h) => /^[a-z0-9.-]+(:\d+)?$/.test(h));
}

/**
 * The address a campaign link sends its visitor to, or why not. `dich` is a full https address on an allowed host;
 * its own utm_* values are replaced by the four given here (content optional), every other query value is kept.
 */
export function diaChiLink(b: LinkInput, hosts: readonly string[]): { url: string } | { loi: string } {
  const ten = b.ten.trim();
  if (!ten || ten.length > 100) return { loi: "Tên link từ 1 đến 100 ký tự / A link name is 1 to 100 characters" };
  let u: URL;
  try {
    u = new URL(b.dich.trim());
  } catch {
    return { loi: "Địa chỉ đích không hợp lệ / The destination is not a valid address" };
  }
  if (u.protocol !== "https:" || u.username || u.password || !hosts.includes(u.host.toLowerCase())) {
    return { loi: `Link chỉ trỏ tới trang của cửa hàng (https://${hosts.join(", https://") || "…"}) / A link may only point at the shop` };
  }
  const utm: [string, string | undefined][] = [["utm_source", b.nguon], ["utm_medium", b.kenh], ["utm_campaign", b.chien_dich], ["utm_content", b.noi_dung]];
  for (const [k, v] of utm) {
    if (v === undefined || v === "") {
      if (k === "utm_content") continue;
      return { loi: `Thiếu ${k} / ${k} is missing` };
    }
    if (!UTM.test(v)) return { loi: `${k}: chữ thường, số, _ . - (tối đa 64) / ${k}: lowercase letters, digits, _ . - (64 at most)` };
  }
  for (const k of [...u.searchParams.keys()]) if (k.toLowerCase().startsWith("utm_")) u.searchParams.delete(k);
  for (const [k, v] of utm) if (v) u.searchParams.set(k, v);
  u.hash = "";
  const url = u.toString();
  if (url.length > 500) return { loi: "Địa chỉ đích quá dài (tối đa 500) / The destination is too long (500 at most)" };
  return { url };
}

/** A fresh slug: 10 characters of a-z and 2-7 (50 random bits), well over Umami's minimum of 8. */
export function slugMoi(): string {
  const A = "abcdefghijklmnopqrstuvwxyz234567";
  return [...randomBytes(10)].map((x) => A[x & 31]).join("");
}

const utmOf = (url: string): LinkRow["utm"] => {
  try {
    const s = new URL(url).searchParams;
    return { source: s.get("utm_source"), medium: s.get("utm_medium"), campaign: s.get("utm_campaign"), content: s.get("utm_content") };
  } catch {
    return { source: null, medium: null, campaign: null, content: null };
  }
};

/** The team's links, newest first (up to 100), with their clicks over the last 30 days. Throws UmamiError. */
export async function dsLink(fetchFn: Fetch, admin: UmamiAdmin, publicUrl: string, now = Date.now()): Promise<LinkRow[]> {
  const tok = await login(fetchFn, admin, admin.user, admin.password);
  const r = await call(fetchFn, admin, "GET", `/api/teams/${encodeURIComponent(admin.teamId)}/links?page=1&pageSize=100`, tok);
  if (r.status !== 200 || !Array.isArray(r.data?.data)) throw new UmamiError(`Umami's link list answered ${r.status}`);
  const links = (r.data.data as { id: string; name: string; slug: string; url: string; createdAt: string }[])
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  const clicks = new Map<string, number>();
  for (let i = 0; i < links.length; i += 20) {
    const ids = links.slice(i, i + 20).map((l) => l.id).join(",");
    const c = await call(fetchFn, admin, "GET", `/api/links/charts?ids=${ids}&startAt=${now - 30 * 86_400_000}&endAt=${now}`, tok);
    if (c.status !== 200) throw new UmamiError(`Umami's link clicks answered ${c.status}`);
    for (const [id, v] of Object.entries((c.data?.data ?? {}) as Record<string, { total?: number }>)) clicks.set(id, Number(v?.total ?? 0));
  }
  return links.map((l) => ({
    id: l.id, ten: l.name, slug: l.slug, short_url: `${publicUrl}/q/${l.slug}`, url: l.url, luc: l.createdAt,
    utm: utmOf(l.url), click_30n: clicks.get(l.id) ?? 0,
  }));
}

type Ctx = { req: { json(): Promise<unknown> }; json(data: unknown, status?: number): Response };
type Person = { id: string; username: string; roles: string[] };
type App = { get: (p: string, h: (c: Ctx) => unknown) => unknown; post: (p: string, h: (c: Ctx) => unknown) => unknown };
export type LinkDeps = {
  app: { id: string; tool: string; publicUrl: string; toolAdmin: UmamiAdmin; linkHosts: string[] };
  /** The person behind the request, or the host's 401. */
  signedIn(c: Ctx): Person | Response;
  /** Whether this person's roles open the analytics app (CEO and MARKETING by default). */
  allowed(u: Person): boolean;
  log(u: Person, action: string, detail: Record<string, unknown>): Promise<unknown>;
  fetchFn: Fetch;
};

/** GET and POST /api/b/sso/analytics/links. Umami down or refusing answers 502 with a sentence, never its body. */
export function mountLinks(server: App, d: LinkDeps): void {
  const path = `/api/b/sso/${d.app.id}/links`;
  const who = (c: Ctx): Person | Response => {
    const u = d.signedIn(c);
    if (u instanceof Response) return u;
    return d.allowed(u) ? u : c.json({ detail: `Bạn chưa có quyền dùng ${d.app.tool} / You may not use ${d.app.tool}` }, 403);
  };
  const umamiDown = (c: Ctx, e: unknown) => {
    if (!(e instanceof UmamiError)) throw e;
    console.error(JSON.stringify({ event: "sso.links_failed", app: d.app.id, reason: e.message }));
    return c.json({ detail: `${d.app.tool} chưa trả lời, thử lại sau / ${d.app.tool} did not answer, try again later` }, 502);
  };
  server.get(path, async (c: Ctx) => {
    const u = who(c);
    if (u instanceof Response) return u;
    try {
      return c.json({ items: await dsLink(d.fetchFn, d.app.toolAdmin, d.app.publicUrl), hosts: d.app.linkHosts });
    } catch (e) {
      return umamiDown(c, e);
    }
  });
  server.post(path, async (c: Ctx) => {
    const u = who(c);
    if (u instanceof Response) return u;
    if (!d.app.linkHosts.length) return c.json({ detail: "Chưa đặt trang cửa hàng mà link được trỏ tới: người quản trị máy chủ đặt một lần / The shop pages a link may point at are not set yet: the server's administrator sets them once" }, 503);
    let b: Record<string, unknown> = {};
    try {
      const raw = await c.req.json();
      if (raw && typeof raw === "object" && !Array.isArray(raw)) b = raw as Record<string, unknown>;
    } catch { /* an empty or broken body is refused below */ }
    const s = (k: string) => (typeof b[k] === "string" ? (b[k] as string) : "");
    const made = diaChiLink({ ten: s("ten"), dich: s("dich"), nguon: s("nguon"), kenh: s("kenh"), chien_dich: s("chien_dich"), noi_dung: s("noi_dung") }, d.app.linkHosts);
    if ("loi" in made) return c.json({ detail: made.loi }, 400);
    try {
      const link = await taoLink(d.fetchFn, d.app.toolAdmin, d.app.publicUrl, s("ten"), made.url);
      await d.log(u, "link.create", { slug: link.slug, url: link.url });
      return c.json(link);
    } catch (e) {
      return umamiDown(c, e);
    }
  });
}

/** Makes one link in the team for an address diaChiLink already made. A slug clash (a 50-bit coincidence) tries once
 *  more. Throws UmamiError. */
export async function taoLink(fetchFn: Fetch, admin: UmamiAdmin, publicUrl: string, ten: string, url: string): Promise<LinkRow> {
  const tok = await login(fetchFn, admin, admin.user, admin.password);
  for (let lan = 0; lan < 2; lan++) {
    const slug = slugMoi();
    const r = await call(fetchFn, admin, "POST", "/api/links", tok, { name: ten.trim(), url, slug, teamId: admin.teamId });
    if (r.status === 200 && r.data?.id) {
      return { id: r.data.id, ten: r.data.name, slug: r.data.slug, short_url: `${publicUrl}/q/${r.data.slug}`, url: r.data.url, luc: r.data.createdAt, utm: utmOf(r.data.url), click_30n: 0 };
    }
    if (r.status !== 400) throw new UmamiError(`Umami refused the link (${r.status})`);
  }
  throw new UmamiError("Umami refused the link twice (400)");
}
