// Stored money keeps its currency. The setting's default moved (it was VND, it is USD now), so nothing a host already
// holds may be relabelled by an upgrade: not an ERP base's columns on refresh, not a column that recorded no code.
import { cpSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { migrateBlock, type BlockDataset } from "@siso-blocks/host";
import { createSheetsBlock } from "../src/server.ts";
import { ADMIN, bench, freshDatabase, type Bench } from "./helpers.ts";

let price = 615_000;
async function datasets(): Promise<BlockDataset[]> {
  return [{ kind: "price_list", name: "Prices", key: "sku", fields: [{ key: "sku", label: "SKU", type: "text" }, { key: "retail", label: "Retail", type: "currency" }], rows: [{ sku: "A-1", retail: price }] }];
}

async function priceTable(b: Bench, tableId: string) {
  const api = b.as(ADMIN);
  const table = await api.data(api.get(`/tables/${tableId}`));
  const retail = table.columns.find((c: { label: string }) => c.label === "Retail");
  const [row] = (await api.data(api.get(`/tables/${tableId}/records`))).records;
  return { retail, cell: row[retail.key] };
}

describe("an existing VND sheet keeps VND with SHEETS_CURRENCY unset", () => {
  test("a refresh after the upgrade writes new prices in VND, and a money column brought back is VND too", async () => {
    const db = await freshDatabase();
    try {
      const before = await bench({ db, datasets, block: { env: { SHEETS_CURRENCY: "VND" } } });
      const made = await before.as(ADMIN).data(before.as(ADMIN).post("/erp/sync"));
      const tableId = made.tables[0].tableId as string;

      await before.block.close();
      // The upgraded host: no currency setting at all, so the setting reads USD.
      const after = await bench({ db, datasets });
      const api = after.as(ADMIN);
      price = 620_000;
      await api.data(api.post("/erp/sync"));
      let { retail, cell } = await priceTable(after, tableId);
      expect(retail.config).toMatchObject({ currencyCode: "VND", decimals: 0 });
      expect(cell).toEqual({ amountMicros: 620_000_000_000, currencyCode: "VND" });

      // A change to the column that names no currency keeps it.
      const patched = await api.data(api.patch(`/tables/${tableId}/columns/${retail.id}`, { config: { decimals: 0 } }));
      expect(patched.config.currencyCode).toBe("VND");

      expect((await api.del(`/tables/${tableId}/columns/${retail.id}`)).status).toBeLessThan(300);
      await api.data(api.post("/erp/sync"));
      ({ retail, cell } = await priceTable(after, tableId));
      expect(retail.config.currencyCode).toBe("VND");
      expect(cell).toEqual({ amountMicros: 620_000_000_000, currencyCode: "VND" });
      await after.block.close();
    } finally {
      price = 615_000;
      await db.drop();
    }
  });

  test("the migration records VND on an old money column that named no currency, and another code its values already carry", async () => {
    const db = await freshDatabase();
    const old = mkdtempSync(join(tmpdir(), "blocks-sheets-currency-"));
    try {
      const block = createSheetsBlock({ env: {}, workspaceOf: () => "default" });
      for (const f of ["0001_sheets.sql", "0002_erp_sync.sql", "0003_files.sql"]) cpSync(join(block.migrationsDir!, f), join(old, f));
      await migrateBlock(db.pool, { ...block, migrationsDir: old });
      const baseId = (await db.pool.query("INSERT INTO sheets.sheet_base(workspace_id,name,color) VALUES('default','B','blue') RETURNING id")).rows[0]!.id as string;
      const sheet = (await db.pool.query(
        "INSERT INTO sheets.sheet(workspace_id,base_id,table_key,name_singular,name_plural,label_singular,label_plural) VALUES('default',$1,'t','t','ts','T','Ts') RETURNING id", [baseId],
      )).rows[0]!.id as string;
      const column = (key: string, position: number) => db.pool.query(
        "INSERT INTO sheets.sheet_column(workspace_id,sheet_id,key,label,type,position) VALUES('default',$1,$2,$2,'currency',$3)", [sheet, key, position],
      );
      await column("cost", 0);
      await column("fee", 1);
      await db.pool.query("INSERT INTO sheets.sheet_row(workspace_id,sheet_id,values) VALUES('default',$1,$2::jsonb)", [sheet, JSON.stringify({ fee: { amountMicros: 5_000_000, currencyCode: "EUR" } })]);

      await migrateBlock(db.pool, block);
      const { rows } = await db.pool.query("SELECT key, config->>'currencyCode' AS code FROM sheets.sheet_column WHERE sheet_id=$1 ORDER BY position", [sheet]);
      expect(rows).toEqual([{ key: "cost", code: "VND" }, { key: "fee", code: "EUR" }]);
    } finally {
      rmSync(old, { recursive: true, force: true });
      await db.drop();
    }
  });

  test("a new money column records the host's currency", async () => {
    const b = await bench({ block: { env: { SHEETS_CURRENCY: "VND" } } });
    try {
      const api = b.as(ADMIN);
      const base = await api.data(api.post("/bases", { name: "B" }));
      const table = await api.data(api.post("/tables", { labelSingular: "Item", labelPlural: "Items", baseId: base.id }));
      const column = await api.data(api.post(`/tables/${table.id}/columns`, { label: "Cost", type: "currency" }));
      expect(column.config.currencyCode).toBe("VND");
      expect((await api.data(api.get("/me"))).currency).toBe("VND");
    } finally {
      await b.close();
    }
  });
});
