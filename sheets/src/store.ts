// The sheets store: bases, tables, columns, rows and saved views in the block's own schema `sheets`. The host's people
// and roles come through BlockHost (sheet_person keeps what the block has seen); a workspace's writes are serialised by
// an advisory lock; an ERP record field reads host.lookup; a change journal sits behind undo and live updates.
// Where it came from: PROVENANCE.md.
import { sheetImportDataSchema, type SheetImportData, type SheetImportResult } from "./contracts/sheet-import.ts";
import { createHash, randomUUID } from "node:crypto";
import type pg from "pg";
import type { PoolClient } from "pg";
import type { BlockLookup } from "@siso-blocks/host";
import { z } from "zod";

type DatabasePool = pg.Pool;
/** Who is asking, as the block sees them: the host's user, their workspace, and the block capabilities they hold. */
export type RequestActor = {
  profileId: string;
  workspaceId: string;
  name: string;
  roles: string[];
  capabilities: string[];
  /** The screen's language (its x-lang header): the names the store makes follow it. Vietnamese when absent. */
  lang?: "vi" | "en";
};
import { DEFAULT_LABEL_FIELD, DEFAULT_VIEW_NAME, DEFAULT_CURRENCY } from "./names.ts";
import {
  SHEET_VIEW_STATE_EMPTY,
  isComputedSheetColumnType,
  sheetAccessSchema,
  sheetAccessUpdateSchema,
  sheetBaseCreateSchema,
  sheetBaseDuplicateSchema,
  sheetBasePersonUpdateSchema,
  sheetBaseSchema,
  sheetBaseUpdateSchema,
  sheetColumnConversionSchema,
  sheetColumnCreateSchema,
  sheetColumnSchema,
  sheetColumnTypeSchema,
  sheetColumnUpdateSchema,
  sheetPersonSchema,
  sheetRecordCreateSchema,
  sheetRecordSchema,
  sheetRecordUpdateSchema,
  sheetRecordValuesSchema,
  sheetRecordVersionSchema,
  sheetSavedViewStateSchema,
  sheetTableCreateSchema,
  sheetTableSchema,
  sheetTableUpdateSchema,
  sheetViewCreateSchema,
  sheetViewSchema,
  sheetViewStateSchema,
  sheetViewUpdateSchema,
  type SheetAccess,
  type SheetBase,
  type SheetColumn,
  type SheetColumnConfig,
  type SheetColumnConversion,
  type SheetColumnOption,
  type SheetColumnType,
  type SheetDeleteResult,
  type SheetPerson,
  type SheetRecord,
  type SheetRecordList,
  type SheetSavedViewState,
  type SheetSavedViewStateInput,
  type SheetTable,
  type SheetView,
  type SheetViewState,
} from "./contracts/sheets.ts";
import { buttonHref, convertSheetValue, optionsFromValues, sheetValueProblem, sheetValueText } from "./contracts/sheet-fields.ts";
import { calculateSheets, type CalculationSheet } from "./univer.ts";
import { excelProblem } from "./contracts/excel.ts";
import { evaluateFormula, FormulaError, formulaText, parseFormula, type FormulaValue, type ParsedFormula } from "./contracts/sheet-formula.ts";

type Row = Record<string, any>;
type SheetsRecordPage = SheetRecordList & { nextCursor?: string };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const RESERVED_COLUMN_KEYS = new Set(["id", "version"]);
const RECORD_PAGE_DEFAULT = 100;
const RECORD_PAGE_MAX = 200;
/** Rows one batch request may create, edit or delete (a paste of 500 rows is one request and one undo). */
export const RECORD_BATCH_MAX = 500;
/** Types the first column (the one a row is named by) may take. */
const LABEL_COLUMN_TYPES = new Set<SheetColumnType>(["text", "longText", "number", "email", "phone", "barcode", "date", "dateTime", "formula", "autonumber", "currency", "percent", "duration", "createdTime"]);

export class SheetsError extends Error {
  readonly code: string;
  constructor(code: string, message = code) {
    super(message);
    this.code = code;
    this.name = "SheetsError";
  }
}

const cut = (value: string, limit: number): string => (value.length > limit ? value.slice(0, limit) : value);
const invalidError = (message: string) => new SheetsError("SHEETS_INVALID:" + message, message);
const notFound = () => new SheetsError("SHEETS_TABLE_NOT_FOUND", "That table is not one of this workspace's sheets");
const asRows = (value: unknown): Row[] =>
  Array.isArray(value) ? value.filter((row): row is Row => Boolean(row) && typeof row === "object" && !Array.isArray(row)) : [];
const iso = (value: unknown): string | null => (value instanceof Date ? value.toISOString() : typeof value === "string" ? value : null);

function jsonArray(value: unknown): unknown[] {
  if (Array.isArray(value)) return value;
  if (typeof value === "string") {
    try {
      const parsed: unknown = JSON.parse(value);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

function jsonObject(value: unknown): Record<string, unknown> {
  if (value && typeof value === "object" && !Array.isArray(value)) return value as Record<string, unknown>;
  if (typeof value === "string") {
    try {
      const parsed: unknown = JSON.parse(value);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed as Record<string, unknown> : {};
    } catch {
      return {};
    }
  }
  return {};
}

/** The first free stable key for a label. */
function derivedName(label: string, taken: Set<string>): string {
  // Vietnamese labels keep their letters: "Tên hàng" → tenHang, "Đơn giá" → donGia (marks dropped, đ → d).
  const words = label.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").replace(/[^A-Za-z0-9]+/g, " ").trim().split(/\s+/).filter(Boolean);
  const [first = "", ...rest] = words;
  let base = (first.toLowerCase() + rest.map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()).join(""))
    .replace(/[^A-Za-z0-9]/g, "");
  if (!/^[A-Za-z]/.test(base)) base = "sheet" + base;
  base = cut(base, 56) || "sheet";
  if (!taken.has(base)) return base;
  for (let index = 2; index < 1000; index += 1) {
    const candidate = base + index;
    if (!taken.has(candidate)) return candidate;
  }
  throw invalidError("No free name is left for that label");
}

function optionValue(value: string, taken: Set<string>): string {
  let base = value.toUpperCase().replace(/[^A-Z0-9]+/g, "_").replace(/^_+|_+$/g, "");
  if (!base) base = "OPTION";
  base = cut(base, 56);
  if (!taken.has(base)) return base;
  for (let index = 2; index < 1000; index += 1) {
    const candidate = cut(base + "_" + index, 60);
    if (!taken.has(candidate)) return candidate;
  }
  throw invalidError("Too many options share one name");
}

function normalizedOptions(options: SheetColumnOption[] | undefined): SheetColumnOption[] {
  const seen = new Set<string>();
  return (options ?? []).map((option) => {
    const value = optionValue(option.value || option.label, seen);
    seen.add(value);
    return { value, label: option.label, ...(option.color ? { color: option.color } : { color: "gray" }) };
  });
}

/** Only the config keys a type uses are kept. */
const CONFIG_KEYS: Partial<Record<SheetColumnType, Array<keyof SheetColumnConfig>>> = {
  number: ["decimals"], percent: ["decimals"], currency: ["decimals", "currencyCode"], rating: ["max"],
  duration: ["durationFormat"], formula: ["expression", "numberFormat", "decimals"], recordLink: ["linkedTableId"],
  lookup: ["linkFieldKey", "targetFieldKey"], rollup: ["linkFieldKey", "targetFieldKey", "rollup", "decimals"],
  count: ["linkFieldKey"], button: ["buttonLabel", "url"], date: ["includeTime"], dateTime: ["includeTime"],
  erpRecord: ["erpKind"],
};
function configFor(type: SheetColumnType, config: SheetColumnConfig | undefined): SheetColumnConfig {
  const keys = CONFIG_KEYS[type] ?? [];
  const kept: Record<string, unknown> = {};
  for (const key of keys) if (config?.[key] !== undefined) kept[key] = config[key];
  return kept as SheetColumnConfig;
}

function columnFromRow(row: Row): SheetColumn {
  const options = jsonArray(row.options).filter((option): option is Row =>
    Boolean(option) && typeof option === "object" && !Array.isArray(option));
  return sheetColumnSchema.parse({
    id: String(row.id),
    key: String(row.key),
    label: String(row.label),
    type: row.type,
    isLabel: row.is_label === true,
    isSystem: row.is_system === true,
    // A computed field is never typed into.
    editable: row.editable !== false && !isComputedSheetColumnType(row.type),
    options,
    description: typeof row.description === "string" ? row.description : null,
    config: jsonObject(row.config),
  });
}

function tableFromRows(sheet: Row, columnRows: Row[]): SheetTable {
  return sheetTableSchema.parse({
    id: String(sheet.id),
    nameSingular: String(sheet.name_singular),
    namePlural: String(sheet.name_plural),
    labelSingular: String(sheet.label_singular),
    labelPlural: String(sheet.label_plural),
    icon: String(sheet.icon ?? "IconTable"),
    columns: columnRows.map(columnFromRow),
    baseId: sheet.base_id ? String(sheet.base_id) : null,
    description: typeof sheet.description === "string" ? sheet.description : null,
    position: Number(sheet.position ?? 0),
    restricted: sheet.restricted === true,
  });
}

function baseFromRow(row: Row): SheetBase {
  return sheetBaseSchema.parse({
    id: String(row.id),
    name: String(row.name),
    color: row.color,
    initials: row.initials ?? "",
    tableCount: Number(row.table_count ?? 0),
    starred: row.starred === true,
    lastOpenedAt: iso(row.last_opened_at),
    createdAt: iso(row.created_at) ?? new Date(0).toISOString(),
  });
}

/** A stored view state, with fields that no longer exist dropped (a deleted field leaves views tidy). */
function viewState(table: SheetTable, state: unknown): SheetSavedViewState {
  const parsed = sheetSavedViewStateSchema.safeParse(jsonObject(state));
  const value = parsed.success ? parsed.data : sheetSavedViewStateSchema.parse({});
  const keys = new Set(table.columns.map((column) => column.key));
  return {
    sorts: value.sorts.filter((sort) => keys.has(sort.fieldKey)),
    hiddenFields: value.hiddenFields.filter((key) => keys.has(key) && !table.columns.find((column) => column.key === key)?.isLabel),
    filters: value.filters.filter((filter) => keys.has(filter.fieldKey)),
    groupBy: value.groupBy && keys.has(value.groupBy) ? value.groupBy : null,
    layout: value.layout,
    stackBy: value.stackBy && fieldOfType(table, value.stackBy, STACK_TYPES) ? value.stackBy : null,
    dateField: value.dateField && fieldOfType(table, value.dateField, DATE_TYPES) ? value.dateField : null,
    coverField: value.coverField && fieldOfType(table, value.coverField, COVER_TYPES) ? value.coverField : null,
  };
}

/** The field kinds each layout setting may name (kanban stacks by a single select, calendar by a date, gallery covers from files). */
const STACK_TYPES = ["select"] as const;
const DATE_TYPES = ["date", "dateTime", "createdTime", "lastModifiedTime"] as const;
const COVER_TYPES = ["attachment"] as const;
function fieldOfType(table: SheetTable, key: string, types: readonly string[]): boolean {
  const column = table.columns.find((entry) => entry.key === key);
  return Boolean(column && types.includes(column.type));
}

function viewFromRow(table: SheetTable, row: Row): SheetView {
  return sheetViewSchema.parse({ id: String(row.id), name: String(row.name), position: Number(row.position ?? 0), state: viewState(table, row.state) });
}

async function tx<T>(db: DatabasePool, work: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await db.connect();
  try {
    await client.query("BEGIN");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch {
      /* the original failure is the one that matters */
    }
    throw error;
  }
  finally {
    client.release();
  }
}

/** Can this person see every table, whatever roles it is limited to? */
const seesAll = (actor: RequestActor) => actor.capabilities.includes(SHEETS_ALL);
/** The ERP copy's doors (`erp:<kind>`, named by the host, written by erp.ts) are worked out per request: never a
 *  person's stored role, and offered in the access dialog only on the list that already holds that door. */
const isErpDoor = (role: string) => role.startsWith("erp:");

/**
 * The visibility test for a table aliased `s`, with the actor's profile id, sees-all flag and role
 * names at $p, $p+1 and $p+2. A table with no role limits is seen by everyone who can read sheets.
 */
function visibleSql(p: number): string {
  return `(s.owner_scope='workspace' OR s.owner_profile_id=$${p}) AND ($${p + 1}::boolean OR NOT EXISTS (SELECT 1 FROM sheets.sheet_role_access a WHERE a.workspace_id=s.workspace_id AND a.sheet_id=s.id) OR EXISTS (SELECT 1 FROM sheets.sheet_role_access a WHERE a.workspace_id=s.workspace_id AND a.sheet_id=s.id AND a.role = ANY($${p + 2}::text[])))`;
}
const visibleArgs = (actor: RequestActor) => [actor.profileId, seesAll(actor), actor.roles];
const restrictedSql = "EXISTS (SELECT 1 FROM sheets.sheet_role_access a WHERE a.workspace_id=s.workspace_id AND a.sheet_id=s.id) AS restricted";

/** What a field gives a formula: numbers as numbers, choices as their labels, links as their names. */
function formulaInput(column: SheetColumn, value: unknown): FormulaValue {
  if (value === null || value === undefined) return null;
  switch (column.type) {
    case "number": case "percent": case "rating": case "duration": case "count": case "autonumber":
      return typeof value === "number" ? value : null;
    case "currency": {
      const micros = (value as Row)?.amountMicros;
      return Number.isSafeInteger(micros) ? micros / 1_000_000 : null;
    }
    case "boolean": return value === true;
    case "multiSelect":
      return Array.isArray(value) ? value.map((entry) => column.options.find((option) => option.value === entry)?.label ?? String(entry)) : null;
    case "attachment":
      return Array.isArray(value) ? value.map((entry) => String((entry as Row)?.name ?? "")) : null;
    case "user": case "recordLink": case "erpRecord":
      return Array.isArray(value) ? value.map((entry) => (typeof entry === "object" && entry ? String((entry as Row).label ?? "") : String(entry))) : null;
    case "lookup": case "rollup": case "formula":
      return Array.isArray(value) ? value as FormulaValue[] : (typeof value === "object" ? null : value as FormulaValue);
    default:
      return typeof value === "object" ? sheetValueText(column, value) : value as FormulaValue;
  }
}

function rollup(values: unknown[], fn: string | undefined): FormulaValue {
  const flat = values.flatMap((value) => (Array.isArray(value) ? value : [value]));
  const present = flat.filter((value) => value !== null && value !== undefined && value !== "");
  const numbers = present.map((value) => (typeof value === "number" ? value : typeof value === "object" && value && Number.isSafeInteger((value as Row).amountMicros) ? (value as Row).amountMicros / 1_000_000 : Number(value))).filter((value) => Number.isFinite(value));
  switch (fn ?? "sum") {
    case "sum": return numbers.reduce((sum, value) => sum + value, 0);
    case "average": return numbers.length ? numbers.reduce((sum, value) => sum + value, 0) / numbers.length : null;
    case "min": return numbers.length ? Math.min(...numbers) : null;
    case "max": return numbers.length ? Math.max(...numbers) : null;
    case "count": return numbers.length;
    case "countAll": return present.length;
    case "concat": return present.map((value) => formulaText(value as FormulaValue)).join(", ");
    case "unique": return [...new Set(present.map((value) => formulaText(value as FormulaValue)))].join(", ");
    case "and": return present.length > 0 && present.every(Boolean);
    case "or": return present.some(Boolean);
    default: return null;
  }
}

type Snapshot = { values: Record<string, unknown>; version: number; autonumber: number | null; createdBy: string | null; createdAt: string | null };
type JournalEntry = { kind: "create" | "update" | "delete"; recordId: string; before: Snapshot | null; after: Snapshot | null; versionAfter: number | null };
const snapshot = (row: Row): Snapshot => ({
  values: jsonObject(row.values), version: Number(row.version), autonumber: row.autonumber == null ? null : Number(row.autonumber),
  createdBy: row.created_by == null ? null : String(row.created_by), createdAt: iso(row.created_at),
});

/** What a watcher of a table hears: which rows changed (it re-reads them with its own rights), or that the table did. */
export type SheetChangeEvent = {
  workspaceId: string;
  tableId: string;
  by: string;
  kind: "records" | "table";
  records?: Array<{ id: string; op: "create" | "update" | "delete"; version: number | null }>;
  more?: boolean;
};
export const SHEETS_CHANNEL = "sheets_events";
/** pg_notify inside the transaction: Postgres delivers it only if the change commits, to every API process. */
export async function notifyChange(client: PoolClient, event: SheetChangeEvent): Promise<void> {
  await client.query("SELECT pg_notify($1, $2)", [SHEETS_CHANNEL, JSON.stringify(event)]);
}

type LinkedRows = Map<string, SheetRecord>;
type ProjectContext = {
  /** Linked tables' rows, by link field key, already projected one level deep. */
  linked: Map<string, { table: SheetTable; rows: LinkedRows }>;
  people: Map<string, string>;
  /** erpRecord labels from the host, by "<kind>|<key>". */
  erp: Map<string, string>;
  formulas: Map<string, ParsedFormula | FormulaError>;
  now: Date;
};

/**
 * Workspace sheets live in the host's database, in the block's own schema. Profile-owned tables are private to their
 * owner; workspace-owned tables are shared, and may be limited to some roles.
 */
export class PostgresSheetsStore {
  private readonly db: DatabasePool;
  private readonly lookup: BlockLookup | undefined;
  /** The lookup kind an ERP record field reads when it names none (the lookupKind setting). */
  readonly lookupKind: string;
  /** The code a new currency column records when it names none (the currency setting). */
  private readonly currency: string;
  constructor(db: DatabasePool, lookup?: BlockLookup, options: { lookupKind?: string; currency?: string } = {}) {
    this.db = db;
    this.lookup = lookup;
    this.lookupKind = options.lookupKind ?? "product";
    this.currency = options.currency ?? DEFAULT_CURRENCY;
  }

  /** A currency column always records its code, so no later default can relabel what is stored in it. */
  private recordedCurrency<T extends { currencyCode?: string }>(type: SheetColumnType, config: T): T {
    return type === "currency" && !config.currencyCode ? { ...config, currencyCode: this.currency } : config;
  }

  private query(client: PoolClient | undefined, statement: string, values: unknown[] = []) {
    const config = { text: statement, values };
    return client ? client.query(config) : this.db.query(config);
  }

  private transact<T>(client: PoolClient | undefined, work: (txClient: PoolClient) => Promise<T>): Promise<T> {
    return client ? work(client) : tx(this.db, work);
  }

  /** One transaction for several store calls (the demo seed); each call joins it by taking the client. */
  withTransaction<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
    return tx(this.db, work);
  }

  private async loadSheet(actor: RequestActor, tableId: string, client?: PoolClient, lock = false) {
    if (!UUID.test(tableId)) throw notFound();
    const result = await this.query(
      client,
      `SELECT s.*, ${restrictedSql} FROM sheets.sheet s WHERE s.workspace_id=$1 AND s.id=$2 AND ${visibleSql(3)}` + (lock ? " FOR UPDATE OF s" : ""),
      [actor.workspaceId, tableId, ...visibleArgs(actor)],
    );
    const sheet = result.rows[0] as Row | undefined;
    if (!sheet) throw notFound();
    const columns = await this.query(
      client,
      "SELECT * FROM sheets.sheet_column WHERE workspace_id=$1 AND sheet_id=$2 ORDER BY position, created_at, id",
      [actor.workspaceId, tableId],
    );
    return { sheet, columnRows: columns.rows as Row[], table: tableFromRows(sheet, columns.rows as Row[]) };
  }

  /* ---------------------------------------------------------------- bases */

  async listBases(actor: RequestActor, client?: PoolClient): Promise<SheetBase[]> {
    const result = await this.query(
      client,
      `SELECT b.*, p.starred, p.last_opened_at,
              count(s.id) FILTER (WHERE s.id IS NOT NULL AND ${visibleSql(2)}) AS table_count,
              count(s.id) AS all_tables
         FROM sheets.sheet_base b
         LEFT JOIN sheets.sheet s ON s.workspace_id=b.workspace_id AND s.base_id=b.id
         LEFT JOIN sheets.sheet_base_person p ON p.workspace_id=b.workspace_id AND p.base_id=b.id AND p.profile_id=$2
        WHERE b.workspace_id=$1
        GROUP BY b.id, p.starred, p.last_opened_at
       HAVING count(s.id) FILTER (WHERE s.id IS NOT NULL AND ${visibleSql(2)}) > 0 OR count(s.id)=0 OR b.created_by=$2 OR $3::boolean
        ORDER BY p.last_opened_at DESC NULLS LAST, b.created_at DESC, b.id`,
      [actor.workspaceId, ...visibleArgs(actor)],
    );
    return result.rows.map(baseFromRow);
  }

  private async baseRow(actor: RequestActor, baseId: string, client?: PoolClient): Promise<SheetBase> {
    if (!UUID.test(baseId)) throw new SheetsError("SHEETS_BASE_NOT_FOUND", "That base is not in this workspace");
    // On the caller's connection: inside a write, the answer must include what it just changed.
    const found = (await this.listBases(actor, client)).find((base) => base.id === baseId);
    if (!found) {
      // Freshly created inside this transaction: read it on the same connection.
      const row = await this.query(client, "SELECT b.*, 0 AS table_count FROM sheets.sheet_base b WHERE b.workspace_id=$1 AND b.id=$2", [actor.workspaceId, baseId]);
      if (!row.rows[0]) throw new SheetsError("SHEETS_BASE_NOT_FOUND", "That base is not in this workspace");
      return baseFromRow(row.rows[0] as Row);
    }
    return found;
  }

  async createBase(actor: RequestActor, input: { name: string; color?: string; initials?: string }, client?: PoolClient): Promise<SheetBase> {
    return this.transact(client, async (txClient) => {
      const inserted = await this.query(
        txClient,
        "INSERT INTO sheets.sheet_base(workspace_id,name,color,created_by,updated_by,initials) VALUES($1,$2,$3,$4,$4,$5) RETURNING *",
        [actor.workspaceId, input.name, input.color ?? "pink", actor.profileId, input.initials ?? ""],
      );
      const base = inserted.rows[0] as Row;
      await this.query(
        txClient,
        "INSERT INTO sheets.sheet_base_person(workspace_id,profile_id,base_id,last_opened_at) VALUES($1,$2,$3,now()) ON CONFLICT DO NOTHING",
        [actor.workspaceId, actor.profileId, base.id],
      );
      // A new base starts with one table, as Airtable's does.
      await this.createTable(actor, { labelSingular: "Record", labelPlural: "Table 1", baseId: String(base.id) }, txClient);
      return baseFromRow({ ...base, table_count: 1, starred: false, last_opened_at: new Date() });
    });
  }

  /** Import creates only new identifiers; caller owns the enclosing audited transaction. */
  async importBase(actor: RequestActor, input: SheetImportData, client: PoolClient): Promise<SheetImportResult> {
    const baseId = randomUUID();
    const tableIds = new Map(input.tables.map(table => [table.sourceId, randomUUID()]));
    const rowIds = new Map(input.tables.map(table => [table.sourceId, new Map(table.rows.map(row => [row.sourceId, randomUUID()]))]));
    await this.query(client, "INSERT INTO sheets.sheet_base(id,workspace_id,name,color,created_by,updated_by) VALUES($1,$2,$3,'pink',$4,$4)", [baseId, actor.workspaceId, input.name, actor.profileId]);
    for (const [position, table] of input.tables.entries()) {
      const tableId = tableIds.get(table.sourceId)!;
      const tableKey = "import" + tableId.replace(/-/g, "");
      await this.query(client, "INSERT INTO sheets.sheet(id,workspace_id,table_key,name_singular,name_plural,label_singular,label_plural,base_id,position,created_by,updated_by) VALUES($1,$2,$3,$3,$4,$5,$5,$6,$7,$8,$8)", [tableId, actor.workspaceId, tableKey, tableKey + "s", table.name, baseId, position, actor.profileId]);
      for (const [i, column] of table.columns.entries()) {
        const config = column.type === "recordLink" ? { linkedTableId: tableIds.get(column.linkedTable!) } : this.recordedCurrency(column.type, column.config ?? {});
        await this.query(client, "INSERT INTO sheets.sheet_column(workspace_id,sheet_id,key,label,type,position,is_label,options,config,created_by,updated_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9::jsonb,$10,$10)", [actor.workspaceId, tableId, `field${i + 1}`, column.label, column.type, i, i === 0, JSON.stringify(column.options), JSON.stringify(config), actor.profileId]);
      }
      // Bounded batches keep 50k-row imports to hundreds of statements rather than 50k round trips.
      for (let start = 0; start < table.rows.length; start += 500) {
        const batch = table.rows.slice(start, start + 500).map((row, r) => ({
          id: rowIds.get(table.sourceId)!.get(row.sourceId), autonumber: start + r + 1,
          values: Object.fromEntries(table.columns.map((column, i) => [`field${i + 1}`, column.type === "recordLink" && Array.isArray(row.cells[i]) ? (row.cells[i] as string[]).map(id => rowIds.get(column.linkedTable!)!.get(id)) : row.cells[i]])),
        }));
        await this.query(client, "INSERT INTO sheets.sheet_row(id,workspace_id,sheet_id,values,autonumber,created_by,updated_by,created_at) SELECT x.id,$1,$2,x.values,x.autonumber,$3,$3,now() + x.autonumber * interval '1 microsecond' FROM jsonb_to_recordset($4::jsonb) AS x(id uuid,values jsonb,autonumber integer)", [actor.workspaceId, tableId, actor.profileId, JSON.stringify(batch)]);
      }
      await this.query(client, "INSERT INTO sheets.sheet_view(workspace_id,sheet_id,name,position,state,created_by,updated_by) VALUES($1,$2,$5,0,$3::jsonb,$4,$4)", [actor.workspaceId, tableId, JSON.stringify(sheetSavedViewStateSchema.parse({})), actor.profileId, DEFAULT_VIEW_NAME[actor.lang ?? "vi"]]);
    }
    await this.query(client, "INSERT INTO sheets.sheet_base_person(workspace_id,profile_id,base_id,last_opened_at) VALUES($1,$2,$3,now())", [actor.workspaceId, actor.profileId, baseId]);
    return { base: { id: baseId, name: input.name, color: "pink", initials: "", tableCount: input.tables.length, starred: false, lastOpenedAt: new Date().toISOString(), createdAt: new Date().toISOString() }, tableIds: [...tableIds.values()] };
  }

  async updateBase(actor: RequestActor, baseId: string, input: { name?: string; color?: string; initials?: string }, client?: PoolClient): Promise<SheetBase> {
    return this.transact(client, async (txClient) => {
      await this.baseRow(actor, baseId, txClient);
      await this.query(
        txClient,
        "UPDATE sheets.sheet_base SET name=COALESCE($3,name), color=COALESCE($4,color), initials=COALESCE($6,initials), updated_by=$5, updated_at=now() WHERE workspace_id=$1 AND id=$2",
        [actor.workspaceId, baseId, input.name ?? null, input.color ?? null, actor.profileId, input.initials ?? null],
      );
      return this.baseRow(actor, baseId, txClient);
    });
  }

  /** A complete copy, in one transaction. Hidden tables refuse rather than silently disappearing. */
  async duplicateBase(actor: RequestActor, baseId: string, client?: PoolClient): Promise<SheetBase> {
    return this.transact(client, async (txClient) => {
      await this.query(txClient, "SELECT pg_advisory_xact_lock(hashtext('sheets:' || $1))", [actor.workspaceId]);
      const base = await this.baseRow(actor, baseId, txClient);
      const source = await this.query(txClient, "SELECT id FROM sheets.sheet WHERE workspace_id=$1 AND base_id=$2 ORDER BY position,id FOR UPDATE", [actor.workspaceId, baseId]);
      // Validate all visibility before making anything; also locks each source table against row edits.
      const tables = await Promise.all(source.rows.map((row) => this.loadSheet(actor, String(row.id), txClient)));
      const made = await this.query(txClient, "INSERT INTO sheets.sheet_base(workspace_id,name,color,initials,created_by,updated_by) VALUES($1,$2,$3,$4,$5,$5) RETURNING id", [actor.workspaceId, cut(base.name, 115) + " copy", base.color, base.initials, actor.profileId]);
      const newBaseId = String(made.rows[0].id);
      const tableIds = new Map<string, string>();
      const rowIds = new Map<string, string>();
      const rowsByTable = new Map<string, Row[]>();
      for (const loaded of tables) {
        const old = loaded.table;
        const copy = await this.createTable(actor, { labelSingular: old.labelSingular, labelPlural: old.labelPlural, baseId: newBaseId }, txClient);
        tableIds.set(old.id, copy.id);
        for (const relation of ["sheet_column", "sheet_row", "sheet_view"]) await this.query(txClient, `DELETE FROM sheets.${relation} WHERE workspace_id=$1 AND sheet_id=$2`, [actor.workspaceId, copy.id]);
        await this.query(txClient, "UPDATE sheets.sheet SET icon=$3,description=$4,owner_scope=$5,owner_profile_id=$6,position=$7 WHERE workspace_id=$1 AND id=$2", [actor.workspaceId, copy.id, old.icon, old.description, loaded.sheet.owner_scope, loaded.sheet.owner_profile_id, old.position]);
        const rows = await this.query(txClient, "SELECT * FROM sheets.sheet_row WHERE workspace_id=$1 AND sheet_id=$2 ORDER BY created_at,id", [actor.workspaceId, old.id]);
        rowsByTable.set(old.id, rows.rows as Row[]);
        for (const row of rows.rows) rowIds.set(String(row.id), randomUUID());
      }
      for (const loaded of tables) {
        const old = loaded.table;
        const newId = tableIds.get(old.id)!;
        for (const column of loaded.columnRows) {
          const config = { ...jsonObject(column.config) };
          if (typeof config.linkedTableId === "string") {
            if (!tableIds.has(config.linkedTableId)) await this.loadSheet(actor, config.linkedTableId, txClient);
            config.linkedTableId = tableIds.get(config.linkedTableId) ?? config.linkedTableId;
          }
          await this.query(txClient, "INSERT INTO sheets.sheet_column(workspace_id,sheet_id,key,label,type,position,is_label,is_system,editable,options,description,config,created_by,updated_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11,$12::jsonb,$13,$13)", [actor.workspaceId,newId,column.key,column.label,column.type,column.position,column.is_label,column.is_system,column.editable,JSON.stringify(column.options),column.description,JSON.stringify(config),actor.profileId]);
        }
        for (const row of rowsByTable.get(old.id) ?? []) {
          const values = { ...jsonObject(row.values) };
          for (const column of old.columns) {
            if (column.type === "recordLink" && tableIds.has(column.config.linkedTableId ?? "") && Array.isArray(values[column.key])) {
              values[column.key] = (values[column.key] as string[]).map((id) => rowIds.get(id) ?? id);
            }
          }
          await this.query(txClient, "INSERT INTO sheets.sheet_row(id,workspace_id,sheet_id,values,autonumber,created_by,updated_by) VALUES($1,$2,$3,$4::jsonb,$5,$6,$6)", [rowIds.get(String(row.id)),actor.workspaceId,newId,JSON.stringify(values),row.autonumber,actor.profileId]);
        }
        await this.query(txClient, "INSERT INTO sheets.sheet_view(workspace_id,sheet_id,name,position,state,created_by,updated_by) SELECT workspace_id,$3,name,position,state,$4,$4 FROM sheets.sheet_view WHERE workspace_id=$1 AND sheet_id=$2", [actor.workspaceId,old.id,newId,actor.profileId]);
        await this.query(txClient, "INSERT INTO sheets.sheet_role_access(workspace_id,sheet_id,role) SELECT workspace_id,$3,role FROM sheets.sheet_role_access WHERE workspace_id=$1 AND sheet_id=$2", [actor.workspaceId,old.id,newId]);
      }
      return this.baseRow(actor, newBaseId, txClient);
    });
  }

  async deleteBase(actor: RequestActor, baseId: string, client?: PoolClient): Promise<void> {
    await this.transact(client, async (txClient) => {
      await this.baseRow(actor, baseId, txClient);
      const hidden = await this.query(
        txClient,
        `SELECT count(*)::int AS n FROM sheets.sheet s WHERE s.workspace_id=$1 AND s.base_id=$2 AND NOT (${visibleSql(3)})`,
        [actor.workspaceId, baseId, ...visibleArgs(actor)],
      );
      if (Number(hidden.rows[0]?.n ?? 0) > 0) throw invalidError("This base holds tables you cannot see, so it cannot be deleted by you");
      const tables = await this.query(txClient, "SELECT id FROM sheets.sheet WHERE workspace_id=$1 AND base_id=$2", [actor.workspaceId, baseId]);
      for (const row of tables.rows as Row[]) await this.assertNotLinkedFrom(actor, String(row.id), txClient, baseId);
      await this.query(txClient, "DELETE FROM sheets.sheet_view_states WHERE workspace_id=$1 AND table_id = ANY($2::uuid[])", [actor.workspaceId, (tables.rows as Row[]).map((row) => String(row.id))]);
      await this.query(txClient, "DELETE FROM sheets.sheet_base WHERE workspace_id=$1 AND id=$2", [actor.workspaceId, baseId]);
    });
  }

  async updateBasePerson(actor: RequestActor, baseId: string, input: { starred?: boolean; opened?: true }, client?: PoolClient): Promise<SheetBase> {
    return this.transact(client, async (txClient) => {
      await this.baseRow(actor, baseId, txClient);
      await this.query(
        txClient,
        "INSERT INTO sheets.sheet_base_person(workspace_id,profile_id,base_id,starred,last_opened_at) VALUES($1,$2,$3,COALESCE($4,false),CASE WHEN $5 THEN now() END) " +
          "ON CONFLICT (workspace_id,profile_id,base_id) DO UPDATE SET starred=COALESCE($4,sheets.sheet_base_person.starred), last_opened_at=CASE WHEN $5 THEN now() ELSE sheets.sheet_base_person.last_opened_at END",
        [actor.workspaceId, actor.profileId, baseId, input.starred ?? null, input.opened === true],
      );
      return this.baseRow(actor, baseId, txClient);
    });
  }

  /** The base a table made without one goes into: the oldest base, or a new "Team sheets". */
  private async defaultBase(actor: RequestActor, client: PoolClient): Promise<string> {
    const existing = await this.query(client, "SELECT id FROM sheets.sheet_base WHERE workspace_id=$1 ORDER BY created_at, id LIMIT 1", [actor.workspaceId]);
    if (existing.rows[0]) return String(existing.rows[0].id);
    const made = await this.query(client, "INSERT INTO sheets.sheet_base(workspace_id,name,color,created_by,updated_by) VALUES($1,'Team sheets','pink',$2,$2) RETURNING id", [actor.workspaceId, actor.profileId]);
    return String(made.rows[0].id);
  }

  /* ---------------------------------------------------------------- tables */

  async listTables(actor: RequestActor, baseId?: string): Promise<SheetTable[]> {
    const result = await this.query(
      undefined,
      `SELECT s.*, ${restrictedSql}, COALESCE(jsonb_agg(to_jsonb(c) ORDER BY c.position, c.created_at, c.id) FILTER (WHERE c.id IS NOT NULL), '[]'::jsonb) AS columns ` +
        "FROM sheets.sheet s LEFT JOIN sheets.sheet_column c ON c.workspace_id=s.workspace_id AND c.sheet_id=s.id " +
        `WHERE s.workspace_id=$1 AND ${visibleSql(2)} AND ($5::uuid IS NULL OR s.base_id=$5) ` +
        "GROUP BY s.id ORDER BY s.base_id, s.position, s.label_plural, s.id",
      [actor.workspaceId, ...visibleArgs(actor), baseId ?? null],
    );
    return result.rows.map((row: Row) => tableFromRows(row, asRows(row.columns)));
  }

  async tableById(actor: RequestActor, tableId: string, client?: PoolClient): Promise<SheetTable> {
    return (await this.loadSheet(actor, tableId, client)).table;
  }

  async createTable(actor: RequestActor, input: { labelSingular: string; labelPlural: string; baseId?: string }, client?: PoolClient): Promise<SheetTable> {
    return this.transact(client, async (txClient) => {
      await this.query(txClient, "SELECT pg_advisory_xact_lock(hashtext('sheets:' || $1))", [actor.workspaceId]);
      let baseId: string;
      if (input.baseId) {
        const base = await this.query(txClient, "SELECT id FROM sheets.sheet_base WHERE workspace_id=$1 AND id=$2", [actor.workspaceId, input.baseId]);
        if (!base.rows[0]) throw new SheetsError("SHEETS_BASE_NOT_FOUND", "That base is not in this workspace");
        baseId = input.baseId;
      } else {
        baseId = await this.defaultBase(actor, txClient);
      }
      const existing = await this.query(txClient, "SELECT table_key, name_plural FROM sheets.sheet WHERE workspace_id=$1", [actor.workspaceId]);
      const taken = new Set<string>();
      for (const row of existing.rows as Row[]) {
        if (typeof row.table_key === "string") taken.add(row.table_key);
        if (typeof row.name_plural === "string") taken.add(row.name_plural);
      }
      const tableKey = derivedName(input.labelSingular, taken);
      taken.add(tableKey);
      const namePlural = derivedName(tableKey + "s", taken);
      const position = Number((await this.query(txClient, "SELECT COALESCE(MAX(position),-1)+1 AS n FROM sheets.sheet WHERE workspace_id=$1 AND base_id=$2", [actor.workspaceId, baseId])).rows[0]?.n ?? 0);
      const inserted = await this.query(
        txClient,
        "INSERT INTO sheets.sheet(workspace_id,table_key,name_singular,name_plural,label_singular,label_plural,owner_scope,created_by,updated_by,base_id,position) " +
          "VALUES($1,$2,$2,$3,$4,$5,'workspace',$6,$6,$7,$8) RETURNING id",
        [actor.workspaceId, tableKey, namePlural, input.labelSingular, input.labelPlural, actor.profileId, baseId, position],
      );
      const tableId = String(inserted.rows[0]?.id ?? "");
      // A made table names its rows by its first field.
      await this.query(
        txClient,
        "INSERT INTO sheets.sheet_column(workspace_id,sheet_id,key,label,type,position,is_label,created_by,updated_by) VALUES($1,$2,'name',$4,'text',0,true,$3,$3)",
        [actor.workspaceId, tableId, actor.profileId, DEFAULT_LABEL_FIELD[actor.lang ?? "vi"]],
      );
      // A made table starts with one empty row, as a new spreadsheet does; "+" under it adds the next.
      await this.query(
        txClient,
        "INSERT INTO sheets.sheet_row(workspace_id,sheet_id,values,created_by,updated_by,autonumber) VALUES($1,$2,'{}'::jsonb,$3,$3,1)",
        [actor.workspaceId, tableId, actor.profileId],
      );
      await this.query(
        txClient,
        "INSERT INTO sheets.sheet_view(workspace_id,sheet_id,name,position,state,created_by,updated_by) VALUES($1,$2,$5,0,$3::jsonb,$4,$4)",
        [actor.workspaceId, tableId, JSON.stringify(sheetSavedViewStateSchema.parse({})), actor.profileId, DEFAULT_VIEW_NAME[actor.lang ?? "vi"]],
      );
      return this.tableById(actor, tableId, txClient);
    });
  }

  async renameTable(actor: RequestActor, tableId: string, input: { labelSingular?: string; labelPlural?: string; description?: string | null }, client?: PoolClient): Promise<SheetTable> {
    return this.transact(client, async (txClient) => {
      const loaded = await this.loadSheet(actor, tableId, txClient, true);
      await this.query(
        txClient,
        "UPDATE sheets.sheet SET label_singular=COALESCE($3,label_singular), label_plural=COALESCE($4,label_plural), " +
          "description=CASE WHEN $6 THEN $7 ELSE description END, updated_by=$5, updated_at=now() WHERE workspace_id=$1 AND id=$2",
        [actor.workspaceId, tableId, input.labelSingular ?? null, input.labelPlural ?? null, actor.profileId, input.description !== undefined, input.description || null],
      );
      return this.tableById(actor, tableId, txClient);
    });
  }

  /** A table another table links to cannot go: that link field would point at nothing. */
  private async assertNotLinkedFrom(actor: RequestActor, tableId: string, client: PoolClient, exceptBaseId?: string): Promise<void> {
    const links = await this.query(
      client,
      "SELECT c.label, s.label_plural FROM sheets.sheet_column c JOIN sheets.sheet s ON s.workspace_id=c.workspace_id AND s.id=c.sheet_id " +
        "WHERE c.workspace_id=$1 AND c.type='recordLink' AND c.config->>'linkedTableId'=$2 AND c.sheet_id<>$2::uuid AND ($3::uuid IS NULL OR s.base_id IS DISTINCT FROM $3::uuid)",
      [actor.workspaceId, tableId, exceptBaseId ?? null],
    );
    const first = links.rows[0] as Row | undefined;
    if (first) throw invalidError(`"${first.label}" in ${first.label_plural} links to this table; change or delete that field first`);
  }

  async deleteTable(actor: RequestActor, tableId: string, client?: PoolClient): Promise<void> {
    await this.transact(client, async (txClient) => {
      const loaded = await this.loadSheet(actor, tableId, txClient, true);
      await this.assertNotLinkedFrom(actor, tableId, txClient);
      if (loaded.table.baseId) {
        const left = await this.query(txClient, "SELECT count(*)::int AS n FROM sheets.sheet WHERE workspace_id=$1 AND base_id=$2", [actor.workspaceId, loaded.table.baseId]);
        if (Number(left.rows[0]?.n ?? 0) <= 1) throw invalidError("A base keeps at least one table; delete the base instead");
      }
      await this.query(txClient, "DELETE FROM sheets.sheet_view_states WHERE workspace_id=$1 AND table_id=$2", [actor.workspaceId, tableId]);
      await this.query(txClient, "DELETE FROM sheets.sheet WHERE workspace_id=$1 AND id=$2", [actor.workspaceId, tableId]);
    });
  }

  /* ---------------------------------------------------------------- columns */

  /** A field's settings checked against the table it is in: what it points at must be there. */
  private async checkedConfig(actor: RequestActor, table: SheetTable, type: SheetColumnType, config: SheetColumnConfig | undefined, selfKey: string | undefined, client: PoolClient): Promise<SheetColumnConfig> {
    const kept = this.recordedCurrency(type, configFor(type, config));
    if (type === "formula" && kept.expression?.startsWith("=")) {
      const problem = excelProblem(kept.expression);
      if (problem) throw invalidError(problem);
    } else if (type === "formula") {
      if (!kept.expression?.trim()) throw invalidError("A formula needs an expression");
      let tree: ParsedFormula;
      try {
        tree = parseFormula(kept.expression);
      } catch (error) {
        throw invalidError(error instanceof FormulaError ? "Formula: " + error.message : "The formula is not valid");
      }
      const names = new Set<string>();
      const walk = (node: ParsedFormula) => {
        if (node.kind === "field") names.add(node.name);
        else if (node.kind === "unary") walk(node.operand);
        else if (node.kind === "binary") { walk(node.left); walk(node.right); }
        else if (node.kind === "call") node.args.forEach(walk);
      };
      walk(tree);
      for (const name of names) {
        const column = table.columns.find((candidate) => candidate.label === name || candidate.key === name);
        if (!column) throw invalidError(`Formula: {${name}} is not a field of this table`);
        if (column.key === selfKey) throw invalidError("A formula cannot read itself");
      }
    }
    if (type === "recordLink") {
      if (!kept.linkedTableId) throw invalidError("A link field needs a table to link to");
      const target = await this.loadSheet(actor, kept.linkedTableId, client).catch(() => null);
      if (!target) throw invalidError("That table cannot be linked to");
    }
    if (type === "lookup" || type === "rollup" || type === "count") {
      const link = table.columns.find((column) => column.key === kept.linkFieldKey && column.type === "recordLink");
      if (!link) throw invalidError("Choose a link field of this table to follow");
      if (type !== "count") {
        const target = await this.loadSheet(actor, link.config.linkedTableId ?? "", client).catch(() => null);
        const field = target?.table.columns.find((column) => column.key === kept.targetFieldKey);
        if (!field) throw invalidError("Choose a field of the linked table");
        if (["lookup", "rollup", "count", "recordLink"].includes(field.type)) throw invalidError("A lookup reads a plain field of the linked table, not another link");
        if (type === "rollup" && !kept.rollup) kept.rollup = "sum";
      }
    }
    if (type === "button" && !kept.buttonLabel) kept.buttonLabel = "Open";
    if (type === "erpRecord" && !kept.erpKind) kept.erpKind = this.lookupKind;
    return kept;
  }

  /** Fields of this table that read `key`: formulas naming it, lookups and rollups following it. */
  private dependents(table: SheetTable, column: SheetColumn): SheetColumn[] {
    return table.columns.filter((candidate) => {
      if (candidate.id === column.id) return false;
      if (["lookup", "rollup", "count"].includes(candidate.type) && candidate.config.linkFieldKey === column.key) return true;
      if (candidate.type === "formula" && candidate.config.expression) {
        try {
          const names = new Set<string>();
          const walk = (node: ParsedFormula) => {
            if (node.kind === "field") names.add(node.name);
            else if (node.kind === "unary") walk(node.operand);
            else if (node.kind === "binary") { walk(node.left); walk(node.right); }
            else if (node.kind === "call") node.args.forEach(walk);
          };
          walk(parseFormula(candidate.config.expression));
          return names.has(column.label) || names.has(column.key);
        } catch {
          return false;
        }
      }
      return false;
    });
  }

  /** Moves columns at and right of `position` one to the right. Two steps, so the unique position never collides. */
  private async openPosition(actor: RequestActor, tableId: string, position: number, client: PoolClient): Promise<void> {
    await this.query(client, "UPDATE sheets.sheet_column SET position=position+1000000 WHERE workspace_id=$1 AND sheet_id=$2 AND position>=$3", [actor.workspaceId, tableId, position]);
    await this.query(client, "UPDATE sheets.sheet_column SET position=position-999999 WHERE workspace_id=$1 AND sheet_id=$2 AND position>=1000000", [actor.workspaceId, tableId]);
  }

  async createColumn(
    actor: RequestActor,
    tableId: string,
    input: { label: string; type: SheetColumnType; options?: SheetColumnOption[]; description?: string; config?: SheetColumnConfig; position?: number; duplicateOf?: string; copyValues?: boolean },
    client?: PoolClient,
  ): Promise<SheetColumn> {
    return this.transact(client, async (txClient) => {
      const loaded = await this.loadSheet(actor, tableId, txClient, true);
      const source = input.duplicateOf ? loaded.table.columns.find((column) => column.id === input.duplicateOf) : undefined;
      if (input.duplicateOf && !source) throw new SheetsError("SHEETS_COLUMN_NOT_FOUND", "That column is not one of this table's columns");
      const type = source?.type ?? input.type;
      const taken = new Set(loaded.table.columns.map((column) => column.key));
      for (const key of RESERVED_COLUMN_KEYS) taken.add(key);
      if (loaded.table.columns.some((column) => column.label.toLowerCase() === input.label.trim().toLowerCase())) throw invalidError(`There is already a field called "${input.label}"`);
      const key = derivedName(input.label, taken);
      const config = await this.checkedConfig(actor, loaded.table, type, source?.config ?? input.config, undefined, txClient);
      const nextPosition = Number((await this.query(
        txClient,
        "SELECT COALESCE(MAX(position),-1)+1 AS next_position FROM sheets.sheet_column WHERE workspace_id=$1 AND sheet_id=$2",
        [actor.workspaceId, tableId],
      )).rows[0]?.next_position ?? 0);
      // Never left of the first column: it names the row.
      const labelColumn = loaded.table.columns.find((column) => column.isLabel);
      const minimum = labelColumn ? Number(loaded.columnRows.find((row) => row.is_label)!.position) + 1 : 0;
      // `position` counts columns from the left; the stored positions may have gaps after a delete.
      const ordered = loaded.columnRows.map((row) => Number(row.position));
      const wanted = input.position === undefined || input.position >= ordered.length ? nextPosition : ordered[input.position]!;
      const position = Math.min(Math.max(wanted, minimum), nextPosition);
      if (position < nextPosition) await this.openPosition(actor, tableId, position, txClient);
      const options = type === "select" || type === "multiSelect" ? normalizedOptions(source?.options ?? input.options) : [];
      const inserted = await this.query(
        txClient,
        "INSERT INTO sheets.sheet_column(workspace_id,sheet_id,key,label,type,position,is_label,is_system,editable,options,description,config,created_by,updated_by) " +
          "VALUES($1,$2,$3,$4,$5,$6,false,false,true,$7::jsonb,$8,$9::jsonb,$10,$10) RETURNING *",
        [actor.workspaceId, tableId, key, input.label, type, position, JSON.stringify(options), (input.description ?? source?.description) || null, JSON.stringify(config), actor.profileId],
      );
      if (source && input.copyValues && !isComputedSheetColumnType(type)) {
        await this.query(
          txClient,
          "UPDATE sheets.sheet_row SET values=jsonb_set(values, ARRAY[$4::text], values->$3), version=version+1, updated_by=$5, updated_at=now() WHERE workspace_id=$1 AND sheet_id=$2 AND values ? $3",
          [actor.workspaceId, tableId, source.key, key, actor.profileId],
        );
      }
      await this.touchSheet(actor, tableId, txClient);
      return columnFromRow(inserted.rows[0] as Row);
    });
  }

  /** What a type change would do to the stored values, without changing anything. */
  async previewConversion(actor: RequestActor, tableId: string, columnId: string, wanted?: SheetColumnType): Promise<SheetColumnConversion> {
    const loaded = await this.loadSheet(actor, tableId);
    const column = loaded.table.columns.find((candidate) => candidate.id === columnId);
    if (!column) throw new SheetsError("SHEETS_COLUMN_NOT_FOUND", "That column is not one of this table's columns");
    // No type asked for: what the field holds now (every value converts to itself).
    const type = wanted ?? column.type;
    const rows = await this.query(undefined, "SELECT values->$3 AS value FROM sheets.sheet_row WHERE workspace_id=$1 AND sheet_id=$2 AND values ? $3", [actor.workspaceId, tableId, column.key]);
    const values = (rows.rows as Row[]).map((row) => row.value).filter((value) => value !== null && value !== "" && !(Array.isArray(value) && value.length === 0));
    const options = type === column.type ? column.options : type === "select" || type === "multiSelect" ? optionsFromValues(column, values, column.type === "select" || column.type === "multiSelect" ? column.options : []) : [];
    let converted = 0;
    const lostExamples: string[] = [];
    for (const value of values) {
      const result = convertSheetValue(column, { type, options, config: column.config }, value);
      if (result.ok) converted += 1;
      else if (lostExamples.length < 5) lostExamples.push(cut(sheetValueText(column, value), 120));
    }
    // To a computed type, every stored value goes: the field works its value out instead.
    const lost = isComputedSheetColumnType(type) ? values.length : values.length - converted;
    return sheetColumnConversionSchema.parse({ total: values.length, converted: isComputedSheetColumnType(type) ? 0 : converted, lost, lostExamples: isComputedSheetColumnType(type) ? values.slice(0, 5).map((value) => cut(sheetValueText(column, value), 120)) : lostExamples });
  }

  async updateColumn(
    actor: RequestActor,
    tableId: string,
    columnId: string,
    input: { label?: string; options?: SheetColumnOption[]; type?: SheetColumnType; description?: string | null; config?: SheetColumnConfig },
    client?: PoolClient,
  ): Promise<SheetColumn> {
    return this.transact(client, async (txClient) => {
      const loaded = await this.loadSheet(actor, tableId, txClient, true);
      const column = loaded.table.columns.find((candidate) => candidate.id === columnId);
      if (!column) throw new SheetsError("SHEETS_COLUMN_NOT_FOUND", "That column is not one of this table's columns");
      const type = input.type ?? column.type;
      if (column.isLabel && !LABEL_COLUMN_TYPES.has(type)) throw invalidError("The first field names each row, so it cannot be that type");
      if (input.label && input.label.trim().toLowerCase() !== column.label.toLowerCase()
        && loaded.table.columns.some((candidate) => candidate.id !== column.id && candidate.label.toLowerCase() === input.label!.trim().toLowerCase())) {
        throw invalidError(`There is already a field called "${input.label}"`);
      }
      if (input.options !== undefined && type !== "select" && type !== "multiSelect") throw invalidError("Only a select column takes options");
      if (type !== column.type && column.type === "recordLink" && this.dependents(loaded.table, column).length) {
        throw invalidError(`"${this.dependents(loaded.table, column)[0]!.label}" follows this link; change it first`);
      }
      // A change that names no currency keeps the one the column records.
      const asked = type === "currency" && column.type === "currency" && input.config ? { ...input.config, currencyCode: input.config.currencyCode ?? column.config.currencyCode } : input.config;
      const config = await this.checkedConfig(actor, loaded.table, type, asked ?? (type === column.type ? column.config : {}), column.key, txClient);

      let options = input.options !== undefined ? normalizedOptions(input.options) : type === column.type || ((type === "select" || type === "multiSelect") && (column.type === "select" || column.type === "multiSelect")) ? column.options : [];
      if (type !== column.type && !isComputedSheetColumnType(column.type)) {
        const stored = await this.query(txClient, "SELECT id, values->$3 AS value FROM sheets.sheet_row WHERE workspace_id=$1 AND sheet_id=$2 AND values ? $3", [actor.workspaceId, tableId, column.key]);
        const rows = stored.rows as Row[];
        if ((type === "select" || type === "multiSelect") && input.options === undefined) options = optionsFromValues(column, rows.map((row) => row.value), options);
        const changes = rows.map((row) => {
          const result = convertSheetValue(column, { type, options, config }, row.value);
          return { id: String(row.id), value: result.ok ? result.value : null };
        });
        if (changes.length) {
          await this.query(
            txClient,
            "UPDATE sheets.sheet_row r SET values=CASE WHEN v.value IS NULL OR v.value='null'::jsonb THEN r.values-$3::text ELSE jsonb_set(r.values, ARRAY[$3::text], v.value) END, " +
              "version=r.version+1, updated_by=$4, updated_at=now() " +
              "FROM jsonb_to_recordset($5::jsonb) AS v(id uuid, value jsonb) WHERE r.workspace_id=$1 AND r.sheet_id=$2 AND r.id=v.id",
            [actor.workspaceId, tableId, column.key, actor.profileId, JSON.stringify(changes)],
          );
        }
      } else if (type === column.type && (type === "select" || type === "multiSelect") && input.options !== undefined) {
        // An option removed from the list leaves no row holding it.
        const values = new Set(options.map((option) => option.value));
        const stored = await this.query(txClient, "SELECT id, values->$3 AS value FROM sheets.sheet_row WHERE workspace_id=$1 AND sheet_id=$2 AND values ? $3", [actor.workspaceId, tableId, column.key]);
        const changes = (stored.rows as Row[]).flatMap((row): Array<{ id: string; value: unknown }> => {
          if (type === "select") return typeof row.value === "string" && row.value && !values.has(row.value) ? [{ id: String(row.id), value: null }] : [];
          if (!Array.isArray(row.value)) return [];
          const kept = row.value.filter((entry: unknown) => values.has(String(entry)));
          return kept.length === row.value.length ? [] : [{ id: String(row.id), value: kept }];
        });
        if (changes.length) {
          await this.query(
            txClient,
            "UPDATE sheets.sheet_row r SET values=CASE WHEN v.value IS NULL OR v.value='null'::jsonb THEN r.values-$3::text ELSE jsonb_set(r.values, ARRAY[$3::text], v.value) END, version=r.version+1, updated_by=$4, updated_at=now() " +
              "FROM jsonb_to_recordset($5::jsonb) AS v(id uuid, value jsonb) WHERE r.workspace_id=$1 AND r.sheet_id=$2 AND r.id=v.id",
            [actor.workspaceId, tableId, column.key, actor.profileId, JSON.stringify(changes)],
          );
        }
      }

      const updated = await this.query(
        txClient,
        "UPDATE sheets.sheet_column SET label=COALESCE($4,label), type=$5, options=$6::jsonb, config=$7::jsonb, " +
          "description=CASE WHEN $9 THEN $10 ELSE description END, updated_by=$8, updated_at=now() " +
          "WHERE workspace_id=$1 AND sheet_id=$2 AND id=$3 RETURNING *",
        [actor.workspaceId, tableId, columnId, input.label ?? null, type, JSON.stringify(options), JSON.stringify(config), actor.profileId, input.description !== undefined, input.description || null],
      );
      // A renamed field stays named in every formula that reads it.
      if (input.label && input.label !== column.label) {
        for (const formula of loaded.table.columns.filter((candidate) => candidate.type === "formula" && candidate.config.expression?.includes("{" + column.label + "}"))) {
          const expression = formula.config.expression!.split("{" + column.label + "}").join("{" + input.label + "}");
          await this.query(txClient, "UPDATE sheets.sheet_column SET config=jsonb_set(config,'{expression}',to_jsonb($4::text)), updated_at=now() WHERE workspace_id=$1 AND sheet_id=$2 AND id=$3", [actor.workspaceId, tableId, formula.id, expression]);
        }
      }
      await this.touchSheet(actor, tableId, txClient);
      return columnFromRow(updated.rows[0] as Row);
    });
  }

  async deleteColumn(actor: RequestActor, tableId: string, columnId: string, client?: PoolClient): Promise<void> {
    await this.transact(client, async (txClient) => {
      const loaded = await this.loadSheet(actor, tableId, txClient, true);
      const column = loaded.table.columns.find((candidate) => candidate.id === columnId);
      if (!column) throw new SheetsError("SHEETS_COLUMN_NOT_FOUND", "That column is not one of this table's columns");
      if (column.isLabel) throw invalidError("The first column cannot be deleted");
      const dependent = this.dependents(loaded.table, column)[0];
      if (dependent) throw invalidError(`"${dependent.label}" reads this field; change or delete it first`);
      const lookups = await this.query(
        txClient,
        "SELECT c.label FROM sheets.sheet_column c JOIN sheets.sheet_column l ON l.workspace_id=c.workspace_id AND l.sheet_id=c.sheet_id AND l.key=c.config->>'linkFieldKey' " +
          "WHERE c.workspace_id=$1 AND c.type IN ('lookup','rollup') AND c.config->>'targetFieldKey'=$3 AND l.config->>'linkedTableId'=$2 LIMIT 1",
        [actor.workspaceId, tableId, column.key],
      );
      if (lookups.rows[0]) throw invalidError(`"${(lookups.rows[0] as Row).label}" in another table looks this field up; change it first`);
      await this.query(
        txClient,
        "UPDATE sheets.sheet_row SET values=values-$3::text, version=version+1, updated_by=$4, updated_at=now() " +
          "WHERE workspace_id=$1 AND sheet_id=$2 AND values ? $3",
        [actor.workspaceId, tableId, column.key, actor.profileId],
      );
      await this.query(txClient, "DELETE FROM sheets.sheet_column WHERE workspace_id=$1 AND sheet_id=$2 AND id=$3", [actor.workspaceId, tableId, columnId]);
      await this.touchSheet(actor, tableId, txClient);
    });
  }

  /* ---------------------------------------------------------------- records */

  async listRecords(actor: RequestActor, tableId: string, options: { limit?: number; cursor?: string } = {}, client?: PoolClient): Promise<SheetsRecordPage> {
    const loaded = await this.loadSheet(actor, tableId, client);
    const limit = Math.min(Math.max(Math.trunc(options.limit ?? RECORD_PAGE_DEFAULT), 1), RECORD_PAGE_MAX);
    let cursorCreatedAt: unknown;
    if (options.cursor) {
      if (!UUID.test(options.cursor)) throw invalidError("The row cursor is invalid");
      const cursor = await this.query(
        client,
        // As text: a JS Date keeps milliseconds only, and rows made in one batch differ in microseconds.
        "SELECT created_at::text AS created_at,id FROM sheets.sheet_row WHERE workspace_id=$1 AND sheet_id=$2 AND id=$3",
        [actor.workspaceId, tableId, options.cursor],
      );
      if (!cursor.rows[0]) throw invalidError("The row cursor is not in this table");
      cursorCreatedAt = cursor.rows[0].created_at;
    }
    const count = await this.query(client, "SELECT count(*)::int AS total_count FROM sheets.sheet_row WHERE workspace_id=$1 AND sheet_id=$2", [actor.workspaceId, tableId]);
    const page = options.cursor
      ? await this.query(
          client,
          "SELECT * FROM sheets.sheet_row WHERE workspace_id=$1 AND sheet_id=$2 AND (created_at,id)>($3::timestamptz,$4::uuid) ORDER BY created_at,id LIMIT $5",
          [actor.workspaceId, tableId, cursorCreatedAt, options.cursor, limit + 1],
        )
      : await this.query(
          client,
          "SELECT * FROM sheets.sheet_row WHERE workspace_id=$1 AND sheet_id=$2 ORDER BY created_at,id LIMIT $3",
          [actor.workspaceId, tableId, limit + 1],
        );
    const rows = page.rows as Row[];
    const hasMore = rows.length > limit;
    const records = await this.projectRows(actor, loaded.table, rows.slice(0, limit), client);
    return {
      records,
      totalCount: Number(count.rows[0]?.total_count ?? 0),
      ...(hasMore && records.length ? { nextCursor: records[records.length - 1]!.id } : {}),
    };
  }

  async getRecord(actor: RequestActor, tableId: string, recordId: string): Promise<SheetRecord> {
    if (!UUID.test(recordId)) throw new SheetsError("SHEETS_RECORD_NOT_FOUND", "That row is no longer in this table");
    const loaded = await this.loadSheet(actor, tableId);
    const found = await this.query(undefined, "SELECT * FROM sheets.sheet_row WHERE workspace_id=$1 AND sheet_id=$2 AND id=$3", [actor.workspaceId, tableId, recordId]);
    if (!found.rows[0]) throw new SheetsError("SHEETS_RECORD_NOT_FOUND", "That row is no longer in this table");
    return (await this.projectRows(actor, loaded.table, [found.rows[0] as Row]))[0]!;
  }

  /** Every row of a table, for an export: in pages of 1000, projected as a read shows them. */
  async *allRecords(actor: RequestActor, tableId: string): AsyncGenerator<{ table: SheetTable; records: SheetRecord[] }> {
    const loaded = await this.loadSheet(actor, tableId);
    let after: { created_at: unknown; id: string } | null = null;
    for (;;) {
      const page: pg.QueryResult = after
        ? await this.query(undefined, "SELECT *, created_at::text AS cursor_at FROM sheets.sheet_row WHERE workspace_id=$1 AND sheet_id=$2 AND (created_at,id)>($3::timestamptz,$4::uuid) ORDER BY created_at,id LIMIT 1000", [actor.workspaceId, tableId, after.created_at, after.id])
        : await this.query(undefined, "SELECT *, created_at::text AS cursor_at FROM sheets.sheet_row WHERE workspace_id=$1 AND sheet_id=$2 ORDER BY created_at,id LIMIT 1000", [actor.workspaceId, tableId]);
      const rows = page.rows as Row[];
      // An empty table still yields once, so an export writes its header.
      if (!rows.length && after) return;
      yield { table: loaded.table, records: await this.projectRows(actor, loaded.table, rows) };
      if (!rows.length) return;
      const last = rows[rows.length - 1]!;
      after = { created_at: last.cursor_at, id: String(last.id) };
      if (rows.length < 1000) return;
    }
  }

  async createRecord(actor: RequestActor, tableId: string, values: Record<string, unknown>, client?: PoolClient): Promise<SheetRecord> {
    return (await this.createRecords(actor, tableId, [values], client))[0]!;
  }

  /** Many new rows at once (a paste, an import's next chunk): all or none, and one undo takes them all back. */
  async createRecords(actor: RequestActor, tableId: string, list: Array<Record<string, unknown>>, client?: PoolClient): Promise<SheetRecord[]> {
    if (!list.length || list.length > RECORD_BATCH_MAX) throw invalidError(`Send 1 to ${RECORD_BATCH_MAX} rows at a time`);
    return this.transact(client, async (txClient) => {
      const loaded = await this.loadSheet(actor, tableId, txClient, true);
      for (const values of list) await this.assertValues(actor, loaded.table, values, txClient);
      const inserted = await this.query(
        txClient,
        "INSERT INTO sheets.sheet_row(workspace_id,sheet_id,values,created_by,updated_by,autonumber,created_at) " +
          "SELECT $1,$2,x.v,$3,$3,(SELECT COALESCE(MAX(autonumber),0) FROM sheets.sheet_row WHERE workspace_id=$1 AND sheet_id=$2)+x.n::int, now() + x.n * interval '1 microsecond' " +
          "FROM jsonb_array_elements($4::jsonb) WITH ORDINALITY AS x(v,n) ORDER BY x.n RETURNING *",
        [actor.workspaceId, tableId, actor.profileId, JSON.stringify(list)],
      );
      const rows = (inserted.rows as Row[]).sort((a, b) => Number(a.autonumber) - Number(b.autonumber));
      await this.journal(txClient, actor, tableId, rows.map((row) => ({ kind: "create" as const, recordId: String(row.id), before: null, after: snapshot(row), versionAfter: Number(row.version) })));
      return this.projectRows(actor, loaded.table, rows, txClient);
    });
  }

  async updateRecord(actor: RequestActor, tableId: string, recordId: string, expectedVersion: number, values: Record<string, unknown>, client?: PoolClient): Promise<SheetRecord> {
    return (await this.updateRecords(actor, tableId, [{ id: recordId, version: expectedVersion, values }], client))[0]!;
  }

  /** Many row edits at once (a paste over cells, a fill): each row must still be the version its sender saw, or none is saved. */
  async updateRecords(actor: RequestActor, tableId: string, list: Array<{ id: string; version: number; values: Record<string, unknown> }>, client?: PoolClient): Promise<SheetRecord[]> {
    if (!list.length || list.length > RECORD_BATCH_MAX) throw invalidError(`Send 1 to ${RECORD_BATCH_MAX} rows at a time`);
    if (list.some((entry) => !UUID.test(entry.id))) throw new SheetsError("SHEETS_RECORD_NOT_FOUND", "That row is no longer in this table");
    if (new Set(list.map((entry) => entry.id)).size !== list.length) throw invalidError("A row is named twice");
    return this.transact(client, async (txClient) => {
      const loaded = await this.loadSheet(actor, tableId, txClient, true);
      for (const entry of list) await this.assertValues(actor, loaded.table, entry.values, txClient);
      const currentResult = await this.query(
        txClient,
        "SELECT * FROM sheets.sheet_row WHERE workspace_id=$1 AND sheet_id=$2 AND id = ANY($3::uuid[]) FOR UPDATE",
        [actor.workspaceId, tableId, list.map((entry) => entry.id)],
      );
      const current = new Map((currentResult.rows as Row[]).map((row) => [String(row.id), row]));
      const changes: Array<{ id: string; values: Record<string, unknown> }> = [];
      for (const entry of list) {
        const row = current.get(entry.id);
        if (!row) throw new SheetsError("SHEETS_RECORD_NOT_FOUND", "That row is no longer in this table");
        if (Number(row.version) !== entry.version) throw new SheetsError("SHEETS_VERSION_CONFLICT", "That row changed; reload it and try again");
        changes.push({ id: entry.id, values: { ...jsonObject(row.values), ...entry.values } });
      }
      const updated = await this.query(
        txClient,
        "UPDATE sheets.sheet_row r SET values=v.values, version=r.version+1, updated_by=$3, updated_at=now() " +
          "FROM jsonb_to_recordset($4::jsonb) AS v(id uuid, values jsonb) WHERE r.workspace_id=$1 AND r.sheet_id=$2 AND r.id=v.id RETURNING r.*",
        [actor.workspaceId, tableId, actor.profileId, JSON.stringify(changes)],
      );
      const byId = new Map((updated.rows as Row[]).map((row) => [String(row.id), row]));
      const rows = list.map((entry) => byId.get(entry.id)!);
      await this.journal(txClient, actor, tableId, rows.map((row) => ({
        kind: "update" as const, recordId: String(row.id), before: snapshot(current.get(String(row.id))!), after: snapshot(row), versionAfter: Number(row.version),
      })));
      return this.projectRows(actor, loaded.table, rows, txClient);
    });
  }

  /**
   * With `expectedVersion`, the row is deleted only if it is still the version the caller saw, as
   * an edit is; without it (a tab still on the older page) it is deleted whatever its version.
   */
  async deleteRecord(actor: RequestActor, tableId: string, recordId: string, expectedVersion?: number, client?: PoolClient): Promise<void> {
    await this.deleteRecords(actor, tableId, [{ id: recordId, version: expectedVersion }], client);
  }

  async deleteRecords(actor: RequestActor, tableId: string, list: Array<{ id: string; version?: number }>, client?: PoolClient): Promise<void> {
    if (!list.length || list.length > RECORD_BATCH_MAX) throw invalidError(`Send 1 to ${RECORD_BATCH_MAX} rows at a time`);
    if (list.some((entry) => !UUID.test(entry.id))) throw new SheetsError("SHEETS_RECORD_NOT_FOUND", "That row is no longer in this table");
    await this.transact(client, async (txClient) => {
      await this.loadSheet(actor, tableId, txClient, true);
      const currentResult = await this.query(
        txClient,
        "SELECT * FROM sheets.sheet_row WHERE workspace_id=$1 AND sheet_id=$2 AND id = ANY($3::uuid[]) FOR UPDATE",
        [actor.workspaceId, tableId, list.map((entry) => entry.id)],
      );
      const current = new Map((currentResult.rows as Row[]).map((row) => [String(row.id), row]));
      for (const entry of list) {
        const row = current.get(entry.id);
        if (!row) throw new SheetsError("SHEETS_RECORD_NOT_FOUND", "That row is no longer in this table");
        if (entry.version !== undefined && Number(row.version) !== entry.version) throw new SheetsError("SHEETS_VERSION_CONFLICT", "That row changed; reload it and try again");
      }
      await this.query(txClient, "DELETE FROM sheets.sheet_row WHERE workspace_id=$1 AND sheet_id=$2 AND id = ANY($3::uuid[])", [actor.workspaceId, tableId, list.map((entry) => entry.id)]);
      await this.journal(txClient, actor, tableId, list.map((entry) => ({ kind: "delete" as const, recordId: entry.id, before: snapshot(current.get(entry.id)!), after: null, versionAfter: null })));
    });
  }

  /* ---------------------------------------------------------------- change journal: undo and live updates */

  /** Writes what changed (one batch) and tells every watcher of the table, both inside the caller's transaction. */
  private async journal(client: PoolClient, actor: RequestActor, tableId: string, changes: JournalEntry[], undoOf: number[] = []): Promise<void> {
    if (!changes.length) return;
    const batch = randomUUID();
    await this.query(
      client,
      "INSERT INTO sheets.sheet_change(workspace_id,sheet_id,person_id,kind,record_id,before,after,version_after,batch,undo_of) " +
        "SELECT $1,$2,$3,x.kind,x.record_id,x.before,x.after,x.version_after,$4,x.undo_of FROM jsonb_to_recordset($5::jsonb) AS x(kind text, record_id uuid, before jsonb, after jsonb, version_after int, undo_of bigint)",
      [actor.workspaceId, tableId, actor.profileId, batch, JSON.stringify(changes.map((change, index) => ({
        kind: change.kind, record_id: change.recordId, before: change.before, after: change.after, version_after: change.versionAfter, undo_of: undoOf[index] ?? null,
      })))],
    );
    await notifyChange(client, { workspaceId: actor.workspaceId, tableId, by: actor.profileId, kind: "records", records: changes.slice(0, 50).map((change) => ({ id: change.recordId, op: change.kind, version: change.versionAfter })), more: changes.length > 50 });
  }

  /**
   * Undo the caller's own last change to this table (a cell edit, a paste, a new or deleted row). Refused, and
   * nothing changes, when someone has edited one of those rows since: their edit is never silently overwritten.
   */
  async undoLast(actor: RequestActor, tableId: string, client?: PoolClient): Promise<{ undone: number; records: SheetRecord[] }> {
    return this.transact(client, async (txClient) => {
      const loaded = await this.loadSheet(actor, tableId, txClient, true);
      const last = await this.query(
        txClient,
        "SELECT batch FROM sheets.sheet_change WHERE workspace_id=$1 AND sheet_id=$2 AND person_id=$3 AND undone_at IS NULL AND undo_of IS NULL ORDER BY id DESC LIMIT 1",
        [actor.workspaceId, tableId, actor.profileId],
      );
      const batch = last.rows[0]?.batch;
      if (!batch) throw new SheetsError("SHEETS_NOTHING_TO_UNDO", "There is nothing of yours to undo in this table");
      const changes = (await this.query(txClient, "SELECT * FROM sheets.sheet_change WHERE workspace_id=$1 AND sheet_id=$2 AND batch=$3 ORDER BY id DESC FOR UPDATE", [actor.workspaceId, tableId, batch])).rows as Row[];
      const ids = changes.map((change) => String(change.record_id));
      const current = new Map(((await this.query(txClient, "SELECT * FROM sheets.sheet_row WHERE workspace_id=$1 AND sheet_id=$2 AND id = ANY($3::uuid[]) FOR UPDATE", [actor.workspaceId, tableId, ids])).rows as Row[]).map((row) => [String(row.id), row]));
      const inverse: JournalEntry[] = [];
      const touched: Row[] = [];
      for (const change of changes) {
        const id = String(change.record_id);
        const row = current.get(id);
        const before = change.before as Snapshot | null;
        if (change.kind === "delete") {
          if (row || !before) throw new SheetsError("SHEETS_VERSION_CONFLICT", "That row is back already; nothing was undone");
          const restored = (await this.query(
            txClient,
            "INSERT INTO sheets.sheet_row(id,workspace_id,sheet_id,values,version,autonumber,created_by,updated_by,created_at) " +
              "VALUES($1,$2,$3,$4::jsonb,$5,CASE WHEN EXISTS (SELECT 1 FROM sheets.sheet_row WHERE workspace_id=$2 AND sheet_id=$3 AND autonumber=$6) THEN (SELECT COALESCE(MAX(autonumber),0)+1 FROM sheets.sheet_row WHERE workspace_id=$2 AND sheet_id=$3) ELSE $6 END,$7,$8,$9) RETURNING *",
            [id, actor.workspaceId, tableId, JSON.stringify(this.liveValues(loaded.table, before.values)), Math.min(before.version + 1, 2_147_483_647), before.autonumber, before.createdBy, actor.profileId, before.createdAt],
          )).rows[0] as Row;
          inverse.push({ kind: "create", recordId: id, before: null, after: snapshot(restored), versionAfter: Number(restored.version) });
          touched.push(restored);
          continue;
        }
        // Untouched since, except by this person's own undos: the row must be the version the last of those left.
        const later = (await this.query(txClient, "SELECT person_id, undo_of, undone_at, version_after FROM sheets.sheet_change WHERE workspace_id=$1 AND sheet_id=$2 AND record_id=$3 AND id>$4 ORDER BY id", [actor.workspaceId, tableId, id, change.id])).rows as Row[];
        const expected = later.length ? later[later.length - 1]!.version_after : change.version_after;
        if (!row || later.some((entry) => entry.person_id !== actor.profileId || (entry.undo_of === null && entry.undone_at === null)) || Number(row.version) !== Number(expected)) {
          throw new SheetsError("SHEETS_VERSION_CONFLICT", "Someone changed that row after you; nothing was undone");
        }
        if (change.kind === "create") {
          await this.query(txClient, "DELETE FROM sheets.sheet_row WHERE workspace_id=$1 AND sheet_id=$2 AND id=$3", [actor.workspaceId, tableId, id]);
          inverse.push({ kind: "delete", recordId: id, before: snapshot(row), after: null, versionAfter: null });
        } else {
          const reverted = (await this.query(
            txClient,
            "UPDATE sheets.sheet_row SET values=$4::jsonb, version=version+1, updated_by=$5, updated_at=now() WHERE workspace_id=$1 AND sheet_id=$2 AND id=$3 RETURNING *",
            [actor.workspaceId, tableId, id, JSON.stringify(this.liveValues(loaded.table, before!.values)), actor.profileId],
          )).rows[0] as Row;
          inverse.push({ kind: "update", recordId: id, before: snapshot(row), after: snapshot(reverted), versionAfter: Number(reverted.version) });
          touched.push(reverted);
        }
      }
      await this.query(txClient, "UPDATE sheets.sheet_change SET undone_at=now() WHERE workspace_id=$1 AND sheet_id=$2 AND batch=$3", [actor.workspaceId, tableId, batch]);
      await this.journal(txClient, actor, tableId, inverse, changes.map((change) => Number(change.id)));
      return { undone: changes.length, records: await this.projectRows(actor, loaded.table, touched, txClient) };
    });
  }

  /** Stored values kept only for fields the table still has (a field deleted since an edit is not brought back). */
  private liveValues(table: SheetTable, values: Record<string, unknown>): Record<string, unknown> {
    const keys = new Set(table.columns.filter((column) => !isComputedSheetColumnType(column.type)).map((column) => column.key));
    return Object.fromEntries(Object.entries(values ?? {}).filter(([key]) => keys.has(key)));
  }

  /* ---------------------------------------------------------------- views */

  async listViews(actor: RequestActor, tableId: string, client?: PoolClient): Promise<SheetView[]> {
    const loaded = await this.loadSheet(actor, tableId, client);
    const rows = await this.query(client, "SELECT * FROM sheets.sheet_view WHERE workspace_id=$1 AND sheet_id=$2 ORDER BY position, created_at, id", [actor.workspaceId, tableId]);
    return (rows.rows as Row[]).map((row) => viewFromRow(loaded.table, row));
  }

  async createView(actor: RequestActor, tableId: string, input: { name: string; state?: SheetSavedViewStateInput; duplicateOf?: string }, client?: PoolClient): Promise<SheetView> {
    return this.transact(client, async (txClient) => {
      const loaded = await this.loadSheet(actor, tableId, txClient, true);
      let state: SheetSavedViewStateInput = input.state ?? sheetSavedViewStateSchema.parse({});
      if (input.duplicateOf) {
        const source = await this.query(txClient, "SELECT state FROM sheets.sheet_view WHERE workspace_id=$1 AND sheet_id=$2 AND id=$3", [actor.workspaceId, tableId, input.duplicateOf]);
        if (!source.rows[0]) throw new SheetsError("SHEETS_VIEW_NOT_FOUND", "That view is not one of this table's views");
        state = viewState(loaded.table, source.rows[0].state);
      }
      const inserted = await this.query(
        txClient,
        "INSERT INTO sheets.sheet_view(workspace_id,sheet_id,name,position,state,created_by,updated_by) " +
          "VALUES($1,$2,$3,(SELECT COALESCE(MAX(position),-1)+1 FROM sheets.sheet_view WHERE workspace_id=$1 AND sheet_id=$2),$4::jsonb,$5,$5) RETURNING *",
        [actor.workspaceId, tableId, input.name, JSON.stringify(viewState(loaded.table, state)), actor.profileId],
      );
      return viewFromRow(loaded.table, inserted.rows[0] as Row);
    });
  }

  async updateView(actor: RequestActor, tableId: string, viewId: string, input: { name?: string; state?: SheetSavedViewStateInput }, client?: PoolClient): Promise<SheetView> {
    if (!UUID.test(viewId)) throw new SheetsError("SHEETS_VIEW_NOT_FOUND", "That view is not one of this table's views");
    return this.transact(client, async (txClient) => {
      const loaded = await this.loadSheet(actor, tableId, txClient);
      if (input.state) this.assertViewState(loaded.table, input.state);
      const updated = await this.query(
        txClient,
        "UPDATE sheets.sheet_view SET name=COALESCE($4,name), state=COALESCE($5::jsonb,state), updated_by=$6, updated_at=now() WHERE workspace_id=$1 AND sheet_id=$2 AND id=$3 RETURNING *",
        [actor.workspaceId, tableId, viewId, input.name ?? null, input.state ? JSON.stringify(input.state) : null, actor.profileId],
      );
      if (!updated.rows[0]) throw new SheetsError("SHEETS_VIEW_NOT_FOUND", "That view is not one of this table's views");
      return viewFromRow(loaded.table, updated.rows[0] as Row);
    });
  }

  async deleteView(actor: RequestActor, tableId: string, viewId: string, client?: PoolClient): Promise<void> {
    if (!UUID.test(viewId)) throw new SheetsError("SHEETS_VIEW_NOT_FOUND", "That view is not one of this table's views");
    await this.transact(client, async (txClient) => {
      await this.loadSheet(actor, tableId, txClient, true);
      const count = await this.query(txClient, "SELECT count(*)::int AS n FROM sheets.sheet_view WHERE workspace_id=$1 AND sheet_id=$2", [actor.workspaceId, tableId]);
      if (Number(count.rows[0]?.n ?? 0) <= 1) throw invalidError("A table keeps at least one view");
      const deleted = await this.query(txClient, "DELETE FROM sheets.sheet_view WHERE workspace_id=$1 AND sheet_id=$2 AND id=$3 RETURNING id", [actor.workspaceId, tableId, viewId]);
      if (!deleted.rows[0]) throw new SheetsError("SHEETS_VIEW_NOT_FOUND", "That view is not one of this table's views");
    });
  }

  private assertViewState(table: SheetTable, state: SheetSavedViewStateInput): void {
    const keys = new Set(table.columns.map((column) => column.key));
    for (const key of [...(state.sorts ?? []).map((sort) => sort.fieldKey), ...(state.hiddenFields ?? []), ...(state.filters ?? []).map((filter) => filter.fieldKey), ...(state.groupBy ? [state.groupBy] : [])]) {
      if (!keys.has(key)) throw invalidError('"' + key + '" is not a column of this table');
    }
    for (const key of state.hiddenFields ?? []) {
      if (table.columns.find((column) => column.key === key)?.isLabel) throw invalidError('"' + key + '" is the column a row is named by and cannot be hidden');
    }
    const layoutFields: Array<[string | null | undefined, readonly string[], string]> = [
      [state.stackBy, STACK_TYPES, "a single-select field (kanban stacks by it)"],
      [state.dateField, DATE_TYPES, "a date or date-time field (the calendar places rows by it)"],
      [state.coverField, COVER_TYPES, "an attachment field (the gallery's cover)"],
    ];
    for (const [key, types, needs] of layoutFields) {
      if (key && !fieldOfType(table, key, types)) throw invalidError('"' + key + '" must be ' + needs);
    }
  }

  /* ---------------------------------------------------------------- access and people */

  /**
   * The roles a table can be limited to: every role of a person this block has seen in the workspace, the caller's
   * own, and any already on the list. The host owns roles; the block only names them.
   */
  async getAccess(actor: RequestActor, tableId: string, client?: PoolClient): Promise<SheetAccess> {
    await this.loadSheet(actor, tableId, client);
    const rows = await this.query(
      client,
      "WITH known AS (SELECT unnest(roles) AS role FROM sheets.sheet_person WHERE workspace_id=$1 UNION SELECT unnest($3::text[]) " +
        "UNION SELECT role FROM sheets.sheet_role_access WHERE workspace_id=$1 AND sheet_id=$2) " +
        "SELECT k.role, EXISTS (SELECT 1 FROM sheets.sheet_role_access a WHERE a.workspace_id=$1 AND a.sheet_id=$2 AND a.role=k.role) AS allowed FROM known k WHERE k.role IS NOT NULL ORDER BY k.role",
      [actor.workspaceId, tableId, actor.roles.filter((role) => !isErpDoor(role))],
    );
    const roles = (rows.rows as Row[]).map((row) => ({ id: String(row.role), name: String(row.role), allowed: row.allowed === true }))
      .filter((role) => role.allowed || !isErpDoor(role.name));
    return sheetAccessSchema.parse({ roles, restricted: roles.some((role) => role.allowed) });
  }

  async putAccess(actor: RequestActor, tableId: string, roleIds: string[], client?: PoolClient): Promise<SheetAccess> {
    return this.transact(client, async (txClient) => {
      await this.loadSheet(actor, tableId, txClient, true);
      const unique = [...new Set(roleIds.map((role) => role.trim()))];
      const known = new Set((await this.getAccess(actor, tableId, txClient)).roles.map((role) => role.name));
      if (unique.some((role) => !known.has(role))) throw invalidError("A chosen role is not one of this workspace's roles");
      if (unique.length && !seesAll(actor) && !unique.some((role) => actor.roles.includes(role))) {
        throw invalidError("Keep one of your own roles on the list, or you would lose this table");
      }
      await this.query(txClient, "DELETE FROM sheets.sheet_role_access WHERE workspace_id=$1 AND sheet_id=$2", [actor.workspaceId, tableId]);
      if (unique.length) {
        await this.query(
          txClient,
          "INSERT INTO sheets.sheet_role_access(workspace_id,sheet_id,role) SELECT $1,$2,unnest($3::text[])",
          [actor.workspaceId, tableId, unique],
        );
      }
      return this.getAccess(actor, tableId, txClient);
    });
  }

  /** Remembers the caller (name, roles) so User fields and access lists can name them. Once a minute at most. */
  async seePerson(actor: RequestActor): Promise<void> {
    await this.query(
      undefined,
      "INSERT INTO sheets.sheet_person(workspace_id,id,name,roles,seen_at) VALUES($1,$2,$3,$4,now()) " +
        "ON CONFLICT (workspace_id,id) DO UPDATE SET name=EXCLUDED.name, roles=EXCLUDED.roles, seen_at=now() " +
        "WHERE sheets.sheet_person.seen_at < now() - interval '1 minute' OR sheets.sheet_person.name<>EXCLUDED.name OR sheets.sheet_person.roles<>EXCLUDED.roles",
      [actor.workspaceId, actor.profileId, cut(actor.name || actor.profileId, 200), actor.roles.filter((role) => !isErpDoor(role))],
    );
  }

  /** People a User field can name: everyone this block has seen in the workspace. */
  async listPeople(actor: RequestActor): Promise<SheetPerson[]> {
    const rows = await this.query(
      undefined,
      "SELECT id, name FROM sheets.sheet_person WHERE workspace_id=$1 ORDER BY name, id LIMIT 2000",
      [actor.workspaceId],
    );
    return (rows.rows as Row[]).map((row) => sheetPersonSchema.parse({ id: String(row.id), name: cut(String(row.name || "Unnamed"), 200), avatarUrl: null }));
  }

  /* ---------------------------------------------------------------- shared helpers */

  private async touchSheet(actor: RequestActor, tableId: string, client: PoolClient): Promise<void> {
    await this.query(client, "UPDATE sheets.sheet SET updated_by=$3, updated_at=now() WHERE workspace_id=$1 AND id=$2", [actor.workspaceId, tableId, actor.profileId]);
    // A field changed: every row may read differently now, so watchers reload the table.
    await notifyChange(client, { workspaceId: actor.workspaceId, tableId, by: actor.profileId, kind: "table" });
  }

  private async assertValues(actor: RequestActor, table: SheetTable, values: Record<string, unknown>, client: PoolClient): Promise<void> {
    const columns = new Map(table.columns.map((column) => [column.key, column]));
    for (const [key, value] of Object.entries(values)) {
      const column = columns.get(key);
      if (!column) throw invalidError('"' + key + '" is not a column of this table');
      if (column.isSystem || !column.editable) throw invalidError('"' + column.label + '" is not an editable column');
      const problem = sheetValueProblem(column, value);
      if (problem) throw invalidError('"' + column.label + '" ' + problem);
      if (column.type === "recordLink" && Array.isArray(value) && value.length) {
        const target = await this.loadSheet(actor, column.config.linkedTableId ?? "", client).catch(() => null);
        if (!target) throw invalidError('"' + column.label + '" links to a table you cannot see');
        const found = await this.query(client, "SELECT count(*)::int AS n FROM sheets.sheet_row WHERE workspace_id=$1 AND sheet_id=$2 AND id = ANY($3::uuid[])", [actor.workspaceId, target.table.id, [...new Set(value as string[])]]);
        if (Number(found.rows[0]?.n ?? 0) !== new Set(value as string[]).size) throw invalidError('"' + column.label + '" names a row that is not in the linked table');
      }
      if (column.type === "erpRecord" && Array.isArray(value) && value.length) {
        const keys = [...new Set(value as string[])];
        const found = await this.erpLabels(column.config.erpKind ?? this.lookupKind, keys);
        const missing = keys.find((key) => !found.has(key));
        if (missing) throw invalidError('"' + column.label + '" names ' + missing + ", which is not in the ERP");
      }
      if (column.type === "user" && Array.isArray(value) && value.length) {
        const found = await this.query(client, "SELECT count(*)::int AS n FROM sheets.sheet_person WHERE workspace_id=$1 AND id = ANY($2::text[])", [actor.workspaceId, [...new Set(value as string[])]]);
        if (Number(found.rows[0]?.n ?? 0) !== new Set(value as string[]).size) throw invalidError('"' + column.label + '" names someone who is not in this workspace');
      }
    }
  }

  /** Host record labels by key, through the host's lookup. Without one, nothing resolves (and nothing can be saved). */
  async erpLabels(kind: string, keys: string[]): Promise<Map<string, string>> {
    const out = new Map<string, string>();
    if (!keys.length || !this.lookup) return out;
    for (let start = 0; start < keys.length; start += 200) {
      const found = await this.lookup(kind, { ids: keys.slice(start, start + 200), limit: 200 });
      for (const entry of found) out.set(entry.id, entry.label);
    }
    return out;
  }

  /** The host's records of a kind for an ERP field's picker. */
  async erpSearch(kind: string, q: string, limit = 20) {
    if (!this.lookup) return [];
    return this.lookup(kind, { q: q.slice(0, 120), limit: Math.min(Math.max(limit, 1), 50) });
  }

  /**
   * Rows as the browser sees them: stored values, and every computed field worked out now.
   * Linked rows are read one level deep (a linked row's own links and lookups are not followed).
   */
  private async projectRows(actor: RequestActor, table: SheetTable, rows: Row[], client?: PoolClient, depth = 0, skipExcel = false): Promise<SheetRecord[]> {
    const context: ProjectContext = { linked: new Map(), people: new Map(), erp: new Map(), formulas: new Map(), now: new Date() };
    const stored = rows.map((row) => jsonObject(row.values));

    // Linked tables: one query per link field, for every id the page names.
    if (depth === 0) {
      for (const column of table.columns.filter((candidate) => candidate.type === "recordLink")) {
        const ids = [...new Set(stored.flatMap((values) => (Array.isArray(values[column.key]) ? values[column.key] as string[] : [])))].filter((id) => UUID.test(id));
        const target = await this.loadSheet(actor, column.config.linkedTableId ?? "", client).catch(() => null);
        if (!target) continue;
        const linkedRows = ids.length
          ? (await this.query(client, "SELECT * FROM sheets.sheet_row WHERE workspace_id=$1 AND sheet_id=$2 AND id = ANY($3::uuid[])", [actor.workspaceId, target.table.id, ids])).rows as Row[]
          : [];
        const projected = await this.projectRows(actor, target.table, linkedRows, client, depth + 1, skipExcel);
        context.linked.set(column.key, { table: target.table, rows: new Map(projected.map((record) => [record.id, record])) });
      }
    }

    // Names for user fields and created/modified by.
    const personIds = new Set<string>();
    for (const [index, values] of stored.entries()) {
      for (const column of table.columns) {
        if (column.type === "user" && Array.isArray(values[column.key])) (values[column.key] as string[]).forEach((id) => personIds.add(id));
      }
      if (rows[index]!.created_by) personIds.add(String(rows[index]!.created_by));
      if (rows[index]!.updated_by) personIds.add(String(rows[index]!.updated_by));
    }
    if (personIds.size) {
      const people = await this.query(client, "SELECT id, name FROM sheets.sheet_person WHERE workspace_id=$1 AND id = ANY($2::text[])", [actor.workspaceId, [...personIds]]);
      for (const person of people.rows as Row[]) context.people.set(String(person.id), String(person.name));
    }
    // ERP labels: one host lookup per kind for every key the page names, read fresh (a renamed product shows its new name).
    for (const column of table.columns.filter((candidate) => candidate.type === "erpRecord")) {
      const kind = column.config.erpKind ?? this.lookupKind;
      const keys = [...new Set(stored.flatMap((values) => (Array.isArray(values[column.key]) ? values[column.key] as string[] : [])))].filter((key) => !context.erp.has(kind + "|" + key));
      try {
        for (const [key, label] of await this.erpLabels(kind, keys)) context.erp.set(kind + "|" + key, label);
      } catch {
        /* the host's lookup failing never hides the sheet: the keys show without names */
      }
    }
    for (const column of table.columns.filter((candidate) => candidate.type === "formula")) {
      try {
        context.formulas.set(column.key, parseFormula(column.config.expression ?? ""));
      } catch (error) {
        context.formulas.set(column.key, error instanceof FormulaError ? error : new FormulaError("The formula is not valid"));
      }
    }
    const records = rows.map((row, index) => this.projectOne(table, row, stored[index]!, context));
    if (skipExcel || depth > 0 || !rows.length) return records;
    const hasExcel = table.columns.some(c => c.type === "formula" && c.config.expression?.startsWith("="))
      || (await this.query(client, "SELECT 1 FROM sheets.sheet_row r, LATERAL jsonb_each(r.values) v WHERE r.workspace_id=$1 AND r.sheet_id=$2 AND jsonb_typeof(v.value)='object' AND v.value ? 'formula' LIMIT 1", [actor.workspaceId, table.id])).rowCount;
    if (!hasExcel) return records;
    // Rebuild from the full saved order, never the requested page/view. Visibility is evaluated for this actor.
    const visible = await this.query(client, `SELECT s.id FROM sheets.sheet s WHERE s.workspace_id=$1 AND (s.id=$2 OR ($3::uuid IS NOT NULL AND s.base_id=$3)) AND ${visibleSql(4)} ORDER BY s.position,s.id`, [actor.workspaceId, table.id, table.baseId, ...visibleArgs(actor)]);
    const workbook: CalculationSheet[] = [];
    for (const entry of visible.rows) {
      const target = String(entry.id) === table.id ? table : (await this.loadSheet(actor, String(entry.id), client)).table;
      const all = (await this.query(client, "SELECT * FROM sheets.sheet_row WHERE workspace_id=$1 AND sheet_id=$2 ORDER BY created_at,id", [actor.workspaceId, target.id])).rows as Row[];
      workbook.push({ table: target, values: all.map(r => jsonObject(r.values)), records: await this.projectRows(actor, target, all, client, 0, true) });
    }
    await calculateSheets(workbook);
    const calculated = new Map(workbook.find(s => s.table.id === table.id)!.records.map(r => [r.id, r]));
    return records.map(r => calculated.get(r.id) ?? r);
  }

  private projectOne(table: SheetTable, row: Row, values: Record<string, unknown>, context: ProjectContext): SheetRecord {
    const record: Row = { id: String(row.id), version: Number(row.version) };
    const computed = new Map<string, unknown>();
    const inProgress = new Set<string>();
    const byName = new Map<string, SheetColumn>();
    for (const column of table.columns) { byName.set(column.key, column); byName.set(column.label, column); }

    const valueOf = (column: SheetColumn): unknown => {
      if (computed.has(column.key)) return computed.get(column.key);
      if (inProgress.has(column.key)) throw new FormulaError("These formulas read each other in a circle");
      inProgress.add(column.key);
      let value: unknown;
      try {
        value = this.computeValue(column, row, values, context, valueOf, (name) => byName.get(name));
      } finally {
        inProgress.delete(column.key);
      }
      computed.set(column.key, value);
      return value;
    };
    for (const column of table.columns) {
      if (column.key === "id" || column.key === "version") continue;
      try {
        record[column.key] = valueOf(column) ?? null;
      } catch (error) {
        // A broken formula shows its error in its own cell; the rest of the row is unaffected.
        record[column.key] = column.type === "formula" ? "#ERROR: " + (error instanceof Error ? error.message : "formula") : null;
      }
    }
    return sheetRecordSchema.parse(record);
  }

  private computeValue(column: SheetColumn, row: Row, values: Record<string, unknown>, context: ProjectContext, valueOf: (column: SheetColumn) => unknown, lookupByName: (name: string) => SheetColumn | undefined): unknown {
    const linkedRecords = (linkKey: string | undefined): { table: SheetTable; records: SheetRecord[] } | null => {
      const linked = linkKey ? context.linked.get(linkKey) : undefined;
      if (!linked || !linkKey) return null;
      const ids = Array.isArray(values[linkKey]) ? values[linkKey] as string[] : [];
      return { table: linked.table, records: ids.map((id) => linked.rows.get(id)).filter((record): record is SheetRecord => Boolean(record)) };
    };
    switch (column.type) {
      case "createdTime": return iso(row.created_at);
      case "lastModifiedTime": return iso(row.updated_at);
      case "createdBy": return row.created_by ? context.people.get(String(row.created_by)) ?? null : null;
      case "lastModifiedBy": return row.updated_by ? context.people.get(String(row.updated_by)) ?? null : null;
      case "autonumber": return row.autonumber === null || row.autonumber === undefined ? null : Number(row.autonumber);
      case "erpRecord": {
        const keys = Array.isArray(values[column.key]) ? values[column.key] as string[] : [];
        if (!keys.length) return null;
        const kind = column.config.erpKind ?? this.lookupKind;
        return keys.map((key) => ({ id: key, label: cut(context.erp.get(kind + "|" + key) ?? key, 500), found: context.erp.has(kind + "|" + key) }));
      }
      case "user": {
        const ids = Array.isArray(values[column.key]) ? values[column.key] as string[] : [];
        return ids.length ? ids : null;
      }
      case "recordLink": {
        const ids = Array.isArray(values[column.key]) ? values[column.key] as string[] : [];
        if (!ids.length) return null;
        const linked = context.linked.get(column.key);
        const labelKey = linked?.table.columns.find((candidate) => candidate.isLabel)?.key;
        return ids.map((id) => {
          const target = linked?.rows.get(id);
          const label = target && labelKey ? sheetValueText(linked!.table.columns.find((candidate) => candidate.key === labelKey)!, target[labelKey]) : "";
          return { id, label: cut(label || (linked ? "Unnamed record" : "Hidden record"), 500) };
        });
      }
      case "count": {
        const ids = Array.isArray(values[column.config.linkFieldKey ?? ""]) ? values[column.config.linkFieldKey ?? ""] as unknown[] : [];
        return ids.length;
      }
      case "lookup": case "rollup": {
        const linked = linkedRecords(column.config.linkFieldKey);
        if (!linked) return null;
        const field = linked.table.columns.find((candidate) => candidate.key === column.config.targetFieldKey);
        if (!field) return null;
        const raw = linked.records.map((record) => record[field.key]).filter((value) => value !== null && value !== undefined && value !== "");
        if (column.type === "rollup") return rollup(raw, column.config.rollup);
        const shown = raw.flatMap((value) => (Array.isArray(value) && field.type !== "attachment" ? value : [value]))
          .map((value) => (field.type === "user" ? context.people.get(String(value)) ?? String(value) : sheetValueText(field.type === "multiSelect" ? { ...field, type: "select" } : field, value)));
        return shown.length ? shown : null;
      }
      case "formula": {
        const tree = context.formulas.get(column.key);
        if (!tree || tree instanceof FormulaError) throw tree ?? new FormulaError("The formula is not valid");
        const result = evaluateFormula(tree, {
          now: () => context.now,
          field: (name) => {
            const target = lookupByName(name);
            if (!target) return undefined;
            const value = target.key === column.key ? null : valueOf(target);
            if (target.type === "user" && Array.isArray(value)) return value.map((id) => context.people.get(String(id)) ?? String(id));
            if (target.type === "recordLink" && Array.isArray(value)) return value.map((entry) => String((entry as Row).label ?? ""));
            return formulaInput(target, value);
          },
        });
        return Array.isArray(result) ? formulaText(result) : result;
      }
      case "button": {
        const template = column.config.url ?? "";
        if (!template) return null;
        const url = template.replace(/\{([^}]+)\}/g, (_match, name: string) => {
          const target = lookupByName(name.trim());
          if (!target || target.key === column.key) return "";
          const value = valueOf(target);
          return encodeURIComponent(target.type === "recordLink" && Array.isArray(value) ? value.map((entry) => (entry as Row).label).join(", ") : sheetValueText(target, value));
        });
        return buttonHref(url);
      }
      default:
        return values[column.key] ?? null;
    }
  }
}

/* --------------------------------------------------------------------------------------------- */
/* Service: permission-checked commands, idempotent where a repeat would create a second thing.   */
/* --------------------------------------------------------------------------------------------- */

export const SHEETS_READ = "sheets.read";
export const SHEETS_WRITE = "sheets.write";
export const SHEETS_MANAGE = "sheets.manage";
export const SHEETS_ALL = "sheets.all";

export type SheetsCommand = { actor: RequestActor; idempotencyKey: string; requestId: string };

const recordIdSchema = z.string().regex(UUID);
const recordBatchCreateSchema = z.object({ records: z.array(sheetRecordCreateSchema).min(1).max(RECORD_BATCH_MAX) }).strict();
const recordBatchUpdateSchema = z.object({ records: z.array(z.object({ id: recordIdSchema, version: sheetRecordVersionSchema, values: sheetRecordValuesSchema }).strict()).min(1).max(RECORD_BATCH_MAX) }).strict();
const recordBatchDeleteSchema = z.object({ records: z.array(z.object({ id: recordIdSchema, version: sheetRecordVersionSchema.optional() }).strict()).min(1).max(RECORD_BATCH_MAX) }).strict();

async function claim(client: PoolClient, command: SheetsCommand, name: string, hash: string): Promise<unknown | null> {
  const inserted = await client.query({
    text: "INSERT INTO sheets.idempotency_receipts(workspace_id,actor_profile_id,command,idempotency_key,request_hash,expires_at) VALUES($1,$2,$3,$4,$5,now()+interval '1 day') ON CONFLICT(workspace_id,actor_profile_id,command,idempotency_key) DO NOTHING RETURNING idempotency_key",
    values: [command.actor.workspaceId, command.actor.profileId, name, command.idempotencyKey, hash],
  });
  if (inserted.rowCount === 1) return null;
  const prior = await client.query({
    text: "SELECT request_hash,completed_at,response_body FROM sheets.idempotency_receipts WHERE workspace_id=$1 AND actor_profile_id=$2 AND command=$3 AND idempotency_key=$4 FOR UPDATE",
    values: [command.actor.workspaceId, command.actor.profileId, name, command.idempotencyKey],
  });
  const row = prior.rows[0] as Row | undefined;
  if (!row || row.request_hash !== hash) throw new SheetsError("SHEETS_IDEMPOTENCY_KEY_REUSED", "That request key was already used for a different change");
  if (!row.completed_at) throw new SheetsError("SHEETS_IDEMPOTENCY_IN_PROGRESS", "That change is still being applied");
  return row.response_body;
}

async function finish(client: PoolClient, command: SheetsCommand, name: string, resourceId: string, body: unknown): Promise<void> {
  const updated = await client.query({
    text: "UPDATE sheets.idempotency_receipts SET response_status=200,response_body=$5,resource_id=$6,completed_at=now() WHERE workspace_id=$1 AND actor_profile_id=$2 AND command=$3 AND idempotency_key=$4",
    values: [command.actor.workspaceId, command.actor.profileId, name, command.idempotencyKey, body, resourceId],
  });
  if (updated.rowCount !== 1) throw new SheetsError("SHEETS_IDEMPOTENCY_UNFINISHED", "The change was applied but its receipt was not written");
}

async function audit(client: PoolClient, command: SheetsCommand, action: string, entityType: string, entityId: string, after: unknown): Promise<void> {
  await client.query({
    text: "INSERT INTO sheets.audit_log(workspace_id,actor_profile_id,action,entity_type,entity_id,request_id,after_redacted) VALUES($1,$2,$3,$4,$5,$6,$7)",
    values: [command.actor.workspaceId, command.actor.profileId, action, entityType, entityId, command.requestId, after],
  });
}

export type SheetsService = {
  importBase(command: SheetsCommand, body: unknown): Promise<SheetImportResult>;
  listBases(actor: RequestActor): Promise<SheetBase[]>;
  createBase(command: SheetsCommand, body: unknown): Promise<SheetBase>;
  updateBase(command: SheetsCommand, baseId: string, body: unknown): Promise<SheetBase>;
  duplicateBase(command: SheetsCommand, baseId: string, body: unknown): Promise<SheetBase>;
  deleteBase(command: SheetsCommand, baseId: string): Promise<SheetDeleteResult>;
  updateBasePerson(command: SheetsCommand, baseId: string, body: unknown): Promise<SheetBase>;
  listTables(actor: RequestActor, baseId?: string): Promise<SheetTable[]>;
  tableById(actor: RequestActor, tableId: string): Promise<SheetTable>;
  createTable(command: SheetsCommand, body: unknown): Promise<SheetTable>;
  renameTable(command: SheetsCommand, tableId: string, body: unknown): Promise<SheetTable>;
  deleteTable(command: SheetsCommand, tableId: string): Promise<SheetDeleteResult>;
  createColumn(command: SheetsCommand, tableId: string, body: unknown): Promise<SheetColumn>;
  updateColumn(command: SheetsCommand, tableId: string, columnId: string, body: unknown): Promise<SheetColumn>;
  deleteColumn(command: SheetsCommand, tableId: string, columnId: string): Promise<SheetDeleteResult>;
  previewConversion(actor: RequestActor, tableId: string, columnId: string, type: string): Promise<SheetColumnConversion>;
  listRecords(actor: RequestActor, tableId: string, options: { limit?: number; cursor?: string }): Promise<SheetsRecordPage>;
  createRecord(command: SheetsCommand, tableId: string, body: unknown): Promise<SheetRecord>;
  updateRecord(command: SheetsCommand, tableId: string, recordId: string, expectedVersion: number, body: unknown): Promise<SheetRecord>;
  deleteRecord(command: SheetsCommand, tableId: string, recordId: string, expectedVersion?: number): Promise<SheetDeleteResult>;
  getViewState(command: SheetsCommand, tableId: string): Promise<SheetViewState>;
  putViewState(command: SheetsCommand, tableId: string, body: unknown): Promise<SheetViewState>;
  listViews(actor: RequestActor, tableId: string): Promise<SheetView[]>;
  createView(command: SheetsCommand, tableId: string, body: unknown): Promise<SheetView>;
  updateView(command: SheetsCommand, tableId: string, viewId: string, body: unknown): Promise<SheetView>;
  deleteView(command: SheetsCommand, tableId: string, viewId: string): Promise<SheetDeleteResult>;
  getAccess(actor: RequestActor, tableId: string): Promise<SheetAccess>;
  putAccess(command: SheetsCommand, tableId: string, body: unknown): Promise<SheetAccess>;
  listPeople(actor: RequestActor): Promise<SheetPerson[]>;
  getRecord(actor: RequestActor, tableId: string, recordId: string): Promise<SheetRecord>;
  createRecords(command: SheetsCommand, tableId: string, body: unknown): Promise<SheetRecord[]>;
  updateRecords(command: SheetsCommand, tableId: string, body: unknown): Promise<SheetRecord[]>;
  deleteRecords(command: SheetsCommand, tableId: string, body: unknown): Promise<SheetDeleteResult>;
  undo(command: SheetsCommand, tableId: string): Promise<{ undone: number; records: SheetRecord[] }>;
  erpSearch(actor: RequestActor, kind: string, q: string): Promise<Array<{ id: string; label: string; detail?: string }>>;
};

const requestHash = (input: unknown) => createHash("sha256").update(JSON.stringify(input ?? null)).digest("hex");
/** Routes depend on this service contract; the store and HTTP adapter stay replaceable. */
export function createSheetsService(db: DatabasePool, store: PostgresSheetsStore): SheetsService {
  /**
   * One idempotent, audited write: a replayed key answers what it answered before, and a key
   * reused for a different change is refused.
   */
  const once = <T extends object>(command: SheetsCommand, name: string, hashInput: unknown, work: (client: PoolClient) => Promise<T>, auditOf?: (result: T) => { action: string; entityType: string; entityId: string; after: unknown }, resourceOf?: (result: T) => string) =>
    tx(db, async (client) => {
      const replay = await claim(client, command, name, requestHash(hashInput));
      if (replay !== null) return replay as T;
      const result = await work(client);
      const record = auditOf?.(result);
      if (record) await audit(client, command, record.action, record.entityType, record.entityId, record.after);
      await finish(client, command, name, resourceOf?.(result) ?? record?.entityId ?? "", result);
      return result;
    });
  const deleted = { deleted: true as const };

  return {
    importBase: (command, body) => {
      const input = sheetImportDataSchema.parse(body);
      return once(command, "sheets.importBase", input, (client) => store.importBase(command.actor, input, client),
        (result) => ({ action: "sheets.base.import", entityType: "sheet_base", entityId: result.base.id, after: { source: input.source, tableCount: input.tables.length, rowCount: input.tables.reduce((n, table) => n + table.rows.length, 0) } }));
    },
    listBases: (actor) => store.listBases(actor),
    createBase: (command, body) => {
      const input = sheetBaseCreateSchema.parse(body);
      return once(command, "sheets.createBase", input, (client) => store.createBase(command.actor, input, client),
        (base) => ({ action: "sheets.base.create", entityType: "sheet_base", entityId: base.id, after: { name: base.name } }));
    },
    updateBase: (command, baseId, body) => {
      const input = sheetBaseUpdateSchema.parse(body);
      return once(command, "sheets.updateBase", { baseId, ...input }, (client) => store.updateBase(command.actor, baseId, input, client),
        (base) => ({ action: "sheets.base.update", entityType: "sheet_base", entityId: base.id, after: { name: base.name, color: base.color } }));
    },
    duplicateBase: (command, baseId, body) => {
      sheetBaseDuplicateSchema.parse(body);
      return once(command, "sheets.duplicateBase", { baseId }, (client) => store.duplicateBase(command.actor, baseId, client),
        (base) => ({ action: "sheets.base.duplicate", entityType: "sheet_base", entityId: base.id, after: { sourceBaseId: baseId, name: base.name } }));
    },
    deleteBase: (command, baseId) =>
      once(command, "sheets.deleteBase", { baseId }, async (client) => { await store.deleteBase(command.actor, baseId, client); return deleted; },
        () => ({ action: "sheets.base.delete", entityType: "sheet_base", entityId: baseId, after: deleted })),
    updateBasePerson: (command, baseId, body) => {
      const input = sheetBasePersonUpdateSchema.parse(body);
      return once(command, "sheets.updateBasePerson", { baseId, ...input }, (client) => store.updateBasePerson(command.actor, baseId, input, client), undefined, () => baseId);
    },

    listTables: (actor, baseId) => {
      if (baseId !== undefined && !UUID.test(baseId)) throw invalidError("The base id is invalid");
      return store.listTables(actor, baseId);
    },
    tableById: (actor, tableId) => store.tableById(actor, tableId),

    createTable: (command, body) => {
      const input = sheetTableCreateSchema.parse(body);
      return once(command, "sheets.createTable", input, (client) => store.createTable(command.actor, input, client),
        (table) => ({ action: "sheets.table.create", entityType: "sheet", entityId: table.id, after: { labelPlural: table.labelPlural } }));
    },
    renameTable: (command, tableId, body) => {
      const input = sheetTableUpdateSchema.parse(body);
      return once(command, "sheets.renameTable", { tableId, ...input }, (client) => store.renameTable(command.actor, tableId, input, client),
        (table) => ({ action: "sheets.table.rename", entityType: "sheet", entityId: table.id, after: { labelPlural: table.labelPlural } }));
    },
    deleteTable: (command, tableId) =>
      once(command, "sheets.deleteTable", { tableId }, async (client) => { await store.deleteTable(command.actor, tableId, client); return deleted; },
        () => ({ action: "sheets.table.delete", entityType: "sheet", entityId: tableId, after: deleted })),

    createColumn: (command, tableId, body) => {
      const input = sheetColumnCreateSchema.parse(body);
      return once(command, "sheets.createColumn", { tableId, ...input }, (client) => store.createColumn(command.actor, tableId, input, client),
        (column) => ({ action: "sheets.column.create", entityType: "sheet_column", entityId: column.id, after: { tableId, key: column.key, type: column.type } }));
    },
    updateColumn: (command, tableId, columnId, body) => {
      const input = sheetColumnUpdateSchema.parse(body);
      return once(command, "sheets.updateColumn", { tableId, columnId, ...input }, (client) => store.updateColumn(command.actor, tableId, columnId, input, client),
        (column) => ({ action: "sheets.column.update", entityType: "sheet_column", entityId: column.id, after: { tableId, label: column.label, type: column.type } }));
    },
    deleteColumn: (command, tableId, columnId) =>
      once(command, "sheets.deleteColumn", { tableId, columnId }, async (client) => { await store.deleteColumn(command.actor, tableId, columnId, client); return deleted; },
        () => ({ action: "sheets.column.delete", entityType: "sheet_column", entityId: columnId, after: { tableId, deleted: true } })),
    previewConversion: (actor, tableId, columnId, type) => store.previewConversion(actor, tableId, columnId, type ? sheetColumnTypeSchema.parse(type) : undefined),

    listRecords: (actor, tableId, options) => store.listRecords(actor, tableId, options),
    createRecord: (command, tableId, body) => {
      const input = sheetRecordCreateSchema.parse(body);
      return once(command, "sheets.createRecord", { tableId, values: input.values }, (client) => store.createRecord(command.actor, tableId, input.values, client), undefined, (record) => record.id);
    },
    updateRecord: (command, tableId, recordId, expectedVersion, body) => {
      const input = sheetRecordUpdateSchema.parse(body);
      return once(command, "sheets.updateRecord", { tableId, recordId, expectedVersion, values: input.values }, (client) => store.updateRecord(command.actor, tableId, recordId, expectedVersion, input.values, client), undefined, (record) => record.id);
    },
    deleteRecord: (command, tableId, recordId, expectedVersion) =>
      // The version is part of what the key stands for; a request without one hashes as it always did.
      once(command, "sheets.deleteRecord", expectedVersion === undefined ? { tableId, recordId } : { tableId, recordId, expectedVersion },
        async (client) => { await store.deleteRecord(command.actor, tableId, recordId, expectedVersion, client); return deleted; }, undefined, () => recordId),

    getViewState: (command, tableId) =>
      tx(db, async (client) => {
        await store.tableById(command.actor, tableId, client);
        const stored = await client.query({
          text: "SELECT state FROM sheets.sheet_view_states WHERE workspace_id=$1 AND profile_id=$2 AND table_id=$3",
          values: [command.actor.workspaceId, command.actor.profileId, tableId],
        });
        const row = stored.rows[0] as Row | undefined;
        return row ? sheetViewStateSchema.parse(row.state) : SHEET_VIEW_STATE_EMPTY;
      }),
    putViewState: (command, tableId, body) => {
      const input = sheetViewStateSchema.parse(body);
      return tx(db, async (client) => {
        const replay = await claim(client, command, "sheets.putViewState", requestHash({ tableId, state: input }));
        if (replay !== null) return replay as SheetViewState;
        const table = await store.tableById(command.actor, tableId, client);
        for (const sort of input.sorts) {
          if (!table.columns.some((column) => column.key === sort.fieldKey)) throw invalidError('"' + sort.fieldKey + '" is not a column of this table');
        }
        for (const key of input.hiddenFields) {
          const column = table.columns.find((candidate) => candidate.key === key);
          if (!column) throw invalidError('"' + key + '" is not a column of this table');
          if (column.isLabel) throw invalidError('"' + key + '" is the column a row is named by and cannot be hidden');
        }
        await client.query({
          text: "INSERT INTO sheets.sheet_view_states(workspace_id,profile_id,table_id,state,updated_at) VALUES($1,$2,$3,$4,now()) " +
            "ON CONFLICT (workspace_id,profile_id,table_id) DO UPDATE SET state=EXCLUDED.state, updated_at=now()",
          values: [command.actor.workspaceId, command.actor.profileId, tableId, input],
        });
        await finish(client, command, "sheets.putViewState", tableId, input);
        return input;
      });
    },

    listViews: (actor, tableId) => store.listViews(actor, tableId),
    createView: (command, tableId, body) => {
      const input = sheetViewCreateSchema.parse(body);
      return once(command, "sheets.createView", { tableId, ...input }, (client) => store.createView(command.actor, tableId, input, client), undefined, (view) => view.id);
    },
    updateView: (command, tableId, viewId, body) => {
      const input = sheetViewUpdateSchema.parse(body);
      return once(command, "sheets.updateView", { tableId, viewId, ...input }, (client) => store.updateView(command.actor, tableId, viewId, input, client), undefined, (view) => view.id);
    },
    deleteView: (command, tableId, viewId) =>
      once(command, "sheets.deleteView", { tableId, viewId }, async (client) => { await store.deleteView(command.actor, tableId, viewId, client); return deleted; }, undefined, () => viewId),

    getAccess: (actor, tableId) => store.getAccess(actor, tableId),
    putAccess: (command, tableId, body) => {
      const input = sheetAccessUpdateSchema.parse(body);
      return once(command, "sheets.putAccess", { tableId, ...input }, (client) => store.putAccess(command.actor, tableId, input.roleIds, client),
        (access) => ({ action: "sheets.table.access", entityType: "sheet", entityId: tableId, after: { roles: access.roles.filter((role) => role.allowed).map((role) => role.name) } }));
    },
    listPeople: (actor) => store.listPeople(actor),

    getRecord: (actor, tableId, recordId) => store.getRecord(actor, tableId, recordId),
    createRecords: (command, tableId, body) => {
      const input = recordBatchCreateSchema.parse(body);
      return once(command, "sheets.createRecords", { tableId, records: input.records }, async (client) => ({ list: await store.createRecords(command.actor, tableId, input.records.map((entry) => entry.values), client) }),
        (result) => ({ action: "sheets.records.create", entityType: "sheet", entityId: tableId, after: { count: result.list.length } })).then((result) => result.list);
    },
    updateRecords: (command, tableId, body) => {
      const input = recordBatchUpdateSchema.parse(body);
      return once(command, "sheets.updateRecords", { tableId, records: input.records }, async (client) => ({ list: await store.updateRecords(command.actor, tableId, input.records, client) }),
        (result) => ({ action: "sheets.records.update", entityType: "sheet", entityId: tableId, after: { count: result.list.length } })).then((result) => result.list);
    },
    deleteRecords: (command, tableId, body) => {
      const input = recordBatchDeleteSchema.parse(body);
      return once(command, "sheets.deleteRecords", { tableId, records: input.records }, async (client) => { await store.deleteRecords(command.actor, tableId, input.records, client); return deleted; },
        () => ({ action: "sheets.records.delete", entityType: "sheet", entityId: tableId, after: { count: input.records.length } }));
    },
    undo: (command, tableId) =>
      once(command, "sheets.undo", { tableId }, (client) => store.undoLast(command.actor, tableId, client),
        (result) => ({ action: "sheets.records.undo", entityType: "sheet", entityId: tableId, after: { undone: result.undone } })),
    erpSearch: (actor, kind, q) => {
      if (!/^[a-z][a-z0-9_]{0,31}$/.test(kind)) throw invalidError("That record kind is not valid");
      return store.erpSearch(kind, q);
    },
  };
}
