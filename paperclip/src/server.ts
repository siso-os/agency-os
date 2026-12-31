// The Paperclip block: Paperclip (paperclipai/paperclip, MIT) runs people's agents, budgets and approvals as an
// untouched image pinned by digest (compose.yaml); this block is the four small parts around it. The sso block's gate
// (/sso/paperclip/gate, Caddy forward_auth) decides who reaches it at all; here are the people sync (host people →
// members with mapped roles, one agent each), the T3 bridge (Paperclip's http adapter → `t3 thread start` → the
// reply posted, the task closed; with the person settings, as the agent's person: person.ts) and the cost feed
// (Paperclip's costs → the spend block's usage days, source "paperclip"; and by login, GET /api/b/paperclip/usage).
// Nothing here runs on a timer: the sync and the feed run when asked, an agent runs when given a task.
// Routes: /api/b/paperclip/* behind the host's session; POST /paperclip/bridge/run for Paperclip, by agent key;
// /paperclip/bridge/mcp/<handle> for a live run's tools; GET /paperclip/enter on Paperclip's own origin (block.caddy),
// the one-click sign-in after the gate.
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { withBlockDatabase } from "@siso-blocks/host";
import type { BlockHost, BlockUser, ServerBlock } from "@siso-blocks/host";
import type { Context } from "hono";
import { stream } from "hono/streaming";
import { Paperclip, PaperclipError, passwordFor, type Fetch } from "./api.ts";
import { runBridge, type T3Runner } from "./bridge.ts";
import { asksOf, keepingAnswerIds } from "./asks.ts";
import { ChatAsk, CHAT_MESSAGES, askHook, usageByLogin, type AnswersInRoom, type AskWords, type ChatPost, type Guard } from "./chat-ask.ts";
import { dayRange, lastDays, usageDays, type AgentModelRow } from "./costs.ts";
import { PeopleSync, emailOf } from "./people.ts";
import { LiveRuns, relayMcp, same } from "./person.ts";
import { ASK_CLAIM_PATH, paperclipSettings, type PaperclipSettings, type PaperclipSettingsInput } from "./settings.ts";

export { ASK_CLAIM_PATH } from "./settings.ts";

export const BLOCK_ID = "paperclip";
export const PAPERCLIP_READ = "paperclip.read";
export const PAPERCLIP_MANAGE = "paperclip.manage";
const API = "/api/b/paperclip";
export const BRIDGE_PATH = "/paperclip/bridge/run";
/** A run's MCP calls, as <relay>/<handle>: on to the host's MCP server with the run's person's token (person.ts). */
export const RELAY_PATH = "/paperclip/bridge/mcp";
export const ENTER_PATH = "/paperclip/enter";
const GATE_PATH = "/sso/paperclip/gate";
const SPEND_IMPORT = "/api/b/spend/import";
const MAX_DAYS = 35;

export type PaperclipBlockOptions = PaperclipSettingsInput & {
  /** Tests: the env to read settings from, Paperclip's fetch, the host's fetch (token route, MCP server) and the T3 runner. */
  env?: Record<string, string | undefined>;
  fetch?: Fetch;
  osFetch?: Fetch;
  t3?: T3Runner;
  log?: (event: Record<string, unknown>) => void;
  /** Tests: how long the bridge asks again for an ask the host has no row for yet (5 s). */
  claimWaitMs?: number;
  /** The host's chat block, for asking an agent from a room: its postAsBot and the bot's words. Mount this block before chat's. */
  chat?: { post: ChatPost; guard: Guard; words?: Partial<AskWords>; answersInRoom?: AnswersInRoom; asksElsewhere?: (user: BlockUser) => boolean; opensTo?: (user: BlockUser) => boolean | Promise<boolean>; pollMs?: number };
};

/** The block's own migrations (the asks ledger): next to src/, or <cwd>/blocks/paperclip/migrations in a bundled host. */
export function migrationsDir(): string {
  const candidates = [join(dirname(fileURLToPath(import.meta.url)), "..", "migrations"), join(process.cwd(), "blocks", "paperclip", "migrations")];
  const found = candidates.find((d) => existsSync(join(d, "0001_asks.sql")));
  if (!found) throw new Error(`paperclip block migrations not found (looked in ${candidates.join(", ")})`);
  return found;
}

type C = {
  req: { json(): Promise<unknown>; header(name: string): string | undefined; query(name: string): string | undefined };
  json(data: unknown, status?: number): Response;
};

class BlockError extends Error {
  readonly status: number;
  readonly code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function createPaperclipBlock(options: PaperclipBlockOptions = {}): ServerBlock {
  const { env, fetch: fetchImpl, osFetch = (u, i) => fetch(u, i), t3, log, chat, claimWaitMs, ...input } = options;
  const settings: PaperclipSettings | null = paperclipSettings(input, env ?? process.env);
  return withBlockDatabase({
    id: BLOCK_ID,
    get migrationsDir() {
      return migrationsDir();
    },
    mount(app: any, host: BlockHost) {
      const pc = settings ? new Paperclip(settings.url, settings.publicUrl, fetchImpl) : null;
      const live = new LiveRuns();
      const fail = (c: C, e: unknown) => {
        if (e instanceof BlockError) return c.json({ error: { code: e.code, message: e.message }, detail: e.message }, e.status);
        if (e instanceof PaperclipError) return c.json({ error: { code: "PAPERCLIP_REFUSED", message: e.message }, detail: e.message }, 502);
        const msg = String((e as Error)?.message ?? e).slice(0, 200);
        console.error(JSON.stringify({ event: "paperclip.error", message: msg }));
        return c.json({ error: { code: "PAPERCLIP_UNAVAILABLE", message: "Paperclip did not answer" }, detail: msg }, 503);
      };
      const route = (capability: string, handler: (c: C, user: BlockUser, on: { pc: Paperclip; s: PaperclipSettings }) => Promise<Response>) => async (c: C) => {
        try {
          const user = host.user(c);
          if (!user) throw new BlockError(401, "UNAUTHENTICATED", "Not signed in");
          if (!host.can(user, capability)) throw new BlockError(403, "FORBIDDEN", "You may not do this here");
          if (!pc || !settings) throw new BlockError(404, "OFF", "Paperclip is not set up on this host (PAPERCLIP_PUBLIC_URL, PAPERCLIP_SYNC_SECRET)");
          return await handler(c, user, { pc, s: settings });
        } catch (e) {
          return fail(c, e);
        }
      };
      const body = async (c: C): Promise<Record<string, unknown>> => {
        try {
          const b = await c.req.json();
          return b && typeof b === "object" && !Array.isArray(b) ? (b as Record<string, unknown>) : {};
        } catch {
          return {};
        }
      };

      app.get(`${API}/status`, async (c: C) => {
        try {
          const user = host.user(c);
          if (!user) throw new BlockError(401, "UNAUTHENTICATED", "Not signed in");
          if (!host.can(user, PAPERCLIP_READ)) throw new BlockError(403, "FORBIDDEN", "You may not do this here");
          if (!pc || !settings) return c.json({ data: { enabled: false } });
          const health = await pc.call("GET", "/api/health").catch(() => null);
          return c.json({ data: { enabled: true, publicUrl: settings.publicUrl, reachable: health?.status === 200, health: health?.data ?? null, bridge: !!settings.bridge, company: settings.companyName } });
        } catch (e) {
          return fail(c, e);
        }
      });

      app.post(`${API}/sync`, route(PAPERCLIP_MANAGE, async (c, user, { pc, s }) => {
        if (!host.users) throw new BlockError(501, "NO_PEOPLE", "This host does not list its people (BlockHost.users)");
        const b = await body(c);
        const report = await new PeopleSync(pc, s).run(await host.users(), { dry: b.dry === true });
        await host.audit?.(user, "paperclip.sync", { steps: report.steps.length, failed: report.steps.filter((x) => !x.ok).length, dry: b.dry === true });
        return c.json({ data: report });
      }));

      app.post(`${API}/costs/import`, route(PAPERCLIP_MANAGE, async (c, user, { pc, s }) => {
        const b = await body(c);
        const days = b.days === undefined ? MAX_DAYS : Number(b.days);
        if (!Number.isInteger(days) || days < 1 || days > MAX_DAYS) throw new BlockError(422, "INVALID_REQUEST", `days must be 1 to ${MAX_DAYS}`);
        const sync = new PeopleSync(pc, s);
        const { board } = await sync.admin();
        const company = await sync.company(board);
        const rows: Record<string, unknown>[] = [];
        const skipped: Array<{ row: string; why: string }> = [];
        for (const day of lastDays(days, s.timeZone)) {
          const q = new URLSearchParams(dayRange(day, s.timeZone));
          const got = (await pc.must("read costs", "GET", `/api/companies/${company.id}/costs/by-agent-model?${q}`, { as: board })) as AgentModelRow[];
          const out = usageDays(day, Array.isArray(got) ? got : [], s.spendClient);
          rows.push(...out.rows);
          skipped.push(...out.skipped);
        }
        // Spend's own route and permission (spend.manage) decide, with the caller's own cookie.
        const headers: Record<string, string> = { "content-type": "application/json" };
        for (const name of ["cookie", "authorization"]) {
          const v = c.req.header(name);
          if (v) headers[name] = v;
        }
        const res = await app.request(SPEND_IMPORT, { method: "POST", headers, body: JSON.stringify({ object: "usage_day", rows, commit: b.commit === true }) });
        const spend = await res.json().catch(() => null);
        await host.audit?.(user, "paperclip.costs_import", { days, rows: rows.length, skipped: skipped.length, commit: b.commit === true, spendStatus: res.status });
        return c.json({ data: { company, days, rows, skipped, spend: { status: res.status, answer: spend } } }, res.status === 200 ? 200 : 502);
      }));

      // Each person's questions to the agents over the last `days` days, with what the runs used, counted against the
      // person who asked (the asks ledger, chat-ask.ts) (CEO). The bridge prices every run from its own transcript onto
      // Paperclip's ledger and the watch copies it here, so no key gateway is needed to meter a person.
      app.get(`${API}/usage`, route(PAPERCLIP_MANAGE, async (c, _u, { s }) => {
        const days = c.req.query("days") === undefined ? 30 : Number(c.req.query("days"));
        if (!Number.isInteger(days) || days < 1 || days > MAX_DAYS) throw new BlockError(422, "INVALID_REQUEST", `days must be 1 to ${MAX_DAYS}`);
        if (!host.pool) throw new BlockError(501, "NO_DATABASE", "This host gives the block no database");
        return c.json({ data: { company: s.companyName, days, people: await usageByLogin(host.pool, days) } });
      }));
      // The asks since a time (default: the last day), of named logins (default: everyone's), each by the chat message
      // that asked, with how it ended and the bot's reply's message id (CEO): what a check reads to judge each ask by its
      // own run, never by the room's first reply.
      app.get(`${API}/asks`, route(PAPERCLIP_MANAGE, async (c) => {
        const named = c.req.query("logins");
        const logins = named === undefined ? null : named.split(",").map((l) => l.trim()).filter(Boolean);
        const since = c.req.query("since") ?? new Date(Date.now() - 86_400_000).toISOString();
        if ((logins && (!logins.length || logins.length > 20)) || Number.isNaN(Date.parse(since))) throw new BlockError(422, "INVALID_REQUEST", "logins: 1 to 20, by comma; since: a time");
        if (!host.pool) throw new BlockError(501, "NO_DATABASE", "This host gives the block no database");
        return c.json({ data: { asks: await asksOf(host.pool, logins, new Date(since).toISOString()) } });
      }));

      // One run for one ask (asker.ts): the bridge claims a task's ask here by the sync secret before it asks the host
      // for a token. A host lets this path past its session guard. 200 once per ask; then, or for no such ask, 409.
      app.post(ASK_CLAIM_PATH, async (c: any) => {
        if (!settings) return c.json({ error: "Paperclip is not set up on this host" }, 404);
        if (!same(c.req.header("x-paperclip-sync-secret") ?? "", settings.syncSecret)) return c.json({ error: "the sync secret does not match" }, 401);
        if (!host.pool) return c.json({ error: "this host gives the block no database" }, 501);
        const b = await body(c);
        if (typeof b.issue_id !== "string" || !b.issue_id || typeof b.ten_dang_nhap !== "string" || !b.ten_dang_nhap) return c.json({ error: "issue_id and ten_dang_nhap" }, 422);
        const r = await host.pool.query(
          "UPDATE paperclip.asks SET claimed_at = now() WHERE issue_id = $1 AND login = $2 AND status = 'asked' AND claimed_at IS NULL RETURNING issue_id",
          [b.issue_id, b.ten_dang_nhap],
        );
        if (r.rows.length) return c.json({ ok: true });
        // No row yet: the OS writes it once Paperclip has made the task, and Paperclip can wake the agent before that;
        // the bridge asks again for a few seconds. A row used, answered or another login's: 409, for good.
        const had = await host.pool.query("SELECT 1 FROM paperclip.asks WHERE issue_id = $1", [b.issue_id]);
        return had.rows.length ? c.json({ error: "this task's ask is used, answered or not this login's" }, 409) : c.json({ error: "no ask for this task yet" }, 404);
      });

      // A person asks an agent from a chat room (chat-ask.ts): the chat block's message route, once it has answered.
      // Its post keeps each ask's reply's message id on the ask (asks.ts), for GET /api/b/paperclip/asks.
      const ask = settings && pc && chat ? new ChatAsk(pc, settings, { ...chat, post: keepingAnswerIds(chat.post, host.pool ?? null), pool: host.pool ?? null, log }) : null;
      if (ask) app.use(CHAT_MESSAGES, askHook(ask, host));

      // One click into Paperclip: block.caddy sends this path on Paperclip's origin here, past the gate. The sso block's
      // own gate decides who it is (the same answer forward_auth gets), then the person's Paperclip session is made
      // here with the account the sync made, so nobody types a second password. Nobody the gate refuses gets one.
      app.get(ENTER_PATH, async (c: C) => {
        const page = (status: number, text: string) =>
          new Response(`<!doctype html><meta charset="utf-8"><title>Paperclip</title><p>${text}</p>`, { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
        if (!pc || !settings) return page(404, "Paperclip is not set up on this host.");
        const gate: Response = await app.request(GATE_PATH, {
          headers: { cookie: c.req.header("cookie") ?? "", "x-forwarded-method": "GET", "x-forwarded-uri": ENTER_PATH },
        });
        if (gate.status === 302) return new Response(null, { status: 302, headers: { location: gate.headers.get("location") ?? "/", "cache-control": "no-store" } });
        const who = gate.status === 200 ? decodeURIComponent(gate.headers.get(settings.gateUserHeader) ?? "") : "";
        if (!who) return page(403, "The host did not let you in to Paperclip.");
        try {
          // The box, 15 Nov: someone opening Paperclip right after a sync got Better Auth's 429, read as "no account yet".
          const r = await pc.signIn(emailOf(who, settings.emailDomain), passwordFor(settings.syncSecret, who));
          if (r.status !== 200 || !r.cookies.length) {
            log?.({ event: "paperclip.enter.refused", user: who, status: r.status });
            return page(403, "You have no Paperclip account yet: ask the CEO to run the people sync (Paperclip, Sync people).");
          }
          const headers = new Headers({ location: "/", "cache-control": "no-store" });
          for (const cookie of r.cookies) headers.append("set-cookie", cookie);
          return new Response(null, { status: 302, headers });
        } catch (e) {
          if (e instanceof PaperclipError && e.status === 429) return page(503, "Paperclip is busy signing people in: try again in a minute.");
          return page(503, "Paperclip did not answer.");
        }
      });

      // Paperclip's http adapter, by agent key.
      app.post(BRIDGE_PATH, async (c: Context) => {
        if (!pc || !settings) return c.json({ error: "Paperclip is not set up on this host" }, 404);
        let payload: unknown = null;
        try {
          payload = await c.req.json();
        } catch {
          return c.json({ error: "the request is not JSON" }, 400);
        }
        const authorization = c.req.header("authorization");
        c.header("Content-Type", "application/json; charset=UTF-8");
        return stream(c, async (body) => {
          // On hostname URLs Paperclip 2026.1106.0 needs headers within 30 s, regardless of adapter timeoutMs.
          // A JSON whitespace byte sends the 200 for a slow run. Paperclip settles the adapter on headers alone.
          const acknowledge = setTimeout(() => void body.write("\n"), 20_000);
          try {
            const out = await runBridge(pc, settings.bridge, authorization, payload, { t3, log, secret: settings.syncSecret, live, osFetch, claimWaitMs });
            await body.write(JSON.stringify({ ...out.body, code: out.status }));
          } finally {
            clearTimeout(acknowledge);
          }
        });
      });
      // A live run's MCP calls, by the run's handle alone (person.ts); a dead or made-up handle reaches nothing.
      app.all(`${RELAY_PATH}/:handle`, async (c: any) => {
        const person = settings?.bridge?.person;
        if (!person) return c.json({ error: "the bridge runs no one's tools here" }, 404);
        return relayMcp(live, person.osMcpUrl, c.req.param("handle"), c.req.raw, osFetch);
      });
      // Paperclip checks an http agent's endpoint with a HEAD request before it lets the agent work again (after a
      // budget raise, a resume or a config change). It accepts a 405 and holds the agent on a 404, so the bridge
      // answers anything but POST with a 405. Hono serves HEAD from this GET handler.
      app.get(BRIDGE_PATH, () => new Response(null, { status: 405, headers: { allow: "POST", "cache-control": "no-store" } }));
    },
  });
}

