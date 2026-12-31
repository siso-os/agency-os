// The block mounted on Hono with a fake host, as a box mounts it: bearer tokens stand in for the box's session cookie,
// "/api/*" needs a session and "/b/*" takes one when there is one. No Postgres and no network.
import type { BlockHost, BlockUser } from "@siso-blocks/host";
import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import { createAtlasBlock, tokenWindow, type AtlasBlockOptions } from "../src/server.ts";
import { BARE, HOUSE, NOW } from "./helpers.ts";

const CEO: BlockUser = { id: "1", username: "owner", name: "Owner One", roles: ["CEO"] };
const VIEWER: BlockUser = { id: "2", username: "reader", name: "Reader Two", roles: ["VIEWER"] };
const BOT: BlockUser = { id: "3", username: "bot", name: "A Bot", roles: ["BOT"] };

/** The test host's role map, as the other blocks' benches have it: CEO everything, VIEWER reads, BOT nothing. */
const can = (user: BlockUser, capability: string) =>
  user.roles.includes("CEO") || (!user.roles.includes("BOT") && capability.endsWith(".read"));

/** What the fake spend block answers: one day of tokens, so its numbers can be told from usage.json's. */
const SPEND_ANSWER = {
  data: {
    from: "2025-11-15", to: "2026-11-15", client: "Maple Street", by: "client", time_zone: "Europe/London",
    days: [{ day: "2026-11-14", client: "Maple Street", billed: true, currency: "GBP", tokens_in: "5000000", tokens_out: "0", tokens_cache_read: "0", tokens_cache_write: "0", requests: "9", value_minor: "700" }],
  },
};

type Spend = "answers" | "forbidden" | "absent";

function bench(spend: Spend = "answers", options: AtlasBlockOptions = {}) {
  const tokens = new Map([["ceo", CEO], ["viewer", VIEWER], ["bot", BOT]]);
  const app = new Hono();
  const userOf = (c: { req: { header(n: string): string | undefined } }) => tokens.get(c.req.header("authorization")?.replace(/^Bearer /, "") ?? "");
  app.use("/api/*", async (c, next) => {
    const user = userOf(c);
    if (!user) return c.json({ detail: "Not signed in" }, 401);
    c.set("user" as never, user as never);
    await next();
  });
  app.use("/b/*", async (c, next) => {
    const user = userOf(c);
    if (user) c.set("user" as never, user as never);
    await next();
  });
  const calls: Array<{ query: Record<string, string>; who: string | undefined }> = [];
  if (spend !== "absent") {
    app.get("/api/b/spend/usage", (c) => {
      calls.push({ query: c.req.query(), who: (c.get("user" as never) as BlockUser | undefined)?.username });
      return spend === "forbidden" ? c.json({ detail: "no" }, 403) : c.json(SPEND_ANSWER);
    });
  }
  app.notFound((c) => c.json({ detail: "Not found" }, 404));
  const host: BlockHost = { pool: null as never, user: (c) => (c as { get(k: string): BlockUser | undefined }).get("user") ?? null, can };
  const block = createAtlasBlock({ dir: HOUSE, env: {}, now: () => NOW, ...options });
  block.mount(app, host);
  const get = (path: string, who?: string) => app.request(`http://box${path}`, { headers: who ? { authorization: `Bearer ${who}` } : {} });
  return { app, block, calls, get };
}

describe("the block on a host", () => {
  it("names itself, keeps no database and lists its page for the host's home", () => {
    const { block } = bench();
    expect([block.id, block.migrationsDir, block.pages]).toEqual(["atlas", null, ["/b/atlas"]]);
    expect(block.settings).toMatchObject({ dir: HOUSE.replace(/\/$/, ""), hostName: "Agency OS", signInPath: "/sign-in", homePath: "/" });
  });

  it("draws the house for a signed-in reader, in the kit's shell, never inside another page's frame", async () => {
    const { get } = bench();
    const res = await get("/b/atlas", "viewer");
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(res.headers.get("content-security-policy")).toBe("frame-ancestors 'none'");
    expect(res.headers.get("x-frame-options")).toBe("DENY");
    const html = await res.text();
    expect(html).toContain("<h1>Maple Street Tiles</h1>");
    expect(html).toContain("Agency OS");
    expect(html).toContain("Reader Two");
    expect(html).toMatch(/href="\/b\/atlas\/assets\/kit\.css\?v=[0-9a-f]{10}"/);
  });

  it("sends a visitor with no session to sign in, and back here after", async () => {
    const { get } = bench();
    const res = await get("/b/atlas/run/2026-11-14");
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("/sign-in?next=%2Fb%2Fatlas%2Frun%2F2026-11-14");
  });

  it("answers a plain 403 to a visitor without atlas.read", async () => {
    const { get } = bench();
    const res = await get("/b/atlas", "bot");
    expect(res.status).toBe(403);
    const html = await res.text();
    expect(html).toContain("needs the atlas.read permission");
    expect(html).not.toContain("Delivery dates at checkout");
  });

  it("draws one day hour by hour, the newest day at /run, and a 404 page for a day that is not one", async () => {
    const { get } = bench();
    const day = await get("/b/atlas/run/2026-11-13", "ceo");
    expect(day.status).toBe(200);
    expect(await day.text()).toContain('href="/b/atlas/run/2026-11-12"');
    const run = await (await get("/b/atlas/run", "ceo")).text();
    expect(run).toContain("Card payments for samples switched to live.");
    const bad = await get("/b/atlas/run/not-a-day", "ceo");
    expect(bad.status).toBe(404);
    expect(await bad.text()).toContain("No such day");
  });

  it("serves the page's files by name with their hash, and nothing else", async () => {
    const { get } = bench();
    const css = await get("/b/atlas/assets/atlas.css");
    expect(css.status).toBe(200);
    expect(css.headers.get("content-type")).toBe("text/css; charset=utf-8");
    expect(css.headers.get("x-content-type-options")).toBe("nosniff");
    expect(await css.text()).toContain(".r-hour");
    expect((await get("/b/atlas/assets/kit.js")).status).toBe(200);
    // What a client's browser gets holds no name or mark of ours, whoever forgot to set one.
    for (const path of ["/b/atlas", "/b/atlas/assets/kit.css", "/b/atlas/assets/kit.js", "/b/atlas/assets/atlas.css"]) expect(await (await get(path)).text(), path).not.toMatch(/s[i]so|\blion\b|i-lion/i);
    expect((await get("/b/atlas/assets/..%2Fpackage.json")).status).toBe(404);
    expect((await get("/b/atlas/assets/server.ts")).status).toBe(404);
  });
});

describe("the API", () => {
  it("answers 401 with no session and 403 without atlas.read, on every route", async () => {
    const { get } = bench();
    for (const path of ["/api/b/atlas/goals", "/api/b/atlas/days", "/api/b/atlas/day?day=2026-11-14"]) {
      expect((await get(path)).status).toBe(401);
      const res = await get(path, "bot");
      expect(res.status).toBe(403);
      expect(await res.json()).toMatchObject({ error: { code: "FORBIDDEN" } });
    }
  });

  it("goals: the tree as GOALS.md says it, with its counts", async () => {
    const { get } = bench();
    const res = await get("/api/b/atlas/goals", "viewer");
    expect(res.status).toBe(200);
    const { data } = (await res.json()) as { data: any };
    expect([data.name, data.time_zone, data.folder, data.file]).toEqual(["Maple Street Tiles", "Europe/London", "ok", { state: "ok" }]);
    expect(data.counts).toEqual({ done: 2, doing: 2, todo: 2, you: 1, none: 1, total: 8, subsYou: 1 });
    expect(data.tree.projects.map((p: any) => p.name)).toEqual(["Shop", "Orders and stock"]);
  });

  it("days: each day's records by kind and its tokens, with what was left out counted", async () => {
    const { get } = bench();
    const { data } = (await (await get("/api/b/atlas/days", "viewer")).json()) as { data: any };
    expect([data.today, data.newest, data.rows, data.left_out, data.duplicates]).toEqual(["2026-11-15", "2026-11-14", 42, 3, 1]);
    expect(data.tokens).toEqual({ state: "ok", source: "spend" });
    expect(data.days.map((d: any) => [d.day, d.counts.rows, d.tokens?.tokens ?? null])).toEqual([
      ["2026-11-14", 17, "5000000"], ["2026-11-13", 14, null], ["2026-11-12", 11, null],
    ]);
  });

  it("day: that day's rows, its neighbours, its tokens, and every row left out with its reason", async () => {
    const { get } = bench();
    const { data } = (await (await get("/api/b/atlas/day?day=2026-11-14", "viewer")).json()) as { data: any };
    expect([data.day, data.prev, data.next, data.owners]).toEqual(["2026-11-14", "2026-11-13", "2026-11-15", 2]);
    expect(data.counts).toEqual({ merged: 3, landed: 7, said: 3, report: 4, rows: 17 });
    expect(data.rows).toHaveLength(17);
    expect(data.rows.every((r: any) => r.day === "2026-11-14")).toBe(true);
    expect(data.tokens).toMatchObject({ state: "ok", source: "spend", day: { tokens: "5000000", billed: [{ currency: "GBP", minor: "700" }] } });
    expect(data.left_out.map((l: any) => l.reason)).toEqual(["no_day", "unknown_kind", "no_text"]);
  });

  it("day: 422 for a day that is not a day", async () => {
    const { get } = bench();
    for (const q of ["", "?day=", "?day=2026-02-30", "?day=14-11-2026", "?day=1999-12-31"]) {
      const res = await get(`/api/b/atlas/day${q}`, "ceo");
      expect(res.status).toBe(422);
      expect(await res.json()).toMatchObject({ error: { code: "INVALID_REQUEST" } });
    }
  });
});

describe("tokens", () => {
  it("are asked of the spend block with the visitor's own session, for the house's client and the year to today", async () => {
    const { get, calls } = bench();
    await get("/b/atlas", "viewer");
    expect(calls).toEqual([{ query: { from: "2025-11-15", to: "2026-11-15", client: "Maple Street" }, who: "reader" }]);
    await get("/api/b/atlas/day?day=2020-01-01", "ceo");
    expect(calls[1]).toEqual({ query: { from: "2020-01-01", to: "2020-01-01", client: "Maple Street" }, who: "owner" });
    expect(tokenWindow("2026-11-15")).toEqual({ from: "2025-11-15", to: "2026-11-15" });
  });

  it("leave out the client when the house names none", async () => {
    const { get, calls } = bench("answers", { dir: BARE });
    await get("/api/b/atlas/days", "ceo");
    expect(calls[0]!.query).toEqual({ from: "2025-11-15", to: "2026-11-15" });
  });

  it("are not asked for when the house's folder cannot be read", async () => {
    const { get, calls } = bench("answers", { dir: null });
    const { data } = (await (await get("/api/b/atlas/days", "ceo")).json()) as { data: any };
    expect([data.folder, data.tokens, data.days, calls]).toEqual(["unset", { state: "none" }, [], []]);
  });

  it("are drawn from the spend block's answer when it gives one", async () => {
    const { get } = bench();
    const html = await (await get("/b/atlas/run/2026-11-14", "ceo")).text();
    expect(html).toContain("<b>5.0M</b><span>tokens on the day</span>");
    expect(html).toContain("<b>£7</b><span>billed</span>");
  });

  it("fall back to usage.json when the box has no spend block (404)", async () => {
    const { get } = bench("absent");
    const { data } = (await (await get("/api/b/atlas/day?day=2026-11-14", "ceo")).json()) as { data: any };
    expect(data.tokens).toMatchObject({ state: "ok", source: "file", day: { billed: [{ currency: "EUR", minor: "40" }] } });
    const html = await (await get("/b/atlas/run/2026-11-14", "ceo")).text();
    expect(html).toContain("<b>€0.40</b><span>billed</span>");
  });

  it("are not read when spend answers anything else, and the page says so with the status", async () => {
    const { get } = bench("forbidden");
    const { data } = (await (await get("/api/b/atlas/days", "viewer")).json()) as { data: any };
    expect(data.tokens).toEqual({ state: "not_read", status: 403, why: "The spend block answered 403" });
    const html = await (await get("/b/atlas", "viewer")).text();
    expect(html).toContain("<b>Tokens not read.</b> The spend block answered 403.");
    expect(html).not.toContain("€0.40");
  });
});
