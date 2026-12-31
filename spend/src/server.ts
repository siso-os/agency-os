// The Spend block: our ledger, fed by everything. Commitments (plan seats and subscriptions with their renewal
// dates) post their own charges; imports bring charges and usage days; billed usage (a gateway's API money) posts
// one charge a month per key; plan tokens are only what they were worth. GET /usage answers tokens and their value per
// day and client, for people and agents alike. Routes under /api/b/spend/, the page at /b/spend. See ../README.md and
// ../API.md.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { withBlockDatabase, kitNav, type BlockHost, type BlockUser, type ServerBlock } from "@siso-blocks/host";
import { spendSettings, type SpendSettings, type SpendSettingsInput } from "./settings.ts";
import { SpendError, SpendStore, type Actor } from "./store.ts";
import { urlFx, type FxFetch } from "./fx.ts";
import { IMPORTS, ImportFileError, MAX_IMPORT_ROWS, readRows, type ImportName } from "./importers.ts";
import { MONTH } from "./dates.ts";
import { usageQuery } from "./usage.ts";
import { WASTE_IMPORT } from "./waste.ts";
import { LIMITS_IMPORT } from "./limits.ts";
import { nameOfMonth, renderError, renderPage, type PageContext } from "./page.ts";

export const BLOCK_ID = "spend";
export const SPEND_READ = "spend.read";
export const SPEND_WRITE = "spend.write";
export const SPEND_MANAGE = "spend.manage";
const API = "/api/b/spend";
const PAGE = "/b/spend";
const HOUR = 3_600_000;

export type SpendBlockOptions = SpendSettingsInput & {
  /** Where settings are read from when no option names them (default process.env). */
  env?: Record<string, string | undefined>;
  /** The FX fetch: default the SPEND_FX_URL template over the network; null = never ask. */
  fx?: FxFetch | null;
  /** The clock, for tests. */
  now?: () => Date;
};

export type SpendBlock = ServerBlock & {
  /** The pages this block serves, for a host's home to link. */
  pages: string[];
  store: SpendStore | null;
  settings: SpendSettings | null;
  /** The first post and FX fill after mount (resolves even when they fail). */
  ready: Promise<void>;
  /** Clears the hourly timer and waits for a run in flight. */
  close(): Promise<void>;
  /** The same, without waiting (a host's stop()). */
  stop(): void;
};

type C = {
  req: { param(name: string): string | undefined; query(name: string): string | undefined; json(): Promise<unknown>; url: string; path: string };
  json(body: unknown, status?: number): Response;
  body(data: string | Uint8Array | null, status?: number, headers?: Record<string, string>): Response;
  html(html: string, status?: number): Response;
  header(name: string, value: string): void;
  redirect(location: string, status?: number): Response;
};

const ASSETS: Record<string, { type: string; from: "kit" | "web" }> = {
  "siso.css": { type: "text/css; charset=utf-8", from: "kit" },
  "siso.js": { type: "text/javascript; charset=utf-8", from: "kit" },
  "spend.css": { type: "text/css; charset=utf-8", from: "web" },
  "spend.js": { type: "text/javascript; charset=utf-8", from: "web" },
};

export function createSpendBlock(options: SpendBlockOptions = {}): SpendBlock {
  let timer: ReturnType<typeof setInterval> | null = null;
  let running: Promise<void> = Promise.resolve();
  const stopTimer = () => {
    if (timer) clearInterval(timer);
    timer = null;
  };
  const block: SpendBlock = {
    id: BLOCK_ID,
    migrationsDir: fileURLToPath(new URL("../migrations", import.meta.url)),
    pages: [PAGE],
    store: null,
    settings: null,
    ready: Promise.resolve(),
    async close() {
      stopTimer();
      await running;
    },
    stop() {
      stopTimer();
    },
    // biome-ignore lint: the host's Hono app type
    mount(app: any, host: BlockHost) {
      // Read at mount, not at import: a bad setting stops the host starting, with the setting's name.
      const { env, fx, now, ...input } = options;
      const settings = spendSettings(input, env ?? process.env);
      const fetchRate = fx === undefined ? (settings.fxUrl ? urlFx(settings.fxUrl) : null) : fx;
      const store = new SpendStore(host.pool, settings, fetchRate, now);
      block.store = store;
      block.settings = settings;

      const settle = () => {
        running = running.then(() => store.settle()).catch((error) => {
          console.error(JSON.stringify({ event: "spend.settle_failed", message: String((error as Error)?.message ?? error).slice(0, 200) }));
        });
        return running;
      };
      block.ready = settle();
      timer = setInterval(() => void settle(), HOUR);
      timer.unref?.();

      // the page's files: the kit's stylesheet and script, and the block's own; each with a content hash for its URL
      const files = new Map<string, { body: string; hash: string }>();
      const asset = (name: string) => {
        if (!files.has(name)) {
          const spec = ASSETS[name]!;
          const path = spec.from === "kit" ? `${settings.kitDir}/${name}` : fileURLToPath(new URL(`../web/${name}`, import.meta.url));
          try {
            const body = readFileSync(path, "utf8");
            files.set(name, { body, hash: createHash("sha256").update(body).digest("hex").slice(0, 10) });
          } catch {
            return null;
          }
        }
        return files.get(name)!;
      };
      const assetUrl = (name: string) => `${PAGE}/assets/${name}?v=${asset(name)?.hash ?? "missing"}`;

      const actorOf = (user: BlockUser): Actor => ({ id: user.id, name: user.name || user.username });
      const canOf = (user: BlockUser) => ({ read: host.can(user, SPEND_READ), write: host.can(user, SPEND_WRITE), manage: host.can(user, SPEND_MANAGE) });
      const fail = (c: C, error: unknown) => {
        if (error instanceof SpendError)
          return c.json({ error: { code: error.code, message: error.message }, detail: error.message, ...(error.detail && typeof error.detail === "object" && "counts" in error.detail ? { data: error.detail } : {}) }, error.status);
        if (error instanceof ImportFileError) return c.json({ error: { code: "INVALID_REQUEST", message: error.message }, detail: error.message }, 422);
        const code = (error as { code?: unknown })?.code;
        if (typeof code === "string" && /^(22|23)/.test(code)) return c.json({ error: { code: "INVALID_REQUEST", message: "The ledger refused that value" }, detail: "The ledger refused that value" }, 422);
        console.error(JSON.stringify({ event: "spend.error", message: String((error as Error)?.message ?? error).slice(0, 200) }));
        return c.json({ error: { code: "SPEND_UNAVAILABLE", message: "The spend ledger could not answer" }, detail: "The spend ledger could not answer" }, 503);
      };
      const route = (capability: string, handler: (c: C, user: BlockUser) => Promise<Response>) => async (c: C) => {
        try {
          const user = host.user(c);
          if (!user) throw new SpendError(401, "UNAUTHENTICATED", "Not signed in");
          if (!host.can(user, capability)) throw new SpendError(403, "FORBIDDEN", "You may not do this here");
          return await handler(c, user);
        } catch (error) {
          return fail(c, error);
        }
      };
      const body = async (c: C): Promise<Record<string, unknown>> => {
        let parsed: unknown;
        try {
          parsed = await c.req.json();
        } catch {
          throw new SpendError(422, "INVALID_REQUEST", "The request is not JSON");
        }
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new SpendError(422, "INVALID_REQUEST", "The request must be a JSON object");
        return parsed as Record<string, unknown>;
      };
      const monthOf = (c: C): string => {
        const m = c.req.query("m");
        if (m === undefined || m === "") return store.today().slice(0, 7);
        if (!MONTH.test(m) || m < "2000-01" || m > "2100-12") throw new SpendError(422, "INVALID_REQUEST", "m must be a month, YYYY-MM");
        return m;
      };
      const ok = (c: C, data: unknown, status = 200) => c.json({ data }, status);

      app.get(`${API}/me`, route(SPEND_READ, async (c, user) => ok(c, {
        id: user.id, name: user.name || user.username, roles: user.roles, can: canOf(user),
        clients: settings.clients, time_zone: settings.timeZone, today: store.today(),
        fx: { on: store.fx !== null, error: store.fxError?.message ?? null, unquoted: store.unquoted() },
      })));
      app.get(`${API}/month`, route(SPEND_READ, async (c) => ok(c, await store.month(monthOf(c)))));
      app.get(`${API}/usage`, route(SPEND_READ, async (c) => {
        const q = usageQuery({ from: c.req.query("from"), to: c.req.query("to"), client: c.req.query("client"), by: c.req.query("by") }, store.today());
        if (!q.ok) throw new SpendError(422, "INVALID_REQUEST", q.error);
        return ok(c, await store.usage(q.value));
      }));
      app.get(`${API}/limits`, route(SPEND_READ, async (c) => ok(c, await store.limits())));
      app.get(`${API}/commitments`, route(SPEND_READ, async (c) => ok(c, await store.commitments())));
      app.post(`${API}/commitments`, route(SPEND_WRITE, async (c, user) => ok(c, await store.createCommitment(actorOf(user), await body(c)), 201)));
      app.patch(`${API}/commitments/:id`, route(SPEND_WRITE, async (c, user) => ok(c, await store.updateCommitment(actorOf(user), c.req.param("id") ?? "", await body(c)))));
      app.post(`${API}/commitments/:id/end`, route(SPEND_WRITE, async (c, user) => ok(c, await store.endCommitment(actorOf(user), c.req.param("id") ?? "", await body(c)))));
      app.post(`${API}/import`, route(SPEND_MANAGE, async (c, user) => {
        const b = await body(c);
        const name = b.object;
        if (b.commit !== undefined && typeof b.commit !== "boolean") throw new SpendError(422, "INVALID_REQUEST", "commit must be true or false");
        // token-ledger's hour rows come as one file ({machine, from, to, rows}): its hours replace that machine's.
        // A seat-limits file ({machine, written_at, seats}) is one file too: a newer read replaces a seat's row.
        if (name === WASTE_IMPORT || name === LIMITS_IMPORT) {
          let file: unknown = b.file;
          if (file === undefined && typeof b.text === "string") {
            try {
              file = JSON.parse(b.text);
            } catch {
              throw new SpendError(422, "INVALID_REQUEST", "text is not valid JSON");
            }
          }
          if (!file || typeof file !== "object" || Array.isArray(file)) throw new SpendError(422, "INVALID_REQUEST", name === WASTE_IMPORT ? "Send file (the feed's {machine, from, to, rows}) or text (the file)" : "Send file (the seat-limits file, {machine, written_at, seats}) or text (the file)");
          return ok(c, name === WASTE_IMPORT ? await store.importWaste(actorOf(user), file, b.commit === true) : await store.importLimits(actorOf(user), file, b.commit === true));
        }
        if (typeof name !== "string" || !(IMPORTS as readonly string[]).includes(name)) throw new SpendError(422, "INVALID_REQUEST", `object must be one of ${[...IMPORTS, WASTE_IMPORT, LIMITS_IMPORT].join(", ")}`);
        let rows: Array<Record<string, unknown>>;
        if (Array.isArray(b.rows)) rows = b.rows.filter((r): r is Record<string, unknown> => !!r && typeof r === "object" && !Array.isArray(r));
        else if (typeof b.text === "string") rows = readRows(b.text);
        else throw new SpendError(422, "INVALID_REQUEST", "Send rows (an array) or text (the file)");
        if (name !== "bifrost" && rows.length > MAX_IMPORT_ROWS) throw new SpendError(422, "INVALID_REQUEST", `A file can hold at most ${MAX_IMPORT_ROWS} rows`);
        return ok(c, await store.importRows(actorOf(user), name as ImportName, rows, b.commit === true));
      }));
      app.get(`${API}/export`, route(SPEND_READ, async (c) => {
        const m = monthOf(c);
        const filename = `spend-${m}.csv`;
        return c.body(await store.exportCsv(m), 200, {
          "content-type": "text/csv; charset=utf-8",
          "content-disposition": `attachment; filename="${filename}"; filename*=UTF-8''${encodeURIComponent(filename)}`,
          "cache-control": "no-store",
        });
      }));

      // The page. A visitor without a session goes to sign in and comes back here.
      app.get(PAGE, async (c: C) => {
        const user = host.user(c);
        const url = new URL(c.req.url);
        if (!user) return c.redirect(`${settings.signInPath}?next=${encodeURIComponent(url.pathname + url.search)}`, 302);
        c.header("cache-control", "no-store");
        // Never inside another page's frame: a same-site service could frame it and steer a click (End, Import).
        c.header("content-security-policy", "frame-ancestors 'none'");
        c.header("x-frame-options", "DENY");
        const can = canOf(user);
        const ctx: PageContext = {
          hostName: settings.hostName, homePath: settings.homePath, pagePath: PAGE, apiBase: API, assets: assetUrl,
          user: { name: user.name || user.username }, can, clients: settings.clients,
          ...(host.places ? { nav: kitNav({ hostName: settings.hostName, home: settings.homePath, places: host.places(user), current: "spend" }) } : {}),
        };
        if (!can.read) return c.html(renderError(ctx, nameOfMonth(store.today().slice(0, 7), store.today()), "Ask the owner for spend.read.", { heading: "This account may not see spend.", retry: false }), 403);
        let month: string;
        try {
          month = monthOf(c);
        } catch {
          return c.redirect(PAGE, 302);
        }
        try {
          return c.html(renderPage(await store.month(month), ctx));
        } catch (error) {
          console.error(JSON.stringify({ event: "spend.page_failed", message: String((error as Error)?.message ?? error).slice(0, 200) }));
          return c.html(renderError(ctx, nameOfMonth(month, store.today()), "Postgres did not answer the month's query; try again in a moment."), 503);
        }
      });
      app.get(`${PAGE}/assets/:name`, (c: C) => {
        const name = c.req.param("name") ?? "";
        const spec = ASSETS[name];
        const file = spec ? asset(name) : null;
        if (!spec || !file) return c.body("not found", 404, { "content-type": "text/plain; charset=utf-8" });
        return c.body(file.body, 200, { "content-type": spec.type, "cache-control": "public, max-age=3600", "x-content-type-options": "nosniff" });
      });
    },
  };
  return withBlockDatabase(block);
}

export const spendBlock = createSpendBlock();
export { SpendStore, SpendError } from "./store.ts";
export { spendSettings, DEFAULT_FX_URL } from "./settings.ts";
export type { MonthView } from "./view.ts";
