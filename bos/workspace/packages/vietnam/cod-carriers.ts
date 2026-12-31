import { calendarDay } from "./vat-vn.ts";

export type Carrier = "GHN" | "GHTK" | "ViettelPost";
export type Booking = { account: string; booked: string };
export type CodLine = Booking & {
  carrier: Carrier; source: "COD"; sourceId: string; reference: string; currency: "VND";
  collected: bigint; fee: bigint; amount: bigint; difference: bigint;
};

export interface CodAdapter<Row> {
  readonly carrier: Carrier;
  normalize(row: Row, booking: Booking): CodLine;
}

// Projections of statement exports. Each reference identifies one remittance line.
export interface GhnRow { order_code: string; cod_amount: string; total_fee: string; transfer_amount: string }
export interface GhtkRow { label: string; pick_money: string; fee: string; money_transfer: string }
export interface ViettelPostRow { ORDER_NUMBER: string; MONEY_COLLECTION: string; MONEY_TOTAL: string; MONEY_TRANSFER: string }

function amount(value: string) {
  if (typeof value !== "string" || !/^(0|[1-9]\d{0,18})$/.test(value))
    throw new RangeError("Expected whole VND digits");
  if (BigInt(value) >= 2n ** 63n) throw new RangeError("VND amount out of range");
  return BigInt(value);
}

function normalize(carrier: Carrier, { account, booked }: Booking, reference: string,
  gross: string, fees: string, paid: string): CodLine {
  if (typeof reference !== "string" || !/^[A-Za-z0-9][A-Za-z0-9._/-]{0,127}$/.test(reference) ||
      typeof account !== "string" || !account.trim() || account.trim() !== account)
    throw new RangeError("Invalid COD identity");
  const collected = amount(gross), fee = amount(fees), remitted = amount(paid);
  return { carrier, source: "COD", sourceId: carrier + ":" + reference, reference, currency: "VND",
    account, booked: calendarDay(booked), collected, fee, amount: remitted,
    difference: remitted - (collected - fee) };
}

export const ghn: CodAdapter<GhnRow> = {
  carrier: "GHN",
  normalize: (r, b) => normalize("GHN", b, r.order_code, r.cod_amount, r.total_fee, r.transfer_amount),
};
export const ghtk: CodAdapter<GhtkRow> = {
  carrier: "GHTK",
  normalize: (r, b) => normalize("GHTK", b, r.label, r.pick_money, r.fee, r.money_transfer),
};
export const viettelPost: CodAdapter<ViettelPostRow> = {
  carrier: "ViettelPost",
  normalize: (r, b) => normalize("ViettelPost", b, r.ORDER_NUMBER, r.MONEY_COLLECTION, r.MONEY_TOTAL, r.MONEY_TRANSFER),
};

export function codDue(goods: { totalMinor: bigint }, deposit: bigint, delivery: bigint) {
  if ([goods.totalMinor, deposit, delivery].some(v => typeof v !== "bigint" || v < 0n || v >= 2n ** 63n)
      || deposit > goods.totalMinor || goods.totalMinor - deposit + delivery >= 2n ** 63n)
    throw new RangeError("Invalid COD amounts");
  return goods.totalMinor - deposit + delivery;
}

export function reconcileCod<Row>(adapter: CodAdapter<Row>, rows: readonly Row[], booking: Booking,
  expected?: ReadonlyMap<string, bigint>) {
  const seen = new Set<string>();
  let collected = 0n, fees = 0n, remitted = 0n;
  const lines = rows.map(row => {
    const line = adapter.normalize(row, booking);
    if (seen.has(line.sourceId)) throw new RangeError("Duplicate COD remittance");
    seen.add(line.sourceId);
    if (expected) {
      const due = expected.get(line.reference);
      if (due === undefined || due < 0n) throw new RangeError("Missing COD expectation");
      // Preserve the statement fee and flag both undercollection and under-remittance.
      return accumulate({ ...line, difference: line.amount + line.fee - due });
    }
    return accumulate(line);
  });
  function accumulate(line: CodLine) {
    collected += line.collected;
    fees += line.fee;
    remitted += line.amount;
    return line;
  }
  // Opposite discrepancies must never cancel each other into a clean statement.
  const exceptions = lines.filter(line => line.difference !== 0n || line.amount === 0n ||
    (expected && line.collected !== expected.get(line.reference)));
  const statements = exceptions.length ? [] : lines.map(({ source, sourceId, reference, currency, account, booked, amount }) =>
    ({ source, sourceId, reference, currency, account, booked, amount }));
  return { collected, fees, remitted, difference: lines.reduce((sum, l) => sum + l.difference, 0n), exceptions, statements };
}
