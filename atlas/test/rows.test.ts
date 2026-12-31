import { describe, expect, it } from "vitest";
import { NO_OWNER, checkRow, groupDay, isDay, leftOutCounts, openedOf, rowSet, safeUrl, summaryOf, type Row } from "../src/rows.ts";

const base = {
  at: "2026-11-14T09:30:00Z", day: "2026-11-14", owner: "web", ownerName: "Website owner", kind: "landed",
  text: "A thing landed.", detail: null, links: [], goal: null,
};
const ok = (raw: unknown): Row => {
  const r = checkRow(raw);
  if (!r.ok) throw new Error(`left out: ${r.reason}`);
  return r.row;
};

describe("a row is checked against the contract", () => {
  it("leaves a row out for each reason, the first rule it breaks", () => {
    expect(checkRow(null)).toEqual({ ok: false, reason: "not_a_row" });
    expect(checkRow([base])).toEqual({ ok: false, reason: "not_a_row" });
    expect(checkRow("text")).toEqual({ ok: false, reason: "not_a_row" });
    expect(checkRow({ ...base, day: "14 Nov" })).toEqual({ ok: false, reason: "no_day" });
    expect(checkRow({ ...base, day: "2026-02-30" })).toEqual({ ok: false, reason: "no_day" });
    expect(checkRow({ ...base, day: undefined })).toEqual({ ok: false, reason: "no_day" });
    expect(checkRow({ ...base, kind: "deployed" })).toEqual({ ok: false, reason: "unknown_kind" });
    expect(checkRow({ ...base, kind: "Merged" })).toEqual({ ok: false, reason: "unknown_kind" });
    expect(checkRow({ ...base, text: "   " })).toEqual({ ok: false, reason: "no_text" });
    expect(checkRow({ ...base, text: 42 })).toEqual({ ok: false, reason: "no_text" });
    expect(checkRow({ day: "x", kind: "x", text: "" })).toEqual({ ok: false, reason: "no_day" });
  });

  it("takes all four kinds", () => {
    for (const kind of ["merged", "landed", "said", "report"]) expect(ok({ ...base, kind }).kind).toBe(kind);
  });

  it("keeps a row whose time cannot be read, as a row with no time", () => {
    expect(ok({ ...base, at: "9:30" }).at).toBeNull();
    expect(ok({ ...base, at: null }).at).toBeNull();
    expect(ok({ ...base, at: "2026-11-14T09:30:00+01:00" }).at).toBe("2026-11-14T08:30:00.000Z");
  });

  it("keeps https links only, each with a label", () => {
    const r = ok({
      ...base,
      links: [
        { label: "#41", url: "https://github.com/maple-street-tiles/shop/pull/41" },
        { label: "plain", url: "http://example.com/" },
        { label: "script", url: "javascript:alert(1)" },
        { url: "https://example.com/no-label" },
        "https://example.com/a-string",
      ],
    });
    expect(r.links).toEqual([{ label: "#41", url: "https://github.com/maple-street-tiles/shop/pull/41" }]);
    expect(safeUrl(" https://example.com/a b ")).toBe("https://example.com/a%20b");
    expect(safeUrl("data:text/html,hi")).toBeNull();
  });

  it("reads a day only when it is a real one", () => {
    expect(isDay("2026-11-14")).toBe(true);
    expect(isDay("2028-02-29")).toBe(true);
    expect(isDay("2026-02-29")).toBe(false);
    expect(isDay("2026-1-4")).toBe(false);
  });
});

describe("a house's rows", () => {
  it("draws the same row twice once, and counts what was left out with its file and place", () => {
    const set = rowSet([
      { file: "records.json", rows: [base, { ...base }, { ...base, kind: "nope" }, 7] },
      { file: "records/b.json", rows: [{ ...base }, { ...base, at: "2026-11-14T10:00:00Z" }, { ...base, owner: "ops" }, { ...base, text: "" }] },
    ]);
    expect(set.read).toBe(8);
    expect(set.duplicates).toBe(2);
    expect(set.rows).toHaveLength(3);
    expect(set.rows[0]!.at).toBe("2026-11-14T10:00:00.000Z");
    expect(set.leftOut).toEqual([
      { file: "records.json", index: 2, reason: "unknown_kind", why: "an unknown kind", day: "2026-11-14", kind: "nope" },
      { file: "records.json", index: 3, reason: "not_a_row", why: "not a row (not a JSON object)", day: null, kind: null },
      { file: "records/b.json", index: 3, reason: "no_text", why: "no text", day: "2026-11-14", kind: "landed" },
    ]);
    expect(leftOutCounts(set.leftOut).map((x) => [x.reason, x.n])).toEqual([["unknown_kind", 1], ["not_a_row", 1], ["no_text", 1]]);
  });

  it("sorts newest first: by day, then by time, a row with no time after the timed rows of its day", () => {
    const set = rowSet([{ file: "r", rows: [
      { ...base, day: "2026-11-13", at: "2026-11-13T23:00:00Z", text: "a" },
      { ...base, at: null, text: "b" },
      { ...base, at: "2026-11-14T08:00:00Z", text: "c" },
      { ...base, at: "2026-11-14T12:00:00Z", text: "d" },
    ] }]);
    expect(set.rows.map((r) => r.text)).toEqual(["d", "c", "b", "a"]);
  });
});

describe("one day, hour by hour", () => {
  const day = "2026-11-14";
  const rows = rowSet([{ file: "r", rows: [
    { ...base, at: "2026-11-14T09:05:00Z", text: "web one" },
    { ...base, at: "2026-11-14T09:40:00Z", text: "web two" },
    { ...base, at: "2026-11-14T09:50:00Z", owner: "ops", ownerName: "Orders owner", text: "ops one" },
    { ...base, at: "2026-11-14T11:10:00Z", owner: "ops", ownerName: "Orders owner", text: "ops two" },
    { ...base, at: null, text: "web untimed" },
    { ...base, at: "2026-11-14T11:30:00Z", owner: null, ownerName: null, text: "nobody" },
    { ...base, day: "2026-11-13", at: "2026-11-13T09:00:00Z", text: "another day" },
  ] }]).rows;

  it("draws the newest hour first, one group per owner (the newest first), and rows with no time apart", () => {
    const g = groupDay(rows, day, "UTC");
    expect(g.hours.map((h) => h.hour)).toEqual(["11", "09"]);
    expect(g.hours[1]!.groups.map((x) => x.key)).toEqual(["id:ops", "id:web"]);
    expect(g.hours[1]!.groups[1]!.rows.map((r) => r.text)).toEqual(["web two", "web one"]);
    expect(g.noTime.map((x) => x.rows.map((r) => r.text))).toEqual([["web untimed"]]);
    expect(g.counts).toEqual({ merged: 0, landed: 6, said: 0, report: 0, rows: 6 });
    expect(g.owners).toBe(2);
  });

  it("names the group whose rows name nobody, and does not count it as an owner", () => {
    const g = groupDay(rows, day, "UTC");
    const nobody = g.hours[0]!.groups.find((x) => x.key === "none")!;
    expect(nobody.ownerName).toBe(NO_OWNER);
    expect(g.hours[0]!.owners).toBe(1);
  });

  it("reads the hour in the house's zone", () => {
    expect(groupDay(rows, day, "America/New_York").hours.map((h) => h.hour)).toEqual(["06", "04"]);
    expect(groupDay(rows, day, "Asia/Kolkata").hours.map((h) => h.hour)).toEqual(["17", "16", "15", "14"]);
  });
});

describe("one sentence that opens to the rest", () => {
  it("shows the first sentence, and opened, the rest, so nothing is said twice", () => {
    const r = ok({ ...base, text: "First sentence here. Second one.", detail: "First sentence here. Second one.\nThird line." });
    expect(summaryOf(r)).toBe("First sentence here.");
    expect(openedOf(r)).toBe("Second one.\nThird line.");
  });

  it("opens to nothing when the sentence was the whole record", () => {
    expect(openedOf(ok({ ...base, text: "Just this.", detail: null }))).toBe("");
    expect(openedOf(ok({ ...base, text: "Just this.", detail: "Just this." }))).toBe("");
  });

  it("cuts a very long sentence at a word, and the opened record carries on from the cut", () => {
    const long = `${"word ".repeat(80)}end.`;
    const r = ok({ ...base, text: long, detail: long });
    const s = summaryOf(r);
    expect(s.length).toBeLessThanOrEqual(221);
    expect(s.endsWith("…")).toBe(true);
    expect(openedOf(r, s).startsWith("…")).toBe(true);
    expect(openedOf(r, s).endsWith("end.")).toBe(true);
  });
});
