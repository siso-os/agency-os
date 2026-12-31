// The block on the base reference host (@siso-blocks/host/testkit): cookie sessions on real users and sessions tables,
// roles mapped to capabilities, and the two optional host hooks (lookup for the ERP record field, datasets for the ERP
// base) read from the host's own tables, here a made-up host with products, stock and suppliers. The block's src never
// imports a host; a partner proves its own host the same way in its own test.
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { Hono } from "hono";
import { migrateBlock, type BlockDataset, type BlockHost, type BlockLookup } from "@siso-blocks/host";
import { blockHost, freshDatabase, onError, person, requireSession, type Person, type TestDb } from "@siso-blocks/host/testkit";
import { createSheetsBlock, type SheetsBlock } from "../src/server.ts";

const ROLES = { OWNER: ["*"], STAFF: ["sheets.read", "sheets.write"], DRIVER: [] as string[] };

let db: TestDb;
let app: Hono;
let block: SheetsBlock;
let owner: Person;
let staff: Person;

// The host's own tables. The block never reads them: only the host's lookup and datasets do.
const HOST_TABLES = `
CREATE TABLE products (sku text PRIMARY KEY, name text NOT NULL, cost bigint NOT NULL);
CREATE TABLE stock (sku text PRIMARY KEY REFERENCES products, on_hand int NOT NULL);
CREATE TABLE suppliers (code text PRIMARY KEY, name text NOT NULL, active boolean NOT NULL DEFAULT true);
INSERT INTO products VALUES ('SP-001', 'Sổ tay A5', 32000), ('SP-002', 'Bút bi xanh', 45000);
INSERT INTO stock VALUES ('SP-001', 80), ('SP-002', 0);
INSERT INTO suppliers VALUES ('NCC-A', 'Nhà cung cấp A', true);
`;

/** The host's lookup: products by SKU or name, code and name only (never cost). */
function hostLookup(pool: TestDb["pool"]): BlockLookup {
  return async (kind, query) => {
    if (kind !== "product") return [];
    const rows = query.ids
      ? (await pool.query("SELECT sku, name FROM products WHERE sku = ANY($1::text[])", [query.ids])).rows
      : (await pool.query("SELECT sku, name FROM products WHERE sku ILIKE $1 OR name ILIKE $1 ORDER BY sku LIMIT $2", [`%${(query.q ?? "").replace(/[\\%_]/g, "\\$&")}%`, query.limit ?? 20])).rows;
    return rows.map((r: { sku: string; name: string }) => ({ id: r.sku, label: r.name, detail: r.sku }));
  };
}

/** The host's lists for the ERP base, under the default kinds; it shares only what it means to (never cost). */
function hostDatasets(pool: TestDb["pool"]): NonNullable<BlockHost["datasets"]> {
  return async (kinds) => {
    const out: BlockDataset[] = [];
    if (kinds.includes("stock")) {
      const rows = (await pool.query("SELECT p.sku, p.name, s.on_hand FROM products p JOIN stock s USING (sku) ORDER BY p.sku")).rows;
      out.push({ kind: "stock", name: "Tồn kho", key: "sku", fields: [{ key: "sku", label: "SKU", type: "text" }, { key: "name", label: "Tên hàng", type: "text" }, { key: "on_hand", label: "Tồn", type: "number" }], rows });
    }
    if (kinds.includes("suppliers")) {
      const rows = (await pool.query("SELECT code, name, active FROM suppliers ORDER BY code")).rows;
      out.push({ kind: "suppliers", name: "Nhà cung cấp", key: "code", fields: [{ key: "code", label: "Mã NCC", type: "text" }, { key: "name", label: "Tên", type: "text" }, { key: "active", label: "Đang giao dịch", type: "boolean" }], rows });
    }
    return out;
  };
}

const call = (who: Person | null, method: string, path: string, body?: unknown) =>
  app.request(`http://host/api/b/sheets${path}`, {
    method,
    headers: { ...(who ? { cookie: who.cookie } : {}), ...(body === undefined ? {} : { "content-type": "application/json" }) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
const data = async (res: Response | Promise<Response>) => {
  const r = await res;
  const text = await r.text();
  if (r.status !== 200) throw new Error(`HTTP ${r.status}: ${text}`);
  return (JSON.parse(text) as { data: any }).data;
};

beforeAll(async () => {
  db = await freshDatabase("sheets_hooks_test");
  await db.pool.query(HOST_TABLES);
  app = new Hono();
  app.use("/api/*", requireSession(db.pool) as never);
  const host: BlockHost = { ...blockHost(db.pool, ROLES), lookup: hostLookup(db.pool), datasets: hostDatasets(db.pool) };
  block = createSheetsBlock({ env: {} });
  await migrateBlock(db.pool, block);
  block.mount(app, host);
  app.onError(onError as never);
  owner = await person(db.pool, "owner", "OWNER", { name: "Chủ cửa hàng" });
  staff = await person(db.pool, "staff", "STAFF", { name: "Nhân viên" });
});
afterAll(async () => {
  await block?.close();
  await db?.drop();
});

describe("the host's sessions in front of /api/b/sheets", () => {
  test("no cookie 401; an expired session 401; a deactivated person 401; a role with no sheets capability 403", async () => {
    expect((await call(null, "GET", "/bases")).status).toBe(401);
    const late = await person(db.pool, "late", "STAFF", { expired: true });
    expect((await call(late, "GET", "/bases")).status).toBe(401);
    const leaver = await person(db.pool, "leaver", "STAFF");
    expect((await call(leaver, "GET", "/bases")).status).toBe(200);
    await db.pool.query("UPDATE users SET active=false WHERE id=$1", [leaver.id]);
    expect((await call(leaver, "GET", "/bases")).status).toBe(401);
    const driver = await person(db.pool, "driver", "DRIVER");
    expect((await call(driver, "GET", "/bases")).status).toBe(403);
  });

  test("the host's role map: the owner manages; staff write rows but cannot change tables or seed the demo", async () => {
    const table = await data(call(owner, "POST", "/tables", { labelSingular: "Thử", labelPlural: "Thử" }));
    expect((await call(staff, "POST", `/tables/${table.id}/records`, { values: { name: "dòng của nhân viên" } })).status).toBe(200);
    expect((await call(staff, "POST", `/tables/${table.id}/columns`, { label: "x", type: "text" })).status).toBe(403);
    expect((await call(staff, "POST", "/demo")).status).toBe(403);
    const me = await data(call(staff, "GET", "/me"));
    expect(me).toMatchObject({ can: { read: true, write: true, manage: false }, erp: true, erpBase: true, lookupKind: "product" });
  });
});

describe("the host's lookup and lists", () => {
  test("an ERP record field reads products through the host's lookup only: code and name, fresh on every read, never cost", async () => {
    const table = await data(call(owner, "POST", "/tables", { labelSingular: "Khớp SKU", labelPlural: "Khớp SKU" }));
    const field = await data(call(owner, "POST", `/tables/${table.id}/columns`, { label: "Sản phẩm", type: "erpRecord" }));
    expect(field.config).toEqual({ erpKind: "product" });
    const saved = await data(call(owner, "POST", `/tables/${table.id}/records`, { values: { name: "A-SO-01", [field.key]: ["SP-001"] } }));
    expect(saved[field.key]).toEqual([{ id: "SP-001", label: "Sổ tay A5", found: true }]);
    expect((await call(owner, "POST", `/tables/${table.id}/records`, { values: { [field.key]: ["SP-404"] } })).status).toBe(422);
    expect(await data(call(staff, "GET", `/erp/product?q=${encodeURIComponent("bút")}`))).toEqual([{ id: "SP-002", label: "Bút bi xanh", detail: "SP-002" }]);
    await db.pool.query("UPDATE products SET name='Sổ tay A5 (mới)' WHERE sku='SP-001'");
    const again = await data(call(staff, "GET", `/tables/${table.id}/records/${saved.id}`));
    expect(again[field.key]).toEqual([{ id: "SP-001", label: "Sổ tay A5 (mới)", found: true }]);
    expect(JSON.stringify(again)).not.toMatch(/32000|45000/);
  });

  test("the ERP base copies the host's lists; staff may not make it but read the copy; a kind the host lacks is skipped", async () => {
    expect((await call(staff, "POST", "/erp/sync")).status).toBe(403);
    const made = await data(call(owner, "POST", "/erp/sync"));
    expect(made.tables.map((t: { kind: string; rows: number }) => [t.kind, t.rows])).toEqual([["stock", 2], ["suppliers", 1]]);
    const copy = await data(call(staff, "GET", `/tables/${made.tables[0].tableId}/records`));
    expect(copy.records).toHaveLength(2);
    expect(JSON.stringify(copy)).not.toMatch(/32000|45000/);
  });
});
