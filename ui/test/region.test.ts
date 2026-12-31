// The kit's region (src/region/region.ts): neutral by default (UTC, English), and a host's own time zone and language
// move every date, "today" and the page's opening language. The suites' setup sets Hà Nội's region; each test here
// sets what it needs and puts that back.
import { afterEach, describe, expect, it } from "vitest";
import { dateFormat, formatVnDate, formatVnDateTime, getLocale, vnTodayKey } from "../src/index.ts";
import { configureRegion, getRegion, msUntilMidnight, NEUTRAL_REGION, noonOf, digitsOf, zoneFormat } from "../src/region/region.ts";

const HANOI = { timeZone: "Asia/Ho_Chi_Minh", locale: "vi" } as const;
afterEach(() => configureRegion(HANOI));

describe("the kit's region", () => {
  it("is UTC and English until a host says otherwise", () => {
    expect(NEUTRAL_REGION).toEqual({ timeZone: "UTC", locale: "en", currency: "VND" });
    configureRegion(NEUTRAL_REGION);
    expect(getRegion()).toEqual(NEUTRAL_REGION);
    expect(getLocale()).toBe("en");
  });

  it("reads one instant as two different calendar days in two regions", () => {
    const at = new Date("2026-11-07T20:30:00Z");
    configureRegion({ timeZone: "UTC", locale: "en" });
    expect(vnTodayKey(at)).toBe("2026-11-07");
    expect(formatVnDate(at.toISOString())).toBe("7 Nov 2026");
    configureRegion(HANOI);
    expect(vnTodayKey(at)).toBe("2026-11-08"); // UTC+7: already the 8th
    expect(formatVnDate(at.toISOString())).toBe("08/11/2026");
    expect(formatVnDateTime(at.toISOString())).toBe("08/11/2026 03:30");
    configureRegion({ timeZone: "America/Los_Angeles" });
    expect(vnTodayKey(at)).toBe("2026-11-07");
    expect(formatVnDateTime(at.toISOString())).toBe("07/11/2026 12:30");
  });

  it("a date-only key stays its own calendar day in every zone, the far ones included", () => {
    for (const timeZone of ["UTC", "Asia/Ho_Chi_Minh", "Pacific/Kiritimati", "Pacific/Pago_Pago", "America/Los_Angeles"]) {
      configureRegion({ timeZone });
      configureRegion({ locale: "vi" });
      expect(formatVnDate("2026-11-07"), timeZone).toBe("07/11/2026");
      expect(vnTodayKey(noonOf("2026-11-07")), timeZone).toBe("2026-11-07");
    }
  });

  it("the day turns over at the region's midnight", () => {
    configureRegion({ timeZone: "UTC" });
    expect(msUntilMidnight(new Date("2026-11-07T23:00:00Z"))).toBe(3_600_000);
    configureRegion(HANOI);
    expect(msUntilMidnight(new Date("2026-11-07T17:00:00Z"))).toBe(86_400_000); // exactly midnight in Hà Nội
    expect(msUntilMidnight(new Date("2026-11-07T10:00:00Z"))).toBe(7 * 3_600_000);
  });

  it("a page nobody chose a language for follows the region's language; a bad zone or language is refused", () => {
    configureRegion({ locale: "en" });
    expect(getLocale()).toBe("en");
    configureRegion({ locale: "vi" });
    expect(getLocale()).toBe("vi");
    expect(() => configureRegion({ timeZone: "Mars/Olympus" })).toThrow(RangeError);
    expect(() => configureRegion({ locale: "fr" as "vi" })).toThrow(/not 'vi' or 'en'/);
    expect(getRegion()).toEqual({ ...HANOI, currency: "VND" });
  });
});

describe("one clock on a page: the hour as the country writes it", () => {
  const at = new Date("2026-12-30T21:00:00Z"), HOUR = { hour: "2-digit", minute: "2-digit" } as const;
  const said = (zone: string, locale = "en-GB") => { configureRegion({ timeZone: zone, locale: "en" }); return [zoneFormat(locale, HOUR).format(at), dateFormat(locale, { ...HOUR, weekday: "short", day: "numeric", month: "short", timeZone: zone }).format(at)]; };
  it("is 4:00 PM in New York and 16:00 in London, also when the same app asks for both", () => {
    expect(said("America/New_York")).toEqual(["4:00 PM", "Wed 30 Dec, 4:00 PM"]);
    expect(said("Europe/London")).toEqual(["21:00", "Wed 30 Dec, 21:00"]);
    expect(said("Australia/Sydney")).toEqual(["8:00 AM", "Thu 31 Dec, 8:00 AM"]);
    expect(said("America/New_York")[0]).toBe("4:00 PM");
  });
  it("calls midnight 12:05 AM and noon 12:05 PM", () => {
    configureRegion({ timeZone: "America/Chicago", locale: "en" });
    expect(["00", "12"].map((hour) => dateFormat("en-GB", { ...HOUR, timeZone: "UTC" }).format(new Date(`2026-01-01T${hour}:05:00Z`)))).toEqual(["12:05 AM", "12:05 PM"]);
  });
  it("leaves Vietnamese, and whoever names a clock, as they were: a program reads those back", () => {
    expect(said("America/New_York", "vi-VN")[0]).toBe("16:00");
    expect(zoneFormat("en-GB", { ...HOUR, hourCycle: "h23" }).format(at)).toBe("16:00");
    expect(zoneFormat("en-GB", { ...HOUR, hour12: false }).format(at)).toBe("16:00");
    expect(msUntilMidnight(at)).toBe(8 * 3_600_000);
  });
});
describe('how many decimals a currency has', () => {
  it('is ours to say, not the machine\'s: what is stored must mean the same in the next version of Node', () => {
    expect(['VND', 'JPY', 'KRW', 'ISK', 'CLP'].map(digitsOf)).toEqual([0, 0, 0, 0, 0])
    expect(['USD', 'GBP', 'EUR', 'IDR', 'HUF', 'COP', 'PKR', 'TWD', 'idr'].map(digitsOf)).toEqual([2, 2, 2, 2, 2, 2, 2, 2, 2])
    expect(['KWD', 'BHD', 'TND'].map(digitsOf)).toEqual([3, 3, 3])
  })
})
