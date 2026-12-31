// The block's own qualification on real Postgres: every edge case QUALIFICATION.md names (auth, tenants, Vietnamese,
// 10k rows, empty, huge paste, concurrent edit, delete while open, restart, backup + restore, uninstall) and the parts
// the block adds (live updates, the ERP record field, export, undo, the demo base).
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import * as XLSX from "xlsx";
import { migrateBlock } from "@siso-blocks/host";
import { DEMO_BASE_NAME } from "../src/demo.ts";
import { DEMO_BASE_NAME_EN } from "../src/names.ts";
import { VIETNAMESE } from "../../host/testkit/words.ts";
import { ADMIN, bench, body, counts, fakeErp, freshDatabase, OTHER_TENANT, READER, SALE, STAFF, type Bench } from "./helpers.ts";

let b: Bench;
const erp = fakeErp({ "SP-001": "Nồi cơm điện 1.8L", "SP-002": "Bếp điện từ đôi", "SP-003": "Chảo chống dính 26cm" });

beforeAll(async () => {
  b = await bench({ lookup: erp });
});
afterAll(async () => {
  await b?.close();
});

const admin = () => b.as(ADMIN);
async function newTable(label = "Bảng thử", api = admin()) {
  const table = await api.data(api.post("/tables", { labelSingular: label, labelPlural: label }));
  const starter = await api.data(api.get(`/tables/${table.id}/records`));
  for (const r of starter.records) await api.data(api.del(`/tables/${table.id}/records/${r.id}`));
  return table as { id: string; baseId: string; columns: Array<{ id: string; key: string; label: string }> };
}

/** Reads SSE frames from a Response body until `until` matches or the time runs out. */
async function sse(res: Response, until: (events: Array<{ event: string; data: any }>) => boolean, ms = 3000) {
  const reader = res.body!.getReader();
  const decoder = new TextDecoder();
  const events: Array<{ event: string; data: any }> = [];
  let buffer = "";
  const deadline = Date.now() + ms;
  while (Date.now() < deadline && !until(events)) {
    const next = await Promise.race([reader.read(), new Promise<null>((resolve) => setTimeout(() => resolve(null), Math.max(1, deadline - Date.now())))]);
    if (!next || next.done) break;
    buffer += decoder.decode(next.value, { stream: true });
    let cut: number;
    while ((cut = buffer.indexOf("\n\n")) >= 0) {
      const frame = buffer.slice(0, cut);
      buffer = buffer.slice(cut + 2);
      const event = /^event: (.*)$/m.exec(frame)?.[1];
      const data = /^data: (.*)$/m.exec(frame)?.[1];
      if (event && data) events.push({ event, data: JSON.parse(data) });
    }
  }
  await reader.cancel().catch(() => undefined);
  return events;
}

describe("auth: the host's session rules hold on every block route", () => {
  test("no session, expired session, deactivated user: 401; a bot: 403; nothing reaches the block", async () => {
    expect((await b.as(null).get("/bases")).status).toBe(401);
    const token = b.login({ ...STAFF, id: "90" });
    b.sessions.get(token)!.expires = Date.now() - 1;
    expect((await b.as(token).get("/bases")).status).toBe(401);
    const off = b.login({ ...STAFF, id: "91", active: false });
    expect((await b.as(off).get("/bases")).status).toBe(401);
    const bot = b.login({ ...STAFF, id: "92", bot: true });
    expect((await b.as(bot).post("/bases", { name: "x" })).status).toBe(403);
    const seen = await b.db.pool.query("SELECT id FROM sheets.sheet_person WHERE id = ANY($1)", [["90", "91", "92"]]);
    expect(seen.rowCount).toBe(0);
  });

  test("capabilities: a reader reads but cannot write; staff write rows but cannot change the table", async () => {
    const table = await newTable("Quyền");
    expect((await b.as(READER).get(`/tables/${table.id}/records`)).status).toBe(200);
    const denied = await b.as(READER).post(`/tables/${table.id}/records`, { values: { name: "x" } });
    expect(denied.status).toBe(403);
    expect((await body(denied)).error?.code).toBe("FORBIDDEN");
    expect((await b.as(STAFF).post(`/tables/${table.id}/records`, { values: { name: "ok" } })).status).toBe(200);
    expect((await b.as(STAFF).post(`/tables/${table.id}/columns`, { label: "Mới", type: "text" })).status).toBe(403);
    expect((await b.as(STAFF).del(`/tables/${table.id}`)).status).toBe(403);
    expect((await b.as(STAFF).post("/tables", { labelSingular: "Không", labelPlural: "Không", baseId: table.baseId })).status).toBe(403);
    expect((await b.as(SALE).post("/bases", { name: "Không được" })).status).toBe(403);
  });

  test("a user of another workspace sees none of this one: lists are empty, ids are 404, and the same id is a different person", async () => {
    const table = await newTable("Riêng tư");
    const outsider = b.as(OTHER_TENANT);
    expect((await outsider.data(outsider.get("/bases"))).length).toBe(0);
    expect((await outsider.data(outsider.get("/tables"))).length).toBe(0);
    for (const path of [`/tables/${table.id}/records`, `/tables/${table.id}`, `/tables/${table.id}/export`, `/tables/${table.id}/events`, `/tables/${table.id}/views`]) {
      expect((await outsider.get(path)).status, path).toBe(404);
    }
    expect((await outsider.post(`/tables/${table.id}/records`, { values: { name: "x" } })).status).toBe(404);
    expect((await outsider.post(`/tables/${table.id}/undo`)).status).toBe(404);
    expect((await outsider.post("/tables", { labelSingular: "A", labelPlural: "A", baseId: table.baseId })).status).toBe(404);
  });

  test("a table limited to some roles disappears for the others, and the limiter cannot lock themself out", async () => {
    const table = await newTable("Chỉ CEO");
    expect((await admin().put(`/tables/${table.id}/access`, { roleIds: ["SUPPORT"] })).status).toBe(200); // CEO sees all
    const access = await admin().data(admin().put(`/tables/${table.id}/access`, { roleIds: ["CEO"] }));
    expect(access.restricted).toBe(true);
    expect((await b.as(STAFF).get(`/tables/${table.id}/records`)).status).toBe(404);
    expect((await b.as(STAFF).data(b.as(STAFF).get("/tables"))).some((t: { id: string }) => t.id === table.id)).toBe(false);
    expect((await admin().put(`/tables/${table.id}/access`, { roleIds: ["NOT_A_ROLE"] })).status).toBe(422);
    await admin().data(admin().put(`/tables/${table.id}/access`, { roleIds: [] }));
    expect((await b.as(STAFF).get(`/tables/${table.id}/records`)).status).toBe(200);
  });
});

describe("data edge cases", () => {
  test("Vietnamese diacritics round-trip in names, labels, values, keys, search and formulas", async () => {
    const table = await newTable("Tồn kho NCC — Hà Nội");
    const field = await admin().data(admin().post(`/tables/${table.id}/columns`, { label: "Tên hàng NCC", type: "text" }));
    expect(field.key).toBe("tenHangNcc");
    const don = await admin().data(admin().post(`/tables/${table.id}/columns`, { label: "Đơn giá", type: "number" }));
    expect(don.key).toBe("donGia");
    const f = await admin().data(admin().post(`/tables/${table.id}/columns`, { label: "Mô tả", type: "formula", config: { expression: '{Tên hàng NCC} & " – " & {Đơn giá}' } }));
    const text = "Nồi cơm điện Mẫu 1,8L — ưu đãi “Tết” 😀 ỹ ặ ợ";
    const rec = await admin().data(admin().post(`/tables/${table.id}/records`, { values: { name: "Dòng một", [field.key]: text, [don.key]: 615000 } }));
    expect(rec[field.key]).toBe(text);
    expect(rec[f.key]).toBe(text + " – 615000");
    const tables = await admin().data(admin().get(`/tables?baseId=${table.baseId}`));
    expect(tables.find((t: { id: string }) => t.id === table.id).labelPlural).toBe("Tồn kho NCC — Hà Nội");
    const stored = await b.db.pool.query("SELECT values->>$2 AS v FROM sheets.sheet_row WHERE id=$1", [rec.id, field.key]);
    expect(stored.rows[0].v).toBe(text);
  });

  test("an empty table lists nothing and exports a header only; undo runs out cleanly", async () => {
    const table = await newTable("Trống");
    const list = await admin().data(admin().get(`/tables/${table.id}/records`));
    expect(list).toEqual({ records: [], totalCount: 0 });
    const bytes = new Uint8Array(await (await admin().get(`/tables/${table.id}/export?format=csv`)).arrayBuffer());
    expect(new TextDecoder("utf-8", { ignoreBOM: true }).decode(bytes)).toBe("\uFEFFTên\r\n");
    // newTable deleted the starter row: undo brings it back, and then there is nothing left of mine to undo.
    expect((await admin().data(admin().post(`/tables/${table.id}/undo`))).undone).toBe(1);
    expect((await admin().data(admin().get(`/tables/${table.id}/records`))).totalCount).toBe(1);
    const undo = await admin().post(`/tables/${table.id}/undo`);
    expect(undo.status).toBe(409);
    expect((await body(undo)).error?.code).toBe("SHEETS_NOTHING_TO_UNDO");
  });

  test("10,000 rows: written in 500-row batches, paged by cursor without a gap or a repeat, exported whole", async () => {
    const table = await newTable("Mười nghìn");
    const qty = await admin().data(admin().post(`/tables/${table.id}/columns`, { label: "Số lượng", type: "number" }));
    const started = Date.now();
    for (let start = 0; start < 10_000; start += 500) {
      const records = Array.from({ length: 500 }, (_, i) => ({ values: { name: `Hàng ${start + i}`, [qty.key]: start + i } }));
      const made = await admin().data(admin().post(`/tables/${table.id}/records/batch`, { records }));
      expect(made.length).toBe(500);
    }
    const writeMs = Date.now() - started;
    const ids = new Set<string>();
    let cursor = "";
    let pages = 0;
    for (;;) {
      const res = await admin().get(`/tables/${table.id}/records?limit=200${cursor ? `&cursor=${cursor}` : ""}`);
      const payload = await body(res);
      for (const r of payload.data.records) ids.add(r.id);
      pages += 1;
      expect(payload.data.totalCount).toBe(10_000);
      cursor = (payload as { meta?: { nextCursor?: string } } & typeof payload).meta?.nextCursor ?? "";
      if (!cursor) break;
    }
    expect(ids.size).toBe(10_000);
    expect(pages).toBe(50);
    const autonumbers = await b.db.pool.query("SELECT count(DISTINCT autonumber)::int AS n, max(autonumber) AS m FROM sheets.sheet_row WHERE sheet_id=$1", [table.id]);
    expect(autonumbers.rows[0]).toEqual({ n: 10_000, m: 10_000 });
    const csv = await (await admin().get(`/tables/${table.id}/export?format=csv`)).text();
    expect(csv.trimEnd().split("\r\n").length).toBe(10_001);
    expect(writeMs).toBeLessThan(60_000);
  }, 120_000);

  test("a huge paste: 500 rows is one request and one undo; 501 is refused whole; a bad cell refuses the batch", async () => {
    const table = await newTable("Dán");
    const before = (await counts(b.db.pool)).sheet_row;
    const tooMany = await admin().post(`/tables/${table.id}/records/batch`, { records: Array.from({ length: 501 }, () => ({ values: { name: "x" } })) });
    expect(tooMany.status).toBe(422);
    const bad = await admin().post(`/tables/${table.id}/records/batch`, { records: [{ values: { name: "ok" } }, { values: { name: 42 } }] });
    expect(bad.status).toBe(422);
    expect((await counts(b.db.pool)).sheet_row).toBe(before);
    const big = "x".repeat(9_000);
    await admin().data(admin().post(`/tables/${table.id}/records/batch`, { records: Array.from({ length: 100 }, (_, i) => ({ values: { name: `${i} ${big}` } })) }));
    expect((await admin().data(admin().get(`/tables/${table.id}/records`))).totalCount).toBe(100);
    const undone = await admin().data(admin().post(`/tables/${table.id}/undo`));
    expect(undone.undone).toBe(100);
    expect((await admin().data(admin().get(`/tables/${table.id}/records`))).totalCount).toBe(0);
  });

  test("concurrent edits of one row: exactly one wins, the other gets 409 and the winner's value stays", async () => {
    const table = await newTable("Cùng sửa");
    const row = await admin().data(admin().post(`/tables/${table.id}/records`, { values: { name: "gốc" } }));
    const results = await Promise.all([
      admin().patch(`/tables/${table.id}/records/${row.id}`, { values: { name: "của Tuấn" } }, { "If-Match": "1" }),
      b.as(STAFF).patch(`/tables/${table.id}/records/${row.id}`, { values: { name: "của Hằng" } }, { "If-Match": "1" }),
    ]);
    const statuses = results.map((r) => r.status).sort();
    expect(statuses).toEqual([200, 409]);
    const winner = await body(results.find((r) => r.status === 200)!);
    const now = await admin().data(admin().get(`/tables/${table.id}/records/${row.id}`));
    expect(now.name).toBe(winner.data.name);
    expect(now.version).toBe(2);
  });

  test("delete while open: the other tab's edit and undo say the row is gone, and a deleted table answers 404", async () => {
    const table = await newTable("Xoá khi mở");
    const row = await b.as(STAFF).data(b.as(STAFF).post(`/tables/${table.id}/records`, { values: { name: "sẽ xoá" } }));
    await admin().data(admin().del(`/tables/${table.id}/records/${row.id}`));
    const edit = await b.as(STAFF).patch(`/tables/${table.id}/records/${row.id}`, { values: { name: "muộn" } }, { "If-Match": "1" });
    expect(edit.status).toBe(404);
    const undo = await b.as(STAFF).post(`/tables/${table.id}/undo`);
    expect(undo.status).toBe(409); // Hằng's create cannot be undone: the row is no longer the version she made
    // A second table in the base, so this one may go; then everything about it is 404.
    await admin().data(admin().post("/tables", { labelSingular: "Giữ", labelPlural: "Giữ", baseId: table.baseId }));
    await admin().data(admin().del(`/tables/${table.id}`));
    expect((await b.as(STAFF).get(`/tables/${table.id}/records`)).status).toBe(404);
    expect((await b.as(STAFF).post(`/tables/${table.id}/records`, { values: { name: "x" } })).status).toBe(404);
  });
});

describe("undo of the last change", () => {
  test("an edit, a new row and a deleted row each come back; someone else's later edit blocks undo; undo is per person", async () => {
    const table = await newTable("Hoàn tác");
    const a = await admin().data(admin().post(`/tables/${table.id}/records`, { values: { name: "một" } }));
    await admin().data(admin().patch(`/tables/${table.id}/records/${a.id}`, { values: { name: "hai" } }, { "If-Match": "1" }));
    let undo = await admin().data(admin().post(`/tables/${table.id}/undo`));
    expect(undo.records[0].name).toBe("một");
    undo = await admin().data(admin().post(`/tables/${table.id}/undo`)); // the create
    expect((await admin().get(`/tables/${table.id}/records/${a.id}`)).status).toBe(404);
    expect(undo.undone).toBe(1);

    const c = await admin().data(admin().post(`/tables/${table.id}/records`, { values: { name: "ba" } }));
    await admin().data(admin().del(`/tables/${table.id}/records/${c.id}`));
    await admin().data(admin().post(`/tables/${table.id}/undo`));
    const back = await admin().data(admin().get(`/tables/${table.id}/records/${c.id}`));
    expect(back.name).toBe("ba");
    expect(back.id).toBe(c.id);

    const d = await admin().data(admin().post(`/tables/${table.id}/records`, { values: { name: "bốn" } }));
    await admin().data(admin().patch(`/tables/${table.id}/records/${d.id}`, { values: { name: "năm" } }, { "If-Match": "1" }));
    await b.as(STAFF).data(b.as(STAFF).patch(`/tables/${table.id}/records/${d.id}`, { values: { name: "Hằng sửa" } }, { "If-Match": "2" }));
    const blocked = await admin().post(`/tables/${table.id}/undo`);
    expect(blocked.status).toBe(409);
    expect((await admin().data(admin().get(`/tables/${table.id}/records/${d.id}`))).name).toBe("Hằng sửa");
    // Hằng's own undo takes back only her edit.
    await b.as(STAFF).data(b.as(STAFF).post(`/tables/${table.id}/undo`));
    expect((await admin().data(admin().get(`/tables/${table.id}/records/${d.id}`))).name).toBe("năm");
  });

  test("a manager's field type change since (no journal entry) also blocks undo: the row is not the version it left", async () => {
    const table = await newTable("Đổi kiểu");
    const qty = await admin().data(admin().post(`/tables/${table.id}/columns`, { label: "SL", type: "text" }));
    const row = await b.as(STAFF).data(b.as(STAFF).post(`/tables/${table.id}/records`, { values: { name: "a", [qty.key]: "12" } }));
    await b.as(STAFF).data(b.as(STAFF).patch(`/tables/${table.id}/records/${row.id}`, { values: { [qty.key]: "15" } }, { "If-Match": "1" }));
    await admin().data(admin().patch(`/tables/${table.id}/columns/${qty.id}`, { type: "number" }));
    const blocked = await b.as(STAFF).post(`/tables/${table.id}/undo`);
    expect(blocked.status).toBe(409);
    expect((await admin().data(admin().get(`/tables/${table.id}/records/${row.id}`)))[qty.key]).toBe(15);
  });

  test("a batch edit (a paste over cells) is checked row by row and undone as one", async () => {
    const table = await newTable("Dán đè");
    const made = await admin().data(admin().post(`/tables/${table.id}/records/batch`, { records: [1, 2, 3].map((n) => ({ values: { name: `r${n}` } })) }));
    const stale = await admin().patch(`/tables/${table.id}/records`, { records: made.map((r: { id: string }, i: number) => ({ id: r.id, version: i === 2 ? 9 : 1, values: { name: "X" } })) });
    expect(stale.status).toBe(409);
    const names = async () => (await admin().data(admin().get(`/tables/${table.id}/records`))).records.map((r: { name: string }) => r.name).sort();
    expect(await names()).toEqual(["r1", "r2", "r3"]);
    await admin().data(admin().patch(`/tables/${table.id}/records`, { records: made.map((r: { id: string }) => ({ id: r.id, version: 1, values: { name: "X" } })) }));
    expect(await names()).toEqual(["X", "X", "X"]);
    expect((await admin().data(admin().post(`/tables/${table.id}/undo`))).undone).toBe(3);
    expect(await names()).toEqual(["r1", "r2", "r3"]);
  });
});

describe("live updates (SSE)", () => {
  test("a watcher hears another person's committed edit with the row id; a rolled-back write and another tenant are silent", async () => {
    const table = await newTable("Trực tiếp");
    const row = await admin().data(admin().post(`/tables/${table.id}/records`, { values: { name: "a" } }));
    const stream = await b.as(STAFF).get(`/tables/${table.id}/events`);
    expect(stream.status).toBe(200);
    expect(stream.headers.get("content-type")).toMatch(/text\/event-stream/);
    // The set-up above (newTable's starter-row deletes, this row's create) notifies when each write commits, and under a
    // loaded run one of those can still be on its way when the watcher connects. So wait for the edit itself, and allow
    // only set-up events beside it.
    type Sse = { event: string; data: any };
    const theEdit = (e: Sse) => e.event === "change" && e.data.records?.some((r: { id: string; op: string }) => r.id === row.id && r.op === "update");
    const setUp = (e: Sse) => e.data.kind === "records" && e.data.records.every((r: { id: string; op: string }) => r.op === "delete" || (r.op === "create" && r.id === row.id));
    const reading = sse(stream, (events) => events.some(theEdit), 4000);
    await new Promise((r) => setTimeout(r, 100));
    expect((await admin().post(`/tables/${table.id}/records`, { values: { name: 42 } })).status).toBe(422); // rolled back: no event
    await admin().data(admin().patch(`/tables/${table.id}/records/${row.id}`, { values: { name: "b" } }, { "If-Match": "1" }));
    const events = await reading;
    expect(events[0]!.event).toBe("ready");
    const changes = events.filter((e) => e.event === "change");
    const edits = changes.filter(theEdit);
    expect(edits).toHaveLength(1);
    expect(changes.filter((e) => !theEdit(e) && !setUp(e))).toEqual([]); // the rolled-back write made no event
    expect(edits[0]!.data).toMatchObject({ kind: "records", by: ADMIN.id, mine: false, records: [{ id: row.id, op: "update", version: 2 }] });
    expect(JSON.stringify(edits[0]!.data)).not.toContain('"b"'); // ids only: values are re-read with the watcher's own rights
  });

  test("a field change tells watchers to reload the table; a stream for a table you cannot see is a 404", async () => {
    const table = await newTable("Trực tiếp 2");
    const stream = await b.as(STAFF).get(`/tables/${table.id}/events`);
    // Wait for the table event itself: a set-up delete's notification can still be on its way (see the test above).
    const tableChange = (e: { event: string; data: any }) => e.event === "change" && e.data.kind === "table";
    const reading = sse(stream, (events) => events.some(tableChange), 4000);
    await new Promise((r) => setTimeout(r, 100));
    await admin().data(admin().post(`/tables/${table.id}/columns`, { label: "Cột mới", type: "text" }));
    const events = await reading;
    expect(events.filter(tableChange)).toHaveLength(1);
    expect((await b.as(OTHER_TENANT).get(`/tables/${table.id}/events`)).status).toBe(404);
    expect((await b.as(null).get(`/tables/${table.id}/events`)).status).toBe(401);
  });
});

describe("the ERP record field (host.lookup)", () => {
  test("a row links to a product SKU; names come from the host on every read; an unknown SKU is refused", async () => {
    const table = await newTable("Khớp SKU");
    const field = await admin().data(admin().post(`/tables/${table.id}/columns`, { label: "Sản phẩm", type: "erpRecord" }));
    expect(field.config).toEqual({ erpKind: "product" });
    const rec = await b.as(STAFF).data(b.as(STAFF).post(`/tables/${table.id}/records`, { values: { name: "HP-NC-24", [field.key]: ["SP-001"] } }));
    expect(rec[field.key]).toEqual([{ id: "SP-001", label: "Nồi cơm điện 1.8L", found: true }]);
    const unknown = await b.as(STAFF).post(`/tables/${table.id}/records`, { values: { [field.key]: ["SP-404"] } });
    expect(unknown.status).toBe(422);
    expect((await body(unknown)).error?.message).toMatch(/SP-404.*not in the ERP/);
    const search = await b.as(STAFF).data(b.as(STAFF).get("/erp/product?q=bếp"));
    expect(search.map((p: { id: string }) => p.id)).toEqual(["SP-002"]);
    expect((await b.as(STAFF).get("/erp/DROP%20TABLE")).status).toBe(422);
    const csv = await (await admin().get(`/tables/${table.id}/export?format=csv`)).text();
    expect(csv).toContain("HP-NC-24,SP-001");
  });

  test("the block never reads host tables: a host without lookup refuses ERP values instead of guessing", async () => {
    const bare = await bench();
    try {
      const api = bare.as(ADMIN);
      const t = await api.data(api.post("/tables", { labelSingular: "X", labelPlural: "X" }));
      const f = await api.data(api.post(`/tables/${t.id}/columns`, { label: "SKU", type: "erpRecord" }));
      expect((await api.post(`/tables/${t.id}/records`, { values: { [f.key]: ["SP-001"] } })).status).toBe(422);
      expect(await api.data(api.get("/erp/product?q=a"))).toEqual([]);
      expect((await api.data(api.get("/me"))).erp).toBe(false);
    } finally {
      await bare.close();
    }
  });
});

describe("export", () => {
  test("CSV: UTF-8 BOM, Vietnamese kept, quotes escaped, formula-looking text defused; XLSX parses back with numbers as numbers", async () => {
    const table = await newTable("Xuất file");
    const price = await admin().data(admin().post(`/tables/${table.id}/columns`, { label: "Giá", type: "currency", config: { currencyCode: "VND", decimals: 0 } }));
    await admin().data(admin().post(`/tables/${table.id}/records/batch`, { records: [
      { values: { name: 'Nồi "Mẫu", 1,8L', [price.key]: { amountMicros: 615_000_000_000, currencyCode: "VND" } } },
      { values: { name: "=HYPERLINK(\"http://evil\")" } },
    ] }));
    const res = await admin().get(`/tables/${table.id}/export?format=csv`);
    expect(res.headers.get("content-type")).toBe("text/csv; charset=utf-8");
    expect(res.headers.get("content-disposition")).toBe(`attachment; filename="Xu_t file.csv"; filename*=UTF-8''Xu%E1%BA%A5t%20file.csv`);
    const csv = new TextDecoder("utf-8", { ignoreBOM: true }).decode(await res.arrayBuffer());
    expect(csv.startsWith("\uFEFFTên,Giá\r\n")).toBe(true);
    expect(csv).toContain('"Nồi ""Mẫu"", 1,8L",615000');
    expect(csv).toContain(`"'=HYPERLINK(""http://evil"")"`);
    const x = await admin().get(`/tables/${table.id}/export?format=xlsx`);
    const book = XLSX.read(new Uint8Array(await x.arrayBuffer()), { type: "array" });
    const rows = XLSX.utils.sheet_to_json<unknown[]>(book.Sheets[book.SheetNames[0]!]!, { header: 1 });
    expect(rows[0]).toEqual(["Tên", "Giá"]);
    expect(rows[1]).toEqual(['Nồi "Mẫu", 1,8L', 615000]);
    expect((await admin().get(`/tables/${table.id}/export?format=pdf`)).status).toBe(422);
  });
});

describe("the demo base", () => {
  test("seeds the demo base once: supplier stock with an SKU field, competitor prices with a gap formula, a content calendar", async () => {
    const [first, again] = [await admin().data(admin().post("/demo")), await admin().data(admin().post("/demo"))];
    expect(first.id).toBe(again.id);
    expect(first.name).toBe(DEMO_BASE_NAME);
    const tables = await admin().data(admin().get(`/tables?baseId=${first.id}`));
    expect(tables.map((t: { labelPlural: string }) => t.labelPlural)).toEqual(["Tồn kho NCC", "Theo dõi giá đối thủ", "Lịch nội dung"]);
    const prices = await admin().data(admin().get(`/tables/${tables[1].id}/records`));
    const gap = tables[1].columns.find((c: { label: string }) => c.label === "Chênh lệch").key;
    expect(prices.records.map((r: Record<string, unknown>) => r[gap])).toEqual([3000, -3000, 4000, 3000, -4000]); // in the sheet's order: 52,000 - 49,000 first
    expect(tables[0].columns.find((c: { type: string }) => c.type === "erpRecord")?.config).toEqual({ erpKind: "product" });
    // Made-up data only: placeholder suppliers and competitors, example.com links.
    const all = JSON.stringify(await Promise.all(tables.map((t: { id: string }) => admin().data(admin().get(`/tables/${t.id}/records`)))));
    expect(all).not.toMatch(/https?:\/\/(?!example\.com)/);
    expect((await admin().data(admin().get("/me"))).demoBaseName).toBe(DEMO_BASE_NAME);
    expect((await b.as(STAFF).post("/demo")).status).toBe(403);
  });

  test("in English when the screen asks for it (?lang=en): \"Sample shop\", the same shop and numbers, no Vietnamese", async () => {
    const base = await admin().data(admin().post("/demo?lang=en"));
    expect(base.name).toBe(DEMO_BASE_NAME_EN);
    expect((await admin().data(admin().post("/demo?lang=en"))).id).toBe(base.id);
    const tables = await admin().data(admin().get(`/tables?baseId=${base.id}`));
    expect(tables.map((t: { labelPlural: string }) => t.labelPlural)).toEqual(["Supplier stock", "Competitor prices", "Content calendar"]);
    const gap = tables[1].columns.find((c: { label: string }) => c.label === "Price gap").key;
    const prices = await admin().data(admin().get(`/tables/${tables[1].id}/records`));
    expect(prices.records.map((r: Record<string, unknown>) => r[gap])).toEqual([3000, -3000, 4000, 3000, -4000]);
    const words = JSON.stringify([base.name, tables, await Promise.all(tables.map((t: { id: string }) => admin().data(admin().get(`/tables/${t.id}/records`))))]);
    expect(words.match(VIETNAMESE)?.[0] ?? null).toBeNull();
    expect((await admin().data(admin().get("/me?lang=en"))).demoBaseName).toBe(DEMO_BASE_NAME_EN);
    expect((await admin().data(admin().get("/me"))).demoBaseName).toBe(DEMO_BASE_NAME);
    const views = await Promise.all(tables.map((t: { id: string }) => admin().data(admin().get(`/tables/${t.id}/views`))));
    expect(views.map((v: Array<{ name: string }>) => v.map((x) => x.name))).toEqual([["Grid view"], ["Grid view"], ["Grid view"]]);
  });

  test("what the server names when it makes a table follows the screen's language (x-lang; the older x-siso-lang too); Vietnamese with none", async () => {
    const made = async (headers: Record<string, string>) => {
      const t = await admin().data(admin().post("/tables", { labelSingular: "Lang check", labelPlural: "Lang check" }, headers));
      const views = await admin().data(admin().get(`/tables/${t.id}/views`));
      return { field: t.columns.find((c: { isLabel?: boolean; key: string }) => c.key === "name")?.label, views: views.map((v: { name: string }) => v.name) };
    };
    expect(await made({ "x-lang": "en" })).toEqual({ field: "Name", views: ["Grid view"] });
    expect(await made({ "x-siso-lang": "en" })).toEqual({ field: "Name", views: ["Grid view"] });
    expect(await made({})).toEqual({ field: "Tên", views: ["Dạng lưới"] });
  });
});

describe("ops: restart, backup + restore, uninstall", () => {
  test("restart keeps data: a new process (new pool, new block) on the same database reads the same rows", async () => {
    const db = await freshDatabase();
    const first = await bench({ db });
    const api = first.as(ADMIN);
    const t = await api.data(api.post("/tables", { labelSingular: "Bền", labelPlural: "Bền" }));
    const r = await api.data(api.post(`/tables/${t.id}/records`, { values: { name: "còn đây" } }));
    await first.block.close();
    await db.pool.end();
    const pg = (await import("pg")).default;
    const pool = new pg.Pool({ connectionString: db.url });
    pool.on("error", () => undefined);
    const second = await bench({ db: { ...db, pool } });
    try {
      expect((await second.as(ADMIN).data(second.as(ADMIN).get(`/tables/${t.id}/records/${r.id}`))).name).toBe("còn đây");
      expect((await migrateBlock(pool, second.block)).applied).toEqual([]); // migrations do not run twice
    } finally {
      await second.block.close();
      await pool.end();
      await db.drop();
    }
  });

  test("backup and restore of the block's schema alone (pg_dump -n sheets) brings every row back", async (ctx) => {
    // pg_dump must be the server's major version: a newer pg_dump writes settings an older server refuses on restore.
    const server = Math.floor(Number((await b.db.pool.query<{ server_version_num: string }>("SHOW server_version_num")).rows[0]!.server_version_num) / 10000);
    const bin = [process.env.PG_BIN, "/opt/homebrew/opt/postgresql@16/bin", "/usr/lib/postgresql/16/bin", "/usr/lib/postgresql/17/bin", "/usr/local/opt/postgresql@16/bin", "/usr/bin"]
      .filter((dir): dir is string => !!dir && existsSync(dir + "/pg_dump") && existsSync(dir + "/pg_restore"))
      .find((dir) => Number(/(\d+)\./.exec(execFileSync(dir + "/pg_dump", ["--version"]).toString())?.[1]) === server);
    if (!bin) return ctx.skip(`needs pg_dump ${server} (set PG_BIN to its bin folder)`);
    const source = await bench();
    const target = await freshDatabase();
    try {
      const api = source.as(ADMIN);
      await api.data(api.post("/demo"));
      const before = await counts(source.db.pool);
      const dump = execFileSync(bin + "/pg_dump", ["--schema=sheets", "--no-owner", "--format=custom", source.db.url], { maxBuffer: 64 * 1024 * 1024 });
      execFileSync(bin + "/pg_restore", ["--no-owner", "--dbname", target.url], { input: dump });
      expect(await counts(target.pool)).toEqual(before);
      const restored = await bench({ db: target, lookup: erp });
      const bases = await restored.as(ADMIN).data(restored.as(ADMIN).get("/bases"));
      expect(bases.map((x: { name: string }) => x.name)).toContain(DEMO_BASE_NAME);
      await restored.block.close();
    } finally {
      await source.close();
      await target.drop();
    }
  }, 60_000);

  test("uninstall (DROP SCHEMA sheets) removes only the block: the host's own tables and rows are untouched", async () => {
    const host = await bench();
    try {
      await host.db.pool.query("CREATE TABLE public.products (sku text PRIMARY KEY, name text); INSERT INTO public.products VALUES ('SP-001','Nồi')");
      await host.as(ADMIN).data(host.as(ADMIN).post("/demo"));
      await host.db.pool.query("DROP SCHEMA sheets CASCADE");
      const left = await host.db.pool.query("SELECT sku, name FROM public.products");
      expect(left.rows).toEqual([{ sku: "SP-001", name: "Nồi" }]);
      const schemas = await host.db.pool.query("SELECT nspname FROM pg_namespace WHERE nspname='sheets'");
      expect(schemas.rowCount).toBe(0);
      // And it installs again from nothing.
      expect((await migrateBlock(host.db.pool, host.block)).applied).toEqual(["0001_sheets.sql", "0002_erp_sync.sql", "0003_files.sql", "0004_erp_doors_closed.sql", "0005_currency_recorded.sql"]);
    } finally {
      await host.close();
    }
  });
});

test("an Idempotency-Key is optional for agents, and a reused key with another body is refused", async () => {
  const table = await newTable("Khoá");
  const key = randomUUID();
  const one = await admin().data(admin().post(`/tables/${table.id}/records`, { values: { name: "a" } }, { "Idempotency-Key": key }));
  const replay = await admin().data(admin().post(`/tables/${table.id}/records`, { values: { name: "a" } }, { "Idempotency-Key": key }));
  assert.equal(replay.id, one.id);
  const reused = await admin().post(`/tables/${table.id}/records`, { values: { name: "b" } }, { "Idempotency-Key": key });
  assert.equal(reused.status, 409);
  const bare1 = await admin().data(admin().post(`/tables/${table.id}/records`, { values: { name: "c" } }));
  const bare2 = await admin().data(admin().post(`/tables/${table.id}/records`, { values: { name: "c" } }));
  assert.notEqual(bare1.id, bare2.id);
});
