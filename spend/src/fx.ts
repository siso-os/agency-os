// GBP per one unit of a currency on a day, from the FX source (default: the ECB reference rate through Frankfurter).
// The fetch is injectable, so tests and hosts without the internet never call out. A rate the source has not yet
// published for that day (today, before the ECB's 16:00 CET fixing) is not taken: the charge says "no rate yet" and a
// later run fills it. A weekend or holiday takes the last rate before it, as the source answers.

export type FxQuote = {
  /** GBP per one unit, as the source wrote it ("0.74567"). */
  rate: string;
  /** The day the source published the rate (a Sunday asks for Friday's). */
  on: string;
  /** Where it came from, for the charge's fx_source ("api.frankfurter.dev"). */
  source: string;
};

/**
 * Ask the source for one day's rate. Throws on a network or source failure (worth asking again soon). Resolves null
 * when it has no rate for that day (an empty answer, a date it does not cover) and "unquoted" when it never quotes
 * the currency at all (the ECB has no VND, KWD or AED): both are answers, not failures.
 */
export type FxFetch = (day: string, currency: string) => Promise<FxQuote | null | "unquoted">;

/** Reads the two shapes Frankfurter answers: v2 `[{date, base, quote, rate}]` and v1 `{date, rates: {GBP}}`. */
export function parseFxAnswer(body: unknown): { rate: string; on: string } | null {
  const pick = (date: unknown, rate: unknown) => {
    if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
    const text = typeof rate === "number" && Number.isFinite(rate) && rate > 0 ? numberText(rate) : typeof rate === "string" && /^\d+(\.\d+)?$/.test(rate) && Number(rate) > 0 ? rate : null;
    return text ? { rate: text, on: date } : null;
  };
  if (Array.isArray(body)) {
    const row = body.find((r) => r && typeof r === "object" && (r as { quote?: unknown }).quote === "GBP") as { date?: unknown; rate?: unknown } | undefined;
    return row ? pick(row.date, row.rate) : null;
  }
  if (body && typeof body === "object") {
    const b = body as { date?: unknown; rates?: Record<string, unknown> };
    if (b.rates && typeof b.rates === "object") return pick(b.date, b.rates.GBP);
  }
  return null;
}

/** A float as plain decimal text, never in exponent form (1e-7 → "0.0000001"). */
function numberText(n: number): string {
  const s = String(n);
  if (!/e/i.test(s)) return s;
  return n.toFixed(12).replace(/0+$/, "").replace(/\.$/, "");
}

/** The default fetch: the URL template with {date} and {currency} filled in, 8 seconds at most. */
export function urlFx(template: string, fetchImpl: typeof fetch = fetch): FxFetch {
  return async (day, currency) => {
    const url = template.replace("{date}", encodeURIComponent(day)).replace("{currency}", encodeURIComponent(currency));
    const res = await fetchImpl(url, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(8000) });
    if (res.status === 422) return "unquoted";
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`the FX source answered ${res.status}`);
    // An empty answer ([] for a currency that left the ECB's list, or a day before 1999) is "no rate", never a failure:
    // a failure stops the run, and one such charge would then hold back every charge after it.
    const parsed = parseFxAnswer(await res.json());
    return parsed ? { ...parsed, source: new URL(url).hostname } : null;
  };
}

/**
 * Whether the ECB's rate for a day can no longer change: it fixes once a day at about 16:00 CET and the source has
 * it a little after, so a day counts as fixed from 16:30 Berlin time on that day. Until then an earlier day's quote is
 * only the latest so far (a weekend or holiday keeps it; a working day gets its own). Judged on Berlin's clock, never
 * the host's zone: in Sydney the day is over before the ECB has published it.
 */
export function ecbFixed(day: string, now: Date): boolean {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(now).map((p) => [p.type, p.value]),
  );
  const berlinDay = `${parts.year}-${parts.month}-${parts.day}`;
  if (berlinDay !== day) return berlinDay > day;
  return Number(parts.hour) * 60 + Number(parts.minute) >= 16 * 60 + 30;
}
