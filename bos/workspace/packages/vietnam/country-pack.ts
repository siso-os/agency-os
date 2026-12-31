// Vietnam regional pack implementing the workspace's country-neutral CountryPack port.
import { ADMIN_2025_SOURCE, tidyLegacyAddress, type WardTable } from "./admin-vn.ts";
import { createGhtkAdapter } from "./carriers/ghtk.ts";
import { createVtpAdapter } from "./carriers/vtp.ts";
import { EINVOICE_SOURCES } from "./einvoice-queue.ts";
import { fetchVcbRates, lookupTaxId, VCB_FX_SOURCE, type FxRateRow, type HttpGet } from "./lookup-vn.ts";
import { calculateVietnamPayroll, PAYROLL_SOURCES, type PayrollCalcInput } from "./payroll-vn.ts";
import { vietnamStatements } from "./statement-vn.ts";
import { buildReceiptTransferQr, confirmTransferArrival, reverseTransferArrival } from "./vietqr-confirm.ts";

export interface CreateVietnamPackOptions {
  /** Optional host SheetJS `read` function for XLS/XLSX/CSV bank statement previewing. */
  readWorkbook?: Parameters<typeof vietnamStatements>[0];
  /** Optional official post-July-2025 ward table + legacy ward mapping table. */
  wardTable?: WardTable;
  /** Optional HTTP GET adapter for MST lookup and Vietcombank daily FX XML. */
  httpGet?: HttpGet;
  /** Optional env reader (defaults to `process.env`). */
  env?: (name: string) => string | undefined;
  /**
   * Payroll and e-invoice remain OFF by default until an accountant signs off on the tenant's
   * statutory rates, wage region, and certified e-invoice provider.
   */
  accountantApproved?: {
    readonly payroll?: boolean;
    readonly einvoice?: boolean;
  };
}

const ACCOUNTANT_NOTICE = {
  en: "Off by default — requires an accountant's sign-off before enabling.",
  vi: "Mặc định tắt — cần kế toán xác nhận trước khi bật.",
} as const;

/**
 * Create the Vietnam CountryPack object for `serve({ countryPack })` and `source.countryPack`.
 * Keeps Agency OS completely free of Vietnam-specific code or imports.
 */
export function createVietnamCountryPack(options: CreateVietnamPackOptions = {}) {
  const bankRegion = options.readWorkbook ? vietnamStatements(options.readWorkbook) : undefined;
  const payrollEnabled = Boolean(options.accountantApproved?.payroll);
  const einvoiceEnabled = Boolean(options.accountantApproved?.einvoice);
  return {
    id: "pack-vn-sea",
    name: "Vietnam",
    currency: "VND",
    ...(bankRegion ? { bankRegion } : {}),
    transferQr: {
      build: buildReceiptTransferQr,
      confirmArrival: confirmTransferArrival,
      reverseArrival: reverseTransferArrival,
    },
    addresses: {
      source: ADMIN_2025_SOURCE,
      clean: (input: Parameters<typeof tidyLegacyAddress>[0]) => tidyLegacyAddress(input, options.wardTable),
    },
    carriers: {
      ghtk: createGhtkAdapter,
      vtp: createVtpAdapter,
    },
    carrierDefs: [
      {
        id: "ghtk",
        name: "GHTK",
        envToken: "SHIP_GHTK_TOKEN",
        envClientSource: "SHIP_GHTK_CLIENT_SOURCE",
        track: "https://i.ghtk.vn/{code}",
        days: 7,
      },
      {
        id: "vtp",
        name: "Viettel Post",
        envToken: "SHIP_VTP_TOKEN",
        track: "https://viettelpost.com.vn/tra-cuu-hanh-trinh-don/?id={code}",
        days: 7,
      },
    ],
    taxLookup: {
      lookup: (taxId: string, lookupOpts?: { kind?: "company" | "person"; lastKnown?: { legalName?: string; address?: string; fetchedAt: string } }) =>
        lookupTaxId(taxId, { ...lookupOpts, httpGet: options.httpGet, env: options.env }),
    },
    fxRates: {
      source: VCB_FX_SOURCE,
      fetch: (lastKnown?: readonly FxRateRow[]) =>
        fetchVcbRates({ lastKnown, httpGet: options.httpGet, env: options.env }),
    },
    einvoice: {
      enabled: einvoiceEnabled,
      requiresAccountantApproval: true as const,
      approvalNotice: ACCOUNTANT_NOTICE,
      sources: EINVOICE_SOURCES,
      standIn: options.env?.("NODE_ENV") !== "production" && options.env?.("LIVE") !== "1",
    },
    payroll: {
      enabled: payrollEnabled,
      requiresAccountantApproval: true as const,
      approvalNotice: ACCOUNTANT_NOTICE,
      sources: PAYROLL_SOURCES,
      calculate: (input: PayrollCalcInput) => {
        if (!payrollEnabled) {
          throw new Error("Vietnam payroll is off and requires an accountant's sign-off before use");
        }
        return calculateVietnamPayroll(input);
      },
    },
  };
}
