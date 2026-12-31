// The Atlas block's test bench: the fixture houses, a fixed clock, a static page context, and a house made from rows in
// memory. No Postgres and no network.
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import type { PageContext } from "../src/pages.ts";
import type { House } from "../src/read.ts";
import { rowSet } from "../src/rows.ts";

export const FIXTURES = fileURLToPath(new URL("./fixtures/", import.meta.url));
/** The made-up shop: three days of records, all four kinds, two owners, three rows to leave out, two models of tokens. */
export const HOUSE = join(FIXTURES, "house");
/** atlas.json only: no records, no goals, no tokens. */
export const BARE = join(FIXTURES, "bare");
/** records.json as { records }, a records file that is not JSON, a zone nobody knows and a usage.json that is not JSON. */
export const WRAPPED = join(FIXTURES, "wrapped");

/** 15 Nov 2026, 10:00 UTC: the day after the fixture's last record. */
export const NOW = new Date("2026-11-15T10:00:00Z");
export const TODAY = "2026-11-15";

export function staticCtx(base = "/"): PageContext {
  return {
    mode: "static",
    hostName: "Maple Street Tiles",
    homePath: base,
    user: null,
    links: { home: base, run: `${base}run/`, day: (d) => `${base}run/${d}/`, asset: (n) => `${base}assets/${n}?v=test` },
  };
}

/** A house in memory, from raw rows, as the reader would make it from one records.json. */
export function houseOf(rows: unknown[], over: Partial<House> = {}): House {
  return {
    folder: { state: "ok", name: "memory" },
    config: { name: "Test House", timeZone: "UTC", client: null, file: { state: "ok" }, zoneUnknown: null },
    goals: { file: { state: "missing" }, tree: null },
    records: { found: true, files: [{ file: "records.json", state: { state: "ok" }, rows: rows.length }], set: rowSet([{ file: "records.json", rows }]) },
    usage: { file: { state: "missing" }, days: [], skipped: 0 },
    track: { now: { file: { state: "missing" }, value: null }, branches: { file: { state: "missing" }, value: null }, checks: { file: { state: "missing" }, value: null } },
    ...over,
  };
}

/** The text between every pair of tags matching `re`'s first group, with the page's entities read back. */
export function texts(html: string, re: RegExp): string[] {
  return [...html.matchAll(re)].map((m) => unescape(m[1]!.replace(/<[^>]+>/g, "")));
}
export const unescape = (s: string) =>
  s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");
