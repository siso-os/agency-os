// The ERP base: the host's own lists (by default stock, a price list and suppliers; see settings.ts), read through
// BlockHost.datasets (which reads them through the host modules' exports), copied into one base of the block's own
// tables. The first call makes the base; every later call refreshes it in place: rows matched on the list's key (SKU,
// supplier code) are updated only where a value changed, new ones are added, gone ones removed, and columns people
// added beside the ERP columns are left alone. A copy, not a live link: "Làm mới từ ERP" brings it up to date.
import type { PoolClient } from "pg";
import { minorDigits, type BlockDataset, type BlockDatasetField, type BlockHost } from "@siso-blocks/host";
import type { SheetBase } from "./contracts/sheets.ts";
import { sheetImportDataSchema } from "./contracts/sheet-import.ts";
import { DEFAULT_SETTINGS, type SheetsSettings } from "./settings.ts";
import { SheetsError, type PostgresSheetsStore, type RequestActor } from "./store.ts";

export type ErpSyncResult = {
  base: SheetBase;
  created: boolean;
  tables: Array<{ kind: string; name: string; tableId: string; rows: number; added: number; updated: number; removed: number }>;
};

const columnType = (field: BlockDatasetField) => field.type;
function cellValue(field: BlockDatasetField, value: string | number | boolean | null | undefined, currencyCode: string): unknown {
  if (value === null || value === undefined || value === "") return null;
  switch (field.type) {
    case "currency": {
      if (typeof value !== "number" || !Number.isFinite(value)) return null;
      const digits = Math.min(minorDigits(currencyCode), 6);
      return { amountMicros: Math.round(value * 10 ** digits) * 10 ** (6 - digits), currencyCode };
    }
    case "number": return typeof value === "number" && Number.isFinite(value) ? value : null;
    case "boolean": return value === true;
    case "date": return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null;
    default: return String(value).slice(0, 10_000);
  }
}
const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

type SyncRow = { kind: string; base_id: string; sheet_id: string; columns: Record<string, string>; currency: string | null };

export async function syncErpBase(store: PostgresSheetsStore, actor: RequestActor, host: BlockHost, erp: SheetsSettings["erp"] = DEFAULT_SETTINGS.erp): Promise<ErpSyncResult> {
  if (!host.datasets) throw new SheetsError("SHEETS_INVALID:This host shares no ERP lists", "This host shares no ERP lists");
  const kinds = erp.kinds;
  // The host's order is not trusted: the base's tables follow the settings' order.
  const datasets = (await host.datasets([...kinds]))
    .filter((d) => kinds.includes(d.kind) && d.fields.some((f) => f.key === d.key))
    .sort((a, b) => kinds.indexOf(a.kind) - kinds.indexOf(b.kind));
  if (!datasets.length) throw new SheetsError("SHEETS_INVALID:The ERP shares none of the lists this base copies yet", "The ERP shares none of the lists this base copies yet");
  const columnConfig = (field: BlockDatasetField, currency: string) => (field.type === "currency" ? { currencyCode: currency, decimals: minorDigits(currency) } : field.type === "number" ? { decimals: 0 } : undefined);
  const newColumn = (field: BlockDatasetField, currency: string) => {
    const config = columnConfig(field, currency);
    return { label: field.label, type: columnType(field), ...(config ? { config } : {}) };
  };
  return store.withTransaction(async (client) => {
    await client.query("SELECT pg_advisory_xact_lock(hashtext('sheets:erp:' || $1))", [actor.workspaceId]);
    const synced = (await client.query<SyncRow>("SELECT kind, base_id::text, sheet_id::text, columns, currency FROM sheets.erp_sync WHERE workspace_id=$1", [actor.workspaceId])).rows;
    const bases = await store.listBases(actor, client);
    let base = synced[0] ? bases.find((b) => b.id === synced[0]!.base_id) : undefined;
    let created = false;
    // The base's currency is the one it recorded: the setting names it only for a base that has none yet.
    const currency = (base ? synced.find((s) => s.currency)?.currency : undefined) ?? erp.currency;
    const map = new Map(synced.map((s) => [s.kind, s]));
    if (!base) {
      // First time (or the base was deleted): make it from the lists, then remember which table and column is which.
      await client.query("DELETE FROM sheets.erp_sync WHERE workspace_id=$1", [actor.workspaceId]);
      map.clear();
      const data = sheetImportDataSchema.parse({
        source: "csv",
        name: erp.baseName,
        tables: datasets.map((d) => ({
          sourceId: d.kind, name: d.name,
          columns: orderedFields(d).map((f) => newColumn(f, currency)),
          rows: [],
        })),
      });
      const result = await store.importBase(actor, data, client);
      base = result.base;
      created = true;
      for (const [i, d] of datasets.entries()) {
        const table = await store.tableById(actor, result.tableIds[i]!, client);
        const columns: Record<string, string> = {};
        for (const f of d.fields) {
          const column = table.columns.find((c) => c.label === f.label);
          if (column) columns[f.key] = column.key;
        }
        map.set(d.kind, { kind: d.kind, base_id: base.id, sheet_id: table.id, columns, currency });
      }
      await store.updateBase(actor, base.id, { color: "green", initials: "ERP" }, client);
    }
    const out: ErpSyncResult["tables"] = [];
    for (const d of datasets) {
      let link = map.get(d.kind);
      if (!link) {
        // A list the host started sharing after the base was made: a new table in the same base.
        const table = await store.createTable(actor, { labelSingular: d.name, labelPlural: d.name, baseId: base.id }, client);
        const columns: Record<string, string> = {};
        const label = table.columns.find((c) => c.isLabel)!;
        const first = orderedFields(d)[0]!;
        await store.updateColumn(actor, table.id, label.id, { label: first.label }, client);
        columns[first.key] = label.key;
        for (const f of orderedFields(d).slice(1)) {
          const column = await store.createColumn(actor, table.id, newColumn(f, currency), client);
          columns[f.key] = column.key;
        }
        const starter = await allRecords(store, actor, table.id, client);
        if (starter.length) await store.deleteRecords(actor, table.id, starter.map((r) => ({ id: r.id })), client);
        link = { kind: d.kind, base_id: base.id, sheet_id: table.id, columns, currency };
      }
      let table;
      try {
        table = await store.tableById(actor, link.sheet_id, client);
      } catch {
        throw new SheetsError(`SHEETS_INVALID:The ERP table "${d.name}" was deleted; delete the ERP base to make it again`, `The ERP table "${d.name}" was deleted`);
      }
      // A field the host no longer shares in this list goes, column and values: the copy never keeps what the host
      // stopped handing out (a price tier moved to a list fewer people may read).
      const shared = new Set(d.fields.map((f) => f.key));
      for (const [key, columnKey] of Object.entries(link.columns)) {
        if (shared.has(key)) continue;
        const column = table.columns.find((c) => c.key === columnKey);
        if (column && !column.isLabel) await store.deleteColumn(actor, table.id, column.id, client);
        delete link.columns[key];
      }
      // An ERP column someone deleted comes back; renamed ones keep their new name.
      const stored = new Map(table.columns.map((c) => [c.key, c.config.currencyCode]));
      for (const f of d.fields) {
        if (!link.columns[f.key] || !table.columns.some((c) => c.key === link!.columns[f.key])) {
          const column = await store.createColumn(actor, table.id, newColumn(f, currency), client);
          link.columns[f.key] = column.key;
          stored.set(column.key, column.config.currencyCode);
        }
      }
      const keyColumn = link.columns[d.key]!;
      const existing = await allRecords(store, actor, table.id, client);
      const byKey = new Map(existing.map((r) => [String(r[keyColumn] ?? ""), r]));
      const seen = new Set<string>();
      const creates: Array<Record<string, unknown>> = [];
      const updates: Array<{ id: string; version: number; values: Record<string, unknown> }> = [];
      for (const row of d.rows) {
        const key = String(row[d.key] ?? "").trim();
        if (!key || seen.has(key)) continue;
        seen.add(key);
        const values: Record<string, unknown> = {};
        // Money is written in the column's own recorded currency, never relabelled by the setting.
        for (const f of d.fields) values[link.columns[f.key]!] = cellValue(f, row[f.key], stored.get(link.columns[f.key]!) ?? currency);
        const found = byKey.get(key);
        if (!found) creates.push(values);
        else {
          const changed = Object.fromEntries(Object.entries(values).filter(([k, v]) => !same(found[k], v)));
          if (Object.keys(changed).length) updates.push({ id: found.id, version: found.version, values: changed });
        }
      }
      const gone = existing.filter((r) => !seen.has(String(r[keyColumn] ?? "")));
      for (let i = 0; i < creates.length; i += 500) await store.createRecords(actor, table.id, creates.slice(i, i + 500), client);
      for (let i = 0; i < updates.length; i += 500) await store.updateRecords(actor, table.id, updates.slice(i, i + 500), client);
      for (let i = 0; i < gone.length; i += 500) await store.deleteRecords(actor, table.id, gone.slice(i, i + 500).map((r) => ({ id: r.id, version: r.version })), client);
      await client.query(
        "INSERT INTO sheets.erp_sync(workspace_id,kind,base_id,sheet_id,columns,currency,synced_at) VALUES($1,$2,$3,$4,$5::jsonb,$6,now()) " +
          "ON CONFLICT (workspace_id,kind) DO UPDATE SET base_id=EXCLUDED.base_id, sheet_id=EXCLUDED.sheet_id, columns=EXCLUDED.columns, currency=EXCLUDED.currency, synced_at=now()",
        [actor.workspaceId, d.kind, base.id, table.id, JSON.stringify(link.columns), currency],
      );
      // A list the host hands only to some people: its table is limited to the host's door for it, again on every
      // refresh (the host says per request who holds the door; whoever manages sheets sees every table anyway).
      if (d.door) {
        await client.query("DELETE FROM sheets.sheet_role_access WHERE workspace_id=$1 AND sheet_id=$2", [actor.workspaceId, table.id]);
        await client.query("INSERT INTO sheets.sheet_role_access(workspace_id,sheet_id,role) VALUES ($1,$2,$3)", [actor.workspaceId, table.id, d.door]);
      }
      out.push({ kind: d.kind, name: d.name, tableId: table.id, rows: seen.size, added: creates.length, updated: updates.length, removed: gone.length });
    }
    const fresh = (await store.listBases(actor, client)).find((b) => b.id === base!.id) ?? base;
    return { base: fresh, created, tables: out };
  });
}

/** The key field first, so it names each row. */
function orderedFields(d: BlockDataset): BlockDatasetField[] {
  return [...d.fields.filter((f) => f.key === d.key), ...d.fields.filter((f) => f.key !== d.key)];
}

async function allRecords(store: PostgresSheetsStore, actor: RequestActor, tableId: string, client: PoolClient) {
  const out = [];
  let cursor: string | undefined;
  do {
    const page = await store.listRecords(actor, tableId, { limit: 200, ...(cursor ? { cursor } : {}) }, client);
    out.push(...page.records);
    cursor = page.nextCursor;
  } while (cursor);
  return out;
}
