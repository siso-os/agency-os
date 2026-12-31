// The sheets narrative: one long walk through the service and the routes on the test host (bases, tables, every
// field type, imports, duplicates, role limits, versions), in a fresh database. Role limits name roles, not role ids.
// Where it came from: PROVENANCE.md.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, test } from "vitest";
import * as XLSX from "xlsx";
import { matrixImportTable, type SheetImportData } from "../src/contracts/sheet-import.ts";
import { parseSheetImportFile } from "../src/contracts/sheet-import-file.ts";
import { sheetBaseSchema, sheetColumnSchema, sheetDeleteResultSchema, sheetRecordListSchema, sheetRecordSchema, sheetTableSchema, sheetViewStateSchema, type SheetTable } from "../src/contracts/sheets.ts";
import { mapAirtableField, mapAirtableValue } from "../src/import-source.ts";
import { SHEETS_ALL, SHEETS_MANAGE, SHEETS_READ, SHEETS_WRITE, SheetsError, type RequestActor, type SheetsService } from "../src/store.ts";
import { ADMIN, bench, body, STAFF, type Bench } from "./helpers.ts";

const uuid = () => randomUUID();
const workspaceId = "default";
let b: Bench;
let service: SheetsService;
const actor: RequestActor = { profileId: ADMIN.id, workspaceId, name: ADMIN.name, roles: ADMIN.roles, capabilities: [SHEETS_READ, SHEETS_WRITE, SHEETS_MANAGE, SHEETS_ALL] };
const other: RequestActor = { profileId: STAFF.id, workspaceId, name: STAFF.name, roles: STAFF.roles, capabilities: [SHEETS_READ, SHEETS_WRITE] };
const command = (key = uuid()) => ({ actor, idempotencyKey: key, requestId: uuid() });
const request = (path: string, init: { method?: string; headers?: Record<string, string>; body?: string } = {}) =>
  b.as(ADMIN).req(init.method ?? "GET", path.replace("/api/v1/sheets", ""), init.body, { "Idempotency-Key": uuid(), ...init.headers });
const rows = async (sheetId: string) => (await b.db.pool.query<{ id: string; values: Record<string, unknown>; autonumber: number; version: number }>(
  "SELECT id,values,autonumber,version FROM sheets.sheet_row WHERE workspace_id=$1 AND sheet_id=$2 ORDER BY autonumber", [workspaceId, sheetId])).rows;
const columns = async (sheetId: string) => (await b.db.pool.query<{ id: string; key: string; type: string; options: unknown; config: Record<string, unknown> }>(
  "SELECT * FROM sheets.sheet_column WHERE workspace_id=$1 AND sheet_id=$2 ORDER BY position", [workspaceId, sheetId])).rows;
const counts = async () => {
  const result: Record<string, number> = {};
  for (const relation of ["sheet_base", "sheet", "sheet_column", "sheet_row", "sheet_view", "sheet_base_person", "audit_log", "idempotency_receipts"]) {
    result[relation] = (await b.db.pool.query<{ n: number }>(`SELECT count(*)::int AS n FROM sheets.${relation} WHERE workspace_id=$1`, [workspaceId])).rows[0]!.n;
  }
  return result;
};

beforeAll(async () => {
  b = await bench();
  service = b.block.service!;
  await b.as(STAFF).data(b.as(STAFF).get("/me")); // the second person has been seen
});
afterAll(async () => {
  await b?.close();
});

test("Sheets persist in Postgres with versioned edits, replay safety, and owner isolation", async () => {
  const createdKey = uuid();
  const createdResponse = await request("/api/v1/sheets/tables", {
    method: "POST", headers: { "Idempotency-Key": createdKey }, body: JSON.stringify({ labelSingular: "Sheets proof", labelPlural: "Sheets proofs" }),
  });
  assert.equal(createdResponse.status, 200);
  const table = sheetTableSchema.parse((await body(createdResponse)).data);
  assert.equal(table.columns.length, 1);
  assert.equal(table.columns[0]?.key, "name");
  const createReplay = await request("/api/v1/sheets/tables", {
    method: "POST", headers: { "Idempotency-Key": createdKey }, body: JSON.stringify({ labelSingular: "Sheets proof", labelPlural: "Sheets proofs" }),
  });
  assert.equal(createReplay.status, 200);
  assert.equal(sheetTableSchema.parse((await body(createReplay)).data).id, table.id);

  const starter = sheetRecordListSchema.parse((await body(await request("/api/v1/sheets/tables/" + table.id + "/records"))).data);
  assert.equal(starter.totalCount, 1, "a new table starts with one empty row");
  assert.equal((await request("/api/v1/sheets/tables/" + table.id + "/records/" + starter.records[0]!.id, { method: "DELETE" })).status, 200);

  const columnResponse = await request("/api/v1/sheets/tables/" + table.id + "/columns", { method: "POST", body: JSON.stringify({ label: "Status", type: "text" }) });
  assert.equal(columnResponse.status, 200);
  const statusColumn = sheetColumnSchema.parse((await body(columnResponse)).data);
  assert.equal(statusColumn.key, "status");

  const createRow = async (name: string, status: string, key = uuid()) => {
    const response = await request("/api/v1/sheets/tables/" + table.id + "/records", { method: "POST", headers: { "Idempotency-Key": key }, body: JSON.stringify({ values: { name, status } }) });
    assert.equal(response.status, 200);
    return sheetRecordSchema.parse((await body(response)).data);
  };
  const firstRowKey = uuid();
  const firstRow = await createRow("Row one", "New", firstRowKey);
  const rowReplay = await createRow("Row one", "New", firstRowKey);
  assert.equal(rowReplay.id, firstRow.id, "retrying the create key does not add a duplicate row");
  const secondRow = await createRow("Row two", "New");
  const thirdRow = await createRow("Row three", "New");
  assert.equal(new Set([firstRow.id, secondRow.id, thirdRow.id]).size, 3);

  const invalidValue = await request("/api/v1/sheets/tables/" + table.id + "/records", { method: "POST", body: JSON.stringify({ values: { status: 42 } }) });
  assert.equal(invalidValue.status, 422);
  assert.match((await body(invalidValue)).error?.message ?? "", /does not take that value/);

  const editKey = uuid();
  const editedResponse = await request("/api/v1/sheets/tables/" + table.id + "/records/" + firstRow.id, {
    method: "PATCH", headers: { "If-Match": '"1"', "Idempotency-Key": editKey }, body: JSON.stringify({ values: { status: "Reviewed" } }),
  });
  assert.equal(editedResponse.status, 200);
  const edited = sheetRecordSchema.parse((await body(editedResponse)).data);
  assert.equal(edited.status, "Reviewed");
  assert.equal(edited.version, 2);
  const editReplay = await request("/api/v1/sheets/tables/" + table.id + "/records/" + firstRow.id, {
    method: "PATCH", headers: { "If-Match": '"1"', "Idempotency-Key": editKey }, body: JSON.stringify({ values: { status: "Reviewed" } }),
  });
  assert.equal(editReplay.status, 200);
  assert.deepEqual(sheetRecordSchema.parse((await body(editReplay)).data), edited);

  const stale = await request("/api/v1/sheets/tables/" + table.id + "/records/" + firstRow.id, { method: "PATCH", headers: { "If-Match": '"1"' }, body: JSON.stringify({ values: { status: "Stale write" } }) });
  assert.equal(stale.status, 409);
  assert.equal((await body(stale)).error?.code, "SHEETS_VERSION_CONFLICT");

  const reloaded = sheetRecordListSchema.parse((await body(await request("/api/v1/sheets/tables/" + table.id + "/records"))).data);
  assert.equal(reloaded.totalCount, 3);
  assert.equal(reloaded.records.find((row) => row.id === firstRow.id)?.status, "Reviewed");
  assert.equal(reloaded.records.find((row) => row.id === firstRow.id)?.version, 2);

  const rowPath = (row: { id: string }) => "/api/v1/sheets/tables/" + table.id + "/records/" + row.id;
  const staleDelete = await request(rowPath(firstRow), { method: "DELETE", headers: { "If-Match": '"1"' } });
  assert.equal(staleDelete.status, 409, "a stale tab cannot delete a row someone just changed");
  assert.equal((await body(staleDelete)).error?.code, "SHEETS_VERSION_CONFLICT");
  assert.equal((await request(rowPath(firstRow), { method: "DELETE", headers: { "If-Match": "latest" } })).status, 422);
  const keptRows = sheetRecordListSchema.parse((await body(await request("/api/v1/sheets/tables/" + table.id + "/records"))).data);
  assert.equal(keptRows.records.find((row) => row.id === firstRow.id)?.version, 2, "the changed row is still there");

  const freshDeleteKey = uuid();
  const freshDelete = await request(rowPath(secondRow), { method: "DELETE", headers: { "If-Match": '"1"', "Idempotency-Key": freshDeleteKey } });
  assert.equal(freshDelete.status, 200);
  assert.deepEqual(sheetDeleteResultSchema.parse((await body(freshDelete)).data), { deleted: true });
  const freshReplay = await request(rowPath(secondRow), { method: "DELETE", headers: { "If-Match": '"1"', "Idempotency-Key": freshDeleteKey } });
  assert.equal(freshReplay.status, 200, "retrying the delete key answers the same");
  const reusedKey = await request(rowPath(secondRow), { method: "DELETE", headers: { "Idempotency-Key": freshDeleteKey } });
  assert.equal(reusedKey.status, 409, "the version is part of what the key stands for");
  assert.equal((await body(reusedKey)).error?.code, "SHEETS_IDEMPOTENCY_KEY_REUSED");

  assert.equal((await request(rowPath(thirdRow), { method: "DELETE" })).status, 200);
  const afterDelete = sheetRecordListSchema.parse((await body(await request("/api/v1/sheets/tables/" + table.id + "/records"))).data);
  assert.equal(afterDelete.totalCount, 1);
  assert.deepEqual(afterDelete.records.map((row) => row.id), [firstRow.id]);

  const view = { sorts: [{ fieldKey: "status", direction: "desc" as const }], hiddenFields: ["status"] };
  const saveView = await request("/api/v1/sheets/tables/" + table.id + "/view", { method: "PUT", body: JSON.stringify(view) });
  assert.equal(saveView.status, 200);
  assert.deepEqual(sheetViewStateSchema.parse((await body(saveView)).data), view);
  assert.deepEqual(sheetViewStateSchema.parse((await body(await request("/api/v1/sheets/tables/" + table.id + "/view"))).data), view);

  const privateTable = await b.db.pool.query<{ id: string }>(
    "INSERT INTO sheets.sheet(workspace_id,base_id,table_key,name_singular,name_plural,label_singular,label_plural,owner_scope,owner_profile_id,created_by,updated_by) " +
      "VALUES($1,$3,'privateSheets','privateSheet','privateSheets','Private sheet','Private sheets','profile',$2,$2,$2) RETURNING id",
    [workspaceId, STAFF.id, table.baseId],
  );
  const privateTableId = privateTable.rows[0]!.id;
  await b.db.pool.query("INSERT INTO sheets.sheet_column(workspace_id,sheet_id,key,label,type,position,is_label,created_by,updated_by) VALUES($1,$2,'name','Name','text',0,true,$3,$3)", [workspaceId, privateTableId, STAFF.id]);
  assert.equal((await request("/api/v1/sheets/tables/" + privateTableId + "/records")).status, 404, "a different profile cannot resolve a profile-owned table");
  assert.equal((await b.as(STAFF).get("/tables/" + privateTableId + "/records")).status, 200);
  const listedTables = (await body(await request("/api/v1/sheets/tables"))).data as SheetTable[];
  assert.ok(!listedTables.some((candidate) => candidate.id === privateTableId));
  await b.db.pool.query("DELETE FROM sheets.sheet WHERE id=$1", [privateTableId]);

  // Base actions: appearance survives reads; a copy has new identities and an idempotent receipt.
  assert.ok(table.baseId);
  const basePath = "/api/v1/sheets/bases/" + table.baseId;
  const appearance = await request(basePath, { method: "PATCH", body: JSON.stringify({ initials: "HQ", color: "blush" }) });
  assert.equal(appearance.status, 200);
  assert.equal(sheetBaseSchema.parse((await body(appearance)).data).initials, "HQ");
  const copyKey = uuid();
  const duplicate = await request(basePath + "/duplicate", { method: "POST", headers: { "Idempotency-Key": copyKey }, body: "{}" });
  assert.equal(duplicate.status, 200);
  const copiedBase = sheetBaseSchema.parse((await body(duplicate)).data);
  assert.notEqual(copiedBase.id, table.baseId);
  assert.equal(copiedBase.initials, "HQ");
  assert.equal(copiedBase.color, "blush");
  assert.equal(sheetBaseSchema.parse((await body(await request(basePath + "/duplicate", { method: "POST", headers: { "Idempotency-Key": copyKey }, body: "{}" }))).data).id, copiedBase.id);
  const copiedTables = (await body(await request("/api/v1/sheets/tables?baseId=" + copiedBase.id))).data as SheetTable[];
  const copiedTable = copiedTables.find((candidate) => candidate.labelPlural === table.labelPlural)!;
  assert.ok(copiedTable);
  assert.notEqual(copiedTable.id, table.id);
  assert.notEqual(copiedTable.columns[0]?.id, table.columns[0]?.id);
  const copiedRecords = sheetRecordListSchema.parse((await body(await request("/api/v1/sheets/tables/" + copiedTable.id + "/records"))).data);
  assert.equal(copiedRecords.totalCount, 1);
  assert.equal(copiedRecords.records[0]?.name, "Row one");
  assert.notEqual(copiedRecords.records[0]?.id, firstRow.id);
  const countBefore = (await counts()).sheet_base;
  const hidden = (await b.db.pool.query<{ id: string }>(
    "INSERT INTO sheets.sheet(workspace_id,base_id,table_key,name_singular,name_plural,label_singular,label_plural,owner_scope,owner_profile_id) VALUES($1,$2,'hiddenOne','hiddenOne','hiddenOnes','Hidden','Hidden','profile',$3) RETURNING id",
    [workspaceId, table.baseId, STAFF.id])).rows[0]!.id;
  const hiddenDuplicate = await request(basePath + "/duplicate", { method: "POST", body: "{}" });
  assert.equal(hiddenDuplicate.status, 404, "a copy refuses a base with a profile-owned table the caller cannot see");
  assert.equal((await counts()).sheet_base, countBefore, "a refused duplicate leaves no partial base");
  await b.db.pool.query("DELETE FROM sheets.sheet WHERE id=$1", [hidden]);
});

describe("imports and base copies on real Postgres", () => {
  test("real Postgres imports parsed CSV values and inferred types through HTTP", async () => {
    const input = parseSheetImportFile(new TextEncoder().encode(
      "Name,Active,Count,Date,Email,Website\nAlex,true,12,2026-10-08,alex@example.invalid,https://example.invalid\nBlair,false,0,2026-10-09,blair@example.invalid,https://example.invalid/b\n",
    ), "Roster.csv", "csv");
    const response = await request("/api/v1/sheets/import", { method: "POST", body: JSON.stringify(input) });
    assert.equal(response.status, 200, JSON.stringify(await response.clone().json()));
    const imported = (await body(response)).data as { base: { id: string }; tableIds: string[] };
    const sheetId = imported.tableIds[0]!;
    assert.deepEqual((await columns(sheetId)).map((column) => column.type), ["text", "boolean", "number", "date", "email", "links"]);
    assert.deepEqual((await rows(sheetId)).map((row) => row.values), input.tables[0]!.rows.map((row) => Object.fromEntries(row.cells.map((cell, i) => [`field${i + 1}`, cell]))));
    const reloaded = await service.listRecords(actor, sheetId, {});
    assert.equal(reloaded.records.length, 2);
    assert.equal(reloaded.records.find((row) => row.field1 === "Alex")?.field3, 12);
    assert.equal((await service.listTables(actor, imported.base.id)).length, 1);
  });

  test("real Postgres imports every parsed Excel worksheet including empty tables", async () => {
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([["Name", "Score"], ["Alex", 2.5], ["Blair", 0]]), "People");
    XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([["Project", "Active"], ["Launch", true]]), "Projects");
    XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([["Notes"]]), "Empty");
    const input = parseSheetImportFile(XLSX.write(book, { type: "array", bookType: "xlsx" }), "Workbook.xlsx", "excel");
    const imported = await service.importBase(command(), input);
    assert.equal(imported.base.tableCount, 3);
    const tables = (await b.db.pool.query("SELECT label_plural,position FROM sheets.sheet WHERE workspace_id=$1 AND base_id=$2 ORDER BY position", [workspaceId, imported.base.id])).rows;
    assert.deepEqual(tables, [{ label_plural: "People", position: 0 }, { label_plural: "Projects", position: 1 }, { label_plural: "Empty", position: 2 }]);
    for (const [i, table] of input.tables.entries()) {
      assert.deepEqual((await columns(imported.tableIds[i]!)).map((column) => column.type), table.columns.map((column) => column.type));
      assert.deepEqual((await rows(imported.tableIds[i]!)).map((row) => row.values), table.rows.map((row) => Object.fromEntries(row.cells.map((cell, c) => [`field${c + 1}`, cell]))));
      assert.equal((await service.listViews(actor, imported.tableIds[i]!)).length, 1);
    }
  });

  const linkedInput: SheetImportData = {
    source: "airtable", name: "Synthetic linked base", tables: [
      { sourceId: "tblPeople", name: "People", columns: [
        { label: "Name", type: "text", options: [], config: {} },
        mapAirtableField({ id: "projects", name: "Projects", type: "multipleRecordLinks", options: { linkedTableId: "tblProjects" } }, ["tblPeople", "tblProjects"]),
        mapAirtableField({ id: "amount", name: "Budget", type: "currency", options: { symbol: "EUR", precision: 2 } }, []),
        mapAirtableField({ id: "status", name: "Status", type: "singleSelect", options: { choices: [{ id: "ready", name: "Ready" }, { id: "new", name: "New" }] } }, []),
        mapAirtableField({ id: "tags", name: "Tags", type: "multipleSelects", options: { choices: [{ id: "tag", name: "Priority" }] } }, []),
      ], rows: [] },
      { sourceId: "tblProjects", name: "Projects", columns: [
        { label: "Name", type: "text", options: [], config: {} },
        { label: "People", type: "recordLink", linkedTable: "tblPeople", options: [], config: {} },
      ], rows: [{ sourceId: "recLaunch", cells: ["Launch", ["recAlex", "recBlair"]] }] },
    ],
  };
  linkedInput.tables[0]!.rows = [
    { sourceId: "recAlex", cells: ["Alex", ["recLaunch"], mapAirtableValue({ id: "amount", name: "Budget", type: "currency" }, linkedInput.tables[0]!.columns[2]!, 12.34), "OPTION_1", ["OPTION_1"]] },
    { sourceId: "recBlair", cells: ["Blair", [], { amountMicros: -500000, currencyCode: "EUR" }, "OPTION_2", []] },
  ];
  let linkedBase: Awaited<ReturnType<SheetsService["importBase"]>>;

  test("real Postgres maps Airtable links, exact currency and select options; concurrent replay makes one base", async () => {
    const before = await counts();
    const once = command();
    const [first, concurrent] = await Promise.all([service.importBase(once, linkedInput), service.importBase(once, linkedInput)]);
    linkedBase = first;
    assert.deepEqual(concurrent, first);
    assert.deepEqual(await service.importBase(once, linkedInput), first);
    const after = await counts();
    assert.equal(after.sheet_base, before.sheet_base! + 1);
    assert.equal(after.idempotency_receipts, before.idempotency_receipts! + 1);
    assert.equal(after.audit_log, before.audit_log! + 1);
    const people = await rows(first.tableIds[0]!);
    const projects = await rows(first.tableIds[1]!);
    assert.deepEqual(people[0]!.values.field2, [projects[0]!.id]);
    assert.deepEqual(projects[0]!.values.field2, people.map((row) => row.id));
    assert.deepEqual(people[0]!.values.field3, { amountMicros: 12340000, currencyCode: "EUR" });
    assert.deepEqual(people[1]!.values.field3, { amountMicros: -500000, currencyCode: "EUR" });
    assert.equal(people[0]!.values.field4, "OPTION_1");
    assert.deepEqual(people[0]!.values.field5, ["OPTION_1"]);
    const fields = await columns(first.tableIds[0]!);
    assert.equal(fields[1]!.config.linkedTableId, first.tableIds[1]);
    assert.deepEqual(fields[2]!.config, linkedInput.tables[0]!.columns[2]!.config);
    assert.deepEqual(fields[3]!.options, linkedInput.tables[0]!.columns[3]!.options);
    assert.deepEqual(fields[4]!.options, linkedInput.tables[0]!.columns[4]!.options);
    assert.deepEqual((await service.listRecords(actor, first.tableIds[0]!, {})).records.find((row) => row.id === people[0]!.id)?.field2, [{ id: projects[0]!.id, label: "Launch" }]);
    const auditRow = (await b.db.pool.query("SELECT action,after_redacted FROM sheets.audit_log WHERE workspace_id=$1 AND entity_id=$2", [workspaceId, first.base.id])).rows;
    assert.deepEqual(auditRow, [{ action: "sheets.base.import", after_redacted: { source: "airtable", tableCount: 2, rowCount: 3 } }]);
    await assert.rejects(async () => service.importBase(once, { ...linkedInput, name: "Changed" }), /different change/);
    assert.deepEqual(await counts(), after);
  });

  test("real Postgres failure in the second 500-row batch rolls back the entire import and key", async () => {
    const trigger = "sheets_test_" + uuid().replaceAll("-", "");
    const before = await counts();
    // A genuine database exception after 500 inserts, not an injected query implementation.
    await b.db.pool.query(`CREATE FUNCTION sheets.${trigger}() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.workspace_id='${workspaceId}' AND NEW.values->>'field1'='REJECT_REALPG' THEN RAISE EXCEPTION 'realpg row failure'; END IF; RETURN NEW; END $$`);
    await b.db.pool.query(`CREATE TRIGGER ${trigger} BEFORE INSERT ON sheets.sheet_row FOR EACH ROW EXECUTE FUNCTION sheets.${trigger}()`);
    const input: SheetImportData = { source: "csv", name: "Rollback proof", tables: [matrixImportTable("Rows", [["Name"], ...Array.from({ length: 501 }, (_, i) => [i === 500 ? "REJECT_REALPG" : `Row ${i}`])], "rows")] };
    const once = command();
    try {
      await assert.rejects(() => service.importBase(once, input), (error: unknown) => error instanceof Error && error.message === "realpg row failure" && (error as Error & { code?: string }).code === "P0001");
      assert.deepEqual(await counts(), before, "no base, table, field, row, view, person, audit or receipt survives");
    } finally {
      await b.db.pool.query(`DROP TRIGGER ${trigger} ON sheets.sheet_row`);
      await b.db.pool.query(`DROP FUNCTION sheets.${trigger}()`);
    }
    const retry = await service.importBase(once, input);
    const saved = await rows(retry.tableIds[0]!);
    assert.equal(saved.length, 501);
    assert.deepEqual(saved.map((row) => row.autonumber), Array.from({ length: 501 }, (_, i) => i + 1));
    assert.equal((await counts()).sheet_base, before.sheet_base! + 1);
  });

  test("real Postgres duplicates tables, fields, saved views, restrictions and remapped bidirectional links; source stays untouched", async () => {
    assert.ok(linkedBase!);
    const source = linkedBase;
    const [peopleId, projectsId] = source.tableIds as [string, string];
    await service.updateBase(command(), source.base.id, { color: "blush", initials: "LP" });
    await service.createView(command(), peopleId, { name: "Ready", state: { sorts: [{ fieldKey: "field1", direction: "desc" }], hiddenFields: ["field3"], filters: [{ fieldKey: "field4", operator: "is", value: "OPTION_1" }], groupBy: "field4" } });
    await b.db.pool.query("UPDATE sheets.sheet SET description='Synthetic description',icon='IconHeart' WHERE workspace_id=$1 AND id=$2", [workspaceId, peopleId]);
    await b.db.pool.query("INSERT INTO sheets.sheet_role_access(workspace_id,sheet_id,role) VALUES($1,$2,'CEO')", [workspaceId, peopleId]);
    await b.db.pool.query("UPDATE sheets.sheet SET owner_scope='profile',owner_profile_id=$3 WHERE workspace_id=$1 AND id=$2", [workspaceId, projectsId, actor.profileId]);
    const snapshot = async () => {
      const relations: Record<string, unknown> = {};
      relations.base = (await b.db.pool.query("SELECT * FROM sheets.sheet_base WHERE workspace_id=$1 AND id=$2", [workspaceId, source.base.id])).rows;
      relations.tables = (await b.db.pool.query("SELECT * FROM sheets.sheet WHERE workspace_id=$1 AND base_id=$2 ORDER BY id", [workspaceId, source.base.id])).rows;
      for (const relation of ["sheet_column", "sheet_row", "sheet_view", "sheet_role_access"]) {
        relations[relation] = (await b.db.pool.query(`SELECT * FROM sheets.${relation} r WHERE workspace_id=$1 AND sheet_id=ANY($2::uuid[]) ORDER BY sheet_id,to_jsonb(r)::text`, [workspaceId, source.tableIds])).rows;
      }
      return relations;
    };
    const original = await snapshot();
    const before = await counts();
    const once = command();
    const copy = await service.duplicateBase(once, source.base.id, {});
    assert.deepEqual(await service.duplicateBase(once, source.base.id, {}), copy);
    assert.equal(copy.tableCount, 2);
    assert.equal(copy.initials, "LP");
    assert.equal(copy.color, "blush");
    const copiedTables = (await b.db.pool.query("SELECT * FROM sheets.sheet WHERE workspace_id=$1 AND base_id=$2 ORDER BY position", [workspaceId, copy.id])).rows;
    const newPeople = String(copiedTables[0]!.id);
    const newProjects = String(copiedTables[1]!.id);
    assert.notEqual(newPeople, peopleId);
    assert.notEqual(newProjects, projectsId);
    assert.equal(copiedTables[0]!.description, "Synthetic description");
    assert.equal(copiedTables[0]!.icon, "IconHeart");
    assert.equal(copiedTables[1]!.owner_scope, "profile");
    assert.equal(copiedTables[1]!.owner_profile_id, actor.profileId);
    const originalPeople = await rows(peopleId);
    const originalProjects = await rows(projectsId);
    const copiedPeople = await rows(newPeople);
    const copiedProjects = await rows(newProjects);
    assert.equal(copiedPeople.length, 2);
    assert.equal(copiedProjects.length, 1);
    const remapped = new Map([...originalPeople, ...originalProjects].map((row, i) => [row.id, [...copiedPeople, ...copiedProjects][i]!.id]));
    for (const [oldId, newId] of remapped) assert.notEqual(oldId, newId);
    assert.deepEqual(copiedPeople.map((row) => row.values), originalPeople.map((row) => ({ ...row.values, field2: (row.values.field2 as string[]).map((id) => remapped.get(id)) })));
    assert.deepEqual(copiedProjects[0]!.values, { ...originalProjects[0]!.values, field2: copiedPeople.map((row) => row.id) });
    for (const [oldId, newId, target] of [[peopleId, newPeople, newProjects], [projectsId, newProjects, newPeople]]) {
      const oldFields = await columns(oldId!);
      const newFields = await columns(newId!);
      assert.equal(newFields.length, oldFields.length);
      for (const [i, field] of newFields.entries()) {
        const prior = oldFields[i]!;
        assert.notEqual(field.id, prior.id);
        const { id: _old, created_at: _ca, updated_at: _ua, sheet_id: _sid, ...oldSettings } = prior as typeof prior & Record<string, unknown>;
        const { id: _new, created_at: _cb, updated_at: _ub, sheet_id: _nid, ...newSettings } = field as typeof field & Record<string, unknown>;
        assert.deepEqual(newSettings, { ...oldSettings, config: prior.type === "recordLink" ? { linkedTableId: target } : prior.config });
      }
      const oldViews = await service.listViews(actor, oldId!);
      const newViews = await service.listViews(actor, newId!);
      assert.deepEqual(newViews.map((view) => ({ name: view.name, position: view.position, state: view.state })), oldViews.map((view) => ({ name: view.name, position: view.position, state: view.state })));
      assert.ok(newViews.every((view) => oldViews.every((prior) => prior.id !== view.id)));
    }
    assert.deepEqual((await b.db.pool.query("SELECT role FROM sheets.sheet_role_access WHERE workspace_id=$1 AND sheet_id=$2", [workspaceId, newPeople])).rows, [{ role: "CEO" }]);
    assert.deepEqual(await snapshot(), original);
    const after = await counts();
    assert.equal(after.sheet_base, before.sheet_base! + 1);
    assert.equal(after.audit_log, before.audit_log! + 1);
    assert.equal(after.idempotency_receipts, before.idempotency_receipts! + 1);
    assert.deepEqual((await b.db.pool.query("SELECT action,after_redacted FROM sheets.audit_log WHERE workspace_id=$1 AND entity_id=$2", [workspaceId, copy.id])).rows, [{ action: "sheets.base.duplicate", after_redacted: { sourceBaseId: source.base.id, name: copy.name } }]);
    await assert.rejects(() => service.listRecords(other, newProjects, {}), (error: unknown) => error instanceof SheetsError && error.code === "SHEETS_TABLE_NOT_FOUND");
  });

  describe("real Postgres import limits return clean refusals without writes", () => {
    const table = matrixImportTable("Rows", [["Name"], ["Alex"]], "rows");
    const base = { source: "csv", name: "Limit proof", tables: [table] };
    const cases: [string, unknown, RegExp][] = [
      ["tables", { ...base, tables: Array.from({ length: 101 }, (_, i) => ({ ...table, sourceId: String(i) })) }, /100/],
      ["columns", { ...base, tables: [{ ...table, columns: Array.from({ length: 201 }, () => table.columns[0]), rows: [] }] }, /200/],
      ["rows", { ...base, tables: [{ ...table, rows: Array.from({ length: 50001 }, (_, i) => ({ sourceId: String(i), cells: ["Alex"] })) }] }, /50,?000/],
      ["rows across tables", { ...base, tables: [25000, 25001].map((n, i) => ({ ...table, sourceId: String(i), rows: Array.from({ length: n }, (_, r) => ({ sourceId: String(r), cells: ["Alex"] })) })) }, /50,000 rows/],
      ["cells", { ...base, tables: [{ ...table, columns: Array.from({ length: 200 }, () => table.columns[0]), rows: Array.from({ length: 5001 }, (_, i) => ({ sourceId: String(i), cells: Array(200).fill("x") })) }] }, /1,000,000 cells/],
      ["bytes", { ...base, tables: [{ ...table, columns: [{ ...table.columns[0], type: "longText" }], rows: Array.from({ length: 300 }, (_, i) => ({ sourceId: String(i), cells: ["x".repeat(70000)] })) }] }, /20 MB/],
      ["options", { ...base, tables: [{ ...table, columns: [{ ...table.columns[0], type: "select", options: Array.from({ length: 201 }, (_, i) => ({ label: String(i), value: String(i), color: "gray" })) }], rows: [] }] }, /200/],
    ];
    for (const [name, input, message] of cases) {
      test(name, async () => {
        const before = await counts();
        await assert.rejects(async () => service.importBase(command(), input), message);
        assert.deepEqual(await counts(), before);
      });
    }
    test("over HTTP the refusal is a 422 INVALID_REQUEST and writes nothing", async () => {
      const before = await counts();
      const response = await request("/api/v1/sheets/import", { method: "POST", body: JSON.stringify(cases[0]![1]) });
      assert.equal(response.status, 422);
      assert.equal((await body(response)).error?.code, "INVALID_REQUEST");
      assert.deepEqual(await counts(), before);
    });
  });
});
