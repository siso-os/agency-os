// Exact BigInt money math tests for bos/src/shop/money.ts: ordinary amounts match expectations
// and awkward float-boundary amounts land on the exact cent.
import { describe, expect, it } from "vitest";
import { addTax, lineMinor, marginRatio, roundHalfUp, splitTax, sumMinor } from "../src/shop/money.ts";

describe("bos/src/shop/money (BigInt money-math)", () => {
  it("matches ordinary tax, line, sum, and margin calculations", () => {
    expect(sumMinor([1000, 2500, -500])).toBe(3000);
    expect(lineMinor(2, 1500)).toBe(3000);
    expect(lineMinor(1.5, 1000, 250)).toBe(1250);
    expect(addTax(1000, 10)).toEqual({ net: 1000, tax: 100, total: 1100 });
    expect(addTax(1999, 7.5)).toEqual({ net: 1999, tax: 150, total: 2149 });
    expect(splitTax(1100, 10)).toEqual({ net: 1000, tax: 100 });
    expect(splitTax(1080, 8)).toEqual({ net: 1000, tax: 80 });
    expect(addTax(500, 0)).toEqual({ net: 500, tax: 0, total: 500 });
    expect(splitTax(500, 0)).toEqual({ net: 500, tax: 0 });
    expect(marginRatio(1000, 600)).toBeCloseTo(0.4, 10);
    expect(marginRatio(1000, null)).toBeNull();
  });

  it("lands on the exact cent for awkward float-boundary amounts where binary floats drift", () => {
    // IEEE-754 (1500 * 4.1) / 100 === 61.49999999999999; exact half-up is 62.
    expect(addTax(1500, 4.1)).toEqual({ net: 1500, tax: 62, total: 1562 });
    // IEEE-754 1.005 * 100 === 100.49999999999999; exact half-up is 101.
    expect(lineMinor(1.005, 100)).toBe(101);
    // Just under a half stays under it: adding a small number before rounding would lift 0.4999999999995 to 1.
    expect(roundHalfUp(0.4999999999995)).toBe(0);
    expect(lineMinor(0.4999999999995, 1)).toBe(0);
    // Intermediate net * 10 overflows 53-bit IEEE-754 precision (2e15 * 10 > 2^53); BigInt gets exact +1 minor unit.
    expect(addTax(2_000_000_000_000_005, 10)).toEqual({
      net: 2_000_000_000_000_005,
      tax: 200_000_000_000_001,
      total: 2_200_000_000_000_006,
    });
    // Half-cent inclusive tax boundary: 1005 at 10% -> 1005 * 10 / 110 = 91.3636... -> 91; 1045 at 10% -> 95 exact.
    expect(splitTax(1005, 10)).toEqual({ net: 914, tax: 91 });
    expect(splitTax(1045, 10)).toEqual({ net: 950, tax: 95 });
    // Half-cent tie on inclusive tax: 105 at 5% -> 105 * 5 / 105 = 5; 210 at 5% -> 10; 11 at 10% -> 11*10/110 = 1.
    // 105 at 10%: 1050 / 110 = 9.545... -> 10; 104.5 -> 55 at 10% = 5; 50 at 100% -> 50 * 100 / 200 = 25; 51 at 100% -> 25.5 -> 26.
    expect(splitTax(51, 100)).toEqual({ net: 25, tax: 26 });
    expect(splitTax(-51, 100)).toEqual({ net: -25, tax: -26 });
    expect(addTax(-1500, 4.1)).toEqual({ net: -1500, tax: -62, total: -1562 });
  });

  it("preserves net + tax === total across positive and negative amounts and decimal rates", () => {
    for (const amount of [0, 1, 7, 99, 100, 199, 1005, 1500, 9999, -1500, -51]) {
      for (const pct of [0, 4.1, 5, 7.5, 8.25, 10, 17.5, 20]) {
        const inc = splitTax(amount, pct);
        expect(inc.net + inc.tax).toBe(amount);
        const exc = addTax(amount, pct);
        expect(exc.net + exc.tax).toBe(exc.total);
      }
    }
  });
});
