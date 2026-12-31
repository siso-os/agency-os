import { describe, expect, it } from "vitest";
import { decimalMoney, displayMoney, minorDigits, parseAmount, toGbpMinor } from "../src/index.ts";

describe("money in minor units, the one copy every block uses", () => {
  it("parses decimals to minor units without a float, in the currency's own digits", () => {
    expect(parseAmount("200", "USD")).toBe(20000n);
    expect(parseAmount("18.5", "USD")).toBe(1850n);
    expect(parseAmount("1,234.56", "GBP")).toBe(123456n);
    expect(parseAmount("-3.00", "GBP")).toBe(-300n);
    expect(parseAmount("1500", "JPY")).toBe(1500n);
    expect(parseAmount("0.1", "USD")).toBe(10n);
    expect(parseAmount(19.99, "USD")).toBe(1999n);
    expect(minorDigits("JPY")).toBe(0);
    expect(minorDigits("KWD")).toBe(3);
  });
  it("refuses what is not an amount, and decimals the currency does not have", () => {
    expect(parseAmount("12.345", "USD")).toBeNull();
    expect(parseAmount("12.340", "USD")).toBe(1234n);
    expect(parseAmount("1.5", "JPY")).toBeNull();
    expect(parseAmount("$12", "USD")).toBeNull();
    expect(parseAmount("12,34", "USD")).toBeNull();
    expect(parseAmount("", "USD")).toBeNull();
  });
  it("writes plain decimals and people's amounts", () => {
    expect(decimalMoney(20000n, "USD")).toBe("200.00");
    expect(decimalMoney("-5", "GBP")).toBe("-0.05");
    expect(decimalMoney(1500, "JPY")).toBe("1500");
    expect(displayMoney(15821n, "GBP")).toBe("£158.21");
    expect(displayMoney(20000n, "USD")).toBe("$200");
    expect(displayMoney(15821n, "GBP", { whole: true })).toBe("£158");
    expect(decimalMoney(1_000_000n, "VND")).toBe("1000000");
    expect(displayMoney(1_000_000n, "VND")).toBe("₫1,000,000");
  });
  it("formats fallback currencies with exact integer minor units (no float drift)", () => {
    expect(displayMoney(1999n, "USDT")).toBe("USDT 19.99");
    expect(displayMoney(20000n, "USDT")).toBe("USDT 200");
    expect(displayMoney(15850n, "USDT", { whole: true })).toBe("USDT 159");
    expect(displayMoney(-5n, "USDT")).toBe("USDT -0.05");
    expect(displayMoney(900719925474099399n, "USDT")).toBe("USDT 9007199254740993.99");
  });
  it("converts to pence at a decimal rate, rounding half away from zero", () => {
    expect(toGbpMinor(20000n, "USD", "0.74567")).toBe(14913n); // 149.134
    expect(toGbpMinor(1n, "USD", "0.5")).toBe(1n); // 0.5 rounds up
    expect(toGbpMinor(-1n, "USD", "0.5")).toBe(-1n); // and away from zero below it
    expect(toGbpMinor(1500n, "JPY", "0.0052")).toBe(780n);
    expect(() => toGbpMinor(1n, "USD", "1e-3")).toThrow(/MONEY_BAD_RATE/);
  });
});
