export type VatRate = 0 | 5 | 8 | 10 | "exempt" | "non-taxable";
export type TaxLine = { sku: string; quantity: bigint; currency: string; netMinor: bigint };
export type TaxHook = (line: TaxLine) => bigint;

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

type Party = { name: string; address: string; taxId?: string };
export interface InvoiceInput {
  series: string;
  number: string;
  issued: string;
  seller: Party & { taxId: string };
  buyer: Party;
  paymentMethod: string;
  totalInWords: string;
  lines: readonly {
    description: string; unit: string; quantity: bigint; unitMinor: bigint;
    discountMinor?: bigint; inclusive?: boolean; rate: VatRate;
  }[];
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

// Unsigned VAT invoice data. Only fixed element names enter the serializer.
export function circular78Payload(input: InvoiceInput) {
  if (!input.lines.length || typeof input.number !== "string" || !/^\d{1,8}$/.test(input.number) ||
      BigInt(input.number) === 0n) throw new RangeError("Invalid invoice");
  const groups = new Map<string, { net: bigint; tax: bigint }>();
  let net = 0n, tax = 0n;
  const HHDVu = input.lines.map((line, i) => {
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
  const { seller, buyer } = input;
  return { HDon: { DLHDon: {
    TTChung: {
      PBan: "2.0.1", THDon: "Hóa đơn giá trị gia tăng", KHMSHDon: "1",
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
