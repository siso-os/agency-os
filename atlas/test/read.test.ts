import { cpSync, mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { MAX_ROWS, atlasReader } from "../src/read.ts";
import { BARE, FIXTURES, HOUSE, WRAPPED } from "./helpers.ts";

/** Scratch for the tests that write files: the system's temp folder, removed after the run. Never beside the block: in a
 *  partner's tree the folder that holds the blocks is its blocks/, and a new folder there reads as a block. */
const SCRATCH = mkdtempSync(join(tmpdir(), "atlas-read-test-"));
afterAll(() => rmSync(SCRATCH, { recursive: true, force: true }));

describe("a house's folder, read into one model", () => {
  it("names the state when no folder is set, the folder is missing, or it is not a folder", () => {
    expect(atlasReader(null).read().folder).toEqual({ state: "unset" });
    expect(atlasReader(join(FIXTURES, "no-such-house")).read().folder).toEqual({ state: "missing", name: "no-such-house" });
    expect(atlasReader(join(HOUSE, "GOALS.md")).read().folder).toEqual({ state: "unreadable", name: "GOALS.md", why: "it is a file, not a folder" });
    const none = atlasReader(null).read();
    expect([none.config.name, none.config.timeZone, none.records.found, none.records.set.rows]).toEqual(["Atlas", "UTC", false, []]);
  });

  it("reads the four files, and merges records.json with every records/*.json", () => {
    const h = atlasReader(HOUSE).read();
    expect(h.folder).toEqual({ state: "ok", name: "house" });
    expect(h.config).toMatchObject({ name: "Maple Street Tiles", timeZone: "Europe/London", client: "Maple Street", file: { state: "ok" }, zoneUnknown: null });
    expect(h.goals.file).toEqual({ state: "ok" });
    expect(h.goals.tree?.projects).toHaveLength(2);
    expect(h.records.found).toBe(true);
    expect(h.records.files).toEqual([
      { file: "records.json", state: { state: "ok" }, rows: 28 },
      { file: "records/2026-11-14.json", state: { state: "ok" }, rows: 18 },
    ]);
    expect([h.records.set.read, h.records.set.rows.length, h.records.set.leftOut.length, h.records.set.duplicates]).toEqual([46, 42, 3, 1]);
    expect(h.records.set.leftOut.map((l) => [l.file, l.index, l.reason])).toEqual([
      ["records.json", 25, "no_day"], ["records.json", 26, "unknown_kind"], ["records.json", 27, "no_text"],
    ]);
    expect(h.usage.file).toEqual({ state: "ok" });
    expect(h.usage.days.map((d) => d.day)).toEqual(["2026-11-12", "2026-11-13", "2026-11-14"]);
  });

  it("falls back to its defaults for what is missing, and never throws", () => {
    const h = atlasReader(BARE).read();
    expect(h.config).toMatchObject({ name: "Corner Bakery", timeZone: "Europe/Paris", client: null });
    expect(h.goals).toEqual({ file: { state: "missing" }, tree: null });
    expect(h.records.found).toBe(false);
    expect(h.records.files).toEqual([]);
    expect(h.usage.file).toEqual({ state: "missing" });
  });

  it("reads { records: [...] }, and names a file that is not JSON and a zone it does not know", () => {
    const h = atlasReader(WRAPPED).read();
    expect(h.records.set.rows.map((r) => r.text)).toEqual(["Winter box prices (#3).", "Price list updated for the winter boxes."]);
    expect(h.records.files).toEqual([
      { file: "records.json", state: { state: "ok" }, rows: 2 },
      { file: "records/broken.json", state: { state: "invalid", why: "it is not JSON" }, rows: 0 },
    ]);
    expect(h.config).toMatchObject({ name: "Hill Farm Shop", timeZone: "UTC", zoneUnknown: "Mars/Olympus" });
    expect(h.usage.file).toEqual({ state: "invalid", why: "it is not JSON" });
  });

  it("draws at most 20,000 rows: a records file that would pass that is too big, and named", () => {
    mkdirSync(join(SCRATCH, "many", "records"), { recursive: true });
    const row = (n: number) => ({ at: null, day: "2026-11-14", owner: null, ownerName: null, kind: "landed", text: `Line ${n}.`, detail: null, links: [], goal: null });
    writeFileSync(join(SCRATCH, "many", "records.json"), JSON.stringify(Array.from({ length: MAX_ROWS - 1 }, (_, n) => row(n))));
    writeFileSync(join(SCRATCH, "many", "records", "late.json"), JSON.stringify([row(-1), row(-2)]));
    const h = atlasReader(join(SCRATCH, "many")).read();
    expect(h.records.set.rows).toHaveLength(MAX_ROWS - 1);
    expect(h.records.files[1]).toEqual({ file: "records/late.json", state: { state: "too_big", why: "its 2 rows would pass the 20,000 the Atlas draws in all" }, rows: 2 });
  });

  it("answers from its cache until a file changes", () => {
    mkdirSync(SCRATCH, { recursive: true });
    const dir = join(SCRATCH, "house");
    cpSync(BARE, dir, { recursive: true });
    writeFileSync(join(dir, "atlas.json"), JSON.stringify({ name: "Before" }));
    utimesSync(join(dir, "atlas.json"), new Date("2026-01-01"), new Date("2026-01-01"));
    const reader = atlasReader(dir);
    const first = reader.read();
    expect(reader.read()).toBe(first);
    writeFileSync(join(dir, "atlas.json"), JSON.stringify({ name: "After!" }));
    utimesSync(join(dir, "atlas.json"), new Date("2026-01-02"), new Date("2026-01-02"));
    expect(reader.read().config.name).toBe("After!");
  });
});
