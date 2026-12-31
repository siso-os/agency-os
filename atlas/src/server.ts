// The Atlas block's server side: one house's goals, its work hour by hour and day by day, and its tokens, drawn from
// the files the house keeps (src/read.ts). No database and no model: every request reads the folder through a small
// mtime cache, and every sentence drawn is the house's own.
//   GET /b/atlas                  the house: a glance, the goals in bands, day by day
//   GET /b/atlas/run              the newest day with a record (else today), hour by hour
//   GET /b/atlas/run/:day         one day, hour by hour
//   GET /b/atlas/assets/:name     the kit's style and script, and web/atlas.css, hashed in their URLs
//   GET /api/b/atlas/goals | /days | /day?day=YYYY-MM-DD    the same as JSON, { data }
// Tokens come from the spend block on the same app, asked with the visitor's own cookie so spend's own permission
// decides; a box with no spend block (404) falls back to the folder's usage.json.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { withBlockDatabase, clientKitFile, kitNav, type BlockHost, type BlockUser, type ServerBlock } from "@siso-blocks/host";
import { treeCounts } from "./goals.ts";
import { renderDay, renderForbidden, renderHome, renderMissingDay, type PageContext } from "./pages.ts";
import { atlasReader, type AtlasReader, type House } from "./read.ts";
import { addDays, dayIn, isDay } from "./rows.ts";
import { atlasSettings, type AtlasSettings, type AtlasSettingsInput } from "./settings.ts";
import { usageDays } from "./usage.ts";
import { dayView, fileTokens, homeView, notesOf, MAX_DAYS, type Tokens } from "./view.ts";

export const BLOCK_ID = "atlas";
export const ATLAS_READ = "atlas.read";
const API = "/api/b/atlas";
const PAGE = "/b/atlas";
const SPEND_USAGE = "/api/b/spend/usage";

export type AtlasBlockOptions = AtlasSettingsInput & {
  /** Where settings are read from when no option names them (default process.env). */
  env?: Record<string, string | undefined>;
  /** The clock, for tests. */
  now?: () => Date;
};

export type AtlasBlock = ServerBlock & {
  /** The pages this block serves, for a host's home to link. */
  pages: string[];
  settings: AtlasSettings | null;
  reader: AtlasReader | null;
};

type C = {
  req: { param(name: string): string | undefined; query(name: string): string | undefined; header(name: string): string | undefined; url: string };
  json(body: unknown, status?: number): Response;
  body(data: string | null, status?: number, headers?: Record<string, string>): Response;
  html(html: string, status?: number): Response;
  header(name: string, value: string): void;
  redirect(location: string, status?: number): Response;
};
type App = { get(path: string, handler: (c: C) => Response | Promise<Response>): unknown; request(path: string, init?: RequestInit): Response | Promise<Response> };

/** The kit's files under a name that is nobody's brand: a client reads these addresses in the source of its own page. */
const ASSETS: Record<string, { type: string; from: "kit" | "web"; file: string }> = {
  "kit.css": { type: "text/css; charset=utf-8", from: "kit", file: "siso.css" },
  "kit.js": { type: "text/javascript; charset=utf-8", from: "kit", file: "siso.js" },
  "atlas.css": { type: "text/css; charset=utf-8", from: "web", file: "atlas.css" },
};

/** A day the Atlas can be asked for: a real day from 2000 to 2100. */
export const askableDay = (v: unknown): v is string => isDay(v) && v >= "2000-01-01" && v <= "2100-12-31";

/** The days of tokens a page asks spend for: the newest 366 when the day is in them, else that one day. */
export function tokenWindow(today: string, day: string = today): { from: string; to: string } {
  const from = addDays(today, -(MAX_DAYS - 1));
  return day >= from && day <= today ? { from, to: today } : { from: day, to: day };
}

/**
 * The house's tokens, from the spend block on the same app with the visitor's own credentials. 404 (no spend block
 * here) falls back to usage.json; any other answer that is not 200 is "not read", with its status.
 */
export async function readTokens(app: App, c: C, house: House, window: { from: string; to: string }): Promise<Tokens> {
  // No folder, no house: never draw spend's tokens for every client under a house that is not there.
  if (house.folder.state !== "ok") return { state: "none" };
  const q = new URLSearchParams(window);
  if (house.config.client) q.set("client", house.config.client);
  const headers: Record<string, string> = {};
  for (const name of ["cookie", "authorization"]) {
    const v = c.req.header(name);
    if (v) headers[name] = v;
  }
  let res: Response;
  try {
    res = await app.request(`${SPEND_USAGE}?${q}`, { headers });
  } catch {
    return { state: "not_read", status: null, why: "The spend block did not answer" };
  }
  if (res.status === 404) return fileTokens(house);
  if (res.status !== 200) return { state: "not_read", status: res.status, why: `The spend block answered ${res.status}` };
  let body: unknown;
  try {
    body = await res.json();
  } catch {
    return { state: "not_read", status: 200, why: "The spend block's answer is not JSON" };
  }
  const u = usageDays(body, { client: house.config.client });
  return u.ok ? { state: "ok", source: "spend", days: u.days } : { state: "not_read", status: 200, why: "The spend block's answer has no days list" };
}

const tokenJson = (t: Tokens) => (t.state === "ok" ? { state: "ok", source: t.source } : t.state === "none" ? { state: "none" } : { state: "not_read", status: t.status, why: t.why });

export function createAtlasBlock(options: AtlasBlockOptions = {}): AtlasBlock {
  const block: AtlasBlock = {
    id: BLOCK_ID,
    migrationsDir: null,
    pages: [PAGE],
    settings: null,
    reader: null,
    // biome-ignore lint: the host's Hono app type
    mount(app: any, host: BlockHost) {
      // Read at mount, not at import: a bad setting stops the host starting, with the setting's name.
      const { env, now = () => new Date(), ...input } = options;
      const settings = atlasSettings(input, env ?? process.env);
      const reader = atlasReader(settings.dir);
      block.settings = settings;
      block.reader = reader;
      const today = (house: House) => dayIn(house.config.timeZone, now());

      // the page's files: the kit's stylesheet and script, and the block's own; each with a content hash for its URL
      const files = new Map<string, { body: string; hash: string }>();
      const asset = (name: string) => {
        if (!files.has(name)) {
          const spec = ASSETS[name]!;
          const path = spec.from === "kit" ? `${settings.kitDir}/${spec.file}` : fileURLToPath(new URL(`../web/${spec.file}`, import.meta.url));
          try {
            const body = clientKitFile(readFileSync(path, "utf8"), settings.mark);
            files.set(name, { body, hash: createHash("sha256").update(body).digest("hex").slice(0, 10) });
          } catch {
            return null;
          }
        }
        return files.get(name)!;
      };
      const links: PageContext["links"] = {
        home: PAGE,
        run: `${PAGE}/run`,
        day: (d) => `${PAGE}/run/${d}`,
        asset: (name) => `${PAGE}/assets/${name}?v=${asset(name)?.hash ?? "missing"}`,
      };
      const ctxOf = (user: BlockUser): PageContext => ({
        mode: "box", hostName: settings.hostName, mark: settings.mark, homePath: settings.homePath, user: { name: user.name || user.username }, links,
        ...(host.places ? { nav: kitNav({ hostName: settings.hostName, home: settings.homePath, places: host.places(user), current: "atlas" }) } : {}),
      });

      const fail = (c: C, status: number, code: string, message: string) => c.json({ error: { code, message }, detail: message }, status);
      const api = (handler: (c: C, user: BlockUser) => Promise<Response>) => async (c: C) => {
        c.header("cache-control", "no-store");
        const user = host.user(c);
        if (!user) return fail(c, 401, "UNAUTHENTICATED", "Not signed in");
        if (!host.can(user, ATLAS_READ)) return fail(c, 403, "FORBIDDEN", "You may not read the Atlas here");
        try {
          return await handler(c, user);
        } catch (error) {
          console.error(JSON.stringify({ event: "atlas.error", message: String((error as Error)?.message ?? error).slice(0, 200) }));
          return fail(c, 503, "ATLAS_UNAVAILABLE", "The Atlas could not be drawn");
        }
      };
      /** A page: a visitor without a session goes to sign in and comes back; without atlas.read, a plain 403. */
      const page = (handler: (c: C, user: BlockUser, house: House) => Promise<Response>) => async (c: C) => {
        const user = host.user(c);
        const url = new URL(c.req.url);
        if (!user) return c.redirect(`${settings.signInPath}?next=${encodeURIComponent(url.pathname + url.search)}`, 302);
        c.header("cache-control", "no-store");
        // Never inside another page's frame.
        c.header("content-security-policy", "frame-ancestors 'none'");
        c.header("x-frame-options", "DENY");
        const house = reader.read();
        if (!host.can(user, ATLAS_READ)) return c.html(renderForbidden(ctxOf(user), house.config.name), 403);
        return handler(c, user, house);
      };
      const drawDay = async (c: C, user: BlockUser, house: House, day: string) => {
        const t = today(house);
        const tokens = await readTokens(app, c, house, tokenWindow(t, day));
        return c.html(renderDay(dayView(house, tokens, t, day), notesOf(house, tokens, { api: true }), ctxOf(user)));
      };

      app.get(PAGE, page(async (c, user, house) => {
        const t = today(house);
        const tokens = await readTokens(app, c, house, tokenWindow(t));
        return c.html(renderHome(homeView(house, tokens, t, now()), notesOf(house, tokens, { api: true }), ctxOf(user)));
      }));
      app.get(`${PAGE}/run`, page(async (c, user, house) => drawDay(c, user, house, house.records.set.rows[0]?.day ?? today(house))));
      app.get(`${PAGE}/run/:day`, page(async (c, user, house) => {
        const day = c.req.param("day") ?? "";
        if (!askableDay(day)) return c.html(renderMissingDay(ctxOf(user), house.config.name, day), 404);
        return drawDay(c, user, house, day);
      }));
      app.get(`${PAGE}/assets/:name`, (c: C) => {
        const name = c.req.param("name") ?? "";
        const spec = ASSETS[name];
        const file = spec ? asset(name) : null;
        if (!spec || !file) return c.body("not found", 404, { "content-type": "text/plain; charset=utf-8" });
        return c.body(file.body, 200, { "content-type": spec.type, "cache-control": "public, max-age=3600", "x-content-type-options": "nosniff" });
      });

      const houseJson = (house: House) => ({ name: house.config.name, time_zone: house.config.timeZone, folder: house.folder.state });
      app.get(`${API}/goals`, api(async (c) => {
        const house = reader.read();
        const tree = house.goals.tree;
        return c.json({ data: { ...houseJson(house), file: house.goals.file, counts: tree ? treeCounts(tree) : null, tree } });
      }));
      app.get(`${API}/days`, api(async (c) => {
        const house = reader.read();
        const t = today(house);
        const tokens = await readTokens(app, c, house, tokenWindow(t));
        const v = homeView(house, tokens, t);
        const set = house.records.set;
        return c.json({ data: {
          ...houseJson(house), today: t, range: v.range, newest: v.newest, tokens: tokenJson(tokens),
          days: v.days.map((d) => ({ day: d.day, counts: d.counts, tokens: d.tokens })),
          rows: set.rows.length, left_out: set.leftOut.length, duplicates: set.duplicates,
          files: house.records.files,
        } });
      }));
      app.get(`${API}/day`, api(async (c) => {
        const day = c.req.query("day");
        if (!askableDay(day)) return fail(c, 422, "INVALID_REQUEST", "day must be a day, YYYY-MM-DD, from 2000 to 2100");
        const house = reader.read();
        const t = today(house);
        const tokens = await readTokens(app, c, house, tokenWindow(t, day));
        const v = dayView(house, tokens, t, day);
        const set = house.records.set;
        return c.json({ data: {
          ...houseJson(house), day, prev: v.prev, next: v.next, counts: v.groups.counts, owners: v.groups.owners,
          tokens: { ...tokenJson(tokens), day: v.tokens },
          rows: set.rows.filter((r) => r.day === day),
          left_out: set.leftOut,
          duplicates: set.duplicates,
        } });
      }));
    },
  };
  return withBlockDatabase(block);
}

export const atlasBlock = createAtlasBlock();
export { atlasReader } from "./read.ts";
export { atlasSettings } from "./settings.ts";
export type { House } from "./read.ts";
export type { Row } from "./rows.ts";
