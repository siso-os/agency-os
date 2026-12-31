// The ERP base (0.2.0): the host's lists (BlockHost.datasets; by default stock, a price list and suppliers) copied into
// the block's own tables
// and refreshed in place: matched on the key, only changed values written, new rows added, gone rows removed, columns
// people added beside them kept. Manage only. A host that shares no lists says so (422).
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import type { BlockDataset } from "@siso-blocks/host";
import { DEFAULT_CURRENCY, DEFAULT_ERP_BASE_NAME as ERP_BASE_NAME } from "../src/names.ts";
import { ADMIN, bench, body, counts, STAFF, type Bench } from "./helpers.ts";

const stock = new Map<string, { ten: string; ton: number }>([
  ["SP-001", { ten: "Nồi cơm điện 1.8L", ton: 42 }],
  ["SP-002", { ten: "Bếp điện từ đôi", ton: 0 }],
  ["SP-003", { ten: "Chảo chống dính 26cm", ton: 9 }],
]);
let calls = 0;
async function datasets(kinds: string[]): Promise<BlockDataset[]> {
  calls += 1;
  const all: BlockDataset[] = [
    {
      kind: "stock", name: "Tồn kho", key: "sku",
      fields: [{ key: "sku", label: "SKU", type: "text" }, { key: "ten", label: "Tên hàng", type: "text" }, { key: "ton", label: "Tồn", type: "number" }],
      rows: [...stock].map(([sku, s]) => ({ sku, ten: s.ten, ton: s.ton })),
    },
    {
      kind: "price_list", name: "Bảng giá bán", key: "sku",
      fields: [{ key: "sku", label: "SKU", type: "text" }, { key: "le", label: "Giá lẻ", type: "currency" }],
      rows: [...stock].map(([sku], i) => ({ sku, le: 615_000 + i * 1000 })),
    },
    {
      kind: "suppliers", name: "Nhà cung cấp", key: "ma",
      fields: [{ key: "ma", label: "Mã NCC", type: "text" }, { key: "ten", label: "Tên nhà cung cấp", type: "text" }, { key: "active", label: "Đang giao dịch", type: "boolean" }],
      rows: [{ ma: "NCC0001", ten: "Nhà cung cấp A", active: true }],
    },
    { kind: "cost", name: "never asked for", key: "sku", fields: [{ key: "sku", label: "SKU", type: "text" }], rows: [{ sku: "x" }] },
  ];
  return all.filter((d) => kinds.includes(d.kind));
}

let b: Bench;
let bare: Bench;
beforeAll(async () => {
  b = await bench({ datasets });
  bare = await bench();
});
afterAll(async () => {
  await b?.close();
  await bare?.close();
});
const admin = () => b.as(ADMIN);

async function rows(tableId: string) {
  return (await admin().data(admin().get(`/tables/${tableId}/records?limit=200`))).records as Array<Record<string, any>>;
}

describe("ERP base", () => {
  test("staff cannot make it (403, nothing written); a host without lists answers 422", async () => {
    const before = await counts(b.db.pool);
    expect((await b.as(STAFF).post("/erp/sync")).status).toBe(403);
    expect(await counts(b.db.pool)).toEqual(before);
    expect((await b.as(STAFF).data(b.as(STAFF).get("/me"))).erpBase).toBe(true);
    expect((await bare.as(ADMIN).data(bare.as(ADMIN).get("/me"))).erpBase).toBe(false);
    const none = await bare.as(ADMIN).post("/erp/sync");
    expect(none.status).toBe(422);
    expect((await body(none)).error?.message).toMatch(/no ERP lists/);
  });

  test("the first sync makes one base with the three lists, typed; the second changes nothing", async () => {
    const first = await admin().data(admin().post("/erp/sync"));
    expect(first.created).toBe(true);
    expect(first.base.name).toBe(ERP_BASE_NAME);
    expect(first.tables.map((t: { kind: string }) => t.kind)).toEqual(["stock", "price_list", "suppliers"]);
    expect(first.tables.map((t: { added: number }) => t.added)).toEqual([3, 3, 1]);
    const tables = await admin().data(admin().get(`/tables?baseId=${first.base.id}`));
    expect(tables.map((t: { labelPlural: string }) => t.labelPlural)).toEqual(["Tồn kho", "Bảng giá bán", "Nhà cung cấp"]);
    const price = tables[1];
    const priceRows = await rows(price.id);
    const le = price.columns.find((c: { label: string }) => c.label === "Giá lẻ");
    expect(le.type).toBe("currency");
    expect(priceRows.map((r) => r[le.key])).toContainEqual({ amountMicros: 615_000_000_000, currencyCode: DEFAULT_CURRENCY });
    expect(tables[0].columns.find((c: { isLabel: boolean }) => c.isLabel).label).toBe("SKU");

    const again = await admin().data(admin().post("/erp/sync"));
    expect(again.created).toBe(false);
    expect(again.base.id).toBe(first.base.id);
    expect(again.tables.map((t: { added: number; updated: number; removed: number }) => t.added + t.updated + t.removed)).toEqual([0, 0, 0]);
    expect((await admin().data(admin().get("/bases"))).filter((x: { name: string }) => x.name === ERP_BASE_NAME)).toHaveLength(1);
  });

  test("a refresh updates changed stock, adds a new SKU, removes a gone one, and keeps a column people added", async () => {
    const first = await admin().data(admin().post("/erp/sync"));
    const stockTable = first.tables[0].tableId;
    const note = await admin().data(admin().post(`/tables/${stockTable}/columns`, { label: "Ghi chú kho", type: "text" }));
    const table = await admin().data(admin().get(`/tables/${stockTable}`));
    const skuKey = table.columns.find((c: { label: string }) => c.label === "SKU").key;
    const tonKey = table.columns.find((c: { label: string }) => c.label === "Tồn").key;
    const sp1 = (await rows(stockTable)).find((r) => r[skuKey] === "SP-001")!;
    await b.as(STAFF).data(b.as(STAFF).patch(`/tables/${stockTable}/records/${sp1.id}`, { values: { [note.key]: "Kệ A3" } }, { "if-match": String(sp1.version) }));

    stock.set("SP-001", { ten: "Nồi cơm điện 1.8L", ton: 40 });
    stock.delete("SP-002");
    stock.set("SP-004", { ten: "Ấm siêu tốc 1.7L", ton: 15 });
    const refresh = await admin().data(admin().post("/erp/sync"));
    expect(refresh.tables[0]).toMatchObject({ kind: "stock", rows: 3, added: 1, updated: 1, removed: 1 });
    const after = await rows(stockTable);
    expect(after.map((r) => r[skuKey]).sort()).toEqual(["SP-001", "SP-003", "SP-004"]);
    const kept = after.find((r) => r[skuKey] === "SP-001")!;
    expect(kept[tonKey]).toBe(40);
    expect(kept[note.key]).toBe("Kệ A3");
    expect(kept.id).toBe(sp1.id);
  });

  test("an ERP column someone deleted comes back on the next refresh; a deleted base is made again", async () => {
    const first = await admin().data(admin().post("/erp/sync"));
    const supplier = await admin().data(admin().get(`/tables/${first.tables[2].tableId}`));
    const active = supplier.columns.find((c: { label: string }) => c.label === "Đang giao dịch");
    expect((await admin().del(`/tables/${supplier.id}/columns/${active.id}`)).status).toBe(200);
    await admin().data(admin().post("/erp/sync"));
    const back = await admin().data(admin().get(`/tables/${supplier.id}`));
    const again = back.columns.find((c: { label: string }) => c.label === "Đang giao dịch");
    expect(again.type).toBe("boolean");
    expect((await rows(supplier.id))[0]![again.key]).toBe(true);

    expect((await admin().del(`/bases/${first.base.id}`)).status).toBe(200);
    const remade = await admin().data(admin().post("/erp/sync"));
    expect(remade.created).toBe(true);
    expect(remade.base.id).not.toBe(first.base.id);
    expect(calls).toBeGreaterThan(4);
  });
});

describe("ERP base settings", () => {
  test("the kinds, name and currency are settings: only those lists are asked for, in the settings' order", async () => {
    const asked: string[][] = [];
    const lists = async (kinds: string[]): Promise<BlockDataset[]> => {
      asked.push(kinds);
      const all: BlockDataset[] = [
        { kind: "prices", name: "Prices", key: "sku", fields: [{ key: "sku", label: "SKU", type: "text" }, { key: "retail", label: "Retail", type: "currency" }], rows: [{ sku: "A-1", retail: 12.5 }] },
        { kind: "items", name: "Items", key: "sku", fields: [{ key: "sku", label: "SKU", type: "text" }], rows: [{ sku: "A-1" }] },
        { kind: "stock", name: "not in these settings", key: "sku", fields: [{ key: "sku", label: "SKU", type: "text" }], rows: [{ sku: "x" }] },
      ];
      return all; // a careless host answers more than it was asked, in its own order
    };
    const custom = await bench({ datasets: lists, block: { erp: { kinds: ["items", "prices"], baseName: "Items and prices", currency: "USD" } } });
    try {
      const api = custom.as(ADMIN);
      expect(await api.data(api.get("/me"))).toMatchObject({ erpBaseName: "Items and prices", lookupKind: "product" });
      const made = await api.data(api.post("/erp/sync"));
      expect(asked).toEqual([["items", "prices"]]);
      expect(made.base.name).toBe("Items and prices");
      expect(made.tables.map((t: { kind: string }) => t.kind)).toEqual(["items", "prices"]);
      const prices = await api.data(api.get(`/tables/${made.tables[1].tableId}`));
      const retail = prices.columns.find((c: { label: string }) => c.label === "Retail");
      expect(retail.config).toMatchObject({ currencyCode: "USD", decimals: 2 });
      const [row] = (await api.data(api.get(`/tables/${prices.id}/records`))).records;
      expect(row[retail.key]).toEqual({ amountMicros: 12_500_000, currencyCode: "USD" });
    } finally {
      await custom.close();
    }
  });
});
