import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { moneyText, sumDays, tokenText, usageDays, valueText } from "../src/usage.ts";
import { HOUSE } from "./helpers.ts";

const answer = JSON.parse(readFileSync(join(HOUSE, "usage.json"), "utf8"));

describe("tokens, one total per day", () => {
  const u = usageDays(answer, { client: "Maple Street" });
  if (!u.ok) throw new Error(u.why);

  it("adds every line of a day, keeping only the house's client", () => {
    expect(u.lines).toBe(5);
    expect(u.skipped).toBe(0);
    expect(u.days.map((d) => d.day)).toEqual(["2026-11-12", "2026-11-13", "2026-11-14"]);
    const d12 = u.days[0]!;
    expect(d12).toMatchObject({ tokens_in: "300000", tokens_out: "86000", tokens_cache_read: "3010000", tokens_cache_write: "220000", requests: "235", tokens: "3616000" });
  });

  it("keeps billed money apart from plan-seat worth, one figure per currency", () => {
    const [d12, d13, d14] = u.days;
    expect([d12!.billed, d12!.worth]).toEqual([[], [{ currency: "USD", minor: "1990" }]]);
    expect([d13!.billed, d13!.worth]).toEqual([[{ currency: "USD", minor: "113" }], [{ currency: "USD", minor: "2475" }]]);
    expect([d14!.billed, d14!.worth]).toEqual([[{ currency: "EUR", minor: "40" }], [{ currency: "USD", minor: "1580" }]]);
  });

  it("never adds two currencies: a range keeps one figure per currency", () => {
    const t = sumDays(u.days, "2026-11-12", "2026-11-14");
    expect(t.billed).toEqual([{ currency: "EUR", minor: "40" }, { currency: "USD", minor: "113" }]);
    expect(t.worth).toEqual([{ currency: "USD", minor: "6045" }]);
    expect(t.days).toBe(3);
    expect(valueText(t)).toBe("€0.40 + $1.13 billed · $60.45 plan worth");
    expect(sumDays(u.days, "2026-11-13", "2026-11-13").tokens).toBe(u.days[1]!.tokens);
    expect(sumDays(u.days, "2026-11-20", "2026-11-21").days).toBe(0);
  });

  it("takes every client when the house names none, and the API's own { data } shape", () => {
    const all = usageDays({ data: answer });
    if (!all.ok) throw new Error(all.why);
    expect(all.lines).toBe(6);
    expect(all.days[2]!.worth).toEqual([{ currency: "USD", minor: String(1580 + 99999) }]);
  });

  it("skips and counts a line that is not a usage line, and says when there are no days at all", () => {
    const bad = usageDays({ days: [{ day: "x" }, { day: "2026-11-12", tokens_in: "1.5" }, { day: "2026-11-12", value_minor: "5" }, 3, { day: "2026-11-12", tokens_in: 7 }] });
    expect(bad.ok && [bad.lines, bad.skipped, bad.days[0]!.tokens]).toEqual([1, 4, "7"]);
    expect(usageDays({})).toEqual({ ok: false, why: "it has no days list" });
    expect(usageDays(null)).toEqual({ ok: false, why: "it has no days list" });
  });

  it("says numbers the way the spend block does", () => {
    expect(tokenText("339205858")).toBe("339M");
    expect(tokenText(2632781)).toBe("2.6M");
    expect(tokenText(81000)).toBe("81K");
    expect(tokenText(999)).toBe("999");
    expect(moneyText({ currency: "USD", minor: "2100" })).toBe("$21");
    expect(moneyText({ currency: "GBP", minor: "15050" })).toBe("£150.50");
    expect(moneyText({ currency: "JPY", minor: "1200" })).toBe("¥1,200");
  });
});
