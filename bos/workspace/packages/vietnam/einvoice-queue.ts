// Vietnam e-invoice queue (issue, adjust, replace, legacy pre-2025-06-01 cancel) with one provider adapter shape
// and a clearly labelled stand-in provider that refuses to run on live copies.
// Legal sources:
//   - Decree 254/2026/NĐ-CP (issued 2026-06-30, effective 2026-07-01, implementing Law 108/2025/QH15;
//     replaces Decree 123/2020/NĐ-CP and Decree 70/2025/NĐ-CP)
//   - Circular 91/2026/TT-BTC (issued 2026-06-30, effective 2026-07-01; replaces Circular 32/2025/TT-BTC)
//   - Prior window: Decree 70/2025/NĐ-CP (issued 2025-03-20, effective 2025-06-01, until 2026-06-30)
//   - Prior window: Circular 32/2025/TT-BTC (issued 2025-05-31, effective 2025-06-01, until 2026-06-30)
// Note: From 2025-06-01 (Decree 70/2025/NĐ-CP, carried forward in Decree 254/2026/NĐ-CP), unilateral
// cancellation (hủy) of erroneous issued e-invoices was abolished; use replacement/adjustment with
// written agreement (Văn bản thỏa thuận) or Form 04/SS-HĐĐT.
// Invoices issued on/after 2025-06-01 serialize Circular 32/2025 XML (`PBan: 2.1.0`); pre-2025-06-01
// legacy invoices preserve Circular 78 XML (`PBan: 2.0.1`).
import { createHash } from "node:crypto";
import type { LegalSource } from "./admin-vn.ts";
import {
  CIRCULAR_32_EFFECTIVE,
  circular32Xml,
  circular78Xml,
  type Circular32InvoiceInput,
  type InvoiceFormCode,
  type InvoiceInput,
  type WrittenAgreementInput,
} from "./vat-vn.ts";

export const EINVOICE_SOURCES: readonly LegalSource[] = [
  { id: "Decree 254/2026/NĐ-CP", issued: "2026-06-30", effective: "2026-07-01" },
  { id: "Circular 91/2026/TT-BTC", issued: "2026-06-30", effective: "2026-07-01" },
  { id: "Decree 70/2025/NĐ-CP", issued: "2025-03-20", effective: "2025-06-01", until: "2026-06-30" },
  { id: "Circular 32/2025/TT-BTC", issued: "2025-05-31", effective: "2025-06-01", until: "2026-06-30" },
];

export const DECREE_70_SOURCE: LegalSource = EINVOICE_SOURCES[2]!;
export const CIRCULAR_32_SOURCE: LegalSource = EINVOICE_SOURCES[3]!;

/** Date from which Decree 70/2025/NĐ-CP (and Decree 254/2026/NĐ-CP) abolished unilateral cancel of erroneous issued e-invoices. */
export const CANCEL_ABOLISHED_EFFECTIVE = CIRCULAR_32_EFFECTIVE;

export const STAND_IN_LABEL = "STAND-IN / NOT VALID FOR TAX";

export type EInvoiceOp = "issue" | "replace" | "adjust" | "cancel";
export type EInvoiceState = "queued" | "issued" | "replaced" | "adjusted" | "cancelled" | "failed" | "uncertain";
export type QueueInvoiceInput = InvoiceInput | Circular32InvoiceInput;

export interface EInvoiceReceipt {
  ref: string;
  series: string;
  number: string;
  lookupCode: string;
  authorityCode: string;
  issuedAt: string;
  standIn: boolean;
  label?: string;
}

export interface EInvoiceQueueItem {
  ref: string;
  op: EInvoiceOp;
  state: EInvoiceState;
  invoice?: QueueInvoiceInput;
  xml?: string;
  targetRef?: string;
  reason?: string;
  writtenAgreement?: WrittenAgreementInput;
  replacesRef?: string;
  replacedByRef?: string;
  adjustsRef?: string;
  adjustedByRef?: string;
  receipt?: EInvoiceReceipt;
  attempts: number;
  lastError?: string;
  updatedAt: string;
}

export class EInvoiceUncertainError extends Error {}

export interface EInvoiceProvider {
  readonly name: string;
  readonly standIn: boolean;
  issue(item: { ref: string; series: string; issued: string; xml: string }): Promise<EInvoiceReceipt>;
  replace(
    original: EInvoiceReceipt,
    replacement: { ref: string; series: string; issued: string; xml: string },
    reason: string,
  ): Promise<EInvoiceReceipt>;
  adjust?(
    original: EInvoiceReceipt,
    adjustment: { ref: string; series: string; issued: string; xml: string },
    reason: string,
  ): Promise<EInvoiceReceipt>;
  cancel(original: EInvoiceReceipt, reason: string): Promise<{ ref: string; cancelledAt: string }>;
  findByRef(ref: string): Promise<EInvoiceReceipt | null>;
}

/** Assert the environment is NOT a live/production copy before allowing stand-in issuance. */
export function assertNotLive(env: (name: string) => string | undefined): void {
  if (env("NODE_ENV") === "production" || env("LIVE") === "1" || env("EINV_LIVE") === "1") {
    throw new Error("Stand-in e-invoice provider refuses to run on a live/production copy");
  }
}

export interface StandInEInvoiceProvider extends EInvoiceProvider {
  failNextIssue: number;
  timeoutAfterIssueNext: number;
}

function serializeQueueInvoiceXml(invoice: QueueInvoiceInput): string {
  if (invoice.issued >= CIRCULAR_32_EFFECTIVE) {
    return circular32Xml(invoice as Circular32InvoiceInput);
  }
  return circular78Xml(invoice as InvoiceInput);
}

function hasB2bBuyerId(invoice: QueueInvoiceInput | undefined): boolean {
  if (!invoice) return false;
  const buyer = invoice.buyer as { taxId?: string; budgetUnitCode?: string };
  return Boolean(buyer.taxId?.trim() || buyer.budgetUnitCode?.trim());
}

/**
 * In-memory, deterministic stand-in e-invoice provider for local/demo use ONLY.
 * Refuses to construct when NODE_ENV=production, LIVE=1, or EINV_LIVE=1.
 */
export function createStandInEInvoiceProvider(opts: {
  providerName?: string;
  env?: (name: string) => string | undefined;
  now?: () => string;
} = {}): StandInEInvoiceProvider {
  const env = opts.env ?? ((name: string) => process.env[name]);
  assertNotLive(env);
  const now = opts.now ?? (() => new Date().toISOString());
  const issued = new Map<string, EInvoiceReceipt>();
  const cancelled = new Set<string>();
  const counters = new Map<string, number>();

  const provider: StandInEInvoiceProvider = {
    name: opts.providerName ?? "stand-in",
    standIn: true,
    failNextIssue: 0,
    timeoutAfterIssueNext: 0,

    async issue(item) {
      if (provider.failNextIssue > 0) {
        provider.failNextIssue--;
        throw new Error("Stand-in provider refused issue");
      }
      const existing = issued.get(item.ref);
      if (existing) return existing;
      const num = (counters.get(item.series) ?? 0) + 1;
      counters.set(item.series, num);
      const digest = createHash("sha256").update(`${provider.name}:${item.ref}`).digest("hex").toUpperCase();
      const receipt: EInvoiceReceipt = {
        ref: item.ref,
        series: item.series,
        number: String(num),
        lookupCode: digest.slice(0, 12),
        authorityCode: `TEST-${item.issued.slice(2, 4)}-${digest.slice(12, 17)}-${String(num).padStart(8, "0")}`,
        issuedAt: now(),
        standIn: true,
        label: STAND_IN_LABEL,
      };
      issued.set(item.ref, receipt);
      if (provider.timeoutAfterIssueNext > 0) {
        provider.timeoutAfterIssueNext--;
        throw new EInvoiceUncertainError("Stand-in simulated timeout after issuing");
      }
      return receipt;
    },

    async replace(original, replacement, reason) {
      if (!reason.trim()) throw new RangeError("Replacement reason is required");
      if (cancelled.has(original.ref)) throw new RangeError("Cannot replace a cancelled e-invoice");
      const receipt = await provider.issue(replacement);
      cancelled.add(original.ref);
      return receipt;
    },

    async adjust(original, adjustment, reason) {
      if (!reason.trim()) throw new RangeError("Adjustment reason is required");
      if (cancelled.has(original.ref)) throw new RangeError("Cannot adjust a cancelled e-invoice");
      return provider.issue(adjustment);
    },

    async cancel(original, reason) {
      if (!reason.trim()) throw new RangeError("Cancellation reason is required");
      if (!issued.has(original.ref)) throw new RangeError("Original e-invoice not found");
      cancelled.add(original.ref);
      return { ref: original.ref, cancelledAt: now() };
    },

    async findByRef(ref) {
      return issued.get(ref) ?? null;
    },
  };
  return provider;
}

/** Deterministic in-memory queue enforcing Circular 32 / Decree 70 guards and read-back before retry. */
export class EInvoiceQueue {
  private readonly items = new Map<string, EInvoiceQueueItem>();
  private readonly now: () => string;

  constructor(now: () => string = () => new Date().toISOString()) {
    this.now = now;
  }

  get(ref: string): EInvoiceQueueItem | undefined {
    return this.items.get(ref);
  }

  list(): EInvoiceQueueItem[] {
    return [...this.items.values()];
  }

  enqueueIssue(ref: string, invoice: QueueInvoiceInput): EInvoiceQueueItem {
    const cleanRef = ref.trim();
    if (!cleanRef) throw new RangeError("Invoice reference is required");
    const existing = this.items.get(cleanRef);
    if (existing) return existing;
    const xml = serializeQueueInvoiceXml(invoice);
    const item: EInvoiceQueueItem = {
      ref: cleanRef,
      op: "issue",
      state: "queued",
      invoice,
      xml,
      attempts: 0,
      updatedAt: this.now(),
    };
    this.items.set(cleanRef, item);
    return item;
  }

  enqueueReplace(
    newRef: string,
    originalRef: string,
    invoice: QueueInvoiceInput,
    reason: string,
    writtenAgreement?: WrittenAgreementInput,
  ): EInvoiceQueueItem {
    const cleanRef = newRef.trim();
    const cleanReason = reason.trim();
    if (!cleanRef) throw new RangeError("Replacement reference is required");
    if (!cleanReason) throw new RangeError("Replacement reason is required");
    const existing = this.items.get(cleanRef);
    if (existing) return existing;
    const original = this.items.get(originalRef);
    if (!original || !original.receipt || original.state !== "issued") {
      throw new RangeError("Can only replace an issued e-invoice");
    }
    const effectiveInvoice = this.withCorrectionMetadata("replace", original, invoice, cleanReason, writtenAgreement);
    const xml = serializeQueueInvoiceXml(effectiveInvoice);
    const item: EInvoiceQueueItem = {
      ref: cleanRef,
      op: "replace",
      state: "queued",
      invoice: effectiveInvoice,
      xml,
      targetRef: originalRef,
      replacesRef: originalRef,
      reason: cleanReason,
      ...(writtenAgreement ? { writtenAgreement } : {}),
      attempts: 0,
      updatedAt: this.now(),
    };
    this.items.set(cleanRef, item);
    return item;
  }

  enqueueAdjust(
    newRef: string,
    originalRef: string,
    invoice: QueueInvoiceInput,
    reason: string,
    writtenAgreement?: WrittenAgreementInput,
  ): EInvoiceQueueItem {
    const cleanRef = newRef.trim();
    const cleanReason = reason.trim();
    if (!cleanRef) throw new RangeError("Adjustment reference is required");
    if (!cleanReason) throw new RangeError("Adjustment reason is required");
    const existing = this.items.get(cleanRef);
    if (existing) return existing;
    const original = this.items.get(originalRef);
    if (!original || !original.receipt || original.state !== "issued") {
      throw new RangeError("Can only adjust an issued e-invoice");
    }
    const effectiveInvoice = this.withCorrectionMetadata("adjust", original, invoice, cleanReason, writtenAgreement);
    const xml = serializeQueueInvoiceXml(effectiveInvoice);
    const item: EInvoiceQueueItem = {
      ref: cleanRef,
      op: "adjust",
      state: "queued",
      invoice: effectiveInvoice,
      xml,
      targetRef: originalRef,
      adjustsRef: originalRef,
      reason: cleanReason,
      ...(writtenAgreement ? { writtenAgreement } : {}),
      attempts: 0,
      updatedAt: this.now(),
    };
    this.items.set(cleanRef, item);
    return item;
  }

  private withCorrectionMetadata(
    kind: "replace" | "adjust",
    original: EInvoiceQueueItem,
    invoice: QueueInvoiceInput,
    reason: string,
    writtenAgreement?: WrittenAgreementInput,
  ): QueueInvoiceInput {
    if (invoice.issued < CIRCULAR_32_EFFECTIVE) return invoice;
    const c32 = invoice as Circular32InvoiceInput;
    const provided = writtenAgreement ?? c32.correction?.writtenAgreement;
    const isB2b = hasB2bBuyerId(original.invoice) || hasB2bBuyerId(invoice);
    if (isB2b && !provided) {
      throw new RangeError(
        "Decree 70/2025 requires a written agreement (Văn bản thỏa thuận) before adjusting or replacing an issued B2B e-invoice",
      );
    }
    const agreement: WrittenAgreementInput = provided ?? {
      documentNo: `TB-${original.receipt!.number}`,
      signedDate: invoice.issued,
      reason,
      noticeMethod: "direct_notice",
    };
    const origForm: InvoiceFormCode =
      (original.invoice as Circular32InvoiceInput | undefined)?.formCode ?? "1";
    const origIssued = original.invoice?.issued ?? original.receipt!.issuedAt.slice(0, 10);
    return {
      ...c32,
      correction: c32.correction ?? {
        kind,
        originalFormCode: origForm,
        originalSeries: original.receipt!.series,
        originalNumber: original.receipt!.number,
        originalIssued: origIssued,
        writtenAgreement: agreement,
      },
    };
  }

  enqueueCancel(cancelRef: string, originalRef: string, reason: string): EInvoiceQueueItem {
    const cleanRef = cancelRef.trim();
    const cleanReason = reason.trim();
    if (!cleanRef) throw new RangeError("Cancel command reference is required");
    if (!cleanReason) throw new RangeError("Cancellation reason is required");
    const existing = this.items.get(cleanRef);
    if (existing) return existing;
    const original = this.items.get(originalRef);
    if (!original || !original.receipt || original.state !== "issued") {
      throw new RangeError("Can only cancel an issued e-invoice");
    }
    const issuedDay = original.invoice?.issued ?? original.receipt.issuedAt.slice(0, 10);
    if (issuedDay >= CANCEL_ABOLISHED_EFFECTIVE) {
      throw new RangeError(
        "Unilateral e-invoice cancellation was abolished from 2025-06-01 (Decree 70/2025/NĐ-CP, Decree 254/2026/NĐ-CP); issue a replacement or adjustment instead",
      );
    }
    const item: EInvoiceQueueItem = {
      ref: cleanRef,
      op: "cancel",
      state: "queued",
      targetRef: originalRef,
      reason: cleanReason,
      attempts: 0,
      updatedAt: this.now(),
    };
    this.items.set(cleanRef, item);
    return item;
  }

  /** Process one queued/failed/uncertain item against the provider, checking `findByRef` before re-issuing. */
  async process(ref: string, provider: EInvoiceProvider): Promise<EInvoiceQueueItem> {
    const item = this.items.get(ref);
    if (!item) throw new RangeError(`Unknown queue item: ${ref}`);
    if (item.state === "issued" || item.state === "replaced" || item.state === "adjusted" || item.state === "cancelled") {
      return item;
    }
    item.attempts += 1;
    item.updatedAt = this.now();
    try {
      if (item.op === "issue") {
        // Read back before re-issuing when uncertain or previously attempted.
        const existing = item.state === "uncertain" || item.attempts > 1 ? await provider.findByRef(item.ref) : null;
        const receipt =
          existing ??
          (await provider.issue({
            ref: item.ref,
            series: item.invoice!.series,
            issued: item.invoice!.issued,
            xml: item.xml!,
          }));
        item.receipt = receipt;
        item.state = "issued";
        delete item.lastError;
        return item;
      }

      const original = this.items.get(item.targetRef!);
      if (!original || !original.receipt) throw new RangeError("Target invoice has no issued receipt");

      if (item.op === "replace") {
        const existing = item.state === "uncertain" || item.attempts > 1 ? await provider.findByRef(item.ref) : null;
        const receipt =
          existing ??
          (await provider.replace(
            original.receipt,
            {
              ref: item.ref,
              series: item.invoice!.series,
              issued: item.invoice!.issued,
              xml: item.xml!,
            },
            item.reason!,
          ));
        item.receipt = receipt;
        item.state = "issued";
        original.state = "replaced";
        original.replacedByRef = item.ref;
        original.updatedAt = this.now();
        delete item.lastError;
        return item;
      }

      if (item.op === "adjust") {
        const existing = item.state === "uncertain" || item.attempts > 1 ? await provider.findByRef(item.ref) : null;
        const payload = {
          ref: item.ref,
          series: item.invoice!.series,
          issued: item.invoice!.issued,
          xml: item.xml!,
        };
        const receipt =
          existing ??
          (provider.adjust
            ? await provider.adjust(original.receipt, payload, item.reason!)
            : await provider.issue(payload));
        item.receipt = receipt;
        item.state = "issued";
        original.state = "adjusted";
        original.adjustedByRef = item.ref;
        original.updatedAt = this.now();
        delete item.lastError;
        return item;
      }

      await provider.cancel(original.receipt, item.reason!);
      original.state = "cancelled";
      original.reason = item.reason;
      original.updatedAt = this.now();
      item.state = "cancelled";
      delete item.lastError;
      return item;
    } catch (err) {
      item.lastError = err instanceof Error ? err.message : String(err);
      item.state = err instanceof EInvoiceUncertainError ? "uncertain" : "failed";
      return item;
    }
  }
}
