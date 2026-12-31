// The pure parts: renewal dates, CSV, the FX answer, settings, every importer against its
// fixture, and the usage query. No database.
import { describe, expect, it } from "vitest";
import { dayIn, daysBetween, dueDates, monthBounds, monthLabel, nextRenewal, renewalsBetween } from "../src/dates.ts";
import { csvObjects, readCsv, safeText, writeCsv } from "../src/csv.ts";
import { ecbFixed, parseFxAnswer, urlFx } from "../src/fx.ts";
import { DEFAULT_FX_URL, checkClient, spendSettings } from "../src/settings.ts";
import { adapt, bifrostUsage, normaliseCharge, normaliseCommitment, normaliseUsage, readRows, tokenLedgerUsage } from "../src/importers.ts";
import { buildUsage, usageQuery } from "../src/usage.ts";
import { buildWaste, centsOf, hourLabel, normaliseWasteFile, shareOf, type WasteSum } from "../src/waste.ts";
import { agoLabel, buildLimits, normaliseLimitsFile, resetLong, resetShort, toneOf } from "../src/limits.ts";
import { readFixture } from "./helpers.ts";

const ctx = { settings: { clients: [] as string[] }, today: "2026-11-14" };

describe("renewal dates", () => {
  const seat = { period: "month" as const, anchor_on: "2026-11-03", started_on: "2026-11-03", state: "active", ended_on: null };
  it("a seat entered on 14 Nov, anchor day 3, started 3 Nov, is due on 3 Nov", () => {
    expect(dueDates(seat, "2026-11-14")).toEqual(["2026-11-03"]);
    expect(dueDates(seat, "2026-12-03")).toEqual(["2026-11-03", "2026-12-03"]);
    expect(dueDates({ ...seat, started_on: "2026-11-04" }, "2026-11-14")).toEqual([]);
  });
  it("clamps an anchor past a month's end, and keeps yearly plans to their month", () => {
    expect(renewalsBetween({ period: "month", anchor_on: "2026-01-31" }, "2026-01-01", "2026-04-30")).toEqual(["2026-01-31", "2026-02-28", "2026-03-31", "2026-04-30"]);
    expect(renewalsBetween({ period: "year", anchor_on: "2024-02-29" }, "2025-01-01", "2028-12-31")).toEqual(["2025-02-28", "2026-02-28", "2027-02-28", "2028-02-29"]);
    expect(nextRenewal({ period: "month", anchor_on: "2026-11-03" }, "2026-11-14")).toBe("2026-12-03");
    expect(nextRenewal({ period: "month", anchor_on: "2026-11-03" }, "2026-11-02")).toBe("2026-11-03");
    expect(nextRenewal({ period: "year", anchor_on: "2025-03-10" }, "2026-11-14")).toBe("2027-03-10");
  });
  it("charges nothing for a trial, and nothing on or after the end day", () => {
    expect(dueDates({ ...seat, state: "trial" }, "2026-12-14")).toEqual([]);
    expect(dueDates({ ...seat, state: "ended", ended_on: "2026-12-03" }, "2027-02-01")).toEqual(["2026-11-03"]);
    expect(dueDates({ ...seat, state: "cancelling", ended_on: "2026-12-04" }, "2026-12-10")).toEqual(["2026-11-03", "2026-12-03"]);
  });
  it("months and days", () => {
    expect(monthBounds("2026-12")).toEqual({ first: "2026-12-01", last: "2026-12-31", next: "2027-01-01" });
    expect(monthLabel("2026-11", "2026-11-14")).toBe("November");
    expect(monthLabel("2025-11", "2026-11-14")).toBe("November 2025");
    expect(dayIn("2026-11-03T18:40:00Z", "Asia/Bangkok")).toBe("2026-11-04");
    expect(dayIn("2026-11-03T18:40:00Z", "UTC")).toBe("2026-11-03");
    expect([daysBetween("2026-11-01", "2026-11-15"), daysBetween("2026-02-28", "2026-03-01"), daysBetween("2026-11-02", "2026-11-01")]).toEqual([14, 1, -1]);
  });
});

describe("csv", () => {
  it("quotes per RFC 4180 and ends lines CRLF", () => {
    expect(writeCsv(["a", "b"], [["x,y", 'say "hi"'], ["line\nbreak", null]])).toBe('a,b\r\n"x,y","say ""hi"""\r\n"line\nbreak",\r\n');
  });
  it("keeps a formula out of a spreadsheet", () => {
    expect(safeText("=HYPERLINK(1)")).toBe("'=HYPERLINK(1)");
    expect(safeText("-x")).toBe("'-x");
    expect(safeText("Example AI")).toBe("Example AI");
  });
  it("reads quoted fields, a BOM and CRLF, and refuses an open quote", () => {
    expect(readCsv('﻿a,b\r\n"1,2","x ""y"""\r\n')).toEqual([["a", "b"], ["1,2", 'x "y"']]);
    expect(csvObjects("Vendor,Started On\nAcme,2026-11-01\n")).toEqual([{ vendor: "Acme", started_on: "2026-11-01" }]);
    expect(() => readCsv('a\n"open')).toThrow();
  });
});

describe("fx", () => {
  it("reads Frankfurter v2 and v1 answers", () => {
    expect(parseFxAnswer([{ date: "2026-11-03", base: "USD", quote: "GBP", rate: 0.74567 }])).toEqual({ rate: "0.74567", on: "2026-11-03" });
    expect(parseFxAnswer({ amount: 1, base: "USD", date: "2026-11-06", rates: { GBP: 0.74711 } })).toEqual({ rate: "0.74711", on: "2026-11-06" });
    expect(parseFxAnswer([])).toBeNull();
    expect(parseFxAnswer({ rates: { EUR: 1 } })).toBeNull();
  });
  it("fills the URL template; 422 is a currency never quoted, 404 or an empty answer no rate, anything else a failure", async () => {
    const asked: string[] = [];
    const fake = (async (url: string) => {
      asked.push(url);
      if (url.includes("XYZ")) return new Response(JSON.stringify({ status: 422, message: "invalid currency: XYZ" }), { status: 422 });
      if (url.includes("EUR")) return new Response("down", { status: 503 });
      if (url.includes("CHF")) return new Response("not found", { status: 404 });
      if (url.includes("JPY")) return new Response("[]", { status: 200 });
      return new Response(JSON.stringify([{ date: "2026-11-06", base: "USD", quote: "GBP", rate: 0.74711 }]), { status: 200 });
    }) as unknown as typeof fetch;
    const fx = urlFx(DEFAULT_FX_URL, fake);
    expect(await fx("2026-11-08", "USD")).toEqual({ rate: "0.74711", on: "2026-11-06", source: "api.frankfurter.dev" });
    expect(asked[0]).toBe("https://api.frankfurter.dev/v2/rates?date=2026-11-08&base=USD&quotes=GBP&providers=ECB");
    expect(await fx("2026-11-08", "XYZ")).toBe("unquoted");
    expect(await fx("2026-11-08", "CHF")).toBeNull();
    expect(await fx("2026-11-08", "JPY")).toBeNull();
    await expect(fx("2026-11-08", "EUR")).rejects.toThrow(/503/);
  });
  it("a day's ECB rate is fixed from 16:30 Frankfurt time that day", () => {
    expect(ecbFixed("2026-11-13", new Date("2026-11-13T15:00:00Z"))).toBe(false); // 16:00 in Frankfurt
    expect(ecbFixed("2026-11-13", new Date("2026-11-13T15:31:00Z"))).toBe(true);
    expect(ecbFixed("2026-11-13", new Date("2026-11-14T06:00:00Z"))).toBe(true);
    expect(ecbFixed("2026-11-14", new Date("2026-11-13T23:30:00Z"))).toBe(false); // already the 14th in Frankfurt, 00:30
    expect(ecbFixed("2026-07-01", new Date("2026-07-01T14:31:00Z"))).toBe(true); // summer time: 16:31
  });
});

describe("settings", () => {
  it("defaults are neutral: any client, UTC, the ECB through Frankfurter", () => {
    const s = spendSettings({}, {});
    expect(s.clients).toEqual([]);
    expect(s.timeZone).toBe("UTC");
    expect(s.fxUrl).toBe(DEFAULT_FX_URL);
    expect(s.signInPath).toBe("/sign-in");
  });
  it("reads a quoted env list, and turns FX off", () => {
    const s = spendSettings({}, { SPEND_CLIENTS: '"Alpha, Beta Co,Gamma"', SPEND_FX_URL: "off", SPEND_TIME_ZONE: "Asia/Bangkok" });
    expect(s.clients).toEqual(["Alpha", "Beta Co", "Gamma"]);
    expect(s.fxUrl).toBeNull();
    expect(s.timeZone).toBe("Asia/Bangkok");
  });
  it("stops at mount on a bad value, naming it", () => {
    expect(() => spendSettings({}, { SPEND_TIME_ZONE: "Mars/Base" })).toThrow(/SPEND_SETTINGS: time zone/);
    expect(() => spendSettings({}, { SPEND_FX_URL: "https://fx.example/{date}" })).toThrow(/needs \{date\} and \{currency\}/);
    expect(() => spendSettings({}, { SPEND_CLIENTS: "A,a" })).toThrow(/listed twice/);
  });
  it("a client is blank or on the list, spelled as the list spells it", () => {
    const s = { clients: ["Alpha", "Beta Co"] };
    expect(checkClient(s, "")).toEqual({ ok: true, value: "" });
    expect(checkClient(s, "beta co")).toEqual({ ok: true, value: "Beta Co" });
    expect(checkClient(s, "Delta").ok).toBe(false);
    expect(checkClient({ clients: [] }, "Anyone")).toEqual({ ok: true, value: "Anyone" });
  });
});

describe("importers", () => {
  it("commitments.csv: three seats, anchors from renews_on, a trial", () => {
    const rows = readRows(readFixture("commitments.csv"));
    const out = rows.map((r) => normaliseCommitment(r, ctx));
    expect(out.every((n) => n.ok)).toBe(true);
    const [a, b, c] = out.map((n) => (n.ok ? n.value : null))!;
    expect(a).toMatchObject({ vendor: "Example AI", item: "Team seat", period: "month", amount_minor: "20000", currency: "USD", started_on: "2026-11-03", anchor_on: "2026-11-03", state: "active", usage_key: "seat-one@example.com", source: "import", source_id: "Example AI|Team seat|2026-11-03" });
    expect(b).toMatchObject({ state: "trial", note: "trial, turns paid on the 24th" });
    expect(c).toMatchObject({ currency: "GBP", amount_minor: "650" });
  });
  it("a commitment says what is wrong with it", () => {
    const n = normaliseCommitment({ vendor: "", item: "x", period: "weekly", currency: "usd", amount: "1.234", started_on: "14/11/2026", source: "commitment" }, ctx);
    expect(n.ok).toBe(false);
    if (!n.ok) {
      expect(n.errors.join("\n")).toMatch(/vendor is missing/);
      expect(n.errors.join("\n")).toMatch(/period "weekly"/);
      expect(n.errors.join("\n")).toMatch(/not an amount in USD/);
      expect(n.errors.join("\n")).toMatch(/not a date/);
      expect(n.errors.join("\n")).toMatch(/block's own/);
    }
    const ending = normaliseCommitment({ vendor: "A", item: "B", period: "month", currency: "USD", amount: "1", started_on: "2026-10-03", state: "cancelled" }, ctx);
    expect(ending.ok && ending.value).toMatchObject({ state: "cancelling", ended_on: "2026-12-03" });
    // a live plan given an end day is ending: cancelling before it, ended from it
    const base = { vendor: "A", item: "B", period: "month", currency: "USD", amount: "1", started_on: "2026-10-03" };
    const ended = normaliseCommitment({ ...base, state: "active", ended_on: "2026-11-10" }, ctx);
    expect(ended.ok && ended.value).toMatchObject({ state: "ended", ended_on: "2026-11-10" });
    const cancelling = normaliseCommitment({ ...base, ended_on: "2026-12-03" }, ctx);
    expect(cancelling.ok && cancelling.value).toMatchObject({ state: "cancelling" });
    const client = normaliseCommitment({ vendor: "A", item: "B", period: "month", currency: "USD", amount: "1", started_on: "2026-10-03", client: "Delta" }, { ...ctx, settings: { clients: ["Alpha"] } });
    expect(client.ok).toBe(false);
  });
  it("charges.csv: a USD charge with a quoted note, a GBP one, one from last month", () => {
    const out = readRows(readFixture("charges.csv")).map((r) => normaliseCharge(r, ctx));
    expect(out.every((n) => n.ok)).toBe(true);
    const first = out[0]!;
    expect(first.ok && first.value).toMatchObject({ charged_on: "2026-11-05", kind: "software", amount_minor: "1299", currency: "USD", note: 'yearly, "auto-renew" on', source_id: "2026-11-05|Domain Co|example.org renewal|1299|USD" });
  });
  it("a usage day is not billed unless it says so", () => {
    const n = normaliseUsage({ day: "2026-11-03", key: "k", provider: "p", model: "m", usd: "0.42" }, ctx);
    expect(n.ok && n.value).toMatchObject({ billed: false, value_minor: "42", currency: "USD", requests: 0 });
  });
  it("bifrost: one usage day per day, key, provider and model; billed; processing skipped", () => {
    const logs = readRows(readFixture("bifrost-logs.json"));
    expect(logs).toHaveLength(5);
    const a = bifrostUsage(logs, "UTC");
    expect(a.skipped).toBe(1);
    expect(a.rows).toHaveLength(3);
    expect(a.rows[0]).toMatchObject({ day: "2026-11-03", key: "team-alpha", provider: "openai", model: "gpt-test-mini", tokens_in: "2000", tokens_out: "500", tokens_cache_read: "200", tokens_cache_write: "100", requests: "2", value_minor: "2", billed: "true", source: "bifrost" });
    expect(a.rows[1]).toMatchObject({ day: "2026-11-04", key: "provider-key-b", requests: "1", value_minor: "0" });
    expect(a.rows[2]).toMatchObject({ day: "2026-11-05", key: "provider-key-b", tokens_in: "4000", tokens_cache_read: "1000", value_minor: "150" });
    // in Bangkok the evening request falls on the next day
    expect(bifrostUsage(logs, "Asia/Bangkok").rows.map((r) => r.day)).toEqual(["2026-11-03", "2026-11-04", "2026-11-04", "2026-11-05"]);
    const usage = a.rows.map((r) => normaliseUsage(r, ctx));
    expect(usage.every((n) => n.ok && n.value.billed === true)).toBe(true);
  });
  it("bifrost: an empty log is no rows and says so, null logs too", () => {
    const empty = bifrostUsage(readRows(readFixture("bifrost-empty.json")), "UTC");
    expect(empty).toEqual({ rows: [], read: 0, skipped: 0, notes: ["Bifrost: no requests in this file"] });
    expect(readRows('{"has_logs":false,"logs":null,"pagination":{"total_count":0}}')).toEqual([]);
  });
  it("token-ledger: plan-seat tokens, worth list price, never billed", () => {
    const a = tokenLedgerUsage(readRows(readFixture("token-ledger-rows.json")));
    expect(a.rows).toHaveLength(3);
    expect(a.rows[0]).toMatchObject({ day: "2026-11-03", key: "seat-one@example.com", provider: "anthropic", model: "claude-test", tokens_in: "120000", tokens_cache_read: "900000", requests: "42", value_minor: "422", billed: "false", source: "token-ledger" });
    const usage = a.rows.map((r) => normaliseUsage(r, ctx));
    expect(usage.every((n) => n.ok && n.value.billed === false)).toBe(true);
    expect(adapt("token-ledger", [], "UTC").object).toBe("usage_day");
    // dollars are rounded on their decimal text, never through a float multiply
    expect(tokenLedgerUsage([{ day: "2026-11-03", login: "x", model: "m", usd: 1.005 }]).rows[0]!.value_minor).toBe("101");
    expect(tokenLedgerUsage([{ day: "2026-11-03", login: "x", model: "m", usd: "0.004" }]).rows[0]!.value_minor).toBe("0");
  });
  it("token-ledger: a row's client comes through and is checked like any other; it is not in the source_id", () => {
    const [named, blank] = tokenLedgerUsage([{ day: "2026-11-03", login: "x", model: "m", client: " studio " }, { day: "2026-11-03", login: "x", model: "m" }]).rows;
    expect([named!.client, blank!.client]).toEqual(["studio", ""]);
    const listed = { ...ctx, settings: { clients: ["Studio", "Ōmega Co"] } };
    const n = normaliseUsage(named!, listed);
    expect(n.ok && [n.value.client, n.value.source_id]).toEqual(["Studio", "2026-11-03|x|anthropic|m"]);
    expect(normaliseUsage({ ...named!, client: "Other" }, listed)).toEqual({ ok: false, errors: ["client must be blank or one of: Studio, Ōmega Co"] });
  });
  it("reads JSON lines, and says when a file is not JSON", () => {
    expect(readRows('{"a":1}\n{"a":2}\n')).toEqual([{ a: 1 }, { a: 2 }]);
    expect(() => readRows("[1,")).toThrow(/not valid JSON/);
  });
});

describe("usage query", () => {
  it("defaults to this month so far; to alone takes its own month; a blank client is every client", () => {
    expect(usageQuery({}, "2026-11-15")).toEqual({ ok: true, value: { from: "2026-11-01", to: "2026-11-15", client: null, by: "day" } });
    expect(usageQuery({ to: "2026-10-31", client: " ", by: "" }, "2026-11-15")).toEqual({ ok: true, value: { from: "2026-10-01", to: "2026-10-31", client: null, by: "day" } });
    // a client sent decomposed (O + combining macron) matches the stored, composed spelling
    expect(usageQuery({ from: "2026-10-20", client: "O\u0304mega Co", by: "MODEL" }, "2026-11-15")).toEqual({ ok: true, value: { from: "2026-10-20", to: "2026-11-15", client: "\u014Cmega Co", by: "model" } });
  });
  it("refuses a day that is not one, a backwards range, more than 366 days, an unknown breakdown", () => {
    const err = (q: Record<string, string>) => { const r = usageQuery(q, "2026-11-15"); return r.ok ? null : r.error; };
    expect(err({ from: "2026-02-30" })).toBe("from must be a day, YYYY-MM-DD");
    expect(err({ to: "2101-01-01" })).toBe("to must be a day, YYYY-MM-DD");
    expect(err({ from: "2026-11-16" })).toBe("from is after to");
    expect(err({ from: "2024-01-01", to: "2024-12-31" })).toBeNull(); // a leap year: 366 days
    expect(err({ from: "2024-01-01", to: "2025-01-01" })).toMatch(/at most 366 days; ask from 2024-01-01 to 2024-12-31 at most/);
    expect(err({ by: "key" })).toBe("by must be day or model");
    expect(err({ client: "x".repeat(201) })).toBe("client is longer than 200 characters");
  });
  it("folds per-model sums into days per client, billed and currency, with totals; never adds one currency to another", () => {
    const m = (day: string, client: string, model: string, value: string, extra: Record<string, unknown> = {}) => ({
      day, client, billed: false, currency: "USD", provider: "anthropic", model,
      tokens_in: "10", tokens_out: "1", tokens_cache_read: "100", tokens_cache_write: "0", requests: "2", value_minor: value, ...extra,
    });
    const sums = [m("2026-11-02", "Studio", "b", "5"), m("2026-11-01", "Studio", "a", "7"), m("2026-11-01", "Studio", "b", "9"), m("2026-11-01", "Studio", "c", "1", { currency: "EUR" }), m("2026-11-01", "", "a", "3")];
    const q = { from: "2026-11-01", to: "2026-11-02", client: null, by: "model" as const };
    const v = buildUsage(q, "Europe/London", sums);
    expect(v.days.map((d) => [d.day, d.client, d.currency, d.value_minor, d.tokens_in, d.requests])).toEqual([
      ["2026-11-01", "", "USD", "3", "10", "2"], ["2026-11-01", "Studio", "EUR", "1", "10", "2"], ["2026-11-01", "Studio", "USD", "16", "20", "4"], ["2026-11-02", "Studio", "USD", "5", "10", "2"],
    ]);
    expect(v.days[2]!.models!.map((x) => [x.model, x.value_minor])).toEqual([["b", "9"], ["a", "7"]]);
    expect(v.totals.map((t) => [t.client, t.currency, t.days, t.value_minor, t.tokens_cache_read])).toEqual([["", "USD", 1, "3", "100"], ["Studio", "EUR", 1, "1", "100"], ["Studio", "USD", 2, "21", "300"]]);
    expect(v.time_zone).toBe("Europe/London");
    expect(buildUsage({ ...q, by: "day" }, "UTC", sums).days.every((d) => d.models === undefined)).toBe(true);
    expect(buildUsage(q, "UTC", [])).toMatchObject({ days: [], totals: [] });
  });
});

describe("waste hours", () => {
  const file = () => JSON.parse(readFixture("waste-hours.json")) as { rows: Array<Record<string, unknown>> } & Record<string, unknown>;
  const settings = { clients: [] as string[] };

  it("reads a feed's file: whole UTC hours inside from and to, micro dollars as text, houses as one total", () => {
    const r = normaliseWasteFile(file(), settings);
    if (!r.ok) throw new Error(r.errors.join("; "));
    expect(r.value.machine).toBe("laptop-test");
    expect([r.value.from, r.value.to, r.value.at]).toEqual(["2026-11-14T08:30:00.000Z", "2026-11-14T11:30:00.000Z", "2026-11-14T11:30:05.000Z"]);
    expect(r.value.rows).toHaveLength(8);
    expect(r.value.rows[0]).toEqual({ client: "", machine: "laptop-test", hour: "2026-11-14T08:00:00.000Z", key: "seat-one", kind: "thread", who: "Owner A", calls: 1, value_micro: "100000", big_micro: "10000", cold_micro: "0", fetch_micro: "0", opsub_micro: "0" });
    expect(r.value.rows.find((x) => x.client === "Beta")).toMatchObject({ kind: "house", key: "", who: "", calls: 2, value_micro: "999999", big_micro: "0" });
  });

  it("refuses the file whole, naming every row that is wrong", () => {
    const bad = file();
    bad.rows.push(
      { hour: "2026-11-14T09:30:00Z", kind: "thread", who: "x", usd_micro: 1 },
      { hour: "2026-11-14T13:00:00Z", kind: "thread", who: "x", usd_micro: 1 },
      { hour: "2026-11-14T09:00:00Z", kind: "seat", who: "x", usd_micro: 1 },
      { hour: "2026-11-14T09:00:00Z", kind: "house", client: "Gamma", who: "someone", usd_micro: 1 },
      { hour: "2026-11-14T09:00:00Z", kind: "thread", who: "y", usd_micro: 1.5 },
      { hour: "2026-11-14T09:00:00Z", kind: "thread", who: "z", usd_micro: -1 },
      { hour: "2026-11-14T09:00:00Z", client: "", key: "seat-one", kind: "thread", who: "Owner A", usd_micro: 1 },
    );
    const r = normaliseWasteFile(bad, settings);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.errors).toEqual([
      "row 9: hour is not a whole UTC hour",
      "row 10: hour 2026-11-14T13:00:00.000Z is outside the file's from and to",
      "row 11: kind must be one of thread, run, house",
      "row 12: a house row is one total: no key, no who and no waste",
      "row 13: calls and the *_micro sums must be whole numbers, 0 or more",
      "row 14: calls and the *_micro sums must be whole numbers, 0 or more",
      "row 15: the same hour, client, key, kind and who is already row 2",
    ]);
    expect((normaliseWasteFile({ rows: [] }, settings) as { errors: string[] }).errors).toEqual(["machine is missing", "from is missing or not a time", "to is missing or not a time"]);
    const long = normaliseWasteFile({ machine: "m", from: "2026-10-01T00:00:00Z", to: "2026-11-14T00:00:00Z", rows: [] }, settings);
    expect((long as { errors: string[] }).errors).toEqual(["a file covers at most 40 days"]);
  });

  it("names a row's client by the block's list", () => {
    const listed = normaliseWasteFile(file(), { clients: ["Alpha", "Beta", "Own"] });
    expect(listed.ok).toBe(true);
    const rows = file().rows.map((r) => (r.kind === "house" ? r : { ...r, client: "own" }));
    const named = normaliseWasteFile({ ...file(), rows }, { clients: ["Alpha", "Beta", "Own"] });
    if (!named.ok) throw new Error(named.errors.join("; "));
    expect(new Set(named.value.rows.map((r) => r.client))).toEqual(new Set(["Own", "Alpha", "Beta"]));
    const refused = normaliseWasteFile({ ...file(), rows: [...file().rows, { hour: "2026-11-14T09:00:00Z", client: "Delta", kind: "house", usd_micro: 1 }] }, { clients: ["Alpha", "Beta"] });
    expect(refused.ok).toBe(false);
  });

  it("cents and shares round half up, exactly", () => {
    expect(centsOf(1_234_572n)).toBe(123n);
    expect(centsOf(1_235_000n)).toBe(124n);
    expect(centsOf(4_999n)).toBe(0n);
    expect(centsOf(5_000n)).toBe(1n);
    expect(shareOf(1n, 8n)).toBe(12.5);
    expect(shareOf(2_260_000n, 8_334_572n)).toBe(27.1);
    expect(shareOf(1n, 2000n)).toBe(0.1);
    expect(shareOf(5n, 0n)).toBe(0);
    expect(hourLabel("2026-11-14T08:00:00.000Z")).toBe("14 Nov 08:00");
  });

  const sums = (): WasteSum[] => {
    const r = normaliseWasteFile(file(), settings);
    if (!r.ok) throw new Error("fixture");
    return r.value.rows.map((x) => ({ client: x.client, kind: x.kind, who: x.who, key: x.key, calls: String(x.calls), value_micro: x.value_micro, big_micro: x.big_micro, cold_micro: x.cold_micro, fetch_micro: x.fetch_micro, opsub_micro: x.opsub_micro }));
  };
  const span = { first: "2026-11-14T08:00:00.000Z", last: "2026-11-14T11:00:00.000Z", hours: 4, machines: ["laptop-test"] };

  it("the two biggest kinds, who caused them, the runs no thread owns, and partners apart", () => {
    const w = buildWaste({ sums: sums(), span, now: new Date("2026-11-14T12:00:00Z"), current: true });
    expect(w.span).toEqual({ from: "2026-11-14T08:00:00.000Z", to: "2026-11-14T12:00:00.000Z", hours: 4, machines: ["laptop-test"] });
    expect(w.own).toEqual({ micro: "8334572", cents: "833", calls: 40 });
    expect(w.lines.map((l) => [l.kind, l.micro, l.cents, l.share])).toEqual([
      ["big", "2260000", "226", 27.1], ["opsub", "1500000", "150", 18], ["fetch", "300000", "30", 3.6], ["cold", "300000", "30", 3.6],
    ]);
    expect(w.top.map((l) => l.kind)).toEqual(["big", "opsub"]);
    expect(w.top[0]!.who).toEqual([
      { who: "Owner A", kind: "thread", keys: ["seat-one", "seat-two"], micro: "2010000", cents: "201", share: 88.9 },
      { who: "Owner B", kind: "thread", keys: ["seat-one"], micro: "250000", cents: "25", share: 11.1 },
    ]);
    expect(w.top[1]!.who.map((x) => [x.who, x.kind, x.cents, x.share])).toEqual([["Owner B", "thread", "90", 60], ["a tool in /tmp", "run", "60", 40]]);
    expect(w.no_owner).toEqual({
      micro: "1234572", cents: "123", share: 14.8, calls: 21,
      starters: [
        { who: "a tool in /tmp", micro: "1234567", cents: "123", calls: 20, share: 100 },
        { who: "a run in ~/x, not named", micro: "5", cents: "0", calls: 1, share: 0 },
      ],
    });
    expect(w.houses).toEqual([{ client: "Alpha", micro: "3000000", cents: "300", calls: 7 }, { client: "Beta", micro: "999999", cents: "100", calls: 2 }]);
    expect(w.stale).toBe(false);
  });

  it("stale only in the current month, three hours after the last hour ends; nothing held is nothing shown", () => {
    expect(buildWaste({ sums: sums(), span, now: new Date("2026-11-14T15:00:01Z"), current: true }).stale).toBe(true);
    expect(buildWaste({ sums: sums(), span, now: new Date("2026-11-14T15:00:00Z"), current: true }).stale).toBe(false);
    expect(buildWaste({ sums: sums(), span, now: new Date("2026-12-14T00:00:00Z"), current: false }).stale).toBe(false);
    const none = buildWaste({ sums: [], span: { first: null, last: null, hours: 0, machines: [] }, now: new Date(), current: true });
    expect([none.top, none.no_owner, none.houses, none.own.cents, none.span.to]).toEqual([[], null, [], "0", null]);
  });

  it("the range is what the ledger read, not the top of the next hour; stale counts from that read", () => {
    // the ledger read 08:30 to 11:42:10; whole hours 08:00 to 11:00 are held
    const read = { ...span, read_from: "2026-11-14T08:30:00.000Z", read_to: "2026-11-14T11:42:10.000Z" };
    expect(buildWaste({ sums: sums(), span: read, now: new Date("2026-11-14T12:00:00Z"), current: true }).span)
      .toEqual({ from: "2026-11-14T08:30:00.000Z", to: "2026-11-14T11:42:10.000Z", hours: 4, machines: ["laptop-test"] });
    expect(buildWaste({ sums: sums(), span: read, now: new Date("2026-11-14T14:42:11Z"), current: true }).stale).toBe(true);
    expect(buildWaste({ sums: sums(), span: read, now: new Date("2026-11-14T14:42:10Z"), current: true }).stale).toBe(false);
    // quiet hours read after the last use, and before the first: the range still runs to where the reading did
    const quiet = { ...span, read_from: "2026-11-14T05:10:00.000Z", read_to: "2026-11-14T13:05:00.000Z" };
    expect(buildWaste({ sums: sums(), span: quiet, now: new Date("2026-11-14T13:10:00Z"), current: true }).span)
      .toMatchObject({ from: "2026-11-14T05:10:00.000Z", to: "2026-11-14T13:05:00.000Z" });
    // hours held from before reads were kept: a read that starts after the first hour or ends before the last one
    // does not cover them, so the hour's own edge stands
    const older = { ...span, read_from: "2026-11-14T10:00:00.000Z", read_to: "2026-11-14T10:59:00.000Z" };
    expect(buildWaste({ sums: sums(), span: older, now: new Date("2026-11-14T12:00:00Z"), current: true }).span)
      .toMatchObject({ from: "2026-11-14T08:00:00.000Z", to: "2026-11-14T12:00:00.000Z" });
    expect(hourLabel("2026-11-15T18:08:41.000Z")).toBe("15 Nov 18:08");
  });
});

describe("plan limits", () => {
  const file = () => JSON.parse(readFixture("seat-limits.json")) as { seats: Array<Record<string, any>> } & Record<string, unknown>;
  const NOW = new Date("2026-11-14T10:00:00Z");

  it("reads the seat-limits file: each seat's three windows, % and reset, read time and machine", () => {
    const r = normaliseLimitsFile(file());
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.machine).toBe("laptop-test");
    expect(r.value.at).toBe("2026-11-14T09:40:00.000Z");
    expect(r.value.seats.map((s) => s.seat)).toEqual(["seat-two", "seat-one"]);
    expect(r.value.seats[1]).toEqual({
      seat: "seat-one", machine: "laptop-test", plan: "Max 20x", read_at: "2026-11-14T09:40:00.000Z", error: "", error_at: null,
      five_hour: { pct: null, resets_at: null },
      seven_day: { pct: 73, resets_at: "2026-11-17T12:59:59.712Z" },
      fable: { pct: 100, resets_at: "2026-11-17T12:59:59.712Z" },
    });
  });

  it("a seat never read is left out with a note; a failure after the read is kept, one before it is not", () => {
    const f = file();
    f.seats.push({ seat: "seat-new", plan: null, five_hour: null, seven_day: null, fable: null, read_at: null, error: { at: "2026-11-14T09:59:00Z", reason: "rate limited" } });
    f.seats[0]!.error = { at: "2026-11-14T09:50:00Z", reason: "rate limited" };
    f.seats[1]!.error = { at: "2026-11-14T09:30:00Z", reason: "timeout" };
    const r = normaliseLimitsFile(f);
    if (!r.ok) throw new Error(r.errors.join("; "));
    expect(r.value.notes).toEqual(["seat-new has not been read yet (rate limited), so it is left out"]);
    expect(r.value.seats.map((s) => [s.seat, s.error, s.error_at])).toEqual([["seat-two", "rate limited", "2026-11-14T09:50:00.000Z"], ["seat-one", "", null]]);
  });

  it("refuses a wrong file whole, naming every problem", () => {
    expect(normaliseLimitsFile({})).toEqual({ ok: false, errors: ["machine is missing", "seats is missing"] });
    const f = file();
    f.seats[0]!.seven_day.pct = 101.04;
    f.seats[1]!.fable.pct = -1;
    f.seats.push({ ...f.seats[0], seat: "seat-two" }, { seat: "a b" }, { seat: "seat-x", read_at: "yesterday" }, { seat: "seat-y", read_at: "2026-11-14T09:00:00Z", five_hour: { pct: 3, resets_at: "soon" } });
    const r = normaliseLimitsFile(f);
    expect(r).toEqual({ ok: false, errors: [
      "seat 2: fable.pct must be a number from 0 to 1000, or null",
      "seat 3: seat-two is already seat 1",
      "seat 4: seat must be a login name: letters, digits, dot, dash or underscore, at most 80",
      "seat 5: read_at is not a time",
      "seat 6: five_hour.resets_at is not a time",
    ] });
    // a % over 100 is kept (one decimal): the plan said so
    const ok = normaliseLimitsFile({ machine: "m", seats: [{ seat: "s", read_at: "2026-11-14T09:00:00Z", seven_day: { pct: 101.04 } }] });
    expect(ok.ok && ok.value.seats[0]!.seven_day).toEqual({ pct: 101, resets_at: null });
  });

  it("builds the band: seats by name, tones at 80 and 95, a reset since the read, a read older than two hours is stale", () => {
    const r = normaliseLimitsFile(file());
    if (!r.ok) throw new Error();
    const v = buildLimits(r.value.seats, NOW);
    expect(v.at).toBe("2026-11-14T10:00:00.000Z");
    expect(v.seats.map((s) => [s.seat, s.age_min, s.stale, s.worst])).toEqual([["seat-one", 20, false, 100], ["seat-two", 22, false, 85]]);
    expect(v.seats[0]!.bars.map((b) => [b.window, b.label, b.pct, b.tone, b.reset_since])).toEqual([
      ["five_hour", "5 hours", null, "idle", false], ["seven_day", "Week", 73, "ok", false], ["fable", "Week, Fable", 100, "bad", false],
    ]);
    expect(v.seats[1]!.bars.map((b) => b.tone)).toEqual(["idle", "warn", "ok"]);
    expect(v.stale).toEqual([]);
    // three hours on: both stale; past seat-one's reset its 73% and 100% are no longer true
    const later = buildLimits(r.value.seats, new Date("2026-11-17T13:01:00Z"));
    expect(later.stale).toEqual(["seat-one", "seat-two"]);
    expect(later.seats[0]!.bars.map((b) => [b.tone, b.reset_since])).toEqual([["idle", false], ["idle", true], ["idle", true]]);
    expect(later.seats[0]!.worst).toBeNull();
    // exactly two hours is still fresh
    expect(buildLimits(r.value.seats, new Date("2026-11-14T11:40:00Z")).stale).toEqual(["seat-two"]);
    expect([toneOf(null), toneOf(79.9), toneOf(80), toneOf(94.9), toneOf(95), toneOf(120)]).toEqual(["idle", "ok", "warn", "warn", "bad", "bad"]);
  });

  it("says times the way the agents' warning does: the reset rounded to its minute, in UTC", () => {
    expect(resetShort("2026-11-17T12:59:59.712Z", NOW)).toBe("Tue 13:00");
    expect(resetShort("2026-11-23T10:00:00Z", NOW)).toBe("23 Nov 10:00");
    expect(resetLong("2026-11-17T12:59:59.712Z")).toBe("Tue 17 Nov 13:00 UTC");
    expect([0, 1, 59, 60, 179, 2879, 2880].map(agoLabel)).toEqual(["just now", "1 min ago", "59 min ago", "1 h ago", "2 h ago", "47 h ago", "2 days ago"]);
  });
});
