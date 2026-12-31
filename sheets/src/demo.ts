// The demo base ("Cửa hàng mẫu", or "Sample shop" in English, unless SHEETS_DEMO_BASE_NAME names it): three lists a small shop might keep (supplier stock, competitor prices, a content
// calendar) for a made-up stationery shop, with placeholder suppliers and competitors and example.com links. Never
// real data. Amounts are in VND, the kit's default locale. Seeded once per workspace; a second call returns the base
// already there.
import type { SheetBase } from "./contracts/sheets.ts";
import type { SheetImportData } from "./contracts/sheet-import.ts";
import { sheetImportDataSchema } from "./contracts/sheet-import.ts";
import { DEMO_BASE_NAME } from "./names.ts";
import type { PostgresSheetsStore, RequestActor } from "./store.ts";

export { DEMO_BASE_NAME };

const vnd = (dong: number) => ({ amountMicros: dong * 1_000_000, currencyCode: "VND" });
const link = (url: string) => ({ primaryLinkUrl: url, primaryLinkLabel: "", secondaryLinks: [] });
const opt = (labels: string[], colors: string[]) => labels.map((label, i) => ({ value: `OPT_${i + 1}`, label, color: colors[i % colors.length] }));
const pick = (options: { value: string; label: string }[], label: string) => options.find((o) => o.label === label)!.value;

type Lang = "vi" | "en";
type Stock = [string, string, string, number, number, number, string];
type Price = [string, string, number, number, string, number];
type Post = [string, string[], number, string, string, string];

/** The demo in each language: the same shop, the same numbers; only the words change. */
const WORDS = {
  vi: {
    suppliers: ["Nhà cung cấp A", "Nhà cung cấp B", "Nhà cung cấp C"],
    competitors: ["Cửa hàng X", "Cửa hàng Y", "Cửa hàng Z"],
    status: ["Ý tưởng", "Đang làm", "Chờ duyệt", "Đã đăng"],
    stock: [
      ["A-SO-01", "Nhà cung cấp A", "Sổ tay A5 kẻ ngang 200 trang", 80, 32_000, 0, ""],
      ["A-BUT-02", "Nhà cung cấp A", "Bút bi xanh (hộp 20 cây)", 0, 45_000, -1, "Hết hàng, hẹn giao thứ Hai"],
      ["B-GIAY-01", "Nhà cung cấp B", "Giấy in A4 70gsm (ram 500 tờ)", 150, 68_000, -2, ""],
      ["B-BIA-04", "Nhà cung cấp B", "Bìa hồ sơ nhựa (xấp 10)", 40, 25_000, -2, "Giá tăng từ tháng sau"],
      ["C-KEP-03", "Nhà cung cấp C", "Kẹp giấy 28mm (hộp 100)", 200, 9_000, -5, ""],
      ["C-DQ-07", "Nhà cung cấp C", "Bút dạ quang (bộ 4 màu)", 0, 38_000, -3, "Ngừng sản xuất?"],
    ] as Stock[],
    prices: [
      ["Sổ tay A5 kẻ ngang 200 trang", "Cửa hàng X", 49_000, 52_000, "https://example.com/gia/so-tay-a5", 0],
      ["Sổ tay A5 kẻ ngang 200 trang", "Cửa hàng Y", 55_000, 52_000, "https://example.com/gia/so-tay-a5-y", 0],
      ["Giấy in A4 70gsm (ram 500 tờ)", "Cửa hàng Z", 85_000, 89_000, "https://example.com/gia/giay-a4", -1],
      ["Bút bi xanh (hộp 20 cây)", "Cửa hàng X", 62_000, 65_000, "https://example.com/gia/but-bi", -2],
      ["Bút dạ quang (bộ 4 màu)", "Cửa hàng Y", 59_000, 55_000, "https://example.com/gia/but-da-quang", -2],
    ] as Price[],
    posts: [
      ["5 cách sắp xếp bàn làm việc gọn gàng", ["Facebook", "Website"], 1, "Đang làm", "An", ""],
      ["Mở hộp bộ bút dạ quang mới", ["TikTok"], 2, "Chờ duyệt", "Bình", ""],
      ["Khuyến mãi mùa tựu trường", ["Facebook", "Email"], 3, "Ý tưởng", "An", ""],
      ["Chọn giấy in cho văn phòng", ["Website"], -2, "Đã đăng", "Chi", "https://example.com/blog/giay-in"],
      ["Livestream: trang trí sổ tay trong 10 phút", ["TikTok", "Facebook"], 6, "Ý tưởng", "Bình", ""],
    ] as Post[],
    tables: ["Tồn kho NCC", "Theo dõi giá đối thủ", "Lịch nội dung"],
    stockColumns: ["Mã hàng NCC", "Nhà cung cấp", "Tên hàng NCC", "Tồn NCC", "Giá nhập", "Cập nhật", "Ghi chú"],
    priceColumns: ["Sản phẩm", "Đối thủ", "Giá đối thủ", "Giá mình", "Link", "Ngày kiểm"],
    postColumns: ["Tiêu đề", "Kênh", "Ngày đăng", "Trạng thái", "Phụ trách", "Link bài"],
    sku: { label: "Sản phẩm (SKU)", description: "Sản phẩm trong ERP mà dòng hàng NCC này khớp với" },
    gap: { label: "Chênh lệch", expression: "{Giá mình} - {Giá đối thủ}", description: "Dương: mình đắt hơn đối thủ" },
    initials: "CM",
  },
  en: {
    suppliers: ["Supplier A", "Supplier B", "Supplier C"],
    competitors: ["Shop X", "Shop Y", "Shop Z"],
    status: ["Idea", "In progress", "Waiting for review", "Published"],
    stock: [
      ["A-NB-01", "Supplier A", "A5 lined notebook, 200 pages", 80, 32_000, 0, ""],
      ["A-PEN-02", "Supplier A", "Blue ballpoint pens (box of 20)", 0, 45_000, -1, "Out of stock, delivery promised for Monday"],
      ["B-PAP-01", "Supplier B", "A4 printer paper 70gsm (ream of 500)", 150, 68_000, -2, ""],
      ["B-FOL-04", "Supplier B", "Plastic document folders (pack of 10)", 40, 25_000, -2, "Price goes up next month"],
      ["C-CLIP-03", "Supplier C", "Paper clips 28mm (box of 100)", 200, 9_000, -5, ""],
      ["C-HL-07", "Supplier C", "Highlighters (set of 4 colours)", 0, 38_000, -3, "Discontinued?"],
    ] as Stock[],
    prices: [
      ["A5 lined notebook, 200 pages", "Shop X", 49_000, 52_000, "https://example.com/price/a5-notebook", 0],
      ["A5 lined notebook, 200 pages", "Shop Y", 55_000, 52_000, "https://example.com/price/a5-notebook-y", 0],
      ["A4 printer paper 70gsm (ream of 500)", "Shop Z", 85_000, 89_000, "https://example.com/price/a4-paper", -1],
      ["Blue ballpoint pens (box of 20)", "Shop X", 62_000, 65_000, "https://example.com/price/ballpoint-pens", -2],
      ["Highlighters (set of 4 colours)", "Shop Y", 59_000, 55_000, "https://example.com/price/highlighters", -2],
    ] as Price[],
    posts: [
      ["5 ways to keep a tidy desk", ["Facebook", "Website"], 1, "In progress", "Alex", ""],
      ["Unboxing the new highlighter set", ["TikTok"], 2, "Waiting for review", "Sam", ""],
      ["Back-to-school sale", ["Facebook", "Email"], 3, "Idea", "Alex", ""],
      ["Choosing printer paper for the office", ["Website"], -2, "Published", "Chris", "https://example.com/blog/printer-paper"],
      ["Livestream: decorate a notebook in 10 minutes", ["TikTok", "Facebook"], 6, "Idea", "Sam", ""],
    ] as Post[],
    tables: ["Supplier stock", "Competitor prices", "Content calendar"],
    stockColumns: ["Supplier SKU", "Supplier", "Supplier item name", "Supplier stock", "Cost price", "Updated", "Notes"],
    priceColumns: ["Product", "Competitor", "Competitor price", "Our price", "Link", "Checked on"],
    postColumns: ["Title", "Channel", "Post date", "Status", "Owner", "Post link"],
    sku: { label: "Product (SKU)", description: "The ERP product this supplier line matches" },
    gap: { label: "Price gap", expression: "{Our price} - {Competitor price}", description: "Positive: we are dearer than the competitor" },
    initials: "SS",
  },
} satisfies Record<Lang, unknown>;
const CHANNEL_NAMES = ["Facebook", "TikTok", "Email", "Website"];

export function demoData(today = new Date(), name = DEMO_BASE_NAME, lang: Lang = "vi"): SheetImportData {
  const w = WORDS[lang];
  const SUPPLIERS = opt(w.suppliers, ["blue", "green", "orange"]);
  const COMPETITORS = opt(w.competitors, ["red", "yellow", "sky"]);
  const CHANNELS = opt(CHANNEL_NAMES, ["blue", "pink", "sky", "gray"]);
  const STATUS = opt(w.status, ["gray", "yellow", "orange", "green"]);
  const day = (offset: number) => new Date(today.getTime() + offset * 86_400_000).toISOString().slice(0, 10);
  const [sc, pc, cc] = [w.stockColumns, w.priceColumns, w.postColumns];
  return sheetImportDataSchema.parse({
    source: "csv",
    name,
    tables: [
      {
        sourceId: "stock", name: w.tables[0],
        columns: [
          { label: sc[0], type: "text" },
          { label: sc[1], type: "select", options: SUPPLIERS },
          { label: sc[2], type: "text" },
          { label: sc[3], type: "number" },
          { label: sc[4], type: "currency", config: { currencyCode: "VND", decimals: 0 } },
          { label: sc[5], type: "date" },
          { label: sc[6], type: "longText" },
        ],
        rows: w.stock.map((r, i) => ({ sourceId: String(i), cells: [r[0], pick(SUPPLIERS, r[1]), r[2], r[3], vnd(r[4]), day(r[5]), r[6] || null] })),
      },
      {
        sourceId: "prices", name: w.tables[1],
        columns: [
          { label: pc[0], type: "text" },
          { label: pc[1], type: "select", options: COMPETITORS },
          { label: pc[2], type: "currency", config: { currencyCode: "VND", decimals: 0 } },
          { label: pc[3], type: "currency", config: { currencyCode: "VND", decimals: 0 } },
          { label: pc[4], type: "links" },
          { label: pc[5], type: "date" },
        ],
        rows: w.prices.map((r, i) => ({ sourceId: String(i), cells: [r[0], pick(COMPETITORS, r[1]), vnd(r[2]), vnd(r[3]), link(r[4]), day(r[5])] })),
      },
      {
        sourceId: "content", name: w.tables[2],
        columns: [
          { label: cc[0], type: "text" },
          { label: cc[1], type: "multiSelect", options: CHANNELS },
          { label: cc[2], type: "date" },
          { label: cc[3], type: "select", options: STATUS },
          { label: cc[4], type: "text" },
          { label: cc[5], type: "links" },
        ],
        rows: w.posts.map((r, i) => ({ sourceId: String(i), cells: [r[0], r[1].map((k) => pick(CHANNELS, k)), day(r[2]), pick(STATUS, r[3]), r[4], r[5] ? link(r[5]) : null] })),
      },
    ],
  });
}

/** Seeds the demo base for this workspace once, under `name`: the three tables, a price-gap formula and the SKU field,
 *  in the screen's language (`lang`; Vietnamese unless the screen asks for English). */
export async function seedDemo(store: PostgresSheetsStore, actor: RequestActor, name = DEMO_BASE_NAME, lang: Lang = "vi"): Promise<SheetBase> {
  const w = WORDS[lang];
  const existing = (await store.listBases(actor)).find((base) => base.name === name);
  if (existing) return existing;
  return store.withTransaction(async (client) => {
    await client.query("SELECT pg_advisory_xact_lock(hashtext('sheets:demo:' || $1))", [actor.workspaceId]);
    const again = (await store.listBases(actor, client)).find((base) => base.name === name);
    if (again) return again;
    const result = await store.importBase(actor, demoData(new Date(), name, lang), client);
    const [stockId, pricesId] = result.tableIds;
    await store.createColumn(actor, stockId!, { label: w.sku.label, type: "erpRecord", config: { erpKind: store.lookupKind }, description: w.sku.description }, client);
    await store.createColumn(actor, pricesId!, { label: w.gap.label, type: "formula", config: { expression: w.gap.expression }, description: w.gap.description }, client);
    await store.updateBase(actor, result.base.id, { color: "teal", initials: w.initials }, client);
    return (await store.listBases(actor, client)).find((base) => base.id === result.base.id) ?? result.base;
  });
}
