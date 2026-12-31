// Money as whole minor units of its own currency (bigint), the kernel's convention: the number of decimals is the
// currency's own (GBP 2, JPY 0, KWD 3), read from Intl. Amounts are parsed from text with BigInt, never through a float.
// The one copy for every block and pack: import it from "@siso-blocks/host".

export const CURRENCY = /^[A-Z]{3}$/;

/** The number of minor digits of an ISO 4217 code (2 for a well-formed code Intl does not know). */
export function minorDigits(currency: string): number {
  try {
    return new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions().maximumFractionDigits ?? 2;
  } catch {
    return 2;
  }
}

/**
 * A decimal amount ("200", "18.5", "1,234.56", "-3.00") to minor units, or null when it is not one. More decimals
 * than the currency has is refused, so nothing is rounded away silently.
 */
export function parseAmount(text: unknown, currency: string): bigint | null {
  if (typeof text === "number") {
    if (!Number.isFinite(text)) return null;
    text = String(text);
  }
  if (typeof text !== "string") return null;
  let s = text.trim().replace(/\s/g, "");
  if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) s = s.replace(/,/g, "");
  const m = /^(-)?(\d+)(?:\.(\d+))?$/.exec(s);
  if (!m) return null;
  const digits = minorDigits(currency);
  const fraction = m[3] ?? "";
  if (fraction.length > digits && /[1-9]/.test(fraction.slice(digits))) return null;
  const minor = BigInt(m[2]! + fraction.slice(0, digits).padEnd(digits, "0"));
  return m[1] && minor !== 0n ? -minor : minor;
}

/** Minor units as a plain decimal ("200.00"), the export's form. */
export function decimalMoney(minor: bigint | string | number, currency: string): string {
  const value = BigInt(minor);
  const digits = minorDigits(currency);
  const negative = value < 0n;
  const abs = (negative ? -value : value).toString().padStart(digits + 1, "0");
  const whole = digits ? abs.slice(0, -digits) : abs;
  const fraction = digits ? "." + abs.slice(-digits) : "";
  return (negative ? "-" : "") + whole + fraction;
}

/** Minor units for people: "£158.21", "$200" when whole, in en-GB. */
export function displayMoney(minor: bigint | string | number, currency: string, options: { whole?: boolean } = {}): string {
  const value = BigInt(minor);
  const digits = minorDigits(currency);
  const scale = 10n ** BigInt(digits);
  const isWhole = value % scale === 0n;
  const showDigits = options.whole || isWhole ? 0 : digits;
  const amount = Number(value) / Number(scale);
  try {
    return new Intl.NumberFormat("en-GB", { style: "currency", currency, currencyDisplay: "narrowSymbol", minimumFractionDigits: showDigits, maximumFractionDigits: showDigits }).format(amount);
  } catch {
    const formatted = showDigits === 0 ? roundDiv(value, scale).toString() : decimalMoney(value, currency);
    return `${currency} ${formatted}`;
  }
}

/** Divide with rounding half away from zero. */
function roundDiv(n: bigint, d: bigint): bigint {
  const negative = n < 0n !== d < 0n;
  const an = n < 0n ? -n : n;
  const ad = d < 0n ? -d : d;
  const q = (an * 2n + ad) / (ad * 2n);
  return negative ? -q : q;
}

/**
 * An amount in pence at a rate of GBP per one unit of its currency (a decimal string such as "0.74567"), rounded
 * half away from zero, all in integers.
 */
export function toGbpMinor(minor: bigint | string | number, currency: string, rate: string): bigint {
  const m = /^(\d+)(?:\.(\d+))?$/.exec(rate.trim());
  if (!m) throw new Error(`MONEY_BAD_RATE: ${rate}`);
  const fraction = m[2] ?? "";
  const rateInt = BigInt(m[1]! + fraction);
  const rateScale = 10n ** BigInt(fraction.length);
  const from = 10n ** BigInt(minorDigits(currency));
  return roundDiv(BigInt(minor) * rateInt * 100n, from * rateScale);
}

// ISO 4217 transaction currencies supported by this release.
const codes = new Set("AED AFN ALL AMD AOA ARS AUD AWG AZN BAM BBD BDT BHD BIF BMD BND BOB BRL BSD BTN BWP BYN BZD CAD CDF CHF CLP CNY COP CRC CUP CVE CZK DJF DKK DOP DZD EGP ERN ETB EUR FJD FKP GBP GEL GHS GIP GMD GNF GTQ GYD HKD HNL HTG HUF IDR ILS INR IQD IRR ISK JMD JOD JPY KES KGS KHR KMF KPW KRW KWD KYD KZT LAK LBP LKR LRD LSL LYD MAD MDL MGA MKD MMK MNT MOP MRU MUR MVR MWK MXN MYR MZN NAD NGN NIO NOK NPR NZD OMR PAB PEN PGK PHP PKR PLN PYG QAR RON RSD RUB RWF SAR SBD SCR SDG SEK SGD SHP SLE SOS SRD SSP STN SVC SYP SZL THB TJS TMT TND TOP TRY TTD TWD TZS UAH UGX USD UYU UZS VES VND VUV WST XAF XCD XCG XOF XPF YER ZAR ZMW ZWG".split(" "));

export type Money = { amount: bigint; currency: string };

export function validateMoney({ amount, currency }: Money) {
  if (typeof amount !== "bigint" || amount < -(2n ** 63n) || amount >= 2n ** 63n)
    throw new RangeError("Expected bigint minor units within signed 64-bit range");
  if (!codes.has(currency)) throw new RangeError("Unsupported ISO 4217 currency");
}

export function parseMinor(value: unknown): bigint {
  if (typeof value !== "string" || !/^-?(0|[1-9][0-9]{0,18})$/.test(value))
    throw new RangeError("Expected integer decimal string");
  const amount = BigInt(value);
  if (BigInt.asIntN(64, amount) !== amount) throw new RangeError("Amount out of range");
  return amount;
}
