// The block on a real Postgres: commitments post their own charges once each, rates fill or say "no rate yet",
// imports preview without writing and commit all or nothing, billed usage reaches Spent and plan tokens never do,
// and the export is the accountant's CSV. Each describe gets its own database.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { ADMIN, BOT, READER, SEAT, STAFF, bench, body, counts, fakeFx, readFixture, type Bench } from "./helpers.ts";
import { EXPORT_HEADER } from "../src/store.ts";
import { readCsv } from "../src/csv.ts";

const wipe = async (b: Bench) => {
  await b.db.pool.query("TRUNCATE spend.charge, spend.commitment, spend.usage_day, spend.fx_rate, spend.waste_hour, spend.waste_read, spend.seat_limit, spend.audit RESTART IDENTITY CASCADE");
  b.clock.now = new Date("2026-11-14T10:00:00Z");
  b.fx.rates = new Map([["USD", "0.75"]]);
  b.fx.fail = null;
  b.fx.lag = new Map();
  b.fx.calls.length = 0;
  b.fx.unquoted.clear();
  b.fx.delayMs = 0;
  b.block.store!.fxError = null;
  b.block.store!.noRate.clear();
};

describe("spend block", () => {
  let b: Bench;
  beforeAll(async () => {
    b = await bench();
  });
  afterAll(async () => {
    await b?.close();
  });
  beforeEach(async () => {
    await wipe(b);
  });

  describe("who may do what", () => {
    it("/me says who and what they may do; no session is 401", async () => {
      const me = await b.as(ADMIN).data(b.as(ADMIN).get("/me"));
      expect(me).toMatchObject({ id: "1", name: "Owner One", can: { read: true, write: true, manage: true }, today: "2026-11-14", time_zone: "UTC" });
      expect((await b.as(READER).data(b.as(READER).get("/me"))).can).toEqual({ read: true, write: false, manage: false });
      expect((await b.as(null).get("/me")).status).toBe(401);
    });
    it("a reader cannot add or end a cost; staff cannot import", async () => {
      const r = await b.as(READER).post("/commitments", SEAT);
      expect(r.status).toBe(403);
      expect((await body(r)).error?.code).toBe("FORBIDDEN");
      const created = await b.as(STAFF).data(b.as(STAFF).post("/commitments", SEAT));
      expect((await b.as(READER).post(`/commitments/${created.id}/end`, {})).status).toBe(403);
      expect((await b.as(READER).patch(`/commitments/${created.id}`, { note: "x" })).status).toBe(403);
      expect((await b.as(STAFF).post("/import", { object: "charge", rows: [] })).status).toBe(403);
      expect((await b.as(READER).get("/export?m=2026-11")).status).toBe(200);
    });
  });

  describe("commitments post their charges", () => {
    it("a seat entered on 14 Nov, anchor day 3, started 3 Nov, shows its 3 Nov charge in pounds", async () => {
      const api = b.as(STAFF);
      const res = await api.post("/commitments", SEAT);
      expect(res.status).toBe(201);
      const c = (await body(res)).data;
      expect(c).toMatchObject({ vendor: "Example AI", amount_minor: "20000", currency: "USD", source: "hand", state: "active", client: "" });
      const m = await api.data(api.get("/month"));
      expect(m.month).toBe("2026-11");
      expect(m.spent).toMatchObject({ gbp_minor: "15000", charges: 1, no_rate: 0 });
      const item = m.groups[0].items[0];
      expect(item.charges).toHaveLength(1);
      expect(item.charges[0]).toMatchObject({ charged_on: "2026-11-03", source: "commitment", source_id: `commitment:${c.id}:2026-11-03`, gbp_minor: "15000", fx_rate: "0.75", fx_date: "2026-11-03", fx_source: "fx.test" });
      expect(item.commitment.next_on).toBe("2026-12-03");
      expect(m.next_renewal).toMatchObject({ on: "2026-12-03", vendor: "Example AI", minor: "20000", currency: "USD" });
      expect(m.plans).toMatchObject({ monthly_gbp_minor: "15000", active: 1 });
      expect(m.changes.added).toEqual([{ vendor: "Example AI", item: "Team seat", on: "2026-11-03", state: "active" }]);
      const audit = await b.block.store!.auditTail();
      expect(audit.map((a) => `${a.actor}:${a.action}:${a.object}`)).toEqual(["spend:post:charge", "Staff Two:create:commitment"]);
    });
    it("posting again is a no-op; a new renewal day posts exactly one more", async () => {
      await b.as(STAFF).data(b.as(STAFF).post("/commitments", SEAT));
      const store = b.block.store!;
      expect(await store.post()).toEqual({ added: 0, changed: 0, removed: 0, ended: 0 });
      expect(await store.post()).toEqual({ added: 0, changed: 0, removed: 0, ended: 0 });
      b.clock.now = new Date("2026-12-03T00:30:00Z");
      expect(await store.post()).toMatchObject({ added: 1 });
      expect(await store.post()).toMatchObject({ added: 0 });
      // twelve hourly runs at once still leave one charge per day
      await Promise.all(Array.from({ length: 12 }, () => store.settle()));
      const n = (await b.db.pool.query("SELECT charged_on::text AS d, count(*)::int AS n FROM spend.charge GROUP BY 1 ORDER BY 1")).rows;
      expect(n).toEqual([{ d: "2026-11-03", n: 1 }, { d: "2026-12-03", n: 1 }]);
    });
    it("a trial posts nothing until it turns active; the glance names it", async () => {
      const api = b.as(STAFF);
      const t = await api.data(api.post("/commitments", { ...SEAT, vendor: "Sample Labs", item: "Pro seat", amount: "20", started_on: "2026-11-10", anchor_on: "2026-11-10", state: "trial" }));
      let m = await api.data(api.get("/month"));
      expect(m.spent.charges).toBe(0);
      expect(m.plans.trials).toEqual([{ vendor: "Sample Labs", item: "Pro seat", minor: "2000", currency: "USD", period: "month" }]);
      await api.data(api.patch(`/commitments/${t.id}`, { state: "active" }));
      m = await api.data(api.get("/month"));
      expect(m.spent).toMatchObject({ charges: 1, gbp_minor: "1500" });
    });
    it("a changed price rewrites its charges and asks for their rate again", async () => {
      const api = b.as(STAFF);
      const c = await api.data(api.post("/commitments", SEAT));
      await api.data(api.patch(`/commitments/${c.id}`, { amount: "100.00" }));
      const m = await api.data(api.get("/month"));
      expect(m.spent).toMatchObject({ gbp_minor: "7500", charges: 1 });
      expect((await b.block.store!.auditTail(1))[0]).toMatchObject({ actor: "spend", action: "post", object: "charge" });
    });
    it("ending: a day ahead is cancelling (no charge after it), today or past is ended; twice is 409", async () => {
      const api = b.as(STAFF);
      const c = await api.data(api.post("/commitments", SEAT));
      const later = await api.data(api.post(`/commitments/${c.id}/end`, { ended_on: "2026-12-03" }));
      expect(later).toMatchObject({ state: "cancelling", ended_on: "2026-12-03" });
      let m = await api.data(api.get("/month"));
      expect(m.changes.ended).toEqual([]);
      expect(m.next_renewal).toBeNull();
      // the end day comes: it ends by itself and the 3 Dec renewal is never charged
      b.clock.now = new Date("2026-12-05T09:00:00Z");
      await b.block.store!.settle();
      expect((await api.data(api.get("/commitments")))[0]).toMatchObject({ state: "ended" });
      m = await api.data(api.get("/month?m=2026-12"));
      expect(m.spent.charges).toBe(0);
      expect(m.changes.ended).toEqual([{ vendor: "Example AI", item: "Team seat", on: "2026-12-03", state: "ended" }]);
      const again = await api.post(`/commitments/${c.id}/end`, {});
      expect(again.status).toBe(409);
      expect((await body(again)).error?.code).toBe("SPEND_ALREADY_ENDED");
    });
    it("refuses a bad cost with its reasons, and a missing one with 404", async () => {
      const api = b.as(STAFF);
      const r = await api.post("/commitments", { ...SEAT, amount: "12.345", started_on: "soon" });
      expect(r.status).toBe(422);
      expect((await body(r)).error?.message).toMatch(/not an amount in USD.*not a date|not a date.*not an amount/s);
      expect((await api.patch("/commitments/999", { note: "x" })).status).toBe(404);
      expect((await api.patch("/commitments/abc", { note: "x" })).status).toBe(404);
      expect((await api.req("POST", "/commitments", "not json")).status).toBe(422);
      expect((await api.get("/month?m=2026-13")).status).toBe(422);
    });
  });

  describe("rates", () => {
    it("with no rate the charge says so: pounds are null on the page and in the export", async () => {
      const api = b.as(STAFF);
      await api.data(api.post("/commitments", { ...SEAT, currency: "EUR", amount: "50" }));
      const m = await api.data(api.get("/month"));
      expect(m.spent).toMatchObject({ gbp_minor: "0", charges: 1, no_rate: 1, no_rate_original: [{ currency: "EUR", minor: "5000" }] });
      const csv = await (await api.get("/export?m=2026-11")).text();
      const [, row] = readCsv(csv);
      const at = (name: string) => row![EXPORT_HEADER.indexOf(name)];
      expect([at("amount_gbp"), at("amount"), at("currency"), at("fx_rate"), at("fx_date"), at("fx_source")]).toEqual(["", "50.00", "EUR", "", "", "no rate yet"]);
      // the source learns EUR: an empty answer for a fixed day is not asked again that day, so the run a day on fills it
      b.fx.rates.set("EUR", "0.86");
      await b.block.store!.settle();
      expect((await api.data(api.get("/month"))).spent.no_rate).toBe(1);
      b.clock.now = new Date("2026-11-15T11:00:00Z");
      await b.block.store!.settle();
      expect((await api.data(api.get("/month"))).spent).toMatchObject({ gbp_minor: "4300", no_rate: 0 });
    });
    it("a failing source never fails the write; the page is told, and the next success clears it", async () => {
      const api = b.as(STAFF);
      b.fx.fail = new Error("the FX source answered 503");
      const res = await api.post("/commitments", SEAT);
      expect(res.status).toBe(201);
      let m = await api.data(api.get("/month"));
      expect(m.spent.no_rate).toBe(1);
      expect(m.fx.error).toMatch(/503/);
      b.fx.fail = null;
      await b.block.store!.settle();
      m = await api.data(api.get("/month"));
      expect(m.fx.error).toBeNull();
      expect(m.spent.gbp_minor).toBe("15000");
    });
    it("today's charge waits for today's rate; a weekend takes Friday's; rates are cached", async () => {
      const store = b.block.store!;
      b.fx.lag.set("2026-11-14", "2026-11-13");
      expect(await store.rateFor("2026-11-14", "USD")).toBeNull();
      expect((await b.db.pool.query("SELECT count(*)::int AS n FROM spend.fx_rate")).rows[0].n).toBe(0);
      b.fx.lag.set("2026-11-08", "2026-11-06");
      expect(await store.rateFor("2026-11-08", "USD")).toEqual({ rate: "0.75", on: "2026-11-06", source: "fx.test" });
      const calls = b.fx.calls.length;
      expect(await store.rateFor("2026-11-08", "USD")).toEqual({ rate: "0.75", on: "2026-11-06", source: "fx.test" });
      expect(b.fx.calls.length).toBe(calls);
      expect(await store.rateFor("2026-11-20", "USD")).toBeNull();
    });
    it("a currency the source does not quote is asked once a day, not on every run, and the month names it", async () => {
      const api = b.as(STAFF);
      b.fx.unquoted.add("VND");
      await api.data(api.post("/commitments", { ...SEAT, currency: "VND", amount: "500000" }));
      const asked = () => b.fx.calls.filter(([, c]) => c === "VND").length;
      expect(asked()).toBe(1);
      await b.block.store!.settle();
      await b.block.store!.settle();
      expect(asked()).toBe(1);
      const m = await api.data(api.get("/month"));
      expect(m.spent).toMatchObject({ no_rate: 1, no_rate_original: [{ currency: "VND", minor: "500000" }] });
      expect(m.fx.unquoted).toEqual(["VND"]);
      expect((await api.data(api.get("/me"))).fx.unquoted).toEqual(["VND"]);
      expect(await (await b.page(STAFF)).text()).toContain("The ECB does not quote VND");
      b.clock.now = new Date("2026-11-15T11:00:00Z");
      await b.block.store!.settle();
      expect(asked()).toBe(2);
    });
    it("an empty answer for one currency leaves only its charges waiting; the others fill", async () => {
      const api = b.as(STAFF);
      await api.data(api.post("/commitments", { ...SEAT, currency: "EUR", amount: "50" }));
      await api.data(api.post("/commitments", { ...SEAT, item: "Second seat" }));
      const m = await api.data(api.get("/month"));
      expect(m.spent).toMatchObject({ gbp_minor: "15000", charges: 2, no_rate: 1 });
      expect(m.fx.error).toBeNull();
    });
    it("a write waits seconds at most for a slow source; the hourly run fills the rest", async () => {
      const api = b.as(STAFF);
      b.fx.rates.set("EUR", "0.86");
      b.fx.fail = new Error("down");
      await api.data(api.post("/commitments", SEAT));
      await api.data(api.post("/commitments", { ...SEAT, currency: "EUR", amount: "50" }));
      b.fx.fail = null;
      b.block.store!.fxError = null;
      b.fx.delayMs = 40;
      // A busy box: every database call takes 20 ms, more than the whole budget. The budget is the source's time, so
      // the run still asks once (v0.1.11 on the Mini: the reads used the 10 ms up and nothing was asked).
      const pool = b.block.store!.pool;
      const query = pool.query;
      pool.query = (async (...args: unknown[]) => {
        await new Promise((done) => setTimeout(done, 20));
        return (query as (...a: unknown[]) => unknown).apply(pool, args);
      }) as typeof pool.query;
      const quick = await b.block.store!.fillFx({ budgetMs: 10 }).finally(() => {
        pool.query = query;
      });
      expect(quick.filled).toBe(1);
      expect(quick.waiting).toBeGreaterThan(0);
      const rest = await b.block.store!.fillFx();
      expect(rest).toMatchObject({ waiting: 0 });
      expect((await api.data(api.get("/month"))).spent).toMatchObject({ gbp_minor: String(15000 + 4300), no_rate: 0 });
    });
  });

  describe("imports", () => {
    it("a preview says new/same/changed/errors per row and writes nothing", async () => {
      const before = await counts(b.db.pool);
      const r = await b.as(ADMIN).data(b.as(ADMIN).post("/import", { object: "charge", text: readFixture("charges.csv") }));
      expect(r).toMatchObject({ object: "charge", commit: false, committed: false, counts: { new: 3, same: 0, changed: 0, error: 0 } });
      expect(r.rows.map((l: { status: string }) => l.status)).toEqual(["new", "new", "new"]);
      expect(await counts(b.db.pool)).toEqual(before);
    });
    it("a commit writes all, is audited, and committing the same file again changes nothing", async () => {
      const api = b.as(ADMIN);
      const one = await api.data(api.post("/import", { object: "charge", text: readFixture("charges.csv"), commit: true }));
      expect(one).toMatchObject({ committed: true, counts: { new: 3 } });
      const after = await counts(b.db.pool);
      expect(after.charge).toBe(3);
      const imports = (await b.db.pool.query("SELECT count(*)::int AS n FROM spend.audit WHERE action = 'import' AND actor = 'Owner One'")).rows[0].n;
      expect(imports).toBe(3);
      const two = await api.data(api.post("/import", { object: "charge", text: readFixture("charges.csv"), commit: true }));
      expect(two.counts).toEqual({ new: 0, same: 3, changed: 0, error: 0 });
      expect(await counts(b.db.pool)).toEqual(after);
      // a changed note is "changed", and keeps the pounds it already had
      const edited = readFixture("charges.csv").replace(",,last month", ',,"last month, paid"');
      const three = await api.data(api.post("/import", { object: "charge", text: edited }));
      expect(three.counts).toEqual({ new: 0, same: 2, changed: 1, error: 0 });
      expect(three.rows[2].changes).toEqual([{ field: "note", from: "last month", to: "last month, paid" }]);
    });
    it("one bad row refuses the whole commit, with the preview, and writes nothing", async () => {
      const before = await counts(b.db.pool);
      const text = readFixture("charges.csv") + "2026-11-31,Bad Co,thing,other,1.00,USD,,\n";
      const res = await b.as(ADMIN).post("/import", { object: "charge", text, commit: true });
      expect(res.status).toBe(422);
      const out = await body(res);
      expect(out.error?.code).toBe("SPEND_IMPORT_REFUSED");
      expect((out as { data?: any }).data.counts).toEqual({ new: 3, same: 0, changed: 0, error: 1 });
      expect(await counts(b.db.pool)).toEqual(before);
      const dup = await b.as(ADMIN).data(b.as(ADMIN).post("/import", { object: "charge", text: readFixture("charges.csv") + readFixture("charges.csv").split("\n").slice(1).join("\n") }));
      expect(dup.counts.error).toBe(3);
      expect(dup.rows[3].errors[0]).toMatch(/already row 1/);
    });
    it("refuses the block's own sources, an unknown object, a file that is not one", async () => {
      const api = b.as(ADMIN);
      const own = await api.data(api.post("/import", { object: "charge", rows: [{ date: "2026-11-01", vendor: "x", item: "y", amount: "1", currency: "USD", source: "commitment" }] }));
      expect(own.rows[0].errors[0]).toMatch(/block's own/);
      expect((await api.post("/import", { object: "invoice", rows: [] })).status).toBe(422);
      expect((await api.post("/import", { object: "charge", text: "[1," })).status).toBe(422);
      expect((await api.post("/import", { object: "charge" })).status).toBe(422);
    });
    it("bifrost: real API money, so billed: it reaches Spent as one charge per key and month", async () => {
      const api = b.as(ADMIN);
      const r = await api.data(api.post("/import", { object: "bifrost", text: readFixture("bifrost-logs.json"), commit: true }));
      expect(r).toMatchObject({ object: "usage_day", read: 5, skipped: 1, counts: { new: 3 } });
      const m = await api.data(api.get("/month"));
      const api_charges = m.groups.find((g: { kind: string }) => g.kind === "api");
      expect(api_charges.items.map((i: any) => [i.vendor, i.item, i.original])).toEqual([
        ["anthropic", "provider-key-b", [{ currency: "USD", minor: "150" }]],
        ["openai", "team-alpha", [{ currency: "USD", minor: "2" }]],
      ]);
      expect(m.spent.gbp_minor).toBe(String(113 + 2)); // 150 × 0.75 = 112.5 → 113; 2 × 0.75 = 1.5 → 2
      expect(m.usage.billed).toHaveLength(2); // a key and model's days add up in the month
      expect(m.usage.sources.find((s: { source: string }) => s.source === "bifrost")).toMatchObject({ month_rows: 3, last_day: "2026-11-05" });
      // the same log again: nothing changes, nothing posts twice
      const again = await api.data(api.post("/import", { object: "bifrost", text: readFixture("bifrost-logs.json"), commit: true }));
      expect(again.counts).toMatchObject({ new: 0, same: 3 });
      expect((await counts(b.db.pool)).charge).toBe(2);
      const empty = await api.data(api.post("/import", { object: "bifrost", text: readFixture("bifrost-empty.json") }));
      expect(empty).toMatchObject({ read: 0, notes: ["Bifrost: no requests in this file"], counts: { new: 0 } });
    });
    it("a file that holds part of a day never lowers the ledger's day; a fuller one raises it", async () => {
      const api = b.as(ADMIN);
      await api.data(api.post("/import", { object: "token-ledger", text: readFixture("token-ledger-rows.json"), commit: true }));
      const part = [{ day: "2026-11-03", login: "seat-one@example.com", model: "claude-test", tokens_in: 1000, tokens_out: 300, cache_read: 0, cache_write: 0, usd: 0.04, calls: 1 }];
      const r = await api.data(api.post("/import", { object: "token-ledger", rows: part, commit: true }));
      expect(r.counts).toMatchObject({ same: 1, changed: 0 });
      expect(r.rows[0].note).toMatch(/kept the ledger's .*tokens in.* for 2026-11-03/);
      const day = async () => (await b.db.pool.query("SELECT tokens_in::text, value_minor::text FROM spend.usage_day WHERE day = '2026-11-03' AND model = 'claude-test'")).rows[0];
      expect(await day()).toEqual({ tokens_in: "120000", value_minor: "422" });
      const fuller = [{ ...part[0], tokens_in: 130000, tokens_out: 31000, cache_read: 900000, cache_write: 40000, usd: 4.5, calls: 44 }];
      const up = await api.data(api.post("/import", { object: "token-ledger", rows: fuller, commit: true }));
      expect(up.counts).toMatchObject({ changed: 1 });
      expect(await day()).toEqual({ tokens_in: "130000", value_minor: "450" });
    });
    it("a cancelled row read again a month later keeps the end day it was first given", async () => {
      const api = b.as(ADMIN);
      const rows = [{ vendor: "Example AI", item: "Team seat", period: "month", amount: "200.00", currency: "USD", started_on: "2026-10-03", renews_on: "2026-10-03", state: "cancelled" }];
      await api.data(api.post("/import", { object: "commitment", rows, commit: true }));
      expect((await api.data(api.get("/commitments")))[0]).toMatchObject({ state: "cancelling", ended_on: "2026-12-03" });
      b.clock.now = new Date("2026-12-05T09:00:00Z");
      const again = await api.data(api.post("/import", { object: "commitment", rows, commit: true }));
      expect(again.counts).toMatchObject({ same: 1, changed: 0 });
      expect((await api.data(api.get("/commitments")))[0]).toMatchObject({ state: "ended", ended_on: "2026-12-03" });
      expect((await api.data(api.get("/month?m=2026-12"))).spent.charges).toBe(0);
    });
    it("token-ledger: plan-seat tokens are worth list price and are never in Spent", async () => {
      const api = b.as(ADMIN);
      await api.data(api.post("/commitments", { ...SEAT, usage_key: "seat-one@example.com" }));
      const r = await api.data(api.post("/import", { object: "token-ledger", text: readFixture("token-ledger-rows.json"), commit: true }));
      expect(r.counts).toMatchObject({ new: 3, error: 0 });
      const m = await api.data(api.get("/month"));
      expect(m.spent).toMatchObject({ gbp_minor: "15000", charges: 1 });
      expect(m.usage.plan_worth).toEqual([{ currency: "USD", minor: String(422 + 1 + 188) }]);
      const seat = m.groups[0].items[0];
      expect(seat.worth).toMatchObject({ currency: "USD", minor: "423", times: 0.021 });
      expect((await b.db.pool.query("SELECT count(*)::int AS n FROM spend.charge WHERE source = 'usage'")).rows[0].n).toBe(0);
    });
    it("commitments.csv: seats with their renewal dates; Plans each month counts the active ones", async () => {
      const api = b.as(ADMIN);
      const r = await api.data(api.post("/import", { object: "commitment", text: readFixture("commitments.csv"), commit: true }));
      expect(r.counts).toMatchObject({ new: 3, error: 0 });
      const m = await api.data(api.get("/month"));
      // Example AI 3 Nov ($200 → £150) and Northwind's 1 Sep, 1 Oct, 1 Nov (£6.50 each; only November's is this month)
      expect(m.spent).toMatchObject({ gbp_minor: String(15000 + 650), charges: 2 });
      expect(m.plans).toMatchObject({ monthly_gbp_minor: String(15000 + 650), active: 2 });
      expect(m.plans.trials).toHaveLength(1);
      expect(m.by_kind).toEqual([{ kind: "plan", label: "Plans", series: 1, gbp_minor: "15650", no_rate: 0 }]);
      expect((await api.data(api.get("/month?m=2026-09"))).spent.gbp_minor).toBe("650");
    });
  });

  describe("token-ledger rows carry their client", () => {
    const ledgerRows = (client?: string) => (JSON.parse(readFixture("token-ledger-rows.json")) as Array<Record<string, unknown>>).map((r) => (client === undefined ? r : { ...r, client }));
    const ledger = async () => (await b.db.pool.query(
      `SELECT id::text, client, source_id, tokens_in::text, tokens_out::text, tokens_cache_read::text, tokens_cache_write::text, requests, value_minor::text
         FROM spend.usage_day ORDER BY id`)).rows;
    it("a row names its client; the source_id stays day|login|provider|model", async () => {
      const api = b.as(ADMIN);
      const r = await api.data(api.post("/import", { object: "token-ledger", rows: ledgerRows("Studio"), commit: true }));
      expect(r.counts).toMatchObject({ new: 3, error: 0 });
      const rows = await ledger();
      expect(rows.map((x) => x.client)).toEqual(["Studio", "Studio", "Studio"]);
      expect(rows[0]!.source_id).toBe("2026-11-03|seat-one@example.com|anthropic|claude-test");
    });
    it("naming the client of rows already held relabels them in place: no new row, the same tokens and value", async () => {
      const api = b.as(ADMIN);
      await api.data(api.post("/import", { object: "token-ledger", rows: ledgerRows(), commit: true }));
      const before = await ledger();
      expect(before.map((x) => x.client)).toEqual(["", "", ""]);
      const r = await api.data(api.post("/import", { object: "token-ledger", rows: ledgerRows("Studio"), commit: true }));
      expect(r.counts).toEqual({ new: 0, same: 0, changed: 3, error: 0 });
      expect(r.rows.map((l: { changes: unknown }) => l.changes)).toEqual(Array(3).fill([{ field: "client", from: "", to: "Studio" }]));
      const after = await ledger();
      expect(after).toEqual(before.map((x) => ({ ...x, client: "Studio" })));
      const audit = await b.db.pool.query("SELECT object_id, before->>'client' AS was, after->>'client' AS now FROM spend.audit WHERE action = 'import' ORDER BY id DESC LIMIT 3");
      expect(audit.rows.map((a) => [a.was, a.now])).toEqual(Array(3).fill(["", "Studio"]));
      expect(new Set(audit.rows.map((a) => a.object_id))).toEqual(new Set(before.map((x) => x.id)));
      const again = await api.data(api.post("/import", { object: "token-ledger", rows: ledgerRows("Studio"), commit: true }));
      expect(again.counts).toEqual({ new: 0, same: 3, changed: 0, error: 0 });
    });
    it("a file that names no client (ledger.py --rows as it is) keeps the client the ledger holds", async () => {
      const api = b.as(ADMIN);
      await api.data(api.post("/import", { object: "token-ledger", rows: ledgerRows("Studio"), commit: true }));
      const again = await api.data(api.post("/import", { object: "token-ledger", text: readFixture("token-ledger-rows.json"), commit: true }));
      expect(again.counts).toEqual({ new: 0, same: 3, changed: 0, error: 0 });
      const fuller = [{ day: "2026-11-03", login: "seat-one@example.com", model: "claude-test", tokens_in: 130000, tokens_out: 31000, cache_read: 900000, cache_write: 40000, usd: 4.5, calls: 44 }];
      const up = await api.data(api.post("/import", { object: "token-ledger", rows: fuller, commit: true }));
      expect(up.rows[0].changes.map((c: { field: string }) => c.field)).toEqual(["tokens_in", "tokens_out", "requests", "value_minor"]);
      expect((await ledger()).map((x) => x.client)).toEqual(["Studio", "Studio", "Studio"]);
      expect((await ledger())[0]).toMatchObject({ tokens_in: "130000", value_minor: "450" });
    });
    it("a day is never lowered, but a file holding less of it still moves its client", async () => {
      const api = b.as(ADMIN);
      await api.data(api.post("/import", { object: "token-ledger", rows: ledgerRows(), commit: true }));
      const part = [{ day: "2026-11-03", login: "seat-one@example.com", model: "claude-test", tokens_in: 1000, tokens_out: 300, usd: 0.04, calls: 1, client: "Studio" }];
      const r = await api.data(api.post("/import", { object: "token-ledger", rows: part, commit: true }));
      expect(r.counts).toMatchObject({ changed: 1, same: 0 });
      expect(r.rows[0]).toMatchObject({ status: "changed", changes: [{ field: "client", from: "", to: "Studio" }] });
      expect(r.rows[0].note).toMatch(/kept the ledger's .*tokens in.* for 2026-11-03 .*took its client/);
      expect((await ledger())[0]).toMatchObject({ client: "Studio", tokens_in: "120000", tokens_out: "30000", requests: 42, value_minor: "422" });
      const same = await api.data(api.post("/import", { object: "token-ledger", rows: part, commit: true }));
      expect(same.counts).toMatchObject({ same: 1, changed: 0 });
    });
  });

  describe("usage per day and client", () => {
    const seed = async () => {
      const api = b.as(ADMIN);
      const rows = [
        ...(JSON.parse(readFixture("token-ledger-rows.json")) as Array<Record<string, unknown>>).map((r) => ({ ...r, client: "Alpha" })),
        { day: "2026-10-31", login: "seat-one@example.com", model: "claude-test", tokens_in: 7, usd: 0.99, calls: 1, client: "Alpha" },
      ];
      await api.data(api.post("/import", { object: "token-ledger", rows, commit: true }));
      await api.data(api.post("/import", { object: "usage_day", commit: true, rows: [
        { source: "gateway-test", day: "2026-11-04", key: "gw-key", provider: "openai", model: "gpt-test", tokens_in: 1000, tokens_out: 500, requests: 2, value_minor: 37, currency: "USD", billed: true, client: "Beta Co" },
      ] }));
      return api;
    };
    const alphaNov3 = { day: "2026-11-03", client: "Alpha", billed: false, currency: "USD", tokens_in: "125000", tokens_out: "31000", tokens_cache_read: "900000", tokens_cache_write: "40000", requests: "45", value_minor: "423" };
    const alphaNov4 = { day: "2026-11-04", client: "Alpha", billed: false, currency: "USD", tokens_in: "64000", tokens_out: "8000", tokens_cache_read: "250000", tokens_cache_write: "12000", requests: "17", value_minor: "188" };
    const betaNov4 = { day: "2026-11-04", client: "Beta Co", billed: true, currency: "USD", tokens_in: "1000", tokens_out: "500", tokens_cache_read: "0", tokens_cache_write: "0", requests: "2", value_minor: "37" };
    it("answers days per client, billed apart, with totals over the range", async () => {
      const api = await seed();
      const u = await api.data(api.get("/usage?from=2026-11-01&to=2026-11-30"));
      expect(u).toEqual({
        from: "2026-11-01", to: "2026-11-30", client: null, by: "day", time_zone: "UTC",
        days: [alphaNov3, alphaNov4, betaNov4],
        totals: [
          { client: "Alpha", billed: false, currency: "USD", days: 2, tokens_in: "189000", tokens_out: "39000", tokens_cache_read: "1150000", tokens_cache_write: "52000", requests: "62", value_minor: "611" },
          { client: "Beta Co", billed: true, currency: "USD", days: 1, tokens_in: "1000", tokens_out: "500", tokens_cache_read: "0", tokens_cache_write: "0", requests: "2", value_minor: "37" },
        ],
      });
    });
    it("defaults to this month so far; a range holds both its ends", async () => {
      const api = await seed();
      const now = await api.data(api.get("/usage"));
      expect([now.from, now.to, now.days.length]).toEqual(["2026-11-01", "2026-11-14", 3]);
      const oct = await api.data(api.get("/usage?from=2026-10-31&to=2026-10-31"));
      expect(oct.days).toEqual([{ day: "2026-10-31", client: "Alpha", billed: false, currency: "USD", tokens_in: "7", tokens_out: "0", tokens_cache_read: "0", tokens_cache_write: "0", requests: "1", value_minor: "99" }]);
      const one = await api.data(api.get("/usage?from=2026-11-04&to=2026-11-04"));
      expect(one.days).toEqual([alphaNov4, betaNov4]);
      expect((await api.data(api.get("/usage?to=2026-10-31"))).from).toBe("2026-10-01");
      expect((await api.data(api.get("/usage?from=2025-11-14&to=2026-11-14"))).days).toHaveLength(4);
    });
    it("a client is an exact match; by=model lists each day's models, most valuable first", async () => {
      const api = await seed();
      const alpha = await api.data(api.get("/usage?from=2026-11-01&to=2026-11-30&client=Alpha"));
      expect(alpha.client).toBe("Alpha");
      expect(alpha.days).toEqual([alphaNov3, alphaNov4]);
      expect(alpha.totals.map((t: { client: string }) => t.client)).toEqual(["Alpha"]);
      expect((await api.data(api.get("/usage?from=2026-11-01&to=2026-11-30&client=Beta%20Co"))).days).toEqual([betaNov4]);
      expect((await api.data(api.get("/usage?from=2026-11-01&to=2026-11-30&client=alpha"))).days).toEqual([]);
      const byModel = await api.data(api.get("/usage?from=2026-11-03&to=2026-11-03&by=model"));
      expect(byModel.by).toBe("model");
      expect(byModel.days[0]).toEqual({ ...alphaNov3, models: [
        { provider: "anthropic", model: "claude-test", tokens_in: "120000", tokens_out: "30000", tokens_cache_read: "900000", tokens_cache_write: "40000", requests: "42", value_minor: "422" },
        { provider: "anthropic", model: "claude-test-small", tokens_in: "5000", tokens_out: "1000", tokens_cache_read: "0", tokens_cache_write: "0", requests: "3", value_minor: "1" },
      ] });
      expect((await api.data(api.get("/usage?from=2026-11-03&to=2026-11-03"))).days[0].models).toBeUndefined();
    });
    it("refuses a bad or unbounded range; no session is 401 and no spend.read is 403", async () => {
      await seed();
      for (const q of ["from=2026-11-31", "to=11/04/2026", "from=2026-11-05&to=2026-11-04", "from=2025-11-13&to=2026-11-14", "by=key", "from=1999-12-31"]) {
        const r = await b.as(READER).get(`/usage?${q}`);
        expect(r.status, q).toBe(422);
        expect((await body(r)).error?.code, q).toBe("INVALID_REQUEST");
      }
      expect((await body(await b.as(READER).get("/usage?from=2025-11-13&to=2026-11-14"))).error?.message).toMatch(/at most 366 days/);
      expect((await b.as(READER).get("/usage")).status).toBe(200);
      expect((await b.as(null).get("/usage")).status).toBe(401);
      const r = await b.as(BOT).get("/usage");
      expect(r.status).toBe(403);
      expect(await body(r)).toMatchObject({ error: { code: "FORBIDDEN" }, detail: "You may not do this here" });
    });
  });

  describe("export", () => {
    it("is a CSV of the month's charges only, GBP first with the original and its rate, RFC 4180, with a filename", async () => {
      const api = b.as(ADMIN);
      await api.data(api.post("/commitments", SEAT));
      await api.data(api.post("/import", { object: "charge", text: readFixture("charges.csv"), commit: true }));
      await api.data(api.post("/import", { object: "token-ledger", text: readFixture("token-ledger-rows.json"), commit: true }));
      const res = await api.get("/export?m=2026-11");
      expect(res.status).toBe(200);
      expect(res.headers.get("content-type")).toBe("text/csv; charset=utf-8");
      expect(res.headers.get("content-disposition")).toBe(`attachment; filename="spend-2026-11.csv"; filename*=UTF-8''spend-2026-11.csv`);
      const text = await res.text();
      expect(text.startsWith(EXPORT_HEADER.join(",") + "\r\n")).toBe(true);
      expect(EXPORT_HEADER).toEqual(["date", "vendor", "item", "kind", "client", "amount_gbp", "amount", "currency", "fx_rate", "fx_date", "fx_source", "source", "source_id", "note"]);
      const rows = readCsv(text);
      expect(rows).toHaveLength(1 + 3); // the seat's charge and two November charges; no usage, no October
      const seat = rows.find((r) => r[11] === "commitment")!;
      expect(seat.slice(0, 11)).toEqual(["2026-11-03", "Example AI", "Team seat", "plan", "", "150.00", "200.00", "USD", "0.75", "2026-11-03", "fx.test"]);
      const domain = rows.find((r) => r[1] === "Domain Co")!;
      expect(domain[5]).toBe("9.74"); // 12.99 × 0.75 = 9.7425
      expect(domain[13]).toBe('yearly, "auto-renew" on');
      expect(text).toContain('"yearly, ""auto-renew"" on"');
      const gbp = rows.find((r) => r[7] === "GBP")!;
      expect([gbp[5], gbp[8], gbp[10]]).toEqual(["3.00", "1", "same currency"]);
    });
  });
});

describe("spend block waste hours", () => {
  let b: Bench;
  const waste = () => JSON.parse(readFixture("waste-hours.json")) as { rows: Array<Record<string, unknown>> } & Record<string, unknown>;
  const stored = async () =>
    (await b.db.pool.query("SELECT to_char(hour AT TIME ZONE 'UTC', 'HH24') AS h, kind, who, value_micro::text AS v FROM spend.waste_hour ORDER BY hour, kind, who")).rows.map((r) => `${r.h} ${r.kind} ${r.who} ${r.v}`);
  beforeAll(async () => {
    b = await bench();
  });
  afterAll(async () => {
    await b?.close();
  });
  beforeEach(async () => {
    await wipe(b);
  });

  it("a preview writes nothing; a commit adds each hour once, audited; the same file again is all the same", async () => {
    const api = b.as(ADMIN);
    const before = await counts(b.db.pool);
    const preview = await api.data(api.post("/import", { object: "token-ledger-hours", file: waste() }));
    expect(preview).toMatchObject({ import: "token-ledger-hours", commit: false, committed: false, machine: "laptop-test", rows: 8, value_micro: "12334571", hours: { added: 4, replaced: 0, same: 0, kept: 0 } });
    expect(await counts(b.db.pool)).toEqual(before);
    const one = await api.data(api.post("/import", { object: "token-ledger-hours", text: readFixture("waste-hours.json"), commit: true }));
    expect(one).toMatchObject({ committed: true, hours: { added: 4, replaced: 0, same: 0, kept: 0 } });
    expect((await counts(b.db.pool)).waste_hour).toBe(8);
    // how far the ledger read is kept once per file: the month's range ends there
    const reads = await b.db.pool.query("SELECT source, machine, to_char(read_from AT TIME ZONE 'UTC', 'HH24:MI') AS f, to_char(read_to AT TIME ZONE 'UTC', 'HH24:MI') AS t FROM spend.waste_read");
    expect(reads.rows).toEqual([{ source: "token-ledger", machine: "laptop-test", f: "08:30", t: "11:30" }]);
    const audit = (await b.db.pool.query("SELECT actor, object, object_id, before, after FROM spend.audit WHERE object = 'waste_hour'")).rows;
    expect(audit).toEqual([{ actor: "Owner One", object: "waste_hour", object_id: "laptop-test 2026-11-14T08:30:00.000Z..2026-11-14T11:30:00.000Z", before: null, after: { added: 4, replaced: 0, same: 0, kept: 0, rows: 8, value_micro: "12334571" } }]);
    const after = await counts(b.db.pool);
    const two = await api.data(api.post("/import", { object: "token-ledger-hours", file: waste(), commit: true }));
    // the first hour is only part-read (from 08:30), so a stored 08:00 is kept, never lowered
    expect(two.hours).toEqual({ added: 0, replaced: 0, same: 3, kept: 1 });
    expect(await counts(b.db.pool)).toEqual(after);
  });

  it("a newer file replaces the hours it covers whole, keeps a part-read first hour, and leaves older hours alone", async () => {
    const api = b.as(ADMIN);
    await api.data(api.post("/import", { object: "token-ledger-hours", file: waste(), commit: true }));
    const old = waste().rows;
    const next = {
      machine: "laptop-test", at: "2026-11-14T12:30:05Z", from: "2026-11-14T09:10:00Z", to: "2026-11-14T12:30:00Z",
      rows: [
        { ...old[1], usd_micro: 1 }, // 09:00, part-read: the stored hour stays
        ...old.slice(4, 7), // 10:00, the same three rows
        // 11:00 holds nothing now: its stored run goes
        { hour: "2026-11-14T12:00:00Z", key: "seat-one", kind: "thread", who: "Owner C", calls: 2, usd_micro: 700000, cold_micro: 700000 },
      ],
    };
    const r = await api.data(api.post("/import", { object: "token-ledger-hours", file: next, commit: true }));
    expect(r.hours).toEqual({ added: 1, replaced: 1, same: 1, kept: 1 });
    expect(r.notes).toEqual(["kept the ledger's 2026-11-14T09:00:00.000Z hour: the file holds only part of it (from 2026-11-14T09:10:00.000Z)"]);
    expect(await stored()).toEqual([
      "08 thread Owner A 100000",
      "09 house  3000000", "09 thread Owner A 4000000", "09 thread Owner B 2000000",
      "10 house  999999", "10 run a tool in /tmp 1234567", "10 thread Owner A 1000000",
      "12 thread Owner C 700000",
    ]);
    // another machine's hours are its own
    await api.data(api.post("/import", { object: "token-ledger-hours", file: { ...next, machine: "mini-test", rows: [] }, commit: true }));
    expect((await counts(b.db.pool)).waste_hour).toBe(8);
  });

  it("a wrong file is refused whole, naming the rows, and writes nothing; only spend.manage imports", async () => {
    const api = b.as(ADMIN);
    const before = await counts(b.db.pool);
    const bad = waste();
    bad.rows.push({ hour: "2026-11-14T09:30:00Z", kind: "thread", who: "x" });
    const r = await api.post("/import", { object: "token-ledger-hours", file: bad, commit: true });
    expect(r.status).toBe(422);
    const out = await body(r);
    expect(out.error?.code).toBe("SPEND_IMPORT_REFUSED");
    expect(out.error?.message).toContain("row 9: hour is not a whole UTC hour");
    expect((await api.post("/import", { object: "token-ledger-hours", text: "{not json", commit: true })).status).toBe(422);
    expect((await api.post("/import", { object: "token-ledger-hours", text: "[]", commit: true })).status).toBe(422);
    expect((await api.post("/import", { object: "token-ledger-hours", file: waste(), commit: "yes" })).status).toBe(422);
    expect((await b.as(STAFF).post("/import", { object: "token-ledger-hours", file: waste(), commit: true })).status).toBe(403);
    expect(await counts(b.db.pool)).toEqual(before);
    const other = await api.post("/import", { object: "invoice", text: "" });
    expect((await body(other)).error?.message).toContain("token-ledger-hours");
  });

  it("the month holds the waste of its own hours, by the block's time zone", async () => {
    const api = b.as(ADMIN);
    await api.data(api.post("/import", { object: "token-ledger-hours", file: waste(), commit: true }));
    // the range ends where the ledger read (11:30), not at the end of the last hour held (12:00)
    expect((await api.data(api.get("/month?m=2026-11"))).waste.span).toEqual({ from: "2026-11-14T08:30:00.000Z", to: "2026-11-14T11:30:00.000Z", hours: 4, machines: ["laptop-test"] });
    const late = { machine: "laptop-test", at: "2026-12-01T01:00:00Z", from: "2026-11-30T23:00:00Z", to: "2026-12-01T01:00:00Z",
      rows: [{ hour: "2026-11-30T23:00:00Z", key: "seat-one", kind: "thread", who: "Owner A", calls: 1, usd_micro: 1000000, big_micro: 1000000 },
             { hour: "2026-12-01T00:00:00Z", key: "seat-one", kind: "thread", who: "Owner A", calls: 1, usd_micro: 2000000, big_micro: 2000000 }] };
    await api.data(api.post("/import", { object: "token-ledger-hours", file: late, commit: true }));
    const nov = (await api.data(api.get("/month?m=2026-11"))).waste;
    expect(nov.own).toEqual({ micro: "9334572", cents: "933", calls: 41 });
    expect(nov.top.map((l: { kind: string; cents: string }) => [l.kind, l.cents])).toEqual([["big", "326"], ["opsub", "150"]]);
    // a read that runs past the month's end stops at it; the next month starts at its own first instant
    expect(nov.span).toEqual({ from: "2026-11-14T08:30:00.000Z", to: "2026-12-01T00:00:00.000Z", hours: 5, machines: ["laptop-test"] });
    expect(nov.stale).toBe(false);
    const dec = (await api.data(api.get("/month?m=2026-12"))).waste;
    expect([dec.own.cents, dec.span.hours, dec.houses]).toEqual(["200", 1, []]);
    expect([dec.span.from, dec.span.to]).toEqual(["2026-12-01T00:00:00.000Z", "2026-12-01T01:00:00.000Z"]);
    expect((await api.data(api.get("/month?m=2026-10"))).waste.span.hours).toBe(0);
  });
});

describe("spend block with a client list", () => {
  let b: Bench;
  beforeAll(async () => {
    b = await bench({ block: { clients: ["Alpha", "Beta Co"] }, fx: fakeFx() });
  });
  afterAll(async () => {
    await b?.close();
  });
  it("a cost's client is blank or one on the list, spelled the list's way", async () => {
    const api = b.as(ADMIN);
    expect((await api.data(api.post("/commitments", { ...SEAT, client: "beta co" }))).client).toBe("Beta Co");
    expect((await api.data(api.post("/commitments", { ...SEAT, item: "Second", client: "" }))).client).toBe("");
    const r = await api.post("/commitments", { ...SEAT, item: "Third", client: "Delta" });
    expect(r.status).toBe(422);
    expect((await body(r)).error?.message).toMatch(/client must be blank or one of: Alpha, Beta Co/);
    expect((await api.data(api.get("/me"))).clients).toEqual(["Alpha", "Beta Co"]);
  });
  it("a token-ledger row's client is checked the same way: the list's spelling, or the whole file is refused", async () => {
    const api = b.as(ADMIN);
    const row = { day: "2026-11-03", login: "seat-one@example.com", model: "claude-test", tokens_in: 10, usd: 0.01, calls: 1 };
    const ok = await api.data(api.post("/import", { object: "token-ledger", rows: [{ ...row, client: "alpha" }], commit: true }));
    expect(ok.counts).toMatchObject({ new: 1 });
    expect((await b.db.pool.query("SELECT client FROM spend.usage_day")).rows).toEqual([{ client: "Alpha" }]);
    const bad = await api.post("/import", { object: "token-ledger", rows: [{ ...row, day: "2026-11-04", client: "Delta" }], commit: true });
    expect(bad.status).toBe(422);
    expect((await body(bad)).data.rows[0].errors).toEqual(["client must be blank or one of: Alpha, Beta Co"]);
    expect((await b.db.pool.query("SELECT count(*)::int AS n FROM spend.usage_day")).rows[0].n).toBe(1);
  });
});

describe("spend block plan limits", () => {
  let b: Bench;
  const limits = () => JSON.parse(readFixture("seat-limits.json")) as { seats: Array<Record<string, any>> } & Record<string, unknown>;
  const stored = async () =>
    (await b.db.pool.query("SELECT seat, machine, seven_day_pct::float8 AS w, fable_pct::float8 AS f, to_char(read_at AT TIME ZONE 'UTC', 'HH24:MI') AS at FROM spend.seat_limit ORDER BY seat")).rows.map((r) => `${r.seat} ${r.machine} ${r.w} ${r.f} ${r.at}`);
  beforeAll(async () => {
    b = await bench();
  });
  afterAll(async () => {
    await b?.close();
  });
  beforeEach(async () => {
    await wipe(b);
  });

  it("a preview writes nothing; a commit adds each seat, audited; the same file again is all the same", async () => {
    const api = b.as(ADMIN);
    const before = await counts(b.db.pool);
    const preview = await api.data(api.post("/import", { object: "seat-limits", file: limits() }));
    expect(preview).toEqual({ import: "seat-limits", commit: false, committed: false, machine: "laptop-test", seats: 2, counts: { added: 2, updated: 0, same: 0, older: 0 }, notes: [] });
    expect(await counts(b.db.pool)).toEqual(before);
    const one = await api.data(api.post("/import", { object: "seat-limits", text: readFixture("seat-limits.json"), commit: true }));
    expect(one).toMatchObject({ committed: true, counts: { added: 2, updated: 0, same: 0, older: 0 } });
    expect(await stored()).toEqual(["seat-one laptop-test 73 100 09:40", "seat-two laptop-test 85 46 09:38"]);
    expect((await b.block.store!.auditTail(1))[0]).toMatchObject({ actor: "Owner One", action: "import", object: "seat_limit", object_id: "laptop-test seat-two, seat-one" });
    const again = await api.data(api.post("/import", { object: "seat-limits", file: limits(), commit: true }));
    expect(again.counts).toEqual({ added: 0, updated: 0, same: 2, older: 0 });
  });

  it("only a newer read replaces a seat: a late file never makes a seat look less used", async () => {
    const api = b.as(ADMIN);
    await api.data(api.post("/import", { object: "seat-limits", file: limits(), commit: true }));
    const newer = limits();
    newer.seats[1]!.read_at = "2026-11-14T09:55:00Z";
    newer.seats[1]!.seven_day.pct = 76;
    const older = limits();
    older.machine = "mini-test";
    older.seats[0]!.read_at = "2026-11-14T08:00:00Z";
    older.seats[0]!.seven_day.pct = 60;
    const r = await api.data(api.post("/import", { object: "seat-limits", file: newer, commit: true }));
    expect(r.counts).toEqual({ added: 0, updated: 1, same: 1, older: 0 });
    const late = await api.data(api.post("/import", { object: "seat-limits", file: older, commit: true }));
    expect(late.counts).toEqual({ added: 0, updated: 0, same: 0, older: 2 });
    expect(late.notes[0]).toBe("kept seat-two's read of 2026-11-14T09:38:00.000Z from laptop-test: this file's read (2026-11-14T08:00:00.000Z) is not newer");
    expect(await stored()).toEqual(["seat-one laptop-test 76 100 09:55", "seat-two laptop-test 85 46 09:38"]);
    // the same read with a failure after it updates the failure, not the numbers
    const failed = limits();
    failed.seats[0]!.error = { at: "2026-11-14T09:59:00Z", reason: "rate limited" };
    expect((await api.data(api.post("/import", { object: "seat-limits", file: failed, commit: true }))).counts).toMatchObject({ updated: 1 });
    expect((await b.db.pool.query("SELECT error FROM spend.seat_limit WHERE seat = 'seat-two'")).rows[0].error).toBe("rate limited");
  });

  it("refuses a wrong file whole, and only spend.manage may import", async () => {
    const api = b.as(ADMIN);
    const before = await counts(b.db.pool);
    const bad = limits();
    bad.seats[0]!.fable.pct = "lots";
    const r = await api.post("/import", { object: "seat-limits", file: bad, commit: true });
    expect(r.status).toBe(422);
    expect((await body(r)).error?.message).toContain("seat 1: fable.pct must be a number from 0 to 1000, or null");
    expect((await api.post("/import", { object: "seat-limits", text: "{not json", commit: true })).status).toBe(422);
    expect((await api.post("/import", { object: "seat-limits", text: "[]", commit: true })).status).toBe(422);
    expect((await b.as(STAFF).post("/import", { object: "seat-limits", file: limits(), commit: true })).status).toBe(403);
    expect(await counts(b.db.pool)).toEqual(before);
    expect((await body(await api.post("/import", { object: "invoice", text: "" }))).error?.message).toContain("seat-limits");
  });

  it("GET /limits and the month answer the same view; a read older than two hours is stale", async () => {
    const api = b.as(ADMIN);
    expect(await api.data(api.get("/limits"))).toMatchObject({ seats: [], stale: [], stale_after_min: 120 });
    await api.data(api.post("/import", { object: "seat-limits", file: limits(), commit: true }));
    const now = await api.data(api.get("/limits"));
    expect(now.seats.map((s: { seat: string; age_min: number; stale: boolean }) => [s.seat, s.age_min, s.stale])).toEqual([["seat-one", 20, false], ["seat-two", 22, false]]);
    expect(now.seats[0].bars[2]).toEqual({ window: "fable", label: "Week, Fable", pct: 100, resets_at: "2026-11-17T12:59:59.712Z", tone: "bad", reset_since: false });
    expect((await api.data(api.get("/month"))).limits).toEqual(now);
    expect((await api.data(b.as(READER).get("/limits"))).seats).toHaveLength(2);
    b.clock.now = new Date("2026-11-14T11:39:00Z");
    expect((await api.data(api.get("/limits"))).stale).toEqual(["seat-two"]);
  });
});
