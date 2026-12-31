// VietQR receipt/invoice transfer preparation and server-side "money arrived" confirmation.
// A QR payload NEVER proves payment arrived; only an explicit, idempotent confirmation does.
import { buildVietQr } from "./vietqr.ts";
import { binOfGateway } from "./vn-banks.ts";

export interface ReceiptTransferQrInput {
  bankBin: string;
  account: string;
  amountMinor: bigint;
  currency: string;
  reference: string;
  kind: "receipt" | "invoice";
}

export interface ReceiptTransferQr {
  payload: string;
  bankBin: string;
  account: string;
  amountMinor: bigint;
  currency: "VND";
  reference: string;
  kind: "receipt" | "invoice";
  proofOfPayment: false;
}

export interface TransferArrivalInput {
  expectedReference: string;
  expectedAmountMinor: bigint;
  currency: string;
  paidAmountMinor: bigint;
  bankTxnId: string;
  confirmedBy: string;
  arrivedAt?: number;
}

export interface TransferArrivalRecord {
  reference: string;
  amountMinor: bigint;
  currency: "VND";
  bankTxnId: string;
  confirmedBy: string;
  arrivedAt: number;
  state: "arrived" | "reversed";
  reversedReason?: string;
}

/** Build a short ASCII VietQR reference (max 25 chars) from a document code. */
export function transferReferenceFor(kind: "receipt" | "invoice", docCode: string): string {
  const prefix = kind === "receipt" ? "POS" : "INV";
  const cleaned = docCode.replace(/[^A-Za-z0-9._/-]/g, "").slice(0, 21);
  if (!cleaned) throw new RangeError("Document code is required for transfer reference");
  return `${prefix} ${cleaned}`.slice(0, 25);
}

/** Resolve a bank BIN from either a 6-digit BIN string or a known Vietnamese bank short name. */
export function resolveBankBin(bankOrBin: string): string {
  if (/^\d{6}$/.test(bankOrBin)) return bankOrBin;
  const bin = binOfGateway(bankOrBin);
  if (!bin) throw new RangeError(`Unknown Vietnamese bank: ${bankOrBin}`);
  return bin;
}

/** Prepare a VietQR bank-transfer payload for a till receipt or an invoice. */
export function buildReceiptTransferQr(input: ReceiptTransferQrInput): ReceiptTransferQr {
  if (input.currency !== "VND") throw new RangeError("VietQR only supports VND");
  if (input.kind !== "receipt" && input.kind !== "invoice") throw new RangeError("Expected receipt or invoice");
  const bankBin = resolveBankBin(input.bankBin);
  const reference = input.reference.trim();
  const payload = buildVietQr({
    bankBin,
    account: input.account,
    amountVnd: input.amountMinor,
    reference,
  });
  return {
    payload,
    bankBin,
    account: input.account,
    amountMinor: input.amountMinor,
    currency: "VND",
    reference,
    kind: input.kind,
    proofOfPayment: false,
  };
}

/**
 * Record a "money arrived" bank-transfer confirmation.
 * - Rejects non-VND, zero/negative amounts, mismatched amounts, empty transaction IDs or missing actor.
 * - Idempotent when called again with the same `bankTxnId` and matching reference + amount.
 * - Rejects reusing a `bankTxnId` for a different reference or amount, and rejects a second distinct
 *   active confirmation for the same reference.
 */
export function confirmTransferArrival(
  existing: readonly TransferArrivalRecord[],
  input: TransferArrivalInput,
  now = Date.now(),
): { record: TransferArrivalRecord; duplicate: boolean } {
  if (input.currency !== "VND") throw new RangeError("Expected VND transfer");
  const ref = input.expectedReference.trim();
  const bankTxnId = input.bankTxnId.trim();
  const confirmedBy = input.confirmedBy.trim();
  if (!ref || ref.length > 25) throw new RangeError("Invalid transfer reference");
  if (!bankTxnId || bankTxnId.length > 120) throw new RangeError("Bank transaction ID is required");
  if (!confirmedBy) throw new RangeError("Confirming user is required");
  if (typeof input.expectedAmountMinor !== "bigint" || input.expectedAmountMinor <= 0n) {
    throw new RangeError("Expected positive VND amount");
  }
  if (typeof input.paidAmountMinor !== "bigint" || input.paidAmountMinor !== input.expectedAmountMinor) {
    throw new RangeError("Paid amount does not match expected transfer amount");
  }

  const sameTxn = existing.find((r) => r.bankTxnId === bankTxnId);
  if (sameTxn) {
    if (sameTxn.reference !== ref || sameTxn.amountMinor !== input.paidAmountMinor) {
      throw new RangeError("Bank transaction ID already recorded for a different transfer");
    }
    return { record: sameTxn, duplicate: true };
  }

  const activeForRef = existing.find((r) => r.reference === ref && r.state === "arrived");
  if (activeForRef) {
    throw new RangeError("Transfer already confirmed as arrived for this reference");
  }

  const record: TransferArrivalRecord = {
    reference: ref,
    amountMinor: input.paidAmountMinor,
    currency: "VND",
    bankTxnId,
    confirmedBy,
    arrivedAt: input.arrivedAt ?? now,
    state: "arrived",
  };
  return { record, duplicate: false };
}

/** Reverse a mistaken "money arrived" confirmation with an explicit audit reason. */
export function reverseTransferArrival(
  record: TransferArrivalRecord,
  reason: string,
): TransferArrivalRecord {
  const cleaned = reason.trim();
  if (!cleaned) throw new RangeError("A reason is required to reverse a confirmed transfer");
  if (record.state === "reversed") return record;
  return { ...record, state: "reversed", reversedReason: cleaned };
}
