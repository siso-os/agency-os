import { isValidVnTaxId, normalizeVnTaxId } from "./lookup-vn.ts";

export type VatRate = 0 | 5 | 8 | 10 | "exempt" | "non-taxable";
export type TaxLine = { sku: string; quantity: bigint; currency: string; netMinor: bigint };
export type TaxHook = (line: TaxLine) => bigint;

/** Official XML data format versions (Circular 78/2021 vs Circular 32/2025). */
export const CIRCULAR_78_XML_VERSION = "2.0.1";
export const CIRCULAR_32_XML_VERSION = "2.1.0";
export const CIRCULAR_32_EFFECTIVE = "2025-06-01";
export const DECREE_70_EFFECTIVE = "2025-06-01";

export const VN_EINVOICE_REGULATION_C78 = {
  id: "Circular 78/2021/TT-BTC",
  decree: "Decree 123/2020/NĐ-CP",
  xmlVersion: CIRCULAR_78_XML_VERSION,
  effective: "2022-07-01",
  until: "2025-05-31",
} as const;

export const VN_EINVOICE_REGULATION_C32 = {
  id: "Circular 32/2025/TT-BTC",
  decree: "Decree 70/2025/NĐ-CP",
  xmlVersion: CIRCULAR_32_XML_VERSION,
  effective: CIRCULAR_32_EFFECTIVE,
} as const;

/**
 * Circular 32/2025/TT-BTC invoice form codes (`KHMSHDon`):
 * 1: VAT, 2: Sales, 3: Public assets, 4: National reserve, 5: Other (stamps/tickets/cards),
 * 6: Internal transport / consignment, 7: E-commerce invoice (new under Circular 32/2025).
 */
export const INVOICE_FORM_CODES = ["1", "2", "3", "4", "5", "6", "7"] as const;
export type InvoiceFormCode = (typeof INVOICE_FORM_CODES)[number];

/**
 * Circular 32/2025/TT-BTC 4th character of the 6-char series (`KHHDon`):
 * T: registered, D: special/public, L: per-occurrence, M: POS cash register connected to tax authority,
 * N: internal transport, B: consignment, G: VAT stamp/ticket/card, H: sales stamp/ticket/card,
 * X: e-commerce (paired with form code 7).
 */
export const INVOICE_SERIES_TYPE_CODES = ["T", "D", "L", "M", "N", "B", "G", "H", "X"] as const;
export type InvoiceSeriesTypeCode = (typeof INVOICE_SERIES_TYPE_CODES)[number];

const INVOICE_TITLES: Readonly<Record<InvoiceFormCode, string>> = {
  "1": "Hóa đơn giá trị gia tăng",
  "2": "Hóa đơn bán hàng",
  "3": "Hóa đơn bán tài sản công",
  "4": "Hóa đơn bán hàng dự trữ quốc gia",
  "5": "Các loại hóa đơn khác",
  "6": "Phiếu xuất kho kiêm vận chuyển nội bộ",
  "7": "Hóa đơn thương mại điện tử",
};

const FORM_CODE_SET = new Set<string>(INVOICE_FORM_CODES);
const SERIES_PATTERN = /^([CK])(\d{2})([TDLMNBGHX])([A-Z0-9]{2})$/;

export interface ParsedVnInvoiceSeries {
  readonly formCode: InvoiceFormCode;
  readonly series: string;
  readonly fullSymbol: string;
  readonly taxAuthorityCoded: boolean;
  readonly yearTwoDigit: string;
  readonly typeCode: InvoiceSeriesTypeCode;
  readonly sellerCode: string;
  /** True when series uses `M` (POS cash register connected to tax authority under Circular 32 / Decree 70). */
  readonly isCashRegisterPos: boolean;
  /** True when series uses `X` (e-commerce invoice under Circular 32/2025). */
  readonly isEcommerce: boolean;
}

/** Validate and parse a Vietnam Circular 32/2025 invoice symbol (`C25MAA`, `1C25MAA`, `7K25XAA`, etc.). */
export function parseVnInvoiceSeries(
  rawSeries: string,
  explicitFormCode?: InvoiceFormCode,
): ParsedVnInvoiceSeries {
  if (typeof rawSeries !== "string" || !rawSeries.trim()) {
    throw new RangeError("Invalid invoice series");
  }
  const cleaned = rawSeries.trim().toUpperCase();
  let formCode: InvoiceFormCode | undefined = explicitFormCode;
  let body = cleaned;
  if (/^[1-7][CK]\d{2}/.test(cleaned)) {
    const prefix = cleaned[0] as InvoiceFormCode;
    if (explicitFormCode && explicitFormCode !== prefix) {
      throw new RangeError("Invoice form code conflicts with series prefix");
    }
    formCode = prefix;
    body = cleaned.slice(1);
  }
  const match = SERIES_PATTERN.exec(body);
  if (!match) {
    throw new RangeError(`Invalid Circular 32 invoice series: ${rawSeries}`);
  }
  const [, codeFlag, yearTwoDigit, typeCodeRaw, sellerCode] = match;
  const typeCode = typeCodeRaw as InvoiceSeriesTypeCode;
  const resolvedForm: InvoiceFormCode = formCode ?? (typeCode === "X" ? "7" : typeCode === "N" || typeCode === "B" ? "6" : "1");
  if (!FORM_CODE_SET.has(resolvedForm)) {
    throw new RangeError(`Invalid invoice form code: ${String(resolvedForm)}`);
  }
  if (resolvedForm === "7" && typeCode !== "X") {
    throw new RangeError("E-commerce form code 7 requires series type X");
  }
  if (typeCode === "X" && resolvedForm !== "7") {
    throw new RangeError("Series type X requires e-commerce form code 7");
  }
  if (resolvedForm === "6" && typeCode !== "N" && typeCode !== "B") {
    throw new RangeError("Internal transfer/consignment form code 6 requires series type N or B");
  }
  if ((typeCode === "N" || typeCode === "B") && resolvedForm !== "6") {
    throw new RangeError(`Series type ${typeCode} requires form code 6`);
  }
  if (typeCode === "M" && resolvedForm !== "1" && resolvedForm !== "2" && resolvedForm !== "5") {
    throw new RangeError("POS cash-register M series is only valid for form codes 1, 2, or 5");
  }
  if ((typeCode === "G" || typeCode === "H") && resolvedForm !== "5") {
    throw new RangeError(`Series type ${typeCode} requires form code 5`);
  }
  return {
    formCode: resolvedForm,
    series: body,
    fullSymbol: `${resolvedForm}${body}`,
    taxAuthorityCoded: codeFlag === "C",
    yearTwoDigit: yearTwoDigit!,
    typeCode,
    sellerCode: sellerCode!,
    isCashRegisterPos: typeCode === "M",
    isEcommerce: typeCode === "X",
  };
}

/** Validate and normalize a Vietnam MST (10-digit enterprise or 10-3 branch) including Circular 105/2020 mod-11 check digit. */
export function validateVnTaxId(raw: string): string {
  if (typeof raw !== "string") throw new RangeError("Invalid tax ID");
  const normalized = normalizeVnTaxId(raw);
  if (!/^\d{10}(?:-\d{3})?$/.test(normalized)) throw new RangeError("Invalid Vietnam tax ID format");
  if (normalized.endsWith("-000")) throw new RangeError("Invalid Vietnam tax ID branch code 000");
  if (!isValidVnTaxId(normalized)) throw new RangeError("Invalid Vietnam tax ID check digit");
  return normalized;
}

/** Validate a 12-digit Vietnam Citizen Identity / Personal ID number (`CCCD` / `<CCCDan>`). */
export function normalizeVnPersonalId(raw: string): string {
  if (typeof raw !== "string") throw new RangeError("Invalid CCCD personal ID");
  const cleaned = raw.trim();
  if (!/^\d{12}$/.test(cleaned)) {
    throw new RangeError("Vietnam personal ID (CCCD) must be exactly 12 digits");
  }
  return cleaned;
}

/** Validate a foreign buyer passport / travel document number (`<SHChieu>`). */
export function normalizePassportNumber(raw: string): string {
  if (typeof raw !== "string") throw new RangeError("Invalid passport number");
  const cleaned = raw.trim().toUpperCase();
  if (!/^[A-Z0-9]{6,20}$/.test(cleaned)) {
    throw new RangeError("Passport number must be 6 to 20 ASCII letters or digits");
  }
  return cleaned;
}

/** Validate a 7-digit Vietnam state budget unit code (`<MDVQHNSach>`). */
export function normalizeBudgetUnitCode(raw: string): string {
  if (typeof raw !== "string") throw new RangeError("Invalid state budget unit code");
  const cleaned = raw.trim();
  if (!/^\d{7}$/.test(cleaned)) {
    throw new RangeError("State budget unit code (MDVQHNSach) must be exactly 7 digits");
  }
  return cleaned;
}

function rateCode(rate: VatRate) {
  switch (rate) {
    case "exempt": case "non-taxable": return "KCT";
    case 0: case 5: case 8: case 10: return rate + "%";
    default: throw new RangeError("Unsupported VAT rate");
  }
}

// Round once on the discounted line basis. A credit reverses the sale's rounding.
export function vatVnd(netMinor: bigint, rate: VatRate): bigint {
  if (typeof netMinor !== "bigint" || BigInt.asIntN(64, netMinor) !== netMinor) throw new TypeError("Expected whole VND");
  if (rateCode(rate) === "KCT") return 0n;
  const scaled = netMinor * BigInt(rate);
  return (scaled + (scaled < 0n ? -50n : 50n)) / 100n;
}

export function createVatHook(rateFor: (sku: string) => VatRate): TaxHook {
  return ({ currency, sku, quantity, netMinor }) => {
    if (currency !== "VND" || typeof quantity !== "bigint" || quantity <= 0n || !sku)
      throw new RangeError("Expected a VND order line");
    return vatVnd(netMinor, rateFor(sku));
  };
}

export type Party = { name: string; address: string; taxId?: string };

export interface BuyerParty {
  name: string;
  /** Optional for POS cash-register (`M` series) or foreign buyers identified by passport + nationality under Decree 70/2025. */
  address?: string;
  taxId?: string;
  /** 12-digit Citizen ID / Personal ID (`CCCD` -> XML `<CCCDan>`). */
  personalId?: string;
  /** Foreign buyer passport number (XML `<SHChieu>`). */
  passportNumber?: string;
  /** Foreign buyer nationality (XML `<QGia>`, required when `passportNumber` is provided). */
  nationality?: string;
  /** 7-digit state budget unit code (XML `<MDVQHNSach>`). */
  budgetUnitCode?: string;
}

/** Decree 70/2025 Art. 19 written agreement / notification record required before adjusting or replacing an issued invoice. */
export interface WrittenAgreementInput {
  documentNo: string;
  signedDate: string;
  reason: string;
  buyerSigned?: boolean;
  noticeMethod?: "written_agreement" | "direct_notice" | "website_notice";
}

export interface InvoiceCorrectionRef {
  kind: "replace" | "adjust";
  originalFormCode: InvoiceFormCode;
  originalSeries: string;
  originalNumber: string;
  originalIssued: string;
  writtenAgreement?: WrittenAgreementInput;
}

export interface InvoiceLineInput {
  description: string;
  unit: string;
  quantity: bigint;
  unitMinor: bigint;
  discountMinor?: bigint;
  inclusive?: boolean;
  rate: VatRate;
}

export interface InvoiceInput {
  series: string;
  number: string;
  issued: string;
  seller: Party & { taxId: string };
  buyer: Party;
  paymentMethod: string;
  totalInWords: string;
  lines: readonly InvoiceLineInput[];
}

export interface Circular32InvoiceInput {
  formCode?: InvoiceFormCode;
  series: string;
  number: string;
  issued: string;
  seller: Party & { taxId: string };
  buyer: BuyerParty;
  paymentMethod: string;
  totalInWords: string;
  lines: readonly InvoiceLineInput[];
  /** Optional POS cash-register device registration code when issuing an `M` series invoice. */
  cashRegisterCode?: string;
  /** Decree 70/2025 Art. 19 replacement (`TCHDon=1`) or adjustment (`TCHDon=2`) reference + written agreement. */
  correction?: InvoiceCorrectionRef;
}

function xmlText(value: string) {
  if (typeof value !== "string" || !value.trim() || /[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/u.test(value))
    throw new RangeError("Invalid invoice text");
  return value;
}

export function calendarDay(value: string) {
  if (typeof value !== "string" || !/^\d{4}-\d\d-\d\d$/.test(value) || value.startsWith("0000") ||
      new Date(value).toISOString().slice(0, 10) !== value) throw new RangeError("Invalid date");
  return value;
}

function computeInvoiceLines(lines: readonly InvoiceLineInput[]) {
  if (!lines.length) throw new RangeError("Invalid invoice");
  const groups = new Map<string, { net: bigint; tax: bigint }>();
  let net = 0n, tax = 0n;
  const HHDVu = lines.map((line, i) => {
    const { quantity, unitMinor, discountMinor = 0n, rate } = line;
    if (typeof quantity !== "bigint" || quantity <= 0n || typeof unitMinor !== "bigint" ||
        unitMinor < 0n || typeof discountMinor !== "bigint" || discountMinor < 0n ||
        quantity * unitMinor >= 2n ** 63n || discountMinor > quantity * unitMinor) throw new RangeError("Invalid invoice amounts");
    const TSuat = rateCode(rate);
    const discounted = quantity * unitMinor - discountMinor;
    const divisor = TSuat === "KCT" ? 100n : 100n + BigInt(rate);
    const basis = line.inclusive ? (discounted * 100n + divisor / 2n) / divisor : discounted;
    const vat = line.inclusive ? discounted - basis : vatVnd(basis, rate);
    const group = groups.get(TSuat) ?? { net: 0n, tax: 0n };
    group.net += basis;
    group.tax += vat;
    groups.set(TSuat, group);
    net += basis;
    tax += vat;
    if (net + tax >= 2n ** 63n) throw new RangeError("Invoice total out of range");
    return {
      TChat: "1", STT: String(i + 1), THHDVu: xmlText(line.description), DVTinh: xmlText(line.unit),
      SLuong: String(quantity), DGia: String(unitMinor), STCKhau: String(discountMinor),
      ThTien: String(basis), TSuat,
    };
  });
  return { HHDVu, groups, net, tax };
}

function validateWrittenAgreement(
  agreement: WrittenAgreementInput | undefined,
  isB2bBuyer: boolean,
): { documentNo: string; signedDate: string; reason: string; noticeMethod: string } {
  if (!agreement) {
    throw new RangeError(
      isB2bBuyer
        ? "Decree 70/2025 requires a written agreement (Văn bản thỏa thuận) before adjusting or replacing an issued B2B e-invoice"
        : "Decree 70/2025 requires a written agreement or buyer notification record before adjusting or replacing an issued e-invoice",
    );
  }
  const noticeMethod = agreement.noticeMethod ?? "written_agreement";
  if (isB2bBuyer && noticeMethod !== "written_agreement") {
    throw new RangeError("Decree 70/2025 requires a bilateral written agreement for B2B buyers");
  }
  const documentNo = xmlText(agreement.documentNo.trim());
  const signedDate = calendarDay(agreement.signedDate);
  const reason = xmlText(agreement.reason.trim());
  return { documentNo, signedDate, reason, noticeMethod };
}

// Legacy unsigned VAT invoice data (Circular 78/2021, PBan 2.0.1). Preserved for historical compatibility.
export function circular78Payload(input: InvoiceInput) {
  if (!input.lines.length || typeof input.number !== "string" || !/^\d{1,8}$/.test(input.number) ||
      BigInt(input.number) === 0n) throw new RangeError("Invalid invoice");
  const { HHDVu, groups, net, tax } = computeInvoiceLines(input.lines);
  const { seller, buyer } = input;
  return { HDon: { DLHDon: {
    TTChung: {
      PBan: CIRCULAR_78_XML_VERSION, THDon: "Hóa đơn giá trị gia tăng", KHMSHDon: "1",
      KHHDon: xmlText(input.series), SHDon: input.number, NLap: calendarDay(input.issued),
      DVTTe: "VND", TGia: "1", HTTToan: xmlText(input.paymentMethod),
    },
    NDHDon: {
      NBan: { Ten: xmlText(seller.name), MST: xmlText(seller.taxId), DChi: xmlText(seller.address) },
      NMua: { Ten: xmlText(buyer.name), ...(buyer.taxId === undefined ? {} : { MST: xmlText(buyer.taxId) }),
        DChi: xmlText(buyer.address) },
      DSHHDVu: { HHDVu },
      TToan: {
        THTTLTSuat: { LTSuat: Array.from(groups, ([TSuat, group]) => ({
          TSuat, ThTien: String(group.net), TThue: String(group.tax),
        })) },
        TgTCThue: String(net), TgTThue: String(tax), TgTTTBSo: String(net + tax),
        TgTTTBChu: xmlText(input.totalInWords),
      },
    },
  } } };
}

/**
 * Circular 32/2025/TT-BTC & Decree 70/2025/NĐ-CP unsigned e-invoice payload (`PBan: "2.1.0"`).
 * Supports POS cash-register (`M`) and e-commerce (`X` / form `7`) series, buyer MST/CCCD/passport/budget code,
 * Decree 70 written-agreement adjustment/replacement links, and exact BigInt integer VND amounts.
 */
export function circular32Payload(input: Circular32InvoiceInput) {
  if (!input.lines.length || typeof input.number !== "string" || !/^\d{1,8}$/.test(input.number) ||
      BigInt(input.number) === 0n) throw new RangeError("Invalid invoice");
  const issued = calendarDay(input.issued);
  if (issued < CIRCULAR_32_EFFECTIVE) {
    throw new RangeError(`Circular 32/2025 applies from ${CIRCULAR_32_EFFECTIVE}; got ${issued}`);
  }
  const parsedSeries = parseVnInvoiceSeries(input.series, input.formCode);
  const { HHDVu, groups, net, tax } = computeInvoiceLines(input.lines);
  const sellerTaxId = validateVnTaxId(input.seller.taxId);

  const { buyer } = input;
  const buyerTaxId = buyer.taxId !== undefined && buyer.taxId.trim() !== "" ? validateVnTaxId(buyer.taxId) : undefined;
  const buyerPersonalId = buyer.personalId !== undefined && buyer.personalId.trim() !== "" ? normalizeVnPersonalId(buyer.personalId) : undefined;
  const buyerPassport = buyer.passportNumber !== undefined && buyer.passportNumber.trim() !== "" ? normalizePassportNumber(buyer.passportNumber) : undefined;
  const buyerNationality = buyer.nationality !== undefined && buyer.nationality.trim() !== "" ? xmlText(buyer.nationality.trim()) : undefined;
  if (buyerPassport && !buyerNationality) {
    throw new RangeError("Buyer nationality (QGia) is required when passportNumber (SHChieu) is provided");
  }
  if (!buyerPassport && buyerNationality) {
    throw new RangeError("Buyer passportNumber (SHChieu) is required when nationality (QGia) is provided");
  }
  const buyerBudgetUnitCode = buyer.budgetUnitCode !== undefined && buyer.budgetUnitCode.trim() !== ""
    ? normalizeBudgetUnitCode(buyer.budgetUnitCode)
    : undefined;
  const buyerAddress = buyer.address?.trim() ? xmlText(buyer.address.trim()) : undefined;
  const addressOptional = parsedSeries.isCashRegisterPos || Boolean(buyerPassport && buyerNationality);
  if (!buyerAddress && !addressOptional) {
    throw new RangeError("Buyer address is required unless issuing a POS cash-register (M) invoice or foreign buyer with passport");
  }

  const isB2bBuyer = Boolean(buyerTaxId || buyerBudgetUnitCode);
  let TTHDLQuan: Record<string, string> | undefined;
  const extraFields: Array<{ TTrg: string; KDLieu: string; DLieu: string }> = [];

  if (input.cashRegisterCode !== undefined && input.cashRegisterCode.trim() !== "") {
    if (!parsedSeries.isCashRegisterPos) {
      throw new RangeError("cashRegisterCode is only valid on POS cash-register M series invoices");
    }
    extraFields.push({ TTrg: "MaMayTinhTien", KDLieu: "string", DLieu: xmlText(input.cashRegisterCode.trim()) });
  }

  if (input.correction) {
    const corr = input.correction;
    if (corr.kind !== "replace" && corr.kind !== "adjust") {
      throw new RangeError("Correction kind must be replace or adjust");
    }
    const origParsed = parseVnInvoiceSeries(corr.originalSeries, corr.originalFormCode);
    if (!/^\d{1,8}$/.test(corr.originalNumber) || BigInt(corr.originalNumber) === 0n) {
      throw new RangeError("Invalid original invoice number");
    }
    const origIssued = calendarDay(corr.originalIssued);
    const agreement = validateWrittenAgreement(corr.writtenAgreement, isB2bBuyer);
    TTHDLQuan = {
      TCHDon: corr.kind === "replace" ? "1" : "2",
      LHDCLQuan: "1",
      KHMSHDCLQuan: origParsed.formCode,
      KHHDCLQuan: origParsed.series,
      SHDCLQuan: corr.originalNumber,
      NLHDCLQuan: origIssued,
    };
    extraFields.push(
      { TTrg: "VBTT_So", KDLieu: "string", DLieu: agreement.documentNo },
      { TTrg: "VBTT_Ngay", KDLieu: "date", DLieu: agreement.signedDate },
      { TTrg: "VBTT_LyDo", KDLieu: "string", DLieu: agreement.reason },
      { TTrg: "VBTT_HinhThuc", KDLieu: "string", DLieu: agreement.noticeMethod },
    );
  }

  const TTChung: Record<string, unknown> = {
    PBan: CIRCULAR_32_XML_VERSION,
    THDon: INVOICE_TITLES[parsedSeries.formCode],
    KHMSHDon: parsedSeries.formCode,
    KHHDon: parsedSeries.series,
    SHDon: input.number,
    NLap: issued,
    DVTTe: "VND",
    TGia: "1",
    HTTToan: xmlText(input.paymentMethod),
    ...(TTHDLQuan ? { TTHDLQuan } : {}),
    ...(extraFields.length ? { TTKhac: { TTin: extraFields } } : {}),
  };

  const NMua: Record<string, string> = {
    Ten: xmlText(buyer.name),
    ...(buyerTaxId ? { MST: buyerTaxId } : {}),
    ...(buyerPersonalId ? { CCCDan: buyerPersonalId } : {}),
    ...(buyerPassport ? { SHChieu: buyerPassport, QGia: buyerNationality! } : {}),
    ...(buyerBudgetUnitCode ? { MDVQHNSach: buyerBudgetUnitCode } : {}),
    ...(buyerAddress ? { DChi: buyerAddress } : {}),
  };

  return {
    HDon: {
      DLHDon: {
        TTChung,
        NDHDon: {
          NBan: { Ten: xmlText(input.seller.name), MST: sellerTaxId, DChi: xmlText(input.seller.address) },
          NMua,
          DSHHDVu: { HHDVu },
          TToan: {
            THTTLTSuat: {
              LTSuat: Array.from(groups, ([TSuat, group]) => ({
                TSuat, ThTien: String(group.net), TThue: String(group.tax),
              })),
            },
            TgTCThue: String(net),
            TgTThue: String(tax),
            TgTTTBSo: String(net + tax),
            TgTTTBChu: xmlText(input.totalInWords),
          },
        },
      },
    },
  };
}

function elements(record: object): string {
  return Object.entries(record).map(([tag, value]) => {
    const items: unknown[] = Array.isArray(value) ? value : [value];
    return items.map(item => {
      const body = typeof item === "string"
        ? item.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
          .replaceAll('"', "&quot;").replaceAll("'", "&apos;").replaceAll("\r", "&#13;")
        : elements(item as object);
      return "<" + tag + ">" + body + "</" + tag + ">";
    }).join("");
  }).join("");
}

export function circular78Xml(input: InvoiceInput): string {
  return '<?xml version="1.0" encoding="UTF-8"?>' + elements(circular78Payload(input));
}

export function circular32Xml(input: Circular32InvoiceInput): string {
  return '<?xml version="1.0" encoding="UTF-8"?>' + elements(circular32Payload(input));
}

export interface ParsedEinvoiceLineXml {
  readonly lineNo: number;
  readonly description: string;
  readonly unit: string;
  readonly quantity: bigint;
  readonly unitMinor: bigint;
  readonly discountMinor: bigint;
  readonly netMinor: bigint;
  readonly rateCode: string;
}

export interface ParsedEinvoiceXml {
  readonly regulation: "CIRCULAR_78_2021" | "CIRCULAR_32_2025";
  readonly xmlVersion: "2.0.1" | "2.1.0";
  readonly formCode: string;
  readonly series: string;
  readonly isCashRegisterPos: boolean;
  readonly number: string;
  readonly issued: string;
  readonly currency: string;
  readonly paymentMethod: string;
  readonly seller: { readonly name: string; readonly taxId: string; readonly address: string };
  readonly buyer: {
    readonly name: string;
    readonly taxId?: string;
    readonly personalId?: string;
    readonly passportNumber?: string;
    readonly nationality?: string;
    readonly budgetUnitCode?: string;
    readonly address?: string;
  };
  readonly lines: readonly ParsedEinvoiceLineXml[];
  readonly totalNetMinor: bigint;
  readonly totalVatMinor: bigint;
  readonly grandTotalMinor: bigint;
  readonly totalInWords: string;
  readonly correction?: {
    readonly kind: "replace" | "adjust";
    readonly originalFormCode: string;
    readonly originalSeries: string;
    readonly originalNumber: string;
    readonly originalIssued: string;
  };
}

function unescapeXml(raw: string): string {
  return raw
    .replaceAll("&#13;", "\r")
    .replaceAll("&apos;", "'")
    .replaceAll("&quot;", '"')
    .replaceAll("&gt;", ">")
    .replaceAll("&lt;", "<")
    .replaceAll("&amp;", "&");
}

function tagBlock(xml: string, tag: string): string | undefined {
  const m = new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`).exec(xml);
  return m ? m[1] : undefined;
}

function tagText(xml: string, tag: string): string | undefined {
  const raw = tagBlock(xml, tag);
  return raw === undefined ? undefined : unescapeXml(raw);
}

function requireTagText(xml: string, tag: string): string {
  const v = tagText(xml, tag);
  if (v === undefined || !v.trim()) throw new RangeError(`Missing XML tag <${tag}>`);
  return v;
}

function parseWholeVndTag(xml: string, tag: string): bigint {
  const raw = requireTagText(xml, tag).trim();
  if (!/^(0|[1-9]\d{0,18})$/.test(raw)) {
    throw new RangeError(`Expected whole integer VND in <${tag}>; got ${raw}`);
  }
  const value = BigInt(raw);
  if (value >= 2n ** 63n) throw new RangeError(`VND value out of range in <${tag}>`);
  return value;
}

/**
 * Backward-compatible deterministic parser for both legacy Circular 78 (`PBan 2.0.1`)
 * and Circular 32/2025 (`PBan 2.1.0`) e-invoice XML documents. Enforces BigInt whole-VND totals.
 */
export function parseEinvoiceXml(xml: string): ParsedEinvoiceXml {
  if (typeof xml !== "string" || !xml.trim()) throw new RangeError("Empty e-invoice XML");
  const ttChung = tagBlock(xml, "TTChung");
  const nBan = tagBlock(xml, "NBan");
  const nMua = tagBlock(xml, "NMua");
  const dsHh = tagBlock(xml, "DSHHDVu");
  const tToan = tagBlock(xml, "TToan");
  if (!ttChung || !nBan || !nMua || !dsHh || !tToan) {
    throw new RangeError("Malformed e-invoice XML structure");
  }

  const pban = requireTagText(ttChung, "PBan");
  if (pban !== CIRCULAR_78_XML_VERSION && pban !== CIRCULAR_32_XML_VERSION) {
    throw new RangeError(`Unsupported e-invoice XML version PBan=${pban}`);
  }
  const regulation = pban === CIRCULAR_32_XML_VERSION ? "CIRCULAR_32_2025" : "CIRCULAR_78_2021";
  const formCode = requireTagText(ttChung, "KHMSHDon");
  const series = requireTagText(ttChung, "KHHDon");
  const number = requireTagText(ttChung, "SHDon");
  const issued = calendarDay(requireTagText(ttChung, "NLap"));
  const currency = requireTagText(ttChung, "DVTTe");
  if (currency !== "VND") throw new RangeError(`Unsupported invoice currency ${currency}`);
  const paymentMethod = requireTagText(ttChung, "HTTToan");

  let isCashRegisterPos = false;
  if (regulation === "CIRCULAR_32_2025") {
    const parsedSeries = parseVnInvoiceSeries(series, formCode as InvoiceFormCode);
    isCashRegisterPos = parsedSeries.isCashRegisterPos;
  } else {
    isCashRegisterPos = /^[CK]\d{2}M[A-Z0-9]{2}$/.test(series.toUpperCase());
  }

  const seller = {
    name: requireTagText(nBan, "Ten"),
    taxId: requireTagText(nBan, "MST"),
    address: requireTagText(nBan, "DChi"),
  };

  const buyerTaxId = tagText(nMua, "MST");
  const buyerPersonalId = tagText(nMua, "CCCDan");
  const buyerPassport = tagText(nMua, "SHChieu");
  const buyerNationality = tagText(nMua, "QGia");
  const buyerBudgetUnitCode = tagText(nMua, "MDVQHNSach");
  const buyerAddress = tagText(nMua, "DChi");
  if (buyerPersonalId !== undefined) normalizeVnPersonalId(buyerPersonalId);
  if (buyerPassport !== undefined) normalizePassportNumber(buyerPassport);
  if (buyerBudgetUnitCode !== undefined) normalizeBudgetUnitCode(buyerBudgetUnitCode);

  const buyer = {
    name: requireTagText(nMua, "Ten"),
    ...(buyerTaxId !== undefined ? { taxId: buyerTaxId } : {}),
    ...(buyerPersonalId !== undefined ? { personalId: buyerPersonalId } : {}),
    ...(buyerPassport !== undefined ? { passportNumber: buyerPassport } : {}),
    ...(buyerNationality !== undefined ? { nationality: buyerNationality } : {}),
    ...(buyerBudgetUnitCode !== undefined ? { budgetUnitCode: buyerBudgetUnitCode } : {}),
    ...(buyerAddress !== undefined ? { address: buyerAddress } : {}),
  };

  const lineMatches = [...dsHh.matchAll(/<HHDVu>([\s\S]*?)<\/HHDVu>/g)];
  if (!lineMatches.length) throw new RangeError("E-invoice XML contains no line items");
  let summedNet = 0n;
  const lines: ParsedEinvoiceLineXml[] = lineMatches.map((m, idx) => {
    const block = m[1]!;
    const quantity = parseWholeVndTag(block, "SLuong");
    if (quantity <= 0n) throw new RangeError("Line quantity must be positive");
    const unitMinor = parseWholeVndTag(block, "DGia");
    const discountMinor = tagBlock(block, "STCKhau") !== undefined ? parseWholeVndTag(block, "STCKhau") : 0n;
    const netMinor = parseWholeVndTag(block, "ThTien");
    summedNet += netMinor;
    return {
      lineNo: Number(tagText(block, "STT") ?? idx + 1),
      description: requireTagText(block, "THHDVu"),
      unit: requireTagText(block, "DVTinh"),
      quantity,
      unitMinor,
      discountMinor,
      netMinor,
      rateCode: requireTagText(block, "TSuat"),
    };
  });

  const totalNetMinor = parseWholeVndTag(tToan, "TgTCThue");
  const totalVatMinor = parseWholeVndTag(tToan, "TgTThue");
  const grandTotalMinor = parseWholeVndTag(tToan, "TgTTTBSo");
  const totalInWords = requireTagText(tToan, "TgTTTBChu");
  if (summedNet !== totalNetMinor || totalNetMinor + totalVatMinor !== grandTotalMinor) {
    throw new RangeError("E-invoice XML totals do not reconcile with line items");
  }

  let correction: ParsedEinvoiceXml["correction"];
  const corrBlock = tagBlock(ttChung, "TTHDLQuan");
  if (corrBlock) {
    const tc = requireTagText(corrBlock, "TCHDon");
    if (tc !== "1" && tc !== "2") throw new RangeError(`Invalid TCHDon=${tc}`);
    correction = {
      kind: tc === "1" ? "replace" : "adjust",
      originalFormCode: requireTagText(corrBlock, "KHMSHDCLQuan"),
      originalSeries: requireTagText(corrBlock, "KHHDCLQuan"),
      originalNumber: requireTagText(corrBlock, "SHDCLQuan"),
      originalIssued: calendarDay(requireTagText(corrBlock, "NLHDCLQuan")),
    };
  }

  return {
    regulation,
    xmlVersion: pban,
    formCode,
    series,
    isCashRegisterPos,
    number,
    issued,
    currency,
    paymentMethod,
    seller,
    buyer,
    lines,
    totalNetMinor,
    totalVatMinor,
    grandTotalMinor,
    totalInWords,
    ...(correction ? { correction } : {}),
  };
}
